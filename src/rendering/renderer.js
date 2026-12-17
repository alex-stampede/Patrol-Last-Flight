import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {profiles,initialProfile} from './profiles.js';
import {makeWorld,sun} from './world.js';
import {AircraftVisuals} from './aircraft.js';
import {Effects} from './effects.js';
export class FlightRenderer{
 constructor(canvas,select){this.renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});this.renderer.setPixelRatio(1);this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;this.renderer.outputColorSpace=T.SRGBColorSpace;
 this.scene=new T.Scene();this.scene.fog=new T.FogExp2(0xa89183,.00014);this.camera=new T.PerspectiveCamera(T.MathUtils.radToDeg(2*Math.atan(.72)),1,.5,21000);this.scene.add(new T.HemisphereLight(0xb9d9ff,0x7a5641,2));const key=new T.DirectionalLight(0xffd4a3,3.6);key.position.copy(sun).multiplyScalar(1000);this.scene.add(key);const fill=new T.DirectionalLight(0x8caee4,.8);fill.position.set(100,300,-500);this.scene.add(fill);
 const envData=new Float32Array(128*64*4);for(let y=0;y<64;y++)for(let x=0;x<128;x++){const h=Math.cos(y/64*Math.PI),i=(y*128+x)*4;envData[i]=h>0?.38+.26*(1-h):.17;envData[i+1]=h>0?.49+.09*(1-h):.13;envData[i+2]=h>0?.69-.19*(1-h):.1;envData[i+3]=1;}const env=new T.DataTexture(envData,128,64,T.RGBAFormat,T.FloatType);env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true;const pmrem=new T.PMREMGenerator(this.renderer);this.environment=pmrem.fromEquirectangular(env);this.scene.environment=this.environment.texture;this.scene.environmentIntensity=.85;env.dispose();pmrem.dispose();
 this.aircraft=new AircraftVisuals(this.scene);this.effects=new Effects(this.scene);
 this.composer=new EffectComposer(this.renderer);this.composer.addPass(new RenderPass(this.scene,this.camera));this.bloom=new UnrealBloomPass(new T.Vector2(320,180),.48,.5,.8);this.composer.addPass(this.bloom);this.composer.addPass(new OutputPass());
 this.profileName=initialProfile();select.value=this.profileName;this.profile=profiles[this.profileName];this.scale=1;this.timer=0;select.onchange=()=>this.changeProfile(select.value);
 this.basis=new T.Matrix4();
 }
 setTerrain(map,n){this.map=map;this.n=n;this.world=makeWorld(this.scene,map,n,this.profile)}
 changeProfile(name){if(!profiles[name])return;this.profileName=name;this.profile=profiles[name];this.scale=1;this.width=0;if(this.world){this.world.dispose();this.world=makeWorld(this.scene,this.map,this.n,this.profile)}}
 resize(w,h,ms,dt){this.timer+=dt;if(this.timer>2){this.timer=0;if(ms>24)this.scale=Math.max(.55,this.scale*.85);else if(ms<17.5)this.scale=Math.min(1,this.scale*1.08)}
 const ratio=Math.min(devicePixelRatio||1,this.profile.maxDpr,this.profile.maxHeight/h,2560/w)*this.scale;const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
 if(width!==this.width||height!==this.height){this.width=width;this.height=height;this.renderer.setSize(width,height,false);if(this.profile.bloom)this.composer.setSize(width,height);this.camera.aspect=w/h;this.camera.updateProjectionMatrix()}
 }
 draw(s){const v=p=>new T.Vector3(-p[0],p[1],p[2]);this.camera.position.copy(v(s.cam.pos));const forward=v(s.cam.f).normalize(),up=v(s.cam.u).normalize(),right=new T.Vector3().crossVectors(forward,up).normalize();up.crossVectors(right,forward).normalize();this.basis.makeBasis(right,up,forward.negate());this.camera.quaternion.setFromRotationMatrix(this.basis).normalize();this.camera.updateMatrixWorld();this.world?.update(this.camera,s.clock);this.aircraft.update(s);this.effects.update(s,this.profile.particles);if(this.profile.bloom)this.composer.render();else this.renderer.render(this.scene,this.camera)}
 info(){return {profile:this.profileName,width:this.width,height:this.height,drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,scale:this.scale,webgl2:true}}
}
