import * as T from 'three';

const v=(x,y,z)=>new T.Vector3(x,y,z);
const mix=(a,b,t)=>a.clone().lerp(b,t);

// Assemble repeated botanical parts into a single instanced buffer per specimen.
function specimen(){
 const positions=[],colors=[],uv=[],indices=[];
 function patch(rows,columns,point){
  const base=positions.length/3;
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
   const [p,c]=point(j/rows,i/columns);
   uv.push(i/columns,j/rows);positions.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);
   if(j&&i){
    const k=base+j*(columns+1)+i;
    indices.push(k-columns-2,k-columns-1,k,k-columns-2,k,k-1);
   }
  }
 }
 function stem(a,b,r,c){
  const direction=b.clone().sub(a).normalize();
  const q=new T.Quaternion().setFromUnitVectors(v(0,1,0),direction);
  patch(1,5,(t,u)=>[v(Math.cos(u*2*Math.PI)*r*(1-.3*t),0,Math.sin(u*2*Math.PI)*r*(1-.3*t)).applyQuaternion(q).add(mix(a,b,t)),c]);
 }
 function finish(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
 }
 return {patch,stem,finish};
}

export function hydrangea(phase){
 const s=specimen(),stemColor=new T.Color('#82927a'),bud=new T.Color('#c7c7ac');
 const blue=new T.Color('#879ec2'),cream=new T.Color('#e3e8eb'),violet=new T.Color('#b0aac5');
 for(let k=0;k<49;k++){
  const a=k*2.39996+phase+.08*Math.sin(1.7*k+phase),z=1-1.82*(k+.45)/49,r=Math.sqrt(1-z*z);
  const n=v(r*Math.cos(a),r*Math.sin(a),z);
  const center=n.clone().multiplyScalar(.80+.065*Math.sin(k*7.1+phase));
  const rotation=new T.Quaternion().setFromUnitVectors(v(0,0,1),n);
  s.stem(center.clone().multiplyScalar(.48),center,.012,stemColor);
  const tint=blue.clone().lerp(violet,.25+.23*Math.sin(k+phase)).lerp(cream,.36+.28*Math.sin(1.79*k));
  for(let l=0;l<4;l++){
   const angle=l*Math.PI/2+k*.87+.24*Math.sin(k+l+phase);
   const length=.255+.058*Math.sin(k*2.73+l+phase);
   s.patch(3,4,(t,u)=>{
    const side=u*2-1;
    const width=length*.52*(.04+Math.sin(Math.PI*t)**.7);
    const x=length*t*(1-.16*side*side),y=side*width;
    const p=v(x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle),
     length*(.20*t+.30*side*side*Math.sin(t*Math.PI)-.20*t*t));
    return [p.applyQuaternion(rotation).add(center),mix(tint,cream,.55*t+.15*Math.abs(side))];
   });
  }
  s.stem(center,center.clone().addScaledVector(n,.033),.018,bud);
 }
 return s.finish();
}

export function eucalyptus(phase){
 const s=specimen(),wood=new T.Color('#8a7555'),vein=new T.Color('#a6b09a');
 const axis=t=>v(.10*Math.sin(t*2.3+phase)*t,t,.14*t*t);
 for(let k=0;k<6;k++){
  s.stem(axis(k/6),axis((k+1)/6),.009*(1-k*.105),wood);
  for(const sign of [-1,1]){
   const h=(k+.62)/6,join=axis(h),az=phase+k*1.61+(sign<0?Math.PI:0);
   const radial=v(Math.cos(az),.25,Math.sin(az)).normalize();
   const cross=v(-Math.sin(az),.16*Math.sin(k+phase),Math.cos(az));
   const foot=join.clone().addScaledVector(radial,.055);
   s.stem(join,foot,.0045,wood);
   const len=.23-.073*h+.024*Math.sin(k*2+phase);
   const hue=new T.Color('#536f64').lerp(new T.Color('#9bb099'),.23+.22*Math.sin(az));
   s.patch(7,6,(t,u)=>{
    const side=2*u-1,span=Math.sin(Math.PI*t)**.74;
    const p=foot.clone().addScaledVector(radial,t*len).addScaledVector(cross,side*span*len*.38);
    p.y+=len*(.25*Math.sin(Math.PI*t)-.21*t*t+.095*side*side*span+.09*side*t);
    const tone=hue.clone().multiplyScalar(.83+.20*t+.075*side);
    if(Math.abs(side)<.01)tone.lerp(vein,.47);
    return [p,tone];
   });
  }
 }
 return s.finish();
}

export function flowerSpike(phase,plume){
 const s=specimen(),green=new T.Color(plume?'#b49b72':'#859779');
 const baseColor=new T.Color(plume?'#c6ad87':'#9cafcf');
 const tipColor=new T.Color(plume?'#f2e2c6':'#eee9f1');
 const axis=t=>v(.19*t*t*Math.cos(phase),t-.095*t**3,.15*t*t*Math.sin(phase));
 for(let i=0;i<12;i++)s.stem(axis(i/12),axis((i+1)/12),.007*(1-.8*i/12),green);
 const count=plume?94:22;
 for(let i=0;i<count;i++){
  const t=(i+.5)/count,h=.22+.75*t,ang=i*2.39996+phase+.24*Math.sin(i);
  const radial=v(Math.cos(ang),0,Math.sin(ang)),side=v(-radial.z,0,radial.x);
  const root=axis(h),scale=(1-.72*t)*(.88+.15*Math.cos(i*3.71));
  if(plume){
   // Fine overlapping, rising spikelets fan out and droop at their ends.
   const len=.19*scale+.035;
   for(let k=0;k<4;k++){
    s.patch(5,2,(f,u)=>{
     const p=root.clone().addScaledVector(radial,len*(.45+.09*k)*f)
      .addScaledVector(side,len*((k-1.5)*.12*f+(u-.5)*.044*Math.sin(Math.PI*f)));
     p.y+=len*(1.2*f-.39*f*f);
     return [p,mix(baseColor,tipColor,.32+.6*f)];
    });
   }
  }else{
   const center=root.clone().addScaledVector(radial,.066*scale);
   center.y+=.024*scale;
   s.stem(root,center,.004,green);
   const up=v(0,1,0);
   for(let j=0;j<5;j++){
    const a=j*2*Math.PI/5+.45*Math.cos(i);
    const along=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
    const across=side.clone().multiplyScalar(-Math.sin(a)).addScaledVector(up,Math.cos(a));
    s.patch(5,6,(f,u)=>{
     const p=center.clone().addScaledVector(along,.063*scale*f)
      .addScaledVector(across,(u-.5)*.064*scale*Math.sin(Math.PI*f)**.64)
      .addScaledVector(radial,.037*scale*Math.sin(f*1.9));
     return [p,mix(baseColor,tipColor,.32+.45*f+.13*Math.sin(i+j))];
    });
   }
  }
 }
 return s.finish();
}
