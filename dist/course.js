// Road coordinates are independent of frame rate, graphics and cosmetic randomness.
export const districtLength = 450;
export const finishLine = districtLength * 6;
export const lowObstacles = ['crate','pothole','pizza','rubbish','fishCrate','ball'];
const baseSpeed=20.7, stepSpeed=4.2, stepSeconds=30, maxLevel=9;
const topSpeed=baseSpeed+maxLevel*stepSpeed;
export function pace(t) {
  const level = Math.min(maxLevel,t/stepSeconds);
  return {gear:1+Math.floor(level), speed:baseSpeed+level*stepSpeed};
}
function randomStream(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(1664525,n)+1013904223) >>> 0;
    return n/4294967296;
  };
}
export function itinerary(seed, departure) {
  const random = randomStream(seed ^ 0x3f918c);
  const first = departure ?? Math.floor(random()*6);
  const rest = [0,1,2,3,4,5].filter(n => n!==first);
  for(let i=rest.length-1;i>0;i--) {
    const j = Math.floor(random()*(i+1));
    [rest[i],rest[j]] = [rest[j],rest[i]];
  }
  return [first,...rest];
}
// Each district has a characteristic phrase, with a choice of variations between phrases.
// weave: change lanes, loft: jump, duck: slide, cross: moving vehicle, fork: optional jump.
const phrases = [
  ['weave','weave','fork','cross'], ['duck','weave','duck','loft'],
  ['cross','weave','cross','fork'], ['fork','duck','weave','loft'],
  ['weave','fork','cross','weave'], ['loft','weave','fork','duck']
];
const obstacles = [
  ['pizza','chair','crate','cart'], ['laundry','rubbish','crate','chair'],
  ['chair','cart','pizza','pothole'], ['cart','crate','laundry','pizza'],
  ['chair','pothole','pizza','cart'], ['fishCrate','cart','fishCrate','laundry']
];
export function course(seed, route) {
  const random = randomStream(seed);
  const pick = a => a[Math.floor(random()*a.length)];
  let index=0, metres=39, previous=1, lastStop=-1, beat=0, nextPower=355;
  return {
    get next(){return metres;},
    take(){
      const at=metres, stop=Math.floor(at/districtLength), zone=route[stop%6];
      if(stop!==lastStop){beat=0;lastStop=stop;}
      // Match pace() by distance, excluding temporary espresso boosts.
      const speed=Math.min(topSpeed,Math.sqrt(baseSpeed**2+2*stepSpeed*at/stepSeconds));
      const difficulty=(speed-baseSpeed)/(topSpeed-baseSpeed);
      const intro=['open','weave','loft','duck'][index];
      const phrase=phrases[zone];
      const kind=intro || (beat%6<4 ? phrase[beat%6] : pick(['fork','weave','cross','loft','duck']));
      let path=pick([0,1,2].filter(l=>Math.abs(l-previous)===1));
      if(kind==='open')path=1;
      if(kind==='loft'||kind==='duck')path=previous;
      if(kind==='cross' && random()<.5)path=previous;
      const blocked=[0,1,2].filter(n=>n!==path);
      if(random()<.5)blocked.reverse();
      const hazards=[];
      const add=(type,lane,from=lane)=>hazards.push({type,lane,from,variant:Math.floor(random()*8)});
      const jump=kind==='loft'||kind==='fork';
      const slide=kind==='duck';
      if(jump)add(intro?'crate':zone===5?'fishCrate':pick(['crate','pizza','rubbish','pothole']),path);
      if(slide)add('laundry',path);
      if(kind==='cross'){
        const target=blocked.findIndex(l=>Math.abs(l-path)===1);
        add(random()<.7?'scooter':'ball',blocked.splice(target,1)[0],path);
      }
      const forced=(jump||slide)&&!intro&&kind!=='fork'&&random()<.36+.45*difficulty;
      if(kind==='weave'&&blocked[1]===previous)blocked.reverse();
      if(kind==='fork'&&blocked[0]===previous)blocked.reverse();
      const count=forced?2:kind==='open'||kind==='fork'||intro?1:
        kind==='weave'&&random()<.73+.27*difficulty?2:1;
      for(const lane of blocked.slice(0,count)){
        const solid=forced||kind==='weave'||intro;
        add(solid ? (random()<.7?'scooter':'cart') : pick(obstacles[zone]),lane);
      }
      const slices=[];
      const countSlices=jump?5:3;
      for(let i=0;i<countSlices;i++){
        const t=(i-(countSlices-1)/2)*(jump?.133:.115);
        slices.push({lane:path,at:at+t*speed,y:jump?3.21-13.5*t*t:slide?.68:1.04});
      }
      let power=null;
      if(at>=nextPower){
        const roll=random();
        power=roll<.06?'maradona':roll<.27?'pizza':roll<.62?'espresso':'magnet';
        nextPower=at+speed*(23+random()*10);
      }
      // Preserve room for a complete jump and the following input even during espresso.
      const spacing=speed*(1.36-.25*difficulty+random()*.11);
      metres=at+spacing;
      // Do not straddle district boundaries with an order or the finish line.
      const border=(stop+1)*districtLength;
      if(metres>border-17&&metres<border+17)metres=border+17;
      previous=path;
      beat++;index++;
      return {id:index,at,speed,zone,kind,path,hazards,slices,power};
    }
  };
}
