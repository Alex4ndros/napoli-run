// One rotation per page, shared by previews, all game events and retries.
export function voiceDeck(samples, events, random = Math.random) {
  const keys=Object.keys(samples), history=[], uses=new Map();
  const cooldown=Math.min(20,keys.length-1);
  const family=key=>samples[key].family || key;
  let queue=[];
  function refill(){
    queue=keys.slice();
    for(let i=queue.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [queue[i],queue[j]]=[queue[j],queue[i]];
    }
  }
  function choose(event){
    if(!queue.length)refill();
    // A shuffled round may end with a recently heard variant. Never relax
    // the 20-clip exclusion, even for an event with just one preferred line.
    const recent=history.slice(-6).map(family);
    const eligible=keys.filter(k=>!history.includes(k));
    const fresh=eligible.filter(k=>queue.includes(k));
    const candidates=fresh.length?fresh:eligible;
    const diverse=candidates.filter(k=>!recent.includes(family(k)));
    const pool=diverse.length?diverse:candidates;
    const preferred=events[event] || [event];
    if(pool.includes(event))return event;
    if(event==='preview')return queue.find(k=>pool.includes(k)) || pool[0];
    const count=k=>uses.get(k)||0;
    const min=Math.min(...pool.map(count));
    const weights=pool.map(k=>(preferred.includes(k)?36:1)/(1+count(k)-min)**2);
    let pick=random()*weights.reduce((sum,w)=>sum+w,0);
    return pool.find((_,i)=>(pick-=weights[i])<0) || pool.at(-1);
  }
  function played(key){
    queue=queue.filter(k=>k!==key);
    uses.set(key,(uses.get(key)||0)+1);
    history.push(key);
    if(history.length>cooldown)history.shift();
  }
  return {choose,played,history};
}
