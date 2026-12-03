import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {SMAAPass} from 'three/addons/postprocessing/SMAAPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {N8AOPass} from 'n8ao';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {createVenueFoundation,MOODS} from '../foundation/venue.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {loadMaterials,makePlan,breezeTime} from './decor.js';
const stage=document.querySelector('#stage');
const status=document.querySelector('#status'),statusText=document.querySelector('#status-text');
const params=new URLSearchParams(location.search);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.08,45000);
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
stage.prepend(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.maxDistance=55;controls.minDistance=.65;controls.maxPolarAngle=Math.PI*.49;
const planBtns=[...document.querySelectorAll('#scene-choices button')],viewBtns=[...document.querySelectorAll('footer [data-view]')];
const views=[[[.12,3.0,14.8],[0,1.08,2.65],38],[[.52,1.60,6.5],[-.22,1.69,-.2],42],[[0,30.5,10],[0,.55,6],47],[[-.92,1.23,1.15],[-1.53,.77,-.51],35]];
const axis=new T.Vector3(0,1,0),anchor=new T.Vector3(.14,0,-.28);
const local=a=>new T.Vector3(...a).applyAxisAngle(axis,13*Math.PI/180).add(anchor);
const composer=new EffectComposer(renderer);
const occlusion=new N8AOPass(scene,camera,Math.max(1,stage.clientWidth),Math.max(1,stage.clientHeight));
Object.assign(occlusion.configuration,{gammaCorrection:false,halfRes:true,aoRadius:.20,distanceFalloff:.65,intensity:1.08});
const bloom=new UnrealBloomPass(new T.Vector2(stage.clientWidth||1,stage.clientHeight||1),0,.35,1);
composer.addPass(occlusion);composer.addPass(bloom);composer.addPass(new SMAAPass());composer.addPass(new OutputPass());
const viewNames=['guests','flowers','layout','petals','sky'];
let selectedView=0;
let ready=false;

// Keep the stone arc tips and the entrance on the seventh lawn tier in frame.
// Only widen the lens on narrow screens, so resizing preserves the orbit.
function updateViewLens(){
 const fov=viewNames[selectedView]==='sky'?views[0][2]:views[selectedView][2];
 const horizontalFit=2*T.MathUtils.radToDeg(Math.atan(9.8/(30.2*camera.aspect)));
 camera.fov=selectedView===2?Math.max(fov,horizontalFit):fov;
 camera.updateProjectionMatrix();
}
function draw(){if(ready)composer.render()}
function aimAtSky(){
 const mood=MOODS[activeMood];
 // Stand on the eastern lawn and frame the disc above the line of sight.
 camera.position.set(10.5,2.4,3.3);
 // Frame the visible disc: the low sunset sun, or the moon at dusk.
 const elevation=activeMood==='twilight'?mood.elevation:(mood.discElevation??mood.elevation);
 controls.target.setFromSphericalCoords(8,T.MathUtils.degToRad(90-elevation+7),T.MathUtils.degToRad(mood.azimuth)).add(camera.position);
 controls.update();
}
function setView(i){
 stopWalk();
 const floralDetails=[views[3],[[.83,1.40,1.52],[1.51,.99,-.51],35],[[.31,1.05,-.1],[0,.51,-1.68],35]];
 selectedView=i;
 updateViewLens();
 const sky=viewNames[i]==='sky';
 controls.maxPolarAngle=sky?Math.PI:Math.PI*.49;
 if(sky)aimAtSky();
 else{
  const [eye,target]=i===3?floralDetails[activePlan]:views[i];
  camera.position.copy(local(eye));controls.target.copy(local(target));controls.update();
 }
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
let foundation;
const bare=document.getElementById('bare-scene');
let showDecor=params.get('decor')!=='off';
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
 if(showDecor)url.searchParams.delete('decor');else url.searchParams.set('decor','off');
 if(tour===true)url.searchParams.set('tour','1');
 if(tour===false)url.searchParams.delete('tour');
 if(url.href!==location.href)history.replaceState(null,'',url);
 document.querySelector('#scene-section').href=url.href;
 url.searchParams.set('section','props');
 document.querySelector('#prop-section').href=url.href;
}
const motion=document.querySelector('#motion'),walk=document.querySelector('#walk');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let moving=!reducedMotion.matches, touring=false, walkTime=0,lastFrame=0;
function updateTool(button,pressed,label,action){
 button.querySelector('.tool-label').textContent=label;
 button.setAttribute('aria-pressed',String(pressed));
 button.setAttribute('aria-label',action);
 button.title=action;
}
function setAmbientMotion(enabled){
 moving=enabled;
 lastFrame=0;
 updateTool(motion,moving,'海浪',moving?'暂停海浪与海风':'开启海浪与海风');
}
setAmbientMotion(moving);
motion.onclick=()=>setAmbientMotion(!moving);
reducedMotion.addEventListener('change',event=>setAmbientMotion(!event.matches));
document.addEventListener('visibilitychange',()=>{lastFrame=0});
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
 if(moving){breezeTime.value+=dt;foundation.update(breezeTime.value)}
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
function updateDecoration(){
 const active=plans[activePlan];
 plans.forEach(group=>{group.visible=showDecor&&group===active});
 foundation.setGroundCoverFootprints(showDecor?[active.getObjectByName('仪式通道')]:[]);
 document.body.classList.toggle('bare-mode',!showDecor);
 planBtns.forEach((button,i)=>button.setAttribute('aria-pressed',String(showDecor&&i===activePlan)));
 document.querySelector('#current-plan').textContent=showDecor?planBtns[activePlan].querySelector('.choice-name').textContent:'AYANA 空场';
 bare.setAttribute('aria-pressed',String(!showDecor));
 bare.title=showDecor?'在当前机位查看空场':'在当前机位恢复布置';
 renderer.shadowMap.needsUpdate=true;
}
bare.onclick=()=>{
 showDecor=!showDecor;
 updateDecoration();saveSelection();draw();
};
function select(i,enable=true){
 activePlan=i;
 if(enable)showDecor=true;
 if(!plate.hidden)plate.src='./photo'+i+'.jpg';
 updateDecoration();
 saveSelection();
 draw();
}
async function init(){
 const [base,,...config]=await Promise.all([
  createVenueFoundation({
   scene,renderer,
   assets:{model:'./venue.glb',sunsetSky:'./sky.hdr',twilightSky:'./foundation/kloppenheim.hdr',waterNormals:'./materials/ocean-normal.png'},
   onProgress(event){
    if(document.body.dataset.load==='error')return;
    const loaded=(event.loaded/1048576).toFixed(1);
    statusText.textContent=event.lengthComputable&&event.loaded>=event.total?'正在准备花材与光照…':'正在下载场地 · '+loaded+' MB';
   }
  }),
  loadMaterials(),...[0,1,2].map(i=>fetch('./plan'+i+'.json?layout=2').then(r=>r.json()))
 ]);
 foundation=base;
 config.forEach(c=>{const group=makePlan(c);plans.push(group);scene.add(group)});
 planBtns.forEach((b,i)=>b.onclick=()=>select(i));viewBtns.forEach((b,i)=>b.onclick=()=>setView(i));
 function setMood(name){
  activeMood=name;
  foundation.setMood(name);
  bloom.enabled=MOODS[name].bloomStrength>0;
  bloom.strength=MOODS[name].bloomStrength;
  bloom.threshold=MOODS[name].bloomThreshold;
  moodButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mood===name)));
  document.querySelector('#current-mood').textContent=moodButtons.find(b=>b.dataset.mood===name).querySelector('.mood-name').textContent;
  if(viewNames[selectedView]==='sky')aimAtSky();
  saveSelection();
  draw();
 }
 activePlan=Math.max(0,planIds.indexOf(params.get('plan')));
 const requested=params.get('mood');
 setMood(moodButtons.some(b=>b.dataset.mood===requested)?requested:'day');
 moodButtons.forEach(b=>{b.onclick=()=>setMood(b.dataset.mood)});
 select(activePlan,false);
 setView(Math.max(0,viewNames.indexOf(params.get('view'))));
 composer.render();
 ready=true;
 document.body.dataset.load='ready';
 status.hidden=true;
 document.querySelectorAll('#bare-scene, #scene-choices button, [data-mood], footer button').forEach(button=>{button.disabled=false});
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
