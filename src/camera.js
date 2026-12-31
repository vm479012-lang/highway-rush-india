import * as THREE from 'three';
import {cx,dcx,inTunnel} from './config.js';
export const CAM_NAMES=['Chase','Hood','RHD Cockpit'];
const V=new THREE.Vector3(),W=new THREE.Vector3();
export class CameraRig{
 constructor(){this.camera=new THREE.PerspectiveCamera(56,1,.1,1400);this.mirror=new THREE.PerspectiveCamera(48,3,.3,600);this.mode=0;this.shake=0;this.x=0;this.vx=0;this.look=new THREE.Vector3();this.snap=true;this.swoop=0;this.pos=new THREE.Vector3();this.tgt=new THREE.Vector3();this.fovT=56}
 cycle(){this.mode=(this.mode+1)%3;this.snap=true}
 toShowroom(R){this.pos.set(11,5,R+15);this.tgt.set(0,1,R-3)}
 showroom(dt,time,w,h,R,screen,drag){const cam=this.camera,wide=w>760,a=.12+drag+Math.sin(time*.13)*.06,d=screen==='garage'?8.6:7.6;
  V.set(Math.sin(a)*d,1.9+Math.sin(time*.5)*.04,R+Math.cos(a)*d);W.set(0,.7,R);
  const k=1-Math.exp(-2.4*dt);this.pos.lerp(V,k);this.tgt.lerp(W,k);cam.position.copy(this.pos);cam.lookAt(this.tgt);cam.fov=wide?(screen==='garage'?44:42):66;
  const ox=screen==='garage'&&wide?w*.12:0,oy=wide?0:h*.1;if(ox||oy)cam.setViewOffset(w,h,ox,oy,w,h);else cam.clearViewOffset();cam.updateProjectionMatrix();this.snap=true}
 /* critically-damped chase: smooth look-ahead, lateral lag, FOV kick on nitro,
   micro-shake + speed-line intensity past 180 km/h */
 drive(dt,p,pose,car,c,time){const cam=this.camera,speed=Math.abs(p.vx),kmh=speed*3.6,yaw=Math.atan(dcx(pose.s))+pose.psi;
  if(this.snap){this.x=pose.x;this.vx=0;this.snap=false}
  this.vx+=((pose.x-this.x)*64-this.vx*14)*dt;this.x+=this.vx*dt;this.shake=Math.max(0,this.shake-dt*2.5);
  const fast=kmh>180?(kmh-180)/60:0;
  const k=this.shake*.12+(speed>50?(speed-50)*.00045:0)+(p.nitroOn?.012:0)+Math.abs(p.heave)*.1+fast*.018,sx=(Math.sin(time*67)+Math.sin(time*41))*k*.5,sy=Math.sin(time*53)*k*.5;
  if(this.mode===0){
   /* look-ahead along the road, lateral lag follows the car's x smoothly */
   const d=5.4+c.len*.35+speed*.008,h=2.25+Math.max(0,car.lift)*1.4;
   cam.position.set(this.x-Math.sin(yaw)*d*.7+sx,h+p.pitch*7+p.heave*.3+sy,Math.cos(yaw*.7)*d);
   if(inTunnel(pose.s))cam.position.y=Math.min(cam.position.y,5);
   this.look.set(this.x*.6+pose.x*.4+cx(pose.s+14)-cx(pose.s)+Math.sin(pose.psi)*4,1+car.lift*.4-p.pitch*3,-14)}
  else{const l=this.mode===1?[0,c.roofY-.08,-.55]:[.38,1.24+car.lift+p.heave*.12,.12],co=Math.cos(yaw),si=Math.sin(yaw);
   cam.position.set(pose.x+l[0]*co-l[2]*si+sx*.25,l[1]+sy*.3,l[0]*si+l[2]*co);this.look.set(cam.position.x+si*30,cam.position.y-(this.mode===2?3.4:1.8)+p.pitch*22,cam.position.z-co*30)}
  if(this.swoop>0){this.swoop=Math.max(0,this.swoop-dt/1.2);const t=this.swoop*this.swoop*(3-2*this.swoop),a=t*2.5,d=7;
   V.set(pose.x+Math.sin(a)*d,1.5+(1-t),Math.cos(a)*d);W.set(pose.x,.8,0);cam.position.lerp(V,Math.min(1,t*2.5));this.look.lerp(W,Math.min(1,t*2.5))}
  cam.lookAt(this.look);if(this.mode===2&&!this.swoop)cam.rotateZ(-p.rollA*.3);
  /* FOV kick: 54° base up to 72° on nitro, speed-coupled widening */
  const fov=(cam.aspect<1?14:0)+(p.nitroOn?72:(this.mode===2?62:54)+Math.min(8,speed*.09));
  this.fovT+=(fov-this.fovT)*Math.min(1,dt*4);cam.fov=this.fovT;cam.clearViewOffset();cam.updateProjectionMatrix();
  this.mirror.position.set(pose.x,1.5+car.lift,.8);this.mirror.rotation.set(0,Math.PI-yaw,0);
  /* speed-line intensity for the HUD streak layer */
  this.lineI=Math.max(0,Math.min(1,fast*1.4)+(p.nitroOn?.5:0))}
}
