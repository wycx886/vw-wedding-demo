import * as T from 'three';
import {loadMaterials,standaloneProp} from './decor.js';

const collection=[
 ['rose','奶油玫瑰','主花'],['ranunculus','杏色洋牡丹','配花'],['blue','雾蓝绣球','团块花材'],
 ['lilac','淡紫绣球','团块花材'],['delphinium','飞燕草','线条花材'],['eucalyptus','尤加利','叶材'],
 ['pampas','芒草','观赏草'],['petal','散落花瓣','走道装饰'],['chair','藤编仪式椅','宾客座椅']
];
const grid=document.querySelector('.model-grid');
const renderer=new T.WebGLRenderer({antialias:true});
renderer.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene();
scene.background=new T.Color('#eeede6');
scene.add(new T.HemisphereLight(0xfff7ed,0xbaaf9a,1.5));
const light=new T.DirectionalLight(0xfff1d9,2.05);
light.position.set(-3,5,4);scene.add(light);

await loadMaterials();
// Each tile keeps its own camera and snapshot. One GPU context draws only
// the specimen currently being rotated, or the tiles affected by a resize.
for(const [id,name,role] of collection){
 const figure=document.createElement('figure');
 figure.id='model-'+id;
 const canvas=document.createElement('canvas');
 canvas.tabIndex=0;canvas.setAttribute('aria-label',name+'，拖动或用方向键旋转');
 figure.append(canvas);
 const caption=document.createElement('figcaption');
 const title=document.createElement('strong'),detail=document.createElement('small');
 title.textContent=name;detail.textContent=role;caption.append(title,detail);
 figure.append(caption);grid.append(figure);
 const ctx=canvas.getContext('2d');
 const object=standaloneProp(id);
 const bounds=new T.Box3().setFromObject(object);
 const sphere=bounds.getBoundingSphere(new T.Sphere());
 const camera=new T.PerspectiveCamera(34,1,.01,100);
 let drag=null,yaw=0,pitch=0;
 const initialHeading=id==='chair'?2.6:.36;
 const initialPitch=id==='petal'?.77:id==='chair'?.35:.22;
 function draw(){
  const ratio=Math.min(devicePixelRatio,1.8);
  const w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  renderer.setSize(w,h,false);
  camera.aspect=w/h;camera.updateProjectionMatrix();
  const angle=initialHeading+yaw,tilt=T.MathUtils.clamp(initialPitch+pitch,-1.48,1.48);
  const distance=sphere.radius*(id==='chair'?.96:.90)/Math.sin(T.MathUtils.degToRad(17))/Math.min(1,w/h);
  camera.position.set(Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt))
    .multiplyScalar(distance).add(sphere.center);
  camera.lookAt(sphere.center);
  scene.add(object);renderer.render(scene,camera);scene.remove(object);
  ctx.drawImage(renderer.domElement,0,0);
 }
 canvas.onpointerdown=e=>{if(e.button!==0)return;drag=[e.clientX,e.clientY,yaw,pitch];canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(!drag)return;yaw=drag[2]-(e.clientX-drag[0])*.015;pitch=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.012,-1.6,1.35);draw()};
 canvas.onlostpointercapture=()=>{drag=null};
 canvas.ondblclick=()=>{yaw=pitch=0;draw()};
 canvas.onkeydown=e=>{
  const delta={ArrowLeft:[-.17,0],ArrowRight:[.17,0],ArrowUp:[0,.15],ArrowDown:[0,-.15]}[e.key];
  if(delta){e.preventDefault();yaw+=delta[0];pitch=T.MathUtils.clamp(pitch+delta[1],-1.6,1.35);draw()}
 };
 new ResizeObserver(draw).observe(canvas);draw();
}
document.querySelector('#status').hidden=true;
const selected=document.getElementById('model-'+new URLSearchParams(location.search).get('item'));
if(selected)selected.scrollIntoView({block:'nearest'});
