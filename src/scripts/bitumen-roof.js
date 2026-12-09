import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export function mountBitumenRoof(demo){
  const $=id=>demo.querySelector('#'+id);
  const stage=$('stage');
  const views=[
    ['Roof Overview','Use Highlight the Membrane to identify the waterproofing sheets, then select a numbered detail to see how the sheets meet the surrounding roof components.',[.2,-.15,-.27],10,[8,6.8,11]],
    ['Parapet Flashing','The base and cap flashing turn up the wall. The lighter patch identifies the corner reinforcement.',[-4.91,1.19,-4.03],3.7,[3.05,2.25,4.7]],
    ['Roof Drain Cutaway','The roof falls toward the drain. The cutaway shows the membrane between the drain flange and clamping ring, above the open drain outlet.',[1.66,.46,.84],3.3,[2.4,2.1,5]],
    ['Cap Sheet End Lap','The upper cap sheet overlaps the end of the lower cap sheet. Both sheets lie flat and bond across the overlap. The small cutaway reveals the lower sheet beneath the upper sheet.',[-1.23,.83,.49],1.76,[2.1,2.25,4.8]],
    ['Pipe Flashing Cutaway','The pipe passes through a separate opening in the concrete deck. From top to bottom, the cutaway shows the sleeve seal, the base flange and the reinforcing membrane where it meets the roof field.',[-2.57,.72,-.52],3.4,[2.35,1.85,5]],
    ['Equipment Curb Flashing','The equipment sits on a raised curb. The flashing follows the roof fall at the base, turns up the four sides and terminates beneath the metal cover.',[3.86,1.03,-2.08],3.75,[2.85,2,5]]
  ];
  const slugs={SBS:'sbs-bitumen-waterproofing-membrane-manufacturer',APP:'app-modified-bitumen-waterproofing-membrane-manufacturer'};
  const query=new URLSearchParams(location.search);
  const product=query.get('roof-membrane')?.toUpperCase();
  const locale=document.documentElement.lang;
  const localePrefix=['th','vi','es','pt-br','fr','ar'].includes(locale)?'/'+locale:'';
  const productKeys=Object.keys(slugs);
  const related=productKeys.includes(product)?[product]:productKeys;
  for(const key of related){
    const link=document.createElement('a');
    link.href=localePrefix+'/products/'+slugs[key]+'/';
    link.textContent='View '+key+' Product Information ↗';
    $('products').append(link);
  }
  let exploded=query.get('view')==='layers';
  const requested=Number(query.get('node'));
  let active=!exploded&&Number.isInteger(requested)&&requested>0&&requested<views.length?requested:0;
  let model;
  let highlight=false;
  const nav=views.map(([name],index)=>{
    const button=document.createElement('button');
    button.textContent=index ? index+'　'+name : name;
    button.onclick=()=>{active=index;exploded=false;update(true);};
    $('views').append(button);
    return button;
  });
  $('explode').onclick=()=>{exploded=!exploded;active=0;update(true);};
  $('reset').onclick=()=>{active=0;exploded=false;highlight=false;update(true);};
  $('highlight').onclick=()=>{highlight=!highlight;update(false);};
  function update(move){
    const [title,desc]=views[active];
    const caption=$('node-caption');
    caption.hidden=exploded||active===0;
    caption.textContent=active+' · '+title+([2,3,4].includes(active)?' · Illustrative cutaway':'');
    $('title').textContent=exploded?'Exploded Roof Assembly':title;
    $('description').textContent=exploded?'The exploded view separates the two membrane plies, primer, screed and concrete deck.':' '+desc;
    $('explode').textContent=exploded?'Reassemble Roof':'Explode Layers';
    $('highlight').setAttribute('aria-pressed',highlight);
    $('highlight').textContent=highlight?'Show Original Colors':'Highlight the Membrane';
    $('highlight-key').hidden=!highlight;
    $('explode').setAttribute('aria-pressed',exploded);
    nav.forEach((button,i)=>button.setAttribute('aria-pressed',i===active&&!exploded));
    model?.update(move);
  }
  try{model=createScene();}catch(error){$('fallback').hidden=false;$('highlight').disabled=true;console.error(error);}
  update(true);

  function createScene(){
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
    renderer.shadowMap.enabled=true;
    renderer.localClippingEnabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.1;
    stage.prepend(renderer.domElement);
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera(-4,4,4,-4,.05,60);
    const controls=new OrbitControls(camera,renderer.domElement);
    camera.position.set(9,7,10);
    controls.enableDamping=true;
    controls.minZoom=.68;
    controls.maxZoom=3.2;
    controls.maxPolarAngle=Math.PI*.51;
    scene.add(new T.HemisphereLight(0xfffbf0,0x797d79,2));
    const sun=new T.DirectionalLight(0xfff0d8,2.7);
    sun.position.set(-4,9,5);
    sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,far:25});
    sun.shadow.mapSize.set(2048,2048);
    sun.shadow.normalBias=.025;
    scene.add(sun);
    let seed=213;
    function texture(base,variation){
      const side=256, bytes=new Uint8Array(side*side*4);
      for(let i=0;i<bytes.length;i+=4){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const shade=base+Math.floor((seed/4294967296-.5)*variation);
        bytes[i]=bytes[i+1]=bytes[i+2]=shade;bytes[i+3]=255;
      }
      const map=new T.DataTexture(bytes,side,side);
      map.colorSpace=T.SRGBColorSpace;
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.magFilter=T.LinearFilter;
      map.minFilter=T.LinearMipmapLinearFilter;
      map.generateMipmaps=true;
      map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
      map.needsUpdate=true;
      return map;
    }
    const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.89,...extra});
    const concrete=mat(0xc1beb0,{map:texture(217,83)});
    const mortar=mat(0xbca386,{map:texture(213,66)});
    const primer=mat(0x684732);
    const underside=mat(0x373d3b,{side:T.DoubleSide,map:texture(204,33)});
    const mineralMap=texture(200,127);
    const granule=mat(0x586060,{side:T.DoubleSide,map:mineralMap,bumpMap:mineralMap,bumpScale:.004});
    const lapMark=mat(0x4d5555,{roughness:1,side:T.DoubleSide});
    lapMark.name="Membrane laps";
    const trim=mat(0x637376,{metalness:.45,roughness:.35,side:T.DoubleSide});
    const steel=mat(0x9eaaaa,{metalness:.35,roughness:.35,side:T.DoubleSide});
    const opening=mat(0x242c2c);
    const groups=Array.from({length:5},()=>new T.Group());
    const wall=new T.Group(), drain=new T.Group(), vent=new T.Group(), building=new T.Group(), equipment=new T.Group();
    scene.add(...groups,wall,drain,vent,building,equipment);
    function mesh(group,geo,material,x=0,y=0,z=0){
      const object=new T.Mesh(geo,material);
      object.position.set(x,y,z);
      object.castShadow=object.receiveShadow=true;
      group.add(object);
      return object;
    }
    function box(group,w,h,d,x,y,z,material){
      const geo=new T.BoxGeometry(w,h,d), pos=geo.attributes.position, n=geo.attributes.normal, uv=geo.attributes.uv;
      for(let i=0;i<pos.count;i++){
        const u=Math.abs(n.getX(i))>.5 ? pos.getZ(i)+z : pos.getX(i)+x;
        const v=Math.abs(n.getY(i))>.5 ? pos.getZ(i)+z : pos.getY(i)+y;
        uv.setXY(i,u*1.25,v*1.25);
      }
      return mesh(group,geo,material,x,y,z);
    }
    const dx=1.66,dz=.57;
    const px=-2.57,pz=-.80;
    const roofOpenings=[[dx,dz,.298],[px,pz,.216]];
    // Exaggerated falls for a visual cutaway. This is not a drainage design.
    function fall(x,z){
      const d=Math.hypot(x-dx,z-dz);
      return Math.max(0,d-.42)*.032;
    }
    // Subdivide every shared edge at identical points before applying the fall.
    // Splitting only the longest edge of individual faces creates T-junctions
    // when their vertices are moved to a curved height field.
    function subdividePlate(original,steps){
      const sampled=new T.BufferGeometry();
      const attrs=Object.entries(original.attributes).filter(([name])=>['position','normal','uv'].includes(name));
      const points=original.attributes.position.count;
      for(const [name,attr] of attrs){
        const size=attr.itemSize;
        const data=new Float32Array(points*steps*steps*size);
        let out=0;
        for(let face=0;face<points;face+=3){
          const emit=(u,v)=>{
            for(let k=0;k<size;k++){
              const a=attr.array[face*size+k], b=attr.array[(face+1)*size+k], c=attr.array[(face+2)*size+k];
              data[out++]=((steps-u-v)*a+u*b+v*c)/steps;
            }
          };
          for(let u=0;u<steps;u++){
            for(let v=0;v<steps-u;v++){
              emit(u,v);emit(u+1,v);emit(u,v+1);
              if(u+v+1<steps){emit(u+1,v);emit(u+1,v+1);emit(u,v+1);}
            }
          }
        }
        sampled.setAttribute(name,new T.BufferAttribute(data,size));
      }
      original.dispose();
      return sampled;
    }
    function plate(group,x0,x1,z0,z1,y,thick,material,cut=false,pitch='none'){
      const shape=new T.Shape();
      shape.moveTo(x0,-z0);shape.lineTo(x1,-z0);shape.lineTo(x1,-z1);shape.lineTo(x0,-z1);shape.closePath();
      if(cut){
        for(const [x,z,radius] of roofOpenings){
          const circle=new T.Path();
          circle.absarc(x,-z,radius,0,Math.PI*2,true);
          shape.holes.push(circle);
        }
      }
      let geometry=new T.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:false,curveSegments:40});
      if(pitch!=='none')geometry=subdividePlate(geometry,cut?8:4);
      const uv=geometry.attributes.uv, pos=geometry.attributes.position, originalNormals=geometry.attributes.normal.clone();
      for(let i=0;i<uv.count;i++){
        uv.setXY(i,uv.getX(i)*1.25,uv.getY(i)*1.25);
        const height=pos.getZ(i);
        if(pitch==='all'||(pitch==='top'&&height>.001)){
          pos.setZ(i,height+fall(pos.getX(i),-pos.getY(i)));
        }
      }
      geometry.computeVertexNormals();
      if(pitch!=='none'){
        const normal=geometry.attributes.normal;
        const vertexNormal=new T.Vector3();
        for(let i=0;i<pos.count;i++){
          const side=originalNormals.getZ(i);
          if(Math.abs(side)<.95||(pitch==='top'&&side<0))continue;
          const x=pos.getX(i),z=-pos.getY(i),d=Math.hypot(x-dx,z-dz);
          const gradient=d>.42?.032/d:0;
          vertexNormal.set(-gradient*(x-dx),gradient*(z-dz),1).normalize().multiplyScalar(Math.sign(side));
          normal.setXYZ(i,vertexNormal.x,vertexNormal.y,vertexNormal.z);
        }
      }
      const object=mesh(group,geometry,material,0,y,0);
      object.rotation.x=-Math.PI/2;
      return object;
    }
    function strip(group,x0,x1,path,material){
      const pos=[],uv=[],faces=[];
      path.forEach(([y,z],i)=>{
        pos.push(x0,y+fall(x0,z)*Math.max(0,Math.min(1,(1.24-y)/.38)),z,x1,y+fall(x1,z)*Math.max(0,Math.min(1,(1.24-y)/.38)),z);uv.push(x0,z+y,x1,z+y);
        if(i){const k=i*2;faces.push(k-2,k-1,k,k-1,k+1,k);}
      });
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geo.setIndex(faces);geo.computeVertexNormals();
      mesh(group,geo,material).castShadow=false;
    }
    function ring(group,inner,outer,y,material,start=0,span=Math.PI*2){
      const object=mesh(group,new T.RingGeometry(inner,outer,64,1,start,span),material,dx,y,dz);
      object.rotation.x=-Math.PI/2;
    }
    const surface=mesh(scene,new T.PlaneGeometry(80,80),new T.ShadowMaterial({opacity:.18}),0,-2.32,0);
    surface.rotation.x=-Math.PI/2;
    surface.castShadow=false;

    plate(groups[0],-5.57,5.95,-4.68,3.58,0,.54,concrete,true);
    plate(groups[1],-5.52,5.88,-4.64,3.36,.54,.17,mortar,true,'top');
    plate(groups[2],-5.48,5.83,-4.60,3.18,.71,.028,primer,true,'all');
    // Continuous displayed surface. Fine lines show lap locations without open gaps.
    plate(groups[3],-5.44,5.79,-4.56,3.04,.738,.042,underside,true,'all');
    plate(groups[4],-5.40,5.74,-4.53,2.90,.780,.043,granule,true,'all');
    const capTop=.823;
    function lapLine(group,w,d,x,z,y){
      const line=plate(group,x-w/2,x+w/2,z-d/2,z+d/2,y,.001,lapMark,false,'all');
      line.castShadow=false;
    }
    const seams=[-4.2,-3.02,-1.84,-.67,.55,2.31,3.45,4.61];
    seams.forEach(x=>lapLine(groups[4],.013,7.08,x,-.65,capTop+.006));
    lapLine(groups[4],1.163,.014,-1.255,.44,capTop+.006);
    for(const x of [-4.60,-3.44,-2.18,-1.02,.12,1.12,2.78,3.94,5.1]){
      if(Math.abs(x-px)<.25||Math.abs(x-dx)<.31)continue;
      lapLine(groups[3],.012,7.05,x,-.65,.785);
    }
    // Reveal just the end of the lower sheet. Keep the upper sheet level
    // with the surrounding membrane so the lap reads as a closed joint.
    const lap = { left: -1.57, right: -.91, back: .34, seam: .44, front: .605 };
    const lapDetail = new T.Group();
    scene.add(lapDetail);
    const lapLower = granule.clone();
    lapLower.color.setHex(0x62666b);
    const lapUpper = granule;
    const lapDepth = .022;
    plate(lapDetail, lap.left, lap.right, lap.back, lap.front, capTop - 2 * lapDepth, lapDepth, lapLower, false, 'all').castShadow = false;
    plate(lapDetail, lap.left, lap.right, lap.back, lap.seam, capTop - lapDepth, lapDepth, lapUpper, false, 'all').castShadow = false;
    box(wall,11.30,1.73,.39,.18,1.035,-4.58,concrete);
    box(wall,11.45,.068,.55,.18,1.934,-4.57,trim);
    box(wall,11.45,.112,.037,.18,1.856,-4.296,trim);
    strip(wall,-5.36,5.62,[[.954,-4.385],[.735,-4.136]],mortar);
    strip(wall,-5.34,5.62,[[1.746,-4.376],[.952,-4.376],[.784,-4.138],[.784,-3.705]],underside);
    for(let i=0;i<10;i++){
      const left=-5.32+i*1.10;
      strip(wall,left,Math.min(left+1.13,5.62),[[1.688,-4.350],[.951,-4.350],[.836,-4.114],[.846,-3.59]],granule);
    }
    box(wall,10.94,.048,.054,.15,1.675,-4.32,steel);
    for(let x=-5.13;x<5.58;x+=.44){
      const head=mesh(wall,new T.CylinderGeometry(.015,.015,.021,12),trim,x,1.674,-4.285);
      head.rotation.x=Math.PI/2;
    }

    // Return parapets complete the perimeter while the front remains a section cut.
    for(const x of [-5.32,5.72]){
      box(wall,.31,1.05,6.41,x,.94,-1.24,concrete);
      box(wall,.44,.07,6.48,x,1.495,-1.24,trim);
      const inside=x<0?x+.163:x-.163;
      box(wall,.028,.48,6.36,inside,1.071,-1.20,granule);
      box(wall,.044,.054,6.36,inside,1.32,-1.20,steel);
      box(wall,.24,.028,6.34,inside+(x<0?.10:-.10),.833,-1.20,granule);
    }
    // Folded inside-corner reinforcement across both parapet returns.
    const cornerTone=granule.clone();
    const cornerPatch=new T.Group();
    wall.add(cornerPatch);
    for(const x of [-5.14,5.54]){
      const inboard=x<0?1:-1;
      plate(cornerPatch,Math.min(x,x+inboard*.68),Math.max(x,x+inboard*.68),-4.33,-3.70,.857,.009,cornerTone,false,'all');
      box(cornerPatch,.64,.49,.026,x+inboard*.31,1.17,-4.345,cornerTone);
      box(cornerPatch,.024,.49,.62,x,1.17,-4.045,cornerTone);
    }
    const facade=mat(0xa7a49a,{map:texture(212,28)});
    const glazing=mat(0x43585d,{metalness:.32,roughness:.32});
    box(building,11.28,2.22,.31,.18,-1.14,-4.48,facade);
    for(const x of [-5.40,5.78]){
      box(building,.29,2.27,7.64,x,-1.135,-.44,facade);
      const face=x+(x<0?-.153:.153);
      for(let z=-3.42;z<3;z+=1.42){
        box(building,.025,1.02,1.11,face,-1.13,z,trim);
        box(building,.032,.90,.98,face+(x<0?-.012:.012),-1.13,z,glazing);
        box(building,.04,.92,.045,face+(x<0?-.016:.016),-1.13,z,steel);
        box(building,.04,.044,1.01,face+(x<0?-.016:.016),-1.13,z,steel);
      }
    }
    for(const x of [-4.98,5.36]){
      box(building,.69,2.22,.46,x,-1.155,3.17,facade);
    }
    box(building,11.32,.20,7.68,.19,-2.19,-.43,concrete);

    // Roof-mounted service equipment and its independently flashed curb.
    const unitX=3.86, unitZ=-2.74;
    const curbHeight=fall(unitX,unitZ);
    equipment.position.y=curbHeight;
    const halfWidth=.96,halfDepth=.67,apron=.20;
    const left=unitX-halfWidth,right=unitX+halfWidth;
    const back=unitZ-halfDepth,front=unitZ+halfDepth;
    const apronBottom=capTop-curbHeight+.008;
    const apronTop=capTop+.022;
    // Work in roof coordinates, then offset the pitched apron by the curb group height.
    for(const bounds of [
      [left-apron,right+apron,back-apron,back],
      [left-apron,right+apron,front,front+apron],
      [left-apron,left,back,front],
      [right,right+apron,back,front]
    ]){
      const flashing=plate(equipment,...bounds,apronBottom,.014,granule,false,'all');
      flashing.castShadow=false;
    }
    box(equipment,1.92,.52,1.34,unitX,.93,unitZ,concrete);
    const skin=.009; const curbCorners=[[left-skin,back-skin],[right+skin,back-skin],[right+skin,front+skin],[left-skin,front+skin]];
    for(let i=0;i<curbCorners.length;i++){
      const [x0,z0]=curbCorners[i], [x1,z1]=curbCorners[(i+1)%4];
      const positions=[],uv=[],faces=[];
      for(let j=0;j<=8;j++){
        const t=j/8;
        const x=T.MathUtils.lerp(x0,x1,t),z=T.MathUtils.lerp(z0,z1,t);
        positions.push(x,apronTop+fall(x,z)-curbHeight,z,x,1.177,z);
        uv.push(t,0,t,1);
        if(j){
          const k=j*2;
          faces.push(k-2,k-1,k,k,k-1,k+1);
        }
      }
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geom.setIndex(faces);
      geom.computeVertexNormals();
      const flashing=mesh(equipment,geom,granule);
      flashing.castShadow=false;
    }
    box(equipment,1.97,.11,1.44,unitX,1.185,unitZ,steel);
    box(equipment,1.86,.67,1.29,unitX,1.55,unitZ,steel);
    box(equipment,1.89,.055,1.32,unitX,1.916,unitZ,trim);
    for(let j=0;j<9;j++){
      box(equipment,1.35,.021,.022,unitX,1.305+j*.045,unitZ+.666,trim);
    }
    const fan=mesh(equipment,new T.CircleGeometry(.36,44),opening,unitX,1.946,unitZ);
    fan.rotation.x=-Math.PI/2;
    for(let j=-4;j<=4;j++){
      const o=j*.072;
      box(equipment,Math.sqrt(.35**2-o**2)*2,.013,.020,unitX,1.957,unitZ+o,steel);
    }
    const drainBody=[
      new T.Vector2(.144,-.385),new T.Vector2(.144,.270),
      new T.Vector2(.156,.321),new T.Vector2(.156,.347),
      new T.Vector2(.292,.809)
    ];
    mesh(drain,new T.LatheGeometry(drainBody,64),steel,dx,0,dz);
    mesh(drain,new T.LatheGeometry([new T.Vector2(.296,.81),new T.Vector2(.335,.827),new T.Vector2(.448,.833),new T.Vector2(.50,.839)],64),trim,dx,0,dz);
    ring(drain,.273,.491,.789,steel);
    ring(drain,.284,.54,.835,underside,0,Math.PI*1.57);
    ring(drain,.284,.485,.844,granule,0,Math.PI*1.57);
    ring(drain,.255,.378,.876,trim,0,Math.PI*1.57);
    for(let i=0;i<7;i++){
      const a=.17+i*.71;
      mesh(drain,new T.CylinderGeometry(.019,.019,.017,16),steel,dx+Math.cos(a)*.328,.886,dz-Math.sin(a)*.328);
    }
    for(let i=0;i<5;i++){
      const o=-.16+i*.045;
      box(drain,Math.sqrt(.24**2-o**2)*1.7,.024,.023,dx,.864,dz+o,trim);
    }

    vent.position.set(px-dx,fall(px,pz)-.042,pz-dz);
    ring(vent,.23,.44,.873,steel);
    ring(vent,.25,.72,.899,granule,0,Math.PI*1.58);
    const sleeveAngle=Math.PI*1.58;
    mesh(vent,new T.CylinderGeometry(.235,.29,.44,58,1,true,Math.PI/2,sleeveAngle),steel,dx,1.099,dz);
    ring(vent,.168,.241,1.319,opening,0,sleeveAngle);
    mesh(vent,new T.CylinderGeometry(.239,.239,.034,58,1,true,Math.PI/2,sleeveAngle),trim,dx,1.305,dz);
    mesh(vent,new T.CylinderGeometry(.165,.165,2.18,56,1,true),trim,dx,.737,dz);
    ring(vent,.142,.166,1.827,steel);
    const drainArrows=new T.Group();
    scene.add(drainArrows);
    for(const [x,z] of [[.72,.10],[2.55,.08],[1.64,1.61]]){
      const dir=new T.Vector3(dx-x,0,dz-z).normalize();
      drainArrows.add(new T.ArrowHelper(dir,new T.Vector3(x,capTop+fall(x,z)+.045,z),.48,0x63a9b3,.13,.085));
    }
    const markerPoints=[[-4.91,1.29,-4.302],[dx,1.04,dz],[-1.23,.88,.44],[-2.57,1.86,-.80],[3.86,1.07,-2.00]]
      .map(point=>new T.Vector3(...point));
    const markers=views.slice(1).map(([name],i)=>{
      const marker=document.createElement('button');
      marker.className='roof-marker';
      marker.textContent=i+1;
      marker.title=name;
      marker.setAttribute('aria-label','Focus on '+name);
      marker.onclick=()=>{active=i+1;update(true);};
      stage.append(marker);
      return marker;
    });
    const tags=['Concrete Deck','Leveling Screed','Bitumen Primer','Base Sheet','Mineral-Surfaced Cap Sheet'].map(name=>{
      const tag=document.createElement('span');
      tag.className='tag';tag.textContent=name;
      const line=document.createElement('span');
      line.className='layer-leader';
      line.setAttribute('aria-hidden','true');
      stage.append(line,tag);
      return {tag,line};
    });
    const openingTags=[
      {text:'Drain opening',x:dx,z:dz},
      {text:'Pipe penetration',x:px,z:pz}
    ].map(({text,x,z})=>{
      const tag=document.createElement('span');
      tag.className='opening-tag';
      tag.textContent=text;
      stage.append(tag);
      return {tag,x,z};
    });
    const lapCenter = (lap.left + lap.right) / 2;
    const lapLabels = [
      { text: 'Upper cap sheet', z: .403, height: capTop, offset: -44 },
      { text: 'Lower cap sheet', z: .537, height: capTop - lapDepth, offset: 44 }
    ].map(({text,z,height,offset})=>{
      const tag=document.createElement('span');
      tag.className='tag lap-label';
      tag.textContent=text;
      const line=document.createElement('span');
      line.className='layer-leader lap-leader';
      line.setAttribute('aria-hidden','true');
      tag.hidden=line.hidden=true;
      stage.append(line,tag);
      return {tag,line,z,height,offset};
    });
    function cutPlanes(left,right,back,front){
      return [
        new T.Plane(new T.Vector3(-1,0,0),left),
        new T.Plane(new T.Vector3(1,0,0),-right),
        new T.Plane(new T.Vector3(0,0,-1),back),
        new T.Plane(new T.Vector3(0,0,1),-front)
      ];
    }
    const sectionPlanes={
      2:cutPlanes(dx-.48,dx+.49,dz+.015,3.66),
      3:cutPlanes(lap.left, lap.right, lap.back, lap.front),
      4:cutPlanes(px-.34,px+.45,pz+.008,3.66)
    };
    const sectionMeshes=[];
    for(const [index,group] of groups.entries()){
      for(const object of group.children){
        if(!object.isMesh)continue;
        const original=object.material;
        const clipped=original.clone();
        clipped.clipIntersection=true;
        clipped.clipShadows=true;
        sectionMeshes.push({object,original,clipped,index});
      }
    }
    const membraneSources=new Set([granule,underside,lapLower,lapUpper,cornerTone]);
    const highlightMaterials=new Map();
    function focusedMaterial(source,isMembrane){
      let entries=highlightMaterials.get(source);
      if(!entries){entries=new Map();highlightMaterials.set(source,entries);}
      if(!entries.has(isMembrane)){
        const swatch=source.clone();
        if(isMembrane){
          swatch.color.setHex(0x3e4044);
          swatch.emissive.setHex(0x191a1d);
          swatch.emissiveIntensity=.16;
        }else{
          swatch.color.setHex(source.name==="Membrane laps"?0x484a4e:0xc1c4c8);
          swatch.emissive.setHex(source.name==="Membrane laps"?0x111214:0x36383a);
          swatch.emissiveIntensity=.22;
          swatch.roughness=.88;
          swatch.metalness=.05;
        }
        entries.set(isMembrane,swatch);
      }
      const swatch=entries.get(isMembrane);
      if(swatch.clippingPlanes!==source.clippingPlanes){
        swatch.clippingPlanes=source.clippingPlanes;
        swatch.needsUpdate=true;
      }
      return swatch;
    }
    const contextMeshes=[];
    for(const part of [wall,drain,vent,building,equipment,lapDetail]){
      part.traverse(object=>{
        if(object.isMesh)contextMeshes.push({object,original:object.material});
      });
    }
    const raycaster=new T.Raycaster();
    const rayDirection=new T.Vector3();
    const rayOrigin=new T.Vector3();
    const viewDirection=new T.Vector3();
    const occluders=[...wall.children,...equipment.children,...building.children].filter(m=>m.isMesh);
    function occluded(point){
      camera.getWorldDirection(viewDirection);
      rayOrigin.copy(point).addScaledVector(viewDirection,-30);
      raycaster.set(rayOrigin,rayDirection.copy(viewDirection));
      raycaster.far=29.88;
      return raycaster.intersectObjects(occluders,false).length>0;
    }
    const anchors=[0,.685,.733,.777,.835];
    const gaps=[0,.33,.85,1.38,1.92];
    const projected=new T.Vector3();
    const layerPoint=new T.Vector3();
    let frame, span=7;
    function resize(){
      const ratio=stage.clientWidth/stage.clientHeight;
      camera.left=-span*ratio/2;camera.right=span*ratio/2;
      camera.top=span/2;camera.bottom=-span/2;
      camera.updateProjectionMatrix();
      renderer.setSize(stage.clientWidth,stage.clientHeight);
    }
    new ResizeObserver(resize).observe(stage);
    controls.addEventListener('start',()=>{frame=null;});
    function aim(){
      const [, , point,size,offset]=views[active];
      const target=new T.Vector3(...point);
      if(exploded){target.y=1.24;target.x+=2.3;}
      const end=target.clone().add(new T.Vector3(...offset).normalize().multiplyScalar(14));
      const narrow=stage.clientWidth<stage.clientHeight;
      const ratio=stage.clientWidth/stage.clientHeight;
      const next=active===0?Math.max(exploded?10.4:10.25,(exploded?19:15.15)/ratio):size*(narrow?1.16:1);
      frame={start:performance.now(),end,target,from:camera.position.clone(),old:controls.target.clone(),span,next,zoom:camera.zoom};
    }
    renderer.setAnimationLoop(now=>{
      if(frame){
        const progress=Math.min((now-frame.start)/500,1),ease=1-(1-progress)**3;
        camera.position.lerpVectors(frame.from,frame.end,ease);
        controls.target.lerpVectors(frame.old,frame.target,ease);
        camera.zoom=T.MathUtils.lerp(frame.zoom,1,ease);
        span=T.MathUtils.lerp(frame.span,frame.next,ease);
        const ratio=stage.clientWidth/stage.clientHeight;
        camera.left=-span*ratio/2;camera.right=span*ratio/2;
        camera.top=span/2;camera.bottom=-span/2;
        camera.updateProjectionMatrix();
        if(progress===1)frame=null;
      }
      groups.forEach((group,i)=>{
        const desired=exploded?gaps[i]:0;
        group.position.y=T.MathUtils.lerp(group.position.y,desired,.16);
      });
      controls.update();
      renderer.render(scene,camera);
      markers.forEach((marker,i)=>{
        projected.copy(markerPoints[i]).project(camera);
        const x=(projected.x*.5+.5)*stage.clientWidth;
        const y=(.5-projected.y*.5)*stage.clientHeight;
        marker.hidden=exploded||(active===3&&i===2)||Math.abs(projected.z)>1||x<20||y<20||x>stage.clientWidth-20||y>stage.clientHeight-20||(active!==i+1&&occluded(markerPoints[i]));
        marker.style.left=x+'px';marker.style.top=y+'px';
      });
      for(const {tag,line,z,height,offset} of lapLabels){
        layerPoint.set(lapCenter,height+fall(lapCenter,z),z);
        projected.copy(layerPoint).project(camera);
        const x=(.5+.5*projected.x)*stage.clientWidth;
        const y=(.5-.5*projected.y)*stage.clientHeight;
        const visible=active===3&&!exploded&&Math.abs(projected.z)<=1&&x>=0&&y>=0&&x<=stage.clientWidth&&y<=stage.clientHeight;
        tag.hidden=line.hidden=!visible;
        if(!visible)continue;
        const labelWidth=tag.offsetWidth;
        const middle=T.MathUtils.clamp(x+(offset<0?72:-72),labelWidth/2+10,stage.clientWidth-labelWidth/2-10);
        const labelY=T.MathUtils.clamp(y+offset,36,stage.clientHeight-50);
        const lineY=labelY-(offset>0?1:-1)*tag.offsetHeight/2;
        tag.style.left=middle+'px';
        tag.style.top=labelY+'px';
        line.style.left=x+'px';
        line.style.top=y+'px';
        line.style.width=Math.hypot(middle-x,lineY-y)+'px';
        line.style.transform='rotate('+Math.atan2(lineY-y,middle-x)+'rad)';
      }
      for(const {tag,x,z} of openingTags){
        layerPoint.set(x,capTop+groups[4].position.y+fall(x,z),z);
        projected.copy(layerPoint).project(camera);
        const left=(.5+.5*projected.x)*stage.clientWidth;
        const top=(.5-.5*projected.y)*stage.clientHeight;
        tag.hidden=!exploded||left<18||top<30||left>stage.clientWidth-100||top>stage.clientHeight-14;
        tag.style.left=left+'px';
        tag.style.top=top+'px';
      }
      const labelX=Math.max(12,stage.clientWidth-184);
      const labelGap=34;
      const firstY=stage.clientHeight*.49-2*labelGap;
      tags.forEach(({tag,line},i)=>{
        tag.hidden=line.hidden=!exploded;
        if(!exploded)return;
        layerPoint.set(4.5,anchors[i]+groups[i].position.y+(i===0?0:fall(4.5,2.40)),2.40);
        projected.copy(layerPoint).project(camera);
        const x=(projected.x*.5+.5)*stage.clientWidth;
        const y=(.5-projected.y*.5)*stage.clientHeight;
        const labelY=firstY+(4-i)*labelGap;
        const dx=labelX-5-x,dy=labelY-y;
        tag.style.left=labelX+'px';
        tag.style.top=labelY+'px';
        line.style.left=x+'px';
        line.style.top=y+'px';
        line.style.width=Math.hypot(dx,dy)+'px';
        line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
      });
    });
    resize();
    return {update(move){
      wall.visible=!exploded;
      drainArrows.visible=!exploded&&active===2;
      lapDetail.visible=!exploded&&active===3;
      cornerTone.color.setHex(active===1&&!exploded?0x989a9d:0x586060);
      const planes=exploded?undefined:sectionPlanes[active];
      for(const {object,original,clipped,index} of sectionMeshes){
        let source=original;
        if(planes&&(active!==3||index===4)){
          clipped.clippingPlanes=planes;
          source=clipped;
        }
        object.material=highlight?focusedMaterial(source,membraneSources.has(original)):source;
      }
      for(const {object,original} of contextMeshes){
        object.material=highlight?focusedMaterial(original,membraneSources.has(original)):original;
      }
      building.visible=!exploded;
      equipment.visible=!exploded;
      drain.visible=!exploded;
      vent.visible=!exploded;
      markers.forEach((marker,i)=>marker.setAttribute('aria-pressed',active===i+1));
      if(move)aim();
    }};
  }
}
