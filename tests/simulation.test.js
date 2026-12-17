import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {airframeGeometry} from '../src/rendering/aircraft.js';
import {rawHeight} from '../src/rendering/world.js';
import {profiles} from '../src/rendering/profiles.js';
function harness(){
 const noop=()=>{};const ctx=new Proxy({getTransform:()=>({a:1,b:0,c:0,d:1,e:0,f:0})},{get:(o,k)=>o[k]??noop});
 const elements=new Map(),handlers={};
 const element=id=>{if(!elements.has(id))elements.set(id,{value:id==='aircraft'?'raptor':'',style:{},getContext:()=>ctx,width:960,height:540,querySelector:()=>element('child'),setAttribute:noop,closest:()=>null});return elements.get(id)};
 let raf;const sandbox={console,Math,performance:{now:()=>0},document:{getElementById:element,querySelector:()=>element('detail')},window:{devicePixelRatio:1},innerWidth:960,innerHeight:540,addEventListener:(name,fn)=>handlers[name]=fn,requestAnimationFrame:fn=>raf=fn,URL,Worker:class{postMessage(){}terminate(){}},FlightRenderer:class{setTerrain(){} resize(){}draw(s){sandbox.lastFrame=s}info(){return {webgl2:true}}}};
 const source=readFileSync(new URL('../src/core/game.js',import.meta.url),'utf8').replace(/^import .*?;\n/,'').replace('import.meta.url','"file:///game.js"');
 vm.runInNewContext(source+'\nmap=new Float32Array(N*N).fill(.17);ready=true;sound=false;musicEnabled=false;globalThis.sim={startRound,tick,fire,roll,deployFlares,cycle,damageBandit,endRound,makeCam,project,get enemies(){return enemies},get missiles(){return missiles},get flareParticles(){return flareParticles},get plane(){return plane},get gunTracers(){return gunTracers},get clock(){return clock},get boost(){return isBoost},set boost(v){boost=v},set gun(v){gunKey=v},get state(){return window.patrolTest.state()},get pickup(){return pickup}};',sandbox);
 return {s:sandbox.sim,element,frame:t=>raf(t),handlers};
}
test('three original aircraft, flight and original combat controls',()=>{
 for(const [id,name,ammo,flares] of [['raptor','F-22',6,3],['kestrel','F-16',2,4],['bastion','F-14',4,2]]){
  const {s,element,frame}=harness();element('aircraft').value=id;s.startRound();assert.equal(s.state.loadout,name);assert.equal(s.state.slots.length,ammo);
  const old=s.plane.x;s.tick(1/60);assert.notEqual(s.plane.x,old);assert.equal(s.enemies.length,3);
  s.fire();assert.equal(s.state.slots.filter(x=>x>s.clock).length,1);assert.ok(s.missiles.length);
  s.deployFlares();assert.equal(s.state.flareCharges,flares-1);assert.equal(s.flareParticles.length,14);
  for(let i=0;i<18;i++)s.tick(1/60);assert.ok(s.flareParticles.length>=28);
  s.roll();assert.notEqual(s.plane.roll,0);assert.equal(s.state.flareCharges,flares);
  s.boost=true;const speed=s.plane.speed;for(let i=0;i<12;i++)s.tick(1/60);assert.ok(s.plane.speed>speed);assert.equal(s.boost,true);
  s.gun=true;for(let i=0;i<12;i++)s.tick(1/60);assert.ok(s.state.gunHeat>0);
  frame(16);s.cycle();frame(32);s.cycle();frame(48);assert.equal(s.state.view,0);assert.ok(Number.isFinite(s.plane.x));
  const target=s.enemies[0];s.damageBandit(target,1000);assert.equal(s.state.kills,1);s.endRound('TEST');assert.equal(s.state.started,false);s.startRound();assert.equal(s.state.hull,100);
 }
});
test('GLB models parse as PBR meshes and Tomcat geometry sweeps',async()=>{
 for(const name of ['raptor','falcon','tomcat']){
  const b=readFileSync(new URL('../public/assets/models/'+name+'.glb',import.meta.url));const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');let meshes=0;
  gltf.scene.traverse(o=>{if(o.isMesh){meshes++;assert.ok(o.material.isMeshStandardMaterial);assert.ok(o.geometry.attributes.position.count>100)}});assert.equal(meshes,1)
 }
 const a=airframeGeometry('tomcat',0),b=airframeGeometry('tomcat',1);assert.notDeepEqual(a.attributes.position.array,b.attributes.position.array);a.dispose();b.dispose();
});
test('terrain repeats on original 8192 m grid; quality caps monotonic',()=>{const a=new Float32Array([.1,.3,.5,.8]);assert.equal(rawHeight(a,2,11,15),rawHeight(a,2,8203,8207));assert.ok(profiles.low.grid<profiles.high.grid&&profiles.high.grid<profiles.ultra.grid);assert.equal(profiles.low.bloom,false)});
