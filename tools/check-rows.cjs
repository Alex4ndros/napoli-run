const fs=require('fs'),assert=require('node:assert/strict');
const src=fs.readFileSync('dist/game.js','utf8');
const lanes=[-3,0,3],PLAYER_Z=4,clamp=(x,l,h)=>Math.max(l,Math.min(x,h)),lerp=(x,y,t)=>x+(y-x)*t;
let row=0,previousGap=1,elapsed=0,speed=18,spawnDistance=0,distance=0,nextPowerTime=18,powerSerial=0,zone=0;
let obst=[],pizzas=[],cross=0,forced=0,decoys=0;
const districtAt=()=>zone;
function createObstacle(type,lane,z,variant){
 let o={type,lane,z,mesh:{position:{x:lanes[lane]},rotation:{},userData:{leather:{position:{},rotation:{}}}}};obst.push(o);return o;
}
function createCoin(l){pizzas.push(l)}
function createPower(){}
function crossing(o,from,to){o.from=from;o.lane=to;o.indicator={children:[{material:{color:{setHex(){}}}}]}}
eval(src.slice(src.indexOf('const districtObstacles'),src.indexOf('function crossing'))+src.slice(src.indexOf('function moveAcross'),src.indexOf('const solePoint'))+`
for(let i=0;i<12000;i++){
 zone=i%6;elapsed=i%301;speed=(18+9.5*Math.min(9,elapsed/30))*(i%2?1:1.14);
 obst=[];pizzas=[];const before=spawnDistance;spawnRow();
 assert(spawnDistance-before>=speed*.8099);
 assert.equal(new Set(obst.map(o=>o.lane)).size,obst.length);
 if(obst.length===3){forced++;assert(obst.some(o=>lowObstacles.includes(o.type)||o.type==='laundry'))}
 if(obst.some(o=>o.lane===pizzas[0]))decoys++;
 for(const o of obst)if(o.indicator){
  cross++;assert.equal(Math.abs(o.from-o.lane),1);
  o.z=4-o.warning*.95;moveAcross(o);assert(o.indicator.visible);assert.equal(o.mesh.position.x,lanes[o.from]);
  o.z=4-o.warning*.2;moveAcross(o);assert.equal(o.mesh.position.x,lanes[o.lane]);assert(!o.indicator.visible);
 }
}
console.log({cross,forced,decoys})`);
