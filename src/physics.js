import {RAIL,LANES,MEDIAN,curvature,leftLimit,inPuddle,closedLane,rumbles,tollS,openLane,nextIndex} from './config.js';
export const STEP=1/120;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function createState(){return{s:30,x:LANES[1],psi:0,vx:0,vy:0,r:0,gear:1,rpm:900,steer:0,delta:0,hold:0,dir:0,base:0,goal:null,gas:0,throttle:0,brake:0,fuel:100,nitro:100,heat:0,shiftT:0,holdS:0,pitch:0,pitchV:0,rollA:0,rollV:0,heave:0,heaveV:0,slip:0,scrape:0,scraping:false,abs:false,nitroOn:false,puddle:false,brakeHeat:0,time:0,hitCd:0,events:[],prev:{s:30,x:LANES[1],psi:0}}}
const spring=(p,k,v,target,w,dt)=>{p[v]+=((target-p[k])*w*w-2*w*.95*p[v])*dt;p[k]+=p[v]*dt};
export function stepVehicle(p,c,inp,dt,env){
 p.prev.s=p.s;p.prev.x=p.x;p.prev.psi=p.psi;p.time+=dt;p.hitCd-=dt;p.shiftT-=dt;
 const speed=Math.hypot(p.vx,p.vy),kmh=speed*3.6,g=9.81;

 /* pedals and direction */
 let thr=inp.throttle,brk=inp.brake;
 if(p.gear>0&&inp.brake>0&&p.vx<.4){p.holdS+=dt;if(p.holdS>.25){p.gear=-1;p.holdS=0;p.events.push('reverse')}}
 else if(p.gear<0&&inp.throttle>0&&p.vx>-.4){p.holdS+=dt;if(p.holdS>.25){p.gear=1;p.holdS=0}}else p.holdS=0;
 if(p.gear<0){thr=inp.brake;brk=inp.throttle}
 if(p.fuel<=0)thr=0;
 if(thr<.1&&p.gas>.8&&p.rpm>c.red*.65&&c.sound!=='ev')p.events.push('pop');
 p.gas=thr;p.throttle+=clamp(thr-p.throttle,-8*dt,4*dt);p.brake+=clamp(brk-p.brake,-10*dt,9*dt);
 const braking=p.brake>.05&&!inp.hand;

 /* steering: a tap glides one lane, a hold builds up */
 const dirIn=Math.sign(inp.steer);
 if(dirIn){if(dirIn!==p.dir){p.base=p.goal??p.x;p.dir=dirIn;p.hold=0}p.hold+=dt;p.goal=null}
 else{if(p.dir&&p.hold<.2&&speed>8&&!braking&&!inp.hand)p.goal=clamp(p.base+p.dir*3.5,leftLimit(p.s)+1.5,-MEDIAN-1.3);p.dir=0;p.hold=0}
 if(braking||inp.hand||speed<8)p.goal=null;
 const taper=c.steerLo+(c.steerHi-c.steerLo)*clamp(kmh/220,0,1)**.7;
 const maxAngle=inp.hand?taper:Math.min(c.steerLo,Math.atan(c.wb*9/Math.max(speed*speed,1)));
 let target=inp.steer*(.45+.55*Math.min(1,p.hold/.45));
 if(p.goal!==null){
  const lat=clamp((p.goal-p.x)*2,-3.8,3.8),want=Math.asin(clamp(lat/speed,-.25,.25)),rate=(want-p.psi)*4+curvature(p.s)*p.vx*.2;
  target=clamp(rate*c.wb/(speed*maxAngle),-1,1);
  if(Math.abs(p.goal-p.x)<.08&&Math.abs(p.psi)<.008)p.goal=null}
 p.steer+=(target-p.steer)*(1-Math.exp(-(Math.abs(target)>Math.abs(p.steer)?8.5:12)*dt));
 let delta=p.steer*maxAngle;
 if(p.vx>8&&Math.abs(p.vy)>1)delta+=clamp(Math.atan2(p.vy,p.vx)*.5,-.15,.15);
 p.delta=delta;

 /* powertrain */
 p.nitroOn=inp.nitro&&p.nitro>0&&p.gear>0&&p.fuel>0;if(p.nitroOn)p.nitro=Math.max(0,p.nitro-22/c.nitroCap*dt);
 const ratio=p.gear<0?c.gears[0]:c.gears[p.gear-1],toRpm=c.final*9.5493/c.wr,wheelRpm=Math.abs(p.vx)*ratio*toRpm;
 p.rpm+=(clamp(Math.max(wheelRpm,c.idle+thr*(speed<6?c.red*.35:0)),c.idle,c.red)-p.rpm)*Math.min(1,dt*14);
 if(p.gear>0&&p.shiftT<=0){if(wheelRpm>c.red*.92&&p.gear<c.gears.length){p.gear++;p.shiftT=.2;p.events.push('shift')}else if(p.gear>1&&Math.abs(p.vx)*c.gears[p.gear-2]*toRpm<c.red*.68){p.gear--;p.shiftT=.15}}
 p.puddle=env.wet>.4&&inPuddle(p.s,p.x);
 const offEdge=p.x<-11.1&&leftLimit(p.s)>-RAIL-.5;
 let grip=1-env.wet*.08;if(p.puddle)grip=.68;if(offEdge)grip=Math.min(grip,.78);if(grip<1)grip=Math.min(1,grip*(1+c.wetBonus));
 const mu=c.mu*grip,m=c.mass,L=c.wb,a=L*(1-c.bias),b=L*c.bias;
 const rn=p.rpm/c.red,torque=c.sound==='ev'?1.05-.25*rn:.72+.55*rn-.42*rn*rn;
 const top=c.top/3.6*(p.nitroOn?1.1:1);
 let drive=p.throttle*c.engine*torque*(.38+.62*ratio/c.gears[0])*(p.nitroOn?c.nitro:1);
 if(p.shiftT>0)drive*=.2;
 drive=Math.min(drive,mu*m*g*.9)*clamp((top-Math.abs(p.vx))/(top*.05),0,1);
 if(p.gear<0)drive=p.vx>-9?-drive*.45:0;
 if(braking)drive=0;

 /* brakes: about 2 s from 140 km/h, easing off just before the stop */
 p.abs=p.brake>.8&&speed>5;
 let decel=braking?p.brake*c.brakeDecel*c.brakeMul*1.1*(.85+.15*grip)*(.45+.55*Math.min(1,speed/6)):p.brake*c.brakeDecel*c.brakeMul*(.6+.4*grip);
 if(inp.hand)decel+=2.5;
 const resist=c.drag*p.vx*Math.abs(p.vx)+c.roll*p.vx,ax0=(drive-resist)/m,bd=decel*dt;
 p.vx+=(ax0+p.vy*p.r)*dt;p.vx=Math.abs(p.vx)<=bd?0:p.vx-Math.sign(p.vx)*bd;
 const ax=ax0-Math.sign(p.vx)*decel;

 /* tyres */
 const u=Math.max(Math.abs(p.vx),4),dir=p.vx<0?-1:1,limit=mu*g/u,kin=p.vx*Math.tan(delta)/L;
 let ar=0;
 if(braking){p.vy*=Math.exp(-12*dt);p.r+=(clamp(kin,-limit,limit)*.6-p.r)*(1-Math.exp(-14*dt))}
 else{
  const transfer=clamp(-ax*m*c.cg/L,-m*g*.18,m*g*.18),Fzf=m*g*c.bias+transfer,Fzr=m*g*(1-c.bias)-transfer;
  const af=Math.atan2(p.vy+a*p.r,u)-delta*dir;ar=Math.atan2(p.vy-b*p.r,u);
  const Ff=-mu*Fzf*Math.tanh(c.cf*af)*Math.cos(delta),Fr=-mu*Fzr*(inp.hand?.38:1)*Math.tanh(c.cr*ar);
  const rT=inp.hand?kin*.8:clamp(kin,-limit,limit);
  const vy=p.vy+((Ff+Fr)/m-p.vx*p.r)*dt,r=p.r+((a*Ff-b*Fr)/(m*a*b*1.15)-(p.r-rT)*(inp.hand?1.4:2.9))*dt,blend=clamp((speed-4)/7,0,1);
  p.r=clamp(kin*(1-blend)+r*blend,-2.2,2.2);p.vy=vy*blend+b*kin*(1-blend)*.3}
 if(speed<.15&&!thr){p.vx=p.vy=p.r=0}
 p.slip=!braking&&speed>5?clamp((Math.abs(ar)-.05)/.2+(inp.hand?.7:0),0,1):0;

 /* position */
 p.psi+=(p.r-curvature(p.s)*p.vx*.2)*dt;
 if(braking&&Math.abs(inp.steer)<.5)p.psi*=Math.exp(-3*dt);
 if(!inp.hand&&speed>8&&p.goal===null){p.psi*=1-Math.min(1,dt*1.8*(1-Math.min(1,Math.abs(p.steer)*2)));if(Math.abs(p.psi)>.32){p.psi=Math.sign(p.psi)*.32;p.r*=.9}}
 p.psi=clamp(p.psi,-1.2,1.2);
 const oldS=p.s;p.s+=(p.vx*Math.cos(p.psi)-p.vy*Math.sin(p.psi))*dt;p.x+=(p.vx*Math.sin(p.psi)+p.vy*Math.cos(p.psi))*dt;
 if(p.s<5){p.s=5;p.vx=Math.max(0,p.vx)}
 const extent=Math.abs(Math.sin(p.psi))*c.len/2+c.hw,lo=leftLimit(p.s)+extent,hi=-MEDIAN+.15-extent;p.scrape=Math.max(0,p.scrape-dt*5);
 if(p.x<lo||p.x>hi){const side=p.x<lo?-1:1,into=(p.vx*Math.sin(p.psi)+p.vy*Math.cos(p.psi))*side;p.x=side<0?lo:hi;
  if(!p.scraping){const ang=Math.atan2(Math.max(0,into),Math.max(1,Math.abs(p.vx)));p.vx*=.92-.06*clamp(ang/.5,0,1);if(into>3)p.events.push('crash')}
  p.scraping=true;p.goal=null;p.vy=0;p.r=0;p.psi=-side*.012*dir;p.vx*=1-.04*dt;if(speed>3)p.scrape=clamp(.35+speed/60,0,1)}
 else if(p.x>lo+.06&&p.x<hi-.06)p.scraping=false;
 for(const q of rumbles(p.s))if(oldS<q&&p.s>=q&&p.x<-.5){p.heaveV+=Math.min(1.1,speed*.035);p.events.push('rumble')}
 const cl=closedLane(p.s);if(cl>=0&&Math.abs(p.x-LANES[cl])<1.9&&speed>3&&p.hitCd<0){p.hitCd=.5;p.vx*=.9;p.events.push('cone')}
 const tk=nextIndex(tollS,oldS),ts=tollS(tk);
 if(p.s>=ts&&oldS<ts){const lane=LANES.reduce((best,x,i)=>Math.abs(p.x-x)<Math.abs(p.x-LANES[best])?i:best,0);
  if(lane===openLane(tk))p.events.push({type:'toll',clean:true});else if(kmh<=30)p.events.push({type:'toll',lift:`${tk}:${lane}`});else{p.vx*=.86;p.events.push({type:'toll',smash:`${tk}:${lane}`})}}
 spring(p,'pitch','pitchV',clamp(ax*(ax<0?.0038:.0032)*(c.cg>.6?1.5:1),-.075,.035),12,dt);spring(p,'rollA','rollV',clamp(-p.vx*p.r*.0042*(c.cg>.6?1.6:1),-.07,.07),10,dt);spring(p,'heave','heaveV',0,16,dt);
 p.brakeHeat=clamp(p.brakeHeat+(p.brake*speed*.035-.12)*dt,0,1);
 p.fuel=Math.max(0,p.fuel-c.burn*(.07+thr*.33+(p.nitroOn?.25:0))*dt*(env.freeFuel?0:1));
 if(!Number.isFinite(p.s+p.x+p.psi+p.vx+p.vy+p.r+p.rpm+p.pitch+p.rollA+p.heave)){console.error('Non-finite physics value');Object.assign(p,p.prev);p.goal=null;p.vx=p.vy=p.r=p.steer=p.throttle=p.pitch=p.rollA=p.heave=p.pitchV=p.rollV=p.heaveV=0;p.rpm=c.idle}
}
export function collide(p,c,agents){const ha=c.len/2,wa=c.hw;
 for(const a of agents){if(!a.active||Math.abs(a.s-p.s)>14)continue;
  const ds=a.s-p.s,dx=a.x-p.x,cs=Math.cos(p.psi),sn=Math.sin(p.psi),hb=a.len/2,wb=a.wid/2;let best=1e9,nx=0,ns=0;
  for(const [ux,us] of [[sn,cs],[cs,-sn],[0,1],[1,0]]){const o=ha*Math.abs(sn*ux+cs*us)+wa*Math.abs(cs*ux-sn*us)+hb*Math.abs(us)+wb*Math.abs(ux)-Math.abs(dx*ux+ds*us);
   if(o<=0){best=0;break}if(o<best){best=o;const sg=dx*ux+ds*us<0?-1:1;nx=ux*sg;ns=us*sg}}
  if(best<=0)continue;p.x-=nx*best;p.s-=ns*best;
  let wx=p.vx*sn+p.vy*cs,ws=p.vx*cs-p.vy*sn;const av=a.onc?-a.v:a.v,rel=wx*nx+(ws-av)*ns;
  if(rel>0){p.goal=null;const mb=a.type==='bus'||a.type==='truck'?9000:a.type==='bike'?220:1600,share=mb/(c.mass+mb),j=rel*1.25*share;wx-=nx*j;ws-=ns*j;p.vx=wx*sn+ws*cs;p.vy=(wx*cs-ws*sn)*.5;
   a.v=Math.max(0,a.v+(a.onc?-1:1)*ns*rel*(1-share));a.x+=nx*.4;if(p.hitCd<0&&rel>1.5){p.hitCd=.35;p.events.push({type:'hit',power:rel/15})}}}
}