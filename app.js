"use strict";
const $=id=>document.getElementById(id);
const flags=["auto","full","lengths","velocity","sustain"];
const exportsUI=document.querySelectorAll(".actions button");
let midi,song,title,revision=0,source="";
let audio,out,wave,playing=false,offset=0,epoch=0,next=0,timer,voices=new Set();
function stamp(t){let s=Math.floor(t/1000);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")}
function draw(ms){
  $("progress").value=ms;
  $("time").value=stamp(ms)+" / "+stamp(song?.total||0);
}
function pause(at){
  if(playing){
    offset=(audio.currentTime-epoch)*1000;
    clearInterval(timer);
    for(let a of voices)a.osc.stop();
    voices.clear();playing=false
  }
  offset=at??offset;
  $("shape").setAttribute("d","M6 4v16l13-8Z");draw(offset)
}
function schedule(){
  let ms=(audio.currentTime-epoch)*1000;
  if(ms>=song.total)return pause(0);
  while(next<song.notes.length&&song.notes[next].s<=ms+125){
    let n=song.notes[next++],end=epoch+(n.s+n.d)/1000;
    if(end<=audio.currentTime)continue;
    if(voices.size>=128){let a=voices.values().next().value;a.osc.stop();voices.delete(a)}
    let start=Math.max(audio.currentTime,epoch+n.s/1000);
    const osc=audio.createOscillator(),gain=audio.createGain(),vol=.095*(n.v/127)**1.35;
    osc.setPeriodicWave(wave);osc.frequency.value=440*2**((n.k-69)/12);
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(vol*Math.exp(-Math.max(0,ms-n.s)/2100),start+.003);
    gain.gain.setTargetAtTime(.035*vol,start+.003,.72);
    gain.gain.setTargetAtTime(0,Math.max(end,start+.004),.012);
    osc.connect(gain).connect(out);
    let voice={osc,n};voices.add(voice);osc.onended=()=>{voices.delete(voice);gain.disconnect()};
    osc.start(start);osc.stop(end+.07)
  }
  draw(ms)
}
function start(){
  if(!song?.total)return;
  try{
    if(!audio){
      audio=new AudioContext();out=audio.createDynamicsCompressor();out.connect(audio.destination);
      wave=audio.createPeriodicWave(new Float32Array(7),new Float32Array([0,1,.43,.21,.08,.04,.018]))
    }
    audio.resume();
    if(offset>=song.total)offset=0;
    next=0;epoch=audio.currentTime-offset/1000;playing=true;
    $("shape").setAttribute("d","M6 4h4v16H6zM14 4h4v16h-4z");
    timer=setInterval(schedule,25);schedule()
  }catch(e){pause(0);$("msg").textContent=e.message}
}
$("play").onclick=()=>playing?pause():start();
$("stop").onclick=()=>pause(0);
$("progress").oninput=()=>{const was=playing;pause(+$("progress").value);if(was)start()};
function update(){
  pause(0);song=null;source="";$("code").value="";$("size").textContent="";$("msg").textContent="";
  exportsUI.forEach(b=>b.disabled=true);
  const o=Object.fromEntries(flags.map(id=>[id,$(id).checked]));
  $("all").checked=flags.every(id=>$(id).checked);
  $("preview").hidden=!midi;
  if(o.auto)$("bpm").value=midi?+midi.bpm.toFixed(4):120;
  o.bpm=+$("bpm").value;
  if(midi){
    const ts=midi.tracks.filter(t=>t.count||t.pedal);
    $("count").textContent="tracks  ·  "+ts.filter(t=>t.on).length+" of "+ts.length;
    try{
      if(!o.auto&&!$("bpm").checkValidity())throw Error("Enter a BPM from 1 to 3000");
      song=arrange(midi,o);
      if(!song.total)$("msg").textContent="Select a track with notes"
    }catch(e){$("msg").textContent=e.message}
    $("meta").textContent=(song?.notes.length||0).toLocaleString("en")+" notes  ·  "+(+midi.bpm.toFixed(2))+" BPM"+(midi.changes&&!midi.rate?"  ·  tempo changes: "+midi.changes:"")+(midi.rate?"  ·  SMPTE":"")
  }
  for(let id of ["play","stop","progress"])$(id).disabled=!song?.total;
  $("progress").max=song?.total||1;draw(0)
}
for(let id of flags.concat("bpm"))$(id).oninput=()=>{if(id==="bpm")$("auto").checked=false;update()};
$("all").onchange=()=>{
  flags.forEach(id=>$(id).checked=$("all").checked);update()
};
const help={
  compact:"Use packed note data for large files. Leave off for editable keypress and rest calls. Both versions include the same player.",
  full:"Use the full A0–C8 range. When off, notes outside C2–C7 move by whole octaves into the 61-key range.",
  auto:"Follow the MIDI tempo map. Enter a different starting BPM to scale the whole map, including tempo changes.",
  lengths:"Keep the original time between key press and release. Otherwise each press lasts 70 ms before sustain.",
  velocity:"Use each note’s MIDI velocity (1–127). Otherwise the player uses 96.",
  sustain:"Hold released notes while the sustain pedal (CC64) is down on their MIDI channel.",
};
for(const b of document.querySelectorAll("[data-help]"))b.onclick=()=>{
  const dialog=document.querySelector("dialog");
  dialog.querySelector("h3").textContent=b.previousElementSibling.textContent;
  dialog.querySelector("p").textContent=help[b.dataset.help];dialog.showModal()
};
function trackList(){
  $("list").replaceChildren();
  let ts=midi.tracks.filter(t=>t.count||t.pedal);
  $("tracks").hidden=!ts.length;
  let all;
  for(let t of [null,...ts]){
    let l=document.createElement("label"),b=document.createElement("input"),s=document.createElement("small");
    b.type="checkbox";b.checked=t?t.on:ts.every(t=>t.on);
    if(!t)all=b;
    s.textContent=t?(t.count?t.count+" notes":"CC"):"";
    l.append(b,t?t.name:"all tracks",s);$("list").append(l);
    b.onchange=()=>{
      if(t)t.on=b.checked;
      else {ts.forEach(track=>track.on=b.checked);trackList()}
      all.checked=ts.every(t=>t.on);all.indeterminate=!all.checked&&ts.some(t=>t.on);update()
    }
  }
}
async function load(file){
  if(!file)return;
  let token=++revision;
  midi=null;$("tracks").hidden=true;$("meta").textContent="";update();
  try{
    const buf=await file.arrayBuffer();if(token!==revision)return;
    const parsed=parseMidi(new Uint8Array(buf));
    if(!parsed.tracks.some(t=>t.count))throw Error("No notes found");
    midi=parsed;title=file.name.replace(/\.midi?$/i,"").replace(/[\x00-\x1f]/g," ")||"MIDI";
    trackList();update()
  }catch(e){$("msg").textContent=e.message;$("meta").textContent="Choose a different file"}
}
$("file").onchange=e=>{load(e.target.files[0]);};
window.ondragover=e=>{e.preventDefault();$("file").classList.add("over")};
window.ondragleave=()=>$("file").classList.remove("over");
window.ondrop=e=>{e.preventDefault();window.ondragleave();if(e.dataTransfer.files.length){$("file").files=e.dataTransfer.files;load(e.dataTransfer.files[0])}};
const layout="1!2@34$5%6^78*9(0qQwWeErtTyYuiIoOpPasSdDfgGhHjJklLzZxcCvVbBnm";
function symbol(k){
  if(k<36)return "Ctrl+"+"1234567890qwert"[k-21];
  if(k===97)return "M";
  if(k>97)return "Ctrl+"+"uiopasdfghj"[k-98];
  return layout[k-36]
}
function readable(notes,bpm){
  // Shortest decimal beat value that decodes to the original millisecond.
  function beats(ms){
    const value=ms*bpm/60000;
    for(let i=0;i<10;i++){
      const n=+value.toFixed(i);
      if(Math.abs(n*60000/bpm-ms)<.499999)return n
    }
    return value
  }
  const chunks=[];
  for(let i=0;i<notes.length;i+=256){
    const first=notes[i].s,lines=[];
    let prev=first,end=0,meta="";
    for(const n of notes.slice(i,i+256)){
      if(n.s>prev)lines.push("rest("+beats(n.s-prev)+", bpm)");
      const value=n.c*128+n.v;
      meta+=String.fromCharCode(40+Math.floor(value/47),40+value%47);
      lines.push('keypress("'+symbol(n.k)+'", '+beats(n.d)+', bpm)');
      prev=n.s;end=Math.max(end,n.s+n.d)
    }
    chunks.push("{"+first+","+end+",function(keypress,rest,bpm)\n"+lines.join("\n")+'\nend,"'+meta+'"}')
  }
  return chunks.join(",\n")
}
$("compact").onchange=update;
$("convert").onclick=()=>{
  if(!midi)return $("file").click();
  if(!song?.total)return;
  const values={BPM:$("auto").checked?midi.bpm:+$("bpm").value,TITLE:JSON.stringify(title),TOTAL:song.total,LOW:song.lo,HIGH:song.hi};
  values.DATA=$("compact").checked?pack(song):readable(song.notes,values.BPM);
  source=PLAYER.replace(/@(\w+)@/g,(_,k)=>values[k]);
  $("code").value=source;
  $("code").scrollTop=$("compact").checked?0:6*parseFloat(getComputedStyle($("code")).fontSize)*1.17;
  $("size").textContent=(source.match(/\n/g).length+1)+" lines · "+(new Blob([source]).size/1024).toFixed(1)+" KB";
  $("msg").textContent=source.length>190000?"Large output. Try compact script if Studio cannot paste the full text.":"";
  exportsUI.forEach(b=>b.disabled=false)
};
$("copy").onclick=async()=>{
  let copied=false;
  try{await navigator.clipboard.writeText(source);copied=true}
  catch{ $("code").select();copied=document.execCommand("copy") }
  $("size").textContent=copied?"Copied!":"Press Ctrl+C"
};
for(let b of document.querySelectorAll("[data-ext]"))b.onclick=()=>{
  const ext=b.dataset.ext;
  let text=source;
  const a=document.createElement("a");
  a.download=title+"."+ext;a.href=URL.createObjectURL(new Blob([text],{type:"application/octet-stream"}));a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
};
update();
