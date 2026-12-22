"use strict";
// Actual WebGL2 geometry, perspective camera, depth testing and shadow mapping.
// Fully procedural original robot: no downloaded models or runtime dependencies.
const canvas=document.querySelector("#robot"),machine=document.querySelector("#machine");
const motionButton=document.querySelector("#motion-toggle"),hint=document.querySelector("#motion-hint"),hero=document.querySelector("#home");
const gl=canvas.getContext("webgl2",{alpha:true,antialias:true,premultipliedAlpha:false});
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
let paused=reduced.matches,pointer=null,last=0,orbit=.24,elevation=.16,lightAmount=0,dirty=true;
let sceneFocus=[0,2.35,0],sceneAspect=1,shiftX=0,shiftY=0,lightPos=[-3,6,5],keyDir=[-.4,.8,.5];
const state={x:1.80,y:3.82,yaw:-.12,grip:.22};
const V=(x=0,y=0,z=0)=>[x,y,z],add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>V(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]);
const unit=a=>mul(a,1/(Math.hypot(...a)||1)),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
function mat(x,y,z,p){return new Float32Array([...x,0,...y,0,...z,0,...p,1]);}
const identity=mat(V(1,0,0),V(0,1,0),V(0,0,1),V());
function mm(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
function look(eye,at){const z=unit(sub(eye,at)),x=unit(cross(V(0,1,0),z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
function perspective(fov,aspect,n,f){const s=1/Math.tan(fov/2);return new Float32Array([s/aspect,0,0,0,0,s,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]);}
function ortho(l,r,b,t,n,f){return new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]);}
function rotationY(t){return mat(V(Math.cos(t),0,-Math.sin(t)),V(0,1,0),V(Math.sin(t),0,Math.cos(t)),V());}
const material={
  steel:[.41,.44,.47,.18],gunmetal:[.13,.15,.17,.24],chrome:[.78,.81,.84,.09],
  black:[.045,.052,.058,.65],titanium:[.26,.29,.32,.15],accent:[.91,.04,.13,.35],
  rubber:[.025,.029,.033,.89], brass:[.48,.36,.17,.28], inset:[.09,.10,.115,.38],
  floor:[.10,.13,.15,.88]
};
let draws=[],camera=V(),vp=identity,lightVP=identity,program,depthProgram,shadowTexture,shadowFbo,meshes={};
const SHADOW=1024;
function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
function makeProgram(v,f){const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
const vertex=`#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
uniform mat4 uModel,uVP,uLightVP;
out vec3 vWorld,vNormal,vLocal;
out vec4 vLight;
void main(){
 vec4 w=uModel*vec4(aPosition,1.);
 vWorld=w.xyz; vLocal=aPosition; vNormal=normalize(transpose(inverse(mat3(uModel)))*aNormal);
 vLight=uLightVP*w; gl_Position=uVP*w;
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 vWorld,vNormal,vLocal;
in vec4 vLight;
uniform vec3 uCamera,uPointLight,uKeyDir;
uniform float uLightAmount;
uniform vec4 uMaterial;
uniform float uFloor;
uniform sampler2D uShadow;
out vec4 color;
float shadow(vec3 N,vec3 L){
 vec3 p=vLight.xyz/vLight.w*.5+.5;
 if(p.z>1.||p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 1.;
 float bias=max(.0008,.0025*(1.-max(0.,dot(N,L))));
 float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
 float z=texture(uShadow,p.xy+vec2(float(i),float(j))*2.0/1024.).r;
 s+=p.z-bias<=z?1.:0.;
 }
 return s/9.;
}
float softbox(vec3 R,vec3 direction,vec2 size,float rough){
 vec3 D=normalize(direction),U=normalize(cross(vec3(0.,1.,0.),D)),T=cross(D,U);
 float facing=dot(R,D);
 vec2 q=abs(vec2(dot(R,U),dot(R,T))/max(.04,facing));
 vec2 edge=vec2(max(.018,rough*.42));
 vec2 mask=1.-smoothstep(size-edge,size+edge,q);
 return mask.x*mask.y*smoothstep(0.,.18,facing);
}
float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
vec3 filmic(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
 vec3 N=normalize(vNormal),V=normalize(uCamera-vWorld),L=normalize(uKeyDir);
 float nl=max(0.,dot(N,L)),nv=max(.001,dot(N,V)),rough=uMaterial.a;
 float sh=shadow(N,L);
 vec3 toPointer=uPointLight-vWorld;float pd=length(toPointer);vec3 PL=normalize(toPointer);
 float spot=uLightAmount*exp(-pd*pd/19.);
 if(uFloor>.5){
   float r=length(vWorld.xz),fade=1.-smoothstep(1.35,5.8,r);
   float spot=exp(-dot(vWorld.xz,vWorld.xz)/8.);
   float grain=hash(floor(vWorld*150.))*.007;
   vec3 f=vec3(.021,.025,.030)+spot*vec3(.048,.053,.059)+grain;
   f*=mix(.27,1.,sh);
   f+=vec3(.16,.085,.105)*spot*max(.0,dot(N,PL))*mix(.22,1.,sh);
   f*=1.-.72*exp(-dot(vWorld.xz,vWorld.xz)/1.26);
   color=vec4(f,fade*.95);return;
 }
 vec3 base=uMaterial.rgb;
 // Fine, stable machining grain in model coordinates (not screen-space noise).
 float brushed=hash(floor(vLocal*vec3(310.,950.,310.)));
 float grain=(brushed-.5)*.045;
 rough=clamp(rough+grain,.055,.97);
 vec3 R=reflect(-V,N);
 // Area-light reflections: slim vertical photographic softboxes, side cards, overhead strip.
 float key=softbox(R,vec3(-.65,.36,.78),vec2(.25,.95),rough);
 float fill=softbox(R,vec3(.92,.20,.34),vec2(.16,.85),rough);
 float top=softbox(R,vec3(.1,.95,-.30),vec2(.72,.20),rough);
 float rim=softbox(R,vec3(.10,.35,-.95),vec2(.24,.67),rough);
 float ground=softbox(R,vec3(0.,-.75,.55),vec2(.95,.52),rough);
 float metal=1.-smoothstep(.48,.72,rough);
 vec3 env=vec3(.045,.055,.066)+vec3(2.8,2.65,2.48)*key+vec3(1.05,1.25,1.48)*fill
          +vec3(1.75,1.91,2.05)*top+vec3(1.35,1.53,1.70)*rim+vec3(.18,.18,.17)*ground;
 vec3 F0=mix(vec3(.04),base,metal*.91);
 vec3 F=F0+(1.-F0)*pow(1.-nv,5.);
 vec3 H=normalize(L+V);
 float nh=max(0.,dot(N,H)),vh=max(0.,dot(V,H)),a=rough*rough,a2=a*a;
 float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)+.0001);
 float k=(rough+1.)*(rough+1.)/8.;
 float G=(nv/(nv*(1.-k)+k))*(nl/(nl*(1.-k)+k));
 vec3 Fs=F0+(1.-F0)*pow(1.-vh,5.);
 vec3 direct=(base*(1.-metal*.82)/3.14159+Fs*D*G/max(.025,4.*nv*nl))*nl*2.4*mix(.22,1.,sh);
 vec3 c=env*F*(1.-rough*.45)+direct+base*.16;
 vec3 PH=normalize(PL+V);float spec=pow(max(0.,dot(N,PH)),mix(110.,10.,rough));
 c+=spot*(base*max(0.,dot(N,PL))*.52+vec3(1.0,.76,.80)*spec*1.15)*mix(.48,1.,sh);
 c+=base*grain*.5;
 if(base.r>.8&&base.g<.15)c=base*.85+vec3(.12,.012,.025);
 color=vec4(pow(filmic(c),vec3(1./2.2)),1.);
}
`;
const depthVertex=`#version 300 es
layout(location=0) in vec3 aPosition;
uniform mat4 uModel,uVP;
void main(){gl_Position=uVP*uModel*vec4(aPosition,1.);}`;
const depthFragment=`#version 300 es
precision highp float;
void main(){}`;
function upload(data){
 const vao=gl.createVertexArray(),buffer=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
 gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
 gl.bindVertexArray(null);return {vao,count:data.length/6};
}
function vertexData(data,p,n){data.push(...p,...n);}
function tri(data,a,b,c,na,nb=na,nc=na){vertexData(data,a,na);vertexData(data,b,nb);vertexData(data,c,nc);}
function quad(data,a,b,c,d,na,nb=na,nc=na,nd=na){tri(data,a,b,c,na,nb,nc);tri(data,a,c,d,na,nc,nd);}
function lathe(profile,n=96){
 const data=[];
 for(let j=0;j<profile.length-1;j++){
  const [y1,r1]=profile[j],[y2,r2]=profile[j+1];
  const slope=(r2-r1)/(y2-y1||.00001);
  for(let i=0;i<n;i++){
   const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
   const pa=V(Math.cos(a)*r1,y1,Math.sin(a)*r1),pb=V(Math.cos(b)*r1,y1,Math.sin(b)*r1);
   const pc=V(Math.cos(b)*r2,y2,Math.sin(b)*r2),pd=V(Math.cos(a)*r2,y2,Math.sin(a)*r2);
   const na=unit(V(Math.cos(a),-slope,Math.sin(a))),nb=unit(V(Math.cos(b),-slope,Math.sin(b)));
   quad(data,pa,pb,pc,pd,na,nb,nb,na);
  }
 }
 for(const [end,normal] of [[profile[0],V(0,-1,0)],[profile.at(-1),V(0,1,0)]]){
  for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;tri(data,V(0,end[0],0),V(Math.cos(a)*end[1],end[0],Math.sin(a)*end[1]),V(Math.cos(b)*end[1],end[0],Math.sin(b)*end[1]),normal);}
 }
 return upload(data);
}
function torus(){
 const data=[],major=64,minor=10;
 function pt(i,j){const a=i*Math.PI*2/major,b=j*Math.PI*2/minor,n=V(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b));return [V(Math.cos(a)*(1+.045*Math.cos(b)),.10*Math.sin(b),Math.sin(a)*(1+.045*Math.cos(b))),n];}
 for(let i=0;i<major;i++)for(let j=0;j<minor;j++){const a=pt(i,j),b=pt(i+1,j),c=pt(i+1,j+1),d=pt(i,j+1);quad(data,a[0],b[0],c[0],d[0],a[1],b[1],c[1],d[1]);}
 return upload(data);
}
function housing(){
 const outline=[];
 for(let i=0;i<=32;i++){const a=Math.PI+i*Math.PI/32;outline.push([Math.cos(a),Math.sin(a)*.18]);}
 for(let i=0;i<=32;i++){const a=i*Math.PI/32;outline.push([Math.cos(a)*.76,1+Math.sin(a)*.15]);}
 const rings=[[-.5,.83],[-.492,.90],[-.466,.955],[-.42,.99],[-.36,1],[.36,1],[.42,.99],[.466,.955],[.492,.90],[.5,.83]];
 const layers=rings.map(([z,s])=>outline.map(([x,y])=>V(x*s,(y-.5)*(s*.25+.75)+.5,z)));
 const data=[],n=outline.length;
 for(let j=0;j<layers.length-1;j++)for(let i=0;i<n;i++){
  const k=(i+1)%n,a=layers[j][i],b=layers[j][k],c=layers[j+1][k],d=layers[j+1][i];
  const normal=unit(cross(sub(b,a),sub(c,a)));
  const mean=mul(add(add(a,b),add(c,d)),.25);
  const nn=dot(normal,V(mean[0],(mean[1]-.5)*.5,mean[2]))>0?normal:mul(normal,-1);
  quad(data,a,b,c,d,nn);
 }
 for(const [ring,norm] of [[layers[0],V(0,0,-1)],[layers.at(-1),V(0,0,1)]]){
  for(let i=0;i<n;i++)tri(data,V(0,.5,ring[0][2]),ring[i],ring[(i+1)%n],norm);
 }
 return upload(data);
}
function object(mesh,m,matl,floor=false){draws.push({mesh,model:m,material:matl,floor});}
function axis(a,b,r,mesh,matl,parent=identity,depthScale=r){
 const y=sub(b,a),u=unit(y);
 const x=unit(cross(u,Math.abs(u[2])>.9?V(0,1,0):V(0,0,1))),z=unit(cross(x,u));
 object(mesh,mm(parent,mat(mul(x,r),y,mul(z,depthScale),a)),matl);
}
function cylinder(a,b,r,matl,parent=identity){axis(a,b,r,meshes.cylinder,matl,parent);}
function beam(a,b,width,depth,matl,parent){axis(a,b,width,meshes.housing,matl,parent,depth);}
function disc(p,r,depth,matl,parent){cylinder(add(p,V(0,0,-depth/2)),add(p,V(0,0,depth/2)),r,matl,parent);}
function ringY(center,major,minor,matl,parent=identity){
 object(meshes.torus,mm(parent,mat(V(major,0,0),V(0,minor/.10*major,0),V(0,0,major),center)),matl);
}
function ringZ(center,major,minor,matl,parent){
 object(meshes.torus,mm(parent,mat(V(major,0,0),V(0,0,minor/.10*major),V(0,major,0),center)),matl);
}
function bolt(p,r,sign,parent){
 const q=add(p,V(0,0,sign*.028));
 axis(p,q,r,meshes.hex,material.chrome,parent);
 disc(add(q,V(0,0,sign*.006)),r*.42,.012,material.black,parent);
}
function cord(a,b,c,d,rad,parent){
 let old=a;
 for(let i=1;i<=12;i++){const t=i/12,u=1-t,next=add(add(mul(a,u*u*u),mul(b,3*u*u*t)),add(mul(c,3*u*t*t),mul(d,t*t*t)));
 cylinder(old,next,rad,material.rubber,parent);old=next;}
}
function makeScene(){
 draws=[];const arm=rotationY(state.yaw);
 object(meshes.floor,identity,material.floor,true);
 object(meshes.pedestal,identity,material.titanium);
 ringY(V(0,.07,0),1.28,.035,material.chrome);
 ringY(V(0,.81,0),.80,.035,material.chrome);
 cylinder(V(0,.03,0),V(0,.10,0),1.31,material.black);
 cylinder(V(0,.86,0),V(0,1.04,0),.83,material.chrome);
 cylinder(V(0,.91,0),V(0,.98,0),.855,material.black);
 cylinder(V(0,1.035,0),V(0,1.20,0),.70,material.gunmetal,arm);
 ringY(V(0,1.075,0),.70,.026,material.steel,arm);
 for(let i=0;i<16;i++){const a=i*Math.PI/8,x=Math.cos(a)*.71,z=Math.sin(a)*.71;
 axis(V(x,.99,z),V(x,1.045,z),.027,meshes.hex,material.chrome,arm);}

 for(let i=0;i<8;i++){const a=i*Math.PI/4,x=Math.cos(a)*.60,z=Math.sin(a)*.60;cylinder(V(x,1.17,z),V(x,1.22,z),.065,material.chrome,arm);}
 const shoulder=V(0,1.40,0),L1=2.05,L2=1.94;
 const dx=state.x,dy=state.y-shoulder[1],d=clamp(Math.hypot(dx,dy),.78,L1+L2-.065),theta=Math.atan2(dy,dx);
 const raw=theta+Math.acos(clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1)),a=clamp(raw,.42,2.77);
 const elbow=add(shoulder,V(Math.cos(a)*L1,Math.sin(a)*L1,0)),desired=add(shoulder,V(Math.cos(theta)*d,Math.sin(theta)*d,0));
 const wrist=add(elbow,mul(unit(sub(desired,elbow)),L2));
 beam(shoulder,elbow,.45,.69,material.gunmetal,arm);
 const upper=unit(sub(elbow,shoulder)),side=V(-upper[1],upper[0],0);
 // Sculpted lower-arm casing with inset access plates and machined fasteners.
 for(const s of [-1,1]){
  const baseplate=add(add(shoulder,mul(upper,.20)),V(0,0,s*.36)),endplate=add(add(elbow,mul(upper,-.27)),V(0,0,s*.36));
  beam(baseplate,endplate,.28,.11,material.titanium,arm);
  beam(add(baseplate,V(0,0,s*.064)),add(endplate,V(0,0,s*.064)),.208,.034,material.inset,arm);
  for(const t of [.14,.84])for(const j of [-1,1])bolt(add(add(add(baseplate,mul(sub(endplate,baseplate),t)),mul(side,j*.19)),V(0,0,s*.084)),.037,s,arm);
  for(let i=0;i<4;i++){
   const p=add(add(baseplate,mul(sub(endplate,baseplate),.27+i*.085)),V(0,0,s*.087));
   beam(add(p,mul(side,-.125)),add(p,mul(side,.125)),.025,.022,material.black,arm);
  }
 }

 for(const s of [-1,1]){
  
  beam(add(elbow,V(0,0,s*.24)),add(wrist,V(0,0,s*.24)),.255,.105,material.steel,arm);
 }
 beam(elbow,wrist,.36,.49,material.gunmetal,arm);
 const fore=unit(sub(wrist,elbow)),foreSide=V(-fore[1],fore[0],0);
 for(const s of [-1,1]){
  const a=add(add(elbow,mul(fore,.20)),V(0,0,s*.31)),b=add(add(wrist,mul(fore,-.24)),V(0,0,s*.31));
  beam(a,b,.18,.035,material.inset,arm);
  for(const t of [.13,.86])for(const j of [-1,1])bolt(add(add(add(a,mul(sub(b,a),t)),mul(foreSide,j*.105)),V(0,0,s*.024)),.032,s,arm);
 }

 const forward=unit(sub(wrist,elbow)),perp=V(-forward[1],forward[0],0);
 // Two polished hydraulic pistons along the forearm.
 for(const s of [-1,1]){
  const r1=add(add(elbow,mul(forward,.22)),add(mul(perp,-.33),V(0,0,s*.19)));
  const r2=add(add(wrist,mul(forward,-.12)),add(mul(perp,-.15),V(0,0,s*.19)));
  const rmid=add(r1,mul(sub(r2,r1),.56));
  cylinder(r1,rmid,.112,material.titanium,arm);cylinder(rmid,r2,.052,material.chrome,arm);
  const pistonDir=unit(sub(r2,r1));
  cylinder(add(rmid,mul(pistonDir,-.07)),add(rmid,mul(pistonDir,.028)),.128,material.black,arm);
  cylinder(add(r1,mul(pistonDir,.04)),add(r1,mul(pistonDir,.12)),.125,material.chrome,arm);

 }
 function bearing(p,r){
  disc(p,r,.78,material.gunmetal,arm);
  for(const s of [-1,1]){
   const q=add(p,V(0,0,s*.43));
   disc(q,r*.91,.13,material.chrome,arm);
   ringZ(add(q,V(0,0,s*.067)),r*.83,.028,material.black,arm);
   disc(add(q,V(0,0,s*.06)),r*.69,.055,material.gunmetal,arm);
   disc(add(q,V(0,0,s*.10)),r*.31,.045,material.steel,arm);
   for(let i=0;i<8;i++){const a=i*Math.PI/4;bolt(add(q,V(Math.cos(a)*r*.49,Math.sin(a)*r*.49,s*.105)),.034,s,arm);}
  }
 }
 bearing(shoulder,.40);bearing(elbow,.34);
 // A flexible cable loop curves around the elbow, anchored to both links.
 const c1=add(add(elbow,mul(upper,-.57)),V(0,0,-.40)),c2=add(add(elbow,mul(forward,.57)),V(0,0,-.36));
 cord(c1,add(add(elbow,mul(side,.65)),V(0,0,-.77)),add(add(elbow,mul(perp,.52)),V(0,0,-.70)),c2,.064,arm);
disc(wrist,.25,.64,material.chrome,arm);disc(add(wrist,V(0,0,.34)),.18,.09,material.black,arm);
 const collar=add(wrist,mul(forward,.34));
 cylinder(wrist,collar,.19,material.chrome,arm);cylinder(add(wrist,mul(forward,.10)),add(wrist,mul(forward,.17)),.202,material.black,arm);
 const grip=add(collar,mul(forward,.14));beam(collar,grip,.25,.43,material.gunmetal,arm);
 for(const s of [-1,1]){
  const p1=add(grip,mul(perp,s*.16)),p2=add(add(grip,mul(forward,.22)),mul(perp,s*(state.grip+.12))),p3=add(add(grip,mul(forward,.49)),mul(perp,s*state.grip)),p4=add(add(grip,mul(forward,.55)),mul(perp,s*.105));
  beam(p1,p2,.12,.34,material.titanium,arm);beam(p2,p3,.105,.33,material.gunmetal,arm);beam(p3,p4,.086,.28,material.chrome,arm);
  disc(add(p2,V(0,0,.18)),.078,.06,material.steel,arm);bolt(add(p2,V(0,0,.211)),.039,1,arm);
  for(let i=0;i<3;i++){const q=add(p3,mul(sub(p4,p3),i*.23));beam(add(q,V(0,0,-.115)),add(q,V(0,0,.115)),.019,.012,material.rubber,arm);}

 }
 disc(add(grip,V(0,0,.24)),.065,.03,material.accent,arm);
}
const uniformCache=new Map(); function uniform(p,n){if(!uniformCache.has(p))uniformCache.set(p,new Map());const cache=uniformCache.get(p);if(!cache.has(n))cache.set(n,gl.getUniformLocation(p,n));return cache.get(n);}
function render(){
 if(!gl||!program)return;
 const w=canvas.width,h=canvas.height,aspect=w/h,mobile=hero.clientWidth<=850;
 const focus=V(0,2.40,0),dist=mobile?Math.max(10.35,6.35/aspect):Math.max(10.25,10.4/aspect);
 sceneFocus=focus;sceneAspect=aspect;shiftX=mobile?0:-.46;shiftY=mobile?.00:-.025;
 camera=add(focus,V(Math.sin(orbit)*Math.cos(elevation)*dist,Math.sin(elevation)*dist,Math.cos(orbit)*Math.cos(elevation)*dist));
 const projection=perspective(40*Math.PI/180,aspect,.1,70);projection[8]=shiftX;projection[9]=shiftY;
 vp=mm(projection,look(camera,focus));
 const directional=unit(sub(lightPos,V(0,1.8,0))),anchor=V(0,2,0);
 keyDir=unit(add(mul(unit(V(-4,7,5)),1-lightAmount*.68),mul(directional,lightAmount*.68)));
 lightVP=mm(ortho(-6.5,6.5,-6.5,6.5,.1,28),look(add(anchor,mul(keyDir,13)),anchor));
 makeScene();
 gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(true);
 gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFbo);gl.viewport(0,0,SHADOW,SHADOW);gl.clear(gl.DEPTH_BUFFER_BIT);
 gl.useProgram(depthProgram);gl.uniformMatrix4fv(uniform(depthProgram,"uVP"),false,lightVP);
 for(const d of draws){if(d.floor)continue;gl.uniformMatrix4fv(uniform(depthProgram,"uModel"),false,d.model);gl.bindVertexArray(d.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,d.mesh.count);}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.useProgram(program);gl.uniformMatrix4fv(uniform(program,"uVP"),false,vp);gl.uniformMatrix4fv(uniform(program,"uLightVP"),false,lightVP);
 gl.uniform3fv(uniform(program,"uCamera"),camera);gl.uniform3fv(uniform(program,"uPointLight"),lightPos);gl.uniform3fv(uniform(program,"uKeyDir"),keyDir);gl.uniform1f(uniform(program,"uLightAmount"),lightAmount);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,shadowTexture);gl.uniform1i(uniform(program,"uShadow"),0);
 for(const d of draws){
  if(d.floor){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);}
  else{gl.disable(gl.BLEND);gl.depthMask(true);}
  gl.uniformMatrix4fv(uniform(program,"uModel"),false,d.model);gl.uniform4fv(uniform(program,"uMaterial"),d.material);gl.uniform1f(uniform(program,"uFloor"),d.floor?1:0);
  gl.bindVertexArray(d.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,d.mesh.count);
 }
 gl.bindVertexArray(null);
}
function resize(){
 const r=canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,1.65);
 canvas.width=Math.max(1,Math.round(r.width*ratio));canvas.height=Math.max(1,Math.round(r.height*ratio));render();
}
function setTarget(e){
 const r=canvas.getBoundingClientRect();
 const x=clamp((e.clientX-r.left)/r.width,0,1),y=clamp((e.clientY-r.top)/r.height,0,1);
 // Invert the shifted perspective projection and intersect with the robot's motion plane.
 const fwd=unit(sub(sceneFocus,camera)),right=unit(cross(fwd,V(0,1,0))),up=cross(right,fwd);
 const t=Math.tan(20*Math.PI/180),nx=x*2-1,ny=1-y*2;
 const ray=unit(add(fwd,add(mul(right,(nx+shiftX)*t*sceneAspect),mul(up,(ny+shiftY)*t))));
 const n=V(Math.sin(state.yaw),0,Math.cos(state.yaw)),denom=dot(ray,n);
 const hit=add(camera,mul(ray,Math.abs(denom)>.001?-dot(camera,n)/denom:9));
 const localX=hit[0]*Math.cos(state.yaw)-hit[2]*Math.sin(state.yaw);
 const targetLight=add(hit,mul(unit(sub(camera,hit)),3.25));
 pointer={x:clamp(localX,-1.48,3.05),y:clamp(hit[1],2.55,4.8),grip:mix(.16,.28,1-y),
  light:V(clamp(targetLight[0],-7,7),clamp(targetLight[1],1.65,8),clamp(targetLight[2],2.5,7))};
 machine.style.setProperty("--light-x",x*100+"%");machine.style.setProperty("--light-y",y*100+"%");machine.classList.toggle("lit",!paused);
 dirty=true;
}
function updateButton(){
 motionButton.setAttribute("aria-pressed",String(paused));
 motionButton.textContent=paused?"Resume motion":"Pause motion";
 hint.textContent=paused?"Motion paused":"Move your cursor to interact";
 machine.classList.toggle("lit",!paused&&!!pointer);
 dirty=true;
}
function tick(t){
 const dt=Math.min(.05,(t-last)/1000||.016);last=t;
 if(!document.hidden){
  let changing=dirty;dirty=false;
  const targetAmount=!paused&&pointer?1:0,s=1-Math.exp(-dt*6.3),fade=1-Math.exp(-dt*5);
  if(Math.abs(lightAmount-targetAmount)>.003){lightAmount=mix(lightAmount,targetAmount,fade);changing=true;}
  else if(lightAmount!==targetAmount){lightAmount=targetAmount;changing=true;}
  if(!paused&&pointer){
   for(const k of ["x","y","grip"]){const v=pointer[k];if(Math.abs(state[k]-v)>.002){state[k]=mix(state[k],v,s);changing=true;}}
   for(let i=0;i<3;i++){if(Math.abs(lightPos[i]-pointer.light[i])>.004){lightPos[i]=mix(lightPos[i],pointer.light[i],s);changing=true;}}
  }
  // No idle movement, no rotating base. Keep the last position until the cursor moves.
  if(changing)render();
 }
 requestAnimationFrame(tick);
}
function init(){
 if(!gl)throw Error("WebGL 2 unavailable");
 program=makeProgram(vertex,fragment);depthProgram=makeProgram(depthVertex,depthFragment);
 meshes.cylinder=lathe([[0,.89],[.10,1],[.9,1],[1,.89]],64);
 meshes.pedestal=lathe([[0,1.25],[.022,1.30],[.045,1.33],[.078,1.33],[.11,1.31],[.15,1.27],[.25,1.20],[.65,.91],[.77,.82],[.82,.80],[.86,.77],[.89,.73]],128);
 meshes.housing=housing();meshes.torus=torus();meshes.hex=lathe([[0,.86],[.12,1],[.85,1],[1,.87]],6);
 const floor=[];quad(floor,V(-7,-.018,-7),V(7,-.018,-7),V(7,-.018,7),V(-7,-.018,7),V(0,1,0));meshes.floor=upload(floor);
 shadowTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,shadowTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,SHADOW,SHADOW,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 shadowFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowTexture,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error("Unable to initialize shadow map");
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 hero.addEventListener("pointermove",setTarget);
 hero.addEventListener("pointerdown",setTarget);
 hero.addEventListener("pointerleave",()=>{pointer=null;machine.classList.remove("lit");dirty=true;});
 hero.addEventListener("pointercancel",()=>{pointer=null;machine.classList.remove("lit");dirty=true;});
 motionButton.addEventListener("click",()=>{paused=!paused;updateButton();});
 reduced.addEventListener("change",e=>{paused=e.matches;updateButton();});
 new ResizeObserver(resize).observe(canvas);resize();updateButton();requestAnimationFrame(tick);
}
try{init();}catch(e){console.error("3D renderer:",e);hint.textContent="WebGL 2 is unavailable in this browser";motionButton.disabled=true;const msg=document.createElement("div");msg.className="webgl-error";msg.textContent="3D preview requires a WebGL 2 enabled browser.";machine.append(msg);}
// Website interactions — the enquiry is prepared locally, not transmitted.
const menu=document.querySelector(".menu-toggle"),links=document.querySelector(".links");
menu.addEventListener("click",()=>{const open=links.classList.toggle("open");menu.setAttribute("aria-expanded",String(open));menu.querySelector("span").textContent=open?"−":"+";});
links.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{links.classList.remove("open");menu.setAttribute("aria-expanded","false");menu.querySelector("span").textContent="+";links.querySelectorAll("a").forEach(x=>x.classList.toggle("active",x===a));}));
document.querySelector("#contact-form").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.target),body="ZOREX Zolutions — Project enquiry\n\nName: "+f.get("name")+"\nEmail: "+f.get("email")+"\n\n"+f.get("project");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([body],{type:"text/plain;charset=utf-8"}));a.download="zorex-enquiry.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);document.querySelector("#form-status").textContent="Enquiry prepared as a text file. Nothing was sent to a server.";});
document.querySelector("#year").textContent=new Date().getFullYear();




