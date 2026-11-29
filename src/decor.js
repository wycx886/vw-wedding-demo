import * as T from 'three';
import {hydrangea,eucalyptus,flowerSpike} from './botany.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const tau=2*Math.PI, V=(x,y,z)=>new T.Vector3(x,y,z);
const ball=new T.SphereGeometry(1,10,8),rod=new T.CylinderGeometry(1,1,1,7);
const ring=new T.TorusGeometry(1,.064,7,44);
function petalShape(){
 const vertices=[],indices=[];
 for(let j=0;j<=5;j++)for(let i=0;i<=6;i++){
  const t=j/5,u=i/3-1,w=Math.sin(Math.PI*(.04+.93*t))**.65;
  vertices.push(u*w*.53,.55*t+.28*t*t+.19*u*u*w, t-.05);
  if(i&&j){const k=j*7+i;indices.push(k-8,k-7,k,k-8,k,k-1)}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
const petal=petalShape(),q=new T.Quaternion();
function matrix(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
 return new T.Matrix4().compose(V(x,y,z),q.setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),V(sx,sy,sz));
}
const clusters=[hydrangea(.1),hydrangea(2.3)],branches=[eucalyptus(.42),eucalyptus(1.75)];
// Rose petals wrap around a compact heart and roll outward along the rim.
function gardenRose(phase,opening,ranunculus=false){
 const positions=[],colors=[],uv=[],indices=[];
 const root=new T.Color('#b99472'),edge=new T.Color('#fff8e7'),color=new T.Color();
 const count=ranunculus?42:32;
 for(let k=0;k<count;k++){
  const layer=k/(count-1),azimuth=k*2.39996+phase+.16*Math.sin(k*1.87+phase),radius=.055+.78*layer**.86;
  const spread=1.27-.66*layer,base=positions.length/3;
  for(let j=0;j<=4;j++)for(let i=0;i<=8;i++){
   const t=j/4,u=i/4-1;
   const angle=azimuth+u*spread*(.34+.66*Math.sin(t*1.65))+.24*(1-t);
   const fold=.13*u*u+.034*Math.sin(11*u+k)*t**3;
   const ripple=.032*Math.sin(6*u+k+phase)*t*t;
   const r=radius*(.24+.74*t)+(.085+.17*layer)*t*t*opening-fold*t+ripple;
   const rim=(.10*Math.sin(k*3.1+phase)+.05*Math.sin(7*u+k))*t*t;
   const z=-.38+.43*(1-layer)*t+(.69+.13*(1-layer))*Math.sin(t*(1.65+.28*layer))
    -.26*u*u*t-.24*layer*opening*t**4+rim*(ranunculus?.48:1);
   uv.push(.05+.90*i/8,.02+.93*t);
   positions.push(r*Math.cos(angle),r*Math.sin(angle),z);
   color.copy(root).lerp(edge,.12+.67*t+.17*layer+.035*Math.sin(k));
   colors.push(color.r,color.g,color.b);
   if(i&&j){const h=base+j*9+i;indices.push(h-10,h-1,h,h-10,h,h-9)}
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();return geo;
}
const roses=[gardenRose(.2,.82),gardenRose(1.8,1.12),gardenRose(3.1,1.25)];
const apricot=gardenRose(.95,.76,true);
const flowerSpikes=[flowerSpike(.6,false),flowerSpike(2.7,false)];
const plumes=[flowerSpike(.2,true),flowerSpike(2.3,true)];
const mats=new Map();
export const breezeTime={value:0};
function windMaterial(mat,name){
 const spike=['尤加利','芒草','飞燕草'].includes(name);
 const softness=name==='芒草'?.24:name==='飞燕草'?.17:.13;
 mat.onBeforeCompile=shader=>{
  shader.uniforms.breezeTime=breezeTime;
  if(mat.map){
   // Blend botanical albedo with the cultivar tint in linear light.
   const weight=name==='尤加利'?.35:name==='奶油玫瑰'?.48:.28;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    T.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;',`diffuseColor.rgb *= mix(vec3(1.), sampledDiffuseColor.rgb, ${weight}); diffuseColor.a *= sampledDiffuseColor.a;`));
  }
  shader.vertexShader='uniform float breezeTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 root=instanceMatrix[3].xyz;
   float phase=dot(root.xz,vec2(1.09,.53));
   float gust=sin(breezeTime*1.47-phase)+.38*sin(breezeTime*2.81-phase*1.7+root.y);
   float bend=${spike?'pow(clamp(position.y,0.,1.35),1.65)':'(.72+.18*position.z)'};
   vec3 worldBend=vec3(1.,-.08,.31)*bend*gust*${spike?softness:.046};
   mat3 rot=mat3(normalize(instanceMatrix[0].xyz),normalize(instanceMatrix[1].xyz),normalize(instanceMatrix[2].xyz));
   transformed+=transpose(rot)*worldBend;
  `);
 };
 mat.customProgramCacheKey=()=>name+'-wind';
}
export async function loadMaterials(){
 mats.set('奶油玫瑰',new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,roughness:.73,
  sheen:.34,sheenColor:0xffedda,sheenRoughness:.63}));
 for(const name of ['淡紫绣球','雾蓝绣球','尤加利','飞燕草','芒草']){
  mats.set(name,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:name==='尤加利'?.67:.79}));
 }
 mats.set('杏色洋牡丹',new T.MeshPhysicalMaterial({color:'#f6d1c0',vertexColors:true,side:T.DoubleSide,roughness:.72,sheen:.25}));
 const loader=new T.TextureLoader();
 const tissues={'奶油玫瑰':'玫瑰花瓣','杏色洋牡丹':'洋牡丹花瓣','雾蓝绣球':'雾蓝萼片','淡紫绣球':'淡紫萼片','尤加利':'尤加利叶脉'};
 await Promise.all(Object.entries(tissues).map(async ([name,file])=>{
  const map=await loader.loadAsync('./materials/'+file+'.jpg');
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const mat=mats.get(name);mat.map=map;
  mat.bumpMap=map;mat.bumpScale=name==='尤加利'?.00010:.00007;
  mat.color.set(name==='杏色洋牡丹'?'#fff4e8':'#ffffff');
 }));
 for(const [name,mat] of mats)windMaterial(mat,name);
 const wood=await loader.loadAsync('./oak.jpg');wood.colorSpace=T.SRGBColorSpace;
 wood.wrapS=wood.wrapT=T.RepeatWrapping;wood.repeat.set(.16,1.4);
 mats.set('#ac835b',new T.MeshStandardMaterial({map:wood,color:'#f3d3a5',roughness:.52}));
}
function material(color){
 if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.84,side:T.DoubleSide}));
 return mats.get(color);
}
const cushion=new RoundedBoxGeometry(1,1,1,5,.19);
const leg=new T.LatheGeometry([[.56,0],[.72,.06],[.62,.11],[.71,.36],[1,.71],[1.18,.76],[.99,.80],[1.09,.85],[1.06,1]].map(([x,y])=>new T.Vector2(x,y)),14);
export function makePlan(plan){
 let seed=8726;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const pick=a=>a[Math.floor(rand()*a.length)],between=(a,b)=>a+(b-a)*rand();
 const group=new T.Group(), batches=new Map();
 function add(g,c,m){
  const key=g.uuid+c;
  if(!batches.has(key))batches.set(key,{g,c,ms:[]});
  batches.get(key).ms.push(m);
 }
 function stem(a,b,r,c){
  const d=b.clone().sub(a),p=a.clone().lerp(b,.5);
  add(rod,c,new T.Matrix4().compose(p,new T.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize()),V(r,d.length(),r)));
 }
 const greens=['#708569','#90a494','#526c50','#a4b29b'],white=['#fffae8','#f9e9d6','#fffdf5','#f4d5c5'], blues=['#b2c6d9','#d0dce5','#95adc4'];
 function spray(x,y,z,h,dx,dz,plume=false){
  const name=plume?'芒草':'飞燕草';
  const lean=Math.atan2(Math.hypot(dx,dz),h),az=Math.atan2(dx,dz),l=Math.hypot(h,dx,dz);
  const models=plume?plumes:flowerSpikes;
  const variant=Math.abs(Math.round((x+z+h)*39))%models.length;
  add(models[variant],name,matrix(x,y,z,l,l,l,lean,az));
 }
 function bouquet(x,y,z,s){
  // Shaded greenery at the core, branching foliage on the perimeter.
  for(let i=0;i<8;i++){
   const a=rand()*tau,r=between(.05,.23)*s,len=between(.21,.40)*s;
   add(branches[i%2],'尤加利',matrix(x+r*Math.sin(a),y-.12*s,z+r*Math.cos(a),len,len,len,between(.24,1.07),a,between(-.24,.24)));
  }
  for(let i=0;i<13;i++){
   const a=i*2.39996+rand()*.7,r=Math.sqrt(rand())*.34*s;
   const type=i<3?'雾蓝绣球':i===5?'杏色洋牡丹':'奶油玫瑰';
   const size=(i<3?between(.085,.145):between(.061,.095))*s;
   const px=x+r*Math.sin(a),py=y+between(-.04,.19)*s,pz=z+r*Math.cos(a);
   if(i%2===0){
    const base=V(x,y-.16*s,z);
    stem(base,V(px,py,pz),.005*s,'#647450');
   }
   const tilt=between(-1.29,-.14),spin=rand()*tau;
   add(i<3?clusters[i%2]:i===5?apricot:roses[i%3],i===1?'淡紫绣球':type,matrix(px,py,pz,size,size,size,tilt,a,spin));
  }
  for(let i=0;i<6;i++){
   const a=rand()*tau,r=between(.12,.27)*s,len=between(.17,.31)*s;
   add(branches[i%2],'尤加利',matrix(x+Math.sin(a)*r,y-.14*s,z+Math.cos(a)*r,len,len,len,between(.8,1.8),a));
  }
  if(rand()<.48)spray(x,y,z,between(.27,.52)*s,between(-.24,.24)*s,between(-.22,.22)*s);
 }
 const cover=new T.Mesh(new T.CylinderGeometry(1.888,1.888,.012,140),material('#f8f3e9'));
 cover.position.y=.247;cover.receiveShadow=true;group.add(cover);
 const R=plan.flowerRingRadius;
 for(let i=0;i<=47;i++){
  const a=(-116+232*i/47)*Math.PI/180;
  const side=Math.abs(Math.sin(a));
  const h=.306+.075*side+.055*Math.sin(a*4);
  bouquet(R*Math.sin(a),h,-R*Math.cos(a),1.02+.39*side);
  if([2,8,11,21,28,33,42,44].includes(i))spray(R*Math.sin(a),h,-R*Math.cos(a),between(.23,.48),.19*Math.sin(a),-.12,true);
 }
 for(const [side,height,inward] of plan.arcs){
  for(let i=0;i<=45;i++){
   const t=i/45, x=side*(1.55+.18*Math.sin(Math.PI*t)-inward*t**2.65), y=.35+height*(1-(1-t)**1.52), z=-.48-.18*t;
   const s=1.58*(1-.82*t**1.8);
   bouquet(x+between(-.10,.10)*s,y,z+between(-.13,.13)*s,s);
   if(i%3===0)spray(x,y,z,.40*(1-.26*t),-side*(.16+.46*t),between(-.17,.15),true);
  }
 }
 // Stations are radii from the centre of the v29 dais. The last section
 // follows the outer arc of the seventh grass terrace, at r = 15.30 m.
 const end=plan.aisleLength,start=1.5,seventhStone=13.60;
 const turns=[[start,0],[3.40,.84],[6.65,-.90],[9.95,1.10],[13.10,-1.25],[end,0]];
 const half=r=>.71+.22*T.MathUtils.smoothstep(r,13.1,end);
 function aislePoint(r,offset){
  let i=1;
  while(i<turns.length-1 && r>turns[i][0])i++;
  const [lo,a]=turns[i-1],[hi,b]=turns[i];
  const t=T.MathUtils.clamp((r-lo)/(hi-lo),0,1);
  const x=T.MathUtils.lerp(a,b,t*t*(3-2*t));
  const dx=(b-a)*6*t*(1-t)/(hi-lo);
  const z=Math.sqrt(r*r-x*x);
  // Widen the radial cross-section on bends to preserve usable width
  // measured perpendicular to the direction of travel.
  const stretch=Math.hypot(1,(r*dx-x)/z);
  const angle=Math.asin(x/r)+offset*stretch/r;
  const grade=Math.max(.252,.15+(r-3.4)*.16/1.7);
  const y=r<seventhStone?grade:T.MathUtils.lerp(1.11,1.124,(r-seventhStone)/(end-seventhStone));
  return V(r*Math.sin(angle),y,r*Math.cos(angle));
 }
 const points=[],sidePoints=[],ids=[],sideIds=[];
 const segments=Math.ceil((end-start)/.075);
 for(let i=0;i<=segments;i++){
  const r=T.MathUtils.lerp(start,end,i/segments);
  for(const side of [-1,1]){
   const p=aislePoint(r,side*half(r));
   points.push(p.x,p.y,p.z);
   const bottom=T.MathUtils.clamp((r-3.4)*.16/1.7-.045,-.035,1.115);
   sidePoints.push(p.x,p.y,p.z,p.x,bottom,p.z);
  }
  if(i){
   const j=i*2,k=i*4;
   ids.push(j-2,j,j-1,j-1,j,j+1);
   sideIds.push(k-4,k-3,k, k,k-3,k+1, k-2,k+2,k-1, k+2,k+3,k-1);
  }
 }
 function addDeckSurface(name,vertices,indices,color){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material(color));
  mesh.name=name;mesh.receiveShadow=mesh.castShadow=true;group.add(mesh);
 }
 addDeckSurface('仪式通道',points,ids,'#fcf9ef');
 addDeckSurface('通道侧边',sidePoints,sideIds,'#e4dfd2');
 function scatterPetals(lo,hi,count){
  for(let i=0;i<count;i++){
   const r=between(lo,hi),p=aislePoint(r,between(-.94,.94)*half(r));
   add(petal,pick(white),matrix(p.x,p.y+.006,p.z,.021,.004,.025,0,rand()*tau));
  }
 }
 // Preserve the plan's seed and flower groupings around the guest seats.
 scatterPetals(1.9,10.04,350);
 for(const [lo,hi,side] of [[2.05,3.6,-1],[4.15,5.55,1],[6.65,7.60,-1]]){
  for(let r=lo;r<=hi;r+=.15){
   const {x,z}=aislePoint(r,side*(half(r)+.45));
   const row=Math.floor((r-3.4)/1.7),ground=row<0?0:.09+row*.16+Math.max(0,(r-3.4-row*1.7-.42))*.0547;
   const scale=.73+.32*Math.sin(Math.PI*(r-lo)/(hi-lo));
   bouquet(x,ground+.13*scale,z,scale);
  }
 }
 function chair(radius,theta){
  const x=radius*Math.sin(theta),z=radius*Math.cos(theta),y=.09+(radius-3.4)/1.7*.16-.045;
  const base=matrix(x,y,z,1,1,1,0,theta);
  chairParts((g,c,m)=>add(g,c,base.clone().multiply(m)));
 }
 plan.seatRadii.forEach((r,i)=>plan.seatAngles[i].forEach(a=>{for(const side of [-1,1])chair(r,a*side*Math.PI/180)}));
 scatterPetals(10.04,end-.18,180);
 for(const {g,c,ms} of batches.values()){
  const mesh=new T.InstancedMesh(g,material(c),ms.length);ms.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
 }
 group.position.set(.14,0,-.28);group.rotation.y=13*Math.PI/180;group.name=plan.name;
 return group;
}

function chairParts(part){
  function stick(a,b,r,c){
   const d=b.clone().sub(a);part(rod,c,new T.Matrix4().compose(a.clone().lerp(b,.5),new T.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize()),V(r,d.length(),r)));
  }
  const wood='#ac835b',cane='#c59b6a';
  for(const dx of [-1,1])for(const dz of [-1,1])part(leg,wood,matrix(dx*.202,0,dz*.202,.024,.457,.024,-dz*.082,0,dx*.079));
  part(cushion,wood,matrix(0,.423,0,.448,.089,.426));
  part(cushion,'#d4c3ab',matrix(0,.465,0,.454,.048,.434));
  part(cushion,'#ede5d6',matrix(0,.487,0,.457,.069,.435));
  for(const dx of [-1,1])stick(V(dx*.165,.42,.16),V(dx*.15,.77,.20),.019,wood);
  part(ring,wood,matrix(0,.792,.203,.199,.233,.19,-.08));
  part(ring,cane,matrix(0,.792,.211,.186,.219,.113,-.08));
  for(const angle of [-Math.PI/4,Math.PI/4]){
   for(let i=-8;i<=8;i++){
    const n=i/9,h=Math.sqrt(1-n*n),sn=Math.sin(angle),cs=Math.cos(angle);
    const point=t=>V((t*cs-n*sn)*.184,.792+(t*sn+n*cs)*.216,.207);
    stick(point(-h),point(h),.0028,cane);
   }
  }
  for(let k=-7;k<=7;k++){
   const f=k/8,h=Math.sqrt(1-f*f);
   stick(V(f*.186,.792-h*.219,.204),V(f*.186,.792+h*.219,.204),.0048,cane);
   stick(V(-h*.186,.792+f*.219,.208),V(h*.186,.792+f*.219,.208),.0048,cane);
  }
 }

export function standaloneProp(id){
 const group=new T.Group();
 function part(geometry,name,placement){
  const mesh=new T.InstancedMesh(geometry,material(name),1);
  mesh.setMatrixAt(0,placement);
  group.add(mesh);
 }
 if(id==='petal'){
  part(petal,'#f4d5c5',new T.Matrix4());
 }else if(id==='chair'){
  chairParts(part);
 }else{
  const specimens={
   rose:[roses[1],'奶油玫瑰'],ranunculus:[apricot,'杏色洋牡丹'],
   blue:[clusters[0],'雾蓝绣球'],lilac:[clusters[1],'淡紫绣球'],
   delphinium:[flowerSpikes[0],'飞燕草'],eucalyptus:[branches[0],'尤加利'],pampas:[plumes[0],'芒草']
  };
  const [geometry,name]=specimens[id];
  part(geometry,name,new T.Matrix4());
 }
 return group;
}
