import {RAIL,LANES,MEDIAN,curvature,leftLimit,closedLane,rumbles,tollS,openLane,nextIndex,world} from './config.js';
import {queryPuddleWetness} from './textures.js';
export const STEP=1/120;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export function createState(){return{s:30,x:LANES[1],psi:0,vx:0,vy:0,r:0,gear:1,rpm:900,steer:0,throttle:0,brake:0,fuel:100,nitro:100,heat:0,shiftT:0,holdS:0,pitch:0,pitchV:0,rollA:0,rollV:0,heave:0,heaveV:0,slip:0,scrape:0,scraping:false,abs:false,nitroOn:false,puddle:false,brakeHeat:0,time:0,hitCd:0,serviceBrake:false,events:[],prev:{s:30,x:LANES[1],psi:0}}}
const spring=(p,k,v,target,w,dt)=>{p[v]+=((target-p[k])*w*w-2*w*.95*p[v])*dt;p[k]+=p[v]*dt};
export function stepVehicle(p,c,inp,dt,env){
 p.prev.s=p.s;p.prev.x=p.x;p.prev.psi=p.psi;p.time+=dt;p.hitCd-=dt;p.shiftT-=dt;
 const speed=Math.hypot(p.vx,p.vy),kmh=speed*3.6,g=9.81;
 /* progressive tap-vs-hold steering: short taps ramp fast, sustained holds
   reach full lock — progressive, never a jump */
 p.holdT=(p.holdT||0)+dt;
 const target=Math.sign(inp.steer)*Math.abs(inp.steer)**1.18;
 const tapPow=1-Math.exp(-11*dt),holdPow=clamp(1-Math.exp(-2.2*dt)+0.2*Math.min(1,p.holdT/.8),0,1.15);
 const steerIn=clamp(target*(tapPow*.75+holdPow*.25),-1,1);
 p.steer+=(steerIn-p.steer)*(1-Math.exp(-(Math.abs(steerIn)>Math.abs(p.steer)?8.5:12)*dt));
 /* speed-tapered max steer: full lock below ~120 km/h, fading toward ~34 % at 220+ */
 const spK=clamp((220-kmh)/(220-120),0,1);
 p.steer*=0.34+0.66*spK;
 /* asymmetric steering filter — smooths correction inputs, keeps hold stable */
 p.steer*=0.94+0.06*spK;
 p.steer=clamp(p.steer,-1,1);
 const delta=p.steer*(c.steerLo+(c.steerHi-c.steerLo)*clamp(kmh/220,0,1)**.7);
 /* throttle ramp for smooth launch */
 let thr=inp.throttle,brk=inp.brake;
 if(p.gear>0&&inp.brake>0&&p.vx<.4){p.holdS+=dt;if(p.holdS>.25){p.gear=-1;p.holdS=0;p.events.push('reverse')}}
 else if(p.gear<0&&inp.throttle>0&&p.vx>-.4){p.holdS+=dt;if(p.holdS>.25){p.gear=1;p.holdS=0}}else p.holdS=0;
 if(p.gear<0){thr=inp.brake;brk=inp.throttle}
 if(p.fuel<=0)thr=0;
 if(thr<.1&&p.throttle>.8&&p.rpm>c.red*.65&&c.sound!=='ev')p.events.push('pop');
 p.throttle+=(thr-p.throttle)*(1-Math.exp(-6*dt));
 p.brake+=clamp(brk-p.brake,-10*dt,9*dt);
 p.nitroOn=inp.nitro&&p.nitro>0&&p.gear>0&&p.fuel>0;if(p.nitroOn)p.nitro=Math.max(0,p.nitro-22/c.nitroCap*dt);
 const ratio=p.gear<0?c.gears[0]:c.gears[p.gear-1],toRpm=c.final*9.5493/c.wr,wheelRpm=Math.abs(p.vx)*ratio*toRpm;
 p.rpm+=(clamp(Math.max(wheelRpm,c.idle+p.throttle*(speed<6?c.red*.35:0)),c.idle,c.red)-p.rpm)*Math.min(1,dt*14);
 /* auto-transmission hysteresis */
 if(p.gear>0&&p.shiftT<=0){if(wheelRpm>c.red*.92&&p.gear<c.gears.length){p.gear++;p.shiftT=.2;p.events.push('shift')}else if(p.gear>1&&Math.abs(p.vx)*c.gears[p.gear-2]*toRpm<c.red*.68){p.gear--;p.shiftT=.15}}
 /* standing-water wetness (shared with the TSL road shader) */
 const wx=cxWorld(p.s,p.x);
 p.puddle=env.wet>.4&&queryPuddleWetness(wx.x,wx.z,env.wet)>.5;
 const offEdge=p.x<-11.1&&leftLimit(p.s)>-RAIL-.5;
 /* grip: wet road + puddles reduce traction, but a hard floor keeps
   service braking drift-free (≥0.94 rear lateral grip while braking) */
 let grip=1-env.wet*.05;
 if(p.puddle)grip=Math.min(grip,0.94-0.06*queryPuddleWetness(wx.x,wx.z,env.wet));
 if(offEdge)grip=Math.min(grip,.8);
 grip=Math.min(1,grip*(1+c.wetBonus));
 p.serviceBrake=!!(inp.brake&&!inp.hand&&p.gear>0);
 if(p.serviceBrake)grip=Math.max(grip,.94);
 const mu=c.mu*grip,m=c.mass,L=c.wb,a=L*(1-c.bias),b=L*c.bias;
 const rn=p.rpm/c.red,torque=c.sound==='ev'?1.05-.25*rn:.72+.55*rn-.42*rn*rn;
 const top=c.top/3.6*(p.nitroOn?1.1:1);
 let drive=p.throttle*c.engine*torque*(.38+.62*ratio/c.gears[0])*(p.nitroOn?c.nitro:1);
 if(p.shiftT>0)drive*=.2;
 drive=Math.min(drive,mu*m*g*.9)*clamp((top-Math.abs(p.vx))/(top*.05),0,1);
 if(p.gear<0)drive=p.vx>-9?-drive*.45:0;
 p.abs=p.brake>.8&&speed>5;
 /* drift-free service braking: no ABS wobble, balanced decel, ~2.0 s stop
   from 120–150 km/h; handbrake (Space) stays separate for deliberate drift */
 let decel=p.brake*(c.brakeDecel*c.brakeMul*(.62+.38*grip)+1.2);
 if(inp.hand)decel+=2.5;
 const resist=c.drag*p.vx*Math.abs(p.vx)+c.roll*p.vx,ax0=(drive-resist)/m,bd=decel*dt;
 p.vx+=(ax0+p.vy*p.r)*dt;p.vx=Math.abs(p.vx)<=bd?0:p.vx-Math.sign(p.vx)*bd;
 const ax=ax0-Math.sign(p.vx)*decel;
 const transfer=clamp(-ax*m*c.cg/L,-m*g*.18,m*g*.18),Fzf=m*g*c.bias+transfer,Fzr=m*g*(1-c.bias)-transfer;
 const u=Math.max(Math.abs(p.vx),4),dir=p.vx<0?-1:1,af=Math.atan2(p.vy+a*p.r,u)-delta*dir,ar=Math.atan2(p.vy-b*p.r,u);
 const Ff=-mu*Fzf*Math.tanh(c.cf*af)*Math.cos(delta),Fr=-mu*Fzr*(inp.hand?.38:1)*Math.tanh(c.cr*ar);
 const limit=mu*g/u,kin=p.vx*Math.tan(delta)/L;
 /* strong yaw-rate damping — kills yaw buildup during service braking */
 const yawDamp=p.serviceBrake?5.2:(inp.hand?1.4:2.9);
 const rT=inp.hand?kin*.8:clamp(kin,-limit,limit);
 const vy=p.vy+((Ff+Fr)/m-p.vx*p.r)*dt,r=p.r+((a*Ff-b*Fr)/(m*a*b*1.15)-(p.r-rT)*yawDamp)*dt,blend=clamp((speed-4)/7,0,1);
 p.r=clamp(kin*(1-blend)+r*blend,-2.2,2.2);p.vy=vy*blend+b*kin*(1-blend)*.3;
 if(speed<.15&&!p.throttle){p.vx=p.vy=p.r=0}
 p.slip=speed>5?clamp((Math.abs(ar)-.05)/.2+(inp.hand?.7:0),0,1):0;
 if(p.serviceBrake)p.slip=0;
 p.psi+=(p.r-curvature(p.s)*p.vx*.2)*dt;
 if(!inp.hand&&speed>8){p.psi*=1-Math.min(1,dt*(p.serviceBrake?3.4:1.8)*(1-Math.min(1,Math.abs(p.steer)*2)));if(Math.abs(p.psi)>.32){p.psi=Math.sign(p.psi)*.32;p.r*=.9}}
 p.psi=clamp(p.psi,-1.2,1.2);
 const oldS=p.s;p.s+=(p.vx*Math.cos(p.psi)-p.vy*Math.sin(p.psi))*dt;p.x+=(p.vx*Math.sin(p.psi)+p.vy*Math.cos(p.psi))*dt;
 if(p.s<5){p.s=5;p.vx=Math.max(0,p.vx)}
 const extent=Math.abs(Math.sin(p.psi))*c.len/2+c.hw,lo=leftLimit(p.s)+extent,hi=-MEDIAN+.15-extent;p.scrape=Math.max(0,p.scrape-dt*5);
 if(p.x<lo||p.x>hi){const side=p.x<lo?-1:1,into=(p.vx*Math.sin(p.psi)+p.vy*Math.cos(p.psi))*side;p.x=side<0?lo:hi;
  if(!p.scraping){const ang=Math.atan2(Math.max(0,into),Math.max(1,Math.abs(p.vx)));p.vx*=.92-.06*clamp(ang/.5,0,1);if(into>3)p.events.push('crash')}
  p.scraping=true;p.vy=0;p.r=0;p.psi=-side*.012*dir;p.vx*=1-.04*dt;if(speed>3)p.scrape=clamp(.35+speed/60,0,1)}
 else if(p.x>lo+.06&&p.x<hi-.06)p.scraping=false;
 for(const q of rumbles(p.s))if(oldS<q&&p.s>=q&&p.x<-.5){p.heaveV+=Math.min(1.1,speed*.035);p.events.push('rumble')}
 const cl=closedLane(p.s);if(cl>=0&&Math.abs(p.x-LANES[cl])<1.9&&speed>3&&p.hitCd<0){p.hitCd=.5;p.vx*=.82;p.events.push('cone')}
 const tk=nextIndex(tollS,oldS),ts=tollS(tk);
 if(p.s>=ts&&oldS<ts){const lane=LANES.reduce((best,x,i)=>Math.abs(p.x-x)<Math.abs(p.x-LANES[best])?i:best,0);
  if(lane===openLane(tk))p.events.push({type:'toll',clean:true});else if(kmh<=30)p.events.push({type:'toll',lift:`${tk}:${lane}`});else{p.vx*=.55;p.events.push({type:'toll',smash:`${tk}:${lane}`})}}
 spring(p,'pitch','pitchV',clamp(ax*(ax<0?.0038:.0032)*(c.cg>.6?1.5:1),-.075,.035),12,dt);spring(p,'rollA','rollV',clamp(-p.vx*p.r*.0042*(c.cg>.6?1.6:1),-.07,.07),10,dt);spring(p,'heave','heaveV',0,16,dt);
 p.brakeHeat=clamp(p.brakeHeat+(p.brake*speed*.014-.12)*dt,0,1);
 p.fuel=Math.max(0,p.fuel-c.burn*(.07+p.throttle*.33+(p.nitroOn?.25:0))*dt*(env.freeFuel?0:1));
 if(!Number.isFinite(p.s+p.x+p.psi+p.vx+p.vy+p.r+p.rpm+p.pitch+p.rollA+p.heave)){console.error('Non-finite physics value');Object.assign(p,p.prev);p.vx=p.vy=p.r=p.pitch=p.rollA=p.heave=p.pitchV=p.rollV=p.heaveV=0;p.rpm=c.idle}
}
function cxWorld(s,x){return{x:(world.biome.a1*Math.sin(s/290)+world.biome.a2*Math.sin(s/103))+x,z:s}}
/* ---------- collisions: physical impact, zero health loss, unlimited health ---------- */
export function collide(p,c,agents){
 const ha=c.len/2,wa=c.hw;
 for(const a of agents){if(!a.active||Math.abs(a.s-p.s)>14)continue;
  const ds=a.s-p.s,dx=a.x-p.x,cs=Math.cos(p.psi),sn=Math.sin(p.psi),hb=a.len/2,wb=a.wid/2;let best=1e9,nx=0,ns=0;
  for(const [ux,us] of [[sn,cs],[cs,-sn],[0,1],[1,0]]){const o=ha*Math.abs(sn*ux+cs*us)+wa*Math.abs(cs*ux-sn*us)+hb*Math.abs(us)+wb*Math.abs(ux)-Math.abs(dx*ux+ds*us);
   if(o<=0){best=0;break}if(o<best){best=o;const sg=dx*ux+ds*us<0?-1:1;nx=ux*sg;ns=us*sg}}
  if(best<=0)continue;p.x-=nx*best;p.s-=ns*best;
  let wx=p.vx*sn+p.vy*cs,ws=p.vx*cs-p.vy*sn;const av=a.onc?-a.v:a.v,rel=wx*nx+(ws-av)*ns;
  if(rel>0){const mb=a.type==='bus'||a.type==='truck'?9000:a.type==='bike'?220:1600,share=mb/(c.mass+mb),j=rel*1.25*share;wx-=nx*j;ws-=ns*j;p.vx=wx*sn+ws*cs;p.vy=(wx*cs-ws*sn)*.5;
   a.v=Math.max(0,a.v+(a.onc?-1:1)*ns*rel*(1-share));a.x+=nx*.4;if(p.hitCd<0&&rel>1.5){p.hitCd=.35;p.events.push({type:'hit',power:rel/15})}}}
}
