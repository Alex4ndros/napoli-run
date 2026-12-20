const assert=require('node:assert/strict');
const fs=require('node:fs');
async function test(){
  const {voiceDeck}=await import('../dist/voices.js');
  const code=fs.readFileSync('dist/game.js','utf8');
  const samples=JSON.parse(code.split('const voiceSamples=')[1].split('};')[0]+'}');
  const credits=fs.readFileSync('ASSETS.md','utf8');
  for(const sample of Object.values(samples)){
    assert(sample.duration>=2 && sample.duration<=8);
    assert(sample.url.endsWith('.mp3') && fs.existsSync('dist/'+sample.url));
    assert(credits.includes('`'+sample.url.split('/').pop()+'`'));
  }
  let seed=42;
  for(const event of ['preview','crash','go','mixed']){
    const deck=voiceDeck(samples,{go:['andiamo'],crash:['ricordati']},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;
    });
    const counts=new Map();
    for(let i=0;i<10000;i++){
      const key=deck.choose(event==='mixed'?['annunciazione','preview','go','crash'][i%4]:event);
      assert(samples[key] && !deck.history.includes(key));
      deck.played(key);
      assert.equal(deck.history.length,Math.min(i+1,20));
      counts.set(key,(counts.get(key)||0)+1);
    }
    assert.equal(counts.size,Object.keys(samples).length);
    console.log(event,counts.size,Math.min(...counts.values()),Math.max(...counts.values()));
  }
}
test().catch(error=>{console.error(error);process.exitCode=1;});
