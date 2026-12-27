// Run with node test.cjs. No packages required.
const assert=require("node:assert/strict");
const {parseMidi,arrange,pack}=require("./midi.js");
function be(v,n){return Array.from({length:n},(_,i)=>(v>>>(8*(n-1-i)))&255)}
function vlq(v){let bytes=[v&127];while(v>>=7)bytes.unshift(128|(v&127));return bytes}
function midi(...tracks){
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,+(tracks.length>1),...be(tracks.length,2),1,224,
    ...tracks.flatMap(t=>[77,84,114,107,...be(t.length+4,4),...t,0,255,47,0])])
}
const tempo=[0,255,81,3,...be(500000,3),...vlq(480),255,81,3,...be(1000000,3)];
const chord=[0,144,60,78,0,64,100,...vlq(240),176,64,127,...vlq(240),128,60,0,0,64,0,...vlq(480),176,64,0];
const extra=[...vlq(480),145,108,90,...vlq(240),129,108,0];
const file=midi(tempo,chord,extra),m=parseMidi(file);
const o={auto:true,lengths:true,sustain:true,velocity:true,full:true};
const song=arrange(m,o);
assert.deepEqual(song.notes.map(n=>[n.s,n.k,n.v,n.d]),[[0,60,78,1500],[0,64,100,1500],[500,108,90,500]]);
assert.equal(arrange(m,{...o,auto:false,bpm:60}).total,3000);
assert.equal(arrange(m,{...o,sustain:false}).notes[0].d,500);
assert.equal(arrange(m,{...o,full:false}).notes[2].k,96);
assert.equal(arrange(m,{...o,lengths:false}).notes[0].d,70);
assert.equal(arrange(m,{...o,velocity:false}).notes[0].v,96);
m.tracks[1].on=false;
assert.equal(arrange(m,o).notes.length,1);
assert.throws(()=>parseMidi(file.slice(0,-1)));
let seq=[];
for(let i=0;i<100000;i++)seq.push(0,144,21+i%88,90,17,21+i%88,0);
const large=midi(seq),start=performance.now(),big=arrange(parseMidi(large),o);
const data=pack(big);
assert.equal(big.notes.length,100000);
assert.equal(big.total,Math.round(100000*17*500/480));
console.log("Passed. 100k notes:",Math.round(performance.now()-start),"ms,",data.length,"packed characters.");
if(process.argv[2])require("node:fs").writeFileSync(process.argv[2],file);
