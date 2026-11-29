import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {SMAAPass} from 'three/addons/postprocessing/SMAAPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {N8AOPass} from 'n8ao';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {buildInstancedWiFiGrass,grassUniforms} from './turf.js';
import {loadMaterials,makePlan,breezeTime} from './decor.js';
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.08,45000);
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.97;
document.body.prepend(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.maxDistance=55;controls.minDistance=.65;controls.maxPolarAngle=Math.PI*.49;
const key=new T.DirectionalLight(0xffe5c6,1.85);key.position.set(10,8,-13);key.target.position.set(0,0,4);
key.castShadow=true;Object.assign(key.shadow.camera,{left:-14,right:14,top:14,bottom:-14,far:60});key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.024;
scene.add(key,key.target,new T.HemisphereLight(0xfff5ec,0x746152,.52));
const planBtns=[...document.querySelectorAll('#scene-choices button')],viewBtns=[...document.querySelectorAll('footer [data-view]')];
const views=[[[.12,3.0,14.8],[0,1.08,2.65],38],[[.52,1.60,6.5],[-.22,1.69,-.2],42],[[0,17.8,6],[0,0,4.8],43],[[-.92,1.23,1.15],[-1.53,.77,-.51],35]];
const axis=new T.Vector3(0,1,0),anchor=new T.Vector3(.14,0,-.28);
const local=a=>new T.Vector3(...a).applyAxisAngle(axis,13*Math.PI/180).add(anchor);
const composer=new EffectComposer(renderer);
const occlusion=new N8AOPass(scene,camera,innerWidth,innerHeight);
Object.assign(occlusion.configuration,{gammaCorrection:false,halfRes:true,aoRadius:.20,distanceFalloff:.65,intensity:1.08});
composer.addPass(occlusion);composer.addPass(new SMAAPass());composer.addPass(new OutputPass());
let ready=false;
function draw(){if(ready)composer.render()}
function setView(i){
 stopWalk();
 const floralDetails=[views[3],[[.83,1.40,1.52],[1.51,.99,-.51],35],[[.31,1.05,-.1],[0,.51,-1.68],35]];
 const [eye,target,fov]=i===3?floralDetails[activePlan]:views[i];camera.fov=fov;camera.updateProjectionMatrix();camera.position.copy(local(eye));controls.target.copy(local(target));controls.update();
 viewBtns.forEach((b,j)=>b.setAttribute('aria-pressed',j===i));draw();
}
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);draw()}
addEventListener('resize',resize);resize();controls.addEventListener('change',()=>{if(!touring)draw()});
const plans=[];
const plate=document.querySelector('#plate'),photo=document.querySelector('#photo');
let activePlan=0;
const motion=document.querySelector('#motion'),walk=document.querySelector('#walk');
let moving=new URLSearchParams(location.search).get('tour')==='1'&&!matchMedia('(prefers-reduced-motion: reduce)').matches, touring=false, walkTime=0,lastFrame=0;
function motionLabel(){motion.textContent=moving?'暂停海风':'开启海风'}
motionLabel();
motion.onclick=()=>{moving=!moving;motionLabel()};
function stopWalk(){touring=false;walk.setAttribute('aria-pressed','false');walk.textContent='镜头漫游'}
const cameraRail=new T.CatmullRomCurve3([[.2,3.0,14.8],[-.4,2.4,11.8],[.52,1.9,8],[-.3,1.56,5.4],[-1.2,1.62,4.4]].map(local));
const sightRail=new T.CatmullRomCurve3([[0,1.08,2.65],[0,1,1.4],[0,1.13,.6],[-.52,1.18,-.15],[-.62,1.16,-.45]].map(local));
walk.onclick=()=>{
 if(touring){stopWalk();return}
 setView(0);touring=true;walkTime=0;walk.textContent='停止漫游';walk.setAttribute('aria-pressed','true')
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

photo.onclick=()=>{
 plate.hidden=!plate.hidden;
 photo.setAttribute('aria-pressed',String(!plate.hidden));
 photo.textContent=plate.hidden?'AI 写实表现':'返回 3D';
 if(!plate.hidden)plate.src='./photo'+activePlan+'.jpg';
};
function select(i){
 const sceneLink=document.querySelector('#scene-section');
 const address=new URL(sceneLink.href);
 address.searchParams.set('plan',['crescent','twin','meadow'][i]);sceneLink.href=address.href;
 document.querySelector('#prop-section').href='./viewer.html?section=props&plan='+address.searchParams.get('plan');
 renderer.shadowMap.needsUpdate=true;activePlan=i;if(!plate.hidden)plate.src='./photo'+i+'.jpg';plans.forEach((g,j)=>g.visible=j===i);planBtns.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));if(viewBtns[3].getAttribute('aria-pressed')==='true')setView(3);else draw()}
async function init(){
 const [venue,sky,backdrop,,...config]=await Promise.all([new GLTFLoader().loadAsync('./venue-web.glb',event=>{
  const loaded=(event.loaded/1048576).toFixed(1);
  document.querySelector('#status').textContent=event.lengthComputable && event.loaded>=event.total?'正在准备花材与光照…':'正在下载场地 · '+loaded+' MB';
 }),new HDRLoader().loadAsync('./sky.hdr'),new T.TextureLoader().loadAsync('./materials/海天暮色.jpg'),loadMaterials(),...[0,1,2].map(i=>fetch('./plan'+i+'.json').then(r=>r.json()))]);
 sky.mapping=T.EquirectangularReflectionMapping;scene.environment=sky;scene.environmentRotation.y=1.9;scene.environmentIntensity=.47;
 backdrop.colorSpace=T.SRGBColorSpace;
 const dome=new T.Mesh(new T.SphereGeometry(9000,96,48),new T.ShaderMaterial({
  uniforms:{plate:{value:backdrop},breezeTime},side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D plate;uniform float breezeTime;varying vec3 ray;void main(){
   vec3 d=normalize(ray);float u=atan(d.x,-d.z)/2.6+.46;
   vec2 uv=vec2(1.-abs(mod(u,2.)-1.),clamp(asin(d.y)/1.1+.5,0.,1.));
   float water=smoothstep(.001,.052,-d.y);
   float swell=sin(uv.x*79.+uv.y*102.+breezeTime*.72)+.4*sin(uv.y*211.-uv.x*67.-breezeTime*.94);
   uv+=water*vec2(.0012*swell,.0007*sin(uv.x*119.+uv.y*144.+breezeTime));
   gl_FragColor=texture2D(plate,uv);
   float glint=pow(max(0.,sin(uv.y*1130.+swell*2.2+breezeTime*1.7)),9.);
   gl_FragColor.rgb+=vec3(.18,.11,.057)*water*glint*exp(-pow((uv.x-.531)*15.,2.));gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.85,.81,.79),.13);
   #include <colorspace_fragment>
  }`}));
 dome.renderOrder=-10;scene.add(dome);
 const lawns=[],stones=[],toned=new Set();
 venue.scene.updateMatrixWorld(true);
 venue.scene.traverse(o=>{
  if(!o.isMesh)return;
  o.receiveShadow=true;
  const name=o.name+' '+o.parent.name;
  if(o.userData.surface==='shoreOverlay'||o.userData.surface==='ocean'||o.name==='海面')o.visible=false;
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
 scene.add(venue.scene,...buildInstancedWiFiGrass(lawns,stones));
 config.forEach(c=>{const g=makePlan(c);plans.push(g);scene.add(g)});
 planBtns.forEach((b,i)=>b.onclick=()=>select(i));viewBtns.forEach((b,i)=>b.onclick=()=>setView(i));
 const params=new URLSearchParams(location.search);
 const initial=['crescent','twin','meadow'].indexOf(params.get('plan'));
 ready=true;select(Math.max(0,initial));setView(params.get('view')==='petals'?3:params.get('view')==='flowers'?1:0);document.querySelector('#status').hidden=true;renderer.shadowMap.autoUpdate=false;if(params.get('tour')==='1'&&moving)walk.click();requestAnimationFrame(animate);
}
init().catch(e=>{document.querySelector('#status').textContent='加载失败 · '+e.message;document.querySelector('#status').title=e.stack;console.error(e)});
