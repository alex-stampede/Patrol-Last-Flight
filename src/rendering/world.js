import * as T from 'three';
const SIZE=8192;
export const sun=new T.Vector3(-.6,.18,.8).normalize();
export function rawHeight(map,n,x,z){
 const ix=((Math.floor(x/SIZE*n)%n)+n)%n,iz=((Math.floor(z/SIZE*n)%n)+n)%n;
 return map[iz*n+ix]*1100-230;
}
const rand=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
export function makeWorld(scene,map,n,profile){
 const root=new T.Group();scene.add(root);
 const terrain=new T.PlaneGeometry(SIZE,SIZE,profile.grid,profile.grid);terrain.rotateX(-Math.PI/2);
 const p=terrain.attributes.position;const cols=[];const color=new T.Color();
 for(let i=0;i<p.count;i++){
  const x=-p.getX(i)+SIZE/2,z=p.getZ(i)+SIZE/2,h=rawHeight(map,n,x,z);
  p.setY(i,h);
  const blend=.5+.24*Math.sin(x*.009+Math.sin(z*.016))+.22*Math.sin(z*.012+x*.004);
  color.set(h<8?0xc5ad80:h>200?0x686b68:blend>.57?0x6c7953:0x877953);
  color.multiplyScalar(.85+rand(i)*.24);cols.push(color.r,color.g,color.b);
 }
 terrain.setAttribute('color',new T.Float32BufferAttribute(cols,3));terrain.computeVertexNormals();
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.94});
 const lands=[];
 for(let ix=-1;ix<=1;ix++)for(let iz=-1;iz<=1;iz++){const mesh=new T.Mesh(terrain,material);root.add(mesh);lands.push({mesh,ix,iz})}
 const water=new T.Mesh(new T.PlaneGeometry(SIZE*3,SIZE*3),new T.ShaderMaterial({
  uniforms:{uTime:{value:0},uSun:{value:sun},uEye:{value:new T.Vector3()}},
  vertexShader:'varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
  fragmentShader:`varying vec3 vP;uniform float uTime;uniform vec3 uSun,uEye;
  void main(){vec3 v=normalize(uEye-vP);float x=vP.x,z=vP.z,t=uTime;
  vec3 n=normalize(vec3(.085*sin(x*.105+z*.027+t*1.5)+.04*cos(z*.22-t),1.,.075*sin(z*.09-x*.02-t*1.3)));
  float f=pow(1.-max(dot(n,v),0.),5.);float g=pow(max(dot(reflect(-uSun,n),v),0.),65.);
  vec3 c=mix(vec3(.018,.105,.17),vec3(.61,.42,.34),f*.65)+g*vec3(1.8,.96,.37);
  float fog=1.-exp(-length(uEye-vP)*.000155);c=mix(c,vec3(.64,.43,.37),fog*.88);
  gl_FragColor=vec4(c,1.); #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`.replace('; #include',';\n#include')
 }));
 water.rotation.x=-Math.PI/2;water.position.y=0;root.add(water);
 const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{uSun:{value:sun}},vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 vD;uniform vec3 uSun;void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 c=mix(vec3(.81,.43,.29),vec3(.105,.19,.35),pow(y,.52));float a=max(dot(d,uSun),0.);c+=vec3(.65,.29,.09)*pow(a,12.)+vec3(8.,4.,1.2)*smoothstep(.9991,.9997,a);gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const sky=new T.Mesh(new T.SphereGeometry(19000,32,16),skyMat);sky.frustumCulled=false;sky.renderOrder=-10;root.add(sky);
 const ct=document.createElement('canvas');ct.width=ct.height=128;const cx=ct.getContext('2d');
 for(let i=0;i<30;i++){const x=64+(rand(i+5)-.5)*76,y=64+(rand(i+75)-.5)*42,r=18+rand(i+33)*23;const gr=cx.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(255,240,225,.28)');gr.addColorStop(.55,'rgba(255,222,199,.18)');gr.addColorStop(1,'rgba(255,220,204,0)');cx.fillStyle=gr;cx.fillRect(0,0,128,128)}
 const tex=new T.CanvasTexture(ct);tex.colorSpace=T.SRGBColorSpace;
 const clouds=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:.78,side:T.DoubleSide}),profile.clouds);clouds.frustumCulled=false;root.add(clouds);
 const obj=new T.Object3D();
 return {update(cam,clock){
  const x=Math.floor((-cam.position.x)/SIZE),z=Math.floor(cam.position.z/SIZE);
  for(const l of lands)l.mesh.position.set(-(x+l.ix+.5)*SIZE,0,(z+l.iz+.5)*SIZE);
  water.position.x=-(x+.5)*SIZE;water.position.z=(z+.5)*SIZE;
  water.material.uniforms.uTime.value=clock;water.material.uniforms.uEye.value.copy(cam.position);sky.position.copy(cam.position);
  const cx=Math.floor(cam.position.x/600),cz=Math.floor(cam.position.z/600);
  const count=Math.ceil(Math.sqrt(profile.clouds));
  for(let i=0;i<profile.clouds;i++){const a=cx+i%count-Math.floor(count/2),b=cz+Math.floor(i/count)-Math.floor(count/2),s=a*173+b*971;
    obj.position.set(a*600+rand(s)*470,330+rand(s+1)*300,b*600+rand(s+2)*470);
    obj.quaternion.copy(cam.quaternion);obj.scale.set(520+rand(s+3)*600,210+rand(s+4)*240,1);obj.updateMatrix();clouds.setMatrixAt(i,obj.matrix)}
  clouds.instanceMatrix.needsUpdate=true;
 },dispose(){scene.remove(root);terrain.dispose();material.dispose();water.geometry.dispose();water.material.dispose();sky.geometry.dispose();skyMat.dispose();clouds.geometry.dispose();clouds.material.dispose();tex.dispose()}};
}
