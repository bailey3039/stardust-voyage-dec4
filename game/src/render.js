// STARDUST VOYAGE - src/render.js
// Drawing only: game state in, pixels out. No input, no simulation.
import { W, H, PAL, STAR, TAU, dist, clamp } from './config.js';
import { G, planets, stars, nebulae, particles, bodyPos, planetById, nearestBody, signalRevealed, cluesFound, CTX } from './state.js';

/* ---------- render ---------- */
export function txt(s,x,y,size,color,align,weight){
  CTX.font=(weight||"bold")+" "+size+"px Verdana, Arial, sans-serif";
  CTX.textAlign=align||"left"; CTX.textBaseline="middle";
  CTX.lineWidth=Math.max(2,size/10); CTX.strokeStyle="rgba(0,0,0,0.85)";
  CTX.strokeText(s,x,y); CTX.fillStyle=color||PAL.white; CTX.fillText(s,x,y);
}
export function render(){
  CTX.fillStyle=PAL.space; CTX.fillRect(0,0,W,H);
  var shx=0,shy=0;
  if(G.shake>0){ shx=(Math.random()-0.5)*G.shake; shy=(Math.random()-0.5)*G.shake; }
  var camX=G.cam.x+shx, camY=G.cam.y+shy;
  function sx(wx){ return wx-camX+W/2; }
  function sy(wy){ return wy-camY+H/2; }
  // Nebulae (world space, dim).
  for(var n=0;n<nebulae.length;n++){ var nb=nebulae[n];
    var g=CTX.createRadialGradient(sx(nb.x),sy(nb.y),0,sx(nb.x),sy(nb.y),nb.r);
    g.addColorStop(0,nb.c); g.addColorStop(1,"rgba(0,0,0,0)");
    CTX.fillStyle=g; CTX.beginPath(); CTX.arc(sx(nb.x),sy(nb.y),nb.r,0,TAU); CTX.fill(); }
  // Stars, with speed streaks.
  var spd=Math.sqrt(G.ship.vx*G.ship.vx+G.ship.vy*G.ship.vy);
  for(var i=0;i<stars.length;i++){ var st=stars[i], px=sx(st.x), py=sy(st.y);
    if(px<-20||px>W+20||py<-20||py>H+20) continue;
    CTX.globalAlpha=st.a; CTX.fillStyle="#E2E8F0";
    if(spd>130){ var k=clamp((spd-130)/200,0,1)*14;
      CTX.strokeStyle="#E2E8F0"; CTX.lineWidth=1;
      CTX.beginPath(); CTX.moveTo(px,py); CTX.lineTo(px-G.ship.vx/spd*k,py-G.ship.vy/spd*k); CTX.stroke();
    } else { CTX.fillRect(px,py,st.s,st.s); } }
  CTX.globalAlpha=1;
  // Orbits.
  CTX.strokeStyle="rgba(148,163,184,0.18)"; CTX.lineWidth=1;
  for(var o=0;o<planets.length;o++){ CTX.beginPath(); CTX.arc(sx(STAR.x),sy(STAR.y),planets[o].orbit,0,TAU); CTX.stroke(); }
  // Star.
  var sg=CTX.createRadialGradient(sx(STAR.x),sy(STAR.y),0,sx(STAR.x),sy(STAR.y),STAR.r*2.4);
  sg.addColorStop(0,"rgba(251,191,36,0.55)"); sg.addColorStop(1,"rgba(251,191,36,0)");
  CTX.fillStyle=sg; CTX.beginPath(); CTX.arc(sx(STAR.x),sy(STAR.y),STAR.r*2.4,0,TAU); CTX.fill();
  CTX.fillStyle=PAL.star; CTX.beginPath(); CTX.arc(sx(STAR.x),sy(STAR.y),STAR.r,0,TAU); CTX.fill();
  CTX.fillStyle="#FDE68A"; CTX.beginPath(); CTX.arc(sx(STAR.x),sy(STAR.y),STAR.r*0.7,0,TAU); CTX.fill();
  txt("FAINTLIGHT",sx(STAR.x),sy(STAR.y)+STAR.r+16,12,PAL.gold,"center");
  // Planets.
  for(var pi=0;pi<planets.length;pi++){ var p=planets[pi], bp=bodyPos(p), px=sx(bp.x), py=sy(bp.y);
    if(px<-220||px>W+220||py<-220||py>H+220) continue;
    if(p.id==="SIGNAL"&&!signalRevealed()){
      var pulse=0.6+0.4*Math.sin(G.t*4);
      CTX.globalAlpha=pulse; txt("?",px,py,44,PAL.signal,"center"); CTX.globalAlpha=1;
      txt("THE SIGNAL ?",px,py+34,12,PAL.signal,"center"); continue;
    }
    if(p.ring){ CTX.strokeStyle="rgba(253,230,138,0.75)"; CTX.lineWidth=7;
      CTX.beginPath(); CTX.ellipse(px,py,p.r*1.7,p.r*0.42,-0.35,0,TAU); CTX.stroke(); }
    if(p.id==="WRECK"){ CTX.strokeStyle="#CBD5E1"; CTX.lineWidth=5;
      for(var a=0;a<3;a++){ CTX.beginPath(); CTX.arc(px,py,p.r+12,a*2.1,a*2.1+1.3); CTX.stroke(); } }
    CTX.fillStyle=p.color; CTX.beginPath(); CTX.arc(px,py,p.r,0,TAU); CTX.fill();
    CTX.fillStyle="rgba(0,0,0,0.22)"; CTX.beginPath(); CTX.arc(px+p.r*0.25,py+p.r*0.2,p.r*0.75,0,TAU); CTX.fill();
    CTX.strokeStyle="rgba(0,0,0,0.6)"; CTX.lineWidth=2; CTX.beginPath(); CTX.arc(px,py,p.r,0,TAU); CTX.stroke();
    if(p.id==="MOSS"){ CTX.fillStyle="#E2E8F0"; CTX.beginPath(); CTX.arc(px-p.r-16,py-p.r*0.6,7,0,TAU); CTX.fill(); CTX.beginPath(); CTX.arc(px+p.r+14,py-p.r*0.8,5,0,TAU); CTX.fill(); }
    if(p.id==="RUST"){ CTX.strokeStyle="#7C2D12"; CTX.lineWidth=4; CTX.beginPath(); CTX.arc(px,py,p.r*0.45,G.t*1.5,G.t*1.5+4.5); CTX.stroke(); }
    if(p.id==="CRYSTAL"){ CTX.fillStyle="#E9D5FF"; for(var c=0;c<3;c++){ var cx=px-14+c*14, cy=py+8-(c%2)*14;
      CTX.beginPath(); CTX.moveTo(cx,cy-12); CTX.lineTo(cx+7,cy+6); CTX.lineTo(cx-7,cy+6); CTX.closePath(); CTX.fill(); } }
    if(p.id==="FOG"){ CTX.fillStyle="rgba(255,255,255,0.35)"; CTX.beginPath(); CTX.arc(px-10,py-8,14,0,TAU); CTX.fill(); CTX.beginPath(); CTX.arc(px+12,py+6,12,0,TAU); CTX.fill(); }
    if(p.id==="SIGNAL"){ var pu=0.7+0.3*Math.sin(G.t*5); CTX.globalAlpha=pu; CTX.strokeStyle=PAL.signal; CTX.lineWidth=3; CTX.beginPath(); CTX.arc(px,py,p.r+10+Math.sin(G.t*3)*4,0,TAU); CTX.stroke(); CTX.globalAlpha=1; }
    var label=p.name+(G.discovered[p.id]?" ✓":"");
    txt(label,px,py-p.r-14,13,G.discovered[p.id]?PAL.gold:PAL.white,"center");
    if(G.state==="playing"&&p.id==="SIGNAL"&&G.discovered[p.id]&&!G.finalDone){ txt("E - CONFIRM THE SIGNAL",px,py+p.r+16,12,PAL.signal,"center"); }
    else if(G.state==="playing"&&p.clue&&G.discovered[p.id]&&!G.clueRead[p.id]){ txt("E - READ RELIC",px,py+p.r+16,12,PAL.signal,"center"); }
    else if(G.state==="playing"&&!G.discovered[p.id]){ var dd=dist(G.ship.x,G.ship.y,bp.x,bp.y);
      if(dd<p.r+220) txt("E - LAND",px,py+p.r+16,12,PAL.ship,"center"); }
  }
  // Scan ring.
  if(G.scanRing>0){ var rr=(1-G.scanRing)*420;
    CTX.strokeStyle="rgba(232,121,249,"+G.scanRing+")"; CTX.lineWidth=3;
    CTX.beginPath(); CTX.arc(sx(G.ship.x),sy(G.ship.y),rr,0,TAU); CTX.stroke(); }
  // Signal arrow: scan target first, else nearest undiscovered.
  var arrowTarget=G.scanT>0?G.scanTarget:null;
  if(!arrowTarget){ var nb2=nearestBody(); if(nb2.body&&!G.discovered[nb2.body.id]) arrowTarget=nb2.body; }
  if(arrowTarget&&G.state==="playing"){
    var ab=bodyPos(arrowTarget), aa=Math.atan2(ab.y-G.ship.y,ab.x-G.ship.x);
    var ax=sx(G.ship.x)+Math.cos(aa)*64, ay=sy(G.ship.y)+Math.sin(aa)*64;
    var dd2=Math.round(dist(G.ship.x,G.ship.y,ab.x,ab.y));
    CTX.save(); CTX.translate(ax,ay); CTX.rotate(aa);
    CTX.fillStyle=PAL.signal; CTX.beginPath(); CTX.moveTo(16,0); CTX.lineTo(-8,-9); CTX.lineTo(-8,9); CTX.closePath(); CTX.fill(); CTX.restore();
    txt(arrowTarget.name+" "+dd2+"m",ax,ay+24,12,PAL.signal,"center");
  }
  // Home arrow (H key).
  if(G.homeArrow){ var hp2=bodyPos(planetById("HOME")), ha=Math.atan2(hp2.y-G.ship.y,hp2.x-G.ship.x);
    txt("HOME ◀ "+Math.round(dist(G.ship.x,G.ship.y,hp2.x,hp2.y))+"m",W/2,44,14,PAL.gold,"center"); }
  // Particles.
  for(var q=0;q<particles.length;q++){ var pt=particles[q];
    CTX.globalAlpha=pt.life/pt.max; CTX.fillStyle="#FDE68A"; CTX.fillRect(sx(pt.x)-2,sy(pt.y)-2,4,4); }
  CTX.globalAlpha=1;
  // Ship.
  var shx2=sx(G.ship.x), shy2=sy(G.ship.y);
  CTX.save(); CTX.translate(shx2,shy2); CTX.rotate(G.ship.aim);
  if(G.thrusting){ CTX.fillStyle="#FBBF24"; CTX.beginPath(); CTX.moveTo(-12,5); CTX.lineTo(-26-Math.random()*10,0); CTX.lineTo(-12,-5); CTX.closePath(); CTX.fill(); }
  CTX.fillStyle=PAL.ship; CTX.strokeStyle="#000000"; CTX.lineWidth=3;
  CTX.beginPath(); CTX.moveTo(20,0); CTX.lineTo(-12,11); CTX.lineTo(-6,0); CTX.lineTo(-12,-11); CTX.closePath(); CTX.fill(); CTX.stroke();
  CTX.fillStyle=PAL.gold; CTX.beginPath(); CTX.arc(6,0,4,0,TAU); CTX.fill();
  CTX.restore();
  // Low fuel red edge.
  if(G.fuel<20&&G.state==="playing"){ var fl=0.25+0.15*Math.sin(G.t*6);
    CTX.strokeStyle="rgba(229,72,77,"+fl+")"; CTX.lineWidth=10; CTX.strokeRect(0,0,W,H); }
  if(G.state==="playing"||G.state==="paused") drawHUD();
  if(G.state==="title") drawTitle();
  if(G.state==="paused"){ CTX.fillStyle="rgba(0,0,0,0.55)"; CTX.fillRect(0,0,W,H); txt("PAUSED",W/2,H/2-10,48,PAL.white,"center"); txt("Press P to continue",W/2,H/2+40,20,PAL.white,"center"); }
  if(G.state==="result") drawResult();
  if(G.rescueT>0){ CTX.fillStyle="rgba(0,0,0,0.45)"; CTX.fillRect(0,0,W,H); txt(G.rescueMsg,W/2,H/2,26,PAL.danger,"center"); }
  if(G.msgT>0&&G.state==="playing"){ txt(G.msg,W/2,120,30,G.msg==="FIRST DISCOVERY!"?PAL.gold:PAL.white,"center"); }
}
export function drawHUD(){
  // Top-left: discoveries + latest log.
  txt("DISCOVERIES "+G.disc+"/12",16,26,26,PAL.white,"left");
  txt(G.latest,16,54,13,"#E2E8F0","left");
  // Top-right: minimap 160x120.
  var mx=W-176, my=12, mw=160, mh=120, sc=mw/4600;
  CTX.fillStyle="rgba(0,0,0,0.55)"; CTX.fillRect(mx,my,mw,mh);
  CTX.strokeStyle="rgba(255,255,255,0.5)"; CTX.lineWidth=1; CTX.strokeRect(mx,my,mw,mh);
  function mmx(wx){ return mx+mw/2+wx*sc; } function mmy(wy){ return my+mh/2+wy*sc; }
  CTX.fillStyle=PAL.star; CTX.beginPath(); CTX.arc(mmx(0),mmy(0),4,0,TAU); CTX.fill();
  for(var i=0;i<planets.length;i++){ var p=planets[i]; if(p.id==="SIGNAL"&&!signalRevealed()){ txt("?",mmx(bodyPos(p).x),mmy(bodyPos(p).y),12,PAL.signal,"center"); continue; }
    var bp=bodyPos(p); CTX.fillStyle=G.discovered[p.id]?PAL.gold:p.color;
    CTX.beginPath(); CTX.arc(mmx(bp.x),mmy(bp.y),p.id==="HALO"?5:3.5,0,TAU); CTX.fill(); }
  CTX.fillStyle=PAL.ship; CTX.beginPath(); CTX.arc(mmx(G.ship.x),mmy(G.ship.y),4,0,TAU); CTX.fill();
  txt("FAINTLIGHT SYSTEM",mx+mw/2,my+mh+12,11,"#CBD5E1","center");
  // Bottom-right: resources.
  var fuelCol=G.fuel<20?PAL.danger:PAL.white;
  txt("FUEL "+Math.round(G.fuel)+"%",W-16,H-66,20,fuelCol,"right");
  txt("OXYGEN "+Math.round(G.oxy)+"%",W-16,H-42,20,PAL.white,"right");
  txt("CARGO "+G.cargo+"/8  RARE "+G.rare,W-16,H-18,20,PAL.gold,"right");
  // Bottom-left: signal bar when scanning.
  if(G.scanT>0&&G.scanTarget){
    var tb=bodyPos(G.scanTarget), td=dist(G.ship.x,G.ship.y,tb.x,tb.y);
    var strength=clamp(1-td/2200,0.05,1);
    txt("SIGNAL - "+G.scanTarget.name,16,H-42,14,PAL.signal,"left");
    CTX.fillStyle="rgba(255,255,255,0.25)"; CTX.fillRect(16,H-34,160,12);
    CTX.fillStyle=PAL.signal; CTX.fillRect(16,H-34,160*strength,12);
    CTX.strokeStyle=PAL.white; CTX.lineWidth=1; CTX.strokeRect(16,H-34,160,12);
    txt(Math.round(strength*100)+"%",184,H-28,13,PAL.white,"left");
  } else {
    txt("Space = scan   E = land / collect",16,H-18,13,"#94A3B8","left");
  }
}
export function drawTitle(){
  CTX.fillStyle="rgba(4,6,15,0.55)"; CTX.fillRect(0,0,W,H);
  txt("STARDUST VOYAGE",W/2,150,64,PAL.ship,"center");
  txt("FAINTLIGHT SYSTEM - FIND A WORLD NO ONE HAS VISITED",W/2,196,16,PAL.white,"center");
  txt("Mouse aim - W thrust - Space scan - E land / collect",W/2,252,22,PAL.white,"center");
  txt("Find 12 discoveries - solve the blinking signal - empty fuel means rescue, not game over",W/2,288,14,"#CBD5E1","center");
  txt("[ Press Enter to start ]",W/2,350,22,PAL.gold,"center");
  txt("P pause   R restart   M mute   H home arrow",W/2,392,13,"#94A3B8","center");
}
export function rankText(){
  if(G.disc>=12&&G.playT<600) return "STAR CHART MAKER";
  if(G.disc>=12) return "PATIENT EXPLORER";
  return "APPRENTICE NAVIGATOR";
}
export function drawResult(){
  CTX.fillStyle="rgba(4,6,15,0.72)"; CTX.fillRect(0,0,W,H);
  var done=G.disc>=12;
  txt(done?"STAR CHART COMPLETE - 12/12":"DISCOVERIES "+G.disc+"/12",W/2,150,done?44:40,done?PAL.gold:PAL.white,"center");
  txt(rankText(),W/2,200,22,PAL.ship,"center");
  var mm=Math.floor(G.playT/60), ss=Math.floor(G.playT%60);
  txt("Time "+mm+":"+(ss<10?"0":"")+ss,W/2,252,20,PAL.white,"center");
  txt("First discoveries "+G.landedCount+"   Rare ore banked "+G.rare+"   Rescues "+G.rescues,W/2,286,18,PAL.white,"center");
  txt("Log:",W/2,326,16,PAL.gold,"center");
  for(var i=0;i<Math.min(4,G.log.length);i++){ txt(G.log[G.log.length-1-i],W/2,352+i*20,12,"#E2E8F0","center"); }
  txt("[ R play again ]   [ Enter back to title ]",W/2,452,18,PAL.gold,"center");
}
