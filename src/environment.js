import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {LANES,RAIL,TUNNEL_LEN,WORK_LEN,world,cx,dcx,hash,tunnelS,tollS,pumpS,camS,workS,workLane,openLane,nextIndex,leftLimit,puddle,inTunnel,rumbles,closedLane,CARS} from './config.js';
import {signTexture} from './textures.js';
import {createPlayerCar,disposeCar} from './vehicles.js';
import {createWetRoad,createWater,swayMaterial} from './tsl.js';
const std=(color,roughness=.7,metalness=0,o={})=>new THREE.MeshStandardMaterial({color,roughness,metalness,...o});
const glow=(c,i=2)=>new THREE.MeshStandardMaterial({color:0x111111,emissive:c,emissiveIntensity:i});
const add=(p,geo,mat,x=0,y=0,z=0,ry=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.y=ry;m.receiveShadow=true;p.add(m);return m};
const bx=(p,w,h,d,mat,x,y,z)=>add(p,new THREE.BoxGeometry(w,h,d),mat,x,y,z);
const merge=list=>mergeGeometries(list.map(g=>g.index?g.toNonIndexed():g));
const flat=(w,d)=>{const g=new THREE.PlaneGeometry(w,d);g.rotateX(-Math.PI/2);return g};

const noise=(x,z)=>{const i=Math.floor(x),j=Math.floor(z),f=x-i,g=z-j,u=f*f*(3-2*f),v=g*g*(3-2*g),h=(a,b)=>hash(a*57+b*131),m=(a,b,t)=>a+(b-a)*t;
 return m(m(h(i,j),h(i+1,j),u),m(h(i,j+1),h(i+1,j+1),u),v)};
function mound(seg,shape){const g=flat(2,2,seg),q=new THREE.PlaneGeometry(2,2,seg,seg);q.rotateX(-Math.PI/2);g.dispose();const p=q.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,shape(x,z,Math.min(1,Math.hypot(x,z))))}q.computeVertexNormals();return q}
function mountain(snow){const g=mound(40,(x,z,r)=>{const ridge=(1-Math.abs(noise(x*3+7,z*3+3)*2-1))**2,fine=noise(x*9,z*9);return Math.pow(1-r,.8)*(.45+.42*ridge+.13*fine)-.5});
 const p=g.attributes.position,cols=new Float32Array(p.count*3),low=new THREE.Color(snow?0x5d5c63:0x2f4c3a),high=new THREE.Color(snow?0xeef3fa:0x66705c),c=new THREE.Color();
 for(let i=0;i<p.count;i++){const h=p.getY(i)+.5,t=snow?THREE.MathUtils.smoothstep(h+noise(p.getX(i)*12,p.getZ(i)*12)*.16,.46,.56):THREE.MathUtils.smoothstep(h,.35,.8);c.copy(low).lerp(high,t).toArray(cols,i*3)}
 g.setAttribute('color',new THREE.BufferAttribute(cols,3));return g}
function lumpy(detail){const g=new THREE.IcosahedronGeometry(1,detail),p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=.7+.55*noise(x*1.7+z*1.1+5,y*1.7-z*.9+9)+.2*noise(x*5+z*3,y*5+z*4);p.setXYZ(i,x*k,Math.max(y*k,-.6),z*k)}
 g.computeVertexNormals();return g}

class Strip{
 constructor(scene,cross,mat,ds=4,rows=170,v=24){Object.assign(this,{cross,ds,rows,v});const n=cross.length,g=this.g=new THREE.BufferGeometry(),idx=[];
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*rows*3),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*rows*2),2));
  for(let i=0;i<rows-1;i++)for(let j=0;j<n-1;j++){const a=i*n+j;idx.push(a,a+1,a+n,a+1,a+n+1,a+n)}
  g.setIndex(idx);this.mesh=new THREE.Mesh(g,mat);this.mesh.frustumCulled=false;this.mesh.receiveShadow=true;scene.add(this.mesh)}
 update(ps,a=-1e9,b=1e9){const p=this.g.attributes.position,u=this.g.attributes.uv,base=Math.floor((ps-48)/this.ds)*this.ds,wrap=Math.floor(base/this.v)*this.v,n=this.cross.length,c0=cx(ps);
  for(let i=0;i<this.rows;i++){const s=Math.max(a,Math.min(b,base+i*this.ds)),ox=cx(s)-c0;for(let j=0;j<n;j++){const q=this.cross[j],k=i*n+j;p.setXYZ(k,ox+q[0],q[1],ps-s);u.setXY(k,q[2],(s-wrap)/this.v)}}
  p.needsUpdate=u.needsUpdate=true;this.g.computeVertexNormals()}
}
const D=new THREE.Object3D(),O={};
class Layer{
 constructor(scene,geo,mat,count,spacing,show,fn){this.m=new THREE.InstancedMesh(geo,mat,count);this.m.frustumCulled=false;Object.assign(this,{count,spacing,show,fn});scene.add(this.m)}
 update(ps){if(!this.m.visible)return;const i0=Math.floor((ps-48)/this.spacing),c0=cx(ps);
  for(let k=0;k<this.count;k++){const i=i0+k,s=i*this.spacing;O.lat=O.y=O.ry=O.ds=O.rz=0;O.sx=O.sy=O.sz=1;
   if(i>=-20&&this.fn(i,s,O)){const q=s+O.ds;D.position.set(cx(q)-c0+O.lat,O.y,ps-q);D.rotation.set(0,O.ry-Math.atan(dcx(q)),O.rz);D.scale.set(O.sx,O.sy,O.sz)}else D.scale.setScalar(0);
   D.updateMatrix();this.m.setMatrixAt(k,D.matrix)}
  this.m.instanceMatrix.needsUpdate=true}
}
function fronds(n,len,w,droop){const list=[];for(let i=0;i<n;i++){const g=new THREE.PlaneGeometry(len,w,8,1);g.translate(len/2,0,0);g.rotateX(-Math.PI/2);const p=g.attributes.position;
  for(let j=0;j<p.count;j++){const t=p.getX(j)/len;p.setY(j,p.getY(j)+Math.sin(t*2)*len*.28-t*t*len*droop)}g.rotateY(i*6.283/n+i%2*.3);g.computeVertexNormals();list.push(g)}return merge(list)}
function cards(size,list){return merge(list.flatMap(([x,y,z,s])=>[0,1.05,2.1].map(a=>{const g=new THREE.PlaneGeometry(size*s,size*s*.8);g.rotateY(a);g.translate(x,y,z);return g})))}
function trunk(h,r0,r1,bend){const g=new THREE.CylinderGeometry(r1,r0,h,8,8);g.translate(0,h/2,0);const p=g.attributes.position;for(let i=0;i<p.count;i++){const t=p.getY(i)/h;p.setX(i,p.getX(i)+bend*t*t)}g.computeVertexNormals();return g}


export class Highway{
 constructor(scene,T){this.scene=scene;this.trees=1;this.bumps=[];this.time=0;const is=k=>b=>!!b[k],veg=(...v)=>b=>v.includes(b.veg),all=()=>true;
  this.wet=createWetRoad({color:0xffffff,roughness:.8,metalness:.08,map:T.road.map,normalMap:T.road.normal,roughnessMap:T.road.rough});this.roadMat=this.wet.material;
  const conc=std(0xb4b4ac,.82,0,{map:T.concrete.map,normalMap:T.concrete.normal}),steel=std(0x9a9088,.45,.75,{map:T.concrete.map}),dark=std(0x16181c,.6,.4),
   ground=this.groundMat=std(0xffffff,1,0,{map:T.ground.map,normalMap:T.ground.normal}),should=this.shoulderMat=std(0xffffff,1,0,{map:T.ground.map,normalMap:T.ground.normal}),
   rock=this.rockMat=std(0xffffff,.95,0,{map:T.rock.map,normalMap:T.rock.normal,flatShading:true});
  const strip=(...a)=>new Strip(scene,...a);
  this.strips=[strip([[-12.3,0,0],[-.3,0,1]],this.roadMat),strip([[.3,0,1],[12.3,0,0]],this.roadMat),strip([[-13.4,-.05,0],[-12.3,-.004,.3]],should),strip([[12.3,-.004,0],[13.4,-.05,.3]],should),strip([[-.3,-.004,0],[.3,-.004,.2]],conc)];
  this.left=strip([[-90,-.25,0],[-13.4,-.08,9]],ground);this.right=strip([[13.4,-.1,0],[13.6,-.3,.3],[22,-.35,1],[120,-.4,12]],ground);
  this.water=createWater(new THREE.Color(0xffd8a0));
  this.seaR=strip([[15,-1,0],[60,-1,45],[420,-1,405]],this.water.material,4,170,24);this.seaL=strip([[-420,-1,405],[-60,-1,45],[-15,-1,0]],this.water.material,4,170,24);
  this.apron=new Strip(scene,[[-24,.008,0],[-12.3,.008,.9]],conc,3,50,12);
  const arch=[];for(let j=0;j<=20;j++){const a=Math.PI*(1-j/20);arch.push([Math.cos(a)*14,Math.max(0,Math.sin(a))**.6*8.2,j/3])}
  this.tunnel=new Strip(scene,arch,std(0x8a8378,.9,0,{map:T.concrete.map,normalMap:T.concrete.normal,side:THREE.DoubleSide,emissive:0x2a1704}),5,120,12);
  const L=(geo,mat,n,sp,show,fn)=>new Layer(scene,geo,mat,n,sp,show,fn),open=s=>!inTunnel(s)&&leftLimit(s)>-RAIL-1,side=i=>i&1?1:-1,keep=i=>hash(i+11)<=this.trees;
  const hz=std(0xffffff,.8,0,{map:T.hazard}),rockA=lumpy(3),rockB=lumpy(2);
  const peak=(i,s,o)=>{o.lat=side(i)*(120+hash(i)*70);o.sx=o.sz=48+hash(i+4)*38;o.sy=45+hash(i+9)*55;o.y=o.sy/2-22;o.ry=hash(i+6)*6;return true};
  const peakMat=std(0xffffff,1,0,{vertexColors:true});
  this.layers=[
   L(new THREE.BoxGeometry(.7,.95,3.96),[hz,hz,conc,conc,conc,conc],130,4,all,()=>{O.y=.45;return true}),
   L(new THREE.BoxGeometry(.09,.32,4.02),steel,340,2,all,(i,s,o)=>{const d=side(i);o.ds=d<0?0:-2;o.lat=d*(RAIL+.14);o.y=.66;return d>0||leftLimit(s)>-RAIL-.1}),
   L(new THREE.BoxGeometry(.12,.75,.12),dark,340,2,all,(i,s,o)=>{const d=side(i);o.lat=d*(RAIL+.22);o.y=.37;return d>0||leftLimit(s)>-RAIL-.1}),
   L(new THREE.BoxGeometry(.13,.03,.18),glow(0xffe29a,1.2),260,2.4,all,(i,s,o)=>{o.lat=[-11.1,-7.5,-4,4,7.5,11.1][((i%6)+6)%6];o.y=.02;return true}),
   L(new THREE.BoxGeometry(.4,.7,.25),std(0xe8c22a,.8),8,100,all,(i,s,o)=>{o.lat=-13;o.y=.35;return open(s)}),
   L(new THREE.CylinderGeometry(.55,.55,1.2,10,1,true),std(0x77756c,.9,0,{side:THREE.DoubleSide,map:T.concrete.map}),10,60,b=>!b.viaduct,(i,s,o)=>{o.lat=side(i)*14.4;o.y=-.15;o.rz=Math.PI/2;return open(s)}),
   L(new THREE.CylinderGeometry(.09,.14,8,8),dark,24,30,all,(i,s,o)=>{o.lat=side(i)*13;o.y=4;return open(s)}),
   L(new THREE.BoxGeometry(2.6,.12,.25),dark,24,30,all,(i,s,o)=>{o.lat=side(i)*11.8;o.y=8;return open(s)}),
   L(new THREE.BoxGeometry(.75,.12,.4),this.lampMat=glow(0xffa630,3),24,30,all,(i,s,o)=>{o.lat=side(i)*10.6;o.y=7.9;return open(s)}),
   L(new THREE.BoxGeometry(.2,.3,1.6),glow(0xffa232,2.4),140,6,is('tunnel'),(i,s,o)=>{o.lat=side(i)*12.7;o.y=4.5;return inTunnel(s)}),
   L(new THREE.CylinderGeometry(1.1,1.4,22,10),conc,24,30,is('viaduct'),(i,s,o)=>{o.lat=i&1?10.5:-10.5;o.y=-11.6;return true}),
   L(rockA,rock,90,8,is('cliff'),(i,s,o)=>{if(!open(s)||!open(s+40)||!open(s-40)||hash(i)>.88)return false;o.sx=6+hash(i+1)*7;o.sy=(world.biome.sea?3:7)+hash(i+2)*(world.biome.sea?5:16);o.sz=8;o.lat=-20-o.sx-hash(i+3)*5;o.y=o.sy*.3;o.ry=hash(i)*6;return true}),
   L(rockB,rock,70,10,b=>b.boulders||b.veg==='rock'||b.dunes,(i,s,o)=>{if(!open(s)||hash(i)>.55)return false;const far=world.biome.dunes?.4:1;o.lat=side(i)*(18+hash(i+2)*40);o.sx=(1+hash(i+3)*6)*far;o.sy=(1+hash(i+5)*5)*far;o.sz=3*far;o.y=o.sy*.3+(o.lat>0?world.biome.drop*.9:0);o.ry=i;return true}),
   L(mound(28,(x,z,r)=>(1-r*r)**2*(.86+.14*Math.sin(x*9+z*4+noise(x*3,z*3)*4))),std(0xc8985a,1,0,{map:T.ground.map}),36,26,is('dunes'),(i,s,o)=>{o.lat=side(i)*(55+hash(i)*50);o.sx=28+hash(i+1)*20;o.sy=4+hash(i+2)*11;o.sz=34;o.y=-1;o.ry=hash(i)*3;return true}),
   L(mountain(false),peakMat,40,24,b=>b.peaks&&!b.snow,peak),
   L(mountain(true),peakMat,40,24,is('snow'),peak),
   L(trunk(7,.3,.16,1.6),std(0x6d5940,.95),90,7,veg('palm'),(i,s,o)=>this.tree(i,s,o)),
   L(fronds(11,3.8,1.25,.5),swayMaterial({color:0xffffff,roughness:.8,map:T.frond,alphaTest:.35,side:THREE.DoubleSide}),90,7,veg('palm'),(i,s,o)=>{const ok=this.tree(i,s,o);o.y+=7*o.sy;o.lat+=1.6*o.sx*Math.cos(o.ry);o.ds=1.6*o.sx*Math.sin(o.ry);return ok}),
   L(fronds(7,2.6,1.1,.55),swayMaterial({color:0xffffff,roughness:.6,map:T.banana,alphaTest:.35,side:THREE.DoubleSide}),60,9,is('banana'),(i,s,o)=>{if(!open(s)||!keep(i))return false;o.lat=side(i)*(14.6+hash(i+4)*1.6);o.y=1.2;o.ry=i;return true}),
   L(merge([trunk(5,.9,.6,0),...[0,1,2,3,4].map(k=>{const g=trunk(4.5,.14,.09,0);g.translate(Math.cos(k*1.25)*1.5,0,Math.sin(k*1.25)*1.5);return g})]),std(0x5a4a38,1),24,26,veg('banyan'),(i,s,o)=>this.tree(i,s,o)),
   L(cards(5,[[0,6.5,0,1],[3,5.8,1,.8],[-3,5.6,-1,.8],[1,7.6,-2,.7],[-1.5,7.2,2,.75]]),swayMaterial({color:0xffffff,roughness:.9,map:T.leaves,alphaTest:.45,side:THREE.DoubleSide}),24,26,veg('banyan'),(i,s,o)=>this.tree(i,s,o)),
   L(cards(3.4,[[0,2,0,1],[1,3.2,.5,.8],[-1.1,2.8,-.4,.75],[.2,4.1,-.2,.6]]),swayMaterial({color:0xffffff,roughness:.9,map:T.leaves,alphaTest:.45,side:THREE.DoubleSide}),220,3.2,b=>['leaf','palm','banyan'].includes(b.veg),(i,s,o)=>{if(!open(s)||!keep(i))return false;const l=hash(i+5)>.45;o.lat=l?-16-hash(i)*14:17+hash(i)*22;o.sx=o.sy=o.sz=.6+hash(i+2)*.8;o.y=l?-.3:world.biome.drop*.8-.3;o.ry=i;return !(world.biome.sea&&o.lat>0)}),
   L(rockB,std(0x8fbf7a,.9,0,{map:T.tea,flatShading:true}),300,1.4,is('tea'),(i,s,o)=>{if(!open(s))return false;const row=((i%5)+5)%5,l=i%2===0;o.lat=(l?-1:1)*(15+row*2.6);o.y=l?.3+row*.7:-row*1.4;o.sx=1.2;o.sy=.75;o.sz=1.1;return true}),
   L(cards(1.6,[[0,.6,0,1]]),std(0x9a8a54,1,0,{map:T.leaves,alphaTest:.5,side:THREE.DoubleSide}),110,4,veg('scrub','palm','rock'),(i,s,o)=>{if(!open(s)||hash(i)>.5)return false;o.lat=side(i)*(14+hash(i+3)*8);o.sx=o.sy=o.sz=.5+hash(i+8);return !(world.biome.sea&&o.lat>0)}),
   L(flat(17,11),std(0xc9d23c,1,0,{map:T.ground.map}),30,12,is('fields'),(i,s,o)=>{o.lat=side(i)*(26+(i%3?0:18));o.y=.02;return open(s)&&i%4<2}),
   L(flat(17,11),std(0x4fae3a,1,0,{map:T.ground.map}),30,12,is('fields'),(i,s,o)=>{o.lat=side(i)*(26+(i%3?18:0));o.y=.03;return open(s)&&i%4>=2}),
   L(new THREE.BoxGeometry(.6,1.7,7.8),std(0x586248,1,0,{map:T.concrete.map}),30,8,is('walls'),(i,s,o)=>{o.lat=side(i)*13.7;o.y=.75;return open(s)&&hash(i)<.55}),
   L(flat(.24,.14),std(0x8a6a22,.8,0,{side:THREE.DoubleSide}),220,1.3,is('leaves'),(i,s,o)=>{o.lat=hash(i)<.5?-12+hash(i+1)*2:hash(i+2)*24-12;o.y=.025;o.ry=hash(i+3)*7;return true}),
   L(flat(1,1),new THREE.MeshStandardMaterial({color:0xc9a46c,map:T.glow,transparent:true,depthWrite:false,roughness:1}),60,5,b=>b.dunes||(b.sea&&!b.both)||b.snow,(i,s,o)=>{o.lat=side(i)*(10.5+hash(i)*2.5);o.y=.018;o.sx=2+hash(i+1)*3.5;o.sz=4+hash(i+2)*8;return true}),
   L(new THREE.BoxGeometry(1,1,1),std(0x1b222e,.6,.3,{emissive:0xffffff,emissiveMap:T.city,emissiveIntensity:.9}),60,12,is('city'),(i,s,o)=>{o.lat=side(i)*(32+hash(i)*45);o.sx=o.sz=9+hash(i+1)*8;o.sy=18+hash(i+2)*55;o.y=o.sy/2-10;return true}),
   L(merge([(()=>{const g=new THREE.BoxGeometry(44,1.2,9);g.translate(0,9.8,0);return g})(),...[-17,17].map(x=>{const g=new THREE.BoxGeometry(1.6,20,2);g.translate(x,0,0);return g})]),conc,4,220,is('city'),(i,s,o)=>open(s)),
   L(merge([...[-13.6,13.6].map(x=>{const g=new THREE.BoxGeometry(1.2,52,1.6);g.translate(x,16,0);return g}),...[-13.6,13.6].flatMap(x=>[1,2,3,4,5].flatMap(k=>[-1,1].map(d=>{const len=Math.hypot(k*16,38-k*2),g=new THREE.CylinderGeometry(.07,.07,len,5);g.rotateX(d*Math.atan2(k*16,38-k*2));g.translate(x,(38-k*2)/2+1,d*k*8);return g})))]),std(0xe8eef4,.5,.3,{emissive:0x22344a}),4,220,is('cables'),()=>true),
   L(new THREE.BoxGeometry(24,.015,.35),std(0x22252a,.3,.9),14,24,b=>b.viaduct,()=>{O.y=.012;return true}),
   L(this.flagGeo(),new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1}),8,70,is('flags'),(i,s,o)=>{o.y=7.2+Math.sin(i+this.time*2)*.08;return open(s)}),
   L(new THREE.ConeGeometry(.28,.85,8),std(0xff5a12,.5,0,{emissive:0x551500}),80,4,all,(i,s,o)=>{const lane=closedLane(s,48);if(lane<0)return false;const a=workS(nextIndex(workS,s-WORK_LEN)),t=Math.min(1,(s-a+48)/48),d=lane?1:-1;o.lat=LANES[lane]-d*1.75+d*3.4*(1-t);o.y=.42;return true}),
   L(new THREE.BoxGeometry(10.8,.08,.5),std(0xe0b01c,.6),24,5,all,(i,s,o)=>{o.lat=LANES[1];o.y=.035;return this.bumps.some(r=>Math.abs(r-s)<2.5)})];
  const disc=new THREE.CircleGeometry(1,22);disc.rotateX(-Math.PI/2);
  this.layers.push(L(disc,new THREE.MeshStandardMaterial({color:0x050506,transparent:true,opacity:.45,roughness:.2,depthWrite:false}),40,3,all,(i,s,o)=>{const t=tollS(nextIndex(tollS,s-40)),p=pumpS(nextIndex(pumpS,s-40));if(Math.abs(s-t)>45&&Math.abs(s-p)>35)return false;o.lat=LANES[((i%3)+3)%3]+hash(i)-.5;o.y=.014;o.sx=.2+hash(i+1)*.5;o.sz=.4+hash(i+2);return true}));
  this.lampGlowMat=new THREE.MeshBasicMaterial({map:T.glow,color:0xff8c1a,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false});
  this.layers.push(L(flat(1,1),this.lampGlowMat,24,30,all,(i,s,o)=>{o.lat=side(i)*8;o.y=.03;o.sx=2.4;o.sz=17;return !inTunnel(s)}));
  this.features(T,conc,steel,dark)}
 flagGeo(){const list=[],cols=[0x2456c8,0xf2f2f2,0xc8242c,0x1f9a4a,0xf2c21a];for(let k=0;k<30;k++){const g=new THREE.PlaneGeometry(.65,.5).toNonIndexed(),x=-14+k*.97;g.translate(x,-Math.cos(x/14*1.57)*1.1,0);const c=new THREE.Color(cols[k%5]),a=[];for(let i=0;i<g.attributes.position.count;i++)a.push(c.r,c.g,c.b);g.setAttribute('color',new THREE.Float32BufferAttribute(a,3));list.push(g)}return mergeGeometries(list)}
 tree(i,s,o){if(inTunnel(s)||leftLimit(s)<-RAIL-1||hash(i+11)>this.trees)return false;const d=i&1?1:-1;o.lat=d*(d<0?15.5:17)+d*hash(i+1)*6;o.y=(d>0?world.biome.drop*.6:0)-.4;o.ry=hash(i)*6.3;o.sx=o.sy=o.sz=.8+hash(i+2)*.45;return !(world.biome.sea&&d>0&&!world.biome.viaduct&&hash(i)>.35)}
 features(T,conc,steel,dark){const S=this.scene,group=()=>{const g=new THREE.Group();S.add(g);return g};
  const sign=(p,lines,w,h,x,y,z,bg)=>add(p,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:signTexture(lines,bg,512,Math.round(512*h/w))}),x,y,z);
  const red=std(0xc41f24,.5),yellow=std(0xf2c21a,.5),white=std(0xeeeeee,.6);
  const toll=this.toll=group();bx(toll,28,.7,11,dark,0,6.6,0);bx(toll,26,.1,9,glow(0xffb65c,1.3),0,6.2,0);
  for(const x of [-13,13,-11.2,-7.5,-4,-.6]){bx(toll,.55,6.4,.55,conc,x,3.2,0);if(x<0&&x>-12)for(let y=0;y<4;y++)bx(toll,.4,.25,.4,y%2?dark:yellow,x,.12+y*.25,4)}
  this.booms=[];this.arrows=[];this.arrowTex=[signTexture(['✕'],'#7a0d0d',128,128),signTexture(['↑'],'#087a34',128,128)];
  for(const x of LANES){const p=new THREE.Group();p.position.set(x-1.6,1.15,1);toll.add(p);for(let i=0;i<8;i++)bx(p,.4,.14,.1,i%2?red:white,.2+i*.4,0,0);this.booms.push(p);this.arrows.push(add(toll,new THREE.PlaneGeometry(1.4,1.4),new THREE.MeshBasicMaterial({map:this.arrowTex[0]}),x,5.3,5.6))}
  sign(toll,['FASTag TOLL PLAZA'],11,1.6,-6,7.8,5.6);
  const pump=this.pump=group();bx(pump,9,.45,14,white,-19,5.2,0);bx(pump,8,.08,13,glow(0xfff1cf,1.6),-19,4.94,0);bx(pump,9.1,.18,14.1,glow(0x12a06a,1.2),-19,5.45,0);
  for(const z of [-5,5])bx(pump,.35,5,.35,steel,-19,2.5,z);for(const z of [-3,0,3]){bx(pump,.8,1.7,.55,white,-19.6,.85,z);bx(pump,.05,.45,.4,glow(0x35ff9a,1),-19.17,1.3,z)}
  bx(pump,6,3.2,11,conc,-28,1.6,0);bx(pump,.06,1.7,8,glow(0xffc773,1.1),-24.97,1.4,0);sign(pump,['FUEL • AIR • REPAIR'],7,1.2,-19,6.4,7.1,'#0a5c46');
  const gantry=()=>{const g=group();for(const x of [-13.4,13.4])bx(g,.35,7.6,.35,dark,x,3.8,0);for(const y of [6.6,7.6])bx(g,27,.14,.14,steel,0,y,0);for(let x=-13;x<13;x+=1.3){const b=bx(g,.07,1.5,.07,steel,x+.6,7.1,0);b.rotation.z=(Math.round(x/1.3)&1?1:-1)*.75}return g};
  this.sign=gantry();sign(this.sign,['NEXT CITY  96 km','↑ KEEP LEFT'],9,2.2,-6,7,.2);this.cam=gantry();sign(this.cam,['SPEED CAMERA  120'],6,1,-6,6.3,.2,'#174a8c');
  this.flashes=LANES.map(x=>{bx(this.cam,.7,.45,.5,dark,x,7,.3);return add(this.cam,new THREE.PlaneGeometry(3.5,3.5),new THREE.MeshBasicMaterial({map:T.glow,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}),x,7,.62)});
  const gate=this.gate=group();for(const x of [-12,.6])bx(gate,.6,6,.6,glow(0x00d0ff,1.4),x,3,0);sign(gate,['CHECKPOINT'],12.6,1.4,-5.7,6.4,0,'#a35a08');
  const work=this.work=group(),post=this.post=new THREE.Group();work.add(post);bx(post,.2,1.6,.2,steel,0,.8,0);
  this.boardTex=[signTexture(['ROAD WORK  ⇨⇨'],'#181200',512,192,'#ffb000'),signTexture(['⇦⇦  ROAD WORK'],'#181200',512,192,'#ffb000')];
  this.board=add(post,new THREE.PlaneGeometry(3.4,1.3),new THREE.MeshBasicMaterial({map:this.boardTex[0]}),0,2.1,.12);
  const portals=()=>{const g=group(),sh=new THREE.Shape();sh.moveTo(-38,-1);sh.lineTo(38,-1);sh.lineTo(38,24);sh.lineTo(-38,24);const h=new THREE.Path();h.moveTo(-14,-1);for(let j=0;j<=20;j++){const a=Math.PI*(1-j/20);h.lineTo(Math.cos(a)*14,Math.max(0,Math.sin(a))**.6*8.2)}h.lineTo(14,-1);sh.holes.push(h);
   add(g,new THREE.ShapeGeometry(sh),std(0x5c5e50,1,0,{map:T.rock.map,side:THREE.DoubleSide}));return g};
  this.portalA=portals();sign(this.portalA,['GHAT TUNNEL'],9,1.3,0,10,.1);this.portalB=portals();
  this.glare=add(this.portalB,new THREE.PlaneGeometry(24,11),new THREE.MeshBasicMaterial({map:T.glow,color:0xfff4dc,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),0,3,-1);
  const falls=this.falls=group();this.fallTex=T.water;const wm=new THREE.MeshBasicMaterial({map:T.water,transparent:true,depthWrite:false,color:0xd6eaf2,side:THREE.DoubleSide});
  add(falls,lumpy(4),this.rockMat,-46,8,0).scale.set(8,24,24);
  for(const z of [-9,8]){add(falls,new THREE.PlaneGeometry(5,34),wm,-36,16,z,Math.PI/2);for(let i=0;i<7;i++){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:T.glow,color:0xd8e8ee,transparent:true,opacity:.22,depthWrite:false}));m.position.set(-34+hash(i)*5,1+hash(i+2)*3,z+(hash(i+4)-.5)*9);m.scale.setScalar(6+hash(i)*5);falls.add(m)}}
  this.mists=falls.children.filter(c=>c.isSprite);
  const dh=this.dhaba=group();bx(dh,6,2.8,9,std(0xb9552d,.9,0,{map:T.concrete.map}),-22,1.4,0);bx(dh,8,.14,11,std(0x55707e,.55,.6,{map:T.concrete.map}),-21,3.1,0);bx(dh,.05,1.1,5,glow(0xffbe6a,1),-18.95,1.5,0);sign(dh,['चाय • DHABA'],5,1,-19,3.8,5.6,'#a3201c');
  for(const z of [-3,2,4]){bx(dh,.45,.5,1.4,std(0x6a4a2a,1),-17.6,.4,z);add(dh,new THREE.SphereGeometry(.09,8,6),glow(0xffc060,4),-18,2.8,z)}}
 setBiome(b){world.biome=b;for(const l of this.layers)l.m.visible=!!l.show(b);
  this.groundMat.color.set(b.ground);this.shoulderMat.color.set(b.shoulder);this.rockMat.color.set(b.snow?0xb8a894:b.sea?0xb89c7c:b.boulders||b.dunes?0xc0a692:0x8a9678);
  this.right.cross=[[13.4,-.1,0],[13.6,b.drop*.15-.2,.3],[22,b.drop*.75-.2,1],[120,b.drop-.3,12]];
  this.right.mesh.visible=!b.sea;this.left.mesh.visible=!b.both;this.seaR.mesh.visible=!!(b.sea||b.backwater);this.seaL.mesh.visible=!!(b.both||b.backwater);
  const h=b.backwater?-.2:b.drop+.5;for(const q of this.seaR.cross)q[1]=h;for(const q of this.seaL.cross)q[1]=h;
  const edge=b.backwater?24:15;this.seaR.cross[0][0]=edge;this.seaL.cross[2][0]=-edge;
  if(b.backwater){this.right.cross=[[13.4,-.1,0],[13.6,-.12,.3],[22,-.15,1],[25,-.8,3]];this.left.cross=[[-25,-.8,0],[-13.4,-.08,2]]}else this.left.cross=[[-90,-.25,0],[-13.4,-.08,9]]}
 setClimate(c){this.wet.wetness.value=c.wet;this.roadMat.roughness=1-c.wet*.3;this.lampGlowMat.opacity=c.wet*c.lamp*.55;this.lampMat.emissiveIntensity=3*c.lamp;
  const u=this.water;u.sky.value.copy(c.hor);u.top.value.copy(c.top);u.glint.value.copy(c.sun).multiplyScalar(c.sunI*.35)}
 put(g,s,ps,vis=true){const d=s-ps;g.visible=vis&&d>-60&&d<560;g.position.set(cx(s)-cx(ps),0,ps-s);g.rotation.y=-Math.atan(dcx(s))}
 update(ps,time,agents,flashT){const b=world.biome;this.time=time;this.bumps=rumbles(ps-60);
  const first=Math.floor((ps-30)/29);this.wet.scroll.value=ps%5000;
  this.wet.puddles.forEach((v,k)=>{const i=first+k,p=i>=0?puddle(i):null;if(p&&!inTunnel(p.s))v.set(cx(p.s)-cx(ps)+p.x,ps-p.s,p.rx,p.rz);else v.set(0,1e5,1,1)});
  for(const s of this.strips)s.update(ps);for(const s of [this.left,this.right,this.seaL,this.seaR])if(s.mesh.visible)s.update(ps);
  const pa=pumpS(nextIndex(pumpS,ps-90));this.apron.update(ps,pa-75,pa+70);this.apron.mesh.visible=pa-ps<560;
  const tk=Math.max(0,Math.ceil((ps-60-TUNNEL_LEN-1250)/3000)),ta=tunnelS(tk),tv=!!b.tunnel&&ta-ps<520;
  this.tunnel.mesh.visible=tv;if(tv)this.tunnel.update(ps,ta,ta+TUNNEL_LEN);this.put(this.portalA,ta,ps,!!b.tunnel);this.put(this.portalB,ta+TUNNEL_LEN,ps,!!b.tunnel);this.glare.material.opacity=inTunnel(ps)?.9:0;
  for(const l of this.layers)l.update(ps);
  const k=nextIndex(tollS,ps-40),ts=tollS(k),open=openLane(k);this.put(this.toll,ts,ps);
  this.booms.forEach((p,i)=>{const id=`${k}:${i}`,up=i===open||this.lifted===id||agents.some(a=>a.active&&!a.onc&&Math.abs(a.x-LANES[i])<1.6&&Math.abs(a.s-ts)<14);
   this.arrows[i].material.map=this.arrowTex[i===open?1:0];p.visible=this.smashed!==id;p.rotation.z+=((up?1.45:0)-p.rotation.z)*.12});
  this.put(this.pump,pa,ps);this.put(this.cam,camS(nextIndex(camS,ps-40)),ps);for(const f of this.flashes)f.material.opacity=Math.max(0,flashT*4);
  const sg=Math.floor((ps+1140)/1100)*1100+150;this.put(this.sign,sg,ps,!inTunnel(sg));const cp=Math.ceil((ps-20)/750)*750;this.put(this.gate,cp,ps,this.checkpoints&&cp>0&&!inTunnel(cp));
  const wk=nextIndex(workS,ps-WORK_LEN),lane=workLane(wk);this.put(this.work,workS(wk)-90,ps);this.post.position.x=lane?-1.2:-11.6;this.board.material.map=this.boardTex[lane?1:0];this.board.material.color.setScalar(time%.7<.45?1:.4);
  const fs=Math.floor((ps+700)/950)*950-120;this.put(this.falls,fs,ps,!!b.falls&&!inTunnel(fs)&&!inTunnel(fs-30)&&!inTunnel(fs+30)&&leftLimit(fs)>-RAIL-1);this.fallTex.offset.y=(time*.6)%1;this.mists.forEach((m,i)=>m.material.opacity=.16+.08*Math.sin(time*.8+i));
  const ds=Math.floor((ps+800)/850)*850+300;this.put(this.dhaba,ds,ps,!!b.dhaba&&leftLimit(ds)>-RAIL-1)}
}


export class Showroom{
 constructor(T){const sc=this.scene=new THREE.Scene();sc.background=new THREE.Color(0x0b0d11);this.R=11.5;this.cars=[];this.angle=0;this.target=0;this.vel=0;this.sel=0;
  const conc=std(0x8a8883,.85,0,{map:T.concrete.map,normalMap:T.concrete.normal}),dark=std(0x17191e,.5,.6),strip=glow(0xf4f8ff,2.4);
  const floor=add(sc,flat(70,70),std(0x1a1c20,.16,.45,{transparent:true,opacity:.84,roughnessMap:T.road.rough}),0,0,0);floor.renderOrder=1;
  const view=new THREE.MeshBasicMaterial({map:T.outside,color:0xbbbbbb});
  for(const [x,z,ry] of [[0,-22,0],[-26,0,Math.PI/2],[26,0,-Math.PI/2],[0,30,Math.PI]]){const w=new THREE.Group();w.position.set(x,0,z);w.rotation.y=ry;sc.add(w);
   bx(w,56,9,.3,conc,0,4.5,-.3);for(const px of [-17,17]){add(w,new THREE.PlaneGeometry(14,5.6),view,px,3,-.1);for(let i=-7;i<=7;i+=2.8)bx(w,.1,5.6,.1,dark,px+i,3,0);bx(w,14,.1,.1,dark,px,3.8,0)}
   for(const px of [-8,0,8]){bx(w,.9,9,.9,conc,px,4.5,.4);bx(w,.92,1.4,.92,std(0xd8a51a,.7,0,{map:T.hazard}),px,.7,.4)}
   for(const px of [-4,4]){for(let j=0;j<3;j++)for(let i=0;i<4;i++){const t=add(w,new THREE.TorusGeometry(.38,.14,8,18),std(0x0d0d0e,.9),px-1.4+i*.55,.55+j*.9,.4);t.rotation.y=1.57}bx(w,1.6,1.1,.6,std(0x8a1b18,.5,.5),px+1.8,.55,.5)}}
  for(let z=-16;z<=24;z+=8)for(let x=-18;x<=18;x+=12){bx(sc,5,.07,.22,strip,x,7.6,z);}for(let z=-12;z<=20;z+=8){bx(sc,52,.18,.18,dark,0,8.3,z);bx(sc,52,.18,.18,dark,0,7.9,z)}
  for(const r of [3.5,3.75]){const ring=add(sc,new THREE.TorusGeometry(r,.035,8,90),r<3.6?glow(0xbfe6ff,1.5):dark,0,.03,this.R);ring.rotation.x=Math.PI/2}
  this.shadowMat=new THREE.MeshBasicMaterial({map:T.glow,color:0x000000,transparent:true,opacity:.8,depthWrite:false});
  sc.add(new THREE.HemisphereLight(0xdde8ff,0x26221c,.9));const sun=new THREE.DirectionalLight(0xfff0da,1.5);sun.position.set(5,9,this.R+6);sc.add(sun);
  const spot=new THREE.SpotLight(0xffffff,120,20,.55,.6,1.5);spot.position.set(0,7,this.R+2);spot.target.position.set(0,0,this.R);sc.add(spot,spot.target);
  const rim=new THREE.PointLight(0x6fa8ff,25,14);rim.position.set(-4,2.5,this.R-3);sc.add(rim)}
 build(i,cfg){const old=this.cars[i];if(old){disposeCar(old.car);old.group.removeFromParent()}
  const group=new THREE.Group(),car=createPlayerCar(i,cfg,false);car.head.emissiveIntensity=1.4;const sh=add(group,flat(3.4,6),this.shadowMat,0,.012,0);sh.renderOrder=2;group.add(car.root);this.scene.add(group);this.cars[i]={group,car};this.layout();this.reflect()}
 reflect(){if(this.mirror)this.mirror.removeFromParent();const e=this.cars[this.sel];if(!e)return;this.mirror=e.car.root.clone();this.mirror.scale.y=-1;e.group.add(this.mirror)}
 select(i){const n=CARS.length,step=6.2832/n;let d=(-i*step-this.target)%6.2832;if(d>Math.PI)d-=6.2832;if(d<-Math.PI)d+=6.2832;this.target+=d;this.sel=i;this.reflect()}
 layout(){const step=6.2832/CARS.length;this.cars.forEach((e,i)=>{if(!e)return;const a=i*step+this.angle;e.group.position.set(Math.sin(a)*this.R,0,Math.cos(a)*this.R);e.group.rotation.y=a+Math.PI+.65})}
 update(dt){this.vel+=((this.target-this.angle)*22-this.vel*8.5)*dt;this.angle+=this.vel*dt;this.layout()}
}