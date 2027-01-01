import * as THREE from 'three';
import { texture, float, instancedDynamicBufferAttribute } from 'three/tsl';

const D=new THREE.Object3D(),C=new THREE.Color();

export class Rain{
 constructor(scene,max){
  this.count=max;
  this.mat=new THREE.MeshBasicMaterial({color:0xaec8f0,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});
  this.mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(.014,.85),this.mat,max);
  this.mesh.frustumCulled=false;
  scene.add(this.mesh);
  this.d=Array.from({length:max},()=>({x:(Math.random()-.5)*44,y:Math.random()*16,z:Math.random()*58-48,k:.6+Math.random()*.7}));
 }
 update(dt,speed,amount){
  this.mat.opacity=.42*amount;
  const n=this.mesh.count=Math.min(this.d.length,Math.floor(this.count*amount)),tilt=Math.min(1.25,speed*.02);
  for(let i=0;i<n;i++){
   const d=this.d[i];
   d.y-=19*d.k*dt;d.z+=speed*dt*.8;d.x+=2.2*dt;
   if(d.y<0)d.y+=16;
   if(d.z>10)d.z-=58;
   if(d.x>22)d.x-=44;
   D.position.set(d.x,d.y,d.z);D.rotation.set(tilt,0,.12);D.scale.set(1,d.k,1);D.updateMatrix();
   this.mesh.setMatrixAt(i,D.matrix);
  }
  this.mesh.instanceMatrix.needsUpdate=true;
 }
}

class Pool{
 constructor(scene,map,n,size,additive,opacity){
  this.n=n;this.i=0;this.g=0;
  this.p=new Float32Array(n*3).fill(-999);
  this.v=new Float32Array(n*3);
  this.life=new Float32Array(n);
  this.col=new Float32Array(n*3);
  this.posAttr=new THREE.InstancedBufferAttribute(this.p,3);
  this.colAttr=new THREE.InstancedBufferAttribute(this.col,3);
  this.posAttr.setUsage(THREE.DynamicDrawUsage);
  this.colAttr.setUsage(THREE.DynamicDrawUsage);

  const mat=new THREE.SpriteNodeMaterial({transparent:true,depthWrite:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending});
  const tex=texture(map);
  mat.positionNode=instancedDynamicBufferAttribute(this.posAttr,'vec3');
  mat.colorNode=instancedDynamicBufferAttribute(this.colAttr,'vec3').mul(tex.rgb);
  mat.opacityNode=tex.a.mul(float(opacity));
  mat.scaleNode=float(size*.55);

  const o=new THREE.Sprite(mat);
  o.count=n;
  o.frustumCulled=false;
  scene.add(o);
 }
 emit(x,y,z,vx,vy,vz,life,color){
  const i=this.i=(this.i+1)%this.n,k=i*3;
  this.p[k]=x;this.p[k+1]=y;this.p[k+2]=z;
  this.v[k]=vx;this.v[k+1]=vy;this.v[k+2]=vz;
  this.life[i]=life;
  C.set(color);
  this.col[k]=C.r;this.col[k+1]=C.g;this.col[k+2]=C.b;
 }
 update(dt,sx,sz){
  for(let i=0;i<this.n;i++){
   const k=i*3;
   if(this.life[i]<=0){this.p[k+1]=-999;continue;}
   this.life[i]-=dt;
   this.v[k+1]-=this.g*dt;
   this.p[k]+=this.v[k]*dt+sx;
   this.p[k+1]+=this.v[k+1]*dt;
   this.p[k+2]+=this.v[k+2]*dt+sz;
  }
  this.posAttr.needsUpdate=true;
  this.colAttr.needsUpdate=true;
 }
}

export class Effects{
 constructor(scene,T){
  this.spray=new Pool(scene,T.glow,600,.9,false,.22);
  this.smoke=new Pool(scene,T.glow,200,1.8,false,.28);
  this.sparks=new Pool(scene,T.glow,220,.14,true,1);
  this.sparks.g=12;
  this.splash=new Pool(scene,T.glow,220,.22,false,.5);
  this.rain=new Rain(scene,3600);

  // skid marks
  const N=this.N=600,g=new THREE.BufferGeometry(),idx=[];
  this.sp=new Float32Array(N*12);
  this.sa=new Float32Array(N*16);
  for(let i=0;i<N;i++){const a=i*4;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
  g.setAttribute('position',new THREE.BufferAttribute(this.sp,3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color',new THREE.BufferAttribute(this.sa,4).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  this.skidGeo=g;
  const skid=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,side:THREE.DoubleSide}));
  skid.frustumCulled=false;
  scene.add(skid);
  this.si=0;this.last=[null,null];

  // ground light glows
  const gp=new THREE.PlaneGeometry(1,1);
  gp.rotateX(-Math.PI/2);
  this.glows=new THREE.InstancedMesh(gp,new THREE.MeshBasicMaterial({map:T.glow,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false}),60);
  this.glows.frustumCulled=false;
  for(let i=0;i<60;i++)this.glows.setColorAt(i,C.set(0xffffff));
  scene.add(this.glows);
  this.gn=0;
 }
 reset(){
  for(const p of [this.spray,this.smoke,this.sparks,this.splash])p.life.fill(0);
  this.sa.fill(0);
  this.last=[null,null];
 }
 glow(x,z,color,w,l){
  if(this.gn>=60)return;
  D.position.set(x,.035,z+l*.4);D.rotation.set(0,0,0);D.scale.set(w,1,l);D.updateMatrix();
  this.glows.setMatrixAt(this.gn,D.matrix);
  this.glows.setColorAt(this.gn,C.set(color));
  this.gn++;
 }
 mark(w,x,z,on){
  const l=this.last[w];
  if(!on){this.last[w]=null;return;}
  if(l){
   const i=this.si=(this.si+1)%this.N;
   this.sp.set([l.x-.13,.02,l.z,l.x+.13,.02,l.z,x-.13,.02,z,x+.13,.02,z],i*12);
   for(let v=0;v<4;v++)this.sa.set([0,0,0,.65],i*16+v*4);
   l.x=x;l.z=z;
  }else this.last[w]={x,z};
 }
 update(dt,speed,rain,sx,sz){
  this.glows.count=this.gn;this.gn=0;
  this.glows.instanceMatrix.needsUpdate=true;
  this.glows.instanceColor.needsUpdate=true;
  for(let i=0;i<this.N*12;i+=3){this.sp[i]+=sx;this.sp[i+2]+=sz;}
  for(const l of this.last)if(l){l.x+=sx;l.z+=sz;}
  for(let i=3;i<this.sa.length;i+=4)if(this.sa[i]>0)this.sa[i]=Math.max(0,this.sa[i]-dt*.07);
  this.skidGeo.attributes.position.needsUpdate=true;
  this.skidGeo.attributes.color.needsUpdate=true;
  if(rain>.2&&dt>0)for(let i=0;i<4;i++)if(Math.random()<rain)this.splash.emit((Math.random()-.5)*20,.05,-Math.random()*26+3,0,.4,0,.12,0x9fb4d0);
  for(const p of [this.spray,this.smoke,this.sparks,this.splash])p.update(dt,sx,sz);
  this.rain.update(dt,speed,rain);
 }
}