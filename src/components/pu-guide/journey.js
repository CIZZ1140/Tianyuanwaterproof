// Only copy structured guide choices, never free text or contact fields.
const key='ty.pu.guide.v5';
const guidePath='/blog/one-component-vs-two-component-polyurethane-waterproofing/';
const productPaths=['/products/polyurethane-waterproof-coating-factory/','/products/two-component-polyurethane-waterproof-coating/'];
const localPath=path=>path.replace(/^\/(es|fr|ar|vi|th|pt-br)\//,'/');
export function codeFor(path){
 const index=productPaths.indexOf(localPath(path));
 return index<0?'':(index+1)+'K';
}
export function putField(form,name,value){
 let el=form.elements.namedItem(name);
 if(!el){
  el=document.createElement('input');el.type='hidden';el.name=name;form.append(el);
 }
 el.value=value;
}
export function attribute(form,state){
 putField(form,'PU Guide',state.source);
 putField(form,'Guide placement',state.placement);
 putField(form,'Guide system',state.code);
 putField(form,'Guide application',state.scene);
}
export function passProject(link,state){
 try{
  sessionStorage.setItem(key,JSON.stringify({...state,from:location.pathname,to:link.pathname,created:state.created||Date.now()}));
 }catch{/* Storage can be disabled. Keep ordinary links usable. */}
}
function resumeProject(){
 const path=localPath(location.pathname),code=codeFor(path);
 if(!code&&path!=='/contact/')return;
 let state;
 try{
  state=JSON.parse(sessionStorage.getItem(key));
  if(!state||state.to!==location.pathname)return;
  const ref=new URL(document.referrer);
  if(ref.origin!==location.origin||ref.pathname!==state.from||Date.now()-state.created>1800000)return;
  if(localPath(state.source)!==guidePath||!['1K','2K'].includes(state.code))return;
  if(code?code!==state.code:codeFor(state.from)!==state.code)return;
  sessionStorage.removeItem(key);
 }catch{return}
 const form=document.querySelector('form[data-ajax] textarea[name="Message"]')?.form;
 if(form){
  attribute(form,state);
  const category=form.querySelector('select#interested-product');
  if(category){
   category.value='Waterproof Coatings';
   putField(form,'Specific Product',document.querySelector('h1').textContent.trim());
   category.addEventListener('change',()=>{
    putField(form,'Specific Product',category.value==='Waterproof Coatings'?document.querySelector('h1').textContent.trim():'');
   });
  }
  const message=form.elements.namedItem('Message');
  if(state.brief&&!message.value.trim()){
   message.value=state.brief;message.dispatchEvent(new Event('input',{bubbles:true}));
  }
  form.addEventListener('focusin',()=>window.__track?.('pu_form_start',{placement:state.placement,system:state.code,stage:code?'product':'contact'}),{once:true});
 }
 window.__track?.('pu_guide_arrival',{placement:state.placement,system:state.code,scene:state.scene,stage:code?'product':'contact'});
 if(!code)return;
 document.addEventListener('click',event=>{
  const a=event.target.closest('a[href]');
  if(!a||a.origin!==location.origin||localPath(a.pathname)!=='/contact/')return;
  const src=new URL(a.href).searchParams.get('source');
  if(src&&codeFor(src)!==code)return;
  passProject(a,state);
 },true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',resumeProject,{once:true});
else resumeProject();
