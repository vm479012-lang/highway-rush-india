import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {Fn, uniform, texture, vec2, vec3, mix, smoothstep, clamp, abs, pow, sin, cos, floor, fract, dot, length, normalize, max, min, sub, mul, atan, exp, instanceIndex, positionLocal, positionWorld, normalWorld, cameraPosition, uv, reflect, float} from 'three/tsl';
import {LANES,RAIL,TUNNEL_LEN,WORK_LEN,world,cx,dcx,hash,tunnelS,tollS,pumpS,camS,workS,workLane,openLane,nextIndex,leftLimit,inTunnel,closedLane,CARS} from './config.js';
import {signTexture,flagTexture,PUDDLE} from './textures.js';
import {createPlayerCar,disposeCar} from './vehicles.js';
const std=(color,roughness=.7,metalness=0,o={})=>new THREE.MeshStandardNodeMaterial({color,roughness,metalness,...o});
const glow=(c,i=2)=>new THREE.MeshStandardNodeMaterial({color:0x111111,emissive:c,emissiveIntensity:i});
const bumpMat=(T,mapK,normalK,roughK,color,roughness,metal,o={})=>{const m=new THREE.MeshStandardNodeMaterial({color,roughness,metalness:metal,...o});
 if(T[mapK])m.map=T[mapK];if(T[normalK])m.normalMap=T[normalK];if(T[roughK])m.roughnessMap=T[roughK];return m};
const add=(p,geo,mat,x=0,y=0,z=0,ry=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.y=ry;m.receiveShadow=true;p.add(m);return m};
const bx=(p,w,h,d,mat,x,y,z)=>add(p,new THREE.BoxGeometry(w,h,d),mat,x,y,z);
const merge=list=>mergeGeometries(list.map(g=>g.index?g.toNonIndexed():g));
const flat=(w,d)=>{const g=new THREE.PlaneGeometry(w,d);g.rotateX(-Math.PI/2);return g};
const smoothJ=(e0,e1,x)=>{const t=Math.max(0,Math.min(1,(x-e0)/(e1-e0)));return t*t*(3-2*t)};
/* shared sun uniforms — updated by main each frame, used by road & water */
export const sunU={dir:uniform(new THREE.Vector3(-.3,.5,-.8)),col:uniform(new THREE.Color(0xffffff)),hor:uniform(new THREE.Color(0xbcd8ef))};
export function setSun(dir,col,hor){sunU.dir.value.copy(dir).normalize();sunU.col.value.copy(col);sunU.hor.value.copy(hor)}
/* --------------------------------------------------------------------------
   TSL noise + standing-water puddle mask (exact mirror of textures.js)
--------------------------------------------------------------------------- */
const hash2T=Fn(([p])=>fract(sin(dot(p,vec2(127.1,311.7))).mul(43758.5453)));
const vnoise2T=Fn(([p])=>{const i=floor(p),f=fract(p);const u=f.mul(f).mul(3.0).sub(f.mul(2.0));
 const a=hash2T(i),b=hash2T(i.add(vec2(1,0))),c=hash2T(i.add(vec2(0,1))),d=hash2T(i.add(vec2(1,1)));
 return mix(mix(a,b,u.x),mix(c,d,u.x),u.y)});
const fbmLowT=Fn(([p])=>vnoise2T(p).mul(.5).add(vnoise2T(p.mul(2)).mul(.25)).add(vnoise2T(p.mul(4)).mul(.125)).add(vnoise2T(p.mul(8)).mul(.0625)));
const fbmHighT=Fn(([p])=>vnoise2T(p).mul(.5).add(vnoise2T(p.mul(2)).mul(.25)).add(vnoise2T(p.mul(4)).mul(.125)));
/* cloud fBm for the sky dome (main.js reuses the pattern) */
export const fbmCloudT=Fn(([p])=>vnoise2T(p).mul(.5).add(vnoise2T(p.mul(2.1).add(3.7)).mul(.27)).add(vnoise2T(p.mul(4.3).add(7.1)).mul(.14)));
/* --------------------------------------------------------------------------
   Road material — TSL standing-water puddle shader
--------------------------------------------------------------------------- */
function makeRoadMat(T){
 const uWet=uniform(0),uRain=uniform(0),uTime=uniform(0);
 const roadMap=texture(T.road.map),roadRough=texture(T.road.rough),roadNormal=texture(T.road.normal);
 const puddleMask=Fn(()=>{
  const xl=positionWorld.x.add(PUDDLE.seedX).mul(PUDDLE.scaleLow),zl=positionWorld.z.add(PUDDLE.seedZ).mul(PUDDLE.scaleLow);
  const l=fbmLowT(vec2(xl,zl));
  const xh=positionWorld.x.mul(1.9).add(3.1).sub(PUDDLE.seedX).mul(PUDDLE.scaleHigh),zh=positionWorld.z.mul(1.9).add(1.3).sub(PUDDLE.seedZ).mul(PUDDLE.scaleHigh);
  const h=fbmHighT(vec2(xh,zh));
  return smoothstep(float(PUDDLE.lo),float(PUDDLE.hi),l.mul(PUDDLE.wl).add(h.mul(PUDDLE.wh))).mul(uWet)});
 const ripple=Fn(()=>{let acc=vec2(0);const cells=[vec2(-17.3,-9.1),vec2(23.7,14.2),vec2(-31.5,28.9),vec2(9.8,-33.4)];
  for(let i=0;i<4;i++){const c=cells[i],dx=positionWorld.x.sub(c.x),dz=positionWorld.z.sub(c.y),d=length(vec2(dx,dz));
   const ring=sin(d.mul(1.7).sub(uTime.mul(2.4)).add(float(i).mul(2.1)));
   const ang=atan(dx,dz);acc=acc.add(vec2(cos(ang),sin(ang)).mul(ring).mul(.05))}
  return vec3(acc.x,0,acc.y).mul(uRain.mul(puddleMask).mul(1.7))});
 const m=new THREE.MeshStandardNodeMaterial({color:0xffffff,roughness:.8,metalness:.08,map:T.road.map});
 /* flattened puddle normal (shared by reflection + normal map) */
 const flatNrm=Fn(()=>{const nm=roadNormal.xyz.sub(.5).mul(vec3(.55,.35,.55));
  return mix(normalize(normalWorld.add(vec3(nm.x,nm.y,nm.z))),vec3(0,1,0),puddleMask.mul(.92))});
 m.colorNode=Fn(()=>{const base=roadMap.rgb;const damp=mix(float(1),float(.76),uWet.mul(.6));
  let col=base.mul(damp).mul(mix(float(1),float(.5),puddleMask));
  /* Schlick sky/sun reflection + wet sheen glint in standing water */
  const nrm=flatNrm(),v=normalize(cameraPosition.sub(positionWorld));
  const f=pow(float(1).sub(max(dot(v,nrm),0)),5);
  const refl=mix(sunU.hor,sunU.col,clamp(dot(reflect(v.negate(),nrm),sunU.dir),0,1));
  col=col.add(puddleMask.mul(f.mul(.55).add(.08)).mul(refl));
  col=col.add(puddleMask.mul(pow(max(dot(reflect(v.negate(),nrm),sunU.dir),0),140).mul(sunU.col).mul(.45)));
  return col});
 m.roughnessNode=Fn(()=>mix(roadRough.r,float(.03),puddleMask));
 m.normalNode=Fn(()=>normalize(flatNrm().add(ripple())));
 m.userData.u={wet:uWet,rain:uRain,time:uTime};
 return m}
/* --------------------------------------------------------------------------
   Terrain material — slope/height biome blending + tiled strata detail (TSL)
--------------------------------------------------------------------------- */
function makeTerrainMat(){
 const uSurf=uniform(new THREE.Color(0x2e4a2c)),uRock=uniform(new THREE.Color(0x4a4438)),uSnow=uniform(new THREE.Color(0xffffff)),
  uSnowA=uniform(0),uSnowH1=uniform(60),uSnowH2=uniform(95),uMoss=uniform(.4);
 const m=new THREE.MeshStandardNodeMaterial({color:0xffffff,roughness:.95,metalness:0});
 m.colorNode=Fn(()=>{const slope=normalWorld.y,hgt=positionWorld.y;
  /* steep cliffs: normal.y < 0.72 → basalt/granite rock */
  const rockT=smoothstep(float(.85),float(.72),slope);
  let col=mix(uSurf,uRock,rockT);
  const det=texture(T_rockN).rgb;col=col.mul(mix(float(1),det.r.mul(.55).add(.45),rockT.mul(.7)));
  const moss=smoothstep(float(.62),float(.74),slope).mul(smoothstep(float(.94),float(.78),slope));
  col=col.mul(mix(float(1),float(.7),moss.mul(uMoss)));
  return mix(col,uSnow,uSnowA.mul(smoothstep(uSnowH1,uSnowH2,hgt)))});
 m.roughnessNode=Fn(()=>{const rockT=smoothstep(float(.85),float(.72),normalWorld.y);
  return mix(texture(T_rockR).r,float(.96),rockT.mul(.6)).mul(mix(float(.92),float(1),uMoss.mul(.3)))});
 m.normalNode=Fn(()=>{const nm=texture(T_rockN).xyz.sub(.5).mul(vec3(.6,.4,.6));
  return normalize(normalWorld.add(vec3(nm.x,nm.y,nm.z)))});
 m.userData.u={surf:uSurf,rock:uRock,snow:uSnow,snowA:uSnowA,snowH1:uSnowH1,snowH2:uSnowH2,moss:uMoss};
 return m}
let T_rockN,T_rockR;
/* --------------------------------------------------------------------------
   Water material — layered waves, fresnel, foam, manual fog (TSL)
--------------------------------------------------------------------------- */
function makeWaterMat(){
 const uTime=uniform(0),uSky=uniform(new THREE.Color()),uTop=uniform(new THREE.Color()),uFog=uniform(new THREE.Color()),
  uDens=uniform(.003),uDeep=uniform(new THREE.Color(0x06313c)),uGlint=uniform(new THREE.Color(0xffd8a0)),uEdge=uniform(15);
 const wN1=texture(W_waterN1),wN2=texture(W_waterN2);
 const m=new THREE.MeshBasicNodeMaterial({transparent:false,fog:false});
 m.colorNode=Fn(()=>{const uv1=vec2(positionWorld.x.mul(.03).add(uTime.mul(.05)),positionWorld.z.mul(.03).add(uTime.mul(.03)));
  const uv2=vec2(positionWorld.x.mul(.06).sub(uTime.mul(.08)),positionWorld.z.mul(.06).add(uTime.mul(.06)));
  const n1=wN1.sample(uv1).xyz.sub(.5),n2=wN2.sample(uv2).xyz.sub(.5);
  const g=n1.mul(.6).add(n2.mul(.4));
  const n=normalize(vec3(g.x.mul(-1),1,g.y.mul(-1)));
  const v=normalize(cameraPosition.sub(positionWorld));
  const f=pow(float(1).sub(max(dot(n,v),0)),5);
  const refl=mix(uDeep,mix(uSky,uTop,clamp(reflect(v.negate(),n).y.mul(2),0,1)),clamp(f.add(.15),0,1));
  let col=mix(uDeep,refl,clamp(f.add(.1),0,1));
  const shore=smoothstep(float(6),float(0),abs(positionWorld.x.sub(uEdge)));
  const foam=shore.mul(smoothstep(float(.4),float(.9),sin(positionWorld.z.mul(.5).add(uTime.mul(2.0)).add(sin(positionWorld.x.mul(.4)).mul(2.0)))));
  col=mix(col,vec3(.88,.92,.94),foam.mul(.8));
  const dist=length(cameraPosition.sub(positionWorld));
  col=mix(col,uFog,float(1).sub(exp(pow(dist.mul(uDens),2).negate())));
  const glint=pow(max(dot(reflect(v.negate(),n),sunU.dir),0),90).mul(uGlint);
  return col.add(glint.mul(.8))});
 m.userData.u={time:uTime,sky:uSky,top:uTop,fog:uFog,dens:uDens,deep:uDeep,glint:uGlint,edge:uEdge};
 return m}
let W_waterN1,W_waterN2;
/* --------------------------------------------------------------------------
   TSL wind sway for instanced foliage (positionNode — no onBeforeCompile)
--------------------------------------------------------------------------- */
const windU=uniform(0),windA=uniform(.12);
function swayMat(map,color=0xffffff,rough=.9,alpha=.42){
 const m=new THREE.MeshStandardNodeMaterial({map,color,roughness:rough,metalness:0,side:THREE.DoubleSide,alphaTest:alpha,transparent:false});
 const ph=Fn(()=>fract(sin(dot(positionLocal.xz,vec2(12.9,78.2)).add(instanceIndex.mul(17.3))).mul(43758.5453)));
 m.positionNode=Fn(()=>positionLocal.add(vec3(
  sin(windU.mul(1.7).add(ph.mul(6.3))).mul(windA).mul(.7),
  sin(windU.mul(2.3).add(ph.mul(4.1)).add(positionLocal.x)).mul(windA).mul(.45),
  cos(windU.mul(1.3).add(ph.mul(5.2))).mul(windA).mul(.6))));
 /* contact AO: darken foliage near the ground (foliage casts no shadow) */
 m.colorNode=Fn(()=>texture(map).rgb.mul(mix(float(1),float(.5),smoothstep(float(.5),float(0),positionLocal.y))));
 return m}
/* --------------------------------------------------------------------------
   Road strip (unchanged geometry streaming)
--------------------------------------------------------------------------- */
class Strip{
 constructor(scene,cross,mat,ds=4,rows=170,v=24){Object.assign(this,{cross,ds,rows,v});const n=cross.length,g=this.g=new THREE.BufferGeometry(),idx=[];
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*rows*3),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*rows*2),2));
  for(let i=0;i<rows-1;i++)for(let j=0;j<n-1;j++){const a=i*n+j;idx.push(a,a+1,a+n,a+1,a+n+1,a+n)}
  g.setIndex(idx);this.mesh=new THREE.Mesh(g,mat);this.mesh.frustumCulled=false;this.mesh.receiveShadow=true;scene.add(this.mesh)}
 update(ps,a=-1e9,b=1e9){const p=this.g.attributes.position,u=this.g.attributes.uv,base=Math.floor((ps-48)/this.ds)*this.ds,wrap=Math.floor(base/this.v)*this.v,n=this.cross.length,c0=cx(ps);
  for(let i=0;i<this.rows;i++){const s=Math.max(a,Math.min(b,base+i*this.ds)),ox=cx(s)-c0;for(let j=0;j<n;j++){const q=this.cross[j],k=i*n+j;p.setXYZ(k,ox+q[0],q[1],ps-s);u.setXY(k,q[2],(s-wrap)/this.v)}}
  p.needsUpdate=u.needsUpdate=true;this.g.computeVertexNormals()}
}
/* --------------------------------------------------------------------------
   Continuous terrain strip — ridge fBM displacement, anchored at road edge
--------------------------------------------------------------------------- */
const trHash=(x,z)=>{const v=Math.sin(x*71.3+z*137.7)*43758.5453;return v-Math.floor(v)};
const trNoise=(x,z)=>{const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
 const a=trHash(ix,iz),b=trHash(ix+1,iz),c=trHash(ix,iz+1),d=trHash(ix+1,iz+1);return(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v};
const ridgeFbm=(x,z,oct=5)=>{let s=0,a=.5,f=.004;for(let i=0;i<oct;i++){const n=trNoise(x*f,z*f);const r=1-Math.abs(n*2-1);s+=a*r*r;a*=.55;f*=2.1}return s};
const rollFbm=(x,z,oct=4)=>{let s=0,a=.5,f=.05;for(let i=0;i<oct;i++){s+=a*Math.sin(x*f+i*1.7)*Math.cos(z*f*1.3+i*2.3);a*=.5;f*=1.8}return s};
class TerrainStrip{
 constructor(scene,mat,side,width,ds,rows){this.side=side;this.width=width;this.ds=ds;this.rows=rows;
  const g=this.g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(rows*3*3),3));
  const idx=[];for(let i=0;i<rows-1;i++){const a=i*3,b=(i+1)*3;idx.push(a,b,a+1,b,b+1,a+1,a+1,b+1,a+2,b+1,b+2,a+2)}
  g.setIndex(idx);this.mesh=new THREE.Mesh(g,mat);this.mesh.frustumCulled=false;this.mesh.receiveShadow=true;scene.add(this.mesh)}
 update(ps,fn){const p=this.g.attributes.position,c0=cx(ps),base=Math.floor((ps-60)/this.ds)*this.ds;
  for(let i=0;i<this.rows;i++){const s=base+i*this.ds,ox=cx(s)-c0;
   for(let j=0;j<3;j++){const xR=(j/2)*this.width;const wx=ox+this.side*(13.4+xR);p.setXYZ(i*3+j,wx,fn(wx,s,xR),s-ps)}}
  p.needsUpdate=true;this.g.computeVertexNormals()}
}
/* --------------------------------------------------------------------------
   Instanced feature layer (unchanged streaming logic, node materials)
--------------------------------------------------------------------------- */
const D=new THREE.Object3D(),O={};
class Layer{
 constructor(scene,geo,mat,count,spacing,show,fn){this.m=new THREE.InstancedMesh(geo,mat,count);this.m.frustumCulled=false;Object.assign(this,{count,spacing,show,fn});scene.add(this.m)}
 update(ps){if(!this.m.visible)return;const i0=Math.floor((ps-48)/this.spacing),c0=cx(ps);
  for(let k=0;k<this.count;k++){const i=i0+k,s=i*this.spacing;O.lat=O.y=O.ry=O.ds=O.rz=0;O.sx=O.sy=O.sz=1;
   if(i>=-20&&this.fn(i,s,O)){const q=s+O.ds;D.position.set(cx(q)-c0+O.lat,O.y,ps-q);D.rotation.set(0,O.ry-Math.atan(dcx(q)),O.rz);D.scale.set(O.sx,O.sy,O.sz)}else D.scale.setScalar(0);
   D.updateMatrix();this.m.setMatrixAt(k,D.matrix)}
  this.m.instanceMatrix.needsUpdate=true}
}
/* pooled repeating group (streetlights, km stones, boats, culverts, pylons) */
class Repeater{
 constructor(scene,make,n){this.items=Array.from({length:n},()=>{const g=make();scene.add(g);return g})}
 put(ps,spacing,vis,fn){for(let i=0;i<this.items.length;i++){const s=ps+spacing*(i-1),d=s-ps,g=this.items[i];
  g.visible=vis&&d>-70&&d<560;if(g.visible){g.position.set(cx(s)-cx(ps),0,ps-s);g.rotation.y=-Math.atan(dcx(s));fn&&fn(g,s)}}}
}
/* --------------------------------------------------------------------------
   Tree geometry builders (no spheres / no cones — real botanical shapes)
--------------------------------------------------------------------------- */
function fronds(n,len,w,droop){const list=[];for(let i=0;i<n;i++){const g=new THREE.PlaneGeometry(len,w,8,1);g.translate(len/2,0,0);g.rotateX(-Math.PI/2);const p=g.attributes.position;
  for(let j=0;j<p.count;j++){const t=p.getX(j)/len;p.setY(j,p.getY(j)+Math.sin(t*2)*len*.28-t*t*len*droop)}g.rotateY(i*6.283/n+i%2*.3);g.computeVertexNormals();list.push(g)}return merge(list)}
function cards(size,list,roots=false){const out=[];
 list.flatMap(([x,y,z,s])=>[0,1.05,2.1].map(a=>{const g=new THREE.PlaneGeometry(size*s,size*s*.8);g.rotateY(a);g.translate(x,y,z);return g})).forEach(g=>out.push(g));
 if(roots){for(const [x,y,z,s] of list){for(let k=0;k<3;k++){const g=new THREE.CylinderGeometry(.05,.1,1.6+rnd()*.8,5,1,true);g.translate(x+(k-1)*.3,y-.9,z);g.rotateZ((k-1)*.25);out.push(g)}}}
 return merge(out)}
function rnd(){return Math.random()}
function trunk(h,r0,r1,bend){const g=new THREE.CylinderGeometry(r1,r0,h,8,8);g.translate(0,h/2,0);const p=g.attributes.position;for(let i=0;i<p.count;i++){const t=p.getY(i)/h;p.setX(i,p.getX(i)+bend*t*t)}g.computeVertexNormals();return g}
function trunkBase(r){const g=new THREE.CylinderGeometry(r*1.6,r*1.9,.5,10,1,true);g.translate(0,-.25,0);return g}
/* --------------------------------------------------------------------------
   Highway — road, terrain, water, biome features
--------------------------------------------------------------------------- */
const TERRAIN_PAL={
 mumbai:{amp:54,style:'ridge',surf:0x2c4a2e,rock:0x45403a,snow:0x000000,snowA:0,snowH:[70,105],moss:.9},
 chennai:{amp:13,style:'roll',surf:0x6a4f28,rock:0x58524a,snow:0x000000,snowA:0,snowH:[0,1],moss:.3},
 coastal:{amp:34,style:'ridge',surf:0x38502c,rock:0x4a3d30,snow:0x000000,snowA:0,snowH:[0,1],moss:.5},
 himalaya:{amp:78,style:'ridge',surf:0x4a443a,rock:0x524c46,snow:0xf2f5fa,snowA:1,snowH:[55,95],moss:.4},
 himalayan:{amp:78,style:'ridge',surf:0x4a443a,rock:0x524c46,snow:0xf2f5fa,snowA:1,snowH:[55,95],moss:.4},
 thar:{amp:20,style:'dunes',surf:0xc99b5c,rock:0xa8845a,snow:0x000000,snowA:0,snowH:[0,1],moss:.1},
 urban:{amp:10,style:'roll',surf:0x2a2e33,rock:0x33363b,snow:0x000000,snowA:0,snowH:[0,1],moss:.2},
 kerala:{amp:26,style:'ridge',surf:0x1f4420,rock:0x3a352a,snow:0x000000,snowA:0,snowH:[0,1],moss:1},
 tea:{amp:30,style:'tea',surf:0x286232,rock:0x444038,snow:0x000000,snowA:0,snowH:[0,1],moss:.8},
 country:{amp:12,style:'roll',surf:0x4a6a24,rock:0x5a5240,snow:0x000000,snowA:0,snowH:[0,1],moss:.5},
 countryside:{amp:12,style:'roll',surf:0x4a6a24,rock:0x5a5240,snow:0x000000,snowA:0,snowH:[0,1],moss:.5},
 sea:{amp:30,style:'ridge',surf:0x2c4440,rock:0x42403c,snow:0x000000,snowA:0,snowH:[0,1],moss:.4}
};
function terrainDisp(x,z,b){const anchor=smoothJ(0,16,Math.max(0,Math.abs(x)-13.4));const st=TERRAIN_PAL[b.file.slice(2,-5).split(String.fromCharCode(45))[0]]||TERRAIN_PAL.mumbai;
 if(st.style==='dunes')return anchor*(rollFbm(x,z)*24+7);
 if(st.style==='tea')return anchor*(Math.sin(x*.05)*Math.cos(z*.045)*11+rollFbm(x,z)*5);
 if(st.style==='ridge')return anchor*(ridgeFbm(x,z)*st.amp+rollFbm(x,z)*7);
 return anchor*(ridgeFbm(x,z)*st.amp*.5+rollFbm(x,z)*9)}
function terrainProfile(xR,b){const drop=b.drop||-1;const t=Math.min(1,xR/90);return-.05+drop*t*.9-xR*.0015}

export class Highway{
 constructor(scene,T){this.scene=scene;this.trees=1;this.bumps=[];for(let s=700;s<24000;s+=2400)this.bumps.push(s+hash(s+3)*500);const flagTex=flagTexture();T_rockN=texture(T.rock.normal);T_rockR=texture(T.rock.rough);W_waterN1=texture(T.waterN1);W_waterN2=texture(T.waterN2);
  const is=k=>b=>!!b[k],veg=(...v)=>b=>v.includes(b.veg),all=()=>true;
  this.roadMat=makeRoadMat(T);
  const conc=bumpMat(T,'concrete.map','concrete.normal','concrete.rough',0xb4b4ac,.82,0,{map:T.concrete.map}),
   steel=std(0x9a9088,.45,.75,{map:T.concrete.map}),dark=std(0x16181c,.6,.4),
   ground=this.groundMat=bumpMat(T,'ground.map','ground.normal','ground.rough',0xffffff,1,0),
   should=this.shoulderMat=bumpMat(T,'shoulder.map','shoulder.normal','shoulder.rough',0xffffff,1,0),
   rock=this.rockMat=bumpMat(T,'rock.map','rock.normal','rock.rough',0xffffff,.95,0,{flatShading:true}),
   jersey=std(0xffffff,.85,0,{map:T.jersey});
  this.roadMat.map=T.road.map;
  const strip=(...a)=>new Strip(scene,...a);
  const roadL=strip([[-12.3,0,0],[-.3,0,1]],this.roadMat),roadR=strip([[.3,0,1],[12.3,0,0]],this.roadMat);
  this.left=strip([[-13.4,-.05,0],[-12.3,-.004,.3]],should);this.right=strip([[12.3,-.004,0],[13.4,-.05,.3]],should);
  this.strips=[roadL,roadR,strip([[-.3,-.004,0],[.3,-.004,.2]],jersey)];
  this.waterMat=makeWaterMat();this.seaRMat=makeWaterMat();this.seaLMat=makeWaterMat();this.backMat=makeWaterMat();
  this.seaR=strip([[15,-1,0],[60,-1,45],[420,-1,405]],this.seaRMat,4,170,24);this.seaL=strip([[-420,-1,405],[-60,-1,45],[-15,-1,0]],this.seaLMat,4,170,24);
  this.apron=new Strip(scene,[[-24,.008,0],[-12.3,.008,.9]],conc,3,50,12);
  const arch=[];for(let j=0;j<=20;j++){const a=Math.PI*(1-j/20);arch.push([Math.cos(a)*14,Math.max(0,Math.sin(a))**.6*8.2,j/3])}
  this.tunnel=new Strip(scene,arch,std(0x8a8378,.9,0,{map:T.concrete.map,side:THREE.DoubleSide,emissive:0x2a1704,emissiveIntensity:.6}),5,120,12);
  /* continuous terrain: near bands + 2 layered horizon ridge rings */
  this.terrainMat=makeTerrainMat();this.ridgeMat=makeTerrainMat();this.farMat=makeTerrainMat();
  this.terrainL=new TerrainStrip(scene,this.terrainMat,-1,246,5,140);this.terrainR=new TerrainStrip(scene,this.terrainMat,1,246,5,140);
  this.ridgeL=new TerrainStrip(scene,this.ridgeMat,-1,210,8,90);this.ridgeR=new TerrainStrip(scene,this.ridgeMat,1,210,8,90);
  this.farL=new TerrainStrip(scene,this.farMat,-1,240,10,60);this.farR=new TerrainStrip(scene,this.farMat,1,240,10,60);
  const L=(geo,mat,n,sp,show,fn,shadow=false)=>{const l=new Layer(scene,geo,mat,n,sp,show,fn);l.m.castShadow=shadow;return l};
  const open=s=>!inTunnel(s)&&leftLimit(s)>-RAIL-1,side=i=>i&1?1:-1,keep=i=>hash(i+11)<=this.trees;
  const hz=std(0xffffff,.8,0,{map:T.hazard});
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
   L(new THREE.CylinderGeometry(1.1,1.4,22,10),conc,24,30,is('viaduct'),(i,s,o)=>{o.lat=i&1?10.5:-10.5;o.y=-11.6;return true},true),
   L(boulderGeo(),rock,90,8,is('cliff'),(i,s,o)=>{if(!open(s)||!open(s+40)||!open(s-40)||hash(i)>.88)return false;o.sx=6+hash(i+1)*7;o.sy=(world.biome.sea?3:7)+hash(i+2)*(world.biome.sea?5:16);o.sz=8;o.lat=-20-o.sx-hash(i+3)*5;o.y=o.sy*.3;o.ry=hash(i)*6;return true},true),
   L(boulderGeo(1),rock,70,10,b=>b.boulders||b.veg==='rock'||b.dunes,(i,s,o)=>{if(!open(s)||hash(i)>.55)return false;const far=world.biome.dunes?.4:1;o.lat=side(i)*(18+hash(i+2)*40);o.sx=(1+hash(i+3)*6)*far;o.sy=(1+hash(i+5)*5)*far;o.sz=3*far;o.y=o.sy*.3+(o.lat>0?world.biome.drop*.9:0);o.ry=i;return true},true),
   L(new THREE.IcosahedronGeometry(1,1),std(0xc8985a,1,0,{map:T.ground.map,flatShading:true}),0,26,()=>false,()=>false),
   L(trunk(7,.3,.16,1.6),std(0x6d5940,.95),90,7,veg('palm'),(i,s,o)=>this.tree(i,s,o,.65)),
   L(fronds(9,3.8,1.25,.5),swayMat(T.frond),90,7,veg('palm'),(i,s,o)=>{const ok=this.tree(i,s,o,.65);o.y+=7*o.sy;o.lat+=1.6*o.sx*Math.cos(o.ry);o.ds=1.6*o.sx*Math.sin(o.ry);return ok}),
   L(fronds(7,2.6,1.1,.55),swayMat(T.bananaFan,0xffffff,.55,.3),60,9,is('banana'),(i,s,o)=>{if(!open(s)||!keep(i))return false;o.lat=side(i)*(14.6+hash(i+4)*1.6);o.y=1.2;o.ry=i;return true}),
   L(merge([trunk(5,.9,.6,0),trunkBase(.5),...[0,1,2,3,4].map(k=>{const g=trunk(4.5,.14,.09,0);g.translate(Math.cos(k*1.25)*1.5,0,Math.sin(k*1.25)*1.5);return g})]),std(0x5a4a38,1),24,26,veg('banyan'),(i,s,o)=>this.tree(i,s,o,0)),
   L(cards(8,[[0,6.5,0,1],[3,5.8,1,.8],[-3,5.6,-1,.8]],true),swayMat(T.leaves),24,26,veg('banyan'),(i,s,o)=>this.tree(i,s,o,0)),
   L(cards(5,[[0,2.4,0,1],[1,3.6,.5,.7]]),swayMat(T.leaves),220,3.2,b=>['leaf','palm','banyan'].includes(b.veg),(i,s,o)=>{if(!open(s)||!keep(i))return false;const l=hash(i+5)>.45;o.lat=l?-16-hash(i)*14:17+hash(i)*22;o.sx=o.sy=o.sz=.6+hash(i+2)*.8;o.y=l?0:world.biome.drop*.8;o.ry=i;return !(world.biome.sea&&o.lat>0)}),
   L(new THREE.IcosahedronGeometry(1,1),std(0x8fbf7a,.9,0,{map:T.teaBush,flatShading:true}),300,1.4,is('tea'),(i,s,o)=>{if(!open(s))return false;const row=((i%5)+5)%5,l=i%2===0;o.lat=(l?-1:1)*(15+row*2.6);o.y=l?.3+row*.7:-row*1.4;o.sx=1.2;o.sy=.75;o.sz=1.1;return true}),
   L(cards(1.6,[[0,.6,0,1]]),swayMat(T.scrub,0xffffff,1,.5),110,4,veg('scrub','palm','rock'),(i,s,o)=>{if(!open(s)||hash(i)>.5)return false;o.lat=side(i)*(14+hash(i+3)*8);o.sx=o.sy=o.sz=.5+hash(i+8);return !(world.biome.sea&&o.lat>0)}),
   L(flat(17,11),std(0xc9d23c,1,0,{map:T.ground.map}),30,12,is('fields'),(i,s,o)=>{o.lat=side(i)*(26+(i%3?0:18));o.y=.02;return open(s)&&i%4<2}),
   L(flat(17,11),std(0x4fae3a,1,0,{map:T.ground.map}),30,12,is('fields'),(i,s,o)=>{o.lat=side(i)*(26+(i%3?18:0));o.y=.03;return open(s)&&i%4>=2}),
   L(new THREE.BoxGeometry(.6,1.7,7.8),std(0x586248,1,0,{map:T.concrete.map}),30,8,is('walls'),(i,s,o)=>{o.lat=side(i)*13.7;o.y=.75;return open(s)&&hash(i)<.55}),
   L(flat(.24,.14),std(0x8a6a22,.8,0,{side:THREE.DoubleSide}),220,1.3,is('leaves'),(i,s,o)=>{o.lat=hash(i)<.5?-12+hash(i+1)*2:hash(i+2)*24-12;o.y=.025;o.ry=hash(i+3)*7;return true}),
   L(flat(1,1),new THREE.MeshStandardNodeMaterial({color:0xc9a46c,map:T.glow,transparent:true,depthWrite:false,roughness:1}),60,5,b=>b.dunes||(b.sea&&!b.both)||b.snow,(i,s,o)=>{o.lat=side(i)*(10.5+hash(i)*2.5);o.y=.018;o.sx=2+hash(i+1)*3.5;o.sz=4+hash(i+2)*8;return true}),
   L(new THREE.BoxGeometry(1,1,1),std(0x1b222e,.6,.3,{emissive:0xffffff,emissiveMap:T.city,emissiveIntensity:.9}),60,12,is('city'),(i,s,o)=>{o.lat=side(i)*(32+hash(i)*45);o.sx=o.sz=9+hash(i+1)*8;o.sy=18+hash(i+2)*55;o.y=o.sy/2-10;return true}),
   L(merge([(()=>{const g=new THREE.BoxGeometry(44,1.2,9);g.translate(0,9.8,0);return g})(),...[-17,17].map(x=>{const g=new THREE.BoxGeometry(1.6,20,2);g.translate(x,0,0);return g})]),conc,4,220,is('city'),(i,s,o)=>open(s)),
   L(merge([...[-13.6,13.6].map(x=>{const g=new THREE.BoxGeometry(1.2,52,1.6);g.translate(x,16,0);return g}),...[-13.6,13.6].flatMap(x=>[1,2,3,4,5].flatMap(k=>[-1,1].map(d=>{const len=Math.hypot(k*16,38-k*2),g=new THREE.CylinderGeometry(.07,.07,len,5);g.rotateX(d*Math.atan2(k*16,38-k*2));g.translate(x,(38-k*2)/2+1,d*k*8);return g})))]),std(0xe8eef4,.5,.3,{emissive:0x22344a}),4,220,is('cables'),()=>true),
   L(new THREE.BoxGeometry(24,.015,.35),std(0x22252a,.3,.9),14,24,b=>b.viaduct,()=>{O.y=.012;return true}),
   L(flagGeo(T),std(0xffffff,.95,0,{map:flagTex,side:THREE.DoubleSide}),8,70,is('flags'),(i,s,o)=>{o.y=7.2+Math.sin(i+windU.value*2)*.08;return open(s)}),
   L(new THREE.ConeGeometry(.28,.85,8),std(0xff5a12,.5,0,{emissive:0x551500}),80,4,all,(i,s,o)=>{const lane=closedLane(s,48);if(lane<0)return false;const a=workS(nextIndex(workS,s-WORK_LEN)),t=Math.min(1,(s-a+48)/48),d=lane?1:-1;o.lat=LANES[lane]-d*1.75+d*3.4*(1-t);o.y=.42;return true}),
   L(new THREE.BoxGeometry(10.8,.08,.5),std(0xe0b01c,.6),24,5,all,(i,s,o)=>{o.lat=LANES[1];o.y=.035;return this.bumps.some(r=>Math.abs(r-s)<2.5)})
  ];
  /* cat's-eye glowing studs tracing the curves + lamp wet-road reflection strips */
  const disc=new THREE.CircleGeometry(1,22);disc.rotateX(-Math.PI/2);
  this.lampGlowMat=new THREE.MeshBasicNodeMaterial({map:T.glow,color:0xff8c1a,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
  this.layers.push(L(flat(1,1),this.lampGlowMat,24,30,all,(i,s,o)=>{o.lat=side(i)*8;o.y=.03;o.sx=2.4;o.sz=17;return !inTunnel(s)}));
  /* upgraded streetlights: pole + cantilever + LED housing + halo */
  this.street=new Repeater(scene,()=>{const g=new THREE.Group();const pole=std(0x3a3d42,.5,.7),arm=std(0x45484e,.4,.8),house=std(0x22252a,.5,.6),lens=glow(0xffe0b0,3.2);
   add(g,new THREE.CylinderGeometry(.05,.11,8.4,10),pole,0,4.2,0);const arm2=bx(g,2.7,.1,.1,arm,0,8.1,0);arm2.rotation.z=.16;arm2.position.x=1.35;
   bx(g,.55,.22,.3,house,2.4,7.95,0);bx(g,.5,.14,.06,lens,2.4,7.92,.17);
   const halo=add(g,flat(7,7),new THREE.MeshBasicNodeMaterial({map:T.glow,color:0xffc070,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),2.4,7.7,0);halo.renderOrder=3;g.userData.halo=halo;return g},24);
  /* Thar km stones */
  this.kmStones=new Repeater(scene,()=>{const g=new THREE.Group();const post=std(0xb9b2a0,.8,0,{map:T.concrete.map}),cap=glow(0xffc23a,1.4);
   bx(g,.3,1.6,.3,post,0,.8,0);bx(g,.42,.16,.42,cap,0,1.68,0);
   const sign=add(g,new THREE.PlaneGeometry(.7,.5),new THREE.MeshBasicNodeMaterial({map:signTexture(['KM 012','THAR NH'],'#e8e2d0',256,96,'#241c08')}),0,1.05,.16);sign.rotation.y=0;return g},14);
  /* Kerala backwater boats */
  this.boats=new Repeater(scene,()=>{const g=new THREE.Group();const hull=std(0x5a4326,.8,0,{map:T.wood}),cab=std(0x6b5034,.8,0,{map:T.wood});
   const h=new THREE.Mesh(new THREE.BoxGeometry(2.2,.7,6),hull);h.position.y=.35;h.scale.y=.55;g.add(h);
   bx(g,1.6,1.2,4.4,cab,0,.9,0,.2);bx(g,.05,1.5,.05,glow(0xffb060,2),0,1.5,2.1);return g},6);
  /* Countryside culverts */
  this.culverts=new Repeater(scene,()=>{const g=new THREE.Group();const c=std(0x9a948a,.9,0,{map:T.concrete.map});
   const cyl=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,3.4,14,1,true,0,Math.PI),c);cyl.rotation.z=Math.PI/2;cyl.position.y=.5;g.add(cyl);
   bx(g,3.4,.3,3.4,c,0,.15,0);return g},8);
  /* Sea-link A-frame pylons with stay cables */
  this.pylons=new Repeater(scene,()=>{const g=new THREE.Group();const concrete=std(0xbdb8ac,.85,0,{map:T.concrete.map}),cable=std(0xe8eef4,.4,.4,{emissive:0x22344a,emissiveIntensity:.5});
   for(const x of[-2.2,2.2]){bx(g,.55,26,1.2,concrete,x,13,0);bx(g,1.6,1.2,1.6,concrete,0,25.5,0)}
   for(let k=1;k<=5;k++)for(const s of[-1,1]){const len=Math.hypot(k*7,24-k*1.5);const c=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,len,5),cable);c.rotateX(s*Math.atan2(k*7,24-k*1.5));c.position.set(s*k*3.5,(24-k*1.5)/2+1,s*(24-k*1.5));g.add(c)}
   bx(g,.4,.3,.4,glow(0xffd9a0,2.6),0,26.4,0);return g},4);
  this.features(T,conc,steel,dark,jersey)}
 flagGeo(T){const list=[];for(let k=0;k<30;k++){const g=new THREE.PlaneGeometry(.65,.5).toNonIndexed(),x=-14+k*.97;g.translate(x,-Math.cos(x/14*1.57)*1.1,0);list.push(g)}return mergeGeometries(list)}
 tree(i,s,o){if(inTunnel(s)||leftLimit(s)<-RAIL-1||hash(i+11)>this.trees)return false;const d=i&1?1:-1;o.lat=d*(d<0?15.5:17)+d*hash(i+1)*6;o.y=d>0?world.biome.drop*.6:0;o.y-=.4;o.ry=hash(i)*6.3;o.sx=o.sy=o.sz=.8+hash(i+2)*.45;return !(world.biome.sea&&d>0&&!world.biome.viaduct&&hash(i)>.35)}
 features(T,conc,steel,dark,jersey){const S=this.scene,group=()=>{const g=new THREE.Group();S.add(g);return g};
  const sign=(p,lines,w,h,x,y,z,bg)=>add(p,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicNodeMaterial({map:signTexture(lines,bg,512,Math.round(512*h/w))}),x,y,z);
  const red=std(0xc41f24,.5),yellow=std(0xf2c21a,.5),white=std(0xeeeeee,.6);
  const toll=this.toll=group();bx(toll,28,.7,11,dark,0,6.6,0);bx(toll,26,.1,9,glow(0xffb65c,1.3),0,6.2,0);
  for(const x of[-13,13,-11.2,-7.5,-4,-.6]){bx(toll,.55,6.4,.55,conc,x,3.2,0);if(x<0&&x>-12)for(let y=0;y<4;y++)bx(toll,.4,.25,.4,y%2?dark:yellow,x,.12+y*.25,4)}
  this.booms=[];this.arrows=[];this.arrowTex=[signTexture(['✕'],'#7a0d0d',128,128),signTexture(['↑'],'#087a34',128,128)];
  for(const x of LANES){const p=new THREE.Group();p.position.set(x-1.6,1.15,1);toll.add(p);for(let i=0;i<8;i++)bx(p,.4,.14,.1,i%2?red:white,.2+i*.4,0,0);this.booms.push(p);this.arrows.push(add(toll,new THREE.PlaneGeometry(1.4,1.4),new THREE.MeshBasicNodeMaterial({map:this.arrowTex[0]}),x,5.3,5.6))}
  sign(toll,['FASTag TOLL PLAZA'],11,1.6,-6,7.8,5.6);
  const pump=this.pump=group();bx(pump,9,.45,14,white,-19,5.2,0);bx(pump,8,.08,13,glow(0xfff1cf,1.6),-19,4.94,0);bx(pump,9.1,.18,14.1,glow(0x12a06a,1.2),-19,5.45,0);
  for(const z of[-5,5])bx(pump,.35,5,.35,steel,-19,2.5,z);for(const z of[-3,0,3]){bx(pump,.8,1.7,.55,white,-19.6,.85,z);bx(pump,.05,.45,.4,glow(0x35ff9a,1),-19.17,1.3,z)}
  bx(pump,6,3.2,11,conc,-28,1.6,0);bx(pump,.06,1.7,8,glow(0xffc773,1.1),-24.97,1.4,0);sign(pump,['FUEL • AIR • REPAIR'],7,1.2,-19,6.4,7.1,'#0a5c46');
  const gantry=()=>{const g=group();for(const x of[-13.4,13.4])bx(g,.35,7.6,.35,dark,x,3.8,0);for(const y of[6.6,7.6])bx(g,27,.14,.14,steel,0,y,0);for(let x=-13;x<13;x+=1.3){const b=bx(g,.07,1.5,.07,steel,x+.6,7.1,0);b.rotation.z=(Math.round(x/1.3)&1?1:-1)*.75}return g};
  this.sign=gantry();sign(this.sign,['NEXT CITY  96 km','↑ KEEP LEFT'],9,2.2,-6,7,.2);this.cam=gantry();sign(this.cam,['SPEED CAMERA  120'],6,1,-6,6.3,.2,'#174a8c');
  this.flashes=LANES.map(x=>{bx(this.cam,.7,.45,.5,dark,x,7,.3);return add(this.cam,new THREE.PlaneGeometry(3.5,3.5),new THREE.MeshBasicNodeMaterial({map:T.glow,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),x,7,.62)});
  const gate=this.gate=group();for(const x of[-12,.6])bx(gate,.6,6,.6,glow(0x00d0ff,1.4),x,3,0);sign(gate,['CHECKPOINT'],12.6,1.4,-5.7,6.4,0,'#a35a08');
  const work=this.work=group(),post=this.post=new THREE.Group();work.add(post);bx(post,.2,1.6,.2,steel,0,.8,0);
  this.boardTex=[signTexture(['ROAD WORK  ⇨⇨'],'#181200',512,192,'#ffb000'),signTexture(['⇦⇦  ROAD WORK'],'#181200',512,192,'#ffb000')];
  this.board=add(post,new THREE.PlaneGeometry(3.4,1.3),new THREE.MeshBasicNodeMaterial({map:this.boardTex[0]}),0,2.1,.12);
  const portals=()=>{const g=group(),sh=new THREE.Shape();sh.moveTo(-38,-1);sh.lineTo(38,-1);sh.lineTo(38,24);sh.lineTo(-38,24);const h=new THREE.Path();h.moveTo(-14,-1);for(let j=0;j<=20;j++){const a=Math.PI*(1-j/20);h.lineTo(Math.cos(a)*14,Math.max(0,Math.sin(a))**.6*8.2)}h.lineTo(14,-1);sh.holes.push(h);
   add(g,new THREE.ShapeGeometry(sh),std(0x5c5e50,1,0,{map:T.rock.map,side:THREE.DoubleSide}));return g};
  this.portalA=portals();sign(this.portalA,['GHAT TUNNEL'],9,1.3,0,10,.1);this.portalB=portals();
  this.glare=add(this.portalB,new THREE.PlaneGeometry(24,11),new THREE.MeshBasicNodeMaterial({map:T.glow,color:0xfff4dc,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),0,3,-1);
  const falls=this.falls=group();this.fallTex=T.water;const wm=new THREE.MeshBasicNodeMaterial({map:T.water,transparent:true,depthWrite:false,color:0xd6eaf2,side:THREE.DoubleSide,fog:false});
  bx(falls,6,40,46,this.rockMat,-41,14,0);
  for(const z of[-9,8]){add(falls,new THREE.PlaneGeometry(5,34),wm,-37.8,16,z,Math.PI/2);for(let i=0;i<7;i++){const m=new THREE.Sprite(new THREE.SpriteNodeMaterial({map:T.glow,color:0xd8e8ee,transparent:true,opacity:.22,depthWrite:false,fog:false}));m.position.set(-35+hash(i)*5,1+hash(i+2)*3,z+(hash(i+4)-.5)*9);m.scale.setScalar(6+hash(i)*5);falls.add(m)}}
  this.mists=falls.children.filter(c=>c.isSprite);
  const dh=this.dhaba=group();bx(dh,6,2.8,9,std(0xb9552d,.9,0,{map:T.concrete.map}),-22,1.4,0);bx(dh,8,.14,11,std(0x55707e,.55,.6,{map:T.concrete.map}),-21,3.1,0);bx(dh,.05,1.1,5,glow(0xffbe6a,1),-18.95,1.5,0);sign(dh,['चाय • DHABA'],5,1,-19,3.8,5.6,'#a3201c');
  for(const z of[-3,2,4]){bx(dh,.45,.5,1.4,std(0x6a4a2a,1),-17.6,.4,z);add(dh,new THREE.SphereGeometry(.09,8,6),glow(0xffc060,4),-18,2.8,z)}}
 setBiome(b){world.biome=b;for(const l of this.layers)l.m.visible=!!l.show(b);
  this.groundMat.color.set(b.ground);this.shoulderMat.color.set(b.shoulder);this.rockMat.color.set(b.snow?0xb8a894:b.sea?0xb89c7c:b.boulders||b.dunes?0xc0a692:0x8a9678);
  this.right.cross=[[13.4,-.1,0],[13.6,b.drop*.15-.2,.3],[22,b.drop*.75-.2,1],[120,b.drop-.3,12]];
  this.right.mesh.visible=!b.sea;this.left.mesh.visible=!b.both;this.seaR.mesh.visible=!!(b.sea||b.backwater);this.seaL.mesh.visible=!!(b.both||b.backwater);
  const h=b.backwater?-.2:b.drop+.5;for(const q of this.seaR.cross)q[1]=h;for(const q of this.seaL.cross)q[1]=h;
  const edge=b.backwater?24:15;this.seaR.cross[0][0]=edge;this.seaL.cross[2][0]=-edge;
  if(b.backwater){this.right.cross=[[13.4,-.1,0],[13.6,-.12,.3],[22,-.15,1],[25,-.8,3]];this.left.cross=[[-25,-.8,0],[-13.4,-.08,2]]}else this.left.cross=[[-90,-.25,0],[-13.4,-.08,9]];
  /* water edge lines for shore foam */
  this.seaRMat.userData.u.edge.value=edge;this.seaLMat.userData.u.edge.value=-edge;this.backMat.userData.u.edge.value=-25;
  this.seaRMat.userData.u.deep.value.set(b.sea?0x0a3a44:0x06313c);this.seaLMat.userData.u.deep.value.set(b.sea?0x0a3a44:0x06313c);this.backMat.userData.u.deep.value.set(0x123a3a);
  /* terrain palettes */
  const key=b.file.slice(2,-5).split(String.fromCharCode(45))[0],pal=TERRAIN_PAL[key]||TERRAIN_PAL.mumbai;
  const setU=(mat,p,snowA)=>{const u=mat.userData.u;u.surf.value.set(p.surf);u.rock.value.set(p.rock);u.snow.value.set(p.snow);u.snowA.value=snowA??p.snowA;u.snowH1.value=p.snowH[0];u.snowH2.value=p.snowH[1];u.moss.value=p.moss};
  setU(this.terrainMat,pal,pal.snowA);
  setU(this.ridgeMat,{...pal,surf:0x3a3a40,rock:0x2e2e33,snow:pal.snow},1);
  setU(this.farMat,{...pal,surf:0x45464c,rock:0x33343a,snow:pal.snow},1);
  this.street.put(-1e9,30,false);this.kmStones.put(-1e9,30,false);this.boats.put(-1e9,30,false);this.culverts.put(-1e9,30,false);this.pylons.put(-1e9,30,false)}
 setClimate(c){this.roadMat.userData.u.wet.value=c.wet;this.roadMat.userData.u.rain.value=c.rain;this.roadMat.userData.u.time.value=0;
  for(const m of[this.seaRMat,this.seaLMat,this.backMat,this.waterMat]){const u=m.userData.u;u.sky.value.copy(c.hor);u.top.value.copy(c.top);u.fog.value.copy(c.fog);u.dens.value=c.dens;u.glint.value.copy(c.sun).multiplyScalar(c.sunI*.35)}
  this.lampGlowMat.opacity=c.wet*c.lamp*.55;this.lampMat.emissiveIntensity=3*c.lamp;windA.value=.08+c.rain*.55}
 setSun(dir,col,hor){setSun(dir,col,hor)}
 update(ps,time,agents,flashT){const b=world.biome;windU.value=time;
  this.roadMat.userData.u.time.value=time;
  for(const s of this.strips)s.update(ps);for(const s of[this.left,this.right,this.seaL,this.seaR])if(s.mesh.visible)s.update(ps);
  const d=(x,z,xR)=>terrainProfile(xR,b)+terrainDisp(x,z,b);
  this.terrainL.update(ps,(x,z,xR)=>d(x,z,xR));this.terrainR.update(ps,(x,z,xR)=>d(x,z,xR));
  const rd=(x,z,xR)=>40+terrainDisp(x,z,b)*1.5;
  this.ridgeL.update(ps,(x,z,xR)=>rd(x,z,xR));this.ridgeR.update(ps,(x,z,xR)=>rd(x,z,xR));
  const fd=(x,z,xR)=>22+terrainDisp(x*.6,z*.6,b)*.7;
  this.farL.update(ps,(x,z,xR)=>fd(x,z,xR));this.farR.update(ps,(x,z,xR)=>fd(x,z,xR));
  const pa=pumpS(nextIndex(pumpS,ps-90));this.apron.update(ps,pa-75,pa+70);this.apron.mesh.visible=pa-ps<560;
  const tk=Math.max(0,Math.ceil((ps-60-TUNNEL_LEN-1250)/3000)),ta=tunnelS(tk),tv=!!b.tunnel&&ta-ps<520;
  this.tunnel.mesh.visible=tv;if(tv)this.tunnel.update(ps,ta,ta+TUNNEL_LEN);this.put(this.portalA,ta,ps,!!b.tunnel);this.put(this.portalB,ta+TUNNEL_LEN,ps,!!b.tunnel);this.glare.material.opacity=inTunnel(ps)?.9:0;
  for(const l of this.layers)l.update(ps);
  /* repeaters */
  this.street.put(ps,30,!inTunnel(ps),g=>{if(g.userData.halo)g.userData.halo.material.opacity=this.lampGlowMat.opacity*.8});
  this.kmStones.put(ps,120,!!b.dunes&&!inTunnel(ps));
  this.boats.put(ps,150,!!b.backwater);
  this.culverts.put(ps,90,!!b.fields&&!inTunnel(ps));
  this.pylons.put(ps,220,!!b.cables);
  const k=nextIndex(tollS,ps-40),ts=tollS(k),open=openLane(k);this.put(this.toll,ts,ps);
  this.booms.forEach((p,i)=>{const id=`${k}:${i}`,up=i===open||this.lifted===id||agents.some(a=>a.active&&!a.onc&&Math.abs(a.x-LANES[i])<1.6&&Math.abs(a.s-ts)<14);
   this.arrows[i].material.map=this.arrowTex[i===open?1:0];p.visible=this.smashed!==id;p.rotation.z+=((up?1.45:0)-p.rotation.z)*.12});
  this.put(this.pump,pa,ps);this.put(this.cam,camS(nextIndex(camS,ps-40)),ps);for(const f of this.flashes)f.material.opacity=Math.max(0,flashT*4);
  const sg=Math.floor((ps+1140)/1100)*1100+150;this.put(this.sign,sg,ps,!inTunnel(sg));const cp=Math.ceil((ps-20)/750)*750;this.put(this.gate,cp,ps,this.checkpoints&&cp>0&&!inTunnel(cp));
  const wk=nextIndex(workS,ps-WORK_LEN),lane=workLane(wk);this.put(this.work,workS(wk)-90,ps);this.post.position.x=lane?-1.2:-11.6;this.board.material.map=this.boardTex[lane?1:0];this.board.material.color.setScalar(time%.7<.45?1:.4);
  const fs=Math.floor((ps+700)/950)*950-120;this.put(this.falls,fs,ps,!!b.falls&&!inTunnel(fs)&&!inTunnel(fs-30)&&!inTunnel(fs+30)&&leftLimit(fs)>-RAIL-1);this.fallTex.offset.y=(time*.6)%1;this.mists.forEach((m,i)=>m.material.opacity=.16+.08*Math.sin(time*.8+i));
  const ds=Math.floor((ps+800)/850)*850+300;this.put(this.dhaba,ds,ps,!!b.dhaba&&leftLimit(ds)>-RAIL-1)}
 put(g,s,ps,vis=true){const d=s-ps;g.visible=vis&&d>-60&&d<560;g.position.set(cx(s)-cx(ps),0,ps-s);g.rotation.y=-Math.atan(dcx(s))}
}
function boulderGeo(r=1){const g=new THREE.IcosahedronGeometry(r,2);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);const n=trNoise(x*1.7,z*1.7)+trNoise(x*4.3+9,z*4.3+3)*.5;const s=.75+n*.5;
  p.setXYZ(i,x*s,Math.max(0,y)*s*.85,z*s)}g.computeVertexNormals();return g}
/* --------------------------------------------------------------------------
   Showroom — clearcoat floor, reflections, window rain streaks
--------------------------------------------------------------------------- */
export class Showroom{
 constructor(T){const sc=this.scene=new THREE.Scene();sc.background=new THREE.Color(0x0b0d11);this.R=11.5;this.cars=[];this.angle=0;this.target=0;this.vel=0;this.sel=0;
  const conc=std(0x8a8883,.85,0,{map:T.concrete.map}),dark=std(0x17191e,.5,.6),strip=glow(0xf4f8ff,2.4);
  const floorMat=new THREE.MeshPhysicalNodeMaterial({color:0x202226,roughness:.2,metalness:.4,clearcoat:1,clearcoatRoughness:.06,map:T.concrete.map});
  floorMat.normalNode=Fn(()=>{const nm=texture(T.concrete.normal).xyz.sub(.5).mul(vec3(.5,.3,.5));return normalize(normalWorld.add(vec3(nm.x,nm.y,nm.z)))});
  const floor=add(sc,flat(70,70),floorMat,0,0,0);floor.renderOrder=1;this.floorMat=floorMat;
  const view=new THREE.MeshBasicNodeMaterial({map:T.outside,color:0xbbbbbb});
  this.outsideCanvas=T.outside.image;
  for(const[x,z,ry]of[[0,-22,0],[-26,0,Math.PI/2],[26,0,-Math.PI/2],[0,30,Math.PI]]){const w=new THREE.Group();w.position.set(x,0,z);w.rotation.y=ry;sc.add(w);
   bx(w,56,9,.3,conc,0,4.5,-.3);for(const px of[-17,17]){add(w,new THREE.PlaneGeometry(14,5.6),view,px,3,-.1);for(let i=-7;i<=7;i+=2.8)bx(w,.1,5.6,.1,dark,px+i,3,0);bx(w,14,.1,.1,dark,px,3.8,0)}
   for(const px of[-8,0,8]){bx(w,.9,9,.9,conc,px,4.5,.4);bx(w,.92,1.4,.92,std(0xd8a51a,.7,0,{map:T.hazard}),px,.7,.4)}
   for(const px of[-4,4]){for(let j=0;j<3;j++)for(let i=0;i<4;i++){const t=add(w,new THREE.TorusGeometry(.38,.14,8,18),std(0x0d0d0e,.9),px-1.4+i*.55,.55+j*.9,.4);t.rotation.y=1.57}bx(w,1.6,1.1,.6,std(0x8a1b18,.5,.5),px+1.8,.55,.5)}}
  for(let z=-16;z<=24;z+=8)for(let x=-18;x<=18;x+=12){bx(sc,5,.07,.22,strip,x,7.6,z);}for(let z=-12;z<=20;z+=8){bx(sc,52,.18,.18,dark,0,8.3,z);bx(sc,52,.18,.18,dark,0,7.9,z)}
  for(const r of[3.5,3.75]){const ring=add(sc,new THREE.TorusGeometry(r,.035,8,90),r<3.6?glow(0xbfe6ff,1.5):dark,0,.03,this.R);ring.rotation.x=Math.PI/2}
  this.shadowMat=new THREE.MeshBasicNodeMaterial({map:T.glow,color:0x000000,transparent:true,opacity:.8,depthWrite:false,fog:false});
  sc.add(new THREE.HemisphereLight(0xdde8ff,0x26221c,.9));const sun=new THREE.DirectionalLight(0xfff0da,1.5);sun.position.set(5,9,this.R+6);sc.add(sun);
  const spot=new THREE.SpotLight(0xffffff,120,20,.55,.6,1.5);spot.position.set(0,7,this.R+2);spot.target.position.set(0,0,this.R);sc.add(spot,spot.target);
  const rim=new THREE.PointLight(0x6fa8ff,25,14);rim.position.set(-4,2.5,this.R-3);sc.add(rim)}
 build(i,cfg){const old=this.cars[i];if(old){disposeCar(old.car);old.group.removeFromParent()}
  const group=new THREE.Group(),car=createPlayerCar(i,cfg,false);car.head.emissiveIntensity=1.4;const sh=add(group,flat(3.4,6),this.shadowMat,0,.012,0);sh.renderOrder=2;group.add(car.root);this.scene.add(group);this.cars[i]={group,car};this.layout();this.reflect()}
 reflect(){if(this.mirror)this.mirror.removeFromParent();const e=this.cars[this.sel];if(!e)return;this.mirror=e.car.root.clone();this.mirror.scale.y=-1;e.group.add(this.mirror)}
 select(i){const n=CARS.length,step=6.2832/n;let d=(-i*step-this.target)%6.2832;if(d>Math.PI)d-=6.2832;if(d<-Math.PI)d+=6.2832;this.target+=d;this.sel=i;this.reflect()}
 layout(){const step=6.2832/CARS.length;this.cars.forEach((e,i)=>{if(!e)return;const a=i*step+this.angle;e.group.position.set(Math.sin(a)*this.R,0,Math.cos(a)*this.R);e.group.rotation.y=a+Math.PI+.65})}
 update(dt){this.vel+=((this.target-this.angle)*22-this.vel*8.5)*dt;this.angle+=this.vel*dt;this.layout();
  /* subtle window rain streaks on the showroom glass */
  const c=this.outsideCanvas;if(c){const g=c.getContext('2d');g.globalCompositeOperation='destination-out';g.fillStyle='rgba(0,0,0,.12)';g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation='source-over';
   for(let i=0;i<6;i++){const px=Math.random()*c.width,py=Math.random()*c.height,r=1+Math.random()*2.5;g.fillStyle='rgba(170,195,225,.25)';g.beginPath();g.arc(px,py,r,0,7);g.fill();g.fillStyle='rgba(255,255,255,.6)';g.fillRect(px-r*.4,py-r*.6,1.2,1.2)}}}
}
