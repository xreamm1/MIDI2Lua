"use strict";
function parseMidi(bytes) {
  let i=0, limit=bytes.length;
  const fail=()=>{throw Error("Corrupt or incomplete MIDI file")};
  function read(n=1){if(i+n>limit)fail();let v=0;while(n--)v=v*256+bytes[i++];return v}
  function vl(){let n=0;for(let j=0;j<4;j++){let b=read();n=n*128+(b&127);if(b<128)return n}fail()}
  if(read(4)!==0x4d546864)throw Error("Choose a standard .mid or .midi file");
  let h=read(4),format=read(2),count=read(2),division=read(2);
  if(format>1)throw Error("Only MIDI formats 0 and 1 are supported");
  if(h<6||!division||!count)fail();
  i=8+h;
  let tracks=[],events=[],end=0;
  while(tracks.length<count){
    limit=bytes.length;
    let id=read(4),size=read(4);
    if(i+size>limit)fail();
    limit=i+size;
    if(id!==0x4d54726b){i=limit;continue}
    let t={name:"Track "+(tracks.length+1),count:0,pedal:false,on:true},tick=0,status=0;
    tracks.push(t);
    while(i<limit){
      tick+=vl();
      if(bytes[i]>=128)status=read();
      if(status<128)fail();
      if(status===255){
        let kind=read(),n=vl(),next=i+n;if(next>limit)fail();
        if(kind===81&&n===3){let tempo=read(3);if(tempo)events.push({tick,tempo})}
        if(kind===3&&n)t.name=new TextDecoder().decode(bytes.subarray(i,next)).replace(/[\x00-\x1f]/g," ").trim()||t.name;
        i=next;status=0;if(kind===47)break;continue
      }
      if(status===240||status===247){let n=vl();i+=n;if(i>limit)fail();status=0;continue}
      let op=status>>4,c=status&15,k=read(),v=op===12||op===13?0:read();
      if(op===15||k>127||v>127)fail();
      if(op===9||op===8||op===11&&[64,120,121,123].includes(k)){
        if(op===9&&v)t.count++;
        if(op===11)t.pedal=true;
        events.push({tick,t,c,k,v,op})
      }
    }
    i=limit;end=Math.max(tick,end)
  }
  events.sort((a,b)=>a.tick-b.tick);
  let us=500000,prev=0,elapsed=0,changes=0;
  let fps=256-(division>>8),rate=division&32768?(fps===29?30000/1001:fps)*(division&255):0;
  if(division&32768&&!rate)fail();
  function time(tick){return rate?tick*1000/rate:elapsed+(tick-prev)*us/(1000*division)}
  let initial=us;
  for(let e of events){
    e.ms=time(e.tick);
    if(e.tempo){
      if(!e.tick)initial=e.tempo;
      else if(us!==e.tempo)changes++;
      elapsed=e.ms;prev=e.tick;us=e.tempo
    }
  }
  return {tracks,events,end:time(end),bpm:60000000/initial,changes,rate}
}
function arrange(m,o){
  const scale=o.auto?1:m.bpm/o.bpm;
  if(!(scale>0&&Number.isFinite(scale)))throw Error("Check BPM");
  let notes=[],active=new Map(),pedals=Array(16).fill(false),held=Array.from({length:16},()=>new Set());
  let lo=o.full?21:36,hi=o.full?108:96;
  function off(n,time,force=false){
    if(!force&&pedals[n.c])held[n.c].add(n);
    else n.d=Math.max(1,time-n.s)
  }
  let pending=[],cursor=0;
  function expire(now){while(cursor<pending.length&&pending[cursor].s+70<=now){let n=pending[cursor++];off(n,n.s+70)}}
  for(let e of m.events){
    if(!e.t?.on)continue;
    let {op,k,v,c}=e,time=Math.round(e.ms*scale),id=c*128+k;
    if(!o.lengths)expire(time);
    if(op===11){
      if(k===64&&!o.sustain)continue;
      if(k===64||k===121||k===120){
        pedals[c]=k===64&&v>=64;
        if(!pedals[c]){for(let n of held[c])off(n,time);held[c].clear()}
      }
      if(k===120||k===123)for(let [key,q] of active)if(key>>7===c){for(let n of q)off(n,time,k===120);active.delete(key)}
    }else if(op===9&&v){
      let pitch=k;while(pitch<lo)pitch+=12;while(pitch>hi)pitch-=12;
      let n={s:time,k:pitch,v:o.velocity?v:96,c,d:0};notes.push(n);
      if(!o.lengths)pending.push(n);
      else {if(!active.has(id))active.set(id,[]);active.get(id).push(n)}
    }else if(o.lengths){
      let q=active.get(id);if(q?.length){off(q.shift(),time);if(!q.length)active.delete(id)}
    }
  }
  expire(Infinity);
  let total=0;
  for(let n of notes){if(!n.d)n.d=Math.max(o.lengths?1:70,Math.round(m.end*scale)-n.s);total=Math.max(total,n.s+n.d)}
  return {notes,total,lo,hi}
}
// Each ASCII digit carries five data bits and one continuation bit.
function pack(song){
  function num(v){let s="";while(v>=32){s+=String.fromCharCode(80+v%32);v=Math.floor(v/32)}return s+String.fromCharCode(48+v)}
  let blocks=[];
  for(let i=0;i<song.notes.length;i+=256){
    let start=song.notes[i].s,prev=start,end=0,data="";
    for(let n of song.notes.slice(i,i+256)){
      data+=num(n.s-prev)+num(n.d)+num(n.k)+num(n.v)+num(n.c);
      prev=n.s;end=Math.max(end,n.s+n.d)
    }
    blocks.push('{'+start+','+end+',"'+data.replaceAll('\\','\\\\')+'"}')
  }
  return blocks.join(',\n')
}
if(typeof module!=="undefined")module.exports={parseMidi,arrange,pack};

