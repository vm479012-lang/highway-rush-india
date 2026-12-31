export class AudioEngine{
 constructor(vol){this.ctx=null;this.vol=vol;this.muted=false;this.absT=0;this.dropT=0;this.thunderT=9;this.onThunder=()=>{}}
 init(){if(this.ctx){this.ctx.resume();return}const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
  const c=this.ctx=new A(),gain=(v,to)=>{const g=c.createGain();g.gain.value=v;g.connect(to);return g};
  this.master=gain(0,c.destination);this.engBus=gain(1,this.master);this.sfx=gain(1,this.master);this.rainBus=gain(1,this.master);
  this.cabin=c.createBiquadFilter();this.cabin.type='lowpass';this.cabin.frequency.value=16000;this.cabin.connect(this.rainBus);
  const conv=c.createConvolver(),ir=c.createBuffer(2,c.sampleRate*2.3,c.sampleRate);for(let h=0;h<2;h++){const d=ir.getChannelData(h);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,2.6)}
  conv.buffer=ir;this.send=gain(0,conv);this.engBus.connect(this.send);this.sfx.connect(this.send);conv.connect(this.master);
  const buf=type=>{const b=c.createBuffer(1,c.sampleRate*3,c.sampleRate),d=b.getChannelData(0);let l=0,p=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;if(type===1){l=(l+.02*w)/1.02;d[i]=l*3.5}else if(type===2){p=.95*p+.05*w;d[i]=(p*3+w*.3)*.8}else d[i]=w}return b};
  this.white=buf(0);const brown=buf(1),pink=buf(2);
  const loop=(b,type,f,q,to)=>{const s=c.createBufferSource(),fl=c.createBiquadFilter();s.buffer=b;s.loop=true;fl.type=type;fl.frequency.value=f;fl.Q.value=q;const g=gain(0,to);s.connect(fl);fl.connect(g);s.start();return{g,fl}};
  this.sheet=loop(brown,'lowpass',900,.5,this.cabin);this.hiss=loop(this.white,'highpass',3000,.5,this.cabin);this.spray=loop(pink,'bandpass',1800,.6,this.sfx);
  this.hum=loop(brown,'lowpass',160,.7,this.rainBus);this.screech=loop(this.white,'bandpass',1100,9,this.sfx);this.grind=loop(this.white,'bandpass',2400,4,this.sfx);this.wind=loop(pink,'lowpass',500,.7,this.sfx);this.nos=loop(this.white,'bandpass',900,1.2,this.sfx);
  this.engG=gain(0,this.engBus);this.engF=c.createBiquadFilter();this.engF.type='lowpass';this.engF.connect(this.engG);
  this.osc=[0,1,2].map(i=>{const o=c.createOscillator(),g=gain([.5,.3,.2][i],this.engF);o.connect(g);o.start();return{o,g}});
  this.sirG=gain(0,this.sfx);this.sir=c.createOscillator();this.sir.type='square';const sf=c.createBiquadFilter();sf.type='lowpass';sf.frequency.value=1700;this.sir.connect(sf);sf.connect(this.sirG);this.sir.start();
  this.setVolumes()}
 setVolumes(){if(!this.ctx)return;const v=this.vol;this.master.gain.value=this.muted?0:v.master;this.engBus.gain.value=v.engine;this.rainBus.gain.value=v.rain;this.sfx.gain.value=v.sfx}
 tone(f,dur,vol=.2,type='square',delay=0,f2,to){const c=this.ctx;if(!c)return;const t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(to||this.sfx);o.start(t);o.stop(t+dur+.02)}
 burst(f,dur,vol,type='lowpass',delay=0,f2,to){const c=this.ctx;if(!c)return;const t=c.currentTime+delay,s=c.createBufferSource(),fl=c.createBiquadFilter(),g=c.createGain();s.buffer=this.white;fl.type=type;fl.frequency.setValueAtTime(f,t);if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(vol,t+Math.min(.02,dur/4));g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(fl);fl.connect(g);g.connect(to||this.sfx);s.start(t,Math.random()*2);s.stop(t+dur+.02)}
 horn(){this.tone(415,.5,.16);this.tone(523,.5,.16)}
 truckHorn(){[392,523,659,523,784,659].forEach((f,i)=>{this.tone(f,.22,.13,'sawtooth',.25+i*.17);this.tone(f*.75,.22,.07,'square',.25+i*.17)})}
 pop(){for(let i=0;i<3;i++)this.burst(700,.07,.45,'lowpass',i*.07+Math.random()*.03)}
 crash(v){this.burst(900,.45,Math.min(.9,v));this.tone(90,.3,.35,'sine',0,40)}
 thud(){this.burst(220,.16,.7)}
 ignition(){this.tone(55,.9,.35,'sawtooth',0,190,this.engBus);this.burst(400,.8,.4,'lowpass',.05,1500)}
 shutter(){this.burst(5000,.05,.5,'highpass');this.burst(4000,.05,.5,'highpass',.09);this.tone(1800,.2,.08,'sine',.15)}
 chime(n=0){[660,880,1320].forEach((f,i)=>this.tone(f*(1+n*.06),.2,.12,'sine',i*.08))}
 whoosh(){this.burst(2000,.6,.35,'bandpass',0,220)}
 wiperSound(){this.burst(700,.35,.12,'bandpass',0,1500,this.cabin);this.burst(250,.07,.25,'lowpass',.02,null,this.cabin)}
 update(s,dt){const c=this.ctx;if(!c)return;const t=c.currentTime,set=(p,v,k=.08)=>p.setTargetAtTime(v,t,k),a=s.active?1:0;
  const ev=s.sound==='ev',base=Math.max(22,s.rpm/60*({i4:2,v8:2.6,v10:3.6,flat:3,ev:5}[s.sound]||2));
  const types=ev?['sine','sine','triangle']:s.sound==='v8'?['sawtooth','square','sawtooth']:['sawtooth','sawtooth','square'];
  const mul=ev?[1,2.02,4.1]:s.sound==='v8'?[.5,1,1.5]:s.sound==='flat'?[1,1.5,2.01]:[1,.5,2.01];
  this.osc.forEach((o,i)=>{if(o.o.type!==types[i])o.o.type=types[i];set(o.o.frequency,base*mul[i],.04)});
  set(this.engF.frequency,ev?6000:300+s.rpm*(s.sound==='v10'?.45:.22)+s.throttle*900);set(this.engG.gain,a*(ev?.03+.05*s.throttle:.08+.12*s.throttle));
  set(this.cabin.frequency,s.cockpit?950:16000,.1);set(this.send.gain,s.tunnel?.8:0,.2);
  const rain=s.tunnel?0:s.rain,gust=.8+.2*Math.sin(t*.37)*Math.sin(t*.91);
  set(this.sheet.g.gain,rain*.3*gust,.4);set(this.hiss.g.gain,rain*.05*gust,.4);set(this.hum.g.gain,s.ambient?.18:0,.5);
  set(this.spray.g.gain,a*Math.min(1,s.speed/45)*(s.puddle?.55:s.wet*.14),s.puddle?.02:.2);set(this.spray.fl.frequency,s.puddle?2800:1200+s.speed*15);
  set(this.screech.g.gain,a*Math.max(0,s.slip-.35)*Math.min(1,s.speed/15)*.5);set(this.grind.g.gain,a*s.scrape*.6,.02);
  set(this.wind.g.gain,a*(Math.min(1,s.speed/80)*.22+s.draft*.2));set(this.nos.g.gain,a*(s.nitro?.3:0));
  set(this.sirG.gain,a*s.siren*.09);set(this.sir.frequency,((t*1.6)%1<.5?760:1020)*s.doppler,.02);
  if(rain>.15){this.dropT-=dt;while(this.dropT<0){this.dropT+=.025+Math.random()*.06;const f=1800+Math.random()*4200;this.tone(f,.02+Math.random()*.02,(s.cockpit?.07:.025)*rain*Math.random(),'sine',Math.random()*.04,f*.7,this.cabin)}}
  if(rain>.6){this.thunderT-=dt;if(this.thunderT<0){this.thunderT=14+Math.random()*18;this.onThunder();this.burst(180,3.2,.8,'lowpass',.7,50,this.rainBus);this.burst(90,2.6,.7,'lowpass',1.4,40,this.rainBus)}}
  if(a&&s.abs){this.absT-=dt;if(this.absT<0){this.absT=.085;this.burst(1500,.025,.22,'bandpass')}}}
}