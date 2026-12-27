import {setTechnicalText} from '../../i18n/technical-direction.mjs';
import {codeFor,putField,attribute,passProject} from './journey.js';
const guide = document.querySelector('.pu');
if (guide) initGuide(guide);

function initGuide(guide) {
  const track=(name,info)=>window.__track?.(name,info);
  const demo=guide.querySelector('.demo');
  const pause=demo.querySelector('[data-pause]');
  function pauseDemo(state){
    demo.classList.toggle('paused',state);
    pause.children[0].hidden=state;
    pause.children[1].hidden=!state;
  }
  pauseDemo(matchMedia('(prefers-reduced-motion: reduce)').matches);
  pause.onclick=()=>pauseDemo(!demo.classList.contains('paused'));
  guide.querySelector('[data-replay]').onclick=()=>{
    pauseDemo(false);
    demo.getAnimations({subtree:true}).forEach(animation=>animation.currentTime=0);
  };
  const scenes=guide.querySelectorAll('.cases section');
  function buttons(list,change){
    list.forEach((button,i)=>button.onclick=()=>{
      list.forEach((item,j)=>item.setAttribute('aria-pressed',String(i===j)));
      change(i);
    });
  }
  buttons(guide.querySelectorAll('.tabs button'),i=>{
    scenes.forEach((item,j)=>item.hidden=i!==j);
    track('pu_scene',{scene:['basement','bathroom','balcony','roof','large'][i]});
  });
  for(const cut of guide.querySelectorAll('.pu-cut')){
    buttons(cut.querySelectorAll('button'),i=>cut.dataset.mode=i);
  }
  const side=document.querySelectorAll('.pu-side nav a');
  const sections=[...side].map(link=>document.querySelector(link.hash));
  let active=-1;
  function highlight(){
    const current=Math.max(0,sections.findLastIndex(el=>el.getBoundingClientRect().top<=155));
    if(current===active)return;
    active=current;
    side.forEach((link,i)=>i===current ? link.setAttribute('aria-current','location'):link.removeAttribute('aria-current'));
  }
  window.addEventListener('scroll',highlight,{passive:true});
  highlight();
  guide.querySelectorAll('.pu-mobile a').forEach(a=>a.onclick=event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    const target=document.querySelector(a.hash);
    guide.querySelector('.pu-mobile').open=false;
    if(location.hash!==a.hash)history.pushState(null,'',a.hash);
    target.setAttribute('tabindex','-1');
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start',behavior:'instant'});
  });
  const choice=guide.querySelector('#pu-choice');
  const result=guide.querySelector('#pu-result');
  const wa=result.querySelector('[data-number]');
  const msg=document.querySelector('#message-text');
  const category=document.querySelector('#interested-product');
  let previous='',brief='';
  choice.onchange=()=>{
    brief='';
    result.hidden=true;
    wa.removeAttribute('href');
    removeText();selectionScene=-1;recommended=explicit=scope='';refresh();
  };
  choice.onsubmit=e=>{
    e.preventDefault();
    const selected=[...choice.querySelectorAll('input:checked')];
    const [scene,,mix,finish,spec]=selected.map(input=>Number(input.value));
    const review=finish!==0 || (spec===1 && mix!==0) || (spec===2 && mix===2);
    const index=review?1:spec===0||mix===1?2:spec===1?3:0;
    const options=result.querySelectorAll('.pu-verdict strong');
    options.forEach((item,i)=>item.hidden=i!==index);
    result.querySelectorAll('.pu-picks a').forEach((item,i)=>item.hidden=index!==0 && index!==i+2);
    const check=scenes[scene].querySelector('.pu-point').textContent;
    result.querySelector('.pu-review').textContent=check;
    const lines=selected.map(input=>input.closest('fieldset').querySelector('legend').textContent+' — '+input.nextElementSibling.textContent);
    const summary=result.querySelector('h3').textContent+' — '+options[index].textContent;
    const detail=result.querySelector('h4').textContent+' — '+check;
    brief=[...lines,summary,detail].join('\n');
    setTechnicalText(result.querySelector('pre'),lines.join('\n'));
    wa.href='https://wa.me/'+wa.dataset.number+'?text='+encodeURIComponent([result.querySelector('.pu-ask').textContent,brief,guide.querySelector('#pu-pricing').textContent].join('\n\n'));
    selectionScene=scene;scope='selection';explicit='';recommended=['','','1K','2K'][index];refresh();
    result.hidden=false;
    result.scrollIntoView({block:'start'});
    track('pu_selection',{result:['both','review','1k','2k'][index]});
  };
  const process=guide.querySelector('#pu-animation'),system=guide.querySelector('#pu-models');
  const sceneNames=['basement','bathroom','balcony','roof','large'];
  const offers=[...guide.querySelectorAll('[data-offer]')];
  const proposals=[...guide.querySelectorAll('[data-scene-quote]')];
  const mobile=guide.querySelector('.pu-mobile-bar');
  const prices=guide.querySelector('#pu-pricing').textContent;
  const form=msg.form,editor=guide.querySelector('.pu-edit'),delivery=guide.querySelector('.pu-delivery');
  const activeScene=()=>Number(system.dataset.scene||0);
  const product=()=>process.dataset.status==='live'?['','1K','2K'][Number(process.dataset.mode||0)]:'';
  const placement=a=>a.closest('[data-slot]')?.dataset.slot||a.closest('[data-article-products]')?.dataset.articleProducts||
    (a.closest('#pu-result')?'selection':a.closest('.pu-tech')?'technical':a.matches('[data-floating-quote]')?'floating':'article');
  let scope='',selectionScene=-1,recommended='',explicit='';
  msg.parentElement.before(delivery,editor);
  form.parentElement.dataset.heading=document.querySelector('#inq-title').textContent;
  for(const [id,autocomplete] of [['full-name','name'],['email-address','email'],['company-name','organization']]){
    const input=document.getElementById(id);
    input.autocomplete=autocomplete;
    if(input.required)document.querySelector('label[for="'+id+'"]').append(' *');
  }
  category.value='Waterproof Coatings';
  function removeText(){
    if(previous&&msg.value.includes(previous))msg.value=msg.value.replace(previous,'').trim();
    previous='';editor.hidden=true;
    for(const name of ['Specific Product','Inquiry Intent','Guide system','Guide application','Guide placement','PU Guide'])form.elements.namedItem(name)?.remove();
    msg.dispatchEvent(new Event('input',{bubbles:true}));
  }
  editor.querySelector('button').onclick=()=>{removeText();msg.focus()};
  msg.addEventListener('input',()=>{
    editor.hidden=!previous||!msg.value.includes(previous);
    msg.style.height='auto';
    msg.style.height=Math.max(145,Math.min(msg.scrollHeight+4,320))+'px';
  });
  category.addEventListener('change',()=>{if(category.value!=='Waterproof Coatings')removeText()});
  function details(scene){
    if(scene<0||scene===selectionScene)return brief;
    const title=choice.querySelector('legend').textContent;
    const item=system.querySelectorAll('[data-tab]')[scene].textContent;
    return title+' — '+item+'\n'+scenes[scene].querySelector('.pu-point').textContent;
  }
  function context(link){
    const slot=link.dataset.puWa||placement(link);
    const model=slot==='model'||slot==='model_layers'||(scope==='model'&&!['selection','animation','animation_layers'].includes(slot));
    const scene=model?activeScene():selectionScene;
    const choiceCode=scope==='selection'?recommended:product()||recommended;
    const code=link.dataset.code||codeFor(link.pathname||'')||(slot==='selection'?recommended:explicit||choiceCode);
    return {source:location.pathname,placement:slot,code,scene:sceneNames[scene]||'',brief:details(scene)};
  }
  const caption=code=>'PU · '+(code||'1K / 2K');
  function refresh(){
    offers.forEach(o=>o.toggleAttribute('data-active',o.dataset.offer===product()));
    proposals.forEach((a,i)=>a.hidden=i!==activeScene());
    for(const link of document.querySelectorAll('[data-pu-wa],nav:has([data-floating-quote]) a[href*="wa.me"],#inquiry a[href*="wa.me"]')){
      if(!link.dataset.puWa)link.dataset.puWa='general';
      const data=context(link);
      const text=[caption(data.code),data.brief,prices].filter(Boolean).join('\n\n');
      link.href='https://wa.me/'+wa.dataset.number+'?text='+encodeURIComponent(text);
    }
  }
  for(const link of document.querySelectorAll('.pu [data-request],.pu-actions [data-request],[data-floating-quote]')){
    link.addEventListener('click',()=>{
      const intent=link.dataset.request||'quote',data=context(link);
      if(link.dataset.code){explicit=link.dataset.code;scope='animation'}
      if(data.placement==='selection'){explicit='';scope='selection'}
      if(intent==='project')scope='model';
      const prompt=intent==='brief'?result.querySelector('.pu-ask').textContent:
        ['quote','project'].includes(intent)?prices:link.textContent;
      const next=[caption(data.code),prompt,data.brief].filter(Boolean).join('\n');
      if(previous&&msg.value.includes(previous))msg.value=msg.value.replace(previous,()=>next);
      else msg.value=[msg.value.trim(),next].filter(Boolean).join('\n\n');
      previous=next;
      category.value='Waterproof Coatings';
      category.dispatchEvent(new Event('change',{bubbles:true}));
      attribute(form,data);
      putField(form,'Specific Product',caption(data.code));
      putField(form,'Inquiry Intent',intent);
      msg.dispatchEvent(new Event('input',{bubbles:true}));
      track('pu_request',{intent,placement:data.placement,system:data.code,scene:data.scene});
      refresh();
    });
  }
  form.addEventListener('focusin',()=>track('pu_form_start',{stage:'guide',placement:form.elements.namedItem('Guide placement')?.value||'direct'}),{once:true});
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]');
    if(!a)return;
    if(a.hostname==='wa.me'&&(a.dataset.puWa||a===wa)){
      const data=context(a);
      track('pu_whatsapp_click',{placement:data.placement,system:data.code,scene:data.scene});
    }
    if(a.origin!==location.origin||!codeFor(a.pathname))return;
    const data=context(a);
    passProject(a,data);
    track('pu_product_click',{system:data.code,placement:data.placement,scene:data.scene});
  },true);
  // Keep the same target under a finger when a text field loses focus.
  let pressing=false;
  document.addEventListener('pointerdown',()=>{pressing=true},true);
  for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{
    pressing=false;requestAnimationFrame(updateBar);
  },true);
  function updateBar(){
    if(pressing)return;
    mobile.hidden=!!document.fullscreenElement||!!guide.querySelector('.v-expanded')||
     document.querySelector('#inquiry').getBoundingClientRect().top<innerHeight||
     !!document.querySelector('input:focus,textarea:focus,select:focus');
  }
  for(const event of ['scroll','resize','pageshow','focusin','focusout','fullscreenchange'])window.addEventListener(event,updateBar,{passive:true});
  for(const host of [process,system]){
    const work=host===process;
    const params=()=>({module:work?'process':'model',system:work?product()||'compare':'',scene:work?'':sceneNames[activeScene()]});
    new MutationObserver(records=>{
      if(records.some(r=>r.attributeName==='data-status')&&host.dataset.status==='live')track('pu_3d_open',params());
      if(records.some(r=>r.attributeName==='data-playing')&&host.dataset.playing==='true')track('pu_3d_play',params());
      refresh();updateBar();
    }).observe(host,{attributes:true,attributeFilter:['data-mode','data-scene','data-status','data-playing','class']});
    host.addEventListener('pu-progress',e=>track(e.detail.percent===100?'pu_3d_complete':'pu_3d_progress',{...params(),...e.detail}));
    host.addEventListener('click',e=>{
      if(e.target.closest('button')){
        scope=work?'animation':'model';
        if(work)explicit='';
        refresh();
      }
    });
  }
  refresh();updateBar();
  const observer=new IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting)){
      track('pu_comparison_view',{});
      observer.disconnect();
    }
  });
  observer.observe(guide.querySelector('.matrix'));
}

for(const host of document.querySelectorAll('.pu .studio')){
 const q=s=>host.querySelector(s);
 const work=host.dataset.kind==='process';
 const button=q('.v-load');
 let switchScene;
 const fallback=()=>{
   switchScene=null;
   host.dataset.status='fallback';
   q('.v-error').hidden=false;
   const fallbackBlock=work?guide.querySelector('.flat-process'):guide.querySelector('.cases section:not([hidden]) details');
   fallbackBlock.open=true;
 };
 host.addEventListener('no3d',fallback);
 async function launch(){
   if(host.dataset.status!=='poster')return;
   host.dataset.status='loading';
   button.disabled=true;button.children[1].hidden=true;button.lastElementChild.hidden=false;
   try{
     const {mount}=await import('./renderer.js');
     host.dataset.status='live';
     switchScene=mount(host);
   }catch(err){console.warn('3D unavailable',err);fallback()}
 }
 button.onclick=launch;
 host.querySelectorAll('button[data-mode]').forEach((b,i)=>b.onclick=async()=>{await launch();if(switchScene&&host.dataset.status==='live')b.click()});
 const tabs=[...host.querySelectorAll('[data-tab]')];
 tabs.forEach((b,i)=>b.onclick=()=>{
   tabs.forEach((t,j)=>t.setAttribute('aria-pressed',String(i===j)));
   host.dataset.scene=String(i);
   guide.querySelectorAll('.tabs button')[i].click();
   if(switchScene&&host.dataset.status==='live')switchScene(i);
   else q('.v-poster').src='/images/pu3d/'+i+'.webp';
   if(host.dataset.status==='fallback')guide.querySelector('.cases section:not([hidden]) details').open=true;
 });
 const full=q('[data-full]'),enter=full.getAttribute('aria-label');
 const syncFull=()=>{
  const expanded=document.fullscreenElement===host||host.classList.contains('v-expanded');
  full.setAttribute('aria-label',expanded?full.lastElementChild.textContent:enter);
 };
 full.onclick=async()=>{
  if(document.fullscreenElement===host)return document.exitFullscreen();
  if(host.requestFullscreen){try{await host.requestFullscreen();return}catch{}}
  host.classList.toggle('v-expanded');syncFull();
 };
 document.addEventListener('fullscreenchange',syncFull);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){host.classList.remove('v-expanded');syncFull()}});
}
