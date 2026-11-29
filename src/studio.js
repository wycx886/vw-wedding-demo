import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {SMAAPass} from 'three/addons/postprocessing/SMAAPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {N8AOPass} from 'n8ao';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createLighting} from './lighting.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {buildInstancedWiFiGrass,grassUniforms} from './turf.js';
import {loadMaterials,makePlan,breezeTime} from './decor.js';
const stage=document.querySelector('#stage');
const status=document.querySelector('#status'),statusText=document.querySelector('#status-text');
const params=new URLSearchParams(location.search);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.08,45000);
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.97;
stage.prepend(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.maxDistance=55;controls.minDistance=.65;controls.maxPolarAngle=Math.PI*.49;
const key=new T.DirectionalLight(0xffe5c6,1.85);key.position.set(10,8,-13);key.target.position.set(0,0,4);
key.castShadow=true;Object.assign(key.shadow.camera,{left:-14,right:14,top:14,bottom:-14,far:60});key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.024;
const hemi=new T.HemisphereLight();
scene.add(key,key.target,hemi);
const planBtns=[...document.querySelectorAll('#scene-choices button')],viewBtns=[...document.querySelectorAll('footer [data-view]')];
const views=[[[.12,3.0,14.8],[0,1.08,2.65],38],[[.52,1.60,6.5],[-.22,1.69,-.2],42],[[0,30.5,10],[0,.55,6],47],[[-.92,1.23,1.15],[-1.53,.77,-.51],35]];
const axis=new T.Vector3(0,1,0),anchor=new T.Vector3(.14,0,-.28);
const local=a=>new T.Vector3(...a).applyAxisAngle(axis,13*Math.PI/180).add(anchor);
const composer=new EffectComposer(renderer);
const occlusion=new N8AOPass(scene,camera,Math.max(1,stage.clientWidth),Math.max(1,stage.clientHeight));
Object.assign(occlusion.configuration,{gammaCorrection:false,halfRes:true,aoRadius:.20,distanceFalloff:.65,intensity:1.08});
composer.addPass(occlusion);composer.addPass(new SMAAPass());composer.addPass(new OutputPass());
const viewNames=['guests','flowers','layout','petals'];
let selectedView=0;
let ready=false;

// Keep the stone arc tips and the entrance on the seventh lawn tier in frame.
// Only widen the lens on narrow screens, so resizing preserves the orbit.
function updateViewLens(){
 const fov=views[selectedView][2];
 const horizontalFit=2*T.MathUtils.radToDeg(Math.atan(9.8/(30.2*camera.aspect)));
 camera.fov=selectedView===2?Math.max(fov,horizontalFit):fov;
 camera.updateProjectionMatrix();
}
function draw(){if(ready)composer.render()}
function setView(i){
 stopWalk();
 const floralDetails=[views[3],[[.83,1.40,1.52],[1.51,.99,-.51],35],[[.31,1.05,-.1],[0,.51,-1.68],35]];
 selectedView=i;
 const [eye,target]=i===3?floralDetails[activePlan]:views[i];
 updateViewLens();camera.position.copy(local(eye));controls.target.copy(local(target));controls.update();
 viewBtns.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
 saveSelection(false);
 draw();
}
function resize(){
 const width=stage.clientWidth,height=stage.clientHeight;
 if(!width||!height)return;
 camera.aspect=width/height;updateViewLens();
 renderer.setSize(width,height);composer.setSize(width,height);draw();
}
new ResizeObserver(resize).observe(stage);resize();controls.addEventListener('change',()=>{if(!touring)draw()});
const plans=[];
const plate=document.querySelector('#plate'),photo=document.querySelector('#photo');
const planIds=['crescent','twin','meadow'];
const moodButtons=[...document.querySelectorAll('#mood-choices [data-mood]')];
let activePlan=0,activeMood='day';
function saveSelection(tour){
 if(!ready)return;
 const url=new URL(location.href);
 url.searchParams.set('plan',planIds[activePlan]);
 url.searchParams.set('mood',activeMood);
 url.searchParams.set('view',viewNames[selectedView]);
 if(tour===true)url.searchParams.set('tour','1');
 if(tour===false)url.searchParams.delete('tour');
 if(url.href!==location.href)history.replaceState(null,'',url);
 document.querySelector('#scene-section').href=url.href;
 url.searchParams.set('section','props');
 document.querySelector('#prop-section').href=url.href;
}
const motion=document.querySelector('#motion'),walk=document.querySelector('#walk');
let moving=params.get('tour')==='1'&&!matchMedia('(prefers-reduced-motion: reduce)').matches, touring=false, walkTime=0,lastFrame=0;
function updateTool(button,pressed,label,action){
 button.querySelector('.tool-label').textContent=label;
 button.setAttribute('aria-pressed',String(pressed));
 button.setAttribute('aria-label',action);
 button.title=action;
}
function motionLabel(){updateTool(motion,moving,'海风',moving?'暂停海风':'开启海风')}
motionLabel();
motion.onclick=()=>{moving=!moving;motionLabel()};
function stopWalk(){
 const wasTouring=touring;
 touring=false;
 updateTool(walk,false,'漫游','开始镜头漫游');
 if(wasTouring)saveSelection(false);
}
const cameraRail=new T.CatmullRomCurve3([[.2,3.0,14.8],[-.4,2.4,11.8],[.52,1.9,8],[-.3,1.56,5.4],[-1.2,1.62,4.4]].map(local));
const sightRail=new T.CatmullRomCurve3([[0,1.08,2.65],[0,1,1.4],[0,1.13,.6],[-.52,1.18,-.15],[-.62,1.16,-.45]].map(local));
walk.onclick=()=>{
 if(touring){stopWalk();return}
 setView(0);touring=true;walkTime=0;updateTool(walk,true,'漫游','停止镜头漫游');
 saveSelection(true);
};
controls.addEventListener('start',stopWalk);
function animate(now){
 requestAnimationFrame(animate);
 if(!ready||document.hidden||!plate.hidden||(!moving&&!touring)){lastFrame=0;return}
 const dt=lastFrame?Math.min(.4,(now-lastFrame)/1000):0;
 lastFrame=now;
 if(moving){breezeTime.value+=dt;grassUniforms.uTime.value=breezeTime.value}
 if(touring){
  walkTime+=dt;const progress=Math.min(1,walkTime/17);
  const t=progress*progress*(3-2*progress);
  cameraRail.getPointAt(t,camera.position);sightRail.getPointAt(t,controls.target);controls.update();
  if(progress===1)stopWalk();
 }
 draw();
}

function setPhoto(show){
 plate.hidden=!show;
 document.body.classList.toggle('photo-mode',show);
 updateTool(photo,show,show?'返回 3D':'参考图',show?'返回 3D 场景':'查看 AI 参考图');
 if(show)plate.src='./photo'+activePlan+'.jpg';
 else draw();
}
setPhoto(false);
photo.onclick=()=>setPhoto(plate.hidden);
function select(i){
 renderer.shadowMap.needsUpdate=true;
 activePlan=i;
 if(!plate.hidden)plate.src='./photo'+i+'.jpg';
 plans.forEach((g,j)=>g.visible=j===i);
 planBtns.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
 document.querySelector('#current-plan').textContent=planBtns[i].querySelector('.choice-name').textContent;
 saveSelection();
 draw();
}
async function init(){
 const [venue,,...config]=await Promise.all([new GLTFLoader().loadAsync('./venue-web.glb',event=>{
  if(document.body.dataset.load==='error')return;
  const loaded=(event.loaded/1048576).toFixed(1);
  statusText.textContent=event.lengthComputable && event.loaded>=event.total?'正在准备花材与光照…':'正在下载场地 · '+loaded+' MB';
 }),loadMaterials(),...[0,1,2].map(i=>fetch('./plan'+i+'.json?layout=2').then(r=>r.json()))]);
 const lawns=[],stones=[],toned=new Set();
 venue.scene.updateMatrixWorld(true);
 venue.scene.traverse(o=>{
  if(!o.isMesh)return;
  o.receiveShadow=true;
  const name=o.name+' '+o.parent.name;
  o.castShadow=/树|绿篱|草阶|灌木|圆台|雕塑/.test(name);
  if(o.userData.wifiGrass||/草阶.*缓坡草面|圆台周围/.test(name))lawns.push(o);
  if(/原有圆台|草阶[1-7].*(石面|石材立面)/.test(name))stones.push(o);
  const mat=o.material;
  if(!toned.has(mat)){
   toned.add(mat);
   if(/草坪|叶|绿篱|草绿/.test(mat.name))mat.color.multiply(new T.Color(.65,.60,.53));
   if(mat.map)mat.map.anisotropy=8;
  }
 });
 scene.add(venue.scene);
 config.forEach(c=>{const g=makePlan(c);plans.push(g);scene.add(g)});
 // The three arrangements share one aisle footprint on the upper lawn.
 plans[0].updateMatrixWorld(true);
 scene.add(...buildInstancedWiFiGrass(lawns,[...stones,plans[0].getObjectByName('仪式通道')]));
 planBtns.forEach((b,i)=>b.onclick=()=>select(i));viewBtns.forEach((b,i)=>b.onclick=()=>setView(i));
 const applyMood=await createLighting({scene,renderer,key,hemi,venue:venue.scene,time:breezeTime});
 function setMood(name){
  activeMood=name;
  applyMood(name);
  moodButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mood===name)));
  document.querySelector('#current-mood').textContent=moodButtons.find(b=>b.dataset.mood===name).querySelector('.mood-name').textContent;
  saveSelection();
  draw();
 }
 activePlan=Math.max(0,planIds.indexOf(params.get('plan')));
 const requested=params.get('mood');
 setMood(moodButtons.some(b=>b.dataset.mood===requested)?requested:'day');
 moodButtons.forEach(b=>{b.onclick=()=>setMood(b.dataset.mood)});
 select(activePlan);
 setView(Math.max(0,viewNames.indexOf(params.get('view'))));
 composer.render();
 ready=true;
 document.body.dataset.load='ready';
 status.hidden=true;
 document.querySelectorAll('#scene-choices button, [data-mood], footer button').forEach(button=>{button.disabled=false});
 saveSelection();
 renderer.shadowMap.autoUpdate=false;
 if(params.get('tour')==='1'&&moving)walk.click();
 requestAnimationFrame(animate);
}
init().catch(e=>{
 ready=false;
 document.body.dataset.load='error';
 status.hidden=false;
 statusText.textContent='加载失败 · '+e.message;
 console.error(e);
});
