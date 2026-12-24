import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const pi=Math.PI;
export const V=(...p)=>new T.Vector3(...p);
export const clamp=x=>Math.max(0,Math.min(1,x));
export const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const shared=new Map();
function cache(name,make){
 if(!shared.has(name))shared.set(name,make());
 return shared.get(name);
}
function material(color,opt={}){return new T.MeshStandardMaterial({color,side:T.DoubleSide,...opt})}
function tint(t){return typeof t==='object'?t:cache(t,()=>material(t))}
function group(p,x=0,y=0,z=0){
 const g=new T.Group();g.position.set(x,y,z);p.add(g);return g;
}
function mesh(p,geo,m,x=0,y=0,z=0){
 const o=new T.Mesh(geo,tint(m));o.position.set(x,y,z);o.receiveShadow=true;o.castShadow=true;p.add(o);return o;
}
function box(p,m,x,y,z,w,h,d,bevel=0){
 const a=mesh(p,bevel?cache([w,h,d,bevel].join(),()=>new RoundedBoxGeometry(w,h,d,2,bevel)):cache('cube',()=>new T.BoxGeometry()),m,x,y,z);
 if(!bevel)a.scale.set(w,h,d);
 return a;
}
function cyl(p,m,x,y,z,r,h,ratio=1){
 const a=mesh(p,cache('c'+ratio,()=>new T.CylinderGeometry(1,ratio,1,40)),m,x,y,z);
 a.scale.set(r,h,r);return a;
}
function ring(p,m,y,r,d){
 const a=mesh(p,cache('r'+r+','+d,()=>new T.TorusGeometry(r,d,10,56)),m,0,y,0);
 a.rotation.x=pi/2;return a;
}
function tube(p,m,points,r){
 const a=mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>V(...v))),32,r,9,false),m);
 a.userData.unique=true;return a;
}
function label(text,color){
 return cache('label'+text,()=>{
 const c=document.createElement('canvas');c.width=768;c.height=256;
 const ctx=c.getContext('2d');
 ctx.fillStyle='#f3f7fb';ctx.fillRect(0,0,768,256);
 ctx.fillStyle='#0b2b4f';ctx.fillRect(0,62,768,129);
 ctx.textAlign='center';ctx.font='italic 900 38px Arial';ctx.fillText('TIANYUAN',384,47);
 ctx.fillStyle='white';ctx.font='900 48px Arial';ctx.fillText('PU',384,122);
 ctx.font='bold 24px Arial';ctx.fillText('WATERPROOF',384,164);
 ctx.fillStyle=color;ctx.fillRect(0,195,768,61);
 ctx.fillStyle='white';ctx.font='900 43px Arial';ctx.fillText(text,384,242);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 return material(0xffffff,{map,roughness:.43});
 });
}
const steel=material(0xadbcca,{metalness:.42,roughness:.32}),navy=0x132c48,red=0xc82936,amber=0xe38b32;
const wet=material(0x0474ba,{roughness:.19}),blue=material(0x105a9b,{roughness:.52});
const weave=document.createElement('canvas');weave.width=weave.height=64;
const pen=weave.getContext('2d');pen.fillStyle='#138070';pen.fillRect(0,0,64,64);
pen.fillStyle='#6ad3bb';
for(let i=0;i<64;i+=8){pen.fillRect(i,0,2,64);pen.fillRect(0,i,64,2)}
const fabric=new T.CanvasTexture(weave);fabric.wrapS=fabric.wrapT=T.RepeatWrapping;fabric.repeat.set(6,3);fabric.colorSpace=T.SRGBColorSpace;
const trim=material(0xffffff,{map:fabric,bumpMap:fabric,bumpScale:.018}),grout=0x888d93;
const aggregate=texture(5,208,44,2300),sand=texture(17,232,23,530);
const concrete=material(0xc9ced1,{map:aggregate,bumpMap:aggregate,bumpScale:.07});
const tile=material(0xe7dfcf,{map:sand,roughness:.49});
const soil=material(0x99745a,{map:aggregate});
const glass=material(0x86b6cd,{transparent:true,opacity:.36,roughness:.2,depthWrite:false});
function pail(parent,x,y,z,tag,scale=1){
 const p=group(parent,x,y,z);p.rotation.y=.46;p.scale.setScalar(scale);
 const shell=mesh(p,cache('shell',()=>new T.CylinderGeometry(.58,.53,1.12,48,1,true)),tag?label(tag,tag==='B'?'#d95417':'#0768b4'):steel,0,.6,0);
 shell.rotation.y=pi;
 mesh(p,cache('lining',()=>new T.CylinderGeometry(.573,.523,1.12,48,1,true)),steel,0,.6,0);
 cyl(p,steel,0,.043,0,.53,.025);
 for(const h of [.05,1.12,1.18])ring(p,steel,h,h<1?.53:.58,.028);
 const lid=group(p,0,1.2,0);
 cyl(lid,steel,0,0,0,.58,.047);
 ring(lid,navy,.023,.51,.015);
 const surface=new T.RingGeometry(.001,1,48,14);
 surface.rotateX(-pi/2);
 const liquid=mesh(p,surface,tag==='B'?amber:wet);
 liquid.userData.unique=true;
 const attr=surface.attributes.position,flat=attr.clone();
 let prev;
 function fill(level){
  const slope=Math.tan(p.rotation.z);
  if(prev===level+slope)return;
  prev=level+slope;liquid.visible=level>.012;
  const intercept=Math.abs(slope)>.52?1.16-Math.abs(slope)*.57:level;
  for(let i=0;i<attr.count;i++){
   const x=flat.getX(i),z=flat.getZ(i);
   const y=Math.max(.06,Math.min(1.16,(intercept-.522*slope*x)/(1+.042*slope*x)));
   const r=.522+y*.042;
   attr.setXYZ(i,x*r,y,z*r);
  }
  attr.needsUpdate=true;surface.computeVertexNormals();surface.computeBoundingSphere();
 }
 fill(.86);
 tube(p,steel,[[-.56,.92,0],[-.61,.82,.22],[-.44,.62,.47],[0,.5,.58],[.44,.62,.47],[.61,.82,.22],[.56,.92,0]],.014);
 box(p,navy,0,.5,.59,.4,.071,.075,.03);
 return {p,lid,liquid,fill};
}
function roller(parent){
 const g=group(parent);
 const nap=cache('nap',()=>material(0x56baff,{map:texture(7,232,72,950)}));
 const drum=cyl(g,nap,0,0,0,.14,.97);drum.rotation.x=pi/2;
 for(const side of [-1,1])cyl(g,navy,0,0,.49*side,.12,.025).rotation.x=pi/2;
 tube(g,steel,[[0,0,0],[0,0,.54],[.03,.15,.56],[.23,.35,.56],[.29,.43,.47],[.29,.43,.05],[.35,.52,0],[.65,.92,0]],.029);
 const grip=group(g,.78,1.1,0);grip.rotation.z=-.63;
 cyl(grip,red,0,0,0,.096,.83);cyl(grip,navy,0,.4,0,.1,.08);
 for(let i=0;i<4;i++)cyl(grip,navy,0,.15+i*.047,0,.098,.017);
 return {g,drum};
}
function floorTiles(parent,w,d,y,cols,rows,skip=-1,x=0,z=0){
 const a=w/cols,b=d/rows;
 for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)if(i+cols*j!==skip){
  box(parent,tile,x-w/2+(i+.5)*a,y,z-d/2+(j+.5)*b,a-.018,.09,b-.018,.012);
 }
}
function route(g,from,to,n){
 const a=V(...from),b=V(...to),delta=b.clone().sub(a);
 const arrows=[];
 for(let i=0;i<n;i++){
  const q=group(g);
  for(const sign of [-1,1])box(q,0x05cee2,0,0,sign*.075,.26,.04,.065).rotation.y=sign*.63;
  q.rotation.y=-Math.atan2(delta.z,delta.x);arrows.push(q);
 }
 return t=>arrows.forEach((o,i)=>o.position.copy(a).addScaledVector(delta,(i/n+t*.26)%1));
}
export function build(type){
 const root=new T.Group();
 const layers=Array.from({length:5},()=>group(root));
 const effect=group(root);
 const animation=type<0?workflow(layers,effect,-type):assembly(layers,effect,type);
 return {root,layers,effect,...animation,dispose(){
  root.traverse(o=>{if(o.userData.unique)o.geometry.dispose()});
  animation.disposeExtra?.();root.removeFromParent();
 }};
}
// Each rectangular patch shares the same elevation function, including the cut edges.
function deck(parent,mat,y,h,holes=[],rise=()=>0,bounds=[-2.8,2.8,-1.8,1.8],grid=1){
 const [a,b,c,d]=bounds;
 const cuts=(lo,hi,k)=>[lo,hi,...holes.flatMap(p=>[-p[2],0,p[2]].map(r=>p[k]+r)).filter(v=>lo<v&&v<hi)].sort((a,b)=>a-b);
 const xs=cuts(a,b,0),zs=cuts(c,d,1);
 const parts=[];
 for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
  const x=(xs[i-1]+xs[i])/2,z=(zs[j-1]+zs[j])/2,w=xs[i]-xs[i-1],depth=zs[j]-zs[j-1];
  if(w*depth<1e-7||holes.some(([u,v,r])=>Math.abs(x-u)<r&&Math.abs(z-v)<r))continue;
  const geo=new T.BoxGeometry(w,h,depth,grid,1,grid),attr=geo.attributes.position;
  for(let n=0;n<attr.count;n++)attr.setY(n,attr.getY(n)+rise(x+attr.getX(n),z+attr.getZ(n)));
  geo.computeVertexNormals();
  const o=mesh(parent,geo,mat,x,y+h/2,z);o.userData.unique=true;parts.push(o);
 }
 return parts;
}
function annulus(p,m,y,r,inner,h,square=false){
 const shape=new T.Shape();
 if(square){shape.moveTo(-r,-r);shape.lineTo(r,-r);shape.lineTo(r,r);shape.lineTo(-r,r);shape.closePath()}
 else shape.absarc(0,0,r,0,2*pi,false);
 const hole=new T.Path();hole.absarc(0,0,inner,0,2*pi,true);shape.holes.push(hole);
 const o=mesh(p,new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:24}),m,0,y,0);
 o.rotation.x=-pi/2;o.userData.unique=true;
}
function penetration(l,x,z,y,height=1.35){
 const [b,p,r,c,f]=l.map(g=>group(g,x,y,z));
 annulus(b,concrete,-.64,.27,.245,.64,true);
 annulus(b,steel,-.72,.243,.211,1.05);
 annulus(b,0xc3cfd8,-.92,.16,.128,height+.92);
 annulus(b,navy,.18,.211,.16,.15);
 annulus(p,amber,0,.27,.244,.024,true);
 annulus(r,trim,.024,.45,.241,.029);
 annulus(r,trim,.05,.26,.243,.26);
 annulus(c,blue,.053,.27,.24,.074,true);
 annulus(c,blue,.122,.289,.255,.19);
 ring(c,steel,.31,.275,.021);
 annulus(f,grout,.127,.27,.254,.1,true);
}
function outlet(l,x,z){
 const [b,p,r,c,f]=l.map(g=>group(g,x,0,z));
 annulus(b,concrete,-.64,.34,.219,.6,true);
 annulus(b,steel,-1,.215,.165,.98);
 annulus(b,steel,-.04,.34,.165,.064,true);
 annulus(p,amber,.024,.34,.185,.008,true);
 annulus(r,trim,.032,.49,.18,.024);
 annulus(c,blue,.056,.34,.17,.071,true);
 annulus(c,steel,.127,.238,.165,.036);
 annulus(f,steel,.163,.19,.165,.058);
 annulus(f,steel,.218,.338,.27,.033,true);
 for(let k=-4;k<=4;k++)box(f,steel,k*.056,.235,0,.032,.026,2*Math.sqrt(.27**2-(k*.056)**2)+.018,.006);
}
function mixer(p){
 const q=group(p),rotor=group(q);
 cyl(rotor,steel,0,.49,0,.022,1.08);
 for(const s of [-1,1]){
  tube(rotor,steel,Array.from({length:22},(_,i)=>[s*.148*Math.cos(i*.17),i*.015,s*.148*Math.sin(i*.17)]),.021);
  box(q,navy,s*.22,1.33,0,.27,.078,.108,.025);
  cyl(q,red,s*.34,1.24,0,.058,.29);
 }
 for(const y of [0,.315]){ring(rotor,steel,y,.15,.015);box(rotor,steel,0,y,0,.3,.028,.029)}
 cyl(q,steel,0,1.03,0,.08,.19);
 box(q,red,0,1.27,0,.31,.38,.32,.061);
 for(let i=0;i<4;i++)box(q,navy,0,1.17+i*.043,.161,.21,.015,.015);
 return {q,rotor};
}
function assembly(l,e,id){
 const [base,prime,band,coat,top]=l,flows=[];
 let points,soilGroup,pond;const depress=[];
 if(id===0){
  // Positive local Y of this wall faces the backfill (+Z).
  const wall=l.map(g=>{const w=group(g,0,1.24,-.53);w.rotation.x=pi/2;return w});
  const hole=[1.28,.07,.27],panel=[-2.8,2.8,-1.48,1.24];
  [concrete,amber,trim,blue,tile].forEach((mat,i)=>{
   if(i!==2)deck(wall[i],mat,[-.64,0,0,.053,.127][i],[.64,.024,0,.074,.12][i],[hole],undefined,panel);
  });
  penetration(wall,1.28,.07,0,1.97);
  box(base,concrete,0,-.32,0,5.6,.64,3.6);
  for(const [g,m,y,h] of [[prime,amber,.012,.024],[band,trim,.038,.028],[coat,blue,.09,.074],[top,tile,.18,.106]]){
   if(g===band)box(g,m,0,y,-.34,5.6,h,.38);else box(g,m,0,y,.635,5.6,h,2.33);
  }
  box(band,trim,0,.22,-.49,5.6,.41,.027);
  box(base,navy,-1.07,1.36,-.856,.049,2.72,.652);
  box(band,trim,-1.07,1.36,-.49,.39,2.72,.027);
  for(let i=1;i<7;i++)box(top,grout,-2.8+i*.8,1.45,-.281,.016,2.52,.009);
  for(let i=1;i<4;i++)box(top,grout,0,.23+i*.62,-.281,5.6,.016,.009);
  soilGroup=group(top);
  for(let i=0;i<14;i++){
   const x=-2.6+i*.4,h=1.9-.39*(x+2.6)/2;
   if(i===9||i===10){
    box(soilGroup,soil,x,.55,.76,.4,.62,2.06);continue;
   }
   box(soilGroup,soil,x,h/2+.24,.76,.4,h,2.06);
  }
  for(let i=0;i<3;i++)flows.push(route(e,[-1.9+i*1.55,1.02+i*.46,1.72],[-1.9+i*1.55,1.02+i*.46,-.22],4));
  points=[[-1.98,.2,-.27],[1.28,1.17,-.35],[-1.07,1.66,-.39]];
 }else if(id<4){
  const roof=id===3,bal=id===2,dx=1.69,dz=.87,px=-1.76,pz=-.86;
  const holes=[[dx,dz,.34]];if(!bal)holes.push([px,pz,.27]);
  const rise=(x,z)=>(!bal&&Math.abs(x-px)<.271&&Math.abs(z-pz)<.271) ? .053*(dx-px+dz-pz-.68):.053*(Math.max(0,Math.abs(x-dx)-.34)+Math.max(0,Math.abs(z-dz)-.34));
  deck(base,concrete,-.64,.64,holes,rise);
  deck(prime,amber,0,.024,holes,rise);
  deck(coat,blue,.053,.074,holes,rise);
  deck(top,grout,.127,.045,holes,rise);
  for(let i=0;i<5;i++)for(let j=0;j<4;j++){
   const local=(bal||roof)&&i>=1&&i<=2&&j>=2;
   const patches=deck(top,tile,.172,.082,holes,rise,[-2.79+i*1.12,-1.69+i*1.12,-1.79+j*.9,-.91+j*.9],local?12:1);
   if(local)for(const o of patches){
    const a=o.geometry.attributes.position;
    const b=a.clone();
    for(let n=0;n<a.count;n++){
     const u=(o.position.x+a.getX(n)+.68)/.69,v=(o.position.z+a.getZ(n)-.85)/.61;
     if(u*u+v*v<1&&a.getY(n)>.04)b.setY(n,a.getY(n)-.069*(1-u*u-v*v));
    }
    o.geometry.morphAttributes.position=[b];o.updateMorphTargets();depress.push(o);
   }
  }
  outlet(l,dx,dz);
  if(!bal)penetration(l,px,pz,rise(px,pz));
  const h=roof?1.64:2.12;
  box(base,concrete,0,(h-.64)/2,-1.96,5.6,h+.64,.32);
  for(const [g,m,z,d,t] of [[prime,amber,-1.79,.02,.88],[band,trim,-1.76,.04,.69],[coat,blue,-1.71,.062,roof?1.32:.96],[top,tile,-1.635,.08,roof?1.16:.92]]){
   box(g,m,0,t/2,z,5.6,t,d);
  }
  deck(band,trim,.024,.029,[],(x,z)=>rise(x,z),[-2.8,2.8,-1.8,-1.44],6);
  if(bal){
   box(base,concrete,-1.25,.375,-1.46,2.15,.364,.37);
   box(coat,blue,-1.25,.59,-1.46,2.19,.067,.415);
   box(coat,blue,-1.25,.421,-1.25,2.19,.34,.05);
  }
  if(roof){
   box(top,steel,0,h+.026,-1.96,5.84,.068,.62);
   for(const z of [-2.25,-1.67])box(top,steel,0,h-.055,z,5.84,.153,.042);
   box(coat,steel,0,1.27,-1.659,5.61,.125,.048);
   box(coat,navy,0,1.348,-1.685,5.6,.04,.1);
   for(let i=0;i<10;i++)cyl(coat,navy,-2.53+i*.56,1.27,-1.63,.021,.022).rotation.x=pi/2;
  }else{
   const door=group(top,bal?-1.25:0,0,bal?-1.43:1.66);
   box(door,steel,0,bal?.755:.608,0,2.1,bal?.26:.31,.28,.02);
   for(const x of [-.98,.98])box(door,navy,x,1.32,0,.075,1.34,.1);
   box(door,glass,0,1.46,0,1.9,1,.05);
   if(!bal){
    box(coat,blue,0,.39,1.75,2.23,.42,.095);
    box(top,glass,.22,1.27,-.67,.039,1.74,1.74);
    box(top,steel,.22,2.14,-.67,.06,.05,1.74);
    tube(top,steel,[[1.79,1.72,-1.8],[1.79,1.72,-1.31],[1.79,1.61,-1.22]],.033);
    cyl(top,steel,1.79,1.59,-1.22,.227,.043);
   }else{
    const drip=group(top);
    deck(drip,steel,.175,.05,[],rise,[-2.8,2.8,1.8,2],12);
    deck(drip,steel,.04,.14,[],rise,[-2.8,2.8,1.96,2],12);

    for(const x of [-2.5,0,2.5]){
     box(base,navy,x,-.17,1.828,.23,.34,.075);
     box(top,steel,x,.72,2.03,.069,1.91,.069);
     box(top,steel,x,-.17,1.944,.09,.083,.21);
    }
    box(top,steel,0,1.68,2.03,5.28,.08,.094);
    box(top,glass,0,1,2.03,5,.99,.032);
   }
  }
  pond=cyl(top,cache('water',()=>material(0x0088c5,{transparent:true,opacity:.76,roughness:.09})),-.51,rise(-.68,.85)+.232,.85,.59,.008);
  pond.scale.z=.85;pond.visible=false;
  for(const [x,z] of [[-2.42,1.27],[-.84,-1.2],[2.24,-1.33]])flows.push(route(e,[x,rise(x,z)+.368,z],[dx,.322,dz],5));
  points=bal?[[-1.25,.88,-1.32],[dx,.23,dz],[2.47,.18,1.93]]:roof?[[.3,1.3,-1.68],[dx,.23,dz],[px,.64,pz]]:[[dx,.23,dz],[px,.64,pz],[.7,.48,-1.65]];
 }else{
  box(base,concrete,0,-.32,0,7,.64,4.6);
  for(const x of [-3,0,3]){
   box(base,concrete,x,1.26,-1.93,.43,2.52,.46);
   box(base,amber,x,.54,-1.93,.445,.39,.479);
   box(base,navy,x,.55,-1.93,.456,.14,.493);
   box(base,steel,x,2.036,-1.24,.074,.087,1.3);
   for(const z of [-1.21,-.83]){
    const support=group(base,x,2.19,z);support.rotation.z=pi/2;ring(support,steel,0,.113,.026);
   }
  }
  for(const z of [-1.21,-.83]){
   cyl(base,red,0,2.19,z,.09,6.89).rotation.z=pi/2;
   tube(base,red,[[2.15,2.19,z],[2.15,2.19,z+.34],[2.15,1.98,z+.51],[2.15,1.89,z+.51]],.054);
  }
  for(let i=0;i<6;i++){
   const x=-.91+i%3*1.72,z=i<3?-.95:1.26;
   box(prime,amber,x,.016,z,1.68,.032,1.27);
   box(band,trim,x-.76,.044,z,.134,.023,1.27);
   if(i<5)box(coat,i<3?blue:wet,x,.079,z,1.664,.062,1.255);
   if(i===5){
    const stripe=box(coat,wet,x,.079,z,1,.062,1.255),tool=roller(coat);
    tool.g.scale.setScalar(.77);
    flows.push(t=>{
     const u=.15+.73*smooth((t%8)/6);
     stripe.scale.x=u*1.66;stripe.position.x=x-.83+.83*u;
     tool.g.position.set(x-.83+1.66*u,.218,z);tool.drum.rotation.y=-u*15;
    });
   }
   const sign=group(base,x,.115,z+.42);
   box(sign,navy,0,.18,0,.34,.36,.035,.015);
   const c=document.createElement('canvas');c.width=c.height=96;
   const ctx=c.getContext('2d');ctx.fillStyle='#12314c';ctx.fillRect(0,0,96,96);ctx.fillStyle='white';ctx.font='bold 76px Arial';ctx.fillText('ABCDEF'[i],20,76);
   box(sign,cache('zone'+i,()=>material(0xffffff,{map:new T.CanvasTexture(c)})),0,.18,.023,.32,.32,.012);
   if(i===0||i===1)floorTiles(top,1.68,1.27,.16,3,2,-1,x,z);
  }
  for(const x of [-1.68,1.59]){
   for(const z of [.47,2]){
    box(base,navy,x,.042,z,.29,.084,.29);cyl(base,0xfd5820,x,.26,z,.041,.4,3);cyl(base,0xffffff,x,.29,z,.082,.075);
   }
  }
  box(base,amber,-.045,.38,.47,3.27,.081,.024);
  for(let i=0;i<5;i++)box(base,soil,-2.69,.078,-1.39+i*.234,1.28,.156,.195);
  for(let i=0;i<4;i++)pail(base,-3+i%2*.61,.16,-1.23+Math.floor(i/2)*.59,i%2?'B':'A',.46);
  const bucket=pail(base,-2.65,0,1.21,'A',.77);bucket.lid.visible=false;
  const drill=mixer(base);drill.q.position.set(-2.65,.38,1.21);
  const cart=group(base,-1.99,0,.06);
  box(cart,steel,0,.191,0,.68,.082,.462);
  for(const x of [-.24,.24])for(const z of [-.2,.2])cyl(cart,navy,x,.08,z,.083,.061).rotation.x=pi/2;
  box(cart,navy,-.32,.47,0,.046,.54,.45);
  pail(cart,0,.24,0,'A',.36);
  const check=group(coat,2.11,.12,-1.13);box(check,amber,0,.12,0,.24,.24,.16,.02);box(check,navy,0,.15,.086,.17,.088,.01);
  flows.push(route(e,[-1.55,.147,.01],[3.27,.147,.01],8),t=>drill.rotor.rotation.y=t*8);
  points=[[-2.65,.81,1.21],[.74,.2,1.19],[2.11,.28,-1.13]];
 }
 return {points,soilGroup,pond,update(t){for(const o of depress)o.morphTargetInfluences[0]=pond.visible?1:0;for(const f of flows)f(t)}};
}
function workflow(l,e,kind){
 const [base,prime,band,coat,top]=l;
 const source=group(base),platform=group(base);
 const kits=kind===1?[pail(source,0,0,0,'1K',1.55)]:[pail(source,-1.13,0,0,'A',1.34),pail(source,1.13,0,0,'B',1.34)];
 const pan=pail(source,0,0,.53,'',1.19);pan.lid.visible=false;
 const blend=wet.clone();pan.liquid.material=blend;
 const stir=mixer(source),waves=group(source);
 for(let i=0;i<5;i++)ring(waves,i%2?0x8edcff:0x147ab8,.004*i,.098+i*.083,.013).scale.x=.84;
 const shadow=cyl(source,0xd4e0eb,0,-.034,0,1,.042);
 shadow.scale.x=kind===1?1.17:2.25;shadow.scale.z=kind===1?1.17:1.48;
 const px=-2.32,pz=-1.38,hole=[[px,pz,.27]];
 deck(platform,concrete,-.64,.64,hole);
 box(platform,concrete,0,.32,-1.96,5.6,1.91,.32,.022);
 const seal=[platform,prime,band,coat,top].map(g=>group(g));
 penetration(seal,px,pz,0,.99);
 const primer=group(prime);
 deck(primer,amber,0,.024,hole,undefined,[-2.8,2.8,-1.8,-.145]);
 deck(primer,amber,0,.024,[],undefined,[-2.8,2.8,.825,1.8]);
 const finalStrip=box(primer,amber,0,.012,.34,1,.024,.97);
 const primerTool=roller(e);
 primerTool.drum.material=tint(amber);
 const corner=group(band);deck(corner,trim,.024,.029,hole,undefined,[-2.8,2.8,-1.8,-1.28]);
 const rise=box(coat,blue,0,.42,-1.755,5.6,.79,.07);
 const edge=group(coat);deck(edge,blue,.053,.064,hole,undefined,[-2.8,-1.84,-1.8,-.9]);
 const scan=group(e);
 box(scan,navy,0,.117,0,.38,.218,.58,.041);
 box(scan,0x5ad9cb,0,.231,-.06,.289,.015,.23);
 for(const x of [-.1,0,.1])cyl(scan,amber,x,.238,.149,.028,.012);
 const scale=group(source);
 box(scale,navy,0,.055,.59,1.74,.11,1.83,.05);
 box(scale,steel,0,.12,.56,1.61,.036,1.58);
 box(scale,0x45c8bb,0,.112,1.416,.58,.025,.121);
 const broom=group(e);box(broom,soil,0,.15,0,.24,.1,1.62);
 for(let i=-15;i<=15;i++)box(broom,navy,0,.055,i*.052,.211,.11,.04);
 cyl(broom,steel,.32,.86,0,.049,1.61).rotation.z=-.42;
 const brush=group(e);
 box(brush,navy,0,.48,0,.17,.75,.14,.042);
 box(brush,steel,0,.13,0,.45,.22,.12);
 for(let i=-9;i<=9;i++)box(brush,wet,i*.024,-.095,0,.023,.249+.012*Math.cos(i),.12);
 const tool=roller(e);
 const pour=pail(e,0,0,0,kind===1?'1K':'',.8);pour.lid.visible=false;
 const pool=cyl(e,wet,-1.55,.077,-1.27,.5,.025);
 function jet(mat){
  const g=group(e),bits=Array.from({length:10},()=>cyl(g,mat,0,0,0,.056,1));
  return (p,sign,b,on)=>{
   g.visible=on;if(!on)return;
   p.updateMatrix();
   const a=V(sign*.58,1.18,0).applyMatrix4(p.matrix);
   let last=a;
   bits.forEach((o,i)=>{
    const u=(i+1)/10,next=a.clone().lerp(b,u);
    next.y=a.y+(b.y-a.y)*u*u;
    const dir=next.clone().sub(last);o.position.copy(last).lerp(next,.5);o.scale.y=dir.length()+.019;
    o.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());last=next;
   });
  };
 }
 const jets=kind===1?[jet(wet)]:[jet(wet),jet(amber)],pourJet=jet(wet);
 const comb=group(e);box(comb,steel,0,.26,0,.58,.32,.038,.015);
 for(let i=0;i<9;i++)box(comb,navy,-.24+i*.06,.07+i*.003,0,.026,.107-i*.006,.036);
 const inspect=group(e);
 ring(inspect,navy,.19,.32,.028);cyl(inspect,glass,0,.19,0,.317,.025);
 box(inspect,red,.57,.19,0,.54,.06,.085);
 const reaction=group(e),links=group(reaction);
 if(kind===2)for(let i=0;i<13;i++){
  for(const j of [i+1,i+5])if(j<13){
   const x=(i%5-2)*.92,z=(i%3-1)*.89,u=(j%5-2)*.92,v=(j%3-1)*.89;
   if(Math.hypot(x-u,z-v)<1.4)tube(links,0x75d5ec,[[x,.34,z],[u,.34,v]],.018);
  }
 }
 const vapor=Array.from({length:13},(_,i)=>{
  const g=group(reaction,(i%5-2)*.92,0,(i%3-1)*.89);
  if(kind===1)tube(g,0x5abada,[[0,0,0],[.08,.16,0],[-.06,.31,0],[0,.5,0]],.016);
  else{
   for(const s of [-1,1]){const b=mesh(g,cache('mol',()=>new T.SphereGeometry(.08,16,12)),s===1?amber:0x37bde7);b.position.x=s*.17}
   box(g,navy,0,0,0,.34,.027,.027);
  }
  return g;
 });
 deck(top,tile,.13,.105,hole);
 for(let i=0;i<6;i++)box(top,tile,(i-2.5)*.932,.47,-1.68,.921,.55,.071,.012);
 const grow=(bar,a,b,k)=>{
  const f=clamp(k);bar.visible=f>.001;bar.scale.x=Math.max(.001,Math.abs(b-a)*f);bar.position.x=a+(b-a)*f/2;
 };
 // The tool and wet edge use the same signed segment. Leave the pipe bay to the brush.
 const passes=[0,1].map(n=>Array.from({length:4},(_,j)=>box(coat,wet,0,.07+n*.045,-1.35+.9*j,1,.045,.9)));
 function roll(n,u){
  const row=Math.min(3,Math.floor(u));
  passes[n].forEach((o,j)=>{
   const left=j===0?-1.84:-2.8,back=(j+n)%2,a=back?2.8:left,b=back?left:2.8;
   const f=smooth((u-j)/.86);
   grow(o,a,b,f);
   if(u>=0&&u<4&&row===j){
    const lift=smooth((u-j-.86)/.14);
    const x=a+(b-a)*f;
    tool.g.position.set(x,.233+n*.045+.16*Math.sin(pi*lift),-1.35+.9*(j+(j<3?lift:0)));
    if(n===1&&j===0)tool.g.position.x-=.96*lift;
    tool.drum.rotation.y=-x/.14;
   }
  });
 }
 return {points:[],disposeExtra:()=>blend.dispose(),update(t){
  const mix=t>=22&&t<34,dual=kind===2;
  source.visible=t<5||mix;shadow.visible=t<5;platform.visible=t>=5&&!mix;
  seal[1].visible=!mix&&t>=13;seal[2].visible=!mix&&t>=19;seal[3].visible=t>=35;
  scan.visible=t>=5&&t<8.6;scan.position.set(-1.75+3.4*smooth((t-6)/2),0,.33);
  broom.visible=t>=8.6&&t<12;broom.position.set(-2.49+5*smooth((t-8.6)/3.4),0,.16);
  primerTool.g.visible=t>=12&&t<14;
  primerTool.g.position.set(-2.8+5.6*smooth((t-12)/2),.163,.34);
  primerTool.drum.rotation.y=-primerTool.g.position.x/.14;
  grow(finalStrip,-2.8,2.8,smooth((t-12)/2));primer.visible=t>=12&&!mix;corner.visible=t>=17&&!mix;
  grow(rise,-2.8,2.8,smooth((t-34)/2.2));edge.visible=t>=35;
  kits.forEach(({p,lid,fill},i)=>{
   const s=i?-1:1,k=mix&&dual?smooth((t-22)/1.5)*(1-smooth((t-26)/1.45)):0;
   const transfer=smooth((t-23.5)/2.5);
   p.visible=!dual||!mix||t<27.6;
   p.position.set(dual?-s*(1.12+.34*k):0,1.88*k,0);
   p.rotation.set(0,(mix&&dual?0:.46),-s*k*(.49+.98*transfer),'ZXY');
   p.scale.setScalar((dual?1.34:1.55)-.47*k);
   lid.position.y=1.2+.44*smooth((t-1)/2);lid.visible=t<5;
   fill(mix&&dual?.86*(1-transfer):.86);
   jets[i](p,s,V(-s*.23,.24+1.04*transfer,.53),dual&&t>=23.5&&t<26);
  });
  scale.visible=pan.p.visible=mix&&dual;pan.p.position.y=.14;pan.fill(.08+.87*smooth((t-23.5)/2.5));
  blend.color.setHex(0x908976).lerp(wet.color,smooth((t-26)/6));
  stir.q.visible=waves.visible=mix&&(!dual||t>=27.6);
  const z=dual?.53:0;
  stir.q.position.set(.065*Math.sin(t*3),dual?.62:.78,z+.063*Math.cos(t*3));stir.rotor.rotation.y=t*11;
  waves.position.set(0,dual?1.285:1.349,z);waves.rotation.y=t*4;
  brush.visible=(t>=14&&t<22)||(t>=34&&t<36.2);
  brush.rotation.x=.51;
  if(t<19)brush.position.set(-1.8+4.34*smooth((t-14)/5),.249,-1.47);
  else if(t<22)brush.position.set(px+.32*Math.cos(t*3),.28,pz+.32*Math.sin(t*3));
  else brush.position.set(-2.8+5.6*smooth((t-34)/2.2),.62,-1.59);
  pour.p.visible=t>=36.2&&t<38;const poured=smooth((t-36.5)/1.35);
  pour.p.rotation.set(0,0,.48+poured*.87);pour.fill(.86-.7*poured);
  pour.p.position.set(-.61,1.03,-1.27);
  pool.visible=t>=36.5&&t<39;pool.scale.x=.61*poured*(1-smooth((t-38)/1));pool.scale.z=pool.scale.x*.77;
  pourJet(pour.p,-1,pool.position,t>=36.5&&t<37.85);
  tool.g.visible=t>=38&&t<46||t>=47&&t<53;
  roll(0,(t-38)/2);roll(1,(t-47)/1.5);
  passes.flat().forEach(o=>o.material=t>=59?blue:wet);
  comb.visible=t>=53&&t<54;comb.position.set(.68,.117+Math.abs(t-53.5)*.39,.83);
  reaction.visible=t>=54&&t<59||dual&&mix&&t>=27.6;
  links.visible=t>=56.4||mix&&t>=30;
  reaction.position.set(0,mix?1.48:0,mix?1.55:0);reaction.scale.setScalar(mix?.5:1);
  vapor.forEach((o,i)=>{
   o.position.y=dual?.34+Math.sin(t*3+i)*.073:.25+((t*.39+i*.29)%1);
   o.rotation.y=dual?t+i:0;
   if(dual)o.children[2].scale.x=.34*smooth((t-(mix?27.6:54))/3);
  });
  inspect.visible=t>=59&&t<62;inspect.position.set(-1.95+3.9*smooth((t-59)/3),.12,.25);
  top.visible=t>=62;top.position.y=1.45*(1-smooth((t-62)/3));
 }};
}
  function texture(seed, base, spread, holes) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d"),
      a = ctx.createImageData(512, 512),
      rand = () =>
        (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < a.data.length; i += 4) {
      const x = base + spread * (rand() - 0.5);
      a.data.set([x, x, x, 255], i);
    }
    ctx.putImageData(a, 0, 0);
    for (let i = 0; i < holes; i++) {
      ctx.fillStyle = "rgba(44,46,50," + rand() * 0.32 + ")";
      ctx.beginPath();
      ctx.ellipse(
        rand() * 512,
        rand() * 512,
        rand() * 2.8,
        rand() * 1.6,
        rand() * 3,
        0,
        7,
      );
      ctx.fill();
    }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
