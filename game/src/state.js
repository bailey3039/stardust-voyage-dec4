// STARDUST VOYAGE - src/state.js
// World data + mutable game state + state queries. Imports only config.
import { W, H, STAR, RNG_SEED, STAR_SEED, clamp, dist, mulberry } from './config.js';

export const CV=document.getElementById("cv");
export const CTX=CV.getContext("2d");
export const params=new URLSearchParams(location.search);
export const SELFTEST=params.get("selftest")==="1";
export const SHOT=params.get("shot")||"";
const rng=mulberry(RNG_SEED);

/* ---------- world: one star system, fixed skeleton, seed varies numbers slightly ---------- */
export function mkPlanets(){
  var j=function(v){return v*(0.8+rng()*0.4);}; // resource amount varies +/-20%
  return [
    {id:"HOME", name:"HOME", color:"#7DD3FC", r:46, orbit:300, ang:2.40, spd:0.010, kind:"home",
     log:"First light - HOME. The pale blue dot we left, and the one we return to.",
     res:{fuel:100,oxy:100,cargo:0}, resText:"HOME resupply: fuel and oxygen restored."},
    {id:"MOSS", name:"MOSS", color:"#34D399", r:38, orbit:460, ang:0.60, spd:0.014, kind:"planet",
     log:"First discovery - MOSS. Twin moons over liquid water traces.",
     res:{fuel:12,oxy:28,cargo:0}, resText:"MOSS: fresh water and air, oxygen +28."},
    {id:"RUST", name:"RUST", color:"#F97316", r:40, orbit:620, ang:4.10, spd:0.012, kind:"planet", storm:true,
     log:"First discovery - RUST. A storm eye spins over rich fuel seeps.",
     res:{fuel:38,oxy:0,cargo:0}, resText:"RUST: fuel seeps, fuel +38. Mind the storm push."},
    {id:"CRYSTAL", name:"CRYSTAL", color:"#A78BFA", r:36, orbit:860, ang:1.90, spd:0.009, kind:"planet",
     log:"First discovery - CRYSTAL. Violet crystals hum with stored light.",
     res:{fuel:0,oxy:0,cargo:2}, resText:"CRYSTAL: rare ore +2 cargo. It trades for fuel at HOME."},
    {id:"FOG", name:"FOG", color:"#94A3B8", r:42, orbit:1020, ang:5.30, spd:0.007, kind:"planet", clue:1,
     log:"First discovery - FOG. Under the cloud sea, a ruin waits.",
     clueLog:"Relic clue 1 of 3 - FOG ruin: 'We followed the hum outward. It sings in red.'",
     res:{fuel:8,oxy:16,cargo:0}, resText:"FOG: thin air pockets, oxygen +16."},
    {id:"WRECK", name:"WRECK", color:"#CBD5E1", r:30, orbit:1180, ang:3.30, spd:0.008, kind:"wreck", clue:2,
     log:"First discovery - WRECK. A broken ring station, its beacon still blinking.",
     clueLog:"Relic clue 2 of 3 - WRECK drift log: 'The ring points past HALO. Do not trust the dark side.'",
     res:{fuel:10,oxy:0,cargo:1}, resText:"WRECK: salvage +1 cargo, fuel +10."},
    {id:"HALO", name:"HALO", color:"#FDE68A", r:72, orbit:1560, ang:0.15, spd:0.005, kind:"planet", clue:3, ring:true,
     log:"First discovery - HALO. The ringed giant fills the whole sky.",
     clueLog:"Relic clue 3 of 3 - HALO ring inscription: 'Three lights agree. The red world wakes.'",
     res:{fuel:0,oxy:0,cargo:1}, resText:"HALO: ring ice +1 cargo. The far giant is kind, for once."},
    {id:"SIGNAL", name:"THE SIGNAL", color:"#EF4444", r:44, orbit:1980, ang:5.90, spd:0.004, kind:"signal",
     log:"First discovery - THE SIGNAL. The red world at the end of the hum.",
     res:{fuel:0,oxy:0,cargo:0}, resText:"THE SIGNAL: the mystery is answered."}
  ].map(function(p){ p.res.fuel=Math.round(j(p.res.fuel)); p.res.oxy=Math.round(j(p.res.oxy)); return p; });
}
export const planets=mkPlanets();
export function bodyPos(p){ return {x:STAR.x+Math.cos(p.ang)*p.orbit, y:STAR.y+Math.sin(p.ang)*p.orbit}; }
export function planetById(id){ for(var i=0;i<planets.length;i++) if(planets[i].id===id) return planets[i]; return null; }

/* ---------- game state ---------- */
export let G;
export function newGame(){
  var home=planetById("HOME"), hp=bodyPos(home);
  G={state:"title", t:0, playT:0, cam:{x:hp.x,y:hp.y}, ship:{x:hp.x+90,y:hp.y-40,vx:0,vy:0,ang:-0.6,aim:-0.6},
    fuel:100, oxy:100, cargo:0, rare:0, disc:0, log:[], latest:"",
    discovered:{}, clueRead:{}, finalDone:false, landedCount:0, rescues:0, scanT:0, scanRing:0, scanTarget:null,
    beepT:0, landedPause:0, landCooldown:0, resultT:0, rescueT:0, rescueMsg:"",
    msg:"", msgT:0, shake:0, slowmo:0, lowFuelWarned:false, finished:false,
    mouse:{x:W/2,y:H/2,wx:0,wy:0,moved:0}, keys:{}, thrusting:false, homeArrow:false,
    auto:null, testLog:[], shotDone:false};
  addLog("Launched from HOME. Three signals blink ahead.");
}
export function addLog(s){ G.latest=s; G.log.push(s); if(G.log.length>40) G.log.shift(); }
export function discoveries(){ return G.disc; }

/* ---------- starfield (deterministic, pre-rendered positions) ---------- */
export const stars=[];
(function(){ var r=mulberry(STAR_SEED); for(var i=0;i<700;i++){ stars.push({x:(r()*5200-2600),y:(r()*5200-2600),s:r()*1.6+0.4,a:0.25+r()*0.75}); } })();
export const nebulae=[{x:-900,y:-600,r:900,c:"rgba(88,60,180,0.20)"},{x:1100,y:700,r:800,c:"rgba(40,120,140,0.16)"},{x:400,y:-1100,r:700,c:"rgba(200,80,160,0.12)"},{x:-1400,y:900,r:750,c:"rgba(50,90,200,0.14)"}];

export function cluesFound(){ return Object.keys(G.clueRead).length; }
export function signalRevealed(){ return cluesFound()>=3; }
export function nearestBody(){
  var best=null,bd=1e12;
  for(var i=0;i<planets.length;i++){ var p=planets[i]; if(p.id==="SIGNAL"&&!signalRevealed()) continue;
    var bp=bodyPos(p), d=dist(G.ship.x,G.ship.y,bp.x,bp.y); if(d<bd){bd=d;best=p;} }
  return {body:best,d:bd};
}

export const particles=[];
export function spawnThrust(x,y,ang){
  if(particles.length>220) return;
  particles.push({x:x,y:y,vx:Math.cos(ang+Math.PI)*60+(Math.random()-0.5)*30,vy:Math.sin(ang+Math.PI)*60+(Math.random()-0.5)*30,life:0.4,max:0.4});
}
export function updateParticles(dt){
  for(var i=particles.length-1;i>=0;i--){ var p=particles[i]; p.life-=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; if(p.life<=0) particles.splice(i,1); }
}

// Initial game, as in the prototype (fresh state before the loop starts).
newGame();

/* ---------- audio: Web Audio synthesis only, no files ---------- */
let AC=null, muted=false, engineOsc=null, engineGain=null, engineFilter=null;
export function audioInit(){
  if(AC||muted) return;
  try{
    var Ctx=window.AudioContext||window.webkitAudioContext; if(!Ctx) return;
    AC=new Ctx();
    engineOsc=AC.createOscillator(); engineOsc.type="sawtooth"; engineOsc.frequency.value=60;
    engineFilter=AC.createBiquadFilter(); engineFilter.type="lowpass"; engineFilter.frequency.value=400;
    engineGain=AC.createGain(); engineGain.gain.value=0;
    engineOsc.connect(engineFilter); engineFilter.connect(engineGain); engineGain.connect(AC.destination);
    engineOsc.start();
  }catch(e){AC=null;}
}
// Browsers suspend the AudioContext until a user gesture; input handlers
// call this (via audioInit) so sound resumes after a click or keypress.
export function resumeAudio(){ if(AC&&AC.resume) AC.resume(); }
export function beep(freq,dur,type,vol,when){
  if(!AC||muted) return;
  try{
    var t=AC.currentTime+(when||0);
    var o=AC.createOscillator(), g=AC.createGain();
    o.type=type||"sine"; o.frequency.value=freq;
    g.gain.setValueAtTime(vol||0.15,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t+dur+0.02);
  }catch(e){}
}
function chord(){ beep(523,0.6,"sine",0.18,0); beep(659,0.6,"sine",0.18,0.02); beep(784,0.7,"sine",0.18,0.04); }
function thud(){ beep(60,0.18,"sine",0.35,0); }
function ding(){ beep(1320,0.12,"sine",0.18,0); }

// Mute is owned by state.js: main.js toggles it through these two functions
// (imported bindings cannot be reassigned from another module).
export function setMuted(v){ muted=v; if(v&&engineGain) engineGain.gain.value=0; }
export function isMuted(){ return muted; }
// Engine hum follows thrust; called once per update from main.js.
export function updateEngineSound(thrusting, dt){
  if(engineGain&&AC){ var target=(thrusting&&!muted)?0.05:0; engineGain.gain.value+=(target-engineGain.gain.value)*Math.min(1,dt*8);
    if(engineOsc) engineOsc.frequency.value=thrusting?150:60; }
}

/* ---------- discovery / landing ---------- */
export function discover(p){
  if(G.discovered[p.id]) return false;
  G.discovered[p.id]=true; G.disc++; G.landedCount++;
  addLog(p.log); chord(); G.shake=3; G.msg="FIRST DISCOVERY!"; G.msgT=1.4;
  return true;
}
export function confirmFinal(){
  if(G.finalDone||!G.discovered["SIGNAL"]) return false;
  G.finalDone=true; G.disc++;
  addLog("FINAL DISCOVERY - THE SIGNAL. The hum has a source, and it knows our name.");
  chord(); beep(1320,0.9,"sine",0.2,0.1); G.slowmo=0.25; G.shake=3;
  G.msg="FINAL DISCOVERY!"; G.msgT=1.6; finishGame();
  return true;
}
export function readClue(p){
  if(!p.clue||G.clueRead[p.id]) return false;
  G.clueRead[p.id]=true; G.disc++;
  addLog(p.clueLog); chord(); G.msg="RELIC CLUE "+Object.keys(G.clueRead).length+" OF 3"; G.msgT=1.4; G.shake=3;
  if(Object.keys(G.clueRead).length===3){ addLog("Three clues agree. THE SIGNAL is lit on the chart."); G.msg="THE SIGNAL REVEALED"; G.msgT=2.0; }
  return true;
}
function finishGame(){
  if(G.finished) return; G.finished=true; G.resultT=0;
  setTimeout(function(){ if(G.state==="playing") G.state="result"; }, 900);
}
export function applyResources(p){
  var r=p.res;
  if(p.id==="HOME"){ G.fuel=100; G.oxy=100; if(G.cargo>0){ G.rare+=G.cargo; G.cargo=0; } addLog("HOME resupply complete. Cargo banked."); return; }
  if(r.fuel) G.fuel=clamp(G.fuel+r.fuel,0,100);
  if(r.oxy) G.oxy=clamp(G.oxy+r.oxy,0,100);
  if(r.cargo){ G.cargo=clamp(G.cargo+r.cargo,0,8); G.rare+=0; }
  addLog(r.resText);
}
export function tryLand(){
  if(G.state!=="playing"||G.landedPause>0||G.landCooldown>0) return;
  var nb=nearestBody(); if(!nb.body) return;
  var bp=bodyPos(nb.body);
  if(nb.d < nb.body.r+34){
    var p=nb.body;
    // Final confirmation takes priority on a second visit to THE SIGNAL.
    if(p.id==="SIGNAL" && G.discovered[p.id] && !G.finalDone){ confirmFinal(); G.landCooldown=0.6; thud(); ding(); return; }
    // Clue read takes priority on second visit to a clue body already discovered.
    if(p.clue && G.discovered[p.id] && !G.clueRead[p.id]){ readClue(p); G.landCooldown=0.6; thud(); ding(); return; }
    var first=discover(p);
    applyResources(p);
    thud(); ding();
    G.ship.vx*=0.25; G.ship.vy*=0.25; G.landedPause=0.7; G.landCooldown=0.9;
    if(!first){ G.msg="RESUPPLY"; G.msgT=0.9; }
  } else {
    G.msg="TOO FAR - FLY CLOSER"; G.msgT=0.9;
  }
}
export function doScan(){
  if(G.state!=="playing") return;
  G.scanRing=1; G.scanT=5;
  var und=null,bd=1e12;
  for(var i=0;i<planets.length;i++){ var p=planets[i];
    if(G.discovered[p.id]) continue; if(p.id==="SIGNAL"&&!signalRevealed()) continue;
    var bp=bodyPos(p), d=dist(G.ship.x,G.ship.y,bp.x,bp.y); if(d<bd){bd=d;und=p;} }
  if(!und){ var nb=nearestBody(); und=nb.body; bd=nb.d; }
  G.scanTarget=und; G.scanDist=bd; G.beepT=0;
  beep(880,0.09,"sine",0.18,0);
}
export function rescue(){
  G.rescues++; var lost=Math.floor(G.cargo/2); G.cargo-=lost;
  var home=planetById("HOME"), hp=bodyPos(home);
  G.ship.x=hp.x+90; G.ship.y=hp.y-40; G.ship.vx=0; G.ship.vy=0;
  G.fuel=60; G.oxy=80; G.lowFuelWarned=false;
  G.rescueMsg="DRIFTING - RESCUE TOW TO HOME. HALF CARGO LOST ("+lost+")";
  addLog("Rescued to HOME. Half the cargo is gone, the log remains.");
  G.rescueT=2.6; G.msg="RESCUED TO HOME"; G.msgT=2.2;
}
