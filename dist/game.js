import {voiceDeck} from './voices.js';
import * as THREE from './vendor/three.module.js';
import {characterWorkshop} from './characters.js';

const $ = id => document.getElementById(id);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const lanes = [-3, 0, 3], PLAYER_Z = 4;
const districts = [
  {name:'Via Toledo',desc:'La precedenza? A chi tiene più fame.',colors:[0xf8c67e,0xe7a38d,0xffdba3,0xf2b166]},
  {name:'Quartieri Spagnoli',desc:'Diego ci guarda. La nonna pure.',colors:[0xe88764,0xf4ca77,0xcf8c76,0xe7ae66]},
  {name:'Lungomare Caracciolo',desc:'O mare, o sole… o motorino!',colors:[0xf8e0b3,0xf3c48b,0xffe9c6,0xeeb5a0]},
  {name:'Spaccanapoli',desc:'Una sfogliatella e passa la paura.',colors:[0xdbad7f,0xe9bc82,0xe1a192,0xf0cd9e]},
  {name:'Piazza del Plebiscito',desc:'Tra i cavalli di bronzo e il colonnato.',colors:[0xe8d8b9,0xc59476]},
  {name:'Porta Nolana',desc:'Sotto le torri, il mercato è già sveglio.',colors:[0xd5a96d,0xc8a694,0xdca583]}
];
import {course, itinerary, districtLength, finishLine, pace, lowObstacles} from './course.js';
const mode=$('mode');
let daily=false, seed=0, road, recordKey='', dateKey=0, won=false;
let celebration=0,precision=0,pausedFrom='running';
const ordersPerRescue=10;
let deliveries=0, rescueOrders=0, stamps=0, rescue=false, grace=0, nearRow=-1, shiftTime=-10, cause='';
function localDay(){
  const d=new Date();
  return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
}
function selectRun(){
  daily=mode.value==='daily';
  dateKey=localDay();
  recordKey=daily?'napoli-run-daily-'+dateKey:'napoli-run-best-v1';
  best=0;
  try { best=Number(localStorage.getItem(recordKey))||0; } catch {}
  departure.disabled=daily;
  $('bestMenu').textContent=best.toLocaleString('it-IT');
  $('recordLabel').textContent=daily?'RECORD DI OGGI':'IL TUO RECORD';
  $('modeNote').textContent=daily?'2.700 m · Stesso percorso per tutti oggi':'Sei quartieri · Continua finché resisti';
}
const departure = $('departure');
districts.forEach((district, index) => departure.add(new Option(district.name, index)));
departure.value = '4';
let route = [], sceneryOffset = 0;
function prepareRoute() {
  selectRun();
  seed=daily?dateKey:Math.floor(Math.random()*4294967296);
  route=itinerary(seed,daily?null:Number(departure.value));
  if(daily)departure.value=String(route[0]);
  road=course(seed,route);
  sceneryOffset=seed%10000;
}
function routeStop(metres) {
  return Math.floor(Math.max(0, metres) / districtLength) % route.length;
}
function districtAt(metres) { return route[routeStop(metres)]; }
const powerDefs = {
  pizza:{name:'SUPER PIZZA',icon:'🍕',color:0xffc849,duration:4,line:'PIZZA SCUDO! NUN ME TUCCÀ!'},
  maradona:{name:'MARADONA MODE',icon:'⚽',color:0x3cd5ef,duration:3,line:'LA MANO? NO, IL PIEDE DE DIOS!'},
  espresso:{name:'ESPRESSO BOOST',icon:'☕',color:0xeb7952,duration:3.5,line:'NA TAZZULELLA… E SI VOLA!'},
  magnet:{name:'CORNICELLO MAGNET',icon:'🌶️',color:0xef4b4d,duration:5,line:'MALOCCHIO VIA. PIZZE A ME!'}
};
let best=0;
prepareRoute();
let renderer;
try {
  renderer = new THREE.WebGLRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'});
} catch (e) { $('error').classList.remove('hidden'); throw e; }
const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
const textureLoader = new THREE.TextureLoader();
function surfaceTexture(url, {repeat=false, color=true}={}) {
  const texture=textureLoader.load(url);
  if (color) texture.colorSpace=THREE.SRGBColorSpace;
  if (repeat) texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=anisotropy;
  return texture;
}
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9dddec); scene.fog = new THREE.Fog(0xb0dfe5,35,124);
const camera = new THREE.PerspectiveCamera(56,innerWidth/innerHeight,.1,270);
const skyLight=new THREE.HemisphereLight(0xcce7ff,0xffb386,1.54);
scene.add(skyLight);
const sun = new THREE.DirectionalLight(0xffdfae,2.97);
sun.position.set(-26,35,6);
sun.target.position.set(0,0,-12);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera, {left:-29, right:29, top:27, bottom:-27, far:100});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias=-.00022;
sun.shadow.normalBias=.047;
scene.add(sun,sun.target);
const mats = new Map();
function material(color) {
  if (!mats.has(color)) {
    const mat=new THREE.MeshStandardMaterial({color,roughness:.88});
    mat.userData.solid=true;
    mats.set(color,mat);
  }
  return mats.get(color);
}
const cityColors=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88});
const sharedMaterials=new Set([cityColors]);
const boxGeo = new THREE.BoxGeometry(1,1,1), sphereGeo = new THREE.SphereGeometry(1,9,6), cylinderGeo = new THREE.CylinderGeometry(1,1,1,12), coneGeo = new THREE.ConeGeometry(1,1,12);
// Rounded edges catch highlights on the close-up models without smoothing the city blocks.
function roundedBoxGeometry() {
  const geo=new THREE.BoxGeometry(1,1,1,5,5,5);
  const coords=[-.5,-.469,-.402,.402,.469,.5];
  const position=geo.attributes.position, normals=geo.attributes.normal;
  const vertex=new THREE.Vector3(), core=new THREE.Vector3(), normal=new THREE.Vector3();
  for (let i=0;i<position.count;i++) {
    vertex.fromBufferAttribute(position,i);
    for (const axis of ['x','y','z']) vertex[axis]=coords[Math.round((vertex[axis]+.5)*5)];
    core.copy(vertex).clampScalar(-.395,.395);
    normal.subVectors(vertex,core).normalize();
    vertex.copy(core).addScaledVector(normal,.105);
    position.setXYZ(i,vertex.x,vertex.y,vertex.z);
    normals.setXYZ(i,normal.x,normal.y,normal.z);
  }
  return geo;
}
const roundedGeo=roundedBoxGeometry();
const primitiveGeometries=new Set([boxGeo,sphereGeo,cylinderGeo,coneGeo,roundedGeo]);
function softBox(p,c,x,y,z,w,h,d){return mesh(roundedGeo,c,x,y,z,w,h,d,p);}
function mesh(geo,color,x,y,z,sx=1,sy=sx,sz=sx,parent=scene){const o=new THREE.Mesh(geo,material(color));o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o;}
function box(p,c,x,y,z,w,h,d){const block=mesh(boxGeo,c,x,y,z,w,h,d,p);
  block.castShadow=h>=1.25 && Math.max(w,d)>=.65;
  return block;}
function ball(p,c,x,y,z,r,sY=1,sZ=1){return mesh(sphereGeo,c,x,y,z,r,r*sY,r*sZ,p);}
function cyl(p,c,x,y,z,r,h){const column=mesh(cylinderGeo,c,x,y,z,r,h,r,p);
  column.castShadow=h>1.2 && r>.24;
  return column;}
function group(parent=scene){const g=new THREE.Group();parent.add(g);return g;}
// Soft contact at ground level remains visible without shadow maps.
const contact=document.createElement('canvas');
contact.width=contact.height=64;
const ink=contact.getContext('2d'), penumbra=ink.createRadialGradient(32,32,1,32,32,32);
penumbra.addColorStop(0,'#fff');penumbra.addColorStop(.48,'#ffffffaa');penumbra.addColorStop(1,'#ffffff00');
ink.fillStyle=penumbra;ink.fillRect(0,0,64,64);
const shadeMap=new THREE.CanvasTexture(contact);
function shadow(p,rx,rz){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({
    map:shadeMap,color:0x10233c,transparent:true,opacity:.48,depthWrite:false
  }));
  m.rotation.x=-Math.PI/2;m.position.y=.035;m.scale.set(rx*1.4,rz*1.4,1);p.add(m);return m;
}
const textureCache=new Map();
function textTexture(text,bg='#fff0cd',fg='#073a4a',small=''){
  const key=text+bg+fg+small;if(textureCache.has(key))return textureCache.get(key);
  const c=document.createElement('canvas');const scale = small ? 2 : 1; c.width=512*scale;c.height=192*scale;const ctx=c.getContext('2d');ctx.scale(scale,scale);ctx.fillStyle=bg;ctx.fillRect(0,0,512,192);ctx.strokeStyle=fg;ctx.lineWidth=6;ctx.strokeRect(8,8,496,176);ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`900 ${text.length<=3?140:text.length>22?26:text.length>16?32:45}px Arial`;ctx.fillText(text,256,small?76:96,475);if(small){ctx.font='bold 18px Arial';ctx.fillText(small,256,133,470);}const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=anisotropy;textureCache.set(key,tex);return tex;
}
const signMaterials=new Map();
function sign(p,text,x,y,z,w=3,h=1,bg,fg,small,rot=0){const map=textTexture(text,bg,fg,small);
  if(!signMaterials.has(map)){
    const mat=new THREE.MeshBasicMaterial({map});
    sharedMaterials.add(mat);signMaterials.set(map,mat);
  }
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),signMaterials.get(map));m.position.set(x,y,z);m.rotation.y=rot;p.add(m);return m;}
function pizza(p,x,y,z,r=.6){const g=group(p);g.position.set(x,y,z);const crust=cyl(g,0xd58b38,0,0,0,r,.13);cyl(g,0xf9cf68,0,.08,0,r*.88,.055);for(let i=0;i<5;i++){const a=i*2.4;ball(g,0xe55336,Math.cos(a)*r*.5,.13,Math.sin(a)*r*.5,r*.17,.35);}for(let i=0;i<3;i++){const a=i*2;ball(g,0x398d5d,Math.cos(a)*r*.35,.14,Math.sin(a)*r*.35,r*.1,.25);}return g;}
function slice(p){const g=group(p);const shape=new THREE.Shape();shape.moveTo(-.42,.38);shape.lineTo(.42,.38);shape.lineTo(0,-.5);shape.closePath();const m=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.1,bevelEnabled:true,bevelThickness:.04,bevelSize:.04,bevelSegments:1,steps:1}),material(0xffcd46));g.add(m);const crust=box(g,0xdc8932,0,.38,.055,.9,.15,.17);crust.rotation.z=-.015;ball(g,0xed5938,-.14,.17,.15,.1,1,.4);ball(g,0xed5938,.13,.06,.15,.09,1,.4);ball(g,0x35965f,0,-.2,.15,.06,1,.3);return g;}
const portraitData=await (await fetch('./assets/volti.json')).json();
const cast=characterWorkshop(THREE,portraitData,{material,cityColors,primitiveGeometries,batchStatic,
  sharedMaterials, clothMaps:[surfaceTexture('./assets/tessuto-lino.webp'),surfaceTexture('./assets/tessuto-righe.webp')],
  jerseyMap:surfaceTexture('./assets/maglia-dieci.webp')});
let pedestrianSerial=0, riderSerial=0;
const streetClothes=[0x517b85,0xb07957,0x859575,0xae6556,0x717ba1,0xc0955e,0x527e75,0x907388];
// At street distance a small spatial cluster stands in for fine facial and clothing detail.
function distantFigure(geo) {
  const {position,normal,color}=geo.attributes, bins=new Map(), remap=new Uint32Array(position.count);
  const p=[],n=[],c=[],samples=[],idx=[];
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const key=(Math.round(x/.068)+512)*1048576+(Math.round(y/.068)+512)*1024+Math.round(z/.068)+512;
    let j=bins.get(key);
    if(j===undefined) {
      j=samples.length;bins.set(key,j);p.push(0,0,0);n.push(0,0,0);c.push(0,0,0);samples.push(0);
    }
    remap[i]=j; samples[j]++;
    const o=j*3;
    p[o]+=x;p[o+1]+=y;p[o+2]+=z;
    n[o]+=normal.getX(i);n[o+1]+=normal.getY(i);n[o+2]+=normal.getZ(i);
    c[o]+=color.getX(i);c[o+1]+=color.getY(i);c[o+2]+=color.getZ(i);
  }
  for(let j=0;j<samples.length;j++) {
    const o=j*3, len=Math.hypot(n[o],n[o+1],n[o+2])||1;
    for(let k=o;k<o+3;k++){p[k]/=samples[j];n[k]/=len;c[k]/=samples[j];}
  }
  for(let i=0;i<geo.index.count;i+=3) {
    const a=remap[geo.index.getX(i)],b=remap[geo.index.getX(i+1)],d=remap[geo.index.getX(i+2)];
    if(a!==b&&a!==d&&b!==d)idx.push(a,b,d);
  }
  const out=new THREE.BufferGeometry();
  out.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  out.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
  out.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  out.setIndex(idx);return out;
}
const figurePool=new Map();
function placeFigure(parent,key,build) {
  let item=figurePool.get(key);
  if(!item) {
    const near=build(), far=new THREE.Group(), geos=new Set();
    batchStatic(near);
    for(const part of near.children) {
      const geo=part.material===cityColors ? distantFigure(part.geometry) : part.geometry;
      geos.add(geo);geos.add(part.geometry);
      const mesh=new THREE.Mesh(geo,part.material);
      mesh.receiveShadow=true;far.add(mesh);
    }
    for(const geo of geos)primitiveGeometries.add(geo);
    const template=new THREE.LOD();
    template.addLevel(near,0);template.addLevel(far,22,.12);
    item={template,geos,users:0};figurePool.set(key,item);
  }
  item.users++;
  const actor=item.template.clone();
  actor.userData.figureKey=key;
  parent.add(actor);return actor;
}
function releaseFigures(group) {
  group.traverse(o=>{
    const key=o.userData.figureKey;
    if(!key)return;
    const item=figurePool.get(key);
    item.users--;
    if(item.users===0) {figurePool.delete(key);figurePool.set(key,item);}
  });
  // A small idle pool avoids rebuilding recent outfits without retaining the entire cast history.
  let idle=0;
  for(const item of figurePool.values())if(!item.users)idle++;
  for(const [key,item] of figurePool) {
    if(idle<=12)break;
    if(item.users)continue;
    for(const geo of item.geos){primitiveGeometries.delete(geo);geo.dispose();}
    figurePool.delete(key);idle--;
  }
}
function human(parent,color,older=false,role='casual',seed=sceneryOffset+pedestrianSerial++) {
  const index=older ? (seed%2 ? 7 : 3) : seed%cast.count;
  const shirt=role==='casual'||role==='shopper' ? streetClothes[seed%streetClothes.length] : color;
  const occupation=older?'elder':role;
  return placeFigure(parent,[occupation,index,shirt].join('/'),()=>{
    const root=new THREE.Group();
    cast.avatar(root,{role:occupation,index,color:shirt});
    return root;
  });
}
function glowMaterial(){
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(32,32,1,32,32,32);
  gradient.addColorStop(0,'#fffada');gradient.addColorStop(.24,'#ffd57da0');gradient.addColorStop(1,'#ffb94100');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  const m=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),blending:THREE.AdditiveBlending,depthWrite:false});
  sharedMaterials.add(m);return m;
}
const headlight=glowMaterial();
function scooter(p,variant=0){const g=group(p);const colors=[0xef6d4e,0x4bb8b4,0xf7c946,0x6cbad3,0xf4eee0,0xa5a2d6,0x74b46e,0xdc827a];const c=colors[variant%8];shadow(g,.9,1.65);
  const wheels=[];for(const z of [-.85,.85]){const wg=group(g);wg.position.set(0,.43,z);const wheel=cyl(wg,0x24313b,0,0,0,.36,.21);wheel.rotation.z=Math.PI/2;const hub=cyl(wg,0xe4e8df,.12,0,0,.18,.04);hub.rotation.z=Math.PI/2;for(let n=0;n<3;n++){const spoke=box(wg,0x7b9298,.15,0,0,.025,.035,.5);spoke.rotation.x=n*Math.PI/3;}wheels.push(wg);}g.userData.wheels=wheels;
  const enamel=new THREE.MeshStandardMaterial({color:c,roughness:.28,metalness:.18});
  const panel=softBox(g,c,0,.66,-.38,.85,.51,1.4);
  panel.material=enamel;
  const mudguard=ball(g,c,0,.67,.85,.31,.46,1.57);
  mudguard.material=enamel;
  softBox(g,0x383b3e,0,.97,-.4,.7,.23,.94);
  for(const x of [-.41,.41]) {
    softBox(g,0xf2dcb7,x,.7,-.48,.025,.045,.85);
    ball(g,0xe58b35,x*.78,1.16,.77,.085,.75,.48);
  }
  ball(g,c,0,.9,.65,.48,1.2,.55);softBox(g,c,0,1.16,.67,.66,.85,.2).material=enamel;box(g,0x4a4940,0,1,-.35,.65,.17,.76);box(g,0xbac5c6,0,1.6,.69,1,.08,.09);for(const x of [-.52,.52]){cyl(g,0x4b4c49,x,1.63,.69,.065,.2);const mirror=cyl(g,0x4a595a,x,1.85,.66,.02,.42);ball(g,0xb7e8ee,x,2.08,.66,.12,.75,.3);}ball(g,0xbfc7bd,0,1.45,.8,.21,.8,.46);
  ball(g,0xffedb0,0,1.45,.86,.17,.77,.35);
  for (const y of [.94,1.02,1.10]) softBox(g,0x456061,0,y,.782,.27,.023,.022);
  g.traverse(part=>{if(part.isMesh)part.castShadow=true;});
  const index=variant===2 ? 3 : (variant*5+riderSerial++ +sceneryOffset)%cast.count;
  const rider=placeFigure(g,'scooter/'+variant+'/'+index,()=>{
    const rider=new THREE.Group();
    const outfit=[0xe2c197,0x7c997d,0x886b8d,0xdb9161,0x43687b,0x197c9a,0x9b664b,0x4a7774][variant];
    const driver=cast.avatar(rider,{role:'driver',index,color:outfit,hat:'helmet'});
    cast.seat(driver,.14,-.22);
    if(variant===0||variant===1||variant===3||variant===7) {
      const arm=driver.arms[1];
      arm.shoulder.rotation.set(-.58,0,.44);arm.elbow.rotation.set(-1.65,0,0);
      const hand=arm.hand;
      if(variant===0) pizza(hand,0,-.091,.14,.39).rotation.x=2.05;
      if(variant===1) ball(hand,0xd59751,0,-.13,.07,.15,.6,1.35);
      if(variant===3) {
        const cone=mesh(coneGeo,0xc89055,0,-.17,0,.085,.21,.085,hand);
        ball(hand,0xf4c29a,0,-.295,0,.09);cone.rotation.x=.12;
      }
      if(variant===7) cast.propInHand(arm,0x293f4b,.098,.19,.023);
    }
    if(variant===2)for(const x of [-.56,.56]) {
      softBox(rider,0xc7965d,x,.96,-.68,.33,.41,.34);
      const handle=new THREE.Mesh(new THREE.TorusGeometry(.094,.015,6,14),material(0x795b46));
      handle.position.set(x,1.19,-.68);rider.add(handle);
    }
    if(variant===4) for(let i=0;i<5;i++) {
      box(rider,i%2?0xf5eee0:0xe3c59b,0,1.11+i*.13,-.95,.85,.12,.70);
      box(rider,0xc4543a,.429,1.11+i*.13,-.95,.013,.027,.36);
    }
    if(variant===6) {
      const passenger=cast.avatar(rider,{role:'passenger',index:(index+3)%cast.count,color:0xc18b58,hat:'helmet'});
      cast.seat(passenger,.28,-.87,.83);
    }
    return rider;
  });
  // Keep the pivot of each wheel, batch the frame and trim once.
  g.remove(...wheels);
  for(const wheel of wheels)batchStatic(wheel);
  batchStatic(g);g.add(...wheels);
  const light=new THREE.Sprite(headlight);
  light.position.set(0,1.45,.995);light.scale.setScalar(1.35);g.add(light);
  g.userData.rider=rider;g.userData.variant=variant;return g;
}

const runner=group();runner.position.set(0,0,PLAYER_Z);const runnerShadow=shadow(runner,.6,.43);const body=group(runner);body.rotation.y=Math.PI;
const athlete=cast.avatar(body,{role:'runner',index:0,color:0x039ad0,hat:'cap'});
// A single curved strip sewn to the left shoulder, with a pinned edge and a loose hem.
// The cloth wraps behind the nape, follows both shoulders and overlaps the knot.
const wrap=new THREE.CatmullRomCurve3([
  [.13,.763,.055],[.159,.764,-.054],[.11,.754,-.15],
  [0,.737,-.182],[-.126,.746,-.149],[-.177,.745,-.086],[-.19,.727,-.167]
].map(x=>new THREE.Vector3(...x)));
const fold=new THREE.Mesh(new THREE.TubeGeometry(wrap,28,.044,9,false),material(0x009cc9));
athlete.chest.add(fold);
ball(athlete.chest,0x0295bb,-.172,.728,-.165,.075,.94,.89);
const fabric=new THREE.PlaneGeometry(1,1,8,24);
const weave=[], edge=new THREE.Color(0xfff6dc), blue=new THREE.Color(0x009cc9);
for(let i=0;i<=24;i++)for(let j=0;j<=8;j++){
  const tint=(i===6||i===7||i===19||i===20||j===0||j===8)?edge:blue;
  weave.push(tint.r,tint.g,tint.b);
}
fabric.setAttribute('color',new THREE.Float32BufferAttribute(weave,3));
fabric.attributes.position.setUsage(THREE.DynamicDrawUsage);
const scarf=new THREE.Mesh(fabric,new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true}));
scarf.frustumCulled=false;
athlete.chest.add(scarf);
let sway=0;
function flutter(dt){
  sway=lerp(sway,clamp((playerX-lanes[lane])*.12,-.24,.24),1-Math.exp(-7*dt));
  const pos=fabric.attributes.position;
  for(let i=0;i<=24;i++){
    const u=i/24, wave=phase*.64-5.7*u;
    const x=-.17-u*(.205+sway*.65)+.076*u*Math.cos(wave);
    const y=.738-.56*u+.20*u*u+.058*u*Math.sin(wave);
    const z=-.173-.72*u-.064*Math.sin(u*Math.PI);
    for(let j=0;j<=8;j++){
      const v=(j-4)*(.013+.019*Math.min(1,u*5)), twist=.54*Math.sin(wave+.4);
      const pleat=.016*Math.cos(j*1.6+u*3);
      pos.setXYZ(i*9+j,x+v*Math.cos(twist),y+v*Math.sin(twist)+pleat,z-v*.25+pleat*.6);
    }
  }
  pos.needsUpdate=true;fabric.computeVertexNormals();
}
runner.traverse(o=>{if(o.isMesh)o.castShadow=true;});runnerShadow.castShadow=false;
const shield = new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:0xffce56,wireframe:true,transparent:true,opacity:.26}));shield.scale.set(1.18,1.6,1.18);shield.position.y=1.2;runner.add(shield);shield.visible=false;
const auraPizza=pizza(runner,0,1.1,0,1.1);auraPizza.visible=false;
const football=ball(runner,0xfff5de,.58,.35,-1,.32);for(let i=0;i<6;i++){const p=ball(football,0x183844,Math.sin(i*2)*.85,Math.cos(i*2)*.8,.5,.22,.7,.3);}football.visible=false;

function historicStoneTexture(){const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#827d70';x.fillRect(0,0,256,256);for(let y=0;y<256;y+=32)for(let n=-1;n<5;n++){x.fillStyle=['#c5b99f','#b6ac94','#cbbda4','#bfb299'][(n+y/32+5)%4];x.fillRect(n*64+(y%64?32:0)+2,y+2,60,28);}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,3);return t;}
const historicStoneMat=new THREE.MeshStandardMaterial({map:historicStoneTexture(),roughness:1});
const basalt=surfaceTexture('./assets/basoli.webp',{repeat:true});
const basaltNormal=surfaceTexture('./assets/basoli-normali.webp',{repeat:true,color:false});
const basaltMat=new THREE.MeshStandardMaterial({map:basalt,normalMap:basaltNormal,
  normalScale:new THREE.Vector2(.68,.68),roughness:.79});
const plaster=surfaceTexture('./assets/intonaco.webp',{repeat:true});
const plasterColors=new Map();
function plasterMaterial(color) {
  if (!plasterColors.has(color)) {
    const mat=new THREE.MeshStandardMaterial({color,map:plaster,roughness:.96});
    plasterColors.set(color,mat); sharedMaterials.add(mat);
  }
  return plasterColors.get(color);
}
const windowMat=new THREE.MeshStandardMaterial({
  map:surfaceTexture('./assets/finestra.webp'),roughness:.38,metalness:.06
});
const waterMap=surfaceTexture('./assets/increspature.webp',{repeat:true});
const waterMat=new THREE.MeshStandardMaterial({map:waterMap,roughness:.34,metalness:.13});
const asphaltMat=new THREE.MeshStandardMaterial({map:surfaceTexture('./assets/asfalto.webp',{repeat:true}),roughness:.97});
const shopGlassMat=new THREE.MeshStandardMaterial({map:surfaceTexture('./assets/vetrina.webp'),roughness:.32,metalness:.12});
for (const mat of [asphaltMat,shopGlassMat,windowMat,waterMat]) sharedMaterials.add(mat);
const fishBoard = textureLoader.load('./assets/pescheria.webp');
fishBoard.colorSpace = THREE.SRGBColorSpace;
fishBoard.anisotropy = anisotropy;
const fishBoardMat = new THREE.MeshBasicMaterial({map:fishBoard});
const skyCanvas = document.createElement('canvas');
skyCanvas.width = 2048; skyCanvas.height = 1024;
const skyTexture = new THREE.CanvasTexture(skyCanvas);
skyTexture.colorSpace = THREE.SRGBColorSpace;
// Sky, horizon, key light, sky fill, bounced light and paving for each stop.
const daylight = [
  ['#4099cd','#ffe1b4',0xffdc9e,0xaccfff,0xffab76,0xfff0db],
  ['#517eb6','#ffb984',0xffae6c,0xaacbff,0xff9666,0xffe6da],
  ['#139bd5','#c6f7fa',0xfff1cc,0xa3dfff,0xf5c999,0xe1f6fc],
  ['#527fbb','#ffd3a0',0xffc48b,0xb1bcff,0xffaa7b,0xf6e3de],
  ['#369bd4','#ffdfb1',0xffda9b,0xb4dcff,0xffbc8c,0xf0f0fb],
  ['#4388b6','#f9ccb6',0xffc995,0x9acfff,0xffad83,0xdee5ed]
].map(([blue,haze,...colors])=>[blue,haze,...colors.map(c=>new THREE.Color(c)),new THREE.Color(haze)]);
const litSurfaces=[sun.color,skyLight.color,skyLight.groundColor,basaltMat.color,scene.fog.color];
function gradeLight(dt){
  const look=daylight[currentSky];
  for(let i=0;i<litSurfaces.length;i++)litSurfaces[i].lerp(look[i+2],1-Math.exp(-3.2*dt));
}
let currentSky=0;
const cloudLayer=new Image();
cloudLayer.onload=()=>lightDistrict(currentSky);
cloudLayer.src='./assets/nubi.webp';
function lightDistrict(index) {
  currentSky=index;
  const [blue, haze] = daylight[index], ctx = skyCanvas.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,0,skyCanvas.height);
  gradient.addColorStop(0, blue); gradient.addColorStop(.39, haze);
  ctx.fillStyle=gradient; ctx.fillRect(0,0,skyCanvas.width,skyCanvas.height);
  ctx.globalAlpha=.72;
  if(cloudLayer.naturalWidth)ctx.drawImage(cloudLayer,0,0,skyCanvas.width,skyCanvas.height);
  ctx.globalAlpha=1;
  skyTexture.needsUpdate=true; scene.background=skyTexture;
}
const skyGroup=group();
const ridgeTexture = textureLoader.load('./assets/somma-vesuvio.webp');
ridgeTexture.colorSpace = THREE.SRGBColorSpace;
const ridge = new THREE.Mesh(new THREE.PlaneGeometry(350, 76.56),
  new THREE.MeshBasicMaterial({map:ridgeTexture, transparent:true, fog:false, depthWrite:false}));
ridge.position.set(-24,36.6,-210);
ridge.renderOrder = -1;
skyGroup.add(ridge);
const frondMaterial=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.82});
sharedMaterials.add(frondMaterial);
function palm(p,x,z) {
  const g=group(p);
  g.position.set(x,0,z);
  cyl(g,0x927857,0,3.1,0,.19,6.2);
  for (let i=0;i<12;i++) cyl(g,0xb99b70,0,.45+i*.49,0,.21-i*.003,.075);
  const bladePositions=[], bladeColors=[];
  const greens=[0x44744e,0x568453,0x68915d,0x79995a].map(color=>new THREE.Color(color));
  const v=new THREE.Vector3();
  // Each arching rachis carries paired, tapered leaflets. All fronds share a draw.
  for (let k=0;k<13;k++) {
    const angle=k*2.39996+z*.17, length=2.8+(k%3)*.48, lift=k%2 ? 1.1 : .55;
    const along=new THREE.Vector3(Math.cos(angle),0,Math.sin(angle));
    const across=new THREE.Vector3(-along.z,0,along.x);
    function point(t,side,up) {
      v.copy(along).multiplyScalar(t*length).addScaledVector(across,side);
      v.y=6.1+lift*Math.sin(t*Math.PI)-t*t*1.3+up;
      return v.toArray();
    }
    function triangle(a,b,c,color) {
      bladePositions.push(...a,...b,...c);
      for(let j=0;j<3;j++) bladeColors.push(color.r,color.g,color.b);
    }
    for(let i=0;i<15;i++) {
      const t=i/15, end=(i+1)/15, width=.09+.47*Math.sin(Math.PI*t)**.65;
      const green=greens[(i+k)%4];
      triangle(point(t,-.035,0),point(end,0,.015),point(t,.035,0),green);
      for (const side of [-1,1]) {
        const root=point(t,0,0), fold=point(t+.095,width*.55*side,-.04);
        const tip=point(t+.14,width*side,-.26);
        triangle(root,fold,tip,green);
        triangle(root,tip,point(end,.012*side,0),greens[(i+k+1)%4]);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(bladePositions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(bladeColors,3));
  geo.computeVertexNormals();
  const crown=new THREE.Mesh(geo,frondMaterial);
  crown.castShadow=true; g.add(crown);
  return g;
}
function napoliFlagTexture(){const c=document.createElement('canvas');c.width=384;c.height=256;const x=c.getContext('2d');x.fillStyle='#079fda';x.fillRect(0,0,384,256);x.fillStyle='#0875b9';x.beginPath();x.arc(192,128,88,0,Math.PI*2);x.fill();x.strokeStyle='#ffffff';x.lineWidth=7;x.stroke();x.fillStyle='#ffffff';x.font='italic bold 146px Georgia';x.textAlign='center';x.textBaseline='middle';x.fillText('N',190,135);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
const napoliFlagMat=new THREE.MeshBasicMaterial({map:napoliFlagTexture(),side:THREE.DoubleSide});
function flag(p,x,y,z,napoli=false){const g=group(p);g.position.set(x,y,z);box(g,0x6d6a54,0,0,0,.035,1.4,.035);if(napoli){const m=new THREE.Mesh(new THREE.PlaneGeometry(1.12,.75,4,1),napoliFlagMat);m.position.set(.56,.3,0);const pos=m.geometry.attributes.position;for(let i=0;i<pos.count;i++)pos.setZ(i,Math.sin(pos.getX(i)*6)*.055);m.geometry.computeVertexNormals();g.add(m);}else{box(g,0x239563,.15,.3,0,.28,.55,.025);box(g,0xfff5e5,.43,.3,0,.28,.55,.025);box(g,0xe75d4b,.71,.3,0,.28,.55,.025);}return g;}
function muralTexture(){const c=document.createElement('canvas');c.width=384;c.height=512;const x=c.getContext('2d');x.fillStyle='#087ba9';x.fillRect(0,0,384,512);for(let i=0;i<24;i++){x.fillStyle=i%2?'#1296bf':'#1989b0';x.fillRect((i*71)%384,0,9,512);}x.fillStyle='#f7e9bc';x.font='900 46px Arial';x.textAlign='center';x.fillText('DIEGO',192,60);x.fillStyle='#85dcf4';x.beginPath();x.moveTo(48,480);x.quadraticCurveTo(60,300,192,305);x.quadraticCurveTo(330,305,338,480);x.fill();x.fillStyle='#e7ac84';x.beginPath();x.ellipse(192,219,77,100,0,0,7);x.fill();x.fillStyle='#302d32';for(let i=0;i<22;i++){x.beginPath();x.arc(192+Math.cos(i*.75)*75,155+Math.sin(i*.75)*44,25,0,7);x.fill();}x.fillStyle='#302d32';x.fillRect(146,208,35,8);x.fillRect(205,208,35,8);x.fillRect(151,222,14,8);x.fillRect(214,222,14,8);x.fillRect(176,274,36,7);x.fillStyle='#f7e9bc';x.font='900 105px Arial';x.fillText('10',192,450);x.font='900 17px Arial';x.fillText('NAPOLI TI AMA',192,498);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
const diegoMat=new THREE.MeshBasicMaterial({map:muralTexture()});
const muralURL='./assets/diego-mural.jpg';new THREE.TextureLoader().load(muralURL,t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(renderer.capabilities?.getMaxAnisotropy?.()||1,8);diegoMat.map=t;diegoMat.needsUpdate=true;});
const totoMats=['./assets/toto-principe.jpg','./assets/toto-matta.jpg'].map((url,index)=>{const m=new THREE.MeshBasicMaterial({color:0xffffff});new THREE.TextureLoader().load(url,t=>{if(index===0){t.repeat.set(455/639,380/425);t.offset.set(170/639,30/425);}else{t.repeat.set(.575,1);t.offset.set(.235,0);}t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(renderer.capabilities?.getMaxAnisotropy?.()||1,8);m.map=t;m.needsUpdate=true;});return m;});
const segments=[];const segmentLength=18, segmentCount=13;
const shopNames=['PIZZERIA DA GIGI','BAR • NU CAFÈ','SFUGLIATELLE','O’ RE DEL BABÀ','FORZA NAPOLI','FRIGGITORIA','GELATI E FELICITÀ'];
function architecturalArch(p,x,y,z,r,side,color=0xf6dfbb){const arch=new THREE.Mesh(new THREE.TorusGeometry(r,.09,4,12,Math.PI),material(color));arch.rotation.y=side===-1?Math.PI/2:-Math.PI/2;arch.position.set(x,y,z);p.add(arch);}
function streetLamp(p,x,z,ornate=false) {
  const g=group(p), iron=0x344d50;
  g.position.set(x,0,z);
  cyl(g,iron,0,2.05,0,.074,4.1);
  cyl(g,iron,0,.28,0,.2,.56);
  for (const y of [.56,.74,3.65]) cyl(g,iron,0,y,0,.14,.09);
  for (const dx of ornate ? [-.59,0,.59] : [0]) {
    const y=dx ? 3.91 : 4.22;
    if (dx) {
      const arm=box(g,iron,dx*.5,y-.15,0,.71,.075,.075);
      arm.rotation.z=Math.sign(dx)*.37;
    }
    cyl(g,iron,dx,y,0,.18,.09);
    const glass=mesh(new THREE.CylinderGeometry(.23,.135,.42,6),0xffe2a2,dx,y+.23,0,1,1,1,g);
    for (let j=0;j<3;j++) {
      const a=j*Math.PI*2/3;
      box(glass,iron,.17*Math.cos(a),0,.17*Math.sin(a),.026,.43,.026);
    }
    mesh(coneGeo,iron,dx,y+.54,0,.29,.25,.29,g);
    ball(g,iron,dx,y+.71,0,.055,1.4);
  }
  return g;
}
function cafeTable(p,x,z,seed){const g=group(p);g.position.set(x,.2,z);cyl(g,0xf1deae,0,.88,0,.58,.1);cyl(g,0x556a62,0,.45,0,.05,.86);for(const dx of [-.83,.83]){box(g,seed%2?0x3d9f9d:0xe87352,dx,.48,0,.53,.08,.55);box(g,seed%2?0x3d9f9d:0xe87352,dx,.8,-.26,.53,.6,.07);for(const zz of [-.2,.2])box(g,0x52655d,dx,.22,zz,.045,.46,.045);}cyl(g,0xfff4df,.12,.98,0,.1,.15);cyl(g,0x643b25,.12,1.06,0,.07,.015);return g;}
function boat(p,x,z,seed){const g=group(p);g.position.set(x,.04,z);const hull=ball(g,seed%2?0xe9e5c9:0x427da5,0,0,0,.65,.35,2.3);box(g,0xdfbd82,0,.17,0,.6,.1,1.4);if(seed%2){cyl(g,0xc4b99a,0,1.3,0,.035,2.6);const shape=new THREE.Shape();shape.moveTo(.05,.1);shape.lineTo(.05,2.35);shape.lineTo(1.35,.1);const sail=new THREE.Mesh(new THREE.ShapeGeometry(shape),material(0xfff3dc));sail.position.y=.2;sail.rotation.y=-.6;g.add(sail);}return g;}
function castelOvo(p){const g=group(p);g.name='castel-dell-ovo';g.position.set(20,0,0);
  ball(g,0xb7b4a2,0,-.1,0,8.7,.15,.8);for(let n=0;n<14;n++){const a=n*2.4;ball(g,n%2?0xc6c2ac:0xa6aa9d,Math.cos(a)*7.2,.12,Math.sin(a)*5.5,.7,.65,1.2);}
  box(g,0xc3a574,0,2.1,0,13,4.2,8.5);box(g,0xe0c595,0,4.32,0,13.4,.35,8.8);
  box(g,0xc7ab7e,-3.5,5.7,1.3,5.2,4,5.2);box(g,0xe0c595,-3.5,7.85,1.3,5.5,.3,5.5);
  box(g,0xc7ae83,4,4.75,-1.1,4.5,3.2,5.3);box(g,0xe5cda2,4,6.45,-1.1,4.8,.3,5.6);
  box(g,0xd1b887,1,5.2,-2.7,4,1.7,2.2);box(g,0x6e6d59,.7,1.35,4.28,1.7,2.7,.045);
  const arch=new THREE.Mesh(new THREE.TorusGeometry(.85,.18,4,14,Math.PI),material(0xe3c897));arch.position.set(.7,2.62,4.34);g.add(arch);
  for(let n=0;n<10;n++){box(g,0xd7bd91,-5.9+n*1.3,4.7,4.12,.55,.7,.7);box(g,0xd7bd91,-5.9+n*1.3,4.7,-4.12,.55,.7,.7);}
  for(let n=0;n<4;n++){box(g,0xe0c595,-5.7+n*1.4,8.15,3.7,.55,.6,.55);box(g,0xe0c595,2.3+n*1.1,6.75,1.3,.5,.5,.55);}
  for(let floor=0;floor<2;floor++)for(let w=0;w<3;w++){box(g,0x6d756a,-4.9+w*1.45,5.1+floor*1.65,3.93,.25,.67,.025);box(g,0x6e786a,2.5+w*1.5,4.65,1.57,.3,.65,.025);}
  for(let n=0;n<35;n++){const row=Math.floor(n/7);box(g,n%2?0xd5b98a:0xbda072,-5.8+(n%7)*1.85+(row%2)*.35,.5+row*.72,4.26,1.5,.025,.02);}
  box(g,0xd6c39b,-9.7,.52,1,7,.4,2.1);for(let n=0;n<6;n++)box(g,0xc1b693,-12.8+n*1.2,.95,1.97,.13,.7,.13);
  flag(g,-3.8,8.8,1);sign(g,'CASTEL DELL’OVO',0,3.2,4.4,4.5,.55,'#e6cea0','#716142');
}
function diegoShrine(p){const g=group(p);g.name='maradona-shrine';g.position.set(-6.8,0,0);g.rotation.y=Math.PI/3;
  box(g,0xd5a688,0,4.8,-1.1,6.4,9.6,2.2);box(g,0xf7dfb0,0,9.7,-1.1,6.8,.25,2.6);
  const mural=new THREE.Mesh(new THREE.PlaneGeometry(5.7,7.6),diegoMat);mural.position.set(0,5.55,.025);g.add(mural);
  sign(g,'DIEGO VIVE',0,1.3,.16,5.8,.65,'#0294bc','#fff1d0');box(g,0xc49c6d,0,.55,.4,5.8,.35,1.3);
  for(let n=0;n<10;n++){const x=-2.4+n*.52;cyl(g,n%2?0xfff6da:0xe5654b,x,.95,.5,.08,.4+(n%3)*.1);ball(g,0xffbf3c,x,1.2+(n%3)*.05,.5,.05,1.7);}
  for(let n=0;n<3;n++){flag(g,-3+n*3,3.8,.2,true);sign(g,'10',-2+n*2,2.6,.14,.7,.8,'#0c9ec5','#ffffff');}
  const fan=human(p,0x079bc3,false,'fan');fan.position.set(-5.4,.2,4);fan.rotation.y=-1.7;
  const tourist=human(p,0xedbd54,false,'tourist');tourist.position.set(-6.8,.2,3.3);tourist.rotation.y=-1;
}
function church(p,side){const g=group(p);g.name='historic-church';g.position.set(side*9.3,0,0);g.rotation.y=side===-1?Math.PI/2:-Math.PI/2;
  box(g,0xe3c79a,0,4,-1,7.8,8,4);box(g,0xf6dfb6,0,8,-.8,8.2,.35,4.5);const pediment=mesh(coneGeo,0xe5c99a,0,9,-.8,5.3,2,1.4,g);pediment.rotation.y=Math.PI/4;
  for(const x of [-3.2,-2.4,2.4,3.2]){cyl(g,0xf3dfb5,x,4.5,1.13,.15,6.4);box(g,0xf6e9c9,x,1.3,1.13,.44,.3,.45);}
  box(g,0x665445,0,1.65,1.06,1.8,3.3,.08);const rose=new THREE.Mesh(new THREE.TorusGeometry(.65,.11,6,20),material(0xf6e2be));rose.position.set(0,6.3,1.07);g.add(rose);ball(g,0x77989c,0,6.3,1.04,.57,1,.08);box(g,0xf4e0b4,0,6.3,1.12,.08,1.2,.08);box(g,0xf4e0b4,0,6.3,1.12,1.2,.08,.08);
  box(g,0xdfbf8d,4.7,5,-1,1.8,10,1.9);mesh(coneGeo,0xa97659,4.7,10.8,-1,1.4,1.6,1.4,g).rotation.y=Math.PI/4;box(g,0x6f786c,4.7,8.3,.02,.65,1.2,.03);box(g,0xf9e3b8,0,10.6,-.7,.12,1.5,.12);box(g,0xf9e3b8,0,10.9,-.7,.9,.12,.12);
}
function facade(p,side,z,seed,zone){const palette=[...districts[zone].colors,0xe5aa82,0xf2d8ad,0xdb9e82,0xe3c17c];const front=p.userData.plazaSides?.includes(side)?10.3:zone===1?5.85:zone===3?6.9:7.8;const floors=zone===3?1+(seed%2):2+(seed%3),h=3.35+floors*2.75,depth=5.8;
  const faceX=side*(front+((seed%3)-1)*.18);const g=group(p);g.position.z=z;
  const wall=box(g,palette[seed%palette.length],faceX+side*2.8,h/2,0,5.6,h,depth);wall.material=plasterMaterial(palette[seed%palette.length]);if(zone===3){wall.material=historicStoneMat;for(const dx of [-1.45,1.45]){const roof=box(g,seed%2?0xac795d:0xb48368,faceX+side*2.8+dx,h+.48,0,3.05,.15,6.2);roof.rotation.z=dx<0?.27:-.27;}};box(g,0xead8b9,faceX+side*.03,1.4,0,.12,2.8,depth);box(g,0xf9e2bc,faceX+side*2.7,h+.13,0,5.9,.26,6.05);
  const shutter=[0x337d70,0x6c7f7a,0x746d7c,0x387a90][seed%4];
  for(let floor=0;floor<floors;floor++)for(const wz of [-1.45,1.45]){const y=4.05+floor*2.75;box(g,0x36515b,faceX-side*.025,y,wz,.06,1.5,.94).material=windowMat;for(const off of [-.67,.67]){box(g,shutter,faceX-side*.1,y,wz+off,.12,1.65,.3);for(let n=0;n<4;n++)box(g,0x294b4b,faceX-side*.17,y-.52+n*.34,wz+off,.015,.025,.23);}box(g,0xffe7bf,faceX-side*.12,y-.82,wz,.22,.12,1.8);
    if((floor+seed)%2===0){box(g,0xb7a58a,faceX-side*.5,y-.94,wz,.95,.13,1.95);box(g,0x374b4b,faceX-side*.96,y-.4,wz,.04,.045,1.95);for(let n=0;n<5;n++)box(g,0x374b4b,faceX-side*.96,y-.65,wz-.9+n*.45,.035,.5,.035);if((floor+seed)%3===0){cyl(g,0xb96c4d,faceX-side*.68,y-.68,wz+.6,.14,.28);ball(g,0x4b9a63,faceX-side*.68,y-.43,wz+.6,.22,.8);}}
  }
  for(const wz of [-1.4,1.4]){box(g,0x354f53,faceX-side*.03,1.15,wz,.06,2.3,1.7);architecturalArch(g,faceX-side*.07,2.3,wz,.84,side);}
  if(seed%3!==0){const awningC=[0xd86f51,0x178c8e,0xd3a64c][seed%3];for(let a=0;a<5;a++){const aZ=-2.55+a*1.12;const top=box(g,a%2?0xffe4b7:awningC,faceX-side*.65,2.65,aZ,1.35,.07,.55);top.rotation.z=side*.14;box(g,a%2?0xffe4b7:awningC,faceX-side*1.27,2.51,aZ,.07,.3,.55);}}
  sign(g,zone===3?['LIBRERIA NILO','PRESEPI E MERAVIGLIE','PIZZA A PORTAFOGLIO','BOTTEGA DEI CORNICELLI','PASTA FATTA IN CASA','CUOPPO FRITTO'][seed%6]:shopNames[seed%shopNames.length],faceX-side*.12,3.05,0,5,.62,'#fff0cc',seed%2?'#b45339':'#236c69','',side===-1?Math.PI/2:-Math.PI/2);
  if(seed%4===1){cyl(g,0x70695b,faceX+side*2,h+1,1.5,.025,1.8);box(g,0x70695b,faceX+side*2,h+1.5,1.5,.025,.03,1.2);}
  if(seed%5===0){const dish=ball(g,0xeee2c9,faceX+side*.5,h+.6,1.5,.42,.8,.18);dish.rotation.y=-side*.7;}
  if(seed%3===0||zone===1&&seed%2===0){flag(g,faceX-side*.2,6.8,.5,seed%4!==0);const balconyFloor=seed%2;
    if(balconyFloor<floors){
      const nonna=human(g,0xb38eac,true);nonna.position.set(faceX-side*.52,3.18+balconyFloor*2.75,1.45);
      nonna.rotation.y=-side*Math.PI/2;nonna.scale.setScalar(.68);
    }}
  if(seed%4===0){const shopper=human(g,[0xeac25c,0xe88666,0x209aaf,0xf1e0be][seed%4],seed%8===0);shopper.position.set(faceX-side*.62,.19,1);shopper.scale.setScalar(.8);shopper.rotation.y=-side*.3;}
}
function totoMural(p,side,index){const g=group(p);g.name='toto-mural-'+index;g.position.set(side*7.9,0,0);g.rotation.y=-side*Math.PI/3;box(p,0xe2be98,side*14,5,0,5,10,18);
  const w=index===0?6.6:3.65,h=index===0?5.5:8.45,wallH=index===0?9:10.4;box(g,index===0?0xcabda9:0xe1b390,0,wallH/2,-.7,w+.55,wallH,1.4);box(g,0xf5ddad,0,wallH+.1,-.7,w+.9,.25,1.7);
  const mural=new THREE.Mesh(new THREE.PlaneGeometry(w,h),totoMats[index]);mural.position.set(0,index===0?5.2:5.5,.025);g.add(mural);
  sign(g,index===0?'TOTÒ • IL PRINCIPE':'TOTÒ • A MATT’!',0,index===0?1.45:.8,.08,w,.6,'#2c5366','#fff0cb');sign(g,'VICO TOTÒ',0,wallH-.2,.04,3.4,.45,'#fff0d5','#62544b');
  for(const x of [-2.2,2.2]){cyl(g,0xba7252,x,.5,.7,.28,.65);ball(g,0x508957,x,1,.7,.48,1.25);}const fan=human(g,0xf4c254,false,'fan');fan.position.set(index===0?2.6:-2.6,.2,2);fan.scale.setScalar(.8);fan.rotation.y=index===0?-.7:.7;flag(g,-w/2,3,.1,true);
}
const toledoShops=[
  {name:'ZARA',kind:'fashion',bg:'#fff9ef',fg:'#252d31'},
  {name:'MINISO',kind:'toys',bg:'#e83f42',fg:'#ffffff'},
  {name:'INTESA SANPAOLO',kind:'bank',bg:'#1d7661',fg:'#ffffff'},
  {name:'H&M',kind:'fashion',bg:'#fff9ef',fg:'#c33136'},
  {name:'LEOPOLDO INFANTE',kind:'pastry',bg:'#c35270',fg:'#fff1dc'},
  {name:'KIKO MILANO',kind:'beauty',bg:'#222c38',fg:'#ffffff'},
  {name:'BERSHKA',kind:'fashion',bg:'#fff9ef',fg:'#252d31'},
  {name:'OTTICA TOLEDO',kind:'optician',bg:'#386e71',fg:'#ffffff'},
  {name:'BAR • ESPRESSO',kind:'cafe',bg:'#327b70',fg:'#fff1cf'},
  {name:'CALZATURE',kind:'shoes',bg:'#9e583d',fg:'#fff3da'},
  {name:'SFUGLIATELLE',kind:'pastry',bg:'#a9543b',fg:'#fff1dc'}
];
// Meshes baked by tools/garden.py. Share buffers across recycled sections.
const garden={};
for(const [name,[positions,indices,ranges]] of Object.entries(await (await fetch('./assets/giardino.json')).json())){
  const geo=new THREE.BufferGeometry(), colors=new Float32Array(positions.length);
  let i=0;
  for(const [end,hex] of ranges){
    const tint=new THREE.Color(hex);
    while(i<end)tint.toArray(colors,3*i++);
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  primitiveGeometries.add(geo);garden[name]=geo;
}
function plant(g,name,x,z,size,angle){
  const tree=new THREE.Mesh(garden[name],cityColors);
  tree.scale.setScalar(size);tree.rotation.y=angle;
  tree.position.set(x,.17,z);tree.castShadow=true;g.add(tree);
}
function festone(g,z,height){
  // Segmented catenary with brass sockets and alternating cloth pennants.
  const y=x=>height+.023*x*x;
  for(let i=-8;i<8;i++){
    const x=i+.5;
    const wire=box(g,0x26373e,x,y(x),z,1.08,.032,.032);
    wire.rotation.z=Math.atan(.046*x);
    const flag=mesh(coneGeo,i%2?0x00bfea:0xfff6d8,x,y(x)-.35,z,.38,.69,.07,g);
    flag.rotation.z=Math.PI+.1*Math.sin(i+z);
    ball(g,0xffdc86,i,y(i)-.065,z,.078,1.35);
  }
}
function terrazzo(g,x,y,seed){
  const iron=0x203d40;
  for(const side of [-1,1]){
    box(g,seed%2?0x327468:0x355468,x+side*1.04,y,.15,.42,1.64,.11);
    box(g,iron,x+side*.92,y-.48,.56,.045,.78,.85);
  }
  box(g,0xf6d8a9,x,y-.9,.53,2.1,.16,1.03).castShadow=true;
  for(const h of [-.66,-.12])box(g,iron,x,y+h,.98,1.95,.052,.045);
  for(let j=-4;j<=4;j++)box(g,iron,x+j*.23,y-.45,.98,.036,.75,.036);
  box(g,0xb14e36,x,y-.32,1.08,1.16,.27,.25);
  for(let j=-2;j<=2;j++){
    ball(g,0x357044,x+j*.23,y-.12,1.09,.175,.94);
    ball(g,seed%3?0xff4161:0xffb5c6,x+j*.23,y-.06+.06*Math.cos(j*2),1.21,.103);
  }
}
function retailFacade(p,side,z,seed,tall){const g=group(p);g.position.set(side*8,0,z);g.rotation.y=side===-1?Math.PI/2:-Math.PI/2;const shop=toledoShops[((seed%toledoShops.length)+toledoShops.length)%toledoShops.length],brand=shop.name,h=tall?10.3+(seed%3)*2.7:7.6;p.userData.shops??=[];p.userData.shops.push(brand);
  box(g,[0xd77b58,0xffce81,0xe29b77,0xffe6bd,0xd3a578][seed%5],0,h/2,-2.2,8.7,h,4.5).material=plasterMaterial([0xd77b58,0xffce81,0xe29b77,0xffe6bd,0xd3a578][seed%5]);box(g,0xf8e8ca,0,h+.12,-2.2,9,.24,4.7);box(g,0x304c51,0,1.65,.06,8.2,3.2,.09);
  for(const x of [-3,-1.5,0,1.5,3]){box(g,0x8ac5ca,x,1.55,.12,1.3,2.75,.05).material=shopGlassMat;box(g,0xd4bd97,x-.71,1.7,.16,.12,3.4,.14);box(g,0xdef4e8,x,2.78,.16,1.15,.035,.02);}
  for(const x of [-2.3,2.3]){box(g,0xd4a261,x,.24,.38,1.1,.25,.7);
    if(shop.kind==='fashion'){ball(g,0xf4e5d0,x,2.1,.26,.15);box(g,seed%2?0x1aa5c5:0xe99870,x,1.52,.24,.48,.85,.14);box(g,0x294d62,x-.13,.81,.24,.16,.57,.13);box(g,0x294d62,x+.13,.81,.24,.16,.57,.13);}
    if(shop.kind==='toys'){for(const dx of [-.3,.3]){const c=dx<0?0xf0d5b8:0xf0c2d1;ball(g,c,x+dx,1,.28,.26,1.2,.55);ball(g,c,x+dx,1.42,.28,.25,1,.65);for(const e of [-.19,.19])ball(g,c,x+dx+e,1.61,.28,.1,1,.6);for(const e of [-.07,.07])ball(g,0x36454d,x+dx+e,1.44,.46,.026);}}
    if(shop.kind==='pastry'||shop.kind==='cafe'){for(let n=0;n<4;n++){box(g,0xffe2b1,x,1+n*.34,.3,1.2,.06,.55);for(const dx of [-.35,0,.35]){if(n%2)mesh(coneGeo,0xd99b50,x+dx,1.13+n*.34,.35,.15,.21,.14,g);else ball(g,0xd89a4d,x+dx,1.12+n*.34,.35,.13,1.25,.75);}}}
    if(shop.kind==='beauty'){for(let n=0;n<3;n++){box(g,0xeee4da,x,1+n*.5,.3,1.2,.07,.4);for(let k=0;k<5;k++){box(g,0x252f39,x-.45+k*.22,1.22+n*.5,.38,.09,.35,.09);ball(g,[0xdd557a,0xc83745,0xdf956b][n],x-.45+k*.22,1.42+n*.5,.38,.055,1.2,.8);}}}
    if(shop.kind==='optician'){for(let n=0;n<3;n++)for(const dx of [-.16,.16]){const rim=new THREE.Mesh(new THREE.TorusGeometry(.13,.025,4,10),material(0x202e36));rim.position.set(x+dx,1+n*.5,.3);g.add(rim);}}
    if(shop.kind==='shoes'){for(let n=0;n<3;n++){box(g,0xe9d2ad,x,1+n*.5,.3,1.3,.07,.4);for(const dx of [-.3,.3])box(g,n%2?0x934c39:0xfff0d5,x+dx,1.14+n*.5,.3,.27,.18,.43);}}
  }
  if(shop.kind==='bank'){box(g,0xf4ede1,0,1.7,.2,2.2,3.2,.25);box(g,0x317c71,0,1.65,.38,1.3,2.3,.3);box(g,0x203c49,0,1.93,.56,.88,.61,.04);box(g,0x91d3c8,0,1.93,.59,.7,.42,.02);box(g,0x273f4b,0,1.21,.56,.65,.08,.05);sign(g,'BANCOMAT',0,2.65,.56,1.6,.28,'#1d7661','#ffffff');for(const x of [-2.3,2.3]){cyl(g,0xf4ede1,x,1.8,.35,.24,3.6);box(g,0xf4ede1,x,3.5,.35,.7,.25,.7);}}
  sign(g,brand,0,3.8,.14,8,.8,shop.bg,shop.fg);
  for(const y of [4.4,h-.35])box(g,0xd7b78c,0,y,.08,8.9,.18,.25);for(const x of [-4.1,4.1])box(g,0xf9e6c4,x,h/2,.12,.25,h,.25);
  for(let y=5.25;y<h-.5;y+=2.7)for(const x of [-2.7,0,2.7]){box(g,0x425f68,x,y,.04,1.35,1.6,.08).material=windowMat;box(g,0xe6c59a,x,y-.86,.15,1.65,.12,.22);box(g,0xf7e8c9,x,y,.15,.07,1.6,.1);box(g,0xd0b28b,x,y+.86,.15,1.65,.15,.25);for(const dx of [-.76,.76])box(g,0xf9e6c4,x+dx,y,.14,.09,1.8,.16);}
  for(const x of [-2.7,0,2.7]){
    if(seed%3===0?x===0:x!==0)terrazzo(g,x,5.25,seed);
  }
  if(h>10)terrazzo(g,0,7.95,seed+1);
  box(g,0xfce6be,0,h-.3,.24,9,.25,.58).castShadow=true;
  box(g,0xb66042,0,h+.31,-2,9.12,.15,5);
  if(seed%2)plant(g,'limone',-3.85,1.89,.88,seed);
  // Projecting shop sign faces the approaching player and stays above the pavement.
  sign(p,brand,side*7.7,3.7,z+4.35,2.8,.72,shop.bg,shop.fg);
  if(shop.kind==='pastry'||shop.kind==='cafe'){for(let n=0;n<6;n++){const aw=box(g,n%2?0xf7dfb6:0x23938b,-3.7+n*1.45,3.15,.75,1.4,.09,1.5);aw.rotation.x=.12;}cafeTable(p,side*6.7,z,seed);}
  if(seed%3===0){flag(p,side*7.9,6.3,z+2,seed%4!==0);const shopper=human(p,0xdf9977,false,'shopper');shopper.position.set(side*6.3,.2,z+2);shopper.scale.setScalar(.8);}
}
function shoppingArcade(p,side){const g=group(p);g.name='galleria-umberto';g.position.set(side*9.6,0,0);g.rotation.y=side===-1?Math.PI/2:-Math.PI/2;
  box(g,0xe8cfaa,0,6.3,-2,16,12.6,5);box(g,0xf2debb,0,12.6,-2,16.6,.4,5.5);box(g,0x385969,0,4.1,.56,5.9,8.2,.08);
  const arch=new THREE.Mesh(new THREE.TorusGeometry(3,.24,5,22,Math.PI),material(0xf6e3be));arch.position.set(0,8.1,.7);g.add(arch);for(const x of [-3.1,3.1,-6.8,6.8]){cyl(g,0xf6e3be,x,4.8,.7,.2,9.6);box(g,0xf5dfb9,x,.4,.7,.8,.6,.8);}
  for(const x of [-5,5])for(const y of [3,6.4,10])box(g,0x5e7e83,x,y,.56,1.3,1.9,.08);for(let n=0;n<5;n++)box(g,0x76abb4,-2.2+n*1.1,4.3,.7,.055,7.4,.08);
  const roof=ball(g,0x7facb2,0,13.1,-1.7,4.1,.65,.8);for(let n=0;n<7;n++){const rib=new THREE.Mesh(new THREE.TorusGeometry(4.16,.055,4,20,Math.PI),material(0x475f66));rib.position.set(0,13,-1.7);rib.rotation.y=n*Math.PI/7;rib.scale.y=.65;g.add(rib);}sign(g,'GALLERIA UMBERTO I',0,10.7,.78,11,.8,'#e9d3ae','#624e38');
  sign(p,'GALLERIA UMBERTO I',side*8,6.5,6.3,4.5,.7,'#f2dfbe','#68563f');
}
function seafrontRestaurant(p,seed){const g=group(p);g.name='lungomare-dehors';g.position.set(-9.6,0,0);g.rotation.y=Math.PI/2;const eatery=seed%3!==2;
  if(!eatery){box(g,0xf0d6b0,0,2.2,-3,16,4.4,6);sign(g,'GRANITA & BABÀ',0,3.6,.1,10,.7,'#367e83','#fff3cf');for(const x of [-5,0,5]){box(g,0x548487,x,1.7,.04,2.6,2.8,.07).material=shopGlassMat;const aw=box(g,0xe6a65f,x,2.9,1,3.2,.14,2);aw.rotation.x=.1;}for(const z of [-4,4])cafeTable(p,-6.7,z,seed);palm(p,-7.1,0);return;}
  box(g,seed%2?0xf6d9b1:0xf1c397,0,2.25,-2.2,16,4.5,4.5);box(g,0xf6e7cc,0,4.55,-2.2,16.4,.22,4.8);for(let x=-6;x<=6;x+=3){box(g,0x43656a,x,1.55,.06,2.3,2.8,.08).material=shopGlassMat;}
  const label=seed%3===0?'PIZZERIA • SUL MARE':'CAFFÈ CARACCIOLO';sign(g,label,0,3.8,.15,14,.7,'#b74736','#fff1cf');
  for(let n=0;n<8;n++)box(g,n%2?0xf6e4bc:0xcd6752,-7+n*2,3.15,1.3,1.9,.1,2.5);for(const x of [-7,0,7])cyl(g,0x6d7b63,x,1.65,2.4,.055,3.3);
  for(const z of [-5,0,5])cafeTable(p,-6.5,z,seed);sign(p,seed%3===0?'PIZZERIA':'GELATO & CAFÈ',-7.8,3.6,7.2,3.9,.7,'#b74736','#fff1cf');
  // A little wood-fired oven behind the open counter.
  const oven=ball(g,0xd08e65,5,1.25,.5,1.1,1,.55);ball(g,0x493f36,5,1.05,1.08,.6,.7,.05);ball(g,0xffa44c,5,.85,1.14,.35,.4,.05);pizza(g,3,.9,1,.45);const chef=human(g,0xfaf1da,false,'chef');chef.position.set(1,.1,.5);chef.scale.setScalar(.78);
}
// Each landmark occupies two road sections; the following section leaves its frontage open.
function seafrontHotel(p,kind){const g=group(p);g.name='hotel-'+kind;g.position.set(-8.7,0,-9);g.rotation.y=Math.PI/2;const modern=kind==='royal',excelsior=kind==='excelsior',height=modern?18.5:excelsior?22:20.2,width=34;
  const wall=modern?0xf1f0de:excelsior?0xf0d4a6:0xe7d1b2,trim=0xffeccc;
  box(g,wall,0,height/2,-4.5,width,height,9).material=plasterMaterial(wall);box(g,0xbca58b,0,1.7,.05,width,3.4,.2);box(g,trim,0,height+.2,-4.5,width+.8,.4,9.6);
  for(let floor=0;floor<(modern?5:6);floor++){const y=5.1+floor*2.8;box(g,modern?0xf8f5df:0xd3b993,0,y+1.25,.16,width+.25,modern?.28:.13,.4);
    for(let n=0;n<11;n++){const x=-15+n*3;box(g,0x456975,x,y,.17,modern?2.5:1.45,1.9,.12).material=windowMat;box(g,0x83b6bb,x-.23,y+.25,.25,.11,1.3,.02);
      if(!modern){box(g,trim,x,y+1.02,.3,1.85,.18,.4);for(const dx of [-.85,.85])box(g,trim,x+dx,y,.28,.14,2.1,.2);if(floor===0||floor===3){box(g,trim,x,y-1,.55,2.1,.18,.95);box(g,0x4f615d,x,y-.55,1,2,.055,.055);for(const dx of [-.9,-.45,0,.45,.9])box(g,0x4f615d,x+dx,y-.74,1,.035,.44,.035);}}
    }
    if(modern){box(g,0x9bc0c1,0,y-.55,.7,width,.58,.12);box(g,0xf8f5df,0,y-.95,.45,width+.7,.18,1.25);}
    for(const side of [-1,1]){const x=side*(width/2+.06);box(g,trim,x,y+1.25,-4.5,.3,.17,9.4);for(const z of [-7.3,-4.5,-1.7]){box(g,0x456975,x,y,z,.12,1.85,1.4).material=windowMat;box(g,trim,x+side*.08,y+1,z,.2,.16,1.8);box(g,trim,x+side*.08,y-1,z,.25,.15,1.8);if(modern)box(g,0x9bc0c1,x+side*.1,y-.6,z,.15,.55,1.8);else for(const dz of [-.8,.8])box(g,trim,x+side*.08,y,z+dz,.16,2,.12);}}
  }
  for(const side of [-1,1])for(const z of [-8.7,-.3])box(g,trim,side*(width/2+.12),height/2,z,.35,height,.35);
  if(modern){box(g,0xe7e8dc,-11,height/2+.9,-6.5,10,height+1.8,11);for(let y=4.8;y<19;y+=2.8){box(g,0x759ca8,-11,y,.2,9,1.7,.1);box(g,0xf7f2dc,-11,y-1,.5,10,.2,1);}sign(g,'ROYAL CONTINENTAL',3,19.2,.4,23,1,'#f1efdb','#315b73');}
  else{for(const x of [-16,16]){box(g,trim,x,height/2,.35,.65,height,.65);for(let y=3.5;y<height;y+=1)box(g,0xd7c1a2,x,y,.7,.75,.12,.12);}for(const x of [-4.6,4.6])cyl(g,trim,x,2,.75,.32,4);
    if(excelsior){for(const x of [-14,14]){cyl(g,wall,x,11,-.2,2.1,22);for(let y=5;y<21;y+=2.8){box(g,0x456975,x,y,1.94,1.2,1.8,.08);cyl(g,trim,x,y-1,-.2,2.25,.16);}const roof=ball(g,0x6e8e87,x,23,-.2,2.3,.8);cyl(g,0xb29563,x,25,-.2,.08,1);ball(g,0xb29563,x,25.6,-.2,.14);}sign(g,'EXCELSIOR',0,21.3,.5,19,1,'#f0d4a6','#795c36');}
    else{box(g,0xf3e5ca,0,height+1.1,-3.2,27,1.6,5.5);for(let x=-12;x<=12;x+=3){cyl(g,0xd1b985,x,height+2.1,-.6,.07,2);box(g,0xf3e5ca,x,height+2.8,-3.2,3.1,.15,5.5);}sign(g,'GRAND HOTEL VESUVIO',0,19.6,.45,27,1,'#e7d1b2','#6b5536');sign(g,'CARUSO • ROOF GARDEN',0,22.7,-.25,14,.55,'#f3e5ca','#6b5536');}
  }
  box(g,0x304a54,0,1.7,.22,4,3.4,.15);box(g,0xcda861,0,1.7,.35,.08,3.4,.12);const canopy=box(g,modern?0x417f89:0x996140,0,3.5,1.5,9,.25,3);for(const x of [-4,4])cyl(g,0x9e8867,x,1.8,2.7,.07,3.6);
  sign(g,modern?'ROYAL CONTINENTAL':excelsior?'HOTEL EXCELSIOR':'GRAND HOTEL VESUVIO',0,3,.5,8,.45,modern?'#417f89':'#996140','#fff1d0');sign(g,modern||excelsior?'★★★★':'★★★★★',0,4.1,.45,3,.45,'#f0dbb7','#94723d');
  sign(p,modern?'ROYAL CONTINENTAL':excelsior?'EXCELSIOR':'VESUVIO',-8.1,6,7,5.5,.8,'#254b5a','#ffe5a7',modern||excelsior?'★★★★':'★★★★★');
  for(const x of [-12,12]){cyl(g,0xe0c99c,x,.55,1.2,.65,.9);ball(g,0x3d8662,x,1.5,1.2,.85,1.3);}const porter=human(g,modern?0x2b6676:0x9a4240,false,'porter');porter.position.set(2.8,.2,1.5);porter.scale.setScalar(.85);box(g,0xb89b70,-2.7,.65,1.6,.8,1.1,.6);box(g,0x876c57,-2.7,1.45,1.6,1,.45,.65);
}
function marketStall(p,x,z,seed){const g=group(p);g.name='historic-market';g.position.set(x,0,z);box(g,0x9d7452,0,.65,0,1.25,1.1,2.8);box(g,0xd4a76b,0,1.22,0,1.4,.14,3);for(const dz of [-1.3,1.3])cyl(g,0x735f49,0,1.75,dz,.04,3.5);
  for(let n=0;n<6;n++)box(g,n%2?0xeee0b8:0xa95843,0,3.35,-1.25+n*.5,1.8,.08,.48);
  if(seed%3===0){for(let n=0;n<16;n++){const book=box(g,[0xb9604c,0xe4bd6e,0x376f77][n%3],-.4+(n%3)*.35,1.4+(n%2)*.06,-1.15+Math.floor(n/3)*.44,.24,.27,.34);book.rotation.z=(n%3-1)*.1;}sign(g,'LIBRI USATI',0,2.9,1.55,2,.45,'#ede0ba','#4c695f');}
  else if(seed%3===1){for(let n=0;n<12;n++){ball(g,n%2?0xf4d14e:0xd9563e,-.4+(n%3)*.4,1.44,-1+Math.floor(n/3)*.6,.2,.85);}sign(g,'POMODORI & LIMONI',0,2.9,1.55,2.2,.45,'#ede0ba','#96462e');}
  else{for(let n=0;n<9;n++){const horn=mesh(coneGeo,0xd44738,-.4+(n%3)*.4,1.65,-1+Math.floor(n/3)*.85,.09,.65,.09,g);horn.rotation.z=.22;}sign(g,'SCIO’ SCIO’',0,2.9,1.55,2,.45,'#ede0ba','#96462e');}
}
function historicSquare(p,side){const g=group(p);g.name='piazza-del-gesu';g.position.set(side*9,0,0);box(g,0xd9c8a5,0,.02,0,7,.25,18);box(g,0xbda789,0,.65,0,3.3,1.3,3.3);box(g,0xe7d6b2,0,1.4,0,2.7,.25,2.7);box(g,0xc3ad89,0,4,0,1.4,5.2,1.4);cyl(g,0xe5d2a8,0,7,0,.8,.4);mesh(coneGeo,0xc9b38c,0,9,0,.7,4,.7,g);ball(g,0x91a395,0,11.4,0,.32,1.5);for(const y of [2,5.7,7.5,9.5]){box(g,0xe7d6b2,0,y,0,2.3-(y*.1),.22,2.3-(y*.1));for(const x of [-.65,.65])for(const z of [-.65,.65])ball(g,0xd8c7a5,x,y+.32,z,.22,1.5);}sign(g,'PIAZZA DEL GESÙ',0,2.3,1,3.7,.55,'#ecdfc0','#6d604c');for(const z of [-5,5]){cafeTable(p,side*6.3,z,3);marketStall(p,side*9.5,z,3);}
}

function tiledSurface(parent, x, z, width, depth, height = -.013, mat=basaltMat, tileWidth=6, tileDepth=6) {
  const geometry = new THREE.PlaneGeometry(width, depth);
  geometry.rotateX(-Math.PI / 2);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * width / tileWidth, uv.getY(i) * depth / tileDepth);
  }
  const paving = new THREE.Mesh(geometry, mat);
  paving.position.set(x, height, z);
  parent.add(paving);
}

function classicalColumn(parent, x, y, z, height, radius) {
  const stone = 0xf2dec2;
  cyl(parent, stone, x, y + height / 2, z, radius, height);
  cyl(parent, 0xc3ad94, x, y + .16, z, radius * 1.4, .32);
  cyl(parent, stone, x, y + height - .16, z, radius * 1.48, .33);
  box(parent, stone, x, y + height, z, radius * 3, .18, radius * 3);
}

function horse(parent, x, y, z, scale, color) {
  const g = group(parent);
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  ball(g, color, 0, 1.4, 0, .73, .73, 1.55);
  for (const dx of [-.38, .38]) for (const dz of [-.63, .62]) {
    box(g, color, dx, .61, dz, .18, 1.22, .22).rotation.x = dz * dx * .75;
  }
  ball(g, color, 0, 1.96, .74, .42, 1.75).rotation.x = .32;
  ball(g, color, 0, 2.41, 1.12, .36, .9, 1.55);
  for (const dx of [-.18, .18]) mesh(coneGeo, color, dx, 2.82, .98, .12, .48, .13, g);
  ball(g, color, 0, 1.05, -1.05, .2, 3.2).rotation.x = .3;
  box(g, color, 0, 2.25, -.13, .54, .89, .41);
  ball(g, color, 0, 2.9, -.1, .24, 1.18);
  return g;
}

function plebiscitoBasilica(parent) {
  const g = group(parent);
  g.position.set(34, 0, 0);
  g.rotation.y = -.98;
  const facade = 0xf4dfbf, roof = 0x96998b;
  // The colonnade opens into the square. The extremities turn towards the runner.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const angle = (i + .5) * Math.PI / 32;
      const x = side * (9 + 26 * Math.sin(angle)), z = 14 * (1 - Math.cos(angle));
      const bay = group(g);
      bay.position.set(x, 0, z);
      bay.rotation.y = -side * Math.atan2(14 * Math.sin(angle), 26 * Math.cos(angle));
      box(bay, 0xcdbda8, 0, .26, 0, 3, .5, 3.5);
      for (const depth of [-1, 1]) classicalColumn(bay, 0, .5, depth, 4.3, .34);
      box(bay, facade, 0, 5.05, 0, 3.05, .5, 3.5);
      box(bay, 0xbeae98, 0, 5.45, 0, 3.08, .3, 3.7);
    }
  }
  for (let i = 0; i < 4; i++) box(g, facade, 0, i * .22, 1, 18-i*.48, .45, 13-i*.65);
  cyl(g, 0xddc8ad, 0, 5.5, -5.8, 8.1, 10);
  for (const [x,z,r,y] of [[0,-5.8,8.3,10.3],[-8,-1.5,3.7,6.2],[8,-1.5,3.7,6.2]]) {
    cyl(g, facade, x, y-.7, z, r, 1.4);
    const dome = new THREE.SphereGeometry(r, 36, 16, 0, Math.PI*2, 0, Math.PI/2);
    mesh(dome, roof, x, y, z, 1, .86, 1, g);
    for (let i=0; i<16; i++) {
      const rib=group(g);
      rib.position.set(x,y,z);
      rib.rotation.y=i*Math.PI/8;
      const arc=new THREE.Mesh(new THREE.TorusGeometry(r,.045,4,18,Math.PI/2),material(0xafb1a1));
      arc.scale.y=.86; rib.add(arc);
    }
    cyl(g, facade, x, y+r*.86+.35, z, r*.09, .8);
    mesh(coneGeo, roof, x, y+r*.86+.95, z, r*.15, .52, r*.15, g);
  }
  box(g, 0xd4bfa4, 0, 4, 0, 15.8, 7.4, 4.2);
  for (const x of [-4.2,0,4.2]) {
    box(g,0xdcc9aa,x,3.2,2.2,2.45,4.75,.24);
    box(g,0x667069,x,3.2,2.35,2.02,4.38,.1);
  }
  for (let i=0; i<6; i++) classicalColumn(g, -6.8+i*2.72, .85, 4.5, 5.9, .49);
  box(g, facade, 0, 7.05, 3.1, 16.6, .65, 4.2);
  const pediment = new THREE.Shape();
  pediment.moveTo(-8.5, 0); pediment.lineTo(0, 3); pediment.lineTo(8.5, 0); pediment.closePath();
  mesh(new THREE.ExtrudeGeometry(pediment, {depth:3.8,bevelEnabled:false}), facade, 0, 7.36, 1.6, 1, 1, 1, g);
  for (const side of [-1,1]) {
    const cornice=box(g,0xe4caaa,side*4.25,8.87,5.45,9.12,.19,.38);
    cornice.rotation.z=-side*Math.atan2(3,8.5);
  }
  for (const x of [-12, 12]) {
    box(g, 0xaf9984, x, .23, 11, 3.1, .46, 4.3);
    box(g, 0xd4c4ac, x, 1.38, 11, 2.5, 2, 3.6);
    box(g, facade, x, 2.5, 11, 2.75, .28, 3.85);
    horse(g, x, 2.65, 11, 1.15, 0x49615a).rotation.y = x<0 ? .25 : -.25;
  }
}

function palaceWing(parent, side, seed) {
  const g = group(parent);
  g.position.x = side * 17;
  g.rotation.y = -side * Math.PI / 2;
  box(g, 0xb77b65, 0, 6.4, -2, 18, 12.8, 4).material=plasterMaterial(0xb77b65);
  for (const y of [.4, 4.9, 8.4, 12.5, 13]) box(g, 0xe4cbaa, 0, y, .15, 18, .27, .44);
  for (const x of [-6.75,-2.25,2.25,6.75]) {
    box(g, 0x505e5d, x, 1.65, .07, 2.5, 3.3, .17);
    const niche = new THREE.Mesh(new THREE.CircleGeometry(1.25,18,0,Math.PI),material(0x505e5d));
    niche.position.set(x,3.29,.16); g.add(niche);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.29,.15,5,20,Math.PI),material(0xe2c9a7));
    arch.position.set(x,3.2,.25); g.add(arch);
    for (const y of [6.65,10.4]) {
      box(g, 0xe9d1b0, x, y, .15, 2.05, 2.6, .24);
      box(g, 0x486462, x, y, .31, 1.64, 2.2, .12).material=windowMat;
      box(g, 0xdfc6a6, x, y, .42, .09, 2.2, .12);
    }
  }
  if (seed%3===0) flag(g,0,6,1);
}

function plazaSegment(parent, local, seed) {
  tiledSurface(parent, 0, 0, 106, segmentLength);
  if(local>=0 && seed%3===1) {
    const observer=human(parent,0xdbb17b,false,seed%2?'tourist':'shopper');
    observer.position.set(seed%2?-7.2:7.8,0,1.8);
    observer.rotation.y=seed%2?1.3:-.95;
  }
  const square = local <= 162;
  if (square) {
    palaceWing(parent,-1,seed);
    if (local===54) plebiscitoBasilica(parent);
    if (local<18 || local>108) palaceWing(parent,1,seed);
    if (local===0 || local===144) sign(parent,'PIAZZA DEL PLEBISCITO',-8,3,0,5.2,.9,'#f3e6cd','#344c4e','NAPOLI',.85);
  } else {
    for (const side of [-1,1]) {
      if ((seed+side)%4===0) {
        plant(parent,'pino',side*9,0,1,seed);
        cafeTable(parent,side*7,-4,seed);
      } else palaceWing(parent,side,seed);
    }
  }
  for (const side of [-1,1]) {
    for (const z of [-6,0,6]) cyl(parent,0x656962,side*5.4,.42,z,.23,.84);
    if (seed%2===0) streetLamp(parent,side*7.5,6,true);
  }
}

function nolanGate(parent) {
  const g = group(parent);
  const stone = 0x777871, trim = 0xe3d2b9, radius = 5.65;
  // The opening is real geometry and clears all three playable lanes.
  const wall = new THREE.Shape();
  wall.moveTo(-9,0); wall.lineTo(-radius,0); wall.lineTo(-radius,2.8);
  wall.absarc(0,2.8,radius,Math.PI,0,true);
  wall.lineTo(radius,0); wall.lineTo(9,0); wall.lineTo(9,13);
  wall.lineTo(-9,13); wall.closePath();
  mesh(new THREE.ExtrudeGeometry(wall,{depth:2.4,bevelEnabled:false}), stone,0,0,-1.2,1,1,1,g);
  for (const side of [-1,1]) {
    const x = side * 8.65;
    cyl(g,stone,x,5.3,0,2.7,10.6);
    for (const y of [.35,4.1,8.6,10.35]) cyl(g,0xa29e8f,x,y,0,2.86,.34);
    for (const y of [4.9,7.5]) box(g,0x3c4847,x,y,2.66,.34,1.08,.14);
    box(g,trim,side*(radius+.24),1.4,1.23,.48,2.8,.23);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(radius+.24,.3,8,48,Math.PI),material(trim));
  arch.position.set(0,2.8,1.29); g.add(arch);
  box(g,trim,0,10.5,1.29,3.8,2.9,.32);
  const relief=horse(g,0,9.25,1.54,.77,0xb3a28d);
  relief.rotation.y=Math.PI/2; relief.scale.x=.18;
  box(g,0xc4ac91,0,13.06,0,18.3,.38,2.9);
  sign(g,'PORTA NOLANA',0,12.47,1.42,4.2,.56,'#ebe0c8','#485351');
}

function marketCatch(parent, x, kind) {
  if (kind===1) {
    for (let n=0;n<11;n++) {
      const shell=ball(parent,n%2?0x374850:0x566775,x+(n%3-1)*.23,1.45,-.4+Math.floor(n/3)*.24,.14,.65,1.45);
      shell.rotation.y=n*1.6;
    }
  } else if (kind===2) {
    for (const z of [-.27,.34]) {
      ball(parent,0xac7667,x,1.49,z,.22,.83,1.17);
      for (let n=0;n<8;n++) {
        const a=n*Math.PI/4;
        const arm=ball(parent,0xbe897b,x+Math.sin(a)*.2,1.43,z+Math.cos(a)*.2,.07,.66,2.3);
        arm.rotation.y=a;
      }
    }
  } else {
    for (const z of [-.36,.05,.41]) {
      const fish=ball(parent,0x92b7b8,x,1.46,z,.28,.46,.45);
      fish.rotation.y=z*.65;
      mesh(coneGeo,0x608b93,x+.28,1.46,z,.12,.23,.09,parent).rotation.z=Math.PI/2;
    }
  }
}
function fishCounter(parent, side, z, seed) {
  const g = group(parent);
  g.position.set(side*6.7,.15,z); g.rotation.y=-side*Math.PI/2;
  const awning = [0x167e88,0x386f99,0xb55e47][seed%3];
  box(g,0x426e70,0,.62,0,3.8,1.2,1.4);
  for (const x of [-1.5,-.5,.5,1.5]) {
    box(g,0xd6e1dd,x,1.29,0,.94,.18,1.32);
    marketCatch(g,x,(seed+Math.floor(x+2))%3);
  }
  for (const x of [-1.85,1.85]) box(g,0x71736a,x,1.7,-.5,.08,3.4,.08);
  for (let i=0;i<8;i++) box(g,i%2?0xf2e2c7:awning,-1.75+i*.5,3.27,.05,.5,.15,2.2).rotation.x=.12;
  if (seed%3===1) {
    const vendor=human(g,0xf0e8d4,false,'vendor');
    vendor.position.set(-1.15,.16,-.9);
  }
  if (seed%2===0) {
    const board=new THREE.Mesh(new THREE.PlaneGeometry(2.28,1.28),fishBoardMat);
    board.position.set(0,2.5,-.43); g.add(board);
  }
}

function marketSegment(parent, local, seed) {
  tiledSurface(parent,0,0,32,segmentLength);
  if (local===72) nolanGate(parent);
  for (const side of [-1,1]) {
    if (local===72) continue;
    const street=group(parent);
    if (local>=36 && local<=108) street.position.x=side*5;
    for (const z of [-5.8,0,5.8]) facade(street,side,z,seed+Math.round((z+6)*1.2)+(side+1)*2,5);
    fishCounter(parent,side,side*3,seed+(side+1));
    if ((seed+side)%3===0) streetLamp(parent,side*5.6,-6);
  }
}

// Majolica inlays on stone, white paint on asphalt. Merged with each chunk.
function laneInlays(g,zone){
  for(const x of [-1.5,1.5])for(const z of [-6,0,6]){
    if(zone===2){box(g,0xfff3cf,x,.004,z,.10,.018,2);continue;}
    for(const side of [-1,1])box(g,0xffeccc,x,.005,z+side*.56,.095,.016,.68);
    box(g,0xfff0c4,x,.006,z,.32,.018,.32).rotation.y=Math.PI/4;
    box(g,zone===5?0xd66134:0x16739c,x,.017,z,.204,.014,.204).rotation.y=Math.PI/4;
  }
}
// Race arch at the exact course boundary (the segment origin is its centre).
function finishArch(g){
  const arch=group(g);
  arch.position.z=segmentLength/2;
  for(const side of [-1,1]){
    const x=side*4.62;
    cyl(arch,0x073552,x,2.95,0,.115,5.9);
    cyl(arch,0xffcb43,x,.48,0,.245,.96);
    ball(arch,0xffd351,x,6.12,0,.21);
    for(let i=0;i<5;i++){
      const tag=box(arch,i%2?0xffebbd:0x00acd0,x,1.55+i*.52,0,.37,.49,.35);
      tag.rotation.y=Math.PI/4;
    }
  }
  box(arch,0x043657,0,5.1,0,9.3,1.59,.18);
  for(const y of [4.33,5.88])box(arch,0xffc833,0,y,.09,9.34,.10,.08);
  sign(arch,'ARRIVO',0,5.1,.12,4.24,1.31,'#073952','#fff1ce','GIRO DI NAPOLI');
  for(const side of [-1,1])for(let i=0;i<7;i++)for(let j=0;j<4;j++){
    if((i+j)%2===0)box(arch,0xfff0cf,side*(2.34+i*.331),4.6+j*.33,.12,.333,.33,.041);
  }
  for(let i=-9;i<=9;i++)for(let j=0;j<2;j++)
    box(arch,(i+j)%2?0xfff4db:0x074064,i*.48,.035,j*.48-.24,.48,.034,.48);
}
function buildSegment(g,idx,zone){
  laneInlays(g,zone);
  if(daily&&g.userData.courseDistance===finishLine)finishArch(g);
  g.userData.zone=zone;g.userData.shops=[];const course=g.userData.courseDistance??idx*18;const seed=Math.floor(Math.max(0,course)/18)+sceneryOffset;const local=course%districtLength;const landmark=Math.abs(local-180)<8;g.userData.hotel=zone===2?({126:'vesuvio',270:'royal',378:'excelsior'}[local]||null):null;g.userData.plazaSides=zone===1?((local>=36&&local<=90)||(local>=108&&local<=180)?[-1]:local>=252&&local<=306?[1]:[]):zone===3&&local>=252&&local<=324?[1]:[];g.userData.plaza=g.userData.plazaSides.includes(-1);g.userData.landmark=landmark?(zone===2?'castle':zone===1?'diego':zone===3?'church':'galleria'):null;g.userData.toto=zone===1&&(Math.abs(local-90)<8||Math.abs(local-306)<8)?(local<150?'left':'right'):null;g.userData.signature=['shopping','vicoli','promenade','botteghe','piazza','mercato'][zone];
  if (zone === 4 || zone === 5) {
    if (zone === 4) {
      plazaSegment(g,local,seed);
      if(local>=36&&local<=108&&seed%2)plant(g,'limone',-6.6,0,1.1,seed);
    }
    else {marketSegment(g,local,seed);if(seed%4===1)festone(g,-2,6.1);}
    batchStatic(g);
    return;
  }
  if (zone === 2) tiledSurface(g,131,0,250,segmentLength,-.2,waterMat,12,18);
  tiledSurface(g,0,0,10,segmentLength,-.013,zone===2 ? asphaltMat : basaltMat);
  box(g,zone===2?0xe4d3b0:0xc6b99c,zone===2?-9:0,-.36,0,zone===2?32:60,.2,18);
  for(const side of [-1,1]){box(g,zone===2?0xf2dfb9:0xdccbaa,side*(zone===2?6.1:5.6),.03,0,zone===2?2.4:1.3,.3,18);box(g,0xf1e3c3,side*4.98,.14,0,.16,.32,18);
    if(zone===2&&side===1){box(g,0xdbc59e,7.4,.4,0,.25,.75,18);box(g,0xf0dfbd,7.4,.82,0,.4,.13,18);for(let k=0;k<6;k++){box(g,0xc6b38d,7.4,.47,-7.5+k*3,.3,.75,.3);ball(g,0xc9c8b7,8.05,-.05,-7.5+k*3,.65,.6);}
      if(seed%2===0)palm(g,6.5,-5);if(seed%3===0)streetLamp(g,6.4,5,true);if(seed%4===1)cafeTable(g,6.2,-1,seed);if(seed%3===1){const p=human(g,0xf2c168);p.position.set(6.6,.2,4);p.rotation.y=1.6;p.scale.setScalar(.83);}
      if(seed%3===0)boat(g,12+(seed%4)*4,-5,seed);continue;
    }
    if(g.userData.plazaSides.includes(side))box(g,0xd8c9ab,side*8,.025,0,6,.3,18);
    if(zone===0){if(landmark&&side===1)shoppingArcade(g,side);else{retailFacade(g,side,-4.5,seed*3+(side+1),seed%3!==0);retailFacade(g,side,4.5,seed*3+(side+1)+1,true);}if(seed%3===0)streetLamp(g,side*6.3,6,true);continue;}
    if(zone===2){if(g.userData.hotel)seafrontHotel(g,g.userData.hotel);else if(![144,288,396].includes(local))seafrontRestaurant(g,seed);continue;}
    if(g.userData.toto&&(g.userData.toto==='left'?-1:1)===side){totoMural(g,side,g.userData.toto==='left'?0:1);continue;}
    if(zone===3&&Math.abs(local-324)<8&&side===1){historicSquare(g,side);continue;}
    if(zone===1&&landmark&&side===-1){diegoShrine(g);facade(g,side,-6,seed*7,zone);continue;}
    if(zone===3&&landmark&&side===-1){church(g,side);continue;}
    for(let j=0;j<3;j++)facade(g,side,-6+j*6,seed*7+j+(side+1)*3,zone);
    if(zone===3&&seed%2===0)marketStall(g,side*5.85,2,seed);
    if(seed%3===2){streetLamp(g,side*5.35,6.8,zone===0);if(zone!==1)cafeTable(g,side*5.65,-3,seed);}
  }
  if(zone===1&&seed%2===0){box(g,0x5f6055,0,7.1,-5,12,.025,.025);for(let n=0;n<6;n++){const cloth=box(g,[0xf9e8c6,0x3fa3c3,0xe47b61,0xf1bc52][n%4],-4+n*1.6,6.65-Math.sin(n)*.15,-5,.75,1,.035);cloth.rotation.z=Math.sin(n)*.1;}}
  if(zone===1&&seed%3===0){flag(g,-5.6,4.4,3,true);flag(g,5.6,5.4,0,true);for(let n=0;n<8;n++){const pennant=mesh(coneGeo,n%2?0x06a4cc:0xfff0cd,-4+n*1.15,8,-2,.32,.55,.035,g);pennant.rotation.z=Math.PI;}sign(g,'FORZA NAPOLI',5.65,4.2,-1,3.7,.65,'#049ac2','#fff1ce','',-Math.PI/2);}
  if((zone===0||zone===3)&&seed%3===1)festone(g,2,6.65);
  if(zone===2&&seed%4===2)plant(g,'pino',6.27,1,.92,seed);
  if(zone===1&&seed%3===1)plant(g,'limone',-5.62,-2,.72,seed);
  if(zone===2&&landmark)castelOvo(g);
  if(zone!==0&&zone!==2&&seed%5===0&&!(zone===1&&(landmark||g.userData.toto))){const stall=group(g);stall.position.set(-6.2,0,5.8);box(stall,0x249b88,0,.8,0,1.5,1.3,2);box(stall,0xfbd457,0,1.5,0,1.7,.15,2.2);for(let n=0;n<8;n++)ball(stall,0xffd246,-.35+(n%2)*.7,1.7+(n%3)*.06,-.65+Math.floor(n/2)*.43,.17,.8);sign(stall,'LIMONATA',.9,2.6,0,2.6,.8,'#ffe39c','#187c72','A COSCE APERTE',-Math.PI/2);const vendor=human(stall,0xf5efe0,false,'vendor');vendor.position.set(-.2,.1,-1.2);vendor.scale.setScalar(.8);}
  if(zone===0&&seed%7===2){const performer=human(g,0x4b6571,false,'musician');performer.position.set(-5.5,.2,0);performer.rotation.y=1.1;const sax=cyl(performer,0xecc059,.32,1.2,.3,.08,.65);sax.rotation.z=.45;ball(performer,0xecc059,.48,.96,.3,.15,.7);sign(g,'NU CAFÈ E NA CANZONE',-5.62,2.6,-1,2.8,.6,'#f6dc9e','#6d5b43','',Math.PI/2);}
  batchStatic(g);
}
// Bake static city geometry by material: hundreds of props become a handful of draws.
function batchStatic(g) {
  g.updateWorldMatrix(true,true);
  const figures=[];
  g.traverse(o=>{if(o.userData.figureKey)figures.push(o);});
  for(const figure of figures){g.attach(figure);g.remove(figure);}
  const inverse = g.matrixWorld.clone().invert();
  const batches = new Map(), originals = new Set();
  g.traverse(o => {
    if (!o.isMesh) return;
    const mat=o.material.userData.solid && o.material.side===THREE.FrontSide ? cityColors : o.material;
    // Separate the architecture that casts shadows from the small decorative meshes.
    const key=mat.id*2+Number(o.castShadow);
    if (!batches.has(key)) batches.set(key,{mat, casts:o.castShadow, parts:[], vertices:0, indices:0});
    const batch=batches.get(key), geo=o.geometry;
    batch.parts.push(o);
    batch.vertices += geo.attributes.position.count;
    batch.indices += geo.index?.count ?? geo.attributes.position.count;
    if (!primitiveGeometries.has(geo)) originals.add(geo);
  });
  g.clear();
  const matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  for (const batch of batches.values()) {
    const {mat}=batch;
    const colors=mat.vertexColors ? new Float32Array(batch.vertices*3) : null;
    const positions = new Float32Array(batch.vertices*3), normals = new Float32Array(batch.vertices*3);
    const uvs = new Float32Array(batch.vertices*2);
    const indices = batch.vertices > 65535 ? new Uint32Array(batch.indices) : new Uint16Array(batch.indices);
    let base=0, nextIndex=0;
    for (const part of batch.parts) {
      const {attributes, index} = part.geometry;
      matrix.multiplyMatrices(inverse,part.matrixWorld);
      normalMatrix.getNormalMatrix(matrix);
      for (let i=0;i<attributes.position.count;i++) {
        if(colors && !attributes.color)(part.userData.tint||part.material.color).toArray(colors,(base+i)*3);
        point.fromBufferAttribute(attributes.position,i).applyMatrix4(matrix).toArray(positions,(base+i)*3);
        normal.fromBufferAttribute(attributes.normal,i).applyNormalMatrix(normalMatrix).toArray(normals,(base+i)*3);
      }
      if (colors && attributes.color) colors.set(attributes.color.array,base*3);
      if (attributes.uv) uvs.set(attributes.uv.array,base*2);
      const count=index?.count ?? attributes.position.count;
      for (let i=0;i<count;i++) indices[nextIndex++] = base+(index ? index.getX(i) : i);
      base+=attributes.position.count;
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
    geo.setAttribute('normal',new THREE.BufferAttribute(normals,3));
    geo.setAttribute('uv',new THREE.BufferAttribute(uvs,2));
    if (colors) geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    geo.setIndex(new THREE.BufferAttribute(indices,1));
    geo.computeBoundingSphere();
    const combined=new THREE.Mesh(geo,mat);
    combined.castShadow=batch.casts;
    combined.receiveShadow=true;
    g.add(combined);
  }
  originals.forEach(geo=>geo.dispose());
  for(const figure of figures)g.add(figure);
}

function disposeSegment(g){const geo=new Set(),mt=new Set();g.traverse(o=>{if(o.isMesh){if(!o.isSprite&&!primitiveGeometries.has(o.geometry))geo.add(o.geometry);if(!sharedMaterials.has(o.material)&&!o.material.userData.solid&&o.material!==basaltMat&&o.material!==fishBoardMat&&o.material!==historicStoneMat&&o.material!==diegoMat&&o.material!==napoliFlagMat&&!totoMats.includes(o.material))mt.add(o.material);}});geo.forEach(x=>x.dispose());mt.forEach(x=>x.dispose());releaseFigures(g);g.clear();}
function resetScenery() {
  for (let i=0; i<segmentCount; i++) {
    const g = segments[i] || group();
    if (segments[i]) disposeSegment(g);
    segments[i] = g;
    g.userData.index = i;
    g.userData.courseDistance = (i-2)*segmentLength;
    g.position.z = PLAYER_Z - g.userData.courseDistance - segmentLength/2;
    buildSegment(g,i,districtAt(g.userData.courseDistance));
  }
}
resetScenery();

const menuTraffic=group();const demoA=scooter(menuTraffic,0);demoA.position.set(2.5,0,-7);const demoB=scooter(menuTraffic,4);demoB.position.set(-3,0,-22);const demoC=scooter(menuTraffic,2);demoC.position.set(0,0,-39);
const objects=[],particles=[];
function jumpMarks(g){
  for(const z of [2.4,3.55])for(const side of [-1,1]){
    const chevron=box(g,0xffcd38,side*.4,.043,z,.94,.03,.20);
    chevron.rotation.y=-side*.49;
    const edge=box(g,0x64472c,side*.4,.025,z,.99,.02,.31);
    edge.rotation.y=chevron.rotation.y;
  }
}
function washingLine(g){
  for(const x of [-1.25,1.25]){
    cyl(g,0x123e54,x,1.51,0,.063,3.02);
    ball(g,0xffb832,x,3.04,0,.097);
    cyl(g,0x16465b,x,.09,0,.18,.18);
    for(const y of [.5,.8,1.1])cyl(g,0xffc348,x,y,0,.071,.15);
  }
  box(g,0x2a3947,0,2.85,0,2.5,.043,.043);
  for(let i=-6;i<=6;i++){
    const x=i*.15;
    const strip=box(g,Math.abs(i)===5?0xffedcc:i%2?0x049ac0:0x0081af,x,2.115,.02,.154,1.48,.10);
    strip.rotation.x=Math.sin(i*1.7)*.07;
    box(g,0xffe3b2,x,1.4,.07,.155,.05,.07);
  }
  for(const x of [-.69,.69])box(g,0xd3984b,x,2.86,.11,.08,.23,.09).rotation.z=x*.18;
  box(g,0xfff9ec,0,2.27,.18,.2,.68,.07);
  for(const side of [-1,1])box(g,0xfff9ec,side*.188,1.99,.18,.59,.19,.07).rotation.z=side*.82;
}
function createObstacle(type,lane,z,variant=0){let g;
  if(type==='scooter')g=scooter(scene,variant);
  else{g=group();shadow(g,.9,.75);
    if(type==='ball'){
      const leather=group(g);g.userData.leather=leather;leather.position.y=.56;
      ball(leather,0xfff5dc,0,0,0,.54);
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5;
        ball(leather,0x0079ab,.4*Math.cos(a),.4*Math.sin(a),i%2?.28:-.28,.148);
      }
      ball(leather,0x0079ab,0,0,.48,.175);
      batchStatic(leather);
    }else if(type==='laundry')washingLine(g);
    else if(type==='pothole'){const hole=cyl(g,0x283a41,0,.02,0,1.02,.045);hole.scale.z=1.4;for(let i=0;i<9;i++){const a=i*7;const rock=box(g,0xb0a997,Math.cos(a)*1.05,.12,Math.sin(a)*1.35,.28,.2,.4);rock.rotation.y=a;}}
    else if(type==='crate'){box(g,0xae784b,0,.42,0,1.45,.8,1.15);for(let i=0;i<4;i++){box(g,0xd9ac6d,0,.15+i*.19,.59,1.53,.12,.07);}for(let i=0;i<9;i++)ball(g,variant%2?0xfdd351:0xeb5840,-.48+(i%3)*.48,.88,-.35+Math.floor(i/3)*.35,.21,.8);}
    else if(type==='fishCrate'){
      box(g,0x318198,0,.36,0,1.5,.72,1.1);
      box(g,0xe1e7d9,0,.74,0,1.36,.09,.96);
      for (const x of [-.42,0,.42]) {
        ball(g,0x809fa7,x,.86,0,.15,.7,2.6);
        mesh(coneGeo,0x567d89,x,.87,-.34,.14,.2,.08,g).rotation.x=Math.PI/2;
      }
      for (const x of [-.48,0,.48]) box(g,0x205361,x,.49,.56,.31,.1,.02);
    }
    else if(type==='pizza'){for(let i=0;i<3;i++){box(g,0xe0b57b,0,.12+i*.2,0,1.6,.18,1.3);box(g,0xe5543e,0,.12+i*.2,.66,1.1,.07,.03);}pizza(g,0,.73,0,.66);}
    else if(type==='rubbish'){for(let i=0;i<3;i++){ball(g,0x3c5250,-.4+i*.4,.4,.12*(i%2),.49,1.2,.85);mesh(coneGeo,0x3c5250,-.4+i*.4,.98,.12*(i%2),.13,.23,.13,g);}box(g,0xd8b98e,.65,.33,-.2,.7,.6,.65);}
    else if(type==='chair'){box(g,0xe85f48,0,.75,0,1.1,.12,1.1);box(g,0xe85f48,0,1.25,-.48,1.1,.9,.12);for(const x of [-.43,.43])for(const zz of [-.43,.43])box(g,0xe85f48,x,.35,zz,.12,.7,.12);}
    else if(type==='cart'){box(g,0x49a396,0,.9,0,1.8,1.2,1.4);box(g,0xf9d775,0,1.55,0,2,.15,1.6);for(const x of [-.8,.8]){const w=cyl(g,0x314950,x,.3,0,.28,.13);w.rotation.z=Math.PI/2;}for(let n=0;n<5;n++)ball(g,0xf5ce49,-.65+n*.32,1.75,0,.2);sign(g,'LIMONI!',0,1,.72,1.5,.5,'#fff0c5','#207c6c');}
  }
  if(type!=='ball'&&type!=='scooter'){
    if(lowObstacles.includes(type))jumpMarks(g);
    if(type==='crate'||type==='fishCrate'){
      for(const side of [-1,1]){
        box(g,0xffd790,side*.65,.45,.655,.13,.84,.065);
        for(const y of [.18,.75])ball(g,0x4f5655,side*.65,y,.696,.033);
      }
    }
    if(type==='cart'){
      for(const side of [-1,1]){
        box(g,0x20485a,side*.84,1.72,-.48,.055,2.2,.055);
        cyl(g,0xffca53,side*.84,2.78,-.48,.09,.13);
      }
      for(let i=-4;i<=4;i++){
        box(g,i%2?0xfff1d0:0xe55537,i*.25,2.65,0,.25,.12,1.58).rotation.x=.12;
        ball(g,i%2?0xfff1d0:0xe55537,i*.25,2.51,.77,.128,1.25,.36);
      }
    }
    batchStatic(g);
  }
  g.position.set(lanes[lane],0,z);const o={type,lane,z,mesh:g,passed:false,variant,driveSpeed:type==='scooter'?7+variant*.5:0};objects.push(o);return o;
}
const sliceTemplate=slice(scene);
sliceTemplate.scale.setScalar(1.13);
batchStatic(sliceTemplate);scene.remove(sliceTemplate);
for(const part of sliceTemplate.children)primitiveGeometries.add(part.geometry);
function createCoin(lane,z,y,order){const g=sliceTemplate.clone();scene.add(g);g.position.set(lanes[lane],y,z);objects.push({type:'coin',order,lane,z,mesh:g,passed:false,baseY:y});}
// Silhouettes remain recognisable without OS-specific emoji fonts.
function createPower(key,lane,z){
  const g=group(), def=powerDefs[key];
  if(key==='pizza')pizza(g,0,0,0,.64).rotation.x=1.27;
  if(key==='espresso'){
    cyl(g,0xfffcde,0,-.02,0,.38,.55);
    cyl(g,0x542514,0,.26,0,.34,.026);
    cyl(g,0xfffcde,0,-.33,0,.60,.075);
    const handle=new THREE.Mesh(new THREE.TorusGeometry(.19,.064,6,16),material(0xfffcde));
    g.add(handle);handle.position.set(.4,0,0);
    cyl(g,0x1586a0,0,-.19,0,.383,.076);
    g.rotation.x=.25;
  }else if(key==='magnet'){
    for(let i=0;i<14;i++){
      const u=i/13;
      ball(g,0xeb311b,-.24+.55*u*u,.42-u*1.14,0,.26-.235*u);
    }
    cyl(g,0xffcd38,-.24,.59,0,.24,.14);
    ball(g,0xffdb53,-.24,.72,0,.09);
  }else if(key==='maradona'){
    ball(g,0xfffbe0,0,0,0,.615);
    ball(g,0x164264,0,0,.56,.183,1,.48);
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4;
      ball(g,0x164264,.45*Math.sin(a),.45*Math.cos(a),.32,.154);
    }
  }
  batchStatic(g);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.89,.065,8,36),new THREE.MeshBasicMaterial({color:def.color}));
  g.add(ring);
  g.position.set(lanes[lane],1.6,z);
  objects.push({type:'power',key,lane,z,mesh:g,passed:false,baseY:1.6});
}
function removeObject(o){scene.remove(o.mesh);disposeSegment(o.mesh);const i=objects.indexOf(o);if(i>=0)objects.splice(i,1);}
// One bounded instance buffer for pickup flecks, dust and collisions.
const flecks=new THREE.InstancedMesh(boxGeo,new THREE.MeshBasicMaterial(),96);
flecks.count=0;flecks.frustumCulled=false;scene.add(flecks);
flecks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const fleck=new THREE.Object3D();
function burst(x,y,z,color=0xffc34d,n=14){
  const tint=new THREE.Color(color);
  for(let i=0;i<n&&particles.length<flecks.instanceMatrix.count;i++){
    particles.push({x,y,z,tint,vx:(Math.random()-.5)*7,vy:Math.random()*5+1,
      vz:(Math.random()-.5)*7,life:.36+Math.random()*.4});
  }
}
function animateFlecks(dt){
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];p.life-=dt;
    if(p.life<=0){particles.splice(i,1);continue;}
    p.vy-=12*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
  }
  flecks.count=particles.length;
  if(!flecks.count)return;
  particles.forEach((p,i)=>{
    fleck.position.set(p.x,p.y,p.z);fleck.rotation.set(p.life*6,i,p.life*8);
    fleck.scale.set(.16*p.life,.24*p.life,.046);fleck.updateMatrix();
    flecks.setMatrixAt(i,fleck.matrix);flecks.setColorAt(i,p.tint);
  });
  flecks.instanceMatrix.needsUpdate=flecks.instanceColor.needsUpdate=true;
}

let swipeStart = null;
let state='menu',distance=0,distancePoints=0,score=0,coins=0,speed=pace(0).speed,lane=1,playerX=0,jumpY=0,velocityY=0,slide=0,elapsed=0,combo=0,lastNear=-20,bonus=0,power=null,powerLeft=0,zone=0,crashTime=0,toastUntil=0,countdown=0;
const assetURLs={napoletana:'./assets/audio/tarantella-napoletana.mp3',mural:'./assets/diego-mural.jpg',music:'./assets/tarantella.wav',engine:'./assets/audio/scooter-loop.mp3',market:'./assets/audio/napoli-market.mp3',horn:'./assets/audio/clacson.mp3'};
const voiceSamples={
  "sciopero": {
    "url": "./assets/audio/sciopero.mp3",
    "text": "Sei contento di questo sciopero? — A faccia ro’ cazzo!",
    "speaker": "Intervista sullo sciopero · Napoli",
    "duration": 3.98
  },
  "giapponese": {
    "url": "./assets/audio/giapponese.mp3",
    "text": "Cosa chiede a San Gennaro? — Ma sono giapponese!",
    "speaker": "Luca Iavarone e un turista · Fanpage.it",
    "duration": 4.77
  },
  "giovane": {
    "url": "./assets/audio/giovane.mp3",
    "text": "Scusa, giovane… patatine, ketchup e maionese!",
    "speaker": "Vocale delle patatine · Napoli",
    "duration": 7.83
  },
  "mollica": {
    "url": "./assets/audio/mollica.mp3",
    "text": "Con mollica o senza? — Senza!",
    "speaker": "Donato De Caprio e cliente",
    "duration": 2.35,
    "family": "panino"
  },
  "con-mollica": {
    "url": "./assets/audio/con-mollica.mp3",
    "text": "Con mollica o senza? — Con mollica!",
    "speaker": "Donato De Caprio e surmacchio",
    "duration": 3.54,
    "family": "panino"
  },
  "smollicato": {
    "url": "./assets/audio/smollicato.mp3",
    "text": "Con mollica o senza? — Questa volta facciamo senza!",
    "speaker": "Donato De Caprio e Lara Rapelli",
    "duration": 4.98,
    "family": "panino"
  },
  "somma": {
    "url": "./assets/audio/somma.mp3",
    "text": "È la somma che fa il totale!",
    "speaker": "Totò · Totò, Peppino e i giovani d’oggi",
    "duration": 3.51
  },
  "piacere": {
    "url": "./assets/audio/piacere.mp3",
    "text": "Io? Ma mi faccia il piacere!",
    "speaker": "Totò",
    "duration": 3.39
  },
  "veniamo": {
    "url": "./assets/audio/veniamo.mp3",
    "text": "Veniamo noi con questa mia a dirvi…",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 5.51
  },
  "vacche": {
    "url": "./assets/audio/vacche.mp3",
    "text": "C’è stata una grande moria delle vacche!",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 4.05
  },
  "studente": {
    "url": "./assets/audio/studente.mp3",
    "text": "Perché il giovanotto è studente che studia!",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 5.41
  },
  "conosci": {
    "url": "./assets/audio/conosci.mp3",
    "text": "San Gennà… tu già mi conosci a me!",
    "speaker": "Massimo Troisi · La Smorfia",
    "duration": 5.2
  },
  "ambo": {
    "url": "./assets/audio/ambo.mp3",
    "text": "A me mi basta n’ambo… una settimana sì e una settimana no!",
    "speaker": "La Smorfia · San Gennaro",
    "duration": 5.75
  },
  "perche": {
    "url": "./assets/audio/perche.mp3",
    "text": "Ma perché devo morire io? Ma perché non muori tu?",
    "speaker": "La Smorfia · San Gennaro",
    "duration": 3.29
  },
  "andiamo": {
    "url": "./assets/audio/andiamo.mp3",
    "text": "Va bene. Chiaro? Sì. Andiamo!",
    "speaker": "Totò e Carlo Croccolo",
    "duration": 2.06
  },
  "ricordati": {
    "url": "./assets/audio/ricordati.mp3",
    "text": "Ricordati che devi morire! — Va bene.",
    "speaker": "Il frate e Massimo Troisi",
    "duration": 4.79
  },
  "abbondiamo": {
    "url": "./assets/audio/abbondiamo.mp3",
    "text": "Punto. Due punti! Ma sì, fai vedere che abbondiamo!",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 5.93
  },
  "insalata": {
    "url": "./assets/audio/insalata.mp3",
    "text": "Con l’insalata? Non lo capite il filo che c’è?",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 7.69
  },
  "pescheria": {
    "url": "./assets/audio/pescheria.mp3",
    "text": "Buongiorno pescheria!",
    "speaker": "Gigi Pescheria",
    "duration": 3.13,
    "family": "gigi"
  },
  "simpatia": {
    "url": "./assets/audio/simpatia.mp3",
    "text": "Con affetto e simpatia… buongiorno pescheria!",
    "speaker": "Gigi Pescheria",
    "duration": 5.05,
    "family": "gigi"
  },
  "annunciazione": {
    "url": "./assets/audio/annunciazione.mp3",
    "text": "ANNUNCIAZIONE! ANNUNCIAZIONE!",
    "speaker": "Lello Arena · La Smorfia",
    "duration": 3.05
  },
  "sei-sordo": {
    "url": "./assets/audio/sei-sordo.mp3",
    "text": "GONDRANO! SEI SORDO? VIENI QUA.",
    "speaker": "Totò e Carlo Croccolo",
    "duration": 4.49
  },
  "io-pago": {
    "url": "./assets/audio/io-pago.mp3",
    "text": "E IO PAGO! E IO PAGO!",
    "speaker": "Totò",
    "duration": 4.52
  },
  "vai-vai": {
    "url": "./assets/audio/vai-vai.mp3",
    "text": "VAI, VAI!",
    "speaker": "Totò",
    "duration": 3.9
  },
  "che-mangiamo": {
    "url": "./assets/audio/che-mangiamo.mp3",
    "text": "E OGGI CHE MANGIAMO? COME, OGGI CHE MANGIAMO?",
    "speaker": "Carlo Croccolo e Totò",
    "duration": 2.91
  },
  "mo-segno": {
    "url": "./assets/audio/mo-segno.mp3",
    "text": "SÌ, SÌ… MO’ ME LO SEGNO PROPRIO! NON VI PREOCCUPATE.",
    "speaker": "Massimo Troisi",
    "duration": 5.68
  },
  "scio": {
    "url": "./assets/audio/scio.mp3",
    "text": "SCIÒ, SCIÒ, CIUCCIUÈ!",
    "speaker": "Scongiuro di strada · Napoli",
    "duration": 6.96
  },
  "malocchio": {
    "url": "./assets/audio/malocchio.mp3",
    "text": "UOCCHIO, MALUOCCHIO… AGLIO, FRAVAGLIO, FATTURA CA NUN QUAGLIA!",
    "speaker": "Scongiuro di strada · Napoli",
    "duration": 5.32
  },
  "hai-scritto": {
    "url": "./assets/audio/hai-scritto.mp3",
    "text": "HAI SCRITTO? UN MOMENTO… CARTA, CALAMAIO E PENNA!",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 6.16
  },
  "signorina": {
    "url": "./assets/audio/signorina.mp3",
    "text": "SIGNORINA! QUALE SIGNORINA?",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 5.06
  },
  "faticata": {
    "url": "./assets/audio/faticata.mp3",
    "text": "MA CHE STAI FACENDO LA FATICATA? ASCIUGATI IL SUDORE!",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 2.97
  },
  "parentesi": {
    "url": "./assets/audio/parentesi.mp3",
    "text": "HAI APERTO LA PARENTESI? CHIUDILA!",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 2.96
  },
  "aggiungere": {
    "url": "./assets/audio/aggiungere.mp3",
    "text": "ECCO FATTO. VUOI AGGIUNGERE QUALCOSA?",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 4.86
  },
  "addio": {
    "url": "./assets/audio/addio.mp3",
    "text": "ECCO FATTO. CHIUDI. ADDIO!",
    "speaker": "Totò e Peppino · La lettera",
    "duration": 3.42
  },
  "buongiorno": {
    "url": "./assets/audio/buongiorno.mp3",
    "text": "SAN GENNÀ, BUONGIORNO!",
    "speaker": "La Smorfia · San Gennaro",
    "duration": 4.96
  },
  "cliente": {
    "url": "./assets/audio/cliente.mp3",
    "text": "SAN GENNÀ… IO SONO CLIENTE QUA!",
    "speaker": "Massimo Troisi · La Smorfia",
    "duration": 6.35
  },
  "grazia": {
    "url": "./assets/audio/grazia.mp3",
    "text": "SAN GENNÀ… LA PRATICA DELLA GRAZIA!",
    "speaker": "Massimo Troisi · La Smorfia",
    "duration": 7.62
  },
  "lavorare": {
    "url": "./assets/audio/lavorare.mp3",
    "text": "SAN GENNÀ, TU LO SAI… IO NON POSSO LAVORARE!",
    "speaker": "La Smorfia · San Gennaro",
    "duration": 6.67
  },
  "soldi": {
    "url": "./assets/audio/soldi.mp3",
    "text": "SAN GENNÀ, HO BISOGNO DI QUEI SOLDI!",
    "speaker": "La Smorfia · San Gennaro",
    "duration": 5.41
  },
  "aiutare": {
    "url": "./assets/audio/aiutare.mp3",
    "text": "SAN GENNÀ… TU A ME MI PUOI AIUTARE!",
    "speaker": "La Smorfia · San Gennaro",
    "duration": 6.85
  },
  "raccomando": {
    "url": "./assets/audio/raccomando.mp3",
    "text": "SAN GENNÀ, MI RACCOMANDO!",
    "speaker": "La Smorfia · San Gennaro",
    "duration": 6.62
  },
  "importante": {
    "url": "./assets/audio/importante.mp3",
    "text": "DEVO FARE UNA COSA IMPORTANTE!",
    "speaker": "Massimo Troisi · La Smorfia",
    "duration": 4.88
  },
  "aspetta": {
    "url": "./assets/audio/aspetta.mp3",
    "text": "ASPETTA, ASPETTA!",
    "speaker": "Massimo Troisi · La Smorfia",
    "duration": 2.15
  },
  "celestiale": {
    "url": "./assets/audio/celestiale.mp3",
    "text": "MI HA MANDATO GABRIELE. DEVO CREARE L’ATMOSFERA CELESTIALE!",
    "speaker": "La Smorfia · L’annunciazione",
    "duration": 7.6
  }
};
const voiceEvents={
  meme:['sciopero','giapponese','giovane','mollica','con-mollica','smollicato','pescheria','simpatia'],
  go:['annunciazione','raccomando','buongiorno','andiamo','importante','cliente','pescheria','veniamo','simpatia'],
  near:['sei-sordo','aspetta','signorina','hai-scritto','piacere','faticata','sciopero'],
  crash:['ricordati','perche'],
  pizza:['che-mangiamo','io-pago','abbondiamo','insalata','giovane','con-mollica','mollica','smollicato'],
  power:['celestiale','grazia','raccomando','andiamo','vai-vai','abbondiamo','somma','ambo'],
  magnet:['malocchio','scio','grazia','aiutare','raccomando','giapponese','conosci'],
  nonna:['sei-sordo','signorina','aspetta','faticata','hai-scritto','studente','parentesi']
};
const deathKeys=voiceEvents.crash;
const ordinarySamples=Object.fromEntries(Object.entries(voiceSamples).filter(([key])=>!deathKeys.includes(key)));
const rotation=voiceDeck(ordinarySamples,voiceEvents);
let lastDeathVoice;
function chooseVoice(event){
  if(event!=='crash')return rotation.choose(event);
  const choices=deathKeys.filter(key=>key!==lastDeathVoice);
  return choices[Math.floor(Math.random()*choices.length)];
}
const audio={ctx:null,enabled:true,gain:null,bgm:null,engine:null,market:null,horns:[],currentVoice:null,currentJob:null,pending:[],history:rotation.history,lastVoice:-100000,nextVoiceAt:0,gapUntil:0,lastHorn:-100000,nextTrafficHorn:0,started:false,mix:{music:.23,voices:.9,ambience:.62}};
try{const saved=JSON.parse(localStorage.getItem('napoli-run-mix')||'null');for(const k of ['music','voices','ambience'])if(Number.isFinite(saved?.[k]))audio.mix[k]=clamp(saved[k],0,1);}catch{}
function audioElement(url,id,loop=false){const a=new Audio(url);a.loop=loop;a.preload='auto';a.id=id;a.hidden=true;document.body.appendChild(a);return a;}
function primeAudio(){
  if(typeof Audio==='undefined'||audio.bgm)return;
  audio.tracks=[audioElement(assetURLs.music,'tarantella',true),audioElement(assetURLs.napoletana,'napoletana',true)];
  audio.menu=audio.tracks[1];
  audio.track=Math.random()<.5?0:1;
  audio.bgm=audio.tracks[audio.track];audio.playTime=0;audio.fade=0;
  audio.engine=audioElement(assetURLs.engine,'motore-reale',true);audio.engine.preservesPitch=false;audio.market=audioElement(assetURLs.market,'mercato-napoli',true);
  for(let i=0;i<2;i++){const horn=audioElement(assetURLs.horn,'clacson-'+i);horn.preservesPitch=false;horn.playbackRate=i===0?1:.87;audio.horns.push(horn);}
  applyAudioMix(true);
}
function initAudio(){primeAudio();if(!audio.ctx){const AC=window.AudioContext||window.webkitAudioContext;if(AC)try{audio.ctx=new AC();audio.gain=audio.ctx.createGain();audio.gain.gain.value=.15;audio.gain.connect(audio.ctx.destination);}catch{audio.ctx=null;}}audio.ctx?.resume()?.catch(()=>{});}
function previewLabel(){const b=$('sampleVoice');if(b){b.disabled=!!audio.currentVoice;b.textContent=audio.currentVoice?'IN ASCOLTO… FINO ALL’ULTIMA PAROLA':'ASCOLTA LA PROSSIMA VOCE ♫';}}
function releaseVoice(){
  const clip=audio.currentVoice;
  if(!clip)return;
  audio.currentVoice=null;
  clip.onplaying=clip.onended=clip.onerror=null;
  clip.pause();clip.removeAttribute('src');clip.load();clip.remove();
}
function finishVoice(clip){if(audio.currentVoice!==clip)return;releaseVoice();audio.currentJob=null;audio.gapUntil=performance.now()+450;audio.nextVoiceAt=performance.now()+9000+Math.random()*4000;$('voiceCaption').classList.remove('show');previewLabel();applyAudioMix(true);}
function resetRunAudio(){
  audio.pending.length=0;
  releaseVoice();audio.currentJob=null;
  audio.gapUntil=audio.nextVoiceAt=0;audio.lastHorn=audio.lastVoice=-100000;
  for(const clip of [...audio.horns,audio.engine,audio.market]){
    if(clip&&(!clip.paused||clip.currentTime)){clip.pause();clip.currentTime=0;}
  }
  $('voiceCaption').classList.remove('show');$('voiceText').textContent='';$('voiceSpeaker').textContent='';
  previewLabel();
}
function applyAudioMix(immediate=false){
  const speaking=!!audio.currentVoice&&!audio.currentVoice.paused,nearest=objects.filter(o=>o.type==='scooter'&&o.z>-42&&o.z<14).sort((a,b)=>Math.abs(a.z-PLAYER_Z)-Math.abs(b.z-PLAYER_Z))[0],proximity=nearest?Math.max(0,1-Math.abs(nearest.z-PLAYER_Z)/42):0;
  const adjust=(element,target)=>{if(element&&(immediate||Math.abs(element.volume-target)>.0005))element.volume=clamp(immediate?target:lerp(element.volume,target,.45),0,1);};
  const volume=audio.enabled?audio.mix.music*(speaking?.23:1):0;
  if(state==='menu'){
    adjust(audio.menu,volume);
    adjust(audio.tracks?.[0],0);
  }else{
    adjust(audio.bgm,volume*Math.cos(audio.fade*Math.PI/2));
    adjust(audio.tracks?.[1-audio.track],volume*Math.sin(audio.fade*Math.PI/2));
  }
  adjust(audio.engine,audio.enabled?audio.mix.ambience*(.48+proximity*.5)*(speaking?.38:1):0);
  adjust(audio.market,audio.enabled?audio.mix.ambience*(zone===5?.65:zone===2?.12:zone===1?.48:.32)*(speaking?.3:1):0);
  if(audio.currentVoice)audio.currentVoice.volume=audio.enabled?audio.mix.voices:0;
  for(const horn of audio.horns)horn.volume=audio.enabled?audio.mix.ambience*.8*(speaking?.35:1):0;
  const rate=clamp(.88+speed*.004+proximity*.24,.93,1.6);
  if(audio.engine&&Math.abs(audio.engine.playbackRate-rate)>.012)audio.engine.playbackRate=rate;
}
function syncAudio(){
  const active=audio.enabled&&(state==='running'||state==='countdown');
  for(const element of [audio.engine,audio.market]){if(!element)continue;if(active)element.play().catch(()=>{});else element.pause();}
  for(const element of audio.tracks||[]){
    const play=state==='menu'
      ? audio.enabled&&!document.hidden&&element===audio.menu
      : active&&(element===audio.bgm||audio.fade>0);
    if(play)element.play().catch(()=>{});
    else element.pause();
  }
  if(!active)for(const horn of audio.horns)horn.pause();
  if(audio.currentVoice){if(!audio.enabled||state==='paused'||audio.mix.voices===0)audio.currentVoice.pause();else if(audio.currentVoice.paused)audio.currentVoice.play().catch(()=>{});}
  applyAudioMix(true);
}
function pumpVoices(){
  if(audio.currentVoice||!audio.enabled||audio.mix.voices===0||state==='paused')return;
  const now=performance.now();audio.pending=audio.pending.filter(j=>j.expires>now);
  if(!audio.pending.length || (now<audio.gapUntil && audio.pending[0].event!=='preview'))return;
  const job=audio.pending.shift(),key=chooseVoice(job.event);
  const sample=voiceSamples[key],clip=audioElement(sample.url,'voce-'+key);
  audio.currentVoice=clip;audio.currentJob=job;audio.lastVoice=now;
  clip.onended=clip.onerror=()=>finishVoice(clip);
  clip.onplaying=()=>{
    clip.onplaying=null; // Resuming after a pause is still the same line.
    if(job.event==='crash')lastDeathVoice=key;else rotation.played(key);
    $('voiceText').textContent=sample.text;$('voiceSpeaker').textContent=sample.speaker;
    $('voiceCaption').classList.add('show');
    if(job.event==='preview' && $('sampleCaption'))$('sampleCaption').textContent=sample.speaker+' — '+sample.text;
  };
  clip.volume=audio.mix.voices;previewLabel();
  clip.play().then(()=>{if(audio.currentVoice===clip)applyAudioMix(true);}).catch(()=>finishVoice(clip));applyAudioMix(true);
}
function voice(event,priority=false){
  if(event==='crash'){
    audio.pending.length=0;
    releaseVoice();audio.currentJob=null;audio.gapUntil=0;
    $('voiceCaption').classList.remove('show');
  }
  if(!audio.enabled||audio.mix.voices===0||state==='paused')return false;
  const now=performance.now();if(!priority&&(audio.currentVoice||(now<audio.nextVoiceAt&&event!=='meme')||now<audio.gapUntil||audio.pending.length))return false;
  if(!voiceEvents[event]&&!voiceSamples[event]&&event!=='preview')return false;
  if(audio.currentJob?.event===event||audio.pending.some(j=>j.event===event))return false;
  const lasting=event==='preview'||event==='go'||!!voiceSamples[event];const job={event,expires:event==='crash'?Infinity:now+(lasting?20000:priority?5000:3000)};
  if(audio.pending.length>=2)audio.pending.pop();audio.pending.push(job);pumpVoices();return true;
}
function trafficHorn(){
  const now=performance.now();if(!audio.enabled||state!=='running'||audio.mix.ambience===0||now-audio.lastHorn<4500)return false;
  const horn=audio.horns.find(h=>h.paused||h.ended);if(!horn)return false;
  audio.lastHorn=now;horn.currentTime=0;horn.playbackRate=.88+Math.random()*.18;applyAudioMix(true);horn.play().catch(()=>{});return true;
}
function tickAudio(){pumpVoices();if(state==='running'&&performance.now()>audio.nextTrafficHorn){audio.nextTrafficHorn=performance.now()+7500+Math.random()*6500;trafficHorn();}}
function voiceForText(text){const t=text.toUpperCase();if(t.includes('MALOCCHIO'))voice('magnet');else if(t.includes('FORZA')||t.includes('PIEDE DE DIOS')||t.includes('TAZZULELLA'))voice('power');else if(t.includes('PIZZA')||t.includes('PIZZAAA'))voice('pizza');else if(t.includes('MA CHE')||t.includes('UÈ')||t.includes('UEEE'))voice('near');}
function tone(freq,duration=.1,type='sine',vol=.3,delay=0,finish){if(!audio.enabled||!audio.ctx)return;const t=audio.ctx.currentTime+delay;const o=audio.ctx.createOscillator(),g=audio.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);if(finish)o.frequency.exponentialRampToValueAtTime(Math.max(20,finish),t+duration);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(vol,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(audio.gain);o.start(t);o.stop(t+duration+.02);}
function sound(kind){if(kind==='coin'){tone(740,.09,'sine',.25);tone(1110,.14,'sine',.2,.07);}if(kind==='jump')tone(210,.15,'triangle',.3,0,520);if(kind==='slide')tone(140,.14,'triangle',.2,0,65);if(kind==='horn')trafficHorn();if(kind==='crash'){tone(180,.35,'sawtooth',.25,0,30);tone(560,.4,'triangle',.3,.15,70);}if(kind==='power'){[392,494,587,784].forEach((f,i)=>tone(f,.2,'triangle',.25,i*.08));}if(kind==='near'){tone(880,.12,'triangle',.25);tone(1175,.2,'triangle',.2,.09);}}
let mixClock=0;
function music(dt){
  if(!audio.enabled||!audio.tracks)return;
  audio.playTime+=dt;
  const incoming=audio.tracks[1-audio.track];
  if(audio.playTime>=177){
    if(!audio.fade){
      incoming.currentTime=0;incoming.volume=0;
      incoming.play().catch(()=>{});
    }
    audio.fade=clamp((audio.playTime-177)/3,.0001,1);
    if(audio.fade===1){
      audio.bgm.pause();audio.track=1-audio.track;audio.bgm=incoming;
      audio.fade=0;audio.playTime-=180;
    }
  }
  mixClock+=dt;
  if(mixClock>=.05){mixClock%=.05;applyAudioMix();}
}
function toast(text,duration=1.7,speak=true){$('toast').textContent=text;$('toast').classList.add('show');toastUntil=performance.now()+duration*1000;if(speak)voiceForText(text);}
function updateDistrict(force=false){
  const next=districtAt(distance);
  if(next===zone&&!force)return;
  zone=next;deliveries=0;
  const d=districts[zone];
  $('districtName').textContent=d.name;
  $('districtDesc').textContent=d.desc;
  $('districtIndex').textContent=`${routeStop(distance)+1} / ${route.length}`;
  document.querySelectorAll('.district-track i').forEach((e,i)=>e.classList.toggle('active',i===routeStop(distance)));
  lightDistrict(zone);
  if(!force)toast(d.name,1.8,false);
}
let gear=1,nextJoke=12;
function multiplier(){return (1+Math.min(combo,4))*(power==='espresso'?2:1);}
function hudValue(id,value){const el=$(id);if(el.textContent!==String(value))el.textContent=value;}
function updateHUD(){
  const progress=won?1:(distance%districtLength)/districtLength;
  $('roadProgress').style.transform='scaleX('+progress.toFixed(3)+')';
  hudValue('orders',rescue?'Vita extra pronta':rescueOrders+'/'+ordersPerRescue+' ordini');
  $('rescue').hidden=!rescue;
  if(document.body.classList.contains('protected')!==(grace>0))document.body.classList.toggle('protected',grace>0);
  score=Math.floor(distancePoints+bonus);hudValue('score',String(score).padStart(5,'0'));hudValue('distance',Math.floor(distance));hudValue('coins',coins);hudValue('multiplier','×'+multiplier());hudValue('gear','×'+gear);$('powerHud').classList.toggle('expiring',!!power&&powerLeft<=1.2);if(power){$('powerTime').style.width=(powerLeft/powerDefs[power].duration*100)+'%';}}
function setState(next){if(next!=='running'&&next!=='countdown')swipeStart=null;state=next;document.body.classList.toggle('playing',next!=='menu');$('menu').classList.toggle('hidden',next!=='menu');$('hud').classList.toggle('hidden',next==='menu');$('pause').classList.toggle('hidden',next==='menu'||next==='over'||next==='crashed'||next==='finished');menuTraffic.visible=next==='menu';syncAudio();}
function closeModal(){
  if($('pauseSettings')){
    const actions=document.querySelector('.top-actions');
    actions.prepend(graphics.parentElement,$('audio'));
  }
  $('modal').classList.add('hidden');}
function showModal(html,allowClose=true){$('modalContent').innerHTML=html;$('modalContent').querySelector('h2').id='modalTitle';$('modal').classList.remove('hidden');$('closeModal').classList.toggle('hidden',!allowClose);const focus=$('modalContent').querySelector('button');if(focus)focus.focus();}
let phase=0,impact=0,buffer=0,dive=false,perfect=0,chain=0;
function reset(){
  resetRunAudio();
  nextJoke=10+Math.random()*6;
  celebration=precision=deliveries=rescueOrders=stamps=grace=0;
  rescue=won=false;shiftTime=-10;nearRow=-1;cause='';gear=1;
  $('toast').classList.remove('show');toastUntil=0;
  $('countdown').textContent='';
  sway=phase=impact=buffer=perfect=chain=0;dive=false;
  audio.pending.length=0;
  for(const o of [...objects])removeObject(o);
  particles.length=flecks.count=0;
  distance=distancePoints=score=coins=bonus=elapsed=combo=0;
  speed=pace(0).speed;lane=1;playerX=jumpY=velocityY=slide=0;lastNear=-20;power=null;powerLeft=0;zone=0;
  runner.position.set(0,0,PLAYER_Z);body.rotation.set(0,Math.PI,0);body.scale.set(1,1,1);
  shield.visible=auraPizza.visible=football.visible=false;
  $('powerHud').classList.add('hidden');
  prepareRoute();resetScenery();updateDistrict(true);updateHUD();
}
function start(){initAudio();closeModal();reset();fillRoad();
  audio.track=Math.random()<.5?0:1;audio.bgm=audio.tracks[audio.track];
  audio.fade=audio.playTime=mixClock=0;
  for(const track of audio.tracks){track.pause();track.currentTime=0;}
  setState('countdown');countdown=2.4;audio.nextTrafficHorn=performance.now()+5000;voice(audio.started?'go':'annunciazione',true);audio.started=true;$('countdown').textContent='3';$('toast').classList.remove('show');}
function pauseGame(){
  if(state==='running'||state==='countdown'){
    pausedFrom=state;setState('paused');showModal(`<div class="modal-eyebrow">NA TAZZULELLA ’E CAFÈ?</div><h2>UN ATTIMO DI PACE.</h2><p>Pure i motorini, ogni tanto, si fermano.</p><div id="pauseSettings"></div><button class="primary" id="resume">RIPRENDI <span>▶</span></button><button class="secondary" id="backMenu">TORNA AL MENU</button>`,false);$('pauseSettings').append(graphics.parentElement,$('audio'));$('resume').focus();$('resume').onclick=resume;$('backMenu').onclick=goMenu;}else if(state==='paused')resume();}
function resume(){closeModal();setState(pausedFrom);last=performance.now();}
function goMenu(){graphics.parentElement.querySelector('span').textContent='Grafica';closeModal();reset();setState('menu');$('bestMenu').textContent=best.toLocaleString('it-IT');}
function instructions(){showModal(`<div class="modal-eyebrow">LA CITTÀ È TUA. PIÙ O MENO.</div><h2>STATTE ACCORTO!</h2><p>Raccogli tutte le fette di una fila per completare un ordine.</p><p><strong>Una vita extra ogni ${ordersPerRescue} ordini.</strong> Gli ordini si sommano durante la stessa corsa, anche se cambi quartiere. Puoi avere una sola vita extra alla volta. Il cuore indica che ne hai una pronta: ti salva al primo urto. Gli ordini completati mentre hai già il cuore non contano per un’altra vita. Dopo averlo usato, devi completare altri ${ordersPerRescue} ordini partendo da zero.</p><p>Tre ordini nella stessa tappa valgono 500 punti, non una vita.</p><p>Nel Giro del giorno hai 2.700 metri per fare più punti possibile. Il percorso cambia a mezzanotte. Nella corsa libera il viaggio continua anche dopo la sesta tappa.</p><p>Segui gli archi di pizza per saltare e passa sotto il telo azzurro in scivolata. La freccia ambra anticipa lo spostamento di un motorino o di un pallone. Schiva i motorini all’ultimo per aumentare il moltiplicatore. Passa sopra un ostacolo all’apice del salto o scivola all’ultimo per guadagnare 125 punti base.</p><div class="instruction-row"><b>Cambia corsia</b><span><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd></span></div><div class="instruction-row"><b>Salta casse e buche</b><span><kbd>SPAZIO</kbd> / <kbd>W</kbd></span></div><div class="instruction-row"><b>Scivola sotto il bucato</b><span><kbd>↓</kbd> / <kbd>S</kbd></span></div><div class="instruction-row"><b>Pausa</b><span><kbd>P</kbd> / <kbd>ESC</kbd></span></div><div class="power-list">🍕 <b>Super Pizza:</b> 4 secondi di invincibilità.<br>⚽ <b>Maradona:</b> rarissimo: 3 secondi per liberare la strada.<br>☕ <b>Espresso:</b> 3,5 secondi di velocità e punti doppi.<br>🌶️ <b>Cornicello:</b> attira le fette per 5 secondi.</div><p>I bonus lampeggiano quando stanno per finire. La velocità continua a crescere: statte accorto!</p><p>Sul telefono scorri a destra o a sinistra per cambiare corsia, in alto per saltare e in basso per scivolare. Sfiora i motorini per aumentare il moltiplicatore!</p><div class="audio-mix"><b>IL SUONO DEL VICO</b><label>Musica <input id="mixMusic" type="range" min="0" max="100" aria-label="Volume musica" value="${Math.round(audio.mix.music*100)}"></label><label>Voci <input id="mixVoices" type="range" min="0" max="100" aria-label="Volume voci" value="${Math.round(audio.mix.voices*100)}"></label><label>Motorini e strada <input id="mixAmbience" type="range" min="0" max="100" aria-label="Volume ambiente" value="${Math.round(audio.mix.ambience*100)}"></label><button class="sample-button" id="sampleVoice">ASCOLTA LA PROSSIMA VOCE ♫</button><p class="audio-credits" id="sampleCaption" aria-live="polite"></p><p class="audio-credits">${Object.keys(voiceSamples).length} clip con voci reali, anche in dialetto e con linguaggio esplicito. RIPROVA interrompe le battute precedenti.<br>Fonti: <a href="https://www.youtube.com/watch?v=JfQo52M08qA" target="_blank" rel="noopener">Totò e Croccolo</a> · <a href="https://www.youtube.com/watch?v=eBP9QDSr0HI" target="_blank" rel="noopener">Troisi</a> · <a href="https://www.youtube.com/watch?v=SzrEfkjdzgw" target="_blank" rel="noopener">La lettera</a> · <a href="https://www.youtube.com/watch?v=XzM4Mbrp14U" target="_blank" rel="noopener">La Smorfia / Rai</a> · <a href="https://www.youtube.com/watch?v=jnMySGnMWV0" target="_blank" rel="noopener">L’annunciazione</a> · <a href="https://www.youtube.com/watch?v=0_KVeQpHjWY" target="_blank" rel="noopener">Sciò sciò</a> · <a href="https://youtu.be/y7KECVpRhek" target="_blank" rel="noopener">Sciopero</a> · <a href="https://youtu.be/ztHILM9J98U" target="_blank" rel="noopener">Fanpage.it</a> · <a href="https://youtu.be/2oylmxMYHZ8" target="_blank" rel="noopener">Donato</a> · <a href="https://youtu.be/smbdp5U6tyQ" target="_blank" rel="noopener">surmacchio</a> · <a href="https://youtu.be/dckH_6ZgkQA" target="_blank" rel="noopener">Lara Rapelli</a> · <a href="https://youtu.be/K-O5TPdRSsM" target="_blank" rel="noopener">Patatine</a> · <a href="https://youtu.be/j9UDDz6OXdg" target="_blank" rel="noopener">Gigi</a> · <a href="https://youtu.be/NGrAgRsQg3k" target="_blank" rel="noopener">Simpatia</a> · <a href="https://youtu.be/IGAhH3ZWink" target="_blank" rel="noopener">La somma</a> · <a href="https://youtu.be/ujfFStAmLdE" target="_blank" rel="noopener">Il piacere</a>.<br>Mercato di Porta Nolana: Arnaud Coutancier, <a href="https://freesound.org/people/arnaud%20coutancier/sounds/46298/" target="_blank" rel="noopener">CC BY-NC 3.0</a>. Gilera Runner: <a href="https://freesound.org/people/lovretta/sounds/140384/" target="_blank" rel="noopener">lovretta, CC0</a>. Clacson: <a href="https://freesound.org/people/KRAFTWERK2K1/sounds/32417/" target="_blank" rel="noopener">KRAFTWERK2K1, CC0</a>.</p></div><button class="primary" id="gotIt">AGGIO CAPITO! <span>✓</span></button>`);$('gotIt').onclick=closeModal;for(const [id,key] of [['mixMusic','music'],['mixVoices','voices'],['mixAmbience','ambience']])$(id).oninput=e=>{audio.mix[key]=Number(e.target.value)/100;syncAudio();try{localStorage.setItem('napoli-run-mix',JSON.stringify(audio.mix));}catch{}};$('sampleVoice').onclick=()=>{initAudio();if(!audio.enabled){audio.enabled=true;$('audioState').textContent='ON';$('audio').setAttribute('aria-label','Disattiva audio');syncAudio();}if(audio.currentVoice)return;voice('preview',true);};previewLabel();$('modalContent').parentElement.scrollTop=0;$('modalTitle').tabIndex=-1;$('modalTitle').focus({preventScroll:true});}
const accident={
  ball:'Salta il pallone o cambia corsia.',laundry:'Scorri in basso per passare sotto il bucato.',
  cart:'Evita il carretto cambiando corsia.',chair:'Spostati di lato per evitare la sedia.',
  scooter:'Schiva il motorino di lato. La freccia indica dove arriverà.'
};
function crash(type){cause=accident[type]||'Salta quando raggiungi le frecce sulla strada.';if(state!=='running')return;setState('crashed');crashTime=.85;sound('crash');toast('MARONN’ MIA!',1.2);voice('crash',true);burst(playerX,1.5,PLAYER_Z,0xffe3a1,25);}
async function copyResult(){
  const stamp=String(dateKey);
  const event=daily?'Giro del '+stamp.slice(6)+'/'+stamp.slice(4,6)+'/'+stamp.slice(0,4):'Corsa libera';
  const text=`Napoli Run · ${event} · ${score.toLocaleString('it-IT')} punti · ${Math.floor(distance)} m · ${perfect} ordini\nhttps://alex4ndros.github.io/napoli-run/dist/`;
  try{
    await navigator.clipboard.writeText(text);
    if($('copyResult'))$('copyResult').textContent='RISULTATO COPIATO';
  }catch{
    // Some content:// viewers do not expose the clipboard API.
    const field=$('resultText');
    if(field){field.hidden=false;field.value=text;field.focus();field.select();}
  }
}
function gameOver(){
  setState('over');
  const previous=best;
  best=Math.max(best,score);
  try{localStorage.setItem(recordKey,String(best));}catch{}
  showModal(`
    <div class="modal-eyebrow">${score>previous?'NUOVO RECORD!':daily?'GIRO DEL GIORNO':'CORSA LIBERA'}</div>
    <h2>${won?'GIRO COMPLETATO!':'MARONN’ MIA!'}</h2>
    <p>${won?'Hai attraversato tutti e sei i quartieri di Napoli.':cause}</p>
    <div class="result-score">${score.toLocaleString('it-IT')}</div>
    <div class="result-label">PUNTI · ${perfect} ORDINI · ${stamps} TAPPE SERVITE<br>${precision} MANOVRE PERFETTE</div>
    <div class="result-stats">
      <div><small>RECORD</small><b>${best.toLocaleString('it-IT')}</b></div>
      <div><small>DISTANZA</small><b>${Math.floor(distance)} m</b></div>
      <div><small>PIZZE</small><b>${coins}</b></div>
    </div>
    <button class="primary" id="retry">RIPROVA <span>↻</span></button>
    <div class="result-actions">
      <button class="secondary" id="copyResult">COPIA RISULTATO</button>
      <button class="secondary" id="backMenu">TORNA AL MENU</button>
    </div>
    <textarea id="resultText" readonly hidden aria-label="Risultato da copiare"></textarea>`,false);
  $('copyResult').onclick=copyResult;
  $('retry').onclick=start;
  $('backMenu').onclick=goMenu;
}
function leap(){
  slide=buffer=0;velocityY=10.8;dive=false;sound('jump');
}
function action(a){
  if(state!=='running'&&state!=='countdown')return;
  const before=lane;
  if(a==='left')lane=Math.max(0,lane-1);
  if(a==='right')lane=Math.min(2,lane+1);
  if(lane!==before)shiftTime=elapsed;
  if(a==='jump'){
    if(jumpY===0&&velocityY<=0)leap();
    else if(velocityY<0)buffer=.16;
  }
  if(a==='slide'){
    buffer=0;
    if(jumpY>0||velocityY>0){dive=true;velocityY=-17;}
    else {slide=.83;sound('slide');}
  }
}
function activatePower(key){power=key;powerLeft=powerDefs[key].duration;const def=powerDefs[key];$('powerHud').classList.remove('hidden','expiring');$('powerName').textContent=def.name;$('powerIcon').textContent=def.icon;sound('power');toast(def.line,2.3,false);voice(key==='magnet'?'magnet':key==='pizza'?'pizza':'power',true);burst(playerX,1.5,PLAYER_Z,def.color,22);}
function collect(o){
  if(--o.order.left===0&&!o.order.miss){
    perfect++;deliveries++;chain=Math.min(5,chain+1);
    const reward=100*chain*multiplier();bonus+=reward;
    if(deliveries===3){stamps++;bonus+=500;}
    if(!rescue&&++rescueOrders===ordersPerRescue){
      rescue=true;rescueOrders=0;
      toast(deliveries===3?'Tappa servita · +500 e una vita extra':'Vita extra ottenuta!',1.6,false);
      sound('power');
    }else if(deliveries===3){
      toast('Tappa servita · +500',1.6,false);
      sound('power');
    }else if(grace<=0)toast('Ordine ×'+chain+'   +'+reward,.86,false);
    tone(660,.14,'sine',.13,.065);tone(990,.2,'sine',.13,.15);
  }
  coins++;bonus+=50*multiplier();sound('coin');burst(o.mesh.position.x,o.mesh.position.y,o.mesh.position.z,0xffc746,6);removeObject(o);}
function crossing(o,from,to){
  o.from=from;o.lane=to;
  const dir=Math.sign(to-from);
  const indicator=group(o.mesh);
  const amber=new THREE.MeshBasicMaterial({color:0xffae12,fog:false});
  const chevron=new THREE.Shape();
  chevron.moveTo(-.52,.36);chevron.lineTo(.11,.36);chevron.lineTo(.56,0);
  chevron.lineTo(.11,-.36);chevron.lineTo(-.52,-.36);chevron.lineTo(-.1,0);
  const arrow=new THREE.Mesh(new THREE.ShapeGeometry(chevron),amber);
  amber.side=THREE.DoubleSide;arrow.scale.x=dir;
  arrow.position.set(dir*.56,o.type==='ball'?1.55:2.96,.14);indicator.add(arrow);
  const plate=new THREE.Mesh(new THREE.CircleGeometry(.7,12),new THREE.MeshBasicMaterial({color:0x102e40,fog:false}));
  plate.position.copy(arrow.position);plate.position.z-=.04;
  plate.scale.y=.8;indicator.add(plate);
  if(o.type==='scooter')ball(indicator,0xffac18,dir*.41,1.16,.91,.134).material=amber;
  o.indicator=indicator;
}
function moveAcross(o){
  // Lock the trajectory in road coordinates, so a coffee boost cannot reverse it.
  const left=PLAYER_Z-o.z;
  const u=clamp((o.warning*.65-left)/(o.warning*.43),0,1);
  o.indicator.visible=left<o.warning&&u<1;
  o.indicator.children[0].material.color.setHex(Math.floor(elapsed*8)%2?0xffae12:0xffef99);
  o.mesh.position.x=lerp(lanes[o.from],lanes[o.lane],u*u*(3-2*u));
  const side=Math.sign(o.lane-o.from);
  if(o.type==='ball'){
    o.mesh.userData.leather.rotation.z=-side*u*5.4;
    o.mesh.userData.leather.position.y=.56+.34*Math.abs(Math.sin(u*Math.PI*2));
  }else o.mesh.rotation.y=side*.22*Math.sin(u*Math.PI);
}
// Deploy a full horizon before the countdown. Vehicles meet the runner at the
// planned row even if espresso starts or expires while they approach.
function fillRoad(){
  while(road.next<distance+126 && (!daily||road.next<finishLine)){
    const row=road.take();
    for(const {type,lane,from,variant} of row.hazards){
      const o=createObstacle(type,from,PLAYER_Z+distance-row.at,variant);
      o.row=row.id;
      o.driveRatio=o.driveSpeed/row.speed;
      o.z-=o.driveRatio*(row.at-distance);
      o.mesh.position.z=o.z;
      if(from!==lane){
        crossing(o,from,lane);
        o.warning=(row.speed+o.driveSpeed)*1.95;
        moveAcross(o);
      }
    }
    const order={left:row.slices.length,miss:false};
    for(const s of row.slices)createCoin(s.lane,PLAYER_Z+distance-s.at,s.y,order);
    if(row.power)createPower(row.power,row.path,PLAYER_Z+distance-row.at-row.speed*.38);
  }
}
const solePoint=new THREE.Vector3();
function animateRunner(t,dt) {
  if (state==='crashed'||state==='over'){
    runnerShadow.position.y=.035-runner.position.y;return;
  }
  phase+=dt*(state==='menu'?7:12+speed*.13);
  const stride=Math.sin(phase);
  flutter(dt);
  athlete.chest.rotation.z=lerp(athlete.chest.rotation.z,slide>0?.2:.034*stride,dt*12);
  runnerShadow.position.y=.035-runner.position.y;
  runnerShadow.material.opacity=.56/(1+jumpY);
  const jumping=jumpY>.1, sliding=slide>0;
  for(let i=0;i<2;i++) {
    const swing=i ? -stride : stride;
    const {hip,knee,ankle}=athlete.legs[i],{shoulder,elbow}=athlete.arms[i];
    hip.rotation.set(sliding ? (i?-1.40:-1.57) : jumping ? (i?-.91:.33) : -.16+swing*.69,0,i?.035:-.035);
    knee.rotation.x=sliding ? (i?.17:2.28) : jumping ? (i?.85:1.56) : .2+Math.max(0,swing)*1.16;
    ankle.rotation.x=sliding ? -.25 : jumping ? .22 : -.30* Math.max(0,swing);
    shoulder.rotation.set(sliding ? .58 : jumping ? -.81 : -swing*.57,0,i?.08:-.08);
    elbow.rotation.x=sliding ? -.35 : -.98+swing*.20;
  }
  if(state==='finished'){
    for(const [i,{shoulder,elbow}] of athlete.arms.entries()){
      shoulder.rotation.set(-2.6,0,i?.4:-.4);
      elbow.rotation.x=-.25;
    }
  }
  const smooth=1-Math.exp(-18*dt);
  athlete.chest.rotation.y=sliding?0:stride*.075;
  athlete.chest.rotation.x=lerp(athlete.chest.rotation.x,sliding?-1.16:.13,smooth);
  body.rotation.x=0;
  body.position.y=0;
  body.updateWorldMatrix(true,true);
  let lowest=Infinity;
  for(const {ankle} of athlete.legs)for(const z of [-.07,.17]) {
    solePoint.set(0,-.018,z).applyMatrix4(ankle.matrixWorld);
    lowest=Math.min(lowest,solePoint.y-runner.position.y);
  }
  body.position.y=jumping ? 0 : -lowest+.016*Math.abs(stride);
  athlete.chest.position.y=1.025-.107*impact;
  body.rotation.z=lerp(body.rotation.z,(playerX-lanes[lane])*.09,smooth);
}
// One shared wing mesh. Each bird glides between short, staggered wingbeats.
// A low, receding ridge beyond the gulf, kept separate from the Vesuvio backdrop.
const coast=group();coast.visible=false;
for(let i=0;i<34;i++){
  const a=.21+i*.047;
  const h=3+6*Math.sin(a*7)**2+1.6*Math.cos(i*2.7);
  const hill=ball(coast,i%2?0x487592:0x416683,119*Math.sin(a),-2,-119*Math.cos(a),8,h/8,1.3);
  hill.rotation.z=.18*Math.sin(i);
}
batchStatic(coast);
const flock=group(),wingGeo=new THREE.BufferGeometry();
wingGeo.setAttribute('position',new THREE.Float32BufferAttribute([
  0,0,-.17, 0,0,.24, .47,.13,-.09, .49,.1,.17, .99,-.04,.26
],3));
wingGeo.setIndex([0,1,2,2,1,3,2,3,4]);wingGeo.computeVertexNormals();
const feathers=new THREE.MeshStandardMaterial({color:0xf7f5e7,side:THREE.DoubleSide});
for(let i=0;i<7;i++){
  const bird=group(flock);
  for(const side of [-1,1]){
    const wing=new THREE.Mesh(wingGeo,feathers);wing.scale.x=side;bird.add(wing);
  }
  ball(bird,0xe3e0d4,0,0,0,.105,1,3.3);
  ball(bird,0xfdb348,0,.025,-.34,.046,.8,2);
}
let flight=0;
function animateCity(dt){
  flight+=dt;
  coast.visible=zone===2;flock.visible=zone===2||zone===4;
  if(flock.visible)flock.children.forEach((bird,i)=>{
    const a=flight+i*.71;
    bird.position.set(17-((flight*4+i*1.6)%46),5+i*.53+.65*Math.sin(a),-20-i*3+5*Math.sin(a*.51));
    bird.rotation.y=1.46+.47*Math.cos(a*.51);
    const beat=.64*Math.sin(a*8)*Math.max(0,Math.sin(a*1.7));
    bird.children[0].rotation.z=beat;bird.children[1].rotation.z=-beat;
  });
  for(const seg of segments){
    if(seg.position.z < -32)continue;
    for(const actor of seg.children){
      if(!actor.userData.figureKey)continue;
      actor.rotation.z=.026*Math.sin(flight*1.85+actor.id);
    }
  }
}
function update(dt,t){
  tickAudio();
  if (state==='running' || state==='menu' || state==='countdown') {
    animateCity(dt);gradeLight(dt);
    waterMap.offset.x=(waterMap.offset.x+dt*.023)%1;
    waterMap.offset.y=(waterMap.offset.y+dt*.011)%1;
  }
  if(toastUntil&&performance.now()>toastUntil){toastUntil=0;$('toast').classList.remove('show');}
  if(state==='countdown'){countdown-=dt;$('countdown').textContent=countdown>1.6?'3':countdown>.8?'2':countdown>0?'1':'VAI!';if(countdown<=-.35){$('countdown').textContent='';setState('running');toast('Segui le fette · '+ordersPerRescue+' ordini per una vita extra',2.2,false);}}
  const isMoving=state==='running';
  if(isMoving){elapsed+=dt;const band=pace(elapsed);
    if(band.gear!==gear){gear=band.gear;toast('RITMO ×'+gear,1.15,false);}
    speed=band.speed*(power==='espresso'?1.14:1);
    if(elapsed>=nextJoke&&voice('meme'))nextJoke=elapsed+15+Math.random()*10;
    fillRoad();
    const dz=daily?Math.min(finishLine-distance,speed*dt):speed*dt;distance+=dz;distancePoints+=dz*10*multiplier();
    playerX=lerp(playerX,lanes[lane],1-Math.exp(-13*dt));
    buffer=Math.max(0,buffer-dt);impact=Math.max(0,impact-6*dt);
    slide=Math.max(0,slide-dt);
    if(jumpY>0||velocityY!==0){
      jumpY+=velocityY*dt-13.5*dt*dt;velocityY-=27*dt;
      if(jumpY<=0){
        jumpY=velocityY=0;impact=1;
        if(buffer)leap();
        else if(dive){slide=.72;dive=false;sound('slide');}
      }
    }
    runner.position.set(playerX,jumpY,PLAYER_Z);
    grace=Math.max(0,grace-dt);
    if(elapsed-lastNear>8)combo=0;
    if(power){powerLeft-=dt;if(powerLeft<=0){power=null;$('powerHud').classList.add('hidden');}}
    const effectVisible=powerLeft>1.2||Math.floor(powerLeft*10)%2===0;shield.visible=power==='pizza'&&effectVisible||grace>0;shield.material.color.setHex(grace>0?0x54f7d8:0xffce56);auraPizza.visible=power==='pizza'&&effectVisible;football.visible=power==='maradona'&&effectVisible;if(shield.visible){shield.rotation.y=t;shield.material.opacity=.2+Math.sin(t*7)*.07;auraPizza.rotation.y=t*2;auraPizza.rotation.z=Math.sin(t*3)*.08;}if(football.visible){football.position.x=.6+Math.sin(t*7)*.3;football.rotation.x=t*8;}
    for(const seg of segments){seg.position.z+=dz;if(seg.position.z>46){seg.position.z-=segmentCount*segmentLength;seg.userData.courseDistance+=segmentCount*segmentLength;const nextZone=districtAt(seg.userData.courseDistance);disposeSegment(seg);buildSegment(seg,seg.userData.index,nextZone);}}
    for(const o of [...objects]){
      const oldZ=o.z;o.z+=dz*(1+(o.driveRatio||0));o.mesh.position.z=o.z;if(o.indicator)moveAcross(o);const xDiff=Math.abs(o.mesh.position.x-playerX);
      if(o.type==='coin'||o.type==='power'){
        o.mesh.rotation.y=Math.sin(t*2+o.lane)*.38;
        o.mesh.rotation.z=Math.sin(t*3+o.lane)*.09;
        o.mesh.position.y=o.baseY+Math.sin(t*3.6+o.lane)*(o.type==='coin'?.13:.08);if(power==='magnet'&&o.type==='coin'&&o.z>-16&&o.z<PLAYER_Z+2){o.mesh.position.x=lerp(o.mesh.position.x,playerX,dt*9);o.mesh.position.y=lerp(o.mesh.position.y,jumpY+1,dt*9);}const pickX=Math.abs(o.mesh.position.x-playerX);if(oldZ<=PLAYER_Z+1.5&&o.z>=PLAYER_Z-1.5&&pickX<1.15&&(o.type==='power'||Math.abs(o.mesh.position.y-(jumpY+1.05))<1.6)){if(o.type==='coin')collect(o);else{activatePower(o.key);removeObject(o);}continue;}}
      else{
        if(o.type==='scooter'){for(const wheel of o.mesh.userData.wheels||[])wheel.rotation.x-=dt*(o.driveSpeed||7)*3;o.mesh.rotation.z=Math.sin(t*5+o.variant)*.035;const rider=o.mesh.userData.rider;if(rider)rider.rotation.z=Math.sin(t*7+o.variant)*.045;if(!o.honked&&o.z>-22){o.honked=true;if(o.variant===2)voice('nonna');if(Math.random()<.38)sound('horn');}}
        if(power==='maradona'&&o.z>-23&&o.z<PLAYER_Z+1){burst(o.mesh.position.x,1.4,o.z,0x73e4f1,10);bonus+=80;removeObject(o);continue;}
        // Swept crossing covers even a slow frame; only one reaction is evaluated per object.
        if(!o.passed&&oldZ<PLAYER_Z+1.1&&o.z>=PLAYER_Z-1.1){
          const hit=xDiff<(o.type==='ball'?.89:1.13);const low=lowObstacles.includes(o.type);const evaded=o.type==='laundry'?slide>0&&jumpY<.3:low?jumpY>1.05:false;
          if(hit&&!evaded){
            if(power!=='pizza'&&grace<=0&&rescue){
              rescue=false;grace=1.6;combo=chain=0;lastNear=-20;
              sound('power');toast('Vita extra usata!',1.45,false);
            }
            if(power==='pizza'||grace>0){burst(o.mesh.position.x,1,o.z,0xffcd4b,14);if(power==='pizza')bonus+=60;removeObject(o);continue;}crash(o.type);break;}
          if(o.z>=PLAYER_Z){o.passed=true;if(o.type==='scooter'&&o.row!==nearRow&&grace<=0&&power!=='pizza'&&
              elapsed-shiftTime<.32&&xDiff>=1.13&&xDiff<2.88){
            nearRow=o.row;combo=elapsed-lastNear<8?Math.min(combo+1,4):1;
            lastNear=elapsed;bonus+=100*multiplier();
            toast('Schivata!   +'+100*multiplier(),.86,false);sound('near');voice('near');
          }else if(hit&&evaded){
            // Reward a centred jump or a late slide separately from merely surviving.
            const timed=low?Math.abs(velocityY)<2.35:slide>.55;
            const points=(timed?125:40)*multiplier();
            bonus+=points;
            if(timed){
              precision++;tone(1320,.12,'sine',.14);
              toast((low?'Salto perfetto':'Scivolata perfetta')+'   +'+points,.84,false);
            }
            burst(playerX,.4,PLAYER_Z,0xffedb5,timed?11:5);
          }}
        }
      }
      if(o.type==='coin'&&o.z>PLAYER_Z+1.5&&!o.order.miss){
        o.order.miss=true;chain=0;
      }
      if(o.z>15)removeObject(o);
    }
    if(daily&&distance>=finishLine&&state==='running'){
      won=true;bonus+=1500;updateHUD();sound('power');
      setState('finished');celebration=1.35;
      toast('Giro completato!   +1.500',1.25,false);
      for(const side of [-1,1])burst(playerX+side*1.35,1.5,PLAYER_Z,side<0?0xffcc48:0x05dcfa,36);
    }else{updateDistrict();updateHUD();music(dt);}
  }
  if(state==='finished'){
    celebration-=dt;
    runner.position.z-=dt*4;
    if(celebration<=0)gameOver();
  }
  if(state==='crashed'){crashTime-=dt;body.rotation.z+=dt*7;body.rotation.x-=dt*2;runner.position.y=Math.max(0,Math.sin((.85-crashTime)*4)*1.2);if(crashTime<=0)gameOver();}
  if(state==='menu'){runner.position.x=-1.7;demoA.position.z=-80+((t*6+70)%96);demoB.position.z=-90+((t*5+42)%106);demoC.position.z=-85+((t*7+15)%101);for(const demo of [demoA,demoB,demoC])for(const wheel of demo.userData.wheels||[])wheel.rotation.x-=dt*18;demoA.rotation.z=Math.sin(t*2)*.035;demoA.userData.rider.rotation.z=Math.sin(t*2)*.06;demoB.rotation.z=Math.sin(t*2+2)*.035;}
  if(state!=='paused')animateRunner(t,dt);
  animateFlecks(dt);
  const menu=state==='menu';const portrait=camera.aspect<.9;
  const follow=clamp(.15+(.59-camera.aspect)*1.6,.15,.46);
  const cameraX=menu?(portrait?-3.9:-4.5):playerX*follow;
  camera.position.x=lerp(camera.position.x,cameraX,1-Math.exp(-(portrait&&!menu?10:4)*dt));camera.position.y=lerp(camera.position.y,menu?5.3:(portrait?5.6:4.06)-impact*.11+jumpY*.12,1-Math.exp(-4*dt));camera.position.z=lerp(camera.position.z,menu?13.5:(portrait?14:12.45)+(power==='espresso'?.65:0),1-Math.exp(-4*dt));camera.lookAt(camera.position.x+(menu && zone===4 ? 11 : 0),menu?1.2:portrait?-2.8:-2.95,-21);
}
camera.position.set(-4.5,6.3,14.5);camera.lookAt(-4.5,1.2,-21);
const graphics=$('graphics');
try {
  const saved=localStorage.getItem('napoli-run-graphics');
  if ([...graphics.options].some(option=>option.value===saved)) graphics.value=saved;
} catch {}
const gl=renderer.getContext();
const maxViewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
const maxBuffer=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),renderer.capabilities.maxTextureSize);
let redraw=true,quality=1,frames=0,windowTime=0,goodWindows=0,fps=0;
function resize() {
  const w=innerWidth, h=innerHeight, native=window.devicePixelRatio || 1;
  const profiles={
    auto:{ratio:Math.min(native,1.5), pixels:2560*1440, shadow:2048},
    ultra:{ratio:native, pixels:Infinity, shadow:2048},
    light:{ratio:Math.min(native,1), pixels:1600*900, shadow:1024}
  };
  if(graphics.value==='ultra')quality=1;
  const profile=profiles[graphics.value];
  const ratio=Math.min(profile.ratio,Math.sqrt(profile.pixels/(w*h)),
    Math.min(maxViewport[0],maxBuffer)/w,Math.min(maxViewport[1],maxBuffer)/h);
  redraw=true;
  renderer.setDrawingBufferSize(w,h,ratio*quality);
  renderer.shadowMap.enabled=graphics.value!=='light';
  const shadowSize=Math.min(profile.shadow,renderer.capabilities.maxTextureSize);
  if (sun.shadow.mapSize.x!==shadowSize) {
    sun.shadow.mapSize.set(shadowSize,shadowSize);
    sun.shadow.map?.dispose(); sun.shadow.map=null;
  }
  camera.aspect=w/h; camera.fov=camera.aspect<.9?66:52; camera.updateProjectionMatrix();
}
graphics.addEventListener('change',()=>{
  quality=1;frames=windowTime=goodWindows=0;
  resize();
  if (state==='running' || state==='countdown') $('world').focus({preventScroll:true});
  try {localStorage.setItem('napoli-run-graphics',graphics.value);} catch {}
});
let freeStart=departure.value;
mode.addEventListener('change',()=>{
  if(mode.value==='daily')freeStart=departure.value;
  else departure.value=freeStart;
  prepareRoute();resetScenery();updateDistrict(true);
});
departure.addEventListener('change', () => {
  prepareRoute(); resetScenery(); updateDistrict(true);
});
addEventListener('resize',resize);resize();updateDistrict(true);
// Sustained slow frames lower fill cost. Restore cautiously to avoid resize oscillation.
function monitor(delta){
  if(delta>.25||document.hidden||state!=='running')return;
  frames++;windowTime+=delta;
  if(windowTime<1.5)return;
  fps=Math.round(frames/windowTime);
  const label=graphics.parentElement.querySelector('span');
  if(label)label.textContent=fps+' FPS';
  frames=windowTime=0;
  graphics.title=renderer.domElement.width+' × '+renderer.domElement.height+' px';
  if(graphics.value==='ultra')return;
  goodWindows=fps>=59?goodWindows+1:0;
  if(fps<50&&quality>.61){quality=Math.max(.6,quality-.15);resize();}
  else if(goodWindows>=6&&quality<1){quality=Math.min(1,quality+.05);goodWindows=0;resize();}
}
let last=performance.now();
function frame(now){
  requestAnimationFrame(frame);
  const delta=(now-last)/1000;last=now;
  monitor(delta);
  if((state==='paused'||state==='over')&&!redraw){tickAudio();return;}
  redraw=false;
  const dt=clamp(delta,0,.05);
  const steps=state==='running'?Math.max(1,Math.ceil(dt*(speed+11)/1.8)):1;
  for(let i=0;i<steps;i++)update(dt/steps,now/1000);
  for(const seg of segments){
    const z=seg.position.z;
    seg.visible=z<30&&z>-132;
    if(!seg.visible)continue;
    for(const child of seg.children){
      if(child.userData.figureKey)child.visible=z>-69;
      else if(child.material?.isMeshBasicMaterial&&child.material.map)child.visible=z>-78;
    }
  }
  athlete.prepareView(camera);
  renderer.render(scene,camera);
}
requestAnimationFrame(frame);
$('play').onclick=start;$('instructions').onclick=instructions;$('pause').onclick=pauseGame;$('home').onclick=e=>{e.preventDefault();if(state==='menu')closeModal();else pauseIfActive();};$('closeModal').onclick=closeModal;
$('audio').onclick=()=>{initAudio();audio.enabled=!audio.enabled;$('audioState').textContent=audio.enabled?'ON':'OFF';$('audio').setAttribute('aria-label',audio.enabled?'Disattiva audio':'Attiva audio');syncAudio();if(audio.enabled)sound('coin');};
addEventListener('keydown',e=>{if(e.target===departure||e.target===mode||e.target===$('resultText')||e.target===graphics&&e.key!=='Escape')return;const key=e.key.toLowerCase();if(['arrowleft','arrowright','arrowup','arrowdown',' ','escape'].includes(key))e.preventDefault();if(e.repeat)return;if(key==='p'||key==='escape'){if(!$('modal').classList.contains('hidden')&&state==='menu')closeModal();else pauseGame();return;}if(!$('modal').classList.contains('hidden'))return;const map={a:'left',arrowleft:'left',d:'right',arrowright:'right',w:'jump',arrowup:'jump',' ':'jump',s:'slide',arrowdown:'slide'};if(map[key])action(map[key]);});
function pauseIfActive(){if(state==='running'||state==='countdown')pauseGame();}
addEventListener('blur',pauseIfActive);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseIfActive();});
const swipeSurface = $('world');
swipeSurface.addEventListener('pointerdown', event => {
  if (state !== 'running' && state !== 'countdown') return;
  if (!event.isPrimary || event.button !== 0 || swipeStart) return;
  swipeStart = {id: event.pointerId, x: event.clientX, y: event.clientY};
  swipeSurface.setPointerCapture(event.pointerId);
});

function readSwipe(event) {
  if (event.pointerId !== swipeStart?.id) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  const horizontal = Math.abs(dx);
  const vertical = Math.abs(dy);
  if (Math.max(horizontal, vertical) < 20) return;
  const direction = horizontal > vertical
    ? (dx > 0 ? 'right' : 'left')
    : (dy < 0 ? 'jump' : 'slide');
  swipeStart = null;
  action(direction);
}

function clearSwipe(event) {
  if (event.pointerId === swipeStart?.id) swipeStart = null;
}

swipeSurface.addEventListener('pointermove', readSwipe);
swipeSurface.addEventListener('pointerup', event => {
  readSwipe(event);
  clearSwipe(event);
});
swipeSurface.addEventListener('pointercancel', clearSwipe);
swipeSurface.addEventListener('lostpointercapture', clearSwipe);

// Optional browser agent tools operate the same public game actions.
const modelContext=document.modelContext;
if(modelContext?.registerTool){const lifecycle=new AbortController();const tools=[{name:'read_game_state',description:'Read the current Napoli Run score, district, and game status.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true},execute:()=>({state,score,distance:Math.floor(distance),coins,best,district:districts[zone].name})},{name:'start_napoli_run',description:'Start or restart Napoli Run from the main menu or game-over screen.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:false},execute:()=>{if(!['menu','over'].includes(state))throw new Error('La partita è già in corso.');start();return {state};}}];for(const tool of tools)try{Promise.resolve(modelContext.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{}addEventListener('pagehide',()=>lifecycle.abort(),{once:true});}

// Some browsers require a trusted gesture before allowing audible playback.
primeAudio();
syncAudio();
function unlockMenu(){
  if(state==='menu'&&audio.enabled&&audio.menu?.paused)syncAudio();
}
addEventListener('pointerdown',unlockMenu);
addEventListener('click',unlockMenu);
addEventListener('keydown',unlockMenu);
document.addEventListener('visibilitychange',()=>{if(state==='menu')syncAudio();});

// Read-only diagnostics for repeatable local validation.
window.napoliRun={getState:()=>({state,daily,won,precision,seed,route:[...route],deliveries,stamps,rescue,grace,fps,quality,gear,elapsed,width:renderer.domElement.width,height:renderer.domElement.height,distance,score,coins,perfect,chain,best,speed,lane,playerX,jumpY,slide,power,combo,zone,audio:{track:state==='menu'?audio.menu?.id:audio.bgm?.id,playTime:audio.playTime,voice:audio.currentVoice?.id||null,voiceTime:audio.currentVoice?.currentTime||0,pending:audio.pending.map(j=>j.event),voices:Object.keys(voiceSamples).length,engineVolume:audio.engine?.volume||0,history:audio.history.slice()},objects:objects.map(o=>({type:o.type,lane:o.lane,from:o.from,x:o.mesh.position.x,z:o.z,key:o.key,driveSpeed:o.driveSpeed}))})};

