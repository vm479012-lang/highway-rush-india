import {LANES,ONCOMING,RAIL,MEDIAN,cx,dcx,closedLane,tollS,openLane,nextIndex,leftLimit} from './config.js';
import {createTraffic} from './vehicles.js';
const TYPES=['truck','hatch','sedan','bus','bike','hatch','sedan','truck','bike','suv'];
const rand=(a,b)=>a+Math.random()*(b-a),heavy=a=>a.type==='truck'||a.type==='bus';
export class Traffic{
 constructor(scene){const make=(type,i)=>{const m=createTraffic(type,i);scene.add(m.root);return{...m,type,onc:false,active:false,s:0,x:0,v:0,ind:0,prev:{s:0,x:0}}};
  this.agents=Array.from({length:40},(_,i)=>{const a=make(TYPES[i%TYPES.length],i);a.onc=i%3===2;return a});
  this.police=[0,1,2].map(i=>{const a=make('police',i);a.slot=i;return a});this.list=[...this.agents,...this.police];this.limit=26;this.ps=0;this.p={x:0,s:-999}}
 place(a,s){a.lane=a.onc?Math.random()*3|0:heavy(a)?(Math.random()<.8?0:1):a.type==='bike'?Math.random()*2|0:1+(Math.random()*2|0);
  if(!a.onc&&closedLane(s,140)===a.lane)a.lane=1;
  a.s=s;a.x=(a.onc?ONCOMING:LANES)[a.lane];a.cruise=heavy(a)?rand(13,18):a.type==='bike'?rand(15,21):rand(21,32);a.v=a.cruise;a.yieldT=a.honks=a.pending=a.ind=0;a.honkAt=-9;a.passed=s<this.ps;
  if(!a.onc&&this.agents.some(b=>b!==a&&b.active&&!b.onc&&b.lane===a.lane&&Math.abs(b.s-a.s)<22))a.s+=60;a.prev.s=a.s;a.prev.x=a.x}
 reset(ps,limit){this.ps=ps;this.limit=limit;this.p={x:0,s:-999};this.clearPolice();for(const a of this.agents)a.active=false;
  this.agents.forEach((a,i)=>{if(i<limit){a.active=true;this.place(a,ps+38+i*(520/limit)+rand(0,9))}})}
 free(a,lane,back,front){return !this.list.some(b=>b!==a&&b.active&&!b.onc&&Math.abs(b.x-LANES[lane])<2&&b.s-a.s>-back&&b.s-a.s<front)&&!(Math.abs(this.p.x-LANES[lane])<2.2&&this.p.s-a.s>-back&&this.p.s-a.s<front)}
 horn(p,time){let truck=false;
  for(const a of this.agents){const gap=a.s-p.s;if(!a.active||a.onc||gap<0||gap>45||Math.abs(a.x-p.x)>2.2)continue;
   if(!heavy(a)){a.ind=-1;a.yieldT=2.5;a.pending=.35}else if(gap<28){a.honks=time-a.honkAt<2.2?a.honks+1:1;a.honkAt=time;if(a.honks===2){truck=true;a.ind=-1;a.yieldT=5;a.pending=1.4}}}
  return truck}
 spawnPolice(p,n){for(let i=0;i<Math.min(3,n);i++){const a=this.police[i];if(a.active)continue;a.active=true;a.s=p.s-45-i*16;a.x=LANES[i===1?2:1];a.v=Math.max(0,p.vx);a.prev.s=a.s;a.prev.x=a.x}}
 clearPolice(){for(const a of this.police){a.active=false;a.root.visible=false}}
 step(dt,p,c){this.p=p;this.ps=p.s;const tk=nextIndex(tollS,p.s-60),ts=tollS(tk);
  for(const a of this.agents){if(!a.active)continue;a.prev.s=a.s;a.prev.x=a.x;
   if(a.onc){a.s-=a.v*dt;a.x=ONCOMING[a.lane];if(a.s<p.s-60)this.place(a,p.s+rand(320,650));continue}
   if(a.s<p.s-110||a.s>p.s+700){this.place(a,p.s+rand(260,520));continue}
   let want=a.cruise,gap=40,lv=0,ll=0;
   for(const b of this.agents){if(b===a||!b.active||b.onc||Math.abs(b.x-a.x)>2)continue;const d=b.s-a.s;if(d>0&&d<gap){gap=d;lv=b.v;ll=b.len}}
   const pd=p.s-a.s;if(Math.abs(p.x-a.x)<2.2&&pd>0&&pd<gap){gap=pd;lv=Math.max(0,p.vx);ll=c.len}
   if(ll){const room=gap-(a.len+ll)/2;want=room<3?0:Math.min(want,lv+(room-8)*.4);if(room<18&&!a.yieldT&&a.lane<2&&!heavy(a)&&this.free(a,a.lane+1,14,18)){a.lane++;a.yieldT=2;a.ind=1}}
   const cl=closedLane(a.s,140);if(cl===a.lane){if(this.free(a,1,7,10)){a.lane=1;a.ind=cl===0?1:-1;a.yieldT=2}else want=Math.min(want,closedLane(a.s,30)===a.lane?0:8)}
   if(a.lane!==openLane(tk)&&ts-a.s>0&&ts-a.s<45)want=Math.min(want,7);
   if(a.pending>0){a.pending-=dt;if(a.pending<=0){if(a.lane>0&&closedLane(a.s,60)!==a.lane-1&&this.free(a,a.lane-1,9,12))a.lane--;else{want+=3;if(a.yieldT>1)a.pending=.3}}}
   a.v=Math.max(0,a.v+Math.max(-9*dt,Math.min(3*dt,want-a.v)));a.s+=a.v*dt;
   const tx=LANES[a.lane]+(a.type==='bike'?Math.sin(a.s*.06)*.55:0),rate=(heavy(a)?1.3:2.4)*dt;a.x+=Math.max(-rate,Math.min(rate,tx-a.x));
   if(a.yieldT>0){a.yieldT=Math.max(0,a.yieldT-dt);if(!a.yieldT)a.ind=0}}
  for(const a of this.police){if(!a.active)continue;a.prev.s=a.s;a.prev.x=a.x;
   const err=p.s-a.s+(a.slot===2?16:a.slot===1?0:-9);let want=Math.min(60+a.slot*4,Math.max(0,p.vx+Math.max(-12,Math.min(16,err*.35)))),tx=a.slot===1?p.x+(p.x>-4?-3.4:3.4):p.x;
   for(const b of this.agents){if(!b.active||b.onc)continue;const d=b.s-a.s;if(d>0&&d<22&&Math.abs(b.x-a.x)<2.1){tx=b.x>-4?b.x-3.5:b.x+3.5;if(d<9&&Math.abs(b.x-a.x)<1.7)want=Math.min(want,b.v)}}
   tx=Math.max(Math.max(-RAIL,leftLimit(a.s))+1.3,Math.min(-MEDIAN-1.2,tx));a.v+=Math.max(-14*dt,Math.min(9*dt,want-a.v));a.s+=a.v*dt;a.x+=Math.max(-3.5*dt,Math.min(3.5*dt,tx-a.x));
   if(p.s-a.s>600){a.s=p.s-260;a.prev.s=a.s}}}
 render(ps,alpha,time){const c0=cx(ps);
  for(const a of this.list){a.root.visible=a.active;if(!a.active)continue;const s=a.prev.s+(a.s-a.prev.s)*alpha,x=a.prev.x+(a.x-a.prev.x)*alpha;
   a.root.visible=s-ps>-70&&s-ps<520;a.root.position.set(cx(s)-c0+x,0,ps-s);a.root.rotation.y=-Math.atan(dcx(s))+(a.onc?Math.PI:-(a.x-a.prev.x)*4);
   a.inds[0].visible=a.ind<0&&time%.7<.35;a.inds[1].visible=a.ind>0&&time%.7<.35;
   if(a.bars){const on=(time*5+a.slot)%2<1;a.bars[0].visible=on;a.bars[1].visible=!on}}}
}