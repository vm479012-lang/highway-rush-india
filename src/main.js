import * as THREE from 'three';
import {pass,mrt,Fn,uniform,vec2,vec3,mix,smoothstep,clamp,pow,dot,max,length,normalize,positionLocal,uv} from 'three/tsl';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {CARS,CLIMATES,AUTO_ORDER,GFX,BIOMES,TINTS,UPGRADES,MISSIONS,REWARDS,world,tuned,cx,camS,pumpS,nextIndex,inTunnel} from './config.js';
import {createTextures} from './textures.js';
import {AudioEngine} from './audio.js';
import {initVehicleMaterials,createPlayerCar,disposeCar} from './vehicles.js';
import {Highway,Showroom,setSun,fbmCloudT} from './environment.js';
import {STEP,createState,stepVehicle,collide} from './physics.js';
import {Traffic} from './trafficAI.js';
import {Effects,Rain} from './particles.js';
import {CameraRig} from './camera.js';
import {HUD} from './hud.js';
const KEY='highwayRushIndia.v3',NUM=['dens','sunI','sunY','hemi','exp','rain','wet','lamp'],COL=['top','hor','fog','sun'];
const snapshot=c=>{const o={};for(const k of NUM)o[k]=c[k];for(const k of COL)o[k]=new THREE.Color(c[k]);return o};
const day=(off=0)=>{const d=new Date();d.setDate(d.getDate()-off);return d.toDateString()};
function load(){const d={name:'Driver',coins:2000,car:3,owned:[0,1,2,3],cfg:{},up:{},biome:0,climate:'monsoon',freeClimate:'auto',traffic:'normal',gfx:'medium',muted:false,vol:{master:.75,engine:.8,rain:.85,sfx:.9},cam:0,wipers:'auto',freeFuel:true,freePolice:false,best:{},xp:0,dist:0,top:0,daily:{streak:0,last:''},missions:[0,1,2].map(id=>({id,have:0,done:false})),nextMission:3};
 try{Object.assign(d,JSON.parse(localStorage.getItem(KEY))||{})}catch(e){console.warn('Save ignored',e)}
 CARS.forEach((_,i)=>d.up[i]={engine:0,brakes:0,tyres:0,nitro:0,...d.up[i]});return d}

class Game{
 constructor(){const s=this.save=load();world.biome=BIOMES[s.biome];this.state='cover';this.mode='rush';this.time=0;this.acc=0;this.keys={};this.touch={};this.drag=0;this.flashT=0;this.bolt=0;this.high=false;this.wiperOverride=null;this.wiperOn=false;this.wipePhase=0;
  const webgl=new URLSearchParams(location.search).has('webgl');
  const R=this.renderer=new THREE.WebGPURenderer({canvas:document.getElementById('view'),antialias:true,powerPreference:'high-performance',forceWebGL:webgl,alpha:false});
  R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;R.toneMapping=THREE.ACESFilmicToneMapping;R.setClearColor(0x0a0d14,1);
  this.timer=new THREE.Timer();
  addEventListener('resize',()=>this.resize());addEventListener('keydown',e=>this.key(e,true));addEventListener('keyup',e=>this.key(e,false));
  addEventListener('blur',()=>{this.keys={};this.touch={}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.state==='playing')this.action('pause')});
  const view=R.domElement;let px=null,x0=0;
  view.addEventListener('pointerdown',e=>{px=x0=e.clientX});
  view.addEventListener('pointermove',e=>{if(px!==null&&this.state==='home'){this.drag=Math.max(-1.3,Math.min(1.3,this.drag-(e.clientX-px)*.006));px=e.clientX}});
  addEventListener('pointerup',e=>{if(px!==null&&this.state==='garage'&&Math.abs(e.clientX-x0)>50)this.action('step',e.clientX<x0?1:-1);px=null});
  this.boot()}
 async boot(){
  try{
   await this.renderer.init();
   const gpu=this.renderer.backend.isWebGPUBackend?'WebGPU':'WebGL (fallback)';
   this.T=createTextures();initVehicleMaterials(this.T);this.audio=new AudioEngine(this.save.vol);this.audio.muted=this.save.muted;this.audio.onThunder=()=>{this.bolt=.45};
   this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x0a0d14);this.scene.fog=new THREE.FogExp2(0x0a0d14,.004);
   /* ---------- TSL sky dome: Rayleigh scatter, sun/moon disc, Mie halo, fBM clouds ---------- */
   this.skyU={top:uniform(new THREE.Color()),hor:uniform(new THREE.Color()),sunDir:uniform(new THREE.Vector3(0,1,0)),sunCol:uniform(new THREE.Color(0xffffff)),cloud:uniform(.3),time:uniform(0),bolt:uniform(0),moon:uniform(.4)};
   const skyMat=this.skyMat=new THREE.MeshStandardNodeMaterial({side:THREE.BackSide,depthWrite:false,fog:false,lights:false});
   skyMat.colorNode=Fn(()=>{const d=normalize(positionLocal),y=clamp(d.y*1.5,0,1);
    const ray=vec3(.22,.45,1.0).mul(pow(y,3.2));
    const base=mix(this.skyU.hor,this.skyU.top,pow(y,.75));
    let col=mix(base,ray,clamp(y*1.2,0,1));
    const cl=fbmCloudT(vec2(d.x*.11+this.skyU.time.mul(.008),d.z*.11)).mul(this.skyU.cloud);
    col=mix(col,mix(this.skyU.hor,vec3(1),.25),smoothstep(.42,.72,cl));
    const sd=dot(d,this.skyU.sunDir);
    col=col.add(smoothstep(.9995,.99985,sd).mul(this.skyU.sunCol)).add(pow(max(sd,0),260).mul(this.skyU.sunCol).mul(.55));
    col=col.add(smoothstep(.9993,.9997,dot(d,this.skyU.sunDir.negate())).mul(vec3(.85,.9,1.0)).mul(this.skyU.moon));
    return col.add(this.skyU.bolt.mul(vec3(.5,.6,.9)).mul(smoothstep(0,.4,d.y)))});
   skyMat.emissiveNode=Fn(()=>{const d=normalize(positionLocal),sd=dot(d,this.skyU.sunDir);
    return smoothstep(.9993,.9998,sd).mul(this.skyU.sunCol).add(pow(max(sd,0),300).mul(this.skyU.sunCol).mul(.5))});
   this.sky=new THREE.Mesh(new THREE.SphereGeometry(900,32,20),skyMat);this.sky.frustumCulled=false;this.scene.add(this.sky);
   this.hemi=new THREE.HemisphereLight(0xffffff,0x202418,1);this.sun=new THREE.DirectionalLight(0xffffff,2);this.sun.castShadow=true;
   Object.assign(this.sun.shadow.camera,{left:-25,right:25,top:35,bottom:-35,near:1,far:130});this.sun.shadow.camera.updateProjectionMatrix();this.sun.shadow.bias=-.0004;this.scene.add(this.hemi,this.sun,this.sun.target);
   const light=l=>(this.scene.add(l),l);
   this.heads=[0,1].map(()=>{const l=light(new THREE.SpotLight(0xffffff,0,70,.36,.6,1));this.scene.add(l.target);return l});
   const cone=new THREE.ConeGeometry(3,14,20,1,true);cone.translate(0,-7,0);cone.rotateX(Math.PI/2);
   this.cones=[0,1].map(()=>light(new THREE.Mesh(cone,new THREE.MeshBasicNodeMaterial({transparent:true,opacity:.03,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}))));
   this.cop=[0xff1020,0x1050ff].map(c=>light(new THREE.PointLight(c,0,30,1)));this.tail=light(new THREE.PointLight(0xff0818,0,9,1));
   this.road=new Highway(this.scene,this.T);this.road.setBiome(world.biome);this.traffic=new Traffic(this.scene);this.fx=new Effects(this.scene,this.T);
   this.rig=new CameraRig();this.buildEnvMaps();
   this.show=new Showroom(this.T);this.show.scene.environment=this.envMaps.studio;this.show.sel=this.save.car;
   CARS.forEach((_,i)=>this.show.build(i,this.cfg(i)));this.show.select(this.save.car);this.show.angle=this.show.target;this.show.layout();
   this.coverScene=new THREE.Scene();this.coverScene.background=new THREE.Color(0x05070c);this.coverRain=new Rain(this.coverScene,900);this.coverCam=new THREE.PerspectiveCamera(55,1,.1,100);this.coverCam.position.set(0,6,8);this.coverCam.lookAt(0,5,-10);
   this.mirrorRT=new THREE.RenderTarget(512,192);const mt=this.mirrorRT.texture;mt.wrapS=THREE.RepeatWrapping;mt.repeat.x=-1;mt.offset.x=1;
   /* ---------- RenderPipeline: MRT + bloom (High/Ultra) + TSL grade/vignette, ACES once at end ---------- */
   this.rp=new THREE.RenderPipeline(this.renderer);
   this.scenePass=pass(this.scene,this.rig.camera);
   this.scenePass.setMRT(mrt({output:this.scenePass.getTextureNode('output'),emissive:this.scenePass.getTextureNode('emissive')}));
   this.grade=Fn(([c])=>{const g=c.mul(1.05).sub(vec3(.028));const l=dot(g,vec3(.2126,.7152,.0722));return mix(vec3(l),g,1.1)});
   this.vig=Fn(([c])=>{const d=length(uv.sub(vec2(.5)).mul(vec2(1,1.08)))*1.32;return c.mul(smoothstep(1.02,.32,d))});
   this.setBloom(GFX[this.save.gfx].bloom);
   this.p=createState();this.run=this.newRun();this.car=null;this.traffic.reset(30,20);
   this.setClimate(this.save.climate,true);
   this.hud=new HUD(document.getElementById('ui'),this);this.setGfx(this.save.gfx);
   this.hud.show();const b=document.getElementById('boot');b.textContent=`Highway Rush India · ${gpu}`;setTimeout(()=>b.remove(),700);
   this.last=performance.now();this.renderer.setAnimationLoop(t=>this.frame(t))}
  catch(err){console.error(err);const b=document.getElementById('boot');if(b)b.textContent='Failed to start: '+err.message}
 }
 buildEnvMaps(){const pm=new THREE.PMREMGenerator(this.renderer);this.envMaps={};
  const bake=(c,studio)=>{const es=new THREE.Scene();
   const dome=new THREE.Mesh(new THREE.SphereGeometry(500,24,12),this.skyMat.clone());es.add(dome);
   this.skyU.top.value.set(studio?0x55565c:c.top);this.skyU.hor.value.set(studio?0x8a8780:c.hor);this.skyU.sunCol.value.set(c.sun);
   this.skyU.sunDir.value.set(-.3,.5,-.8).normalize();this.skyU.cloud.value=studio?1:clamp(.15+c.rain*.7,0,.95);this.skyU.moon.value=c.lamp>.5?.5:.25;
   const rt=new THREE.CubeRenderTarget(256);const cc=new THREE.CubeCamera(1,1000,rt);es.add(cc);cc.update(this.renderer,es);this.renderer.setRenderTarget(null);
   const pmrt=pm.fromCubemap(rt.texture);rt.dispose();return pmrt.texture};
  for(const [k,c] of Object.entries(CLIMATES))this.envMaps[k]=bake(c,false);
  this.envMaps.studio=bake(CLIMATES.clear,true);pm.dispose()}
 persist(){try{localStorage.setItem(KEY,JSON.stringify(this.save))}catch(e){console.warn('Save failed',e)}}
 cfg(i){return{paint:-1,rim:-1,tint:1,spoiler:1,prefix:'MH',...this.save.cfg[i]}}
 runCar(){const s=this.save;return s.owned.includes(s.car)||this.mode==='free'?s.car:s.owned[s.owned.length-1]}
 dailyReady(){return this.save.daily.last!==day()}
 dailyDay(){const d=this.save.daily;return(d.last===day()||d.last===day(1)?d.streak:0)%7}
 setClimate(k,instant){const auto=k==='auto';this.auto=auto;this.autoT=0;this.autoI=0;this.key_=auto?AUTO_ORDER[0]:k;this.from=instant||!this.cl?snapshot(CLIMATES[this.key_]):snapshot(CLIMATES[this.key_]);
  if(instant||!this.cl){this.cl=snapshot(CLIMATES[this.key_]);this.blend=1;this.scene.environment=this.envMaps[this.key_];this.envKey=this.key_}else this.blendTo(this.key_,2)}
 blendTo(k,dur){this.from=snapshot(CLIMATES[this.envKey]);for(const n of NUM)this.from[n]=this.cl[n];for(const n of COL)this.from[n].copy(this.cl[n]);this.key_=k;this.blend=0;this.dur=dur}
 climateStep(dt){if(this.auto&&this.state==='playing'){this.autoT+=dt;if(this.autoT>57){this.autoT=0;this.autoI=(this.autoI+1)%AUTO_ORDER.length;this.blendTo(AUTO_ORDER[this.autoI],11)}}
  if(this.blend<1){this.blend=Math.min(1,this.blend+dt/this.dur);const t=this.blend*this.blend*(3-2*this.blend),to=CLIMATES[this.key_];
   for(const n of NUM)this.cl[n]=this.from[n]+(to[n]-this.from[n])*t;for(const n of COL)this.cl[n].set(to[n]).lerp(this.from[n],1-t);
   if(t>=.5&&this.envKey!==this.key_){this.envKey=this.key_;this.scene.environment=this.envMaps[this.key_]}}}
 setBloom(on){this.bloomOn=on;
  /* Low/Medium skip MRT entirely; High/Ultra render the emissive MRT target for bloom */
  this.scenePass.setMRT(on?mrt({output:this.scenePass.getTextureNode('output'),emissive:this.scenePass.getTextureNode('emissive')}):null);
  const base=this.scenePass.getTextureNode('output');
  this.rp.outputNode=this.grade(this.vig(on?base.add(bloom(this.scenePass.getTextureNode('emissive'),0.42,0.35,0.85)):base))}
 setGfx(k){const q=this.q=GFX[k];this.save.gfx=k;this.sun.shadow.mapSize.set(q.shadow,q.shadow);if(this.sun.shadow.map){this.sun.shadow.map.dispose();this.sun.shadow.map=null}
  this.setBloom(q.bloom);this.road.trees=q.trees;this.fx.rain.count=q.rain;this.resize();this.hud.fps(false);this.persist()}
 resize(){const w=innerWidth,h=innerHeight,q=this.q||GFX.medium,d=q.dpr,dpr=d<=1?d:Math.min(devicePixelRatio||1,d);this.renderer.setPixelRatio(dpr);this.renderer.setSize(w,h,false);
  for(const c of [this.rig.camera,this.coverCam]){c.aspect=w/h;c.updateProjectionMatrix()}}
 newRun(){return{score:0,dist:0,combo:1,comboT:0,near:0,fines:0,stops:0,top:0,timer:45,cp:750,calm:0,bust:0,gap:0,again:0,draft:0,fuelling:false,fpsT:0,fpsN:0,fpsDone:false}}
 limit(){return Math.min(40,Math.round(this.q.traffic*(this.save.traffic==='heavy'?1:.65)))}
 start(){const s=this.save;this.commit();world.biome=BIOMES[s.biome];this.road.setBiome(world.biome);this.road.smashed=this.road.lifted=null;this.road.checkpoints=this.mode==='time';
  /* reset objective counters on every new run / R restart */
  this.save.missions=[0,1,2].map(id=>({id,have:0,done:false}));this.save.nextMission=3;
  const i=this.runCar();if(this.car)disposeCar(this.car);this.car=createPlayerCar(i,this.cfg(i),true);this.spec=tuned(i,s.up[i]);this.scene.add(this.car.root);
  const tint=TINTS[this.cfg(i).tint][1];for(const l of this.heads)l.color.set(tint);for(const c of this.cones)c.material.color.set(tint);
  this.p=createState();this.run=this.newRun();this.acc=0;this.flashT=0;this.lastS=this.p.s;this.wiperOverride=null;this.wasRain=false;this.state='playing';this.modal=null;
  this.setClimate(this.mode==='free'?s.freeClimate:s.climate,true);this.traffic.reset(this.p.s,this.limit());this.fx.reset();this.rig.mode=s.cam;this.rig.snap=true;this.rig.swoop=1;
  if(this.mode==='chase'){this.p.heat=3;this.p.vx=14;this.p.gear=2;this.traffic.spawnPolice(this.p,3)}
  this.audio.init();this.audio.ignition();this.hud.modal=null;this.hud.show();this.hud.fps(false);
  this.hud.toast(this.mode==='chase'?'Wanted! Open a gap and hold it':'Keep left, overtake on the right','#ffd27a')}
 commit(){const r=this.run,s=this.save;if(!r||r.saved||!r.dist)return;r.saved=true;s.best[this.mode]=Math.max(s.best[this.mode]||0,Math.round(r.score));s.dist+=r.dist;s.xp+=Math.round(r.dist+r.score/10);s.top=Math.max(s.top,r.top);this.persist()}
 end(reason){this.state='over';this.reason=reason;this.commit();this.hud.show()}
 screen(st){this.state=st;this.hud.modal=null;this.hud.show()}
 action(a,v){const s=this.save,h=this.hud;this.audio.init();
  switch(a){
   case'enter':this.rig.toShowroom(this.show.R);return this.screen('home');
   case'home':this.commit();this.traffic.clearPolice();this.drag=0;if(this.state==='garage'&&!s.owned.includes(s.car)){s.car=s.owned[s.owned.length-1];this.show.select(s.car)}return this.screen('home');
   case'garage':this.commit();this.show.select(s.car);return this.screen('garage');
   case'mode':this.mode=v;return this.screen('env');
   case'biome':s.biome=+v;break;case'climate':if(this.mode==='free'){s.freeClimate=v;if(this.state==='paused')this.setClimate(v,true)}else if(v!=='auto')s.climate=v;break;
   case'traffic':s.traffic=v;break;case'opt':s[v]=!s[v];break;
   case'start':case'restart':return this.start();
   case'pause':if(this.state==='playing'){this.state='paused';h.show()}else if(this.state==='paused')this.action('resume');return;
   case'resume':this.state='playing';h.show();return;
   case'cam':this.rig.cycle();return;
   case'wiper':this.wiperOverride=!this.wiperOn;return;
   case'mute':s.muted=this.audio.muted=!this.audio.muted;this.audio.setVolumes();this.persist();if(this.state!=='playing')h.show();return;
   case'fpsno':h.fps(false);return;
   case'gfx':this.setGfx(v);if(this.state==='playing')return;break;
   case'defcam':s.cam=+v;break;case'wipedef':s.wipers=v;break;
   case'modal':h.modal=v||null;break;
   case'claimDaily':if(this.dailyReady()){const d=this.dailyDay();s.coins+=REWARDS[d];s.daily={streak:d+1,last:day()};this.audio.chime(2)}break;
   case'claim':{const m=s.missions[+v];if(m&&m.done){s.coins+=MISSIONS[m.id][3];let id=s.nextMission%MISSIONS.length;while(s.missions.some(q=>q.id===id))id=(id+1)%MISSIONS.length;s.nextMission=id+1;s.missions[+v]={id,have:0,done:false};this.audio.chime(3)}break}
   case'step':case'car':s.car=a==='car'?+v:(s.car+ +v+CARS.length)%CARS.length;this.show.select(s.car);this.audio.tone(520,.08,.1,'sine');break;
   case'tab':h.tab=v;break;
   case'set':{const [k,val]=v.split(':'),c=this.cfg(s.car);c[k]=k==='prefix'?val:+val;s.cfg[s.car]=c;this.show.build(s.car,c);break}
   case'up':{const u=s.up[s.car],cost=1000*(u[v]+1);if(UPGRADES[v]&&s.owned.includes(s.car)&&u[v]<3&&s.coins>=cost){s.coins-=cost;u[v]++;this.audio.chime()}break}
   case'buy':{const c=CARS[s.car];if(s.coins>=c.price){s.coins-=c.price;s.owned.push(s.car);this.audio.chime(4)}else this.audio.tone(160,.2,.2);break}
  }
  this.persist();h.show()}
 key(e,down){if(e.target.tagName==='INPUT')return;const c=e.code;if(c.startsWith('Arrow')||c==='Space')e.preventDefault();this.keys[c]=down;if(!down||e.repeat)return;
  if(this.state==='cover'){if(c==='Enter'||c==='Space')this.action('enter');return}
  if(this.state==='garage'&&(c==='ArrowLeft'||c==='ArrowRight'))return this.action('step',c==='ArrowLeft'?-1:1);
  if(c==='Escape'||c==='KeyP'){if(this.state==='playing'||this.state==='paused')this.action('pause');else if(this.state!=='home')this.action('home');return}
  if(c==='KeyR'&&['playing','paused','over'].includes(this.state))return this.start();
  if(this.state!=='playing')return;if(c==='KeyC')this.rig.cycle();if(c==='KeyV')this.action('wiper');if(c==='KeyH')this.horn();if(c==='KeyL'){this.high=!this.high;this.hud.toast(this.high?'High beam':'Low beam')}}
 horn(){if(this.state!=='playing')return;this.audio.horn();if(this.traffic.horn(this.p,this.time)){this.audio.truckHorn();this.hud.toast('Lorry answers and moves left','#ffd27a')}}
 input(){const k=this.keys,t=this.touch,on=(...a)=>a.some(x=>k[x]);return{steer:(on('KeyD','ArrowRight')||t.right?1:0)-(on('KeyA','ArrowLeft')||t.left?1:0),throttle:on('KeyW','ArrowUp')||t.gas?1:0,brake:on('KeyS','ArrowDown')||t.brake?1:0,hand:on('Space')||!!t.hand,nitro:on('ShiftLeft','ShiftRight')||!!t.nitro}}
 progress(id,v,max){for(const m of this.save.missions){const t=MISSIONS[m.id];if(t[0]!==id||m.done)continue;m.have=max?Math.max(m.have,v):m.have+v;if(m.have>=t[2]){m.done=true;this.run.score+=1500;this.hud.toast(`Mission complete: ${t[1]} · claim it at home`,'#7dffb0');this.audio.chime(3);this.persist()}}}
 wanted(n){if(this.mode==='free'&&!this.save.freePolice)return;this.p.heat=Math.min(3,Math.max(this.p.heat,n));this.traffic.spawnPolice(this.p,Math.ceil(this.p.heat));this.run.calm=0}
 fixed(dt){const p=this.p,c=this.spec,r=this.run,prevS=p.s;
  stepVehicle(p,c,this.input(),dt,{wet:this.cl.wet,freeFuel:this.mode==='free'&&this.save.freeFuel});this.traffic.step(dt,p,c);collide(p,c,this.traffic.list);
  const speed=Math.abs(p.vx),kmh=speed*3.6,ds=Math.max(0,p.s-prevS);r.dist+=ds;r.top=Math.max(r.top,kmh);r.score+=ds*(kmh>100?1.5:1);r.comboT-=dt;if(r.comboT<0)r.combo=1;this.progress('dist',ds);
  let draft=false;
  for(const a of this.traffic.agents){if(!a.active)continue;const d=a.s-p.s,dx=Math.abs(a.x-p.x),big=a.type==='bus'||a.type==='truck';
   if(a.onc){if(big&&d<2&&d>-4&&dx<9&&!a.whoosh){a.whoosh=true;this.audio.whoosh()}if(d>30)a.whoosh=false;continue}
   if(big&&dx<1.5&&d>(a.len+c.len)/2&&d<24&&speed>12)draft=true;
   if(!a.passed&&d<-(a.len+c.len)/2){a.passed=true;r.score+=50;this.progress('pass',1);const gap=dx-a.wid/2-c.hw;
    if(gap<1.5&&gap>-.1&&kmh>70&&p.hitCd<0){r.near++;r.combo=r.comboT>0?Math.min(4,r.combo+1):1;r.comboT=4;r.score+=200*r.combo;this.save.coins+=10*r.combo;p.nitro=Math.min(100,p.nitro+9);if(this.mode==='time')r.timer+=1.5;
     this.progress('near',1);this.progress('combo',r.combo,true);this.hud.toast(`Near miss ×${r.combo}`,'#ffd27a');this.audio.chime(r.combo)}}
   else if(d>a.len)a.passed=false}
  r.draft=draft?Math.min(1,r.draft+dt*2):Math.max(0,r.draft-dt*3);p.nitro=Math.min(100,p.nitro+(draft?14:1.2)*dt);if(draft)this.progress('draft',dt);
  const cs=camS(nextIndex(camS,prevS));
  if(prevS<cs&&p.s>=cs){if(kmh>=220)this.progress('camera',1);if(kmh>120&&!(this.mode==='free'&&!this.save.freePolice)){const fine=Math.min(5000,1000+Math.floor((kmh-120)/25)*1000);r.fines+=fine;this.flashT=.3;this.audio.shutter();this.hud.toast(`e-CHALLAN ₹${fine.toLocaleString('en-IN')} · ${Math.round(kmh)} km/h`,'#ff6b6b');this.wanted(p.heat+1)}}
  const atPump=Math.abs(p.s-pumpS(nextIndex(pumpS,p.s-40)))<28&&p.x<-12.8;
  if(atPump&&kmh<150){p.fuel=Math.min(100,p.fuel+(kmh<100?160:35)*dt);if(!r.fuelling){r.fuelling=true;r.stops++;p.heat=0;this.traffic.clearPolice();this.audio.chime(1);this.hud.toast(kmh<100?'Refuelling · police lost':'Too fast for a full fill','#7dffb0')}}else if(!atPump)r.fuelling=false;
  if(p.heat>0){let near=1e9;for(const a of this.traffic.police)if(a.active)near=Math.min(near,Math.abs(a.s-p.s));r.gap=near<1e8?near:0;r.calm=near>170?r.calm+dt:0;
   if(r.calm>8){p.heat=0;this.traffic.clearPolice();r.score+=3000;this.save.coins+=800;this.hud.toast('You escaped! +3000','#7dffb0');this.audio.chime(4);r.calm=0;r.again=20}
   r.bust=near<9&&kmh<15?r.bust+dt:0;if(r.bust>3)return this.end('BUSTED')}
  else if(this.mode==='chase'){r.again-=dt;if(r.again<0){this.wanted(3);this.hud.toast('New patrol units behind you','#ff6b6b')}}
  if(this.mode==='time'){r.timer-=dt;if(p.s>=r.cp){r.cp+=750;r.timer+=18;this.hud.toast('Checkpoint +18 s','#7df');this.audio.chime(2)}if(r.timer<=0)return this.end('TIME UP')}
  /* unlimited health: collisions never end a run — Free Drive never stops */
  if(this.mode!=='free'&&p.fuel<=0&&speed<.5)return this.end('OUT OF FUEL')}
 events(){const p=this.p,r=this.run,a=this.audio;
  for(const e of p.events){
   if(e==='pop')a.pop();else if(e==='shift')a.burst(500,.08,.2);else if(e==='reverse')a.tone(700,.18,.1,'sine');else if(e==='rumble'){a.thud();this.rig.shake=Math.max(this.rig.shake,.25)}
   else if(e==='crash'){a.crash(.5);this.rig.shake=.8}else if(e==='cone'){a.crash(.3);this.rig.shake=.5;this.hud.toast('Road work! Change lanes early','#ff9d2e')}
   else if(e.type==='hit'){a.crash(e.power);this.rig.shake=Math.min(1,e.power+.3);r.combo=1;for(let i=0;i<30;i++)this.fx.sparks.emit(p.x,.8,-this.spec.len/2,(Math.random()-.5)*8,Math.random()*5,(Math.random()-.5)*8,.5,0xffaa33)}
   else if(e.clean){r.score+=500;this.save.coins+=50;p.nitro=Math.min(100,p.nitro+25);if(this.mode==='time')r.timer+=4;this.progress('toll',1);a.chime(2);this.hud.toast('FASTag express +500','#7dffb0')}
   else if(e.lift){this.road.lifted=e.lift;a.chime();this.hud.toast('FASTag read. Barrier lifted')}else if(e.smash){this.road.smashed=e.smash;a.crash(.8);this.rig.shake=1;this.hud.toast('Barrier smashed!','#ff6b6b')}}
  p.events.length=0}
 cockpit(dt,c,speed,rain){const p=this.p,k=c.cockpit,g=k.cluster.g;
  g.fillStyle='#05080c';g.fillRect(0,0,512,180);
  for(const [x,f,label,v] of [[135,speed*3.6/(this.spec.top*1.1),'km/h',Math.round(speed*3.6)],[377,p.rpm/this.spec.red,'rpm',Math.round(p.rpm/100)*100]]){g.lineWidth=12;g.strokeStyle='#1b2a3a';g.beginPath();g.arc(x,95,72,2.36,7.07);g.stroke();g.strokeStyle='#35d0ff';g.beginPath();g.arc(x,95,72,2.36,2.36+4.71*Math.min(1,f));g.stroke();g.fillStyle='#fff';g.textAlign='center';g.font='bold 40px sans-serif';g.fillText(v,x,105);g.font='18px sans-serif';g.fillText(label,x,135)}
  g.font='bold 34px sans-serif';g.fillText(p.gear<0?'R':p.gear,256,160);k.cluster.tx.needsUpdate=true;
  const n=k.nav.g;n.fillStyle='#06122a';n.fillRect(0,0,256,144);n.strokeStyle='#2a8cff';n.lineWidth=9;n.beginPath();for(let i=0;i<=20;i++){const x=128+(cx(p.s+i*12)-cx(p.s))*1.6;i?n.lineTo(x,130-i*6):n.moveTo(x,130)}n.stroke();n.fillStyle='#ff9d2e';n.beginPath();n.moveTo(128,112);n.lineTo(119,134);n.lineTo(137,134);n.fill();k.nav.tx.needsUpdate=true;
  const d=k.drops,x=d.g;x.globalCompositeOperation='destination-out';x.fillStyle=`rgba(0,0,0,${dt*(rain>.1?.04:.8)})`;x.fillRect(0,0,512,184);x.globalCompositeOperation='source-over';
  for(let i=Math.random()+rain*dt*240;i>=1;i--){const px=Math.random()*512,py=Math.random()*184,r=1+Math.random()*3;x.fillStyle='rgba(170,195,225,.28)';x.beginPath();x.arc(px,py,r,0,7);x.fill();x.fillStyle='rgba(255,255,255,.75)';x.fillRect(px-r*.4,py-r*.6,1.3,1.3);
   if(Math.random()<.08){x.strokeStyle='rgba(190,215,240,.28)';x.lineWidth=r*.8;x.beginPath();x.moveTo(px,py);x.lineTo(px+(px-256)*speed*.001,py+(speed>22?-1:1)*(8+Math.random()*22));x.stroke()}}
  const ang=k.wipers[0].rotation.z,from=d.prev;d.prev=ang;
  if(Math.abs(ang-from)>.001){x.globalCompositeOperation='destination-out';x.strokeStyle='#000';x.lineWidth=7;for(const w of k.wipers){const ox=(w.position.x+1)*256,oy=(.36-w.position.y)*256;for(let i=0;i<=10;i++){const a=from+(ang-from)*i/10;x.beginPath();x.moveTo(ox+Math.cos(a)*14,oy-Math.sin(a)*14);x.lineTo(ox+Math.cos(a)*160,oy-Math.sin(a)*160);x.stroke()}}x.globalCompositeOperation='source-over'}
  d.tx.needsUpdate=true}
 visuals(dt,alpha){const p=this.p,car=this.car,e=this.cl,c=this.spec,moving=this.state==='playing',sdt=moving?dt:0,time=this.time;
  const pose={s:p.prev.s+(p.s-p.prev.s)*alpha,x:p.prev.x+(p.x-p.prev.x)*alpha,psi:p.prev.psi+(p.psi-p.prev.psi)*alpha};
  const ds=pose.s-(this.lastS??pose.s),sx=moving?cx(pose.s-ds)-cx(pose.s):0,sz=moving?ds:0;this.lastS=pose.s;
  const speed=Math.abs(p.vx),tunnel=inTunnel(pose.s),rain=tunnel?0:e.rain,yaw=Math.atan((cx(pose.s+1)-cx(pose.s-1))/2)+pose.psi,cockpit=this.rig.mode===2&&this.rig.swoop<.2;
  car.root.position.set(pose.x,0,0);car.root.rotation.y=-yaw;car.chassis.rotation.set(p.pitch,0,p.rollA);car.chassis.position.y=p.heave*.18;
  const delta=p.steer*(c.steerLo+(c.steerHi-c.steerLo)*Math.min(1,speed*3.6/220)**.7),turn=Math.abs(delta)>.002?c.wb/Math.tan(delta):0;
  for(const w of car.wheels){w.spin.rotation.x-=p.vx/c.wr*sdt;if(w.front)w.pivot.rotation.y=turn?-Math.atan(c.wb/(turn-w.side*c.hw*.8)):0;
   w.pivot.position.y=w.y+Math.sin(time*23+w.side*9+(w.front?5:0))*Math.min(.008,speed*.0002)+Math.max(-.05,Math.min(.05,(w.front?-1:1)*p.pitch*.6+w.side*p.rollA*.4))}
  if(rain>.3&&!this.wasRain){this.wasRain=true;this.wiperOverride=null}if(rain<.1&&!tunnel)this.wasRain=false;
  this.wiperOn=this.wiperOverride??(this.save.wipers==='auto'&&rain>.3);
  const prevPhase=this.wipePhase;if(this.wiperOn||this.wipePhase%2>.01){this.wipePhase+=sdt*1.7;if(!this.wiperOn&&Math.floor(this.wipePhase/2)>Math.floor(prevPhase/2))this.wipePhase=Math.floor(this.wipePhase/2)*2}
  if(Math.floor(this.wipePhase)>Math.floor(prevPhase))this.audio.wiperSound();
  const wa=.04+(.5-.5*Math.cos(this.wipePhase*Math.PI))*1.85;for(const b of car.blades)b.rotation.z=wa;
  car.brake.emissiveIntensity=p.brake>.1?6:(e.lamp>.5?1.2:.4);car.reverse.emissiveIntensity=p.gear<0?3:0;car.disc.emissiveIntensity=Math.max(0,p.brakeHeat-.2)*2.8;
  const blink=time%.7<.35,steer=this.input().steer;car.indL.emissiveIntensity=blink&&steer<0&&speed>8?4:0;car.indR.emissiveIntensity=blink&&steer>0&&speed>8?4:0;
  for(const f of car.flames){f.visible=p.nitroOn;f.scale.set(1,1,.6+Math.random()*.9)}
  const dx=Math.sin(yaw),dz=-Math.cos(yaw),lampsOn=e.lamp>.2||rain>.3||tunnel;
  this.heads.forEach((l,i)=>{const o=i?.6:-.6;l.position.set(pose.x+o,.8,-1.8);l.target.position.set(pose.x+dx*30+o,this.high?.8:-.3,dz*30);l.intensity=lampsOn?(this.high?140:65):0;l.angle=this.high?.3:.42;l.distance=this.high?150:70});
  this.cones.forEach((m,i)=>{m.visible=lampsOn&&this.rig.mode===0;m.position.set(pose.x+(i?.62:-.62)+dx*2.2,.7,dz*2.2);m.rotation.set(-.04,-yaw,0);m.scale.z=this.high?1.8:1});
  this.tail.position.set(pose.x-dx*2.8,.6,-dz*2.8);this.tail.intensity=p.brake>.1?18:e.lamp*3;
  this.flashT-=sdt;this.bolt=Math.max(0,this.bolt-dt);
  /* sun follows the player for the tight shadow frustum + feeds TSL uniforms */
  const sunPos=new THREE.Vector3(pose.x-18,e.sunY,pose.s-30);this.sun.position.copy(sunPos);this.sun.target.position.set(pose.x,0,pose.s-8);
  const sunDir=sunPos.clone().sub(this.sun.target.position).normalize();setSun(sunDir,e.sun,e.hor);
  this.road.setClimate(e);this.road.update(pose.s,time,this.traffic.list,this.flashT);this.traffic.render(pose.s,alpha,time);
  let cop=null,near=1e9;for(const a of this.traffic.police)if(a.active){const d=Math.abs(a.s-p.s);if(d<near){near=d;cop=a}}
  const red=time*5%2<1;
  if(cop){const q=cop.root.position;this.cop[0].position.set(q.x-1,2.2,q.z);this.cop[1].position.set(q.x+1,2.2,q.z);this.cop[0].intensity=red?45:4;this.cop[1].intensity=red?4:45}else for(const l of this.cop)l.intensity=0;
  if(e.wet>.3&&!tunnel){for(const x of [-.6,.6]){this.fx.glow(pose.x+x,car.back+.2,0xff1018,.55,p.brake>.1?9:4);if(lampsOn)this.fx.glow(pose.x+x,car.front-9,TINTS[this.cfg(car.index).tint][1],.5,7)}
   for(const a of this.traffic.list){if(!a.active||!a.root.visible)continue;const q=a.root.position;if(a.type==='police')this.fx.glow(q.x,q.z+2,red?0xff1020:0x1060ff,2.6,12);else this.fx.glow(q.x,q.z+a.len/2,a.onc?0x8899bb:0xaa0810,.9,a.onc?8:6);
     if(moving&&a.v>8&&q.z>-60&&q.z<8&&Math.random()<.25)this.fx.spray.emit(q.x+(Math.random()-.5)*a.wid,.25,q.z+a.len/2,(Math.random()-.5),1,2,.45,0x8fa4c0)}}
  if(moving){const rear=c.wb/2;for(let i=0;i<2;i++){const side=i?1:-1,x=pose.x+side*(c.hw-.2)*Math.cos(yaw)-Math.sin(yaw)*rear,z=rear*Math.cos(yaw)+side*.75*Math.sin(yaw);
    /* skid marks / smoke / screech suppressed during drift-free service braking */
    this.fx.mark(i,x,z,(p.slip>.35||(p.brake>.9&&speed>8))&&speed>5);
    if(p.slip>.4&&Math.random()<.5)this.fx.smoke.emit(x,.2,z,Math.random()-.5,.8,1,.8,0xbbbbbb);
    if(e.wet>.3&&!tunnel&&speed>8&&Math.random()<(p.puddle?1:.45))this.fx.spray.emit(x,.2,z+.3,(Math.random()-.5)*2+side,p.puddle?2.6:1.1,3+Math.random()*3,p.puddle?.7:.35,0x9fb4d0);
    if(p.scrape>0){const sd=p.x>-6?1:-1;this.fx.sparks.emit(pose.x+sd*c.hw,.5,Math.random()*2-1,-sd*Math.random()*3,Math.random()*3,4+Math.random()*6,.35,0xffc14d)}}
   if(p.scrape>0)this.rig.shake=Math.max(this.rig.shake,p.scrape*.25)}
  this.fx.update(sdt,speed,rain,sx,sz,dt);
  car.exterior.visible=!cockpit;car.cockpit.group.visible=cockpit;for(const w of car.wheels)w.pivot.visible=!cockpit;
  if(cockpit){const k=car.cockpit;k.wheel.rotation.z=-p.steer*2.2;for(const w of k.wipers)w.rotation.z=wa;this.cockpit(sdt,car,speed,rain)}
  this.rig.drive(dt,p,pose,car,c,time);
  /* sky dome follows the camera; uniforms track the blended climate */
  this.sky.position.copy(this.rig.camera.position);const u=this.skyU;u.top.value.copy(e.top);u.hor.value.copy(e.hor);u.sunCol.value.copy(e.sun);
  u.sunDir.value.copy(sunDir);u.cloud.value=clamp(.15+e.rain*.7,0,.95);u.time.value=time;
  u.bolt.value=this.bolt>.3||(this.bolt>.05&&this.bolt<.18)?.5*e.rain:0;u.moon.value=e.lamp>.5?.55:.25;
  this.tun=(this.tun??0)+((tunnel?1:0)-(this.tun??0))*Math.min(1,dt*3);const t=this.tun,dip=this.blend<1?1-.35*Math.sin(Math.PI*this.blend):1,mist=1+((world.biome.mist||1)-1);
  this.sun.color.copy(e.sun);this.sun.intensity=e.sunI*(1-t)+u.bolt.value*4;
  this.hemi.intensity=e.hemi*(1-t*.7);if(tunnel)this.hemi.color.set(0xffb060);else this.hemi.color.copy(e.hor);this.scene.environmentIntensity=(1-t*.75)*dip;
  this.scene.fog.color.copy(e.fog);this.scene.fog.density=e.dens*mist*(1-t*.65);this.renderer.toneMappingExposure=e.exp;
  const h=this.hud.el;h.flash.style.opacity=Math.max(0,this.flashT*3);
  h.danger.style.opacity=cop&&cop.s<p.s&&near<45?(1-near/45)*(.5+.4*Math.sin(time*8)):0;
  if(cockpit){const k=car.cockpit,glowing=cop&&cop.s<p.s&&near<60;
   for(const m of k.mirrors){if(this.q.mirror&&m.material.map!==this.mirrorRT.texture){m.material.map=this.mirrorRT.texture;m.material.needsUpdate=true}m.material.color.set(glowing?(red?0xff8888:0x8899ff):this.q.mirror?0xffffff:0x2a3a4c)}
   if(this.q.mirror){k.group.visible=false;this.renderer.setRenderTarget(this.mirrorRT);this.renderer.render(this.scene,this.rig.mirror);this.renderer.setRenderTarget(null);k.group.visible=true}}
  return{rain,tunnel,cockpit,siren:cop?Math.max(0,1-near/220):0,doppler:cop?1+Math.max(-.08,Math.min(.08,(cop.v-speed)/340*(cop.s<p.s?1:-1))):1}}
 frame(now){this.timer.update(now);const raw=Math.max(0,(now-this.last)/1000),dt=Math.min(.05,this.timer.getDelta());this.last=now;const st=this.state,p=this.p;
  const sound={active:false,sound:'i4',rpm:900,throttle:0,speed:0,slip:0,scrape:0,rain:st==='cover'?.6:.3,wet:0,draft:0,siren:0,doppler:1,ambient:true};
  if(st==='cover'){this.time+=dt;this.coverRain.update(dt,0,1);this.renderer.setRenderTarget(null);this.renderer.render(this.coverScene,this.coverCam);this.audio.update(sound,dt);return}
  if(st==='env'){this.time+=dt;this.renderer.setRenderTarget(null);this.renderer.clear();this.audio.update(sound,dt);return}
  if(st==='home'||st==='garage'){this.time+=dt;this.show.update(dt);this.rig.showroom(dt,this.time,innerWidth,innerHeight,this.show.R,st,st==='home'?this.drag:0);
   this.scenePass.scene=this.show.scene;this.renderer.toneMappingExposure=1;this.rp.render();this.audio.update(sound,dt);return}
  this.scenePass.scene=this.scene;
  if(st==='playing'){this.time+=dt;this.acc+=dt;while(this.acc>=STEP&&this.state==='playing'){this.fixed(STEP);this.acc-=STEP}this.events();
   const r=this.run;if(!r.fpsDone){r.fpsT+=raw;r.fpsN++;if(r.fpsT>=3){r.fpsDone=true;if(r.fpsN/r.fpsT<30&&this.save.gfx!=='low')this.hud.fps(true)}}}
  const live=this.state==='playing';this.climateStep(live?dt:0);
  const v=this.visuals(dt,live?this.acc/STEP:1);
  this.audio.update({active:live,ambient:false,sound:this.spec.sound,rpm:p.rpm,throttle:p.throttle,speed:Math.abs(p.vx),slip:p.slip,scrape:p.scrape,rain:live?v.rain:0,wet:v.tunnel?0:this.cl.wet,puddle:p.puddle,tunnel:v.tunnel,cockpit:v.cockpit,nitro:p.nitroOn,draft:this.run.draft,abs:p.abs,siren:v.siren,doppler:v.doppler},dt);
  this.hud.update(live?dt:0,p,this.spec);this.rp.render()}
}
try{window.__hr=new Game()}catch(err){console.error(err);const b=document.getElementById('boot');if(b)b.textContent='Failed to start: '+err.message}
