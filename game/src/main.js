/* STARDUST VOYAGE - src/main.js (ES module). Moved verbatim from the single-file prototype. */
import { W, H, AUTO_ORDER, clamp, dist } from './config.js';
import { CV, G, newGame, planets, bodyPos, planetById, nearestBody, signalRevealed, cluesFound, spawnThrust, updateParticles, SELFTEST, SHOT, discover, readClue, confirmFinal, tryLand, doScan, rescue, audioInit, resumeAudio, beep, setMuted, isMuted, updateEngineSound } from './state.js';
import { render } from './render.js';
"use strict";
/* STARDUST VOYAGE - offline prototype. Single file, no network, no external assets.
   Design: FAINTLIGHT SYSTEM, 8 planets + 1 star, 12 discoveries.
   Controls: mouse aim, W/up thrust, S/down brake, Space scan, E land/collect/read,
   P pause, R restart, M mute, Enter start/confirm, H home arrow. */


/* ===== moved verbatim from inline <script> block 2 ===== */
"use strict";
/* ---------- input ---------- */
function screenToWorld(sx,sy){ return {x:G.cam.x+(sx-W/2), y:G.cam.y+(sy-H/2)}; }
CV.addEventListener("mousemove",function(e){
  var r=CV.getBoundingClientRect();
  G.mouse.x=(e.clientX-r.left)/r.width*W; G.mouse.y=(e.clientY-r.top)/r.height*H;
  var w=screenToWorld(G.mouse.x,G.mouse.y); G.mouse.wx=w.x; G.mouse.wy=w.y; G.mouse.moved=G.t;
});
CV.addEventListener("mousedown",function(e){ audioInit(); resumeAudio(); G.keys.mouse=true; if(G.state==="title") startGame(); });
window.addEventListener("mouseup",function(){ G.keys.mouse=false; });
window.addEventListener("keydown",function(e){
  if(e.key===" "){ e.preventDefault(); }
  if(e.repeat) return;
  var k=e.key.toLowerCase(); G.keys[k]=true;
  audioInit(); resumeAudio();
  if(k==="m"){ setMuted(!isMuted()); G.msg=isMuted()?"MUTED":"SOUND ON"; G.msgT=0.8; return; }
  if(G.state==="title"&&(k==="enter"||k===" ")){ startGame(); return; }
  if(G.state==="result"&&(k==="r")){ restart(); return; }
  if(G.state==="result"&&(k==="enter")){ newGame(); return; }
  if(k==="r"&&(G.state==="playing"||G.state==="paused")){ restart(); return; }
  if((k==="p"||k==="escape")&&G.state==="playing"){ G.state="paused"; return; }
  if((k==="p"||k==="escape")&&G.state==="paused"){ G.state="playing"; return; }
  if(G.state!=="playing") return;
  if(k===" "){ doScan(); }
  if(k==="e"){ tryLand(); }
  if(k==="h"){ G.homeArrow=true; setTimeout(function(){G.homeArrow=false;},3000); }
});
window.addEventListener("keyup",function(e){ G.keys[e.key.toLowerCase()]=false; });
function startGame(){ if(G.state!=="title") return; G.state="playing"; audioInit(); }
function restart(){ var keepAuto=G.auto; newGame(); G.state="playing"; G.auto=keepAuto; if(keepAuto) setupAutopilot(); }

/* ---------- autopilot (self-test only) ---------- */
function setupAutopilot(){
  G.auto={idx:0, phase:"fly", wait:0, targetId:"HOME", stuck:0, lastD:1e9, log:[]};
}
function autoTarget(){
  if(!G.auto) return null;
  // Fuel / oxygen safety: detour before the next leg if low.
  if(G.fuel<28 && G.auto.targetId!=="HOME" && G.auto.targetId!=="RUST"){
    var rust=planetById("RUST"), rp=bodyPos(rust);
    if(dist(G.ship.x,G.ship.y,rp.x,rp.y)<900) return rust;
    return planetById("HOME");
  }
  if(G.oxy<28 && G.auto.targetId!=="HOME" && G.auto.targetId!=="MOSS") return planetById("HOME");
  if(G.auto.targetId==="HOME"||G.auto.targetId==="RUST"){
    var p=planetById(G.auto.targetId), bp=bodyPos(p);
    if(dist(G.ship.x,G.ship.y,bp.x,bp.y)<p.r+34){ G.auto.targetId=AUTO_ORDER[G.auto.idx]; }
    else return p;
  }
  var p=planetById(G.auto.targetId);
  if(!p) return null;
  if(p.id==="SIGNAL"&&!signalRevealed()) return null;
  return p;
}
function autopilot(dt){
  var a=G.auto; if(!a) return;
  var p=autoTarget(); if(!p){ return; }
  var bp=bodyPos(p);
  var d=dist(G.ship.x,G.ship.y,bp.x,bp.y);
  var arriveR=p.r+30;
  if(G.landedPause>0){ G.keys.w=false; return; }
  if(d<arriveR){
    // Arrived: brake, then press E (twice for clue bodies).
    var sp=Math.sqrt(G.ship.vx*G.ship.vx+G.ship.vy*G.ship.vy);
    if(sp>25){ G.keys.s=true; G.keys.w=false; return; }
    G.keys.s=false; G.keys.w=false;
    a.wait-=dt;
    if(a.wait<=0){
      var before=G.disc;
      tryLand();
      a.wait=1.1;
      if(p.clue && G.discovered[p.id] && !G.clueRead[p.id]){
        // tryLand already read the clue on this press when discovered; loop handles next.
      }
      if(p.id==="SIGNAL"){ if(G.finalDone){ a.idx++; } return; }
      if(p.clue){
        if(G.clueRead[p.id]){ a.idx++; a.targetId=AUTO_ORDER[a.idx]||"SIGNAL"; }
        else if(G.discovered[p.id]){ /* next press reads clue */ }
        else { /* next press lands first, handled above */ }
      } else if(G.discovered[p.id]){ a.idx++; a.targetId=AUTO_ORDER[a.idx]||"SIGNAL"; }
      if(G.disc!==before) a.log.push(p.id+" ok disc="+G.disc);
    }
    return;
  }
  // Fly: desired velocity toward target, capped by distance.
  var maxV=clamp(d*0.55,90,270);
  var dx=(bp.x-G.ship.x)/d, dy=(bp.y-G.ship.y)/d;
  var dvx=dx*maxV-G.ship.vx, dvy=dy*maxV-G.ship.vy;
  var am=Math.sqrt(dvx*dvx+dvy*dvy);
  if(am>20){
    G.ship.aim=Math.atan2(dvy,dvx);
    G.keys.w=true; G.keys.s=false;
    // Brake assist if velocity points away from target.
    var dot=G.ship.vx*dx+G.ship.vy*dy;
    if(dot<-40){ G.keys.w=false; G.keys.s=true; }
  } else { G.keys.w=false; }
  // Stuck detection: if distance barely changes for a while, add a lateral nudge.
  if(Math.abs(d-a.lastD)<0.5){ a.stuck+=dt; } else { a.stuck=0; }
  a.lastD=d;
  if(a.stuck>2.5){ G.ship.aim+=1.2; G.keys.w=true; a.stuck=0; }
  // Periodic scan so the scan path is exercised.
  if(Math.floor(G.playT)%14===0 && G.scanT<=0) doScan();
}

/* ---------- update ---------- */
function update(dt){
  G.t+=dt;
  for(var i=0;i<planets.length;i++) planets[i].ang+=planets[i].spd*dt;
  if(G.msgT>0) G.msgT-=dt;
  if(G.landCooldown>0) G.landCooldown-=dt;
  if(G.scanT>0) G.scanT-=dt;
  if(G.scanRing>0) G.scanRing=Math.max(0,G.scanRing-dt*0.8);
  if(G.rescueT>0) G.rescueT-=dt;
  if(G.shake>0) G.shake=Math.max(0,G.shake-dt*14);
  if(G.slowmo>0) G.slowmo=Math.max(0,G.slowmo-dt);
  // Self-test completion check must run before the result-state early return below.
  if(SELFTEST&&G.disc>=12&&G.state==="result"){ reportSelfTest(true,"12/12 discoveries, result screen reached"); }
  if(SELFTEST&&G.playT>240&&!window.__selftest){ reportSelfTest(false,"timeout at 240s, discoveries="+G.disc); }
  if(G.state==="paused"||G.state==="title"||G.state==="result") { updateParticles(dt); return; }
  if(G.state!=="playing") return;
  G.playT+=dt;
  if(G.landedPause>0){ G.landedPause-=dt; G.ship.vx*=0.9; G.ship.vy*=0.9; }
  if(G.auto) autopilot(dt);
  // Aim: mouse wins when it moved recently; A/D nudge otherwise.
  var now=G.t;
  if(now-G.mouse.moved<1.5 && !G.auto){
    G.ship.aim=Math.atan2(G.mouse.wy-G.ship.y, G.mouse.wx-G.ship.x);
  }
  if(G.keys["a"]||G.keys["arrowleft"]) G.ship.aim-=2.6*dt;
  if(G.keys["d"]||G.keys["arrowright"]) G.ship.aim+=2.6*dt;
  var thrusting=(G.keys["w"]||G.keys["arrowup"]||G.keys.mouse)&&G.landedPause<=0&&G.fuel>0;
  G.thrusting=thrusting;
  if(thrusting){
    var acc=150;
    G.ship.vx+=Math.cos(G.ship.aim)*acc*dt;
    G.ship.vy+=Math.sin(G.ship.aim)*acc*dt;
    G.fuel=Math.max(0,G.fuel-1.15*dt);
    spawnThrust(G.ship.x-Math.cos(G.ship.aim)*14, G.ship.y-Math.sin(G.ship.aim)*14, G.ship.aim);
  }
  if(G.keys["s"]||G.keys["arrowdown"]){
    G.ship.vx*=Math.pow(0.12,dt); G.ship.vy*=Math.pow(0.12,dt);
    if(Math.abs(G.ship.vx)<2)G.ship.vx=0; if(Math.abs(G.ship.vy)<2)G.ship.vy=0;
  }
  // Mild drag so top speed stays sane, plus RUST storm push.
  var sp=Math.sqrt(G.ship.vx*G.ship.vx+G.ship.vy*G.ship.vy);
  var vmax=300; if(sp>vmax){ G.ship.vx*=vmax/sp; G.ship.vy*=vmax/sp; }
  G.ship.x+=G.ship.vx*dt; G.ship.y+=G.ship.vy*dt;
  var rust=planetById("RUST"), rp=bodyPos(rust);
  var rd=dist(G.ship.x,G.ship.y,rp.x,rp.y);
  if(rd<rust.r+160){ var pa=Math.atan2(G.ship.y-rp.y,G.ship.x-rp.x)+1.2; G.ship.vx+=Math.cos(pa)*26*dt; G.ship.vy+=Math.sin(pa)*26*dt; }
  // Oxygen drains slowly, faster far from HOME.
  var home=planetById("HOME"), hp=bodyPos(home);
  var hd=dist(G.ship.x,G.ship.y,hp.x,hp.y);
  G.oxy=Math.max(0,G.oxy-(0.10+clamp(hd/6000,0,0.12))*dt);
  // Soft collision: planets push the ship out instead of destroying it.
  for(var j=0;j<planets.length;j++){ var pl=planets[j]; if(pl.id==="SIGNAL"&&!signalRevealed()) continue;
    var bp=bodyPos(pl), dd=dist(G.ship.x,G.ship.y,bp.x,bp.y), minD=pl.r+12;
    if(dd<minD && dd>0.01){ var nx=(G.ship.x-bp.x)/dd, ny=(G.ship.y-bp.y)/dd;
      G.ship.x=bp.x+nx*minD; G.ship.y=bp.y+ny*minD;
      var vn=G.ship.vx*nx+G.ship.vy*ny; if(vn<0){ G.ship.vx-=vn*nx*1.4; G.ship.vy-=vn*ny*1.4; } } }
  // Camera follow with lag.
  G.cam.x+=(G.ship.x-G.cam.x)*Math.min(1,dt*4);
  G.cam.y+=(G.ship.y-G.cam.y)*Math.min(1,dt*4);
  // Fuel warning.
  if(G.fuel<20&&!G.lowFuelWarned){ G.lowFuelWarned=true; G.msg="LOW FUEL - HEAD HOME OR TO RUST"; G.msgT=2.0; beep(220,0.25,"sine",0.2,0); }
  if(G.fuel>=25) G.lowFuelWarned=false;
  // Scan beeps: faster when closer to scan target.
  if(G.scanT>0&&G.scanTarget){
    var tb=bodyPos(G.scanTarget), td=dist(G.ship.x,G.ship.y,tb.x,tb.y);
    var interval=clamp(td/1400,0.2,1.0);
    G.beepT-=dt;
    if(G.beepT<=0){ beep(880,0.08,"sine",0.15,0); G.beepT=interval; }
  }
  // Engine sound follows thrust.
  updateEngineSound(thrusting, dt);
  // Fuel / oxygen empty = rescue, not game over.
  if((G.fuel<=0||G.oxy<=0)&&G.rescueT<=0){ rescue(); }
  if(G.rescueT>0&&G.rescueT<2.6){ /* rescue banner shows; ship already towed */ }
  updateParticles(dt);
}


/* ---------- self-test + shot helpers ---------- */
function reportSelfTest(pass,detail){
  if(window.__selftest) return;
  var errs=(window.__errors||[]).join(" | ");
  window.__selftest={status:pass?"PASS":"FAIL",discoveries:G.disc,playTime:Math.round(G.playT),detail:detail,errors:errs};
  var el=document.getElementById("st"); el.style.display="block";
  el.textContent="SELFTEST "+window.__selftest.status+" - discoveries "+G.disc+"/12 - time "+Math.round(G.playT)+"s - "+detail+(errs?" - errors: "+errs:"");
  console.log("SELFTEST "+window.__selftest.status+" discoveries="+G.disc+"/12 time="+Math.round(G.playT)+"s "+detail);
  document.title="SELFTEST "+window.__selftest.status;
}
window.addEventListener("error",function(e){ (window.__errors=window.__errors||[]).push(String(e.message)); });

/* ---------- main loop: fixed 1/60 step ---------- */
var last=performance.now(), acc=0;
function frame(now){
  requestAnimationFrame(frame);
  var dt=(now-last)/1000; last=now; if(dt>0.25)dt=0.25;
  acc+=dt; var steps=0;
  while(acc>=1/60&&steps<5){ update(1/60); acc-=1/60; steps++; }
  if(steps===5) acc=0;
  render();
}
function applyShot(){
  if(SHOT==="title"){ newGame(); return; }
  if(SHOT==="game"){
    newGame(); G.state="playing";
    var order=["MOSS","RUST","CRYSTAL","FOG","WRECK","HALO"];
    for(var i=0;i<order.length;i++) discover(planetById(order[i]));
    readClue(planetById("FOG"));
    G.fuel=62; G.oxy=81; G.cargo=3; G.msgT=0; G.msg="";
    var halo=planetById("HALO"), hp=bodyPos(halo);
    G.ship.x=hp.x-190; G.ship.y=hp.y+150; G.ship.vx=0; G.ship.vy=0; G.cam.x=G.ship.x; G.cam.y=G.ship.y;
    G.scanTarget=halo; G.scanT=5;
    return;
  }
  if(SHOT==="result"){
    newGame(); G.state="playing";
    var all=["MOSS","RUST","CRYSTAL","FOG","WRECK","HALO","HOME"];
    for(var j=0;j<all.length;j++) discover(planetById(all[j]));
    readClue(planetById("FOG")); readClue(planetById("WRECK")); readClue(planetById("HALO"));
    discover(planetById("SIGNAL")); confirmFinal();
    G.playT=512; G.fuel=41; G.oxy=66; G.cargo=2; G.rare=5; G.msgT=0; G.msg="";
    G.state="result";
    return;
  }
}
if(SELFTEST){ newGame(); G.state="playing"; setupAutopilot(); }
else applyShot();
// Debug handle for verification (real-keys tests, post-submit checks).
// The module split removed the old implicit window globals (top-level var in
// a classic script); this read-only handle restores state inspection.
window.__stardust = { get state(){ return G; }, isMuted };
requestAnimationFrame(frame);
