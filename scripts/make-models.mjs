// Original procedural airframe meshes converted to uncompressed GLB; no third-party artwork.
import fs from 'node:fs';
import {airframeGeometry} from '../src/rendering/aircraft.js';
for(const name of ['raptor','falcon','tomcat']){
 const g=airframeGeometry(name);g.computeBoundingBox();
 const parts=['position','normal','color'].map(k=>Buffer.from(g.attributes[k].array.buffer));
 const offsets=[0,parts[0].length,parts[0].length+parts[1].length];const bin=Buffer.concat(parts);
 const json={asset:{version:'2.0',generator:'Patrol original procedural airframe'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},material:0}]}],materials:[{name:'Aircraft PBR',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:.52,roughnessFactor:.38}}],buffers:[{byteLength:bin.length}],bufferViews:parts.map((p,i)=>({buffer:0,byteOffset:offsets[i],byteLength:p.length,target:34962})),accessors:parts.map((p,i)=>({bufferView:i,componentType:5126,count:p.length/12,type:'VEC3',...(i===0?{min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()}: {})}))};
 const j=Buffer.from(JSON.stringify(json));const padded=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const h=Buffer.alloc(12);h.writeUInt32LE(0x46546c67);h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+padded.length+8+bin.length,8);const chunk=(b,t)=>{const k=Buffer.alloc(8);k.writeUInt32LE(b.length);k.writeUInt32LE(t,4);return Buffer.concat([k,b])};
 fs.writeFileSync('public/assets/models/'+name+'.glb',Buffer.concat([h,chunk(padded,0x4e4f534a),chunk(bin,0x004e4942)]));
}
