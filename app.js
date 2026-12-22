const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const nav=document.querySelector('nav'),menu=document.querySelector('.menu'),menuLabel=menu.querySelector('.menu-label'),header=document.querySelector('#site-header');
const desktop=matchMedia('(min-width:1051px)');
function setMenu(open, focus=false){
  nav.classList.toggle('open',open); menu.classList.toggle('is-open',open);
  menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Close navigation':'Open navigation');
  menuLabel.textContent=open?'Close':'Menu';
  if(focus)menu.focus();
}
menu.addEventListener('click',()=>setMenu(!nav.classList.contains('open')));
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>setMenu(false)));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open'))setMenu(false,true)});
document.addEventListener('pointerdown',e=>{if(nav.classList.contains('open')&&!header.contains(e.target))setMenu(false)});
if(desktop.addEventListener)desktop.addEventListener('change',()=>setMenu(false));
const reveal=Array.from(document.querySelectorAll('.reveal'));
const motionAllowed=!reduce&&'IntersectionObserver' in window;
const pairLayout=matchMedia('(min-width:821px)');
let revealObserver=null;
function stagger(items,interval=100,limit=5){
  Array.from(items).forEach((el,i)=>el.style.setProperty('--motion-delay',Math.min(i,limit)*interval+'ms'));
}
function markVisible(el){
  if(!el||el.classList.contains('visible'))return;
  el.classList.remove('is-pending');el.classList.add('visible');
}
function exposeChildren(target){
  if(target.classList.contains('reveal'))markVisible(target);
  else target.querySelectorAll('.reveal.is-pending').forEach(markVisible);
}
if(motionAllowed){
  document.documentElement.classList.add('motion-enabled');
  // Card rows reveal independently; metric and feature icons receive shorter internal staggering.
  document.querySelectorAll('.services,.steps,.faq-items').forEach(group=>{
    Array.from(group.children).forEach((el,i)=>el.style.setProperty('--reveal-delay',Math.min(i%3,2)*100+'ms'));
  });
  stagger(document.querySelectorAll('.services .glyph'),80);
  stagger(document.querySelectorAll('.steps .step i'),80);
  stagger(document.querySelectorAll('[data-metric-group] span'),100);
  stagger(document.querySelectorAll('.tabs .tab i'),80);
  stagger(document.querySelectorAll('.choices button'),80);
  stagger(document.querySelectorAll('.hero-visual .chip'),80);
  reveal.forEach(el=>{
    if(el.getBoundingClientRect().top>innerHeight*.92)el.classList.add('is-pending');
    else markVisible(el);
  });
  const targets=new Set();
  // Side-by-side blocks share a single scroll trigger on desktop; narrow layouts reveal as stacked content.
  reveal.filter(el=>el.classList.contains('is-pending')).forEach(el=>{
    const pair=pairLayout.matches?el.closest('[data-motion-pair]'):null;
    const target=pair||el;
    if(pair&&pair.getBoundingClientRect().top<innerHeight*.86&&pair.getBoundingClientRect().bottom>0){exposeChildren(pair);return}
    targets.add(target);
  });
  revealObserver=new IntersectionObserver(entries=>entries.forEach(e=>{
    if(e.isIntersecting){exposeChildren(e.target);revealObserver.unobserve(e.target)}
  }),{rootMargin:'0px 0px -7% 0px',threshold:.025});
  targets.forEach(el=>revealObserver.observe(el));
  // When keyboard focus or direct anchor navigation reaches a still-pending region, reveal it immediately.
  document.addEventListener('focusin',e=>{
    const pending=e.target.closest?.('.is-pending');
    if(pending)markVisible(pending);
  });
  function exposeHash(){const section=document.getElementById(location.hash.slice(1));if(section)section.querySelectorAll('.is-pending').forEach(el=>{if(el.getBoundingClientRect().top<innerHeight*1.15&&el.getBoundingClientRect().bottom>0)markVisible(el)})}
  window.addEventListener('hashchange',()=>requestAnimationFrame(exposeHash));
  // A restore, resize or rapid scroll must never leave visible content faded out.
  window.addEventListener('pageshow',()=>requestAnimationFrame(exposeHash));
}else reveal.forEach(markVisible);
document.querySelectorAll('.service').forEach(s=>s.addEventListener('pointermove',e=>{if(reduce)return;const r=s.getBoundingClientRect();s.style.setProperty('--mx',(e.clientX-r.left)+'px');s.style.setProperty('--my',(e.clientY-r.top)+'px')}));
const sections=Array.from(document.querySelectorAll('main section[id]'));
const progressBar=document.querySelector('.reading-progress span'),backTop=document.querySelector('#back-top'),hero=document.querySelector('.hero');
const productPreview=document.querySelector('[data-product-preview]');
let scrollQueued=false,lastSection='';
function syncScroll(){
  scrollQueued=false;
  const y=window.scrollY,extent=document.documentElement.scrollHeight-window.innerHeight,pct=extent>0?Math.max(0,Math.min(1,y/extent)):0;
  progressBar.style.transform='scaleX('+pct+')';
  header.classList.toggle('scrolled',y>18);
  const showTop=y>750;backTop.classList.toggle('show',showTop);backTop.disabled=!showTop;
  const boundary=header.offsetHeight+window.innerHeight*.26;
  let current=sections[0]?.id||'home';
  for(const s of sections){if(s.getBoundingClientRect().top<=boundary)current=s.id;else break}
  if(extent>0&&y>=extent-8)current=sections[sections.length-1].id;
  if(current!==lastSection){lastSection=current;nav.querySelectorAll('a').forEach(a=>{const on=a.hash==='#'+current;a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})}
  if(!reduce&&productPreview){
    const rect=productPreview.getBoundingClientRect();
    if(rect.bottom>0&&rect.top<innerHeight){
      const distance=Math.max(0,Math.min(1,(innerHeight-rect.top)/(innerHeight*.78+rect.height*.28)));
      const zoom=(innerWidth<=760?.025:.08)*(1-distance);
      productPreview.style.setProperty('--preview-scale',(1+zoom).toFixed(4));
    }else productPreview.style.setProperty('--preview-scale','1');
  }
  if(!reduce&&hero.getBoundingClientRect().bottom>0){const offset=Math.min(56,Math.max(0,y*.095));hero.style.setProperty('--hero-shift',offset+'px');hero.style.setProperty('--hero-fade',String(1-Math.min(.18,y/4000)))}
}
function scheduleScroll(){if(!scrollQueued){scrollQueued=true;requestAnimationFrame(syncScroll)}}
window.addEventListener('scroll',scheduleScroll,{passive:true});window.addEventListener('resize',scheduleScroll,{passive:true});window.addEventListener('load',scheduleScroll);syncScroll();
backTop.addEventListener('click',()=>{if(location.hash&&location.hash!=='#home')history.replaceState(null,'',location.pathname+location.search+'#home');window.scrollTo({top:0,behavior:reduce?'instant':'smooth'});});
const screen=(name,side,body)=>'<div class="mock"><div class="mock-top"><span class="traffic"><i></i><i></i><i></i></span><span>'+name+'</span>ZOREX</div><div class="mock-body"><div class="mock-side"><b>Z<em>X</em> Studio</b>'+side.map(x=>'<span>'+x+'</span>').join('')+'</div><div class="mock-main">'+body+'</div></div></div>';
const bars=(nums)=>'<div class="bars">'+nums.map((n,i)=>'<i style="height:'+n+'%;animation-delay:'+i*30+'ms"></i>').join('')+'</div>';
const lines='<div class="lines"><i></i><i></i><i></i></div>';
const demos={
erp:{title:'Run your business smarter.',desc:'Track stock, manage orders, monitor sales and get a clearer view of daily operations in one connected workspace.',service:'Mini ERP system',html:screen('BUSINESS WORKSPACE',['Overview','Inventory','Orders','Customers','Reports'],'<h4>Business overview</h4><div class="kpis"><div>Sales<b>24,680</b></div><div>Orders<b>186</b></div><div>Products<b>342</b></div></div><div class="chart">Sales activity'+bars([33,65,52,84,62,94,77,59,92,100,83,96])+'</div>'+lines)},
mobile:{title:'Powerful experiences, anywhere.',desc:'A mobile-first interface connects users with the services, information and tools they need wherever they are.',service:'Mobile app development',html:'<div class="phone"><h4>Zorex<em>.</em></h4><div class="balance">Your overview<b>Welcome back</b>Everything at a glance</div>'+['Recent activity','My projects','Track progress','Settings'].map(x=>'<div class="phone-row">'+x+'</div>').join('')+'</div>'},
lms:{title:'Make learning more connected.',desc:'Organize courses, learning materials, student progress and assessments in one easy-to-use digital learning space.',service:'Learning management system',html:screen('LEARNING SPACE',['My learning','Courses','Assignments','Progress','Resources'],'<h4>Continue learning</h4><div class="courses">'+['Web fundamentals','Digital business','Technology skills','Project management'].map((x,i)=>'<div class="course"><div class="course-art"></div>'+x+'<div class="progress"><i style="width:'+ [75,39,57,20][i]+'%"></i></div></div>').join('')+'</div>'+lines)},
custom:{title:'Technology shaped around you.',desc:'Bring unique workflows to life with custom interfaces, intelligent integrations and software designed around your organization.',service:'Custom system development',html:screen('SYSTEM WORKSPACE',['Overview','Workflows','Integrations','Automation','Settings'],'<h4>Build your workflow</h4><div class="code"><em>function</em> createSolution() {\n  <em>const</em> goal = "your vision";\n  connect(services);\n  automate(workflows);\n  <em>return</em> impact;\n}</div><div class="chart">System activity'+bars([62,88,75,96,90,98,80,100])+'</div>')}
};
const tabs=Array.from(document.querySelectorAll('.tab'));
function change(key){const d=demos[key];tabs.forEach(t=>{const selected=t.dataset.demo===key;t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1});document.querySelector('#detail').setAttribute('aria-labelledby','tab-'+key);document.querySelector('#detail-title').textContent=d.title;document.querySelector('#detail-copy').textContent=d.desc;document.querySelector('#detail-link').dataset.service=d.service;const demo=document.querySelector('#demo');demo.innerHTML=d.html;
  // These are illustrative dashboard metrics and app features, not company statistics.
  stagger(demo.querySelectorAll('.kpis > div'),100,2);
  stagger(demo.querySelectorAll('.course,.phone-row'),80,4);

}
tabs.forEach((t,i)=>{t.addEventListener('click',()=>change(t.dataset.demo));t.addEventListener('keydown',e=>{let next;if(['ArrowRight','ArrowDown'].includes(e.key))next=(i+1)%tabs.length;if(['ArrowLeft','ArrowUp'].includes(e.key))next=(i-1+tabs.length)%tabs.length;if(e.key==='Home')next=0;if(e.key==='End')next=tabs.length-1;if(next!==undefined){e.preventDefault();change(tabs[next].dataset.demo);tabs[next].focus()}})});change('erp');
const form=document.querySelector('#inquiry');document.querySelectorAll('[data-service]').forEach(a=>a.addEventListener('click',()=>{form.elements.service.value=a.dataset.service}));
form.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(form);const brief=['Zorex Zolutions — Project Inquiry','Name: '+f.get('name'),'Email: '+f.get('email'),'Service: '+f.get('service'),'Project details: '+f.get('details')].join('\n');let copied=false;try{await navigator.clipboard.writeText(brief);copied=true}catch{}document.querySelector('#response').textContent=copied?'Inquiry copied. Share it with the Zorex team when contact details are available.':'Your inquiry is ready. Copy the details below.';document.querySelector('#brief').textContent=brief;document.querySelector('#form-result').hidden=false});document.querySelector('#year').textContent=new Date().getFullYear();
const canvas=document.querySelector('#orbit'),ctx=canvas.getContext('2d');let w=0,h=0,raf=0,active=true;
const stars=Array.from({length:92},(_,i)=>({a:i*2.399963,dist:.28+((i*29)%100)/130,s:i%7===0?2:1,op:.12+((i*17)%100)/180}));
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);w=r.width;h=r.height;canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);if(reduce)draw(0)}
function draw(t){ctx.clearRect(0,0,w,h);const r=Math.min(w,h)*.37,p=t*.00013;ctx.save();ctx.translate(w*.5,h*.48);for(let i=0;i<7;i++){ctx.beginPath();ctx.arc(0,0,r*(.63+i*.09),0,Math.PI*2);ctx.strokeStyle=i===4?'#f32b5840':'#cad0ea14';ctx.stroke()}for(let i=0;i<4;i++){ctx.beginPath();ctx.ellipse(0,0,r*1.22,r*(.29+i*.1),p+i*Math.PI/3,0,Math.PI*2);ctx.strokeStyle=i%2===0?'#f32b5850':'#c5c7d935';ctx.stroke()}for(let i=0;i<28;i++){const a=i*Math.PI/14;ctx.beginPath();ctx.moveTo(Math.cos(a)*r*1.08,Math.sin(a)*r*1.08);ctx.lineTo(Math.cos(a)*r*1.13,Math.sin(a)*r*1.13);ctx.strokeStyle='#ffffff2a';ctx.stroke()}for(const s of stars){let a=s.a+p*.55;ctx.beginPath();ctx.arc(Math.cos(a)*r*s.dist*1.5,Math.sin(a)*r*s.dist,s.s,0,Math.PI*2);ctx.fillStyle='rgba('+(s.s===2?'255,63,111':'194,197,218')+','+s.op+')';ctx.fill()}for(let i=0;i<3;i++){let a=p*3+i*2.1;ctx.beginPath();ctx.arc(Math.cos(a)*r*1.08,Math.sin(a)*r*1.08,2.7,0,Math.PI*2);ctx.fillStyle='#ff5278';ctx.shadowBlur=13;ctx.shadowColor='#ff315e';ctx.fill();ctx.shadowBlur=0}ctx.restore()}
function frame(t){draw(t);if(active&&!reduce)raf=requestAnimationFrame(frame)}
if(ctx){resize();new ResizeObserver(resize).observe(canvas);new IntersectionObserver(es=>{active=es[0].isIntersecting;cancelAnimationFrame(raf);if(active)raf=requestAnimationFrame(frame)},{threshold:.01}).observe(canvas)}

const themeButton=document.querySelector('#theme-toggle');
function applyTheme(light){document.documentElement.classList.toggle('theme-light',light);themeButton.setAttribute('aria-pressed',String(light));themeButton.setAttribute('aria-label',light?'Switch to dark theme':'Switch to light theme');themeButton.textContent=light?'☀':'☾'}
let savedTheme=false;try{savedTheme=localStorage.getItem('zorex-theme')==='light'}catch{}applyTheme(savedTheme);
themeButton.addEventListener('click',()=>{const next=!document.documentElement.classList.contains('theme-light');applyTheme(next);try{localStorage.setItem('zorex-theme',next?'light':'dark')}catch{}});
const heroVisual=document.querySelector('.hero-visual');if(!reduce){heroVisual.addEventListener('pointermove',e=>{const r=heroVisual.getBoundingClientRect();heroVisual.style.setProperty('--rx',((r.top+r.height/2-e.clientY)/r.height*12)+'deg');heroVisual.style.setProperty('--ry',((e.clientX-r.left-r.width/2)/r.width*12)+'deg')});heroVisual.addEventListener('pointerleave',()=>{heroVisual.style.setProperty('--rx','0deg');heroVisual.style.setProperty('--ry','0deg')})}
const selected=new Set(),scopeList=document.querySelector('#scope-list'),scopeTitle=document.querySelector('#scope-title'),scopeApply=document.querySelector('#apply-scope');
function renderScope(){scopeList.replaceChildren();scopeTitle.textContent=selected.size?selected.size+(selected.size===1?' selected capability':' selected capabilities'):'Let’s shape your vision.';scopeApply.disabled=!selected.size;if(!selected.size){scopeList.textContent='Choose features to begin.';return}const ul=document.createElement('ul');for(const name of selected){const li=document.createElement('li');li.textContent=name;ul.append(li)}scopeList.append(ul)}
document.querySelectorAll('[data-feature]').forEach(b=>b.addEventListener('click',()=>{const feature=b.dataset.feature;if(selected.has(feature))selected.delete(feature);else selected.add(feature);b.setAttribute('aria-pressed',String(selected.has(feature)));renderScope()}));
scopeApply.addEventListener('click',()=>{const field=form.elements.details;const block='Requested capabilities:\n'+[...selected].map(x=>'• '+x).join('\n');const previous=field.value.replace(/(?:\n\n)?Requested capabilities:\n(?:• [^\n]+\n?)+/g,'').trim();field.value=previous?previous+'\n\n'+block:block;if(!form.elements.service.value)form.elements.service.value='Custom system development';document.querySelector('#contact').scrollIntoView({behavior:reduce?'auto':'smooth'});field.focus({preventScroll:true})});

// Scroll-linked cinematic chapters: camera and foreground layers are reversible and remain in normal document flow.
const cinemaScenes=Array.from(document.querySelectorAll('.cinema-scene')).map(el=>({el,stage:el.querySelector('.cinema-stage')}));
const cinemaWide=matchMedia('(min-width:1000px) and (min-height:620px)');
const cinemaMotion=matchMedia('(prefers-reduced-motion: reduce)');
const clampCinema=n=>Math.max(0,Math.min(1,n));
function syncCinema(){
  const viewport=window.innerHeight;
  const wide=cinemaWide.matches&&CSS.supports('overflow','clip');
  for(const {el,stage} of cinemaScenes){
    const r=el.getBoundingClientRect(),v=stage.getBoundingClientRect();
    if(cinemaMotion.matches){
      for(const p of ['--cam-scale','--cam-x','--cam-y','--cam-rotate','--float-a','--float-b','--copy-y','--copy-opacity','--detail-opacity','--chart-progress'])el.style.removeProperty(p);
      continue;
    }
    if(r.top>viewport*1.15||r.bottom<-viewport*.2)continue;
    const p=clampCinema(wide?(viewport*.76-r.top)/(viewport*.96):(viewport*.96-v.top)/(viewport*.67+v.height*.2));
    const eased=1-Math.pow(1-p,2);
    const close=1-eased;
    const detail=clampCinema((p-.14)*2.65);
    const set=(k,val)=>el.style.setProperty(k,val);
    set('--cam-scale',(1+(wide?.40:.19)*close).toFixed(3));
    set('--cam-x',((wide?24:8)*close).toFixed(1)+'px');
    set('--cam-y',((wide?38:19)*close).toFixed(1)+'px');
    set('--cam-rotate',((wide?15:6)*close).toFixed(1)+'deg');
    set('--float-a',(-45*(1-detail)).toFixed(1)+'px');
    set('--float-b',(45*(1-detail)).toFixed(1)+'px');
    set('--copy-y',(wide?20*close:0).toFixed(1)+'px');
    set('--copy-opacity',(wide?.76+.24*eased:1).toFixed(3));
    set('--detail-opacity',(.22+.78*detail).toFixed(3));
    set('--chart-progress',(.15+.85*eased).toFixed(3));
  }
}
let cinemaQueued=false;
function scheduleCinema(){if(!cinemaQueued){cinemaQueued=true;requestAnimationFrame(()=>{cinemaQueued=false;syncCinema()})}}
window.addEventListener('scroll',scheduleCinema,{passive:true});
window.addEventListener('resize',scheduleCinema,{passive:true});
window.addEventListener('pageshow',scheduleCinema);
window.addEventListener('load',scheduleCinema);
cinemaMotion.addEventListener?.('change',scheduleCinema);
syncCinema();
