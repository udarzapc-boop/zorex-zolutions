/* Progressive enhancement for site-wide motion. The WebGL robot stays cursor-only. */
(() => {
  "use strict";
  const root=document.documentElement,body=document.body;
  const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer=matchMedia("(hover: hover) and (pointer: fine)");
  const toggle=document.querySelector("#motion-toggle");
  const allowMotion=()=>!reducedMotion.matches&&!body.classList.contains("motion-paused");
  const revealTargets=[...document.querySelectorAll(".section-heading,.services-grid article,.steps article,.contact>div,.contact form,footer")];
  const navLinks=[...document.querySelectorAll(".links a")];
  const sections=[...document.querySelectorAll("main>section[id]")];
  let observer,scheduled=false;
  const reveal=el=>{
    el.classList.remove("reveal-pending");el.classList.add("reveal-visible");
    observer?.unobserve(el);
  };
  function showAll(){revealTargets.forEach(el=>{el.classList.remove("reveal-pending","reveal-visible");observer?.unobserve(el);});}
  function syncPause(){
    const stopped=toggle?.getAttribute("aria-pressed")==="true";
    body.classList.toggle("motion-paused",stopped);
    if(stopped||reducedMotion.matches)showAll();
  }
  syncPause();
  if(toggle)new MutationObserver(syncPause).observe(toggle,{attributes:true,attributeFilter:["aria-pressed"]});
  reducedMotion.addEventListener("change",syncPause);

  // Fail open: never hide content unless an observer is successfully created.
  if("IntersectionObserver" in window && allowMotion()){
    observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{if(entry.isIntersecting)reveal(entry.target);});
    },{threshold:.12,rootMargin:"0px 0px -20px 0px"});
    revealTargets.forEach(el=>{
      const siblings=el.parentElement?.matches(".services-grid,.steps")?[...el.parentElement.children]:[];
      el.style.setProperty("--reveal-delay",Math.min(240,Math.max(0,siblings.indexOf(el))*100)+"ms");
      // Large blocks and already-visible sections are never hidden.
      if(el.getBoundingClientRect().top>innerHeight*.95){
        el.classList.add("reveal-pending");observer.observe(el);
      }
    });
    // Keyboard navigation reveals a section immediately.
    document.addEventListener("focusin",e=>{
      const target=e.target.closest(".reveal-pending");
      if(target)reveal(target);
    });
    window.addEventListener("beforeprint",showAll);
  }
  body.classList.add("motion-ready");

  function scrollFrame(){
    scheduled=false;
    const max=Math.max(1,root.scrollHeight-innerHeight);
    root.style.setProperty("--progress",String(Math.max(0,Math.min(1,scrollY/max))));
    const marker=innerHeight*.33;
    let active=sections[0]?.id;
    for(const section of sections)if(section.getBoundingClientRect().top<=marker)active=section.id;
    navLinks.forEach(a=>{
      const current=a.getAttribute("href")==="#"+active;
      a.classList.toggle("active",current);
      if(current)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current");
    });
  }
  function requestScrollFrame(){if(!scheduled){scheduled=true;requestAnimationFrame(scrollFrame);}}
  addEventListener("scroll",requestScrollFrame,{passive:true});addEventListener("resize",requestScrollFrame,{passive:true});
  requestScrollFrame();

  // Hover tracking uses local pointer coordinates; no persistent rendering loop.
  document.querySelectorAll(".services-grid article,.steps article").forEach(card=>{
    card.addEventListener("pointermove",e=>{
      if(!allowMotion()||!finePointer.matches||e.pointerType==="touch")return;
      const r=card.getBoundingClientRect(),x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
      card.style.setProperty("--card-x",x*100+"%");card.style.setProperty("--card-y",y*100+"%");
      card.style.setProperty("--tilt-x",(0.5-y)*8+"deg");card.style.setProperty("--tilt-y",(x-.5)*9+"deg");
    },{passive:true});
    const reset=()=>{card.style.setProperty("--tilt-x","0deg");card.style.setProperty("--tilt-y","0deg");};
    card.addEventListener("pointerleave",reset);card.addEventListener("pointercancel",reset);
  });
  document.querySelectorAll(".primary,.secondary,.nav-cta").forEach(button=>{
    const reset=()=>{button.style.setProperty("--mag-x","0px");button.style.setProperty("--mag-y","0px");};
    button.addEventListener("pointermove",e=>{
      if(!allowMotion()||!finePointer.matches||e.pointerType==="touch")return;
      const r=button.getBoundingClientRect();
      const x=Math.max(-7,Math.min(7,(e.clientX-r.left-r.width/2)*.15));
      const y=Math.max(-5,Math.min(5,(e.clientY-r.top-r.height/2)*.20));
      button.style.setProperty("--mag-x",x+"px");button.style.setProperty("--mag-y",y+"px");
    },{passive:true});
    for(const event of ["pointerleave","pointercancel","blur"])button.addEventListener(event,reset);
  });
})();
