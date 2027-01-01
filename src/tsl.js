import * as THREE from 'three';
import {uniform,uniformArray,vec2,vec3,float,uv,time,positionLocal,positionGeometry,positionWorld,cameraPosition,materialColor,materialRoughness,materialNormal,normalViewGeometry,mix,smoothstep,clamp,max,dot,reflect,length,sin,cos,mx_noise_float,mx_fractal_noise_float} from 'three/tsl';

export function createSky(radius){
 const a=uniform(new THREE.Color()),b=uniform(new THREE.Color()),f=uniform(0);
 const d=positionLocal.normalize();
 const base=mix(b,a,clamp(d.y.mul(2),0,1).pow(.7));
 const p=d.xz.div(max(d.y,0).add(.18)).mul(1.4).add(vec2(time.mul(.008),0));
 const n=mx_fractal_noise_float(vec3(p,0),4,2,.5);
 const cloud=smoothstep(0,.7,n).mul(smoothstep(0,.25,d.y));
 const lit=mix(base,b.mul(1.2).add(a.mul(.15)),cloud.mul(.75));
 const flash=vec3(.55,.65,.9).mul(f).mul(smoothstep(0,.4,d.y)).mul(cloud.add(.4));
 const m=new THREE.MeshBasicNodeMaterial({side:THREE.BackSide,depthWrite:false,fog:false});
 m.colorNode=lit.add(flash);
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,32,20),m);mesh.frustumCulled=false;
 return{mesh,uniforms:{a,b,f}};
}

export function swayMaterial(params){
 const m=new THREE.MeshStandardNodeMaterial(params);
 const g=positionGeometry,am=length(g.xz).mul(.03);
 const x=sin(time.mul(1.7).add(g.z.mul(.6))).mul(am),y=sin(time.mul(2.3).add(g.x)).mul(am).mul(.6);
 m.positionNode=positionLocal.add(vec3(x,y,0));
 return m;
}

export function createWater(glintColor){
 const sky=uniform(new THREE.Color()),top=uniform(new THREE.Color()),glint=uniform(glintColor),deep=uniform(new THREE.Color(0x06313c));
 const u=uv(),p=vec2(u.x,u.y.mul(24));
 const a=cos(p.x.add(p.y).mul(.9).sub(time.mul(2.1))).mul(.06);
 const gx=cos(p.x.mul(.45).add(time.mul(1.4))).mul(.09).add(a).add(cos(p.x.mul(2.3).add(p.y.mul(1.1)).add(time.mul(3))).mul(.045));
 const gz=cos(p.y.mul(.31).add(time)).mul(.09).add(a).add(cos(p.y.mul(2.7).sub(p.x).add(time.mul(2.4))).mul(.045));
 const n=vec3(gx.negate(),1,gz.negate()).normalize(),v=cameraPosition.sub(positionWorld).normalize();
 const fres=float(1).sub(max(dot(n,v),0)).pow(5).mul(.97).add(.03);
 const rf=reflect(v.negate(),n);
 const body=mix(deep,mix(sky,top,clamp(rf.y.mul(2),0,1)),clamp(fres.add(.15),0,1));
 const spec=glint.mul(max(dot(rf,vec3(-.3,.25,-.9).normalize()),0).pow(90)).mul(1.5);
 const foam=float(1).sub(smoothstep(0,7,u.x)).mul(smoothstep(.55,1,sin(u.x.mul(1.6).add(time.mul(2)).add(sin(p.y.mul(.4)).mul(2)))));
 const m=new THREE.MeshBasicNodeMaterial();
 m.colorNode=mix(body.add(spec),vec3(.85,.9,.92),foam.mul(.8));
 return{material:m,sky,top,glint};
}

export function createWetRoad(params){
 const m=new THREE.MeshStandardNodeMaterial(params);
 const wetness=uniform(0),scroll=uniform(0);
 const puddles=Array.from({length:12},()=>new THREE.Vector4(0,1e5,1,1));
 const list=uniformArray(puddles,'vec4');
 const road=vec2(positionWorld.x,scroll.sub(positionWorld.z));
 const ragged=mx_noise_float(road.mul(.9)).mul(.45).add(mx_noise_float(road.mul(3.1)).mul(.2));
 let pool=float(0);
 for(let i=0;i<puddles.length;i++){
  const q=list.element(i);
  const d=length(positionWorld.xz.sub(q.xy).div(q.zw)).add(ragged);
  pool=max(pool,float(1).sub(smoothstep(.75,1.2,d)));
 }
 const mask=pool.mul(wetness);
 const damp=smoothstep(-.1,.5,mx_noise_float(road.mul(.16))).mul(wetness);
 m.colorNode=materialColor.mul(float(1).sub(mask.mul(.5))).mul(float(1).sub(damp.mul(.25)));
 m.roughnessNode=mix(materialRoughness.mul(float(1).sub(damp.mul(.45))),float(.03),mask);
 m.normalNode=mix(materialNormal,normalViewGeometry,mask).normalize();
 return{material:m,wetness,scroll,puddles};
}