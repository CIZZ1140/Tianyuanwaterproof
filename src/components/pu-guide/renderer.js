import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {build,V,smooth} from './model.js';
export function mount(host){
 const work=host.dataset.kind==='process';
 const q=s=>host.querySelector(s),all=s=>[...host.querySelectorAll(s)];
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 const canvas=renderer.domElement;
 q('.v-canvas').append(canvas);
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFShadowMap;
 renderer.autoClear=false;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-4,4,3,-3,.1,65);
 const pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
 const env=pm.fromScene(room,.05);room.dispose();pm.dispose();
 scene.environment=env.texture;scene.environmentIntensity=.25;
 const key=new T.DirectionalLight(0xfff7e9,1.66);
 key.position.set(4,9,5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);
 Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.5,far:23});
 key.shadow.normalBias=.012;key.shadow.bias=-.00025;
 const rim=new T.DirectionalLight(0xc2dfff,1.04);rim.position.set(-4,3,-4);
 scene.add(key,rim,new T.HemisphereLight(0xf1f7ff,0xbac3d0,1.42));
 const field=q('.v-field'),steps=[0,5,12,22,34,46,54,62,70],reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let models=[],width=1,height=1,mode=work&&field.clientWidth<600?1:0;
 let id=Number(host.dataset.scene||0),time=0,playing=false,flow=false,frame=0,last=0,inside=true;
 let yaw=.51,pitch=.55,zoom=1,split=0,target=0,focus=-1,view=0,transition=1;
 let startPos=V(0,.7,0),aim=startPos.clone(),goal=startPos.clone(),fromZoom=1,toZoom=1;
 const layers=all('[data-layer]'),pins=all('.v-pins button'),notes=all('.v-notes span');
 const mark=(list,idx)=>list.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===idx)));
 let cut=false,earth=false,risk=false,clock=0,tourStage=-1,saved=null,previousWidth=field.clientWidth;
 const plane=new T.Plane(V(0,0,-1),0);
 const pressed=(selector,on)=>q(selector).setAttribute('aria-pressed',String(on));
 function resize(){
  if(work&&previousWidth>=600&&field.clientWidth<600&&mode===0){
   mode=1;host.dataset.mode='1';mark(all('button[data-mode]'),mode);
  }
  previousWidth=field.clientWidth;
  width=field.clientWidth;height=field.clientHeight;
  if(!width||!height)return;
  renderer.setPixelRatio(Math.min(devicePixelRatio,width<600?1.5:1.35,1550/width));
  renderer.setSize(width,height,false);
  invalidate();
 }
 function layout(){
  if(work)host.dataset.mode=String(mode);
  mark(all('button[data-mode]'),mode);
  resize();
 }
// Cap solid box sections only. Hollow fittings keep their open bores.
 const sideSection=()=>id===0||(id===1&&focus===2)||((id===2||id===3)&&focus===0);
 let cutKey='',caps=[];
 function clearCaps(){
  for(const cap of caps){cap.removeFromParent();cap.geometry.dispose()}
  caps=[];cutKey='';
 }
 function sectionCaps(m){
  const next=cut?id+'/'+focus:'';
  if(next===cutKey)return;
  clearCaps();cutKey=next;
  if(!cut)return;
  m.root.updateMatrixWorld(true);
  const axis=sideSection()?'x':'z',u=sideSection()?'z':'x';
  for(const layer of m.layers){
   const candidates=[];
   layer.traverse(o=>{if(o.geometry?.type==='BoxGeometry'&&!o.material.transparent)candidates.push(o)});
   for(const o of candidates){
    const a=o.geometry.attributes.position;
    const points=Array.from({length:a.count},(_,i)=>V().fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld));
    const values=points.map(p=>p[axis]-plane.constant);
    if(Math.max(...values)<=0||Math.min(...values)>=0)continue;
    const idx=o.geometry.index.array,edge=[];
    for(let i=0;i<idx.length;i++){
     const j=idx[i],k=idx[i%3===2?i-2:i+1];
     if((values[j]>0)===(values[k]>0))continue;
     const p=points[j].clone().lerp(points[k],values[j]/(values[j]-values[k]));
     p[axis]-=.0003;
     if(!edge.some(q=>q.distanceToSquared(p)<1e-11))edge.push(p);
    }
    if(edge.length<3)continue;
    const mid=edge.reduce((sum,p)=>sum.add(p),V()).multiplyScalar(1/edge.length);
    const angle=p=>Math.atan2(p.y-mid.y,p[u]-mid[u]);
    edge.sort((a,b)=>angle(a)-angle(b));
    const verts=[],uv=[];
    edge.forEach((p,i)=>{
     for(const v of [mid,p,edge[(i+1)%edge.length]]){
      uv.push(v[u]*.52,v.y*.52);
      verts.push(v.x,v.y-layer.position.y,v.z);
     }
    });
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
    const cap=new T.Mesh(geo,o.material);cap.receiveShadow=true;layer.add(cap);caps.push(cap);
   }
  }
 }

 function load(){
  clearCaps();
  models.forEach(m=>m.dispose());
  models=(work?[-1,-2]:[id]).map(build);
  for(const m of models)scene.add(m.root);
  all('.v-focus>div').forEach((d,i)=>d.hidden=i!==id);
  if(!work){
   q('[data-soil]').hidden=q('[data-outside]').hidden=id!==0;
   q('[data-pond]').hidden=id!==2&&id!==3;
   all('[data-flow] span').forEach((s,i)=>s.hidden=i!==(id===4?1:id===0?2:0));
  }
 }
 function move(point,level){
  startPos.copy(aim);goal.copy(point);fromZoom=zoom;toZoom=level;
  transition=reduce?1:0;
  if(reduce){aim.copy(goal);zoom=level}
  invalidate();
 }
 function focusOn(i){
  if(work)return;
  if(i>=0&&focus<0)saved={point:aim.clone(),zoom,yaw,pitch};
  focus=i;
  q('[data-back]').hidden=i<0;
  mark(all('.v-focus>div:not([hidden]) button'),i);mark(pins,i);
  if(i<0){
   if(saved){yaw=saved.yaw;pitch=saved.pitch;move(saved.point,saved.zoom)}
   else move(V(0,.7,0),1);
   saved=null;
  }else move(V(...models[0].points[i]),cut?2.44:1.99);
 }
 function options(){
  if(work)return;
  pressed('[data-cut]',cut);pressed('[data-soil]',earth);pressed('[data-pond]',risk);pressed('[data-flow]',flow);
  if(cut){yaw=sideSection()?1.28:.22;pitch=.29}
  invalidate();
 }
 function draw(){
  if(!width||!height)return;
  renderer.setScissorTest(false);renderer.clear();
  const pair=work&&mode===0;
  renderer.setScissorTest(true);
  models.forEach((m,i)=>{
   const display=!work||pair||mode===i+1;
   if(!display)return;
   models.forEach(other=>other.root.visible=other===m);
   const w=pair?width/2:width;
   const x=pair?i*w:0;
   renderer.setViewport(x,0,w,height);
   renderer.setScissor(x,0,w,height);

   if(m.pond)m.pond.visible=risk;
   m.update(work?time:clock);
   m.layers.forEach((g,j)=>{
    if(j!==4||!work)g.visible=true;
    if(!layers[j].checked)g.visible=false;
    g.position.y=split*[0,.48,.9,1.32,2.02][j]+(work&&j===4?g.position.y:0);
   });
   if(!work){
    m.effect.visible=flow&&!cut;
    m.effect.position.y=split*2.02;
    if(m.soilGroup)m.soilGroup.visible=earth;

    const pt=m.points[Math.max(0,focus)];
    plane.normal.set(sideSection()?-1:0,0,sideSection()?0:-1);
    plane.constant=pt[sideSection()?0:2]+.004;
    renderer.clippingPlanes=cut?[plane]:[];sectionCaps(m);
   }
   const close=work&&(time<5||(time>=22&&time<34));
   const half=Math.max((close?(time<5?2.82:2.73):(!work&&id===4?4.68:3.88))*height/w, (work?(close?2.13:2.96):3.45)+Math.max(0,pitch-.53)*1.2);
   const scale=(half+(work ? .75 : .96)*split)/zoom;
   camera.left=-scale*w/height;camera.right=-camera.left;camera.top=scale;camera.bottom=-scale;
   const center=aim.clone();center.y+=split*(focus>=0?1.32:.94)+(close ? (time<5?.5:.72) : 0)+(!work&&focus<0 ? .13 : 0);
   camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(15).add(center);
   camera.lookAt(center);camera.updateProjectionMatrix();
   renderer.render(scene,camera);
   if(!work)m.points.forEach((point,k)=>{
    const v=V(...point).add(V(0,split*1.32,0)).project(camera);
    const pin=pins[k];pin.hidden=cut||focus>=0||Math.abs(v.x)>.89||Math.abs(v.y)>.85||(focus>=0&&focus!==k);
    pin.style.left=(v.x+1)*50+'%';pin.style.top=(1-v.y)*50+'%';
    pin.setAttribute('aria-label',q('.v-focus>div:not([hidden])').children[k].textContent);
   });
  });
  if(work){
   const step=steps.filter(t=>t<=time).length-1;
   mark(all('[data-step]'),Math.min(step,7));notes.forEach((n,i)=>n.hidden=i!==Math.min(step,7));
   q('input[type=range]').value=time;q('output').textContent=Math.floor(time)+' / 70';
  }else{
   q('input[type=range]').value=time;q('output').textContent=Math.floor(time)+' / 33';
  }
 }
 // Accumulate unique playback intervals. Skipped or replayed seconds do not count twice.
 const duration=work?70:33;
 let coverage=[],lastMilestone=0;
 function resetCoverage(){coverage=[];lastMilestone=0}
 function recordPlayback(start,end){
   if(end<=start)return;
   let lo=start,hi=end;
   coverage=coverage.filter(([a,b])=>{
     if(b<lo||a>hi)return true;
     lo=Math.min(lo,a);hi=Math.max(hi,b);return false;
   });
   coverage.push([lo,hi]);
   const watched=coverage.reduce((sum,[a,b])=>sum+b-a,0);
   const milestone=Math.floor(4*watched/duration);
   if(milestone>lastMilestone){
     lastMilestone=milestone;
     host.dispatchEvent(new CustomEvent('pu-progress',{detail:{percent:milestone*25,seconds:Math.round(watched)}}));
   }
 }
 function tick(now){
  frame=0;
  const dt=last?Math.min(.12,(now-last)/1000):0;last=now;
  if(playing){
    const start=time;
    time=Math.min(duration,time+dt);
    recordPlayback(start,time);
    if(work&&time>=65){target=smooth((time-65)/4);mark(all('[data-view]'),1)}
    if(!work)tour();
    if(time===(work?70:33))play(false);
  }
  if(!reduce&&(playing||flow))clock+=dt;
  if(transition<1){
    transition=Math.min(1,transition+dt*2.7);
    aim.lerpVectors(startPos,goal,smooth(transition));zoom=fromZoom+(toZoom-fromZoom)*smooth(transition);
  }
  split=reduce?target:split+Math.sign(target-split)*Math.min(Math.abs(target-split),dt*1.65);
  draw();
  if(playing||(flow&&!reduce)||split!==target||transition<1)invalidate();
  else last=0;
 }
 function invalidate(){if(!frame&&inside&&!document.hidden)frame=requestAnimationFrame(tick)}
 function play(on){
   playing=on;host.dataset.playing=String(on);
   if(work)q('[data-play]').setAttribute('aria-label',on?q('[data-play] span').textContent:playLabel);
   else {q('[data-tour]').hidden=on;q('[data-pause]').hidden=!on}
   invalidate();
 }
 const playLabel=work?q('[data-play]').getAttribute('aria-label'):'';
 function viewMode(i){
   view=i;target=i===1?1:0;mark(all('[data-view]'),i);
   layers.forEach((b,j)=>b.checked=i!==2||j===0||j===3);
   invalidate();
 }
 function reset(){
   saved=null;cut=false;options();focusOn(-1);yaw=.51;pitch=.55;move(V(0,.7,0),1);
 }
 function jump(t,start=false){
   if(t===0&&start)resetCoverage();
   time=t;viewMode(t>65?1:0);target=smooth((t-65)/4);
   split=target;last=0;play(start);
 }
 function tour(){
   const stage=[0,4,8,14,20,26,30].filter(x=>x<=time).length-1;
   if(stage===tourStage)return;
   tourStage=stage;
   risk=false;earth=id===0&&stage===0;flow=stage===5;cut=stage>=2&&stage<=4;
   viewMode(stage===1?1:0);
   if(cut&&id!==4&&!(id===2&&stage!==3)&&!(id===3&&stage===2))layers[4].checked=false;
   if(cut){focusOn(stage-2)}else reset();
   options();
 }
 load();layout();reset();
 if(work){
  all('button[data-mode]').forEach((b,i)=>b.onclick=()=>{mode=i;layout()});
  all('[data-step]').forEach((b,i)=>b.onclick=()=>jump([3,7,20,25,41,53.5,56,70][i]));
  q('input[type=range]').oninput=e=>jump(+e.target.value);
  q('[data-play]').onclick=()=>playing?play(false):time>=70?jump(0,true):play(true);
  q('[data-restart]').onclick=()=>jump(0,true);
  jump(reduce?41:0,!reduce);
 }else{
  function select(i){
    play(false);tourStage=-1;
    if(i===focus||i<0){cut=false;focusOn(-1)}else focusOn(i);
    options();
  }
  all('[data-focus]').forEach(b=>b.onclick=()=>select(+b.dataset.focus));
  pins.forEach((b,i)=>b.onclick=()=>select(i));
  q('[data-back]').onclick=()=>select(-1);
  q('[data-cut]').onclick=()=>{
   play(false);cut=!cut;
   if(cut){flow=false;if(focus<0)focusOn(0);else focusOn(focus)}
   else {yaw=saved?.yaw??.51;pitch=saved?.pitch??.55;if(focus>=0)focusOn(focus)}
   options();
  };
  q('[data-flow]').onclick=()=>{play(false);flow=!flow;if(flow){cut=false;earth=false;reset()}options()};
  q('[data-soil]').onclick=()=>{play(false);earth=!earth;if(earth){cut=flow=false;layers[4].checked=true;reset()}options()};
  q('[data-pond]').onclick=()=>{play(false);risk=!risk;if(risk){cut=flow=false;layers[4].checked=true;reset()}options()};
  q('[data-tour]').onclick=()=>{if(time>=33){time=0;resetCoverage()}tourStage=-1;tour();play(true)};
  q('[data-pause]').onclick=()=>{play(false);if(flow){flow=false;tourStage=-1;options()}};
  q('input[type=range]').oninput=e=>{play(false);time=+e.target.value;tourStage=-1;tour()};
  options();
 }
 all('[data-view]').forEach((b,i)=>b.onclick=()=>{
  play(false);cut=flow=earth=risk=false;reset();options();viewMode(i);
  if(work)time=i===1?70:65;
 });
 layers.forEach(b=>b.onchange=()=>{play(false);view=-1;mark(all('[data-view]'),-1);invalidate()});
 all('[data-tip]').forEach((b,i)=>b.onclick=()=>{mark(all('[data-tip]'),i);all('.v-info span').forEach((n,j)=>n.hidden=i!==j)});
 q('[data-fold]').onclick=()=>{const open=host.dataset.open!=='true';host.dataset.open=String(open);q('[data-fold]').setAttribute('aria-expanded',String(open))};
 q('[data-touch]').onclick=()=>{host.dataset.touching=String(host.dataset.touching!=='true');pressed('[data-touch]',host.dataset.touching==='true')};
 q('[data-reset]').onclick=reset;
 function magnify(f){transition=1;zoom=Math.max(.65,Math.min(3,zoom*f));invalidate()}
 all('[data-zoom]').forEach(b=>b.onclick=()=>magnify(+b.dataset.zoom));
 const fingers=new Map();
 const distance=()=>{const [a,b]=fingers.values();return Math.hypot(a.x-b.x,a.y-b.y)};
 canvas.onpointerdown=e=>{
  if(e.pointerType==='touch'&&host.dataset.touching!=='true')return;
  canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 };
 canvas.onpointermove=e=>{
  const old=fingers.get(e.pointerId);if(!old)return;
  const n=fingers.size,previous=n===2?distance():0;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(n===2&&previous>0)magnify(distance()/previous);
  if(n===1){yaw-=(e.clientX-old.x)*.009;pitch=Math.max(.12,Math.min(1.44,pitch+(e.clientY-old.y)*.008));invalidate()}
 };
 canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>fingers.delete(e.pointerId);
 canvas.addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(-.001*e.deltaY))},{passive:false});
 const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(field);
 const visible=new IntersectionObserver(entries=>{inside=entries[0].isIntersecting;host.dataset.onscreen=String(inside);last=0;if(inside)invalidate();else{cancelAnimationFrame(frame);frame=0}});
 visible.observe(host);
 const resume=()=>{last=0;invalidate()};
 document.addEventListener('visibilitychange',resume);
 function release(){
  clearCaps();
  inside=false;host.dataset.onscreen="false";cancelAnimationFrame(frame);resizeObserver.disconnect();visible.disconnect();
  document.removeEventListener('visibilitychange',resume);
  models.forEach(m=>m.dispose());key.shadow.dispose();env.dispose();renderer.dispose();canvas.remove();
 }
 canvas.addEventListener('webglcontextlost',()=>{release();host.dispatchEvent(new Event('no3d'))},{once:true});
 draw();
 return index=>{if(index!==id){id=index;time=clock=0;resetCoverage();tourStage=-1;play(false);cut=earth=risk=flow=false;load();viewMode(0);reset();options();split=0;draw()}};
}
