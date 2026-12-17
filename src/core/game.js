import {FlightRenderer} from '../rendering/renderer.js';

'use strict';
function showStartupError(message){const button=document.getElementById('start');button.disabled=true;button.textContent='STARTUP ERROR';const detail=document.querySelector('#cover p');detail.textContent=String(message);detail.style.maxWidth='650px';detail.style.overflowWrap='anywhere';document.getElementById('cover').style.display='grid';}
addEventListener('error',e=>showStartupError(e.message||'Could not start the game.'));
addEventListener('unhandledrejection',e=>showStartupError(e.reason?.message||e.reason));

const $=id=>document.getElementById(id),c=$('ui'),ctx=c.getContext('2d');
const render = new FlightRenderer($('world'), $('quality'));
let map,N=512,ready=false,started=false,view=1,targetView=1,transition=1,oldCam,cam,clock=0,mouse={x:0,y:0,moved:false,held:false,down:0},plane={x:300,y:320,z:400,yaw:1.12,pitch:0,bank:0,speed:125,roll:0},missiles=[],effects=[],trails=[],slots=[0,0,0,0],boost=false,sound=true,audio,osc,gain,frameMS=16,res=900;
const worker=new Worker(new URL('./terrain.worker.js',import.meta.url),{type:'module'});
worker.onmessage=e=>{if(e.data.progress!==undefined)$('progress').value=e.data.progress;if(e.data.map){map=e.data.map;render.setTerrain(map,N);ready=true;$('progress').value=100;$('start').disabled=false;$('start').textContent='TAKE FLIGHT';worker.terminate();}};
worker.onerror=e=>showStartupError('Terrain generation failed: '+e.message);worker.postMessage(0);
function height(x,z){let ix=((Math.floor(x/8192*N)%N)+N)%N,iz=((Math.floor(z/8192*N)%N)+N)%N;return Math.max(0,map[iz*N+ix]*1100-230)}
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>mul(a,1/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);function direction(a=plane){return [Math.sin(a.yaw)*Math.cos(a.pitch),Math.sin(a.pitch),Math.cos(a.yaw)*Math.cos(a.pitch)]}function makeCam(v){let p=[plane.x,plane.y,plane.z],f=direction(),pos,look;if(v===0){pos=add(p,[0,150,0]);look=[0,-1,0];}else if(v===1){let horizontal=[Math.sin(plane.yaw),0,Math.cos(plane.yaw)];const raptor=!loadout.model;
pos=add(add(p,mul(horizontal,raptor?-79:-96)),[0,raptor?39:32,0]);
look=norm(sub(add(p,mul(f,raptor?21:32)),pos));
look=norm(add(look,mul([Math.cos(plane.yaw),0,-Math.sin(plane.yaw)],plane.bank*.12)));}else{pos=airframePoint([0,2.3,5]);look=f;}let r=v===0?[1,0,0]:v===2?[Math.cos(plane.yaw),0,-Math.sin(plane.yaw)]:norm(cross([0,1,0],look)),u=cross(look,r);if(v!==0){let b=v===2?plane.bank+plane.roll+cameraRecoveryRoll:plane.bank*.12;let rr=add(mul(r,Math.cos(b)),mul(u,Math.sin(b)));u=add(mul(u,Math.cos(b)),mul(r,-Math.sin(b)));r=rr;}return {pos,f:look,r,u}}function cycle(){oldCam=cam;targetView=(targetView+1)%3;transition=0}function project(p){let rel=sub(p,cam.pos),depth=dot(rel,cam.f);if(depth<1)return null;return [sceneWidth/2+dot(rel,cam.r)/depth*sceneHeight/.72/2,sceneHeight/2-dot(rel,cam.u)/depth*sceneHeight/.72/2,depth]}
function fire(){if(!started||frozen)return;let slot=slots.findIndex(s=>s<=clock);if(slot<0)return;slots[slot]=clock+loadout.rearm;let p=airframePoint(missileMount(slot)),d=direction(),target=lockTarget&&lockProgress>=1&&lockTarget.alive?lockTarget:null;if(!target&&d[1]>-.13)d=norm([d[0],-.25,d[2]]);missiles.push({p,d,life:0,enemy:false,target,speed:360});soundEffect(.56,.28,3700,540)}
function roll(){if(!started||frozen||plane.roll!==0)return;rollSign=Math.abs(plane.bank)>.035?Math.sign(plane.bank):(mouse.x>0?-1:1);plane.roll=rollSign*.001;rollDodged=false;soundEffect(.43,.20,1250,260);if(clock>=rollRefillAt&&flareCharges<loadout.flares){flareCharges++;rollRefillAt=clock+6;notice='FLARE REPLENISHED';noticeUntil=clock+2;}}
let noiseBuffer,engineFilter,audioBus,lastInboundTone=-Infinity;
function noiseSource(){
  if(!noiseBuffer){
    noiseBuffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
    const samples=noiseBuffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  }
  const source=audio.createBufferSource();source.buffer=noiseBuffer;
  return source;
}
function soundEffect(duration,volume,from,to,position=null){
  if(!sound||!audio)return;
  let pan=0,level=volume;
  if(position){
    const delta=sub(position,pos(plane));
    level*=1/(1+Math.hypot(...delta)/400);
    if(cam)pan=Math.max(-.9,Math.min(.9,dot(delta,cam.r)/(Math.hypot(...delta)+1)));
  }
  const now=audio.currentTime,noise=noiseSource(),filter=audio.createBiquadFilter(),env=audio.createGain();
  filter.type='lowpass';filter.frequency.setValueAtTime(from,now);
  filter.frequency.exponentialRampToValueAtTime(to,now+duration);
  env.gain.setValueAtTime(.0001,now);
  env.gain.linearRampToValueAtTime(level,now+.009);
  env.gain.exponentialRampToValueAtTime(.0001,now+duration);
  noise.connect(filter).connect(env);
  if(audio.createStereoPanner){const stereo=audio.createStereoPanner();stereo.pan.value=pan;env.connect(stereo).connect(audioBus);}
  else env.connect(audioBus);
  noise.start();noise.stop(now+duration);
}
function initEngineAudio(){
  audioBus=audio.createDynamicsCompressor();audioBus.threshold.value=-16;const output=audio.createGain();output.gain.value=2.1;
  audioBus.connect(output).connect(audio.destination);
  const engine=noiseSource();engine.loop=true;
  engineFilter=audio.createBiquadFilter();engineFilter.type='lowpass';engineFilter.frequency.value=320;
  engine.connect(engineFilter).connect(gain);engine.start();
}
function beep(freq,duration){if(!sound||!audio)return;let o=audio.createOscillator(),g=audio.createGain();o.frequency.value=freq;o.type='sine';g.gain.setValueAtTime(.035,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g).connect(audioBus);o.start();o.stop(audio.currentTime+duration)}
let musicEnabled=true,musicGain,musicTime=0,musicStep=0,nextBreath=0;
function ensureAudio(){
  if(!audio){
    audio=new AudioContext();
    osc=audio.createOscillator();gain=audio.createGain();gain.gain.value=0;
    osc.type='sine';initEngineAudio();osc.connect(gain).connect(audioBus);osc.start();
    musicGain=audio.createGain();musicGain.gain.value=musicEnabled?.72:0;musicGain.connect(audioBus);
    musicTime=audio.currentTime+.04;
  }
  if(audio.state!=='running')audio.resume().catch(()=>{});
}
function musicNote(midi,when,length,volume,shape='sine'){
  const voice=audio.createOscillator(),envelope=audio.createGain();
  voice.type=shape;voice.frequency.value=440*2**((midi-69)/12);
  envelope.gain.setValueAtTime(.0001,when);
  envelope.gain.exponentialRampToValueAtTime(volume,when+Math.min(.18,length*.22));
  envelope.gain.exponentialRampToValueAtTime(.0001,when+length);
  voice.connect(envelope).connect(musicGain);
  voice.start(when);voice.stop(when+length);
}
const soundtrackChords=[[48,60,64,67],[55,59,62,67],[45,57,60,64],[53,57,60,65]];
const soundtrackLead=[72,null,76,79,null,76,74,null,71,74,null,79,81,null,79,74,
  76,72,null,69,72,null,76,79,77,null,76,72,null,69,72,null];
function musicDrum(when,kind){
  const voice=kind==='kick'?audio.createOscillator():noiseSource();
  const envelope=audio.createGain();
  const length=kind==='kick'?.19:kind==='snare'?.15:.055;
  envelope.gain.setValueAtTime(kind==='kick'?.09:kind==='snare'?.085:.028,when);
  envelope.gain.exponentialRampToValueAtTime(.0001,when+length);
  if(kind==='kick'){
    voice.frequency.setValueAtTime(135,when);
    voice.frequency.exponentialRampToValueAtTime(43,when+.13);
    voice.connect(envelope);
  }else{
    const filter=audio.createBiquadFilter();
    filter.type='highpass';filter.frequency.value=kind==='snare'?1350:6500;
    voice.connect(filter).connect(envelope);
  }
  envelope.connect(musicGain);
  voice.start(when);voice.stop(when+length);
}
function playBreath(now){
  const strain=Math.max(0,Math.min(1,(flightG-1)/8));
  const inhale=.76-strain*.35,exhale=1.02-strain*.39;
  const air=noiseSource(),filter=audio.createBiquadFilter(),level=audio.createGain();
  filter.type='bandpass';filter.Q.value=.65;
  filter.frequency.setValueAtTime(840+strain*430,now);
  filter.frequency.setValueAtTime(495+strain*240,now+inhale);
  const peak=.085+strain*.09;
  for(const [offset,volume] of [[0,0],[inhale*.57,peak],[inhale,0],[inhale+exhale*.37,peak*.78],[inhale+exhale,0]]){
    if(offset===0)level.gain.setValueAtTime(volume,now);
    else level.gain.linearRampToValueAtTime(volume,now+offset);
  }
  air.connect(filter).connect(level).connect(audioBus);
  air.start(now);air.stop(now+inhale+exhale);
  nextBreath=now+inhale+exhale+.28*(1-strain);
}
function updateAmbience(){
  if(!audio||audio.state!=='running')return;
  const now=audio.currentTime;
  if(sound&&started&&targetView===2&&now>=nextBreath)playBreath(now);
  if(!musicEnabled)return;
  if(musicTime<now-.2)musicTime=now+.035;
  while(musicTime<now+.12){
    const step=musicStep%32,chord=soundtrackChords[Math.floor(step/8)];
    const beat=step%8;
    if(beat===0||beat===3||beat===6){
      for(const note of chord.slice(1))musicNote(note,musicTime,.40,.017,'triangle');
    }
    const bass=chord[0]-12+(beat===3||beat===7?12:beat===6?7:0);
    musicNote(bass,musicTime,.23,beat%2===0?.042:.029,'triangle');
    if(beat===0||beat===4||beat===7)musicDrum(musicTime,'kick');
    if(beat===2||beat===6)musicDrum(musicTime,'snare');
    musicDrum(musicTime,'hat');
    if(soundtrackLead[step]!==null)musicNote(soundtrackLead[step],musicTime,.30,.035,'triangle');
    musicStep++;musicTime+=60/118/2;
  }
}
$('start').onclick=()=>{if(sound||musicEnabled)ensureAudio();startRound();};$('sound').onclick=()=>{
  ensureAudio();
  sound=!sound;
  gain.gain.value=sound&&started?.035:0;
  $('sound').textContent=sound?'SOUND ON':'SOUND OFF';
};
$('music').onclick=()=>{
  ensureAudio();
  musicEnabled=!musicEnabled;
  musicGain.gain.setTargetAtTime(musicEnabled?.72:0,audio.currentTime,.08);
  if(musicEnabled){musicTime=audio.currentTime+.04;musicStep=0;}
  $('music').textContent=musicEnabled?'MUSIC ON':'MUSIC OFF';
  $('music').setAttribute('aria-pressed',String(musicEnabled));
};
addEventListener('keydown',e=>{if(e.target.closest?.('select,button'))return;if(e.code==='Space'){e.preventDefault();cycle()}if(e.code==='KeyG')gunKey=true;if(e.code==='KeyF'&&!e.repeat)fire();if(e.code==='KeyC'&&!e.repeat)deployFlares()});addEventListener('keyup',e=>{if(e.code==='KeyG')gunKey=false});addEventListener('contextmenu',e=>e.preventDefault());addEventListener('pointermove',e=>{if(e.target.closest('button,select,label,#cover'))return;mouse.x=e.clientX/innerWidth*2-1;mouse.y=e.clientY/innerHeight*2-1;mouse.moved=true});addEventListener('pointerdown',e=>{if(e.target.closest('button,select,label,#cover'))return;if(e.button===2)fire();else{mouse.held=true;mouse.down=performance.now()}});addEventListener('pointerup',e=>{if(e.button===0){if(mouse.held&&performance.now()-mouse.down<210)roll();mouse.held=false}});addEventListener('pointercancel',()=>{mouse.held=false;boost=false;gunTouch=false});addEventListener('blur',()=>{mouse.held=false;boost=false;gunKey=gunTouch=false});$('view').onclick=cycle;$('roll').onclick=roll;$('fire').onclick=fire;
$('gun').onpointerdown=e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);gunTouch=true;};
$('gun').onpointerup=$('gun').onpointercancel=$('gun').onlostpointercapture=()=>{gunTouch=false;};
$('flares').onclick=deployFlares;$('boost').onpointerdown=e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);boost=true};$('boost').onpointerup=$('boost').onpointercancel=$('boost').onlostpointercapture=()=>boost=false;
let sceneWidth=c.width,sceneHeight=c.height;
const sceneContext=ctx;
function poly(points,fill,stroke='#1b2435',ctx=sceneContext){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.lineJoin='round';ctx.stroke()}}// F-22 inspired low-poly airframe. All vertices share the flight/camera world space.
function airframePoint(v,actor=plane){
  // Scale the Raptor as a whole, including its hardpoints and wingtips.
  const model=actor===plane?loadout.model:actor.variant?.model;
  if(!model||model==='raptor')v=mul(v,1.24);
let f=direction(actor),r=[Math.cos(actor.yaw),0,-Math.sin(actor.yaw)],u=cross(f,r),a=actor.bank+actor.roll;let rr=add(mul(r,Math.cos(a)),mul(u,Math.sin(a))),uu=add(mul(u,Math.cos(a)),mul(r,-Math.sin(a)));return add([actor.x,targetView===0?plane.y:actor.y,actor.z],add(add(mul(rr,v[0]),mul(uu,v[1])),mul(f,v[2])))}
function tomcatTip(actor=plane){
  const sweep=Math.max(0,Math.min(1,(actor.speed-aircraft.bastion.cruise)/(aircraft.bastion.boost-aircraft.bastion.cruise)));
  return [12-sweep*2,-2-sweep*5];
}
function playerWingtip(side){
  if(loadout.model==='falcon')return airframePoint([side*8.4,.04,-3.55]);
  if(loadout.model==='tomcat'){const [x,z]=tomcatTip();return airframePoint([side*x,.36,z-1]);}
  return airframePoint([side*10.45,.23,-2.46]);
}
function missileMount(slot){
  const side=slot%2?1:-1,row=Math.floor(slot/2);
  if(loadout.model==='falcon')return [side*7.5,-.55,-2.7];
  if(loadout.model==='tomcat'){
    const [x,z]=tomcatTip();
    const fraction=row===0?.29:.57;
    return [side*(2.5+(x-2.5)*fraction),-.59,2+(z-2)*fraction];
  }
  return [side*(4.2+row*1.65),-.62,.25-row*.95];
}
let isBoost=false;const hudTextCanvas=$('hudText');
const hudTextCtx=hudTextCanvas.getContext('2d');
let hudTextScaleX=1,hudTextScaleY=1;
function beginHudText(){
  const density=Math.min(2,window.devicePixelRatio||1);
  const width=Math.max(1,Math.round(innerWidth*density));
  const height=Math.max(1,Math.round(innerHeight*density));
  if(hudTextCanvas.width!==width)hudTextCanvas.width=width;
  if(hudTextCanvas.height!==height)hudTextCanvas.height=height;
  hudTextScaleX=width/sceneWidth;hudTextScaleY=height/sceneHeight;
  hudTextCtx.setTransform(1,0,0,1,0,0);
  hudTextCtx.clearRect(0,0,width,height);
  hudTextCtx.setTransform(hudTextScaleX,0,0,hudTextScaleY,0,0);
}
function text(t,x,y,color='#a2ffb4',size=7){
  hudTextCtx.save();
  const m=ctx.getTransform();
  if(m){
    hudTextCtx.setTransform(m.a,m.b,m.c,m.d,m.e,m.f);
  }else hudTextCtx.setTransform(hudTextScaleX,0,0,hudTextScaleY,0,0);
  hudTextCtx.font='600 '+size+'px monospace';
  hudTextCtx.fillStyle=color;
  hudTextCtx.fillText(t,x,y);
  hudTextCtx.restore();
}
function gauge(x,y,r,label,value,min,max){ctx.fillStyle='#111e27';ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();ctx.strokeStyle='#69787a';ctx.stroke();for(let i=0;i<9;i++){let a=-2.4+i*.6;ctx.strokeStyle='#a3b3a4';ctx.beginPath();ctx.moveTo(x+Math.sin(a)*(r-3),y-Math.cos(a)*(r-3));ctx.lineTo(x+Math.sin(a)*(r-6),y-Math.cos(a)*(r-6));ctx.stroke()}let a=-2.4+Math.min(1,Math.max(0,(value-min)/(max-min)))*4.8;ctx.strokeStyle='#f7ce8d';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(a)*(r-7),y-Math.cos(a)*(r-7));ctx.stroke();text(label,x-r+5,y+r-5,'#a5b5af',6);text(Math.round(value),x-9,y+9,'#e0d6ac',7)}
function cockpit(){let w=sceneWidth,h=sceneHeight,y=h*.61;
ctx.save();
ctx.translate(0,h*.28);
ctx.scale(1,.72);
poly([[0,h],[0,y+12],[w*.18,y-12],[w*.36,y],[w*.64,y],[w*.82,y-12],[w,y+12],[w,h]],'#203744');ctx.fillStyle='#2c4753';ctx.fillRect(w*.15,y+8,w*.7,h-y);ctx.strokeStyle='#71817d';ctx.strokeRect(w*.15,y+8,w*.7,h-y);for(let i=0;i<230;i++){let x=w*.15+(i*61%233)/233*w*.7,yy=y+9+(i*97%211)/211*(h-y-10);ctx.fillStyle='#49616b';ctx.fillRect(x,yy,1,1);}let r=Math.min(27,w/17,h*.076),cy=y+(h-y)*.34;gauge(w*.23,cy,r,'KNOTS',plane.speed*1.94,0,420);gauge(w*.42,cy,r,'ALT FT',plane.y*3.28,0,3500);gauge(w*.57,cy,r,'V/S',Math.sin(plane.pitch)*plane.speed*197,-3000,3000);gauge(w*.76,cy,r,'RPM',isBoost?100:76,0,110);let ax=w*.33;ctx.save();ctx.beginPath();ctx.arc(ax,cy,r,0,7);ctx.clip();ctx.translate(ax,cy);ctx.rotate(plane.bank);ctx.fillStyle='#677d87';ctx.fillRect(-r,-r*3,r*2,r*3+plane.pitch*60);ctx.fillStyle='#9a7255';ctx.fillRect(-r,plane.pitch*60,r*2,r*3);ctx.strokeStyle='#f9ddb1';ctx.beginPath();ctx.moveTo(-r,plane.pitch*60);ctx.lineTo(r,plane.pitch*60);ctx.stroke();ctx.restore();text('ATT',ax-7,cy+r-4);let rx=w*.66;ctx.fillStyle='#182723';ctx.beginPath();ctx.arc(rx,cy,r,0,7);ctx.fill();ctx.save();ctx.beginPath();ctx.arc(rx,cy,r-2,0,7);ctx.clip();for(let a=-r;a<r;a+=4)for(let b=-r;b<r;b+=4){let h0=height(plane.x+a*20,plane.z+b*20);ctx.fillStyle=h0>120?'#8e7838':'#344136';ctx.fillRect(rx+a,cy+b,2,2)}ctx.strokeStyle='#f3c46a';ctx.beginPath();ctx.moveTo(rx,cy);ctx.lineTo(rx+Math.sin(clock*2)*r,cy+Math.cos(clock*2)*r);ctx.stroke();for(let e of enemies){if(!e.alive)continue;let dx=(e.x-plane.x)/1300*r,dz=(e.z-plane.z)/1300*r;if(Math.hypot(dx,dz)<r){ctx.fillStyle=e===lockTarget?'#fff1ac':'#f28164';ctx.fillRect(rx+dx-1,cy-dz-1,3,3)}}ctx.restore();text('MAP',rx-9,cy+r-4);let lower=cy+r*2.08;if(lower+r<h-10){gauge(w*.32,lower,r*.78,'HDG',((plane.yaw*180/Math.PI)%360+360)%360,0,360);gauge(w*.51,lower,r*.78,'BANK',plane.bank*57.3,-60,60);gauge(w*.70,lower,r*.78,'RAD ALT',plane.y-height(plane.x,plane.z),0,800);}let hx=w*.5,hy=y-12;poly([[hx-43,hy],[hx-49,hy-50],[hx-34,hy-79],[hx+34,hy-79],[hx+49,hy-50],[hx+43,hy]],'rgba(87,176,151,.09)','#789a94');
poly([[hx-51,y+14],[hx-43,y-9],[hx+43,y-9],[hx+51,y+14]],'#243442','#536473');ctx.fillStyle='#102824';ctx.fillRect(hx-33,y-2,66,14);text('NAV   •   FLIGHT',hx-29,y+8,'#9be8ae',6);
text(new Date().toLocaleTimeString('en-GB'),w*.45,h-9,'#f0c881');ctx.fillStyle=isBoost?'#eab76d':'#7b847b';ctx.fillRect(w*.1,y+22-(isBoost?9:0),7,13);text('THR',w*.09,h-9);ctx.restore();}
function drawPitchLadder(){
  const w=sceneWidth,h=sceneHeight,ink='#a2ffb4';
  const pitch=Math.asin(Math.max(-1,Math.min(1,cam.f[1])))*180/Math.PI;
  const roll=plane.bank+plane.roll+cameraRecoveryRoll;
  ctx.save();hudTextCtx.save();
  hudTextCtx.beginPath();
  hudTextCtx.rect(w/2-83,h*.17,166,h*.51);
  hudTextCtx.clip();
  for(const layer of [ctx,hudTextCtx]){
    layer.translate(w/2,h*.48);
    layer.rotate(roll);
  }
  hudTextCtx.strokeStyle=ink;
  for(let degrees=-90;degrees<=90;degrees+=5){
    const y=(pitch-degrees)*2.3;
    const major=degrees%10===0;
    const outer=degrees===0?62:major?45:31;
    const hook=degrees===0?0:degrees<0?-3:3;
    hudTextCtx.lineWidth=degrees===0?1.25:.8;
    hudTextCtx.setLineDash(degrees<0?[3,2]:[]);
    hudTextCtx.beginPath();
    for(const side of [-1,1]){
      hudTextCtx.moveTo(side*14,y);
      hudTextCtx.lineTo(side*outer,y);
    }
    hudTextCtx.stroke();
    hudTextCtx.setLineDash([]);
    if(hook){
      hudTextCtx.beginPath();
      for(const side of [-1,1]){
        hudTextCtx.moveTo(side*outer,y);
        hudTextCtx.lineTo(side*outer,y+hook);
      }
      hudTextCtx.stroke();
    }
    if(major){
      const label=String(degrees);
      text(label,-outer-5-label.length*3.4,y+2,ink,6);
      text(label,outer+5,y+2,ink,6);
    }
  }
  ctx.restore();hudTextCtx.restore();
}
function hud(){let w=sceneWidth,h=sceneHeight;if(targetView===2){cockpit();drawPitchLadder();}hudTextCtx.strokeStyle='#9affb0';let cx=w/2,cy=h*.44;hudTextCtx.beginPath();hudTextCtx.moveTo(cx-6,cy);hudTextCtx.lineTo(cx-2,cy);hudTextCtx.moveTo(cx+2,cy);hudTextCtx.lineTo(cx+6,cy);hudTextCtx.moveTo(cx,cy-4);hudTextCtx.lineTo(cx,cy+3);hudTextCtx.stroke();let heading=((plane.yaw*180/Math.PI)%360+360)%360;text(String(Math.round(heading)).padStart(3,'0')+'°',cx-12,29);text(Math.round(plane.speed*1.94)+' KT',w*.18,h*.45);text(Math.round(plane.y*3.28)+' FT',w*.76,h*.45);let agl=plane.y-height(plane.x,plane.z);text('RALT '+Math.round(agl*3.28),w*.76,h*.45+12);text(flightG.toFixed(1)+' G',w*.18,h*.45+12);text(['NORTH UP',loadout.name+' CHASE',loadout.name+' COCKPIT'][targetView],w-65,h-28,'#a2ffb4',7)}
const gravity=9.80665, hudGLimit=9;
let flightG=1,previousFlightVelocity=null;
function updateFlightG(velocity,dt){
  if(dt<=0)return;
  if(previousFlightVelocity){
    const acceleration=mul(sub(velocity,previousFlightVelocity),1/dt);
    const apparent=add(acceleration,[0,gravity,0]);
    const measured=Math.hypot(...apparent)/gravity;
    flightG+=(Math.min(hudGLimit,measured)-flightG)*(1-Math.exp(-dt/.075));
  }
  previousFlightVelocity=velocity;
}
function moveAircraft(velocity,dt){
  updateFlightG(velocity,dt);
  plane.x+=velocity[0]*dt;
  plane.y+=velocity[1]*dt;
  plane.z+=velocity[2]*dt;
}
function tick(dt){if(wrecked)return;clock+=dt;
const previousPlayerPosition=pos(plane);
if(frozen){
  const clearance=plane.y-height(plane.x,plane.z);
  const tumble=Math.max(0,Math.min(1,(clearance-125)/360));
  const fallTime=clock-frozenAt;
  plane.yaw+=dt*(.9+Math.sin(fallTime*3)*.35)*tumble;
  plane.bank+=(Math.sin(fallTime*4)*1.32*tumble-plane.bank)*Math.min(1,dt*4);
  plane.pitch+=(.10-.79*tumble-plane.pitch)*Math.min(1,dt*4);
  const f=direction();
  moveAircraft([f[0]*plane.speed*.6,-40-155*tumble,f[2]*plane.speed*.6],dt);
  ice=Math.min(1,Math.max(0,clearance/900));
  if(plane.y<=height(plane.x,plane.z)+125){
    frozen=false;
    recovering=1;
    notice='FLIGHT CONTROL RESTORED';noticeUntil=clock+2;
    alarm='';
  }else{
    alarm='SYSTEMS FROZEN';
    if(clock-lastAlarm>.52){beep(530,.16);lastAlarm=clock;}
  }
  combatTick(dt,previousPlayerPosition);
  return;
}
ice=Math.max(0,ice-dt*.18);
const authority=1-recovering;recovering=Math.max(0,recovering-dt*.65);
const wasBoosting=isBoost;
isBoost=authority>.5&&(boost||(mouse.held&&performance.now()-mouse.down>210));if(isBoost&&!wasBoosting){boomAt=clock;soundEffect(.58,.54,870,56);}
plane.speed+=((isBoost?loadout.boost:loadout.cruise)-plane.speed)*dt*1.8;
let turn=mouse.moved?mouse.x:Math.sin(clock*.28)*.3;
let pitch=mouse.moved?-mouse.y*.47:Math.sin(clock*.21)*.045;
if(targetView===0&&mouse.moved){
  const desired=Math.atan2(mouse.x,-mouse.y);
  const error=Math.atan2(Math.sin(desired-plane.yaw),Math.cos(desired-plane.yaw));
  turn=Math.max(-1,Math.min(1,error*1.7));pitch=0;
}
turn*=authority;
pitch=.10*(1-authority)+pitch*authority;
plane.yaw+=turn*dt*loadout.turn*(.72+.48*Math.abs(turn));
plane.bank+=(-turn*.8-plane.bank)*Math.min(1,dt*3);
const f=direction();
const ahead=height(plane.x+f[0]*plane.speed*1.6,plane.z+f[2]*plane.speed*1.6);
if(targetView===0||recovering>0){
  const error=Math.atan2(Math.sin(pitch-plane.pitch),Math.cos(pitch-plane.pitch));
  plane.pitch+=error*Math.min(1,dt*2);
}else{
  plane.pitch+=(mouse.moved?Math.sign(pitch)*Math.max(0,Math.abs(pitch)-.035)*3.8:pitch)*dt;
  plane.pitch=Math.atan2(Math.sin(plane.pitch),Math.cos(plane.pitch));
}
const inverted=Math.cos(plane.pitch)<0;
upsideDownFor=inverted?upsideDownFor+dt:0;
const desiredCameraRoll=inverted&&upsideDownFor>=3?Math.PI:0;
cameraRecoveryRoll+=(desiredCameraRoll-cameraRecoveryRoll)*(1-Math.exp(-3.7*dt));
if(plane.roll!==0){plane.roll+=rollSign*dt*5.5;if(Math.abs(plane.roll)>Math.PI*2)plane.roll=0}moveAircraft(mul(direction(),plane.speed),dt);const clearance=plane.y-height(plane.x,plane.z);
if(clearance<=2){endRound('TERRAIN IMPACT');return;}
if(plane.y>=freezeLimit){
  upsideDownFor=0;cameraRecoveryRoll=0;
  hull=Math.max(1,hull-50);
  frozen=true;frozenAt=clock;ice=1;isBoost=false;plane.roll=0;alarm='SYSTEMS FROZEN';
  if(audio)gain.gain.value=sound?.013:0;
  beep(530,.23);lastAlarm=clock;
  return;
}
alarm=clearance<60||(plane.pitch<0&&plane.y+Math.sin(plane.pitch)*plane.speed*1.6<ahead+35)?'PULL UP':plane.y>=freezeWarning?'ICING — DESCEND':hull<=20?'HULL CRITICAL':'';
if(alarm&&clock-lastAlarm>.52){beep(alarm==='PULL UP'?850:alarm==='ICING — DESCEND'?530:315,.16);lastAlarm=clock;}
if(audio){osc.frequency.value=35+plane.speed*.3;gain.gain.value=sound?(isBoost?.115:.052):0;engineFilter.frequency.setTargetAtTime(isBoost?1150:390,audio.currentTime,.10)}trails.push({tips:[playerWingtip(-1),playerWingtip(1)],life:3.8});for(let a of trails)a.life-=dt;trails=trails.filter(a=>a.life>0);combatTick(dt,previousPlayerPosition);for(let e of effects)e.age+=dt;effects=effects.filter(e=>e.age<(e.type==='trail'?1.5:7));}
function draw(){beginHudText();ctx.clearRect(0,0,sceneWidth,sceneHeight);drawBoost();hud();drawPickup();combatDraw();drawVulcanSight();drawRoundHud();$('count').textContent=started?' · KILLS '+kills:'';}

// Small arcade dogfight: real proximity, lock timers, limited-turn seekers and countermeasures.
let enemies=[],lockTarget=null,lockProgress=0,flareCharges=3,flareReload=0,flareParticles=[],rollSign=1,rollDodged=false,rollRefillAt=0,kills=0,hull=100,invulnerableUntil=0,hitFlash=0,notice='',noticeUntil=0,combatStarted=false;
const initialPlane={...plane};
const freezeWarning=1000, freezeLimit=1300;
let pickup=null,nextPickup=0;
let upsideDownFor=0,cameraRecoveryRoll=0,boomAt=-Infinity;
let frozen=false,frozenAt=0,ice=0,recovering=0;
let pendingFlareBursts=[];
let gunKey=false,gunTouch=false,gunHeat=0,gunJammed=false,gunNext=0,gunTracers=[],missileDanger=false;
let wrecked=false,wave=1,nextWave=0,roundStart=0,lastAlarm=-Infinity,alarm='';
// Fictional arcade loadouts. The airframe shares the same flight coordinate system.
const aircraft={
  raptor:{name:'F-22',cruise:112,boost:205,turn:.79,armor:.75,missiles:6,rearm:7,damage:100,flares:3,gun:'2× VULCAN',gunMounts:[-2.2,2.2],gunDamage:20,heat:.054},
  kestrel:{name:'F-16',model:'falcon',cruise:148,boost:252,turn:1.24,armor:1.25,missiles:2,rearm:4,damage:60,flares:4,gun:'PULSE',gunDamage:14,heat:.038},
  bastion:{name:'F-14',model:'tomcat',cruise:128,boost:226,turn:1,armor:1,missiles:4,rearm:5,damage:100,flares:2,gun:'HEAVY CANNON',gunDamage:34,heat:.085}
};
let loadout=aircraft.raptor;
function showAircraftStats(){
  const jet=aircraft[$('aircraft').value]||aircraft.raptor;
  $('aircraftStats').textContent=jet.gun+' · '+jet.missiles+' MSL · '+jet.flares+' FLARES · BOOST '+Math.round(jet.boost*1.944)+' KT · TURN '+Math.round(jet.turn*100)+'% · HIT DAMAGE '+Math.round(jet.armor*100)+'%';
}
$('aircraft').onchange=showAircraftStats;
showAircraftStats();
function startRound(){
  flightG=1;previousFlightVelocity=null;
  loadout=aircraft[$('aircraft').value]||aircraft.raptor;
  Object.assign(plane,initialPlane,{speed:loadout.cruise});
  slots=Array(loadout.missiles).fill(0);
  $('gun').textContent=loadout.gun;
  upsideDownFor=0;cameraRecoveryRoll=0;boomAt=-Infinity;lastInboundTone=-Infinity;
  pickup=null;nextPickup=clock+8+Math.random()*5;
  gunKey=gunTouch=gunJammed=missileDanger=false;gunHeat=0;gunNext=clock;gunTracers=[];
  Object.assign(mouse,{x:0,y:0,moved:false,held:false});
  enemies=[];missiles=[];effects=[];trails=[];flareParticles=[];pendingFlareBursts=[];slots.fill(0);
  lockTarget=null;lockProgress=0;flareCharges=loadout.flares;flareReload=0;rollRefillAt=0;rollDodged=false;
  kills=0;hull=100;invulnerableUntil=0;hitFlash=0;noticeUntil=0;boost=false;isBoost=false;
  wrecked=false;frozen=false;ice=0;recovering=0;combatStarted=false;wave=1;nextWave=0;alarm='';lastAlarm=-Infinity;
  roundStart=clock;started=true;$('cover').style.display='none';
}
function score(){return kills*100+(wave-1)*250;}
function endRound(reason){
  if(wrecked)return;
  wrecked=true;started=false;hull=0;alarm='';boost=false;mouse.held=false;
  explosion(pos(plane));beep(74,.55);if(audio)gain.gain.value=0;
  $('cover').querySelector('h1').textContent=reason;
  $('cover').querySelector('p').textContent='SCORE '+score()+' · WAVE '+wave+' · KILLS '+kills+' · '+Math.floor(clock-roundStart)+'s';
  $('cover').querySelector('small').textContent='';
  $('progress').style.display='none';
  $('start').textContent='FLY AGAIN';
  $('cover').style.display='grid';
}
function beginWave(){
  const count=Math.min(12,wave+2);
  enemies=Array.from({length:count},(_,i)=>spawnEnemy(i));
  notice='WAVE '+wave+' — '+count+' BANDITS';noticeUntil=clock+3;
}

function pos(a){return [a.x,a.y,a.z]}
function distance(a,b){return Math.hypot(...sub(a,b))}
function segmentDistance(p,a,b){let ab=sub(b,a),t=Math.max(0,Math.min(1,dot(sub(p,a),ab)/Math.max(.001,dot(ab,ab))));return distance(p,add(a,mul(ab,t)))}
const enemyVariants=[
  {label:'LIGHT',model:'falcon',hp:60,speed:124},
  {label:'BANDIT',model:'tomcat',hp:100,speed:105},
  {label:'HEAVY',model:'raptor',hp:230,speed:87}
];
function spawnEnemy(i){const variant=enemyVariants[(i+wave-1)%enemyVariants.length];let a=plane.yaw+((i%5)-2)*.34,range=350+(i%4)*130+Math.floor(i/5)*230,x=plane.x+Math.sin(a)*range,z=plane.z+Math.cos(a)*range;return {id:i,x,y:Math.max(plane.y+40+i*20,height(x,z)+130),z,yaw:a+Math.PI,pitch:0,bank:0,roll:0,speed:Math.min(205,variant.speed+i*3+(wave-1)*9),variant,alive:true,hp:variant.hp,respawnAt:0,lock:0,nextShot:clock+6+i*3};}
function deployFlares(){
  if(!started||frozen||flareCharges<1)return;
  flareCharges--;
  emitFlareBurst(0);
  pendingFlareBursts.push(clock+.26);
  notice='COUNTERMEASURES';noticeUntil=clock+2;
}
function emitFlareBurst(burst){
  const forward=direction(),right=[Math.cos(plane.yaw),0,-Math.sin(plane.yaw)];
  for(const side of [-1,1]){
    for(let i=0;i<7;i++){
      const p=airframePoint([side*3,-1,-8]);
      const spread=side*(26+i*8+burst*4);
      const v=add(add(mul(forward,-30-i*3),mul(right,spread)),[0,i*5-12+burst*8,0]);
      flareParticles.push({p,v,age:0,trail:[],sample:0});
    }
  }
  soundEffect(.47,.34,5900,1050);
}
function explosion(p,type='air'){effects.push({p:[...p],age:0,type});soundEffect(type==='water'?.68:.79,.74,type==='water'?3800:1900,65,p);}
function damageBandit(enemy,damage){
  enemy.hp=Math.max(0,enemy.hp-damage);
  if(enemy.hp>0){soundEffect(.14,.24,2600,400,pos(enemy));notice=loadout.gun+' HIT';noticeUntil=clock+.35;return;}
  destroyBandit(enemy);kills++;
  notice='TARGET DESTROYED';noticeUntil=clock+2;
}
function destroyBandit(enemy){
  enemy.alive=false;enemy.hp=0;enemy.lock=0;
  explosion(pos(enemy));
  if(lockTarget===enemy){lockTarget=null;lockProgress=0;}
}
const vulcanAssistMinDot=Math.cos(22.5*Math.PI/180);
function vulcanAim(){
  const topDown=targetView===0;
  const origin=airframePoint([0,.2,5]);
  const nose=direction(),aircraftPosition=pos(plane);
  const heading=topDown?[Math.sin(plane.yaw),0,Math.cos(plane.yaw)]:nose;
  let nearest=560,hit=null,assistedTarget=null,assistedPoint=null,assistedRange=Infinity;
  for(const enemy of enemies){
    if(!enemy.alive)continue;
    const target=pos(enemy);
    const fromAircraft=sub(target,aircraftPosition);
    const range=Math.hypot(...fromAircraft);
    if(topDown)target[1]=origin[1];
    const offset=sub(target,origin),depth=dot(offset,heading);
    if(depth>0&&range<=200&&range<assistedRange&&dot(fromAircraft,nose)>=range*vulcanAssistMinDot){
      assistedTarget=enemy;assistedPoint=target;assistedRange=range;
    }
    if(depth<=0||depth>=nearest)continue;
    if(distance(target,add(origin,mul(heading,depth)))>12+depth*.032)continue;
    hit=enemy;nearest=depth;
  }
  if(assistedTarget)return {origin,end:assistedPoint,hit:assistedTarget,sight:assistedPoint};
  const end=hit?pos(hit):add(origin,mul(heading,nearest));
  if(topDown)end[1]=origin[1];
  return {origin,end,hit,sight:add(origin,mul(heading,560))};
}
function drawVulcanSight(){
  const ctx=hudTextCtx;
  if(!started||wrecked||frozen)return;
  const {sight,hit}=vulcanAim();
  const aim=project(sight);
  if(!aim)return;
  ctx.save();clipCockpitWindow(ctx);
  ctx.beginPath();
  ctx.arc(aim[0],aim[1],hit?4.5:5.5,0,Math.PI*2);
  ctx.strokeStyle='#a2ffb4';ctx.lineWidth=1;ctx.stroke();
  ctx.restore();
}
function updateVulcan(dt){
  gunTracers=gunTracers.filter(tracer=>tracer.until>clock);
  const firing=!frozen&&(gunKey||gunTouch)&&!gunJammed;
  if(!firing){
    gunHeat=Math.max(0,gunHeat-dt*.25);
    if(gunJammed&&gunHeat<=.24){gunJammed=false;beep(480,.09);}
    return;
  }
  if(clock<gunNext)return;
  gunNext=clock+.085;
  gunHeat=Math.min(1,gunHeat+loadout.heat);
  gunJammed=gunHeat>=1;if(gunJammed)beep(235,.18);
  const {origin,end,hit}=vulcanAim();
  const mounts=loadout.gunMounts;
  for(const mount of mounts??[0]){
    const muzzle=mounts?airframePoint([mount,.2,5]):origin;
    const destination=hit?end:add(end,sub(muzzle,origin));
    gunTracers.push({origin:muzzle,end:destination,start:clock,until:clock+.24});
  }
  if(hit)damageBandit(hit,loadout.gunDamage*(mounts?.length??1));
  soundEffect(.105,.42,loadout.gunDamage>=30?2400:4100,170);
}
function clipCockpitWindow(layer){
  if(targetView!==2)return;
  const w=sceneWidth,h=sceneHeight;
  const edge=h*(.28+.72*.61),rise=12*.72;
  layer.beginPath();
  layer.moveTo(0,0);layer.lineTo(w,0);
  for(const [x,y] of [[1,1],[.82,-1],[.64,0],[.36,0],[.18,-1],[0,1]]){
    layer.lineTo(w*x,edge+rise*y);
  }
  layer.closePath();layer.clip();
}
function drawProjectiles(){
  const ctx=hudTextCtx;
  ctx.save();clipCockpitWindow(ctx);
  for(const m of missiles){
    const p=project(m.p);
    if(!p)continue;
    const tail=project(sub(m.p,mul(m.d,25)));
    ctx.fillStyle=m.enemy?'#ff6457':'#ffc77a';
    ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=2.1;
    if(tail){ctx.beginPath();ctx.moveTo(tail[0],tail[1]);ctx.lineTo(p[0],p[1]);ctx.stroke();}
    ctx.fillRect(p[0]-2.5,p[1]-2.5,5,5);
    ctx.fillStyle='#fff8e5';ctx.fillRect(p[0]-1,p[1]-1,2,2);
  }
  for(const tracer of gunTracers){
    const progress=Math.min(1,(clock-tracer.start)/.24);
    const head=project(mix(tracer.origin,tracer.end,Math.min(1,progress+.16)));
    const tail=project(mix(tracer.origin,tracer.end,Math.max(progress-.085,.025)));
    if(!head||!tail)continue;
    ctx.strokeStyle='rgba(255,175,62,.40)';ctx.lineWidth=1.55;
    ctx.beginPath();ctx.moveTo(tail[0],tail[1]);ctx.lineTo(head[0],head[1]);ctx.stroke();
    ctx.strokeStyle='#fff0ae';ctx.lineWidth=.85;ctx.stroke();
    ctx.fillStyle='#fff4bc';ctx.fillRect(head[0]-.6,head[1]-.6,1.2,1.2);
  }
  ctx.restore();
}
const pickupTypes=[
  {label:'REPAIR +50',color:'#8af4aa',icon:'+',apply(){hull=Math.min(100,hull+50);}},
  {label:'MISSILES REARMED',color:'#ffd180',icon:'M',apply(){slots.fill(clock);}},
  {label:'FLARES RESTOCKED',color:'#efb5ff',icon:'F',apply(){flareCharges=loadout.flares;flareReload=0;}}
];
function updatePickup(){
  if(pickup&&clock>=pickup.expires)pickup=null;
  if(!pickup&&clock>=nextPickup){
    const angle=plane.yaw+(Math.random()-.5)*1.1;
    const range=180+Math.random()*230;
    const x=plane.x+Math.sin(angle)*range;
    const z=plane.z+Math.cos(angle)*range;
    const y=Math.max(height(x,z)+65,Math.min(freezeWarning-80,plane.y+(Math.random()-.5)*65));
    const type=pickupTypes[Math.floor(Math.random()*pickupTypes.length)];
    pickup={p:[x,y,z],type,expires:clock+20};
    nextPickup=clock+23+Math.random()*10;
  }
  if(!pickup||frozen)return;
  const range=targetView===0?Math.hypot(pickup.p[0]-plane.x,pickup.p[2]-plane.z):distance(pickup.p,pos(plane));
  if(range<38){
    pickup.type.apply();
    notice=pickup.type.label;noticeUntil=clock+2.5;
    beep(660,.10);beep(990,.19);pickup=null;
  }
}
function drawPickup(){
  if(!started||!pickup)return;
  const {p,type}=pickup;
  const topDown=targetView===0;
  const screen=project(topDown?[p[0],plane.y,p[2]]:p);
  const range=Math.round(topDown?Math.hypot(p[0]-plane.x,p[2]-plane.z):distance(p,pos(plane)));
  if(!screen||screen[0]<18||screen[0]>sceneWidth-18||screen[1]<28||screen[1]>sceneHeight-28){
    const rel=sub(p,cam.pos);
    const side=dot(rel,cam.r);
    const x=side<0?12:sceneWidth-90;
    text((side<0?'‹ ':'› ')+type.icon+' '+range+' M',x,sceneHeight*.36,type.color,7);
    return;
  }
  const [x,y]=screen;
  const r=7+Math.sin(clock*4)*1.2;
  poly([[x,y-r],[x+r,y],[x,y+r],[x-r,y]],'#122738',type.color);
  text(type.icon,x-2,y+2,type.color,7);
  text(range+' M',x+10,y+2,type.color,7);
}
function aircraftCollide(a,b){
  return segmentDistance([0,0,0],sub(a.start,b.start),sub(pos(a.actor),pos(b.actor)))<14;
}
function combatTick(dt,previousPlayerPosition=pos(plane)){if(!combatStarted){beginWave();combatStarted=true;}
if(enemies.every(e=>!e.alive)){
  if(!nextWave){nextWave=clock+3;notice='WAVE CLEARED';noticeUntil=nextWave;}
  if(clock>=nextWave){wave++;nextWave=0;beginWave();}
}
hitFlash=Math.max(0,hitFlash-dt);if(flareCharges<loadout.flares){flareReload+=dt;if(flareReload>=18){flareCharges++;flareReload=0;}}else flareReload=0;
while(pendingFlareBursts.length&&clock>=pendingFlareBursts[0]){
  pendingFlareBursts.shift();
  emitFlareBurst(1);
}
for(let f of flareParticles){f.age+=dt;if(f.age>=f.sample){f.trail.push(f.p);if(f.trail.length>24)f.trail.shift();f.sample=f.age+.045;}f.v[1]-=dt*7;f.p=add(f.p,mul(f.v,dt));}flareParticles=flareParticles.filter(f=>f.age<4&&!f.spent);
updateVulcan(dt);
updatePickup();
let pp=pos(plane),best=null,bestScore=-1;
const flightPaths=[];
for(let e of enemies){if(!e.alive)continue;
let delta=sub(pp,pos(e)),range=Math.hypot(...delta);if(range>2400){Object.assign(e,spawnEnemy(e.id));delta=sub(pp,pos(e));range=Math.hypot(...delta);}
flightPaths.push({actor:e,start:pos(e)});
// Aim ahead during attack; weave and extend when too close.
let goal=range<200?e.yaw+.85*dt:Math.atan2(delta[0],delta[2])+Math.sin(clock*.37+e.id)*.28;
let err=Math.atan2(Math.sin(goal-e.yaw),Math.cos(goal-e.yaw));let turn=Math.max(-.65,Math.min(.65,err*1.3));e.yaw+=turn*dt;e.bank+=(-turn-e.bank)*dt*3;let targetHeight=Math.max(plane.y+Math.sin(clock*.3+e.id)*75,height(e.x+Math.sin(e.yaw)*180,e.z+Math.cos(e.yaw)*180)+110);e.pitch+=(Math.max(-.35,Math.min(.4,(targetHeight-e.y)*.004))-e.pitch)*dt;let ed=direction(e);e.x+=ed[0]*e.speed*dt;e.y+=ed[1]*e.speed*dt;e.z+=ed[2]*e.speed*dt;e.y=Math.max(e.y,height(e.x,e.z)+50);
delta=sub(pp,pos(e));range=Math.hypot(...delta);let enemyCone=dot(norm(delta),direction(e));if(range<1100&&enemyCone>.7&&clock>invulnerableUntil)e.lock=Math.min(3,e.lock+dt);else e.lock=Math.max(0,e.lock-dt*2);
if(e.lock>=Math.max(.85,2.5-(wave-1)*.23)&&clock>=e.nextShot){missiles.push({p:pos(e),d:direction(e),life:0,enemy:true,speed:Math.min(385,245+(wave-1)*16),target:plane});e.nextShot=clock+Math.max(3,10-(wave-1)*.65)+e.id*.35;e.lock=0;soundEffect(.48,.30,3400,480,pos(e));}
let rel=sub(pos(e),pp),cone=dot(norm(rel),direction());if(range<1300&&cone>(targetView===0?-.15:.45)){let score=cone*2+1-range/1300;if(e===lockTarget)score+=.25;if(score>bestScore){best=e;bestScore=score;}}
}
const playerPath={actor:plane,start:previousPlayerPosition};
for(const path of flightPaths){
  if(!aircraftCollide(playerPath,path))continue;
  destroyBandit(path.actor);
  endRound('MIDAIR COLLISION');
  return;
}
for(let i=0;i<flightPaths.length;i++){
  const a=flightPaths[i];
  if(!a.actor.alive)continue;
  for(let j=i+1;j<flightPaths.length;j++){
    const b=flightPaths[j];
    if(!b.actor.alive||!aircraftCollide(a,b))continue;
    destroyBandit(a.actor);
    destroyBandit(b.actor);
    break;
  }
}
if(best&&!best.alive)best=null;
if(best!==lockTarget){lockTarget=best;lockProgress=0;}if(lockTarget){let before=lockProgress;lockProgress=Math.min(1,lockProgress+dt/0.85);if(before<1&&lockProgress>=1)beep(920,.1);}else lockProgress=0;
if(plane.roll!==0&&!rollDodged&&Math.abs(plane.roll)>1.5){let dodged=false;for(let m of missiles)if(m.enemy&&m.target===plane&&distance(m.p,pp)<230){m.target=null;m.evaded=true;dodged=true;}if(dodged){rollDodged=true;notice='MISSILE EVADED';noticeUntil=clock+2;}}
for(let m of missiles){m.life+=dt;let old=[...m.p];if(m.target&&m.target.alive===false)m.target=null;
if(m.decoy&&(m.decoy.spent||m.decoy.age>=4))m.decoy=null;
if(m.enemy&&!m.decoy&&!m.evaded&&m.target===plane){
  let nearest=550;
  for(const flare of flareParticles){
    const range=distance(flare.p,m.p);
    if(flare.age<3&&range<nearest){m.decoy=flare;nearest=range;}
  }
  if(m.decoy){m.target=null;soundEffect(.22,.19,2900,950,m.p);}
}
let target=m.decoy?m.decoy.p:m.target?pos(m.target):null;
if(target&&distance(target,m.p)>.001){let desired=norm(sub(target,m.p));m.d=norm(mix(m.d,desired,Math.min(.12,dt*(m.decoy?8:m.enemy?1.8:3.4))));}
m.p=add(m.p,mul(m.d,dt*m.speed));if(Math.floor(m.life*22)!==Math.floor((m.life-dt)*22))effects.push({p:[...m.p],age:0,type:'trail'});
if(m.decoy&&segmentDistance(m.decoy.p,old,m.p)<13){m.decoy.spent=true;explosion(m.p);m.life=99;continue;}
if(m.enemy){if(segmentDistance(pp,old,m.p)<13){if(clock>invulnerableUntil){hull=Math.max(0,hull-Math.round(20*loadout.armor));hitFlash=.65;invulnerableUntil=clock+2;notice='HIT — HULL '+hull+'%';noticeUntil=clock+3;if(hull<=0){endRound('JET DESTROYED');return;}}explosion(m.p);m.life=99;}}
else {for(let e of enemies)if(e.alive&&segmentDistance(pos(e),old,m.p)<18){damageBandit(e,loadout.damage);m.life=99;break;}}
if(m.life<90&&(m.p[1]<height(m.p[0],m.p[2])+2||m.life>11)){explosion([m.p[0],height(m.p[0],m.p[2])+5,m.p[2]],height(m.p[0],m.p[2])<1?'water':'blast');m.life=99;}}
missiles=missiles.filter(m=>m.life<12);
missileDanger=missiles.some(m=>{
  if(!m.enemy||m.decoy||m.evaded||m.target!==plane)return false;
  const relativeVelocity=sub(mul(m.d,m.speed),mul(direction(),plane.speed));
  const offset=sub(pp,m.p), closing=dot(offset,relativeVelocity);
  return closing>0&&distance(m.p,pp)<Math.max(120,Math.hypot(...relativeVelocity)*1.15);
});
if(missileDanger&&clock-lastInboundTone>.27){beep(1130,.10);lastInboundTone=clock;}
if(effects.length>750)effects.splice(0,effects.length-750);
}
function combatDraw(){let w=sceneWidth,h=sceneHeight,pp=pos(plane);for(let e of enemies){if(!e.alive)continue;let p=project(targetView===0?[e.x,plane.y,e.z]:pos(e)),isLock=e===lockTarget&&lockProgress>=1;let rel=sub(pos(e),cam.pos),depth=dot(rel,cam.f),sx=dot(rel,cam.r),sy=-dot(rel,cam.u);let visible=p&&p[0]>12&&p[0]<w-12&&p[1]>45&&p[1]<h-75;let x,y;if(visible){x=p[0];y=p[1];hudTextCtx.strokeStyle=isLock?'#a2ffb4':'#ec8a79';const acquisition=e===lockTarget?Math.max(0,Math.min(1,lockProgress)):0;
let r=9-3*acquisition*acquisition;
hudTextCtx.lineWidth=isLock?1.3:1;
hudTextCtx.strokeRect(x-r,y-r,r*2,r*2);hudTextCtx.lineWidth=1;if(e.variant&&e.hp<e.variant.hp){hudTextCtx.fillStyle='#3b272c';hudTextCtx.fillRect(x-8,y-r-4,16,2);hudTextCtx.fillStyle='#ff987c';hudTextCtx.fillRect(x-8,y-r-4,16*e.hp/e.variant.hp,2);}text((isLock?'LOCK ':'')+(e.variant?.label||'BANDIT')+' '+Math.round(distance(pos(e),pp))+' M',x+13,y-3,isLock?'#a2ffb4':'#ffab91',6);if(e===lockTarget&&!isLock){hudTextCtx.fillStyle='#efb27d';hudTextCtx.fillRect(x-8,y+12,16*lockProgress,2);}}else{let vx=sx,vy=sy;if(depth<0){vx=sx;vy=Math.abs(sy)+100;}let len=Math.max(1,Math.hypot(vx,vy));vx/=len;vy/=len;let t=Math.min((w/2-18)/Math.max(.01,Math.abs(vx)),(h/2-65)/Math.max(.01,Math.abs(vy)));x=w/2+vx*t;y=h/2+vy*t;poly([[x+vx*5,y+vy*5],[x-vx*3-vy*3,y-vy*3+vx*3],[x-vx*3+vy*3,y-vy*3-vx*3]],isLock?'#a2ffb4':'#dc7c6a',null,hudTextCtx);}}
hudTextCtx.save();clipCockpitWindow(hudTextCtx);
for(const m of missiles){
  if(!m.enemy)continue;
  const p=project(m.p),offset=sub(m.p,cam.pos);
  let dx=dot(offset,cam.r),dy=-dot(offset,cam.u);
  if(dot(offset,cam.f)<0)dy=Math.abs(dy)+1;
  if(Math.hypot(dx,dy)<.01)dy=1;
  const bottom=targetView===2?h*.666:h-24;
  const scale=Math.min((w/2-15)/Math.max(.01,Math.abs(dx)),(dy>=0?bottom-h/2:h/2-24)/Math.max(.01,Math.abs(dy)));
  const visible=p&&p[0]>15&&p[0]<w-15&&p[1]>24&&p[1]<bottom;
  const x=visible?p[0]:w/2+dx*scale,y=visible?p[1]:h/2+dy*scale;
  poly([[x,y-6],[x+6,y],[x,y+6],[x-6,y]],'#391e2a','#ff7869',hudTextCtx);
  text('!',x-2,y+2,'#ffe1c0',7);
}
hudTextCtx.restore();
let incoming=missiles.filter(m=>m.enemy&&m.target===plane&&!m.decoy),locking=enemies.some(e=>e.alive&&e.lock>.5);if(incoming.length||locking){text(incoming.length?'MISSILE INBOUND — C / ROLL':'ENEMY RADAR LOCK',w/2-82,49,Math.sin(clock*12)>0?'#ff8372':'#ffdfad',8);}
if(lockTarget)text(lockProgress>=1?'TARGET LOCKED — FIRE':'ACQUIRING '+Math.round(lockProgress*100)+'%',w/2-55,h*.65,'#a2ffb4',7);
if(clock<noticeUntil)text(notice,w/2-notice.length*2,h*.7,'#ffdb9e',7);if(hitFlash>0){ctx.fillStyle='rgba(230,67,48,'+hitFlash*.35+')';ctx.fillRect(0,0,w,h);}
}
function drawBoost(){
  const age=clock-boomAt;
  if(!started||wrecked)return;
  const center=project(pos(plane))||[sceneWidth/2,sceneHeight*.5];
  ctx.save();
  if(age>=0&&age<.7){
    for(let i=0;i<2;i++){
      const t=age-i*.105;
      if(t<0||t>.59)continue;
      const radius=8+t*sceneHeight*.91;
      ctx.globalAlpha=(1-t/.59)*(i?.31:.68);
      ctx.strokeStyle=i?'#ffcc90':'#e5fbff';ctx.lineWidth=i?1:2;
      ctx.beginPath();ctx.ellipse(center[0],center[1],radius,radius*.57,0,0,Math.PI*2);ctx.stroke();
    }
  }
  if(isBoost&&targetView!==0){
    const w=sceneWidth,h=sceneHeight;
    ctx.strokeStyle='#fff1d0';ctx.lineWidth=.8;
    for(let i=0;i<18;i++){
      const angle=i*2.39996,progress=(clock*1.8+i*.618)%1;
      const dx=Math.cos(angle)*w*.53,dy=Math.sin(angle)*h*.55;
      ctx.globalAlpha=Math.sin(progress*Math.PI)*.24;
      const radius=.67+progress*.42;
      ctx.beginPath();ctx.moveTo(w/2+dx*radius,h/2+dy*radius);
      ctx.lineTo(w/2+dx*(radius+.11),h/2+dy*(radius+.11));ctx.stroke();
    }
  }
  ctx.restore();
}
const armamentIcons={
  missile:[[3,14],[3,12],[1,12],[3,9],[3,4],[4,0],[5,4],[5,9],[7,12],[5,12],[5,14]],
  flare:[[4,0],[5,3],[8,4],[5,5],[4,8],[3,5],[0,4],[3,3]],
  gun:[[0,1],[4,1],[4,2],[10,2],[10,1],[14,1],[14,7],[10,7],[10,6],[4,6],[4,7],[0,7]]
};
function drawArmamentIcon(type,x,y,ready=true){
  const c=hudTextCtx, points=armamentIcons[type];
  c.save();
  c.globalAlpha=ready?1:.38;
  c.beginPath();
  c.moveTo(x+points[0][0],y+points[0][1]);
  for(const [dx,dy] of points.slice(1))c.lineTo(x+dx,y+dy);
  c.closePath();
  if(ready)c.fill();
  else c.stroke();
  if(type==='gun'){
    c.fillStyle='#18222d';
    c.fillRect(x+4,y+3,6,.6);
    c.fillRect(x+4,y+4.5,6,.6);
  }
  c.restore();
}
function drawArmamentHud(x,bottom,width){
  const c=hudTextCtx,green='#a2ffb4';
  c.save();
  c.fillStyle=green;
  c.strokeStyle=green;
  c.lineWidth=.65;
  const spacing=11;
  slots.forEach((readyAt,i)=>drawArmamentIcon('missile',x+i*spacing,bottom-37,readyAt<=clock));
  for(let i=0;i<loadout.flares;i++)drawArmamentIcon('flare',x+i*11,bottom-22,i<flareCharges);
  if(flareCharges<loadout.flares)text(Math.ceil(18-flareReload)+'s',x+48,bottom-15,green,6);
  drawArmamentIcon('gun',x,bottom-11);
  text(gunJammed?'COOLING':loadout.gun+' '+Math.round(gunHeat*100)+'%',x+17,bottom-5,gunJammed?'#ff7866':green,6);
  c.strokeStyle='#a2ffb466';
  c.strokeRect(x,bottom-3,width,2);
  c.fillStyle=gunJammed?'#ff7866':green;
  c.fillRect(x,bottom-3,width*gunHeat,2);
  c.restore();
}
function drawRoundHud(){
  if(!started)return;
  const w=sceneWidth,h=sceneHeight,x=12,bar=82;
  const y=targetView===2?h*.65:h-62;
  const hullColor=hull<=20?'#ff7770':hull<=40?'#ffc173':'#a2ffb4';
  text('HULL '+hull+'%',x,y-4,hullColor,7);
  hudTextCtx.save();
  hudTextCtx.strokeStyle=hullColor;
  hudTextCtx.lineWidth=.65;
  hudTextCtx.strokeRect(x,y,bar,3);
  hudTextCtx.fillStyle=hullColor;
  hudTextCtx.fillRect(x,y,bar*hull/100,3);
  hudTextCtx.restore();
  text('WAVE '+wave+'   SCORE '+score(),12,48,'#a2ffb4',7);
  drawArmamentHud(x,y-16,bar);
  const warning=missileDanger?'MISSILE IMMINENT':alarm;
  if(!warning)return;
  const pulse=Math.sin(clock*12)>0;
  ctx.strokeStyle=pulse?'#ff4b4b':'#a8263a';ctx.lineWidth=pulse?3:1;
  ctx.strokeRect(2,2,w-4,h-4);ctx.lineWidth=1;
  const width=warning.length*5+16;
  ctx.fillStyle='#34151de5';ctx.fillRect((w-width)/2,54,width,14);
  text(warning,(w-width)/2+8,64,pulse?'#ff6a63':'#ffd3bc',8);
}
let previous=0,slow=0;function frame(t){requestAnimationFrame(frame);if(!ready)return;let dt=Math.min(.04,(t-previous)/1000||.016);if(previous)frameMS=frameMS*.96+Math.min(100,t-previous)*.04;previous=t;if(started)tick(dt);else{clock+=dt;if(wrecked){for(const effect of effects)effect.age+=dt;effects=effects.filter(effect=>effect.age<2);}}transition=Math.min(1,transition+dt);let next=makeCam(targetView);if(oldCam&&transition<1){let a=transition*transition*(3-2*transition);cam={pos:mix(oldCam.pos,next.pos,a),f:norm(mix(oldCam.f,next.f,a)),r:norm(mix(oldCam.r,next.r,a)),u:norm(mix(oldCam.u,next.u,a))}}else cam=next;updateAmbience();slow+=dt;
const density=Math.min(2,window.devicePixelRatio||1);
const aspect=innerWidth/Math.max(1,innerHeight);
render.resize(innerWidth,innerHeight,frameMS,dt);
sceneHeight=Math.max(340,340/aspect);sceneWidth=sceneHeight*aspect;
const overlayWidth=Math.max(1,Math.round(innerWidth*density));
const overlayHeight=Math.max(1,Math.round(innerHeight*density));
if(c.width!==overlayWidth||c.height!==overlayHeight){c.width=overlayWidth;c.height=overlayHeight;}
ctx.setTransform(overlayWidth/sceneWidth,0,0,overlayHeight/sceneHeight,0,0);
render.draw({cam,plane,enemies,loadout,slots,clock,targetView,transition,wrecked,ice,isBoost,missiles,effects,trails,flareParticles,gunTracers,missileMount,airframePoint,tomcatTip});
draw()}requestAnimationFrame(frame);
window.patrolTest={step:(seconds)=>{for(let i=0;i<seconds*60;i++){mouse.x=Math.sin(i*.01);mouse.y=Math.sin(i*.007)*.6;mouse.moved=true;tick(1/60);if(i%130===0)fire()}return {plane,missiles:missiles.length,effects:effects.length}},view:n=>{targetView=n;transition=1},fire,state:()=>({plane,ready,started,view:targetView,loadout:loadout.name,kills,wave,hull,flareCharges,slots:[...slots],gunHeat,graphics:render.info()})};
