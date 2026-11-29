import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {loadMaterials,standaloneProp} from './decor.js';

const picker=document.querySelector('#specimen');
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.toneMapping=T.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene=new T.Scene();
scene.background=new T.Color('#e9e6dd');
scene.add(new T.HemisphereLight(0xfff7ed,0xb1af9d,1.4));
const key=new T.DirectionalLight(0xffedcf,2);
key.position.set(-3,5,4);
scene.add(key);
const camera=new T.PerspectiveCamera(36,1,.01,100);
const orbit=new OrbitControls(camera,renderer.domElement);
const models=new Map();
const draw=()=>renderer.render(scene,camera);
orbit.addEventListener('change',draw);
function resize(){
 renderer.setSize(innerWidth,innerHeight);
 camera.aspect=innerWidth/innerHeight;
 camera.updateProjectionMatrix();
 draw();
}
addEventListener('resize',resize);
resize();
function show(){
 const id=picker.value;
 if(!models.has(id)){
  const object=standaloneProp(id);
  models.set(id,object);
  scene.add(object);
 }
 models.forEach((model,key)=>model.visible=key===id);
 const box=new T.Box3().setFromObject(models.get(id));
 const sphere=box.getBoundingSphere(new T.Sphere());
 const direction=id==='chair'?new T.Vector3(1,.55,-1.45):new T.Vector3(.4,.26,1);
 const fit=sphere.radius*1.18/Math.sin(T.MathUtils.degToRad(18))/Math.min(1,camera.aspect);
 camera.position.copy(sphere.center).addScaledVector(direction.normalize(),fit);
 orbit.target.copy(sphere.center);orbit.minDistance=fit*.21;orbit.maxDistance=fit*4;
 orbit.update();draw();
 const url=new URL(location.href);url.searchParams.set('item',id);history.replaceState(null,'',url);
}
await loadMaterials();
const item=new URLSearchParams(location.search).get('item');
if(Array.from(picker.options).some(option=>option.value===item))picker.value=item;
show();
picker.addEventListener('change',show);
document.querySelector('#status').hidden=true;
