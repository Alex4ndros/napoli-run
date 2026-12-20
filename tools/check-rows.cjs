// Run from the repository root with Node.js. Uses the same generator as both builds.
const assert=require('node:assert/strict');

async function check(){
  const {pace,itinerary,course,lowObstacles,districtLength,finishLine}=await import('../dist/course.js');
  assert.equal(pace(0).speed,20.7);
  assert.deepEqual(pace(270),{speed:58.5,gear:10});
  assert.equal(pace(30).speed,24.9);
  assert.deepEqual(pace(540),pace(270));
  const stats={rows:0,cross:0,forced:0,arcs:0,daily:0};
  for(let seed=1;seed<=200;seed++){
    const route=itinerary(seed);
    assert.deepEqual(route,itinerary(seed));
    assert.equal(new Set(route).size,6);
    assert.equal(itinerary(seed,seed%6)[0],seed%6);
    const road=course(seed,route),replay=course(seed,route);
    const orders=Array(6).fill(0);
    let last=0,lane=1;
    for(let i=0;i<300;i++){
      const row=road.take();
      assert.deepEqual(row,replay.take());
      const {at,path,hazards,slices,speed,zone}=row;
      stats.rows++;
      if(at<finishLine)orders[Math.floor(at/districtLength)]++;
      assert.equal(zone,route[Math.floor(at/districtLength)%6]);
      assert(Math.abs(path-lane)<=1);
      assert((at-last)/(speed*1.14)>.94,'insufficient time even with espresso');
      assert.equal(new Set(hazards.map(o=>o.lane)).size,hazards.length);
      const target=hazards.find(o=>o.lane===path);
      if(hazards.length===3){stats.forced++;assert(target);}
      if(target){
        assert(target.type==='laundry'||lowObstacles.includes(target.type));
        if(target.type!=='laundry')stats.arcs++;
      }
      for(const o of hazards)if(o.lane!==o.from){
        stats.cross++;
        assert.equal(Math.abs(o.from-o.lane),1);
        assert.equal(o.from,path);
        assert.notEqual(o.lane,path);
      }
      for(const slice of slices){
        assert.equal(slice.lane,path);
        assert.equal(Math.floor(at/districtLength),Math.floor(slice.at/districtLength));
        for(const boost of [1,1.14]){
          const t=(slice.at-at)/(speed*boost);
          const height=target&&target.type!=='laundry'?2.16-13.5*t*t:0;
          assert(Math.abs(slice.y-(height+1.05))<1.5);
        }
      }
      last=at;lane=path;
    }
    assert(orders.every(n=>n>=3));
    stats.daily++;
  }
  assert(stats.cross>0&&stats.forced>0&&stats.arcs>0);
  console.log(stats);
}
check().catch(e=>{console.error(e);process.exitCode=1;});
