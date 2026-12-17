import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {drawAlternateAirframe} from './airframe-geometry.js';
const shades={pale:[194,202,211],mid:[139,156,176],edge:[94,113,137],dark:[37,48,64]};
export function airframeGeometry(model,sweep=0){
 const v=[],colors=[]; const col=new T.Color();
 drawAlternateAirframe((points,rgb)=>{col.setRGB(...rgb.map(x=>x/255),T.SRGBColorSpace);for(let i=1;i<points.length-1;i++)for(const [x,y,z] of [points[0],points[i],points[i+1]]){v.push(-x,y,z);colors.push(col.r,col.g,col.b)}},model,shades,{},sweep);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}
export const airframeMaterial=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.52,side:T.DoubleSide});
export class AircraftVisuals{
 constructor(scene){this.scene=scene;this.actors=new Map();this.geometries=new Map();this.assets=new Map();this.loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  this.missileGeo=new T.CylinderGeometry(.2,.27,3.6,6);this.missileGeo.rotateX(Math.PI/2);this.missileMat=new T.MeshStandardMaterial({color:0xc8d3d3,metalness:.6,roughness:.35});
  this.flameGeo=new T.ConeGeometry(1,1,12);this.flameGeo.rotateX(-Math.PI/2);this.flameMat=new T.MeshBasicMaterial({color:new T.Color(3.1,1.05,.36),transparent:true,opacity:.91});this.coreMat=new T.MeshBasicMaterial({color:new T.Color(4,3,1.4)});
  for(const model of ['raptor','falcon']) this.loader.load(import.meta.env.BASE_URL+'assets/models/'+model+'.glb',g=>{this.assets.set(model,g.scene)},undefined,()=>{});
 }
 geometry(model,sweep){const key=model+':'+Math.round(sweep*12);if(!this.geometries.has(key))this.geometries.set(key,airframeGeometry(model,Math.round(sweep*12)/12));return this.geometries.get(key)}
 create(actor){const root=new T.Group(),body=new T.Mesh(this.geometry('raptor',0),airframeMaterial());root.add(body);const jets=[];for(let i=0;i<2;i++){const outer=new T.Mesh(this.flameGeo,this.flameMat),core=new T.Mesh(this.flameGeo,this.coreMat);root.add(outer,core);jets.push({outer,core})}
  const hardpoints=Array.from({length:6},()=>{const m=new T.Mesh(this.missileGeo,this.missileMat);root.add(m);return m});
  this.scene.add(root);const o={root,body,jets,hardpoints,asset:null,model:null};this.actors.set(actor,o);return o;
 }
 update(s){
  const all=[s.plane,...s.enemies.filter(e=>e.alive)];const active=new Set(all);const mat=new T.Matrix4();
  for(const [actor,o] of this.actors)if(!active.has(actor)){this.scene.remove(o.root);o.body.material.dispose();o.asset?.traverse(n=>{if(n.isMesh)n.material.dispose()});this.actors.delete(actor)}
  for(const actor of all){
   const player=actor===s.plane,model=player?s.loadout.model||'raptor':actor.variant?.model||'raptor';const o=this.actors.get(actor)||this.create(actor);
   const scale=model==='raptor'?1.24:1;let sweep=model==='tomcat'?Math.max(0,Math.min(1,(actor.speed-128)/98)):0;
   const pos=s.airframePoint([0,0,0],actor),basis=(p)=>{let v=s.airframePoint(p,actor);return new T.Vector3(-(v[0]-pos[0]),v[1]-pos[1],v[2]-pos[2]).normalize()};
   mat.makeBasis(basis([-1,0,0]),basis([0,1,0]),basis([0,0,1]));o.root.quaternion.setFromRotationMatrix(mat);o.root.position.set(-pos[0],pos[1],pos[2]);o.root.scale.setScalar(scale);
   o.root.visible=!(player&&(s.wrecked||s.targetView===2&&s.transition>.75));
   if(o.model!==model){if(o.asset){o.asset.traverse(n=>{if(n.isMesh)n.material.dispose()});o.root.remove(o.asset);o.asset=null}o.model=model;}
   const asset=this.assets.get(model);
   if(asset&&model!=='tomcat'&&!o.asset){o.asset=asset.clone(true);o.asset.traverse(n=>{if(n.isMesh)n.material=n.material.clone()});o.root.add(o.asset)}
   o.body.visible=!o.asset;o.body.geometry=this.geometry(model,sweep);
   o.body.material.color.set(player?new T.Color(1,1,1).lerp(new T.Color(.64,.86,1),s.ice):0xb6a7a3);o.asset?.traverse(n=>{if(n.isMesh)n.material.color.copy(o.body.material.color)});
   for(let i=0;i<2;i++){const {outer,core}=o.jets[i];outer.visible=core.visible=player&&s.isBoost&&(model!=='falcon'||i===0);
    const x=model==='falcon'?0:(i===0?-1:1)*(model==='tomcat'?3.08:1.65),z=model==='tomcat'?-11:-10.4,len=10+Math.sin(s.clock*60+i)*1.4;
    outer.position.set(x,-.12,z-len/2);outer.scale.set(1.05,1.05,len);core.position.set(x,-.12,z-len*.23);core.scale.set(.52,.52,len*.47);
   }
   o.hardpoints.forEach((m,i)=>{m.visible=player&&i<s.slots.length&&s.slots[i]<=s.clock;if(m.visible){const [x,y,z]=s.missileMount(i);m.position.set(-x,y,z)}})
  }
 }
}
