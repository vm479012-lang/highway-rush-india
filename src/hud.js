import {CARS,PAINTS,RIMS,TINTS,PREFIXES,UPGRADES,CLIMATES,GFX,MODES,BIOMES,MISSIONS,REWARDS,tuned,tollS,pumpS,camS,tunnelS,nextIndex,inTunnel,world} from './config.js';
import {CAM_NAMES} from './camera.js';
const hex=c=>'#'+c.toString(16).padStart(6,'0');
const btn=(a,v,label,on,cls='')=>`<button data-a="${a}" data-v="${v}" class="${on?'on ':''}${cls}">${label}</button>`;
const art=(path,h)=>`background-image:linear-gradient(0deg,#03060cee,#03060c22 70%),url(assets/${path}.png),linear-gradient(135deg,hsl(${h} 55% 32%),hsl(${h+50} 60% 9%))`;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export class HUD{
 constructor(root,game){this.g=game;this.toastT=0;this.tick=0;this.modal=null;this.tab='paint';
  root.innerHTML=`<div id="screen"></div><div id="hud" hidden><div id="lines"></div><div id="danger"></div><div id="flash"></div>
  <div id="stats" class="glass"></div><div id="obj" class="glass"></div><div id="strip" class="glass"></div><canvas id="map" class="glass" width="120" height="150"></canvas><div id="stars"></div>
  <div id="icons">${btn('pause','','❚❚')}${btn('cam','','CAM')}<button id="wip" data-a="wiper">WIPER</button>${btn('mute','','♪')}</div>
  <div id="dash" class="glass"><canvas id="speedo" width="180" height="180"></canvas><div class="bar"><i id="fuel" style="background:#4ddc7a"></i></div><div class="bar"><i id="nitro"></i></div><small id="info"></small></div>
  <div id="toast" class="glass"></div><div id="fps" class="glass">Frame rate is low.<br>${btn('gfx','medium','Use Medium')} ${btn('gfx','low','Use Low')} ${btn('fpsno','','Keep')}</div>
  <div id="touch">${[['tL','◀'],['tR','▶'],['tGas','GAS'],['tBrk','BRAKE'],['tNos','NOS'],['tHb','DRIFT'],['tHorn','HORN'],['tCam','CAM'],['tWip','WIPE']].map(([i,l])=>`<button id="${i}">${l}</button>`).join('')}</div></div><div id="over"></div>`;
  this.el={};root.querySelectorAll('[id]').forEach(e=>this.el[e.id]=e);

  root.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b){b.blur();game.action(b.dataset.a,b.dataset.v)}});
  root.addEventListener('input',e=>{const t=e.target;if(t.dataset.vol){game.save.vol[t.dataset.vol]=+t.value;game.audio.setVolumes();game.persist()}if(t.dataset.name!==undefined){game.save.name=t.value.slice(0,16);game.persist()}});
  for(const [id,key] of [['tL','left'],['tR','right'],['tGas','gas'],['tBrk','brake'],['tNos','nitro'],['tHb','hand']]){const e=this.el[id],set=v=>ev=>{ev.preventDefault();game.touch[key]=v};e.addEventListener('pointerdown',set(true));for(const n of ['pointerup','pointercancel','pointerleave'])e.addEventListener(n,set(false))}
  this.el.tHorn.addEventListener('pointerdown',()=>game.horn());this.el.tCam.addEventListener('pointerdown',()=>game.action('cam'));this.el.tWip.addEventListener('pointerdown',()=>game.action('wiper'))}
 show(){const g=this.g,st=g.state,e=this.el,drive=st==='playing'||st==='paused'||st==='over';e.hud.hidden=!drive;e.screen.innerHTML=drive?'':this[st]();e.over.innerHTML=st==='paused'?this.pause():st==='over'?this.over():this.modal?this.popup():'';
  const bg=document.getElementById('bg');bg.className=st==='cover'?'cover':st==='env'?'env':'';
  bg.style.backgroundImage=st==='cover'?'url(assets/cover/cover-bg.png),linear-gradient(160deg,#1b2b52,#0a0d18 55%,#3a0d16)':st==='env'?`url(assets/environments/${BIOMES[g.save.biome].file}.png),linear-gradient(160deg,hsl(${g.save.biome*36} 45% 28%),#06080c)`:''}
 cover(){return`<div class="mist"></div><div class="lamp" style="left:2%"></div><div class="lamp" style="right:2%"></div><div class="cover"><h1>HIGHWAY RUSH<br>INDIA</h1><div>Feel the Road. Rule the Highway.</div>${btn('enter','','TAP TO CONTINUE',0,'tap')}</div>`}
 top(back){const s=this.g.save;return`<div id="top">${back?btn('home','','← HOME')+'<span style="flex:1"></span>':''}<span class="glass">🪙 ${s.coins}</span><span class="glass">${CARS[s.car].name}</span>${btn('mute','',s.muted?'🔇':'🔊')}</div>`}
 home(){const g=this.g,s=g.save,c=CARS[s.car];return this.top()+`<div class="cards">${Object.entries(MODES).map(([k,[n,sub,img]],i)=>`<button class="card" style="${art('modes/'+img,[350,190,150,230][i])};animation-delay:${-i*1.1}s" data-a="mode" data-v="${k}"><b>${n}</b><small>${sub}</small></button>`).join('')}</div>
  <div class="dock">${btn('garage','',`GARAGE<br><small>${c.name} · ${c.cls}</small>`)}${btn('modal','daily',`DAILY REWARDS ${g.dailyReady()?'<span class="dot">●</span>':''}`)}${btn('modal','missions',`MISSIONS ${s.missions.some(m=>m.done)?'<span class="dot">●</span>':''}`)}${btn('modal','profile','PROFILE & RECORDS')}${btn('modal','settings','SETTINGS')}</div>
  <div class="title"><h1>HIGHWAY RUSH INDIA</h1><small>Drag to inspect your car</small></div>`}
 garage(){const g=this.g,s=g.save,i=s.car,c=CARS[i],own=s.owned.includes(i),cfg=g.cfg(i),up=s.up[i],t=tuned(i,up);
  const stat=(n,v)=>`<div class="stat"><span>${n}</span><div class="bar"><i style="width:${Math.min(100,Math.max(8,v))}%"></i></div></div>`;
  const tabs={paint:`<h3>PAINT</h3><div class="row">${btn('set','paint:-1','Factory',cfg.paint<0)}${PAINTS.map((p,k)=>`<button class="sw ${cfg.paint===k?'on':''}" style="background:${hex(p[1])}" title="${p[0]}" data-a="set" data-v="paint:${k}"></button>`).join('')}</div><h3>RIMS</h3><div class="row">${RIMS.map((r,k)=>btn('set','rim:'+k,r[0],cfg.rim===k)).join('')}</div>`,
   style:`<h3>HEADLIGHT TINT</h3><div class="row">${TINTS.map((r,k)=>btn('set','tint:'+k,r[0],cfg.tint===k)).join('')}</div><h3>REAR SPOILER</h3><div class="row">${btn('set','spoiler:'+(cfg.spoiler?0:1),cfg.spoiler?'ON':'OFF',cfg.spoiler)}</div><h3>STATE PLATE</h3><div class="row">${PREFIXES.map(p=>btn('set','prefix:'+p,p,cfg.prefix===p)).join('')}</div>`,
   upgrades:Object.entries(UPGRADES).map(([k,[n]])=>`<div class="row">${btn('up',k,`${n} ${'■'.repeat(up[k])}${'□'.repeat(3-up[k])} · ${!own?'unlock first':up[k]>2?'MAXED':1000*(up[k]+1)+' coins'}`)}</div>`).join('')};
  return this.top(1)+`<button class="arrow" style="left:12px" data-a="step" data-v="-1">‹</button>
  <div class="panel side glass"><h2>${c.name}</h2><small>${c.cls}${own?'':' · LOCKED (Free Drive preview)'}</small>
  ${stat('Top Speed',t.top/3.6)}${stat('Acceleration',t.engine/t.mass*9.5)}${stat('Braking',(t.brakeDecel*t.brakeMul-15)*14)}${stat('Handling',(t.mu*(1+t.wetBonus*.5)-.9)*170)}${stat('Nitro',t.nitroCap*55)}
  <div class="row">${['paint','style','upgrades'].map(k=>btn('tab',k,k.toUpperCase(),this.tab===k)).join('')}</div>${tabs[this.tab]}
  <div class="row">${own?btn('home','','SELECT CAR',0,'go'):btn('buy','',`UNLOCK · ${c.price} coins`,0,'go')}${btn('home','','BACK TO HOME')}</div></div>
  <div class="strip">${btn('step',1,'NEXT ›')}${CARS.map((x,k)=>btn('car',k,(s.owned.includes(k)?'':'🔒 ')+x.name,k===i)).join('')}</div>`}
 env(){const g=this.g,s=g.save,free=g.mode==='free',list=free?['auto',...Object.keys(CLIMATES)]:['monsoon','golden','fog','clear'],cur=free?s.freeClimate:s.climate;
  return this.top(1)+`<div class="envs">${BIOMES.map((b,i)=>`<button class="card ${s.biome===i?'on':''}" style="${art('environments/'+b.file,i*36)};animation-delay:${-i*.55}s;color:#fff;${s.biome===i?'outline:3px solid #19c8ff':''}" data-a="biome" data-v="${i}"><b>${b.name}</b><small>${b.tag} · ${b.cond}</small></button>`).join('')}</div>
  <div class="panel launch glass"><b>${MODES[g.mode][0]} — ${BIOMES[s.biome].name}</b><div class="row">${list.map(k=>btn('climate',k,k==='auto'?'AUTO CLIMATE':CLIMATES[k].name,cur===k)).join('')}</div>
  <div class="row">${btn('traffic','normal','Normal',s.traffic==='normal')}${btn('traffic','heavy','Heavy Indian Traffic',s.traffic==='heavy')}${free?btn('opt','freeFuel','Unlimited fuel: '+(s.freeFuel?'ON':'OFF'),s.freeFuel)+btn('opt','freePolice','Police: '+(s.freePolice?'ON':'OFF'),s.freePolice):''}
  ${btn('garage','',`${CARS[g.runCar()].name} · Change`)}${btn('start','','START DRIVE',0,'go')}</div></div>`}
 popup(){const g=this.g,s=g.save,m=this.modal;let body='';
  if(m==='daily'){const ready=g.dailyReady(),day=g.dailyDay();body=`<h2>Daily Rewards</h2><div class="row">${REWARDS.map((r,i)=>`<span class="glass" style="padding:8px;${i===day?'outline:2px solid #ffcf3a':''}">Day ${i+1}<br><b>${r}</b>${i<day?' ✓':''}</span>`).join('')}</div>${ready?btn('claimDaily','',`CLAIM ${REWARDS[day]} COINS`,0,'go'):'<p>Claimed. Come back tomorrow.</p>'}`}
  if(m==='missions')body='<h2>Missions</h2>'+s.missions.map((x,i)=>{const t=MISSIONS[x.id];return`<div class="row"><span style="flex:1">${t[1]}<br><small>${Math.floor(Math.min(x.have,t[2]))} / ${t[2]} · ${t[3]} coins</small></span>${x.done?btn('claim',i,'CLAIM',1):''}</div>`}).join('');
  if(m==='profile'){const rank=Math.floor(Math.sqrt(s.xp/1500))+1,a=(rank-1)**2*1500,b=rank**2*1500;body=`<h2>Profile & Records</h2><input data-name maxlength="16" value="${esc(s.name)}" aria-label="Driver callsign"><h3>RANK ${rank}</h3><div class="bar"><i style="width:${(s.xp-a)/(b-a)*100}%"></i></div>
   <table>${[['Distance driven',(s.dist/1000).toFixed(1)+' km'],['Top speed',Math.round(s.top)+' km/h'],['Coins',s.coins],...Object.entries(MODES).map(([k,v])=>['Best '+v[0],s.best[k]||0])].map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`}
  if(m==='settings')body=`<h2>Settings</h2>${['master','engine','rain','sfx'].map(k=>`<h3>${k.toUpperCase()} VOLUME</h3><input type="range" min="0" max="1" step=".05" value="${s.vol[k]}" data-vol="${k}" aria-label="${k} volume">`).join('')}${this.gfxRow()}
   <h3>DEFAULT CAMERA</h3><div class="row">${CAM_NAMES.map((n,i)=>btn('defcam',i,n,s.cam===i)).join('')}</div><h3>WIPERS DEFAULT</h3><div class="row">${btn('wipedef','auto','Auto',s.wipers==='auto')}${btn('wipedef','manual','Manual',s.wipers==='manual')}</div>
   <table>${[['W / ↑','Accelerate'],['S / ↓','Brake, hold for reverse'],['A D / ← →','Steer'],['Space','Handbrake'],['Shift','Nitro'],['H','Horn (twice for lorries)'],['C','Camera'],['V','Wipers'],['L','High beams'],['Esc / P','Pause'],['R','Restart']].map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
  return`<div class="modal"><div class="box glass">${body}<div class="row">${btn('modal','','Close')}</div></div></div>`}
 gfxRow(){return`<h3>GRAPHICS</h3><div class="row">${Object.keys(GFX).map(k=>btn('gfx',k,k.toUpperCase(),this.g.save.gfx===k)).join('')}</div>`}
 table(){const r=this.g.run;return`<table>${[['Score',Math.round(r.score)],['Best',Math.max(this.g.save.best[this.g.mode]||0,Math.round(r.score))],['Distance',(r.dist/1000).toFixed(2)+' km'],['Top speed',Math.round(r.top)+' km/h'],['Near misses',r.near],['Fines','₹'+r.fines.toLocaleString('en-IN')],['Fuel stops',r.stops]].map(a=>`<tr><td>${a[0]}</td><td>${a[1]}</td></tr>`).join('')}</table>`}
 pause(){const g=this.g;return`<div class="modal"><div class="box glass"><h2>Paused</h2>${this.table()}${g.mode==='free'?`<h3>CLIMATE</h3><div class="row">${['auto',...Object.keys(CLIMATES)].map(k=>btn('climate',k,k==='auto'?'AUTO':CLIMATES[k].name,g.save.freeClimate===k)).join('')}</div>`:''}${this.gfxRow()}<div class="row">${btn('resume','','Resume',0,'go')}${btn('restart','','Restart (R)')}${btn('home','','Home')}</div></div></div>`}
 over(){return`<div class="modal"><div class="box glass"><h2>${this.g.reason}</h2>${this.table()}<div class="row">${btn('restart','','Restart (R)',0,'go')}${btn('garage','','Garage')}${btn('home','','Home')}</div></div></div>`}
 toast(t,color='#fff'){const e=this.el.toast;e.textContent=t;e.style.color=color;e.style.opacity=1;this.toastT=2.6}
 fps(v){this.el.fps.style.display=v?'block':'none'}
 update(dt,p,c){const g=this.g,r=g.run,e=this.el;this.toastT-=dt;if(this.toastT<0)e.toast.style.opacity=0;this.tick-=dt;if(this.tick>0)return;this.tick=.08;
  e.stats.innerHTML=`<big>${Math.round(r.score)}</big>${(r.dist/1000).toFixed(2)} km ${r.combo>1?`<b style="color:#ff9d2e">×${r.combo}</b>`:''}<br>Best ${g.save.best[g.mode]||0}<br>${g.mode==='time'?`⏱ ${r.timer.toFixed(1)} s`:g.mode==='chase'?`Gap ${Math.round(r.gap)} m`:MODES[g.mode][0]}`;
  e.obj.innerHTML=g.save.missions.map(m=>`${m.done?'✓':'◇'} ${MISSIONS[m.id][1]} <b>${Math.floor(Math.min(m.have,MISSIONS[m.id][2]))}/${MISSIONS[m.id][2]}</b>`).join('<br>');
  const d=f=>Math.round(f(nextIndex(f,p.s))-p.s);
  e.strip.textContent=`TOLL ${d(tollS)} m · PUMP ${d(pumpS)} m · CAM ${d(camS)} m${world.biome.tunnel?' · '+(inTunnel(p.s)?'IN TUNNEL':'TUNNEL '+d(tunnelS)+' m'):''}`;
  e.fuel.style.width=p.fuel+'%';e.nitro.style.width=p.nitro+'%';
  /* no damage readout — graphics backend badge instead */
  const gpu=g.renderer&&g.renderer.backend&&g.renderer.backend.isWebGPUBackend!==undefined?(g.renderer.backend.isWebGPUBackend?'WebGPU':'WebGL'):'';
  e.info.textContent=`${gpu} · ${CAM_NAMES[g.rig.mode]}${p.abs?' · ABS':''}${g.wiperOn?' · WIPERS':''}`;
  e.wip.className=g.wiperOn?'on':'';e.stars.textContent='★'.repeat(Math.ceil(p.heat));
  const x=e.speedo.getContext('2d');x.clearRect(0,0,180,180);x.lineWidth=9;const arc=(f,col)=>{x.strokeStyle=col;x.beginPath();x.arc(90,90,78,2.36,2.36+4.71*f);x.stroke()};
  arc(1,'#ffffff22');arc(p.rpm/c.red,p.rpm>c.red*.86?'#ff4040':'#ff9d2e');x.fillStyle='#fff';x.textAlign='center';x.font='bold 46px sans-serif';x.fillText(Math.round(Math.abs(p.vx)*3.6),90,95);x.font='13px sans-serif';x.fillText('km/h',90,115);x.font='bold 26px sans-serif';x.fillText(p.gear<0?'R':Math.abs(p.vx)<.3?'N':p.gear,90,155);
  const m=e.map.getContext('2d'),Y=s=>115-(s-p.s)*.75,X=v=>60+v*4;m.clearRect(0,0,120,150);m.fillStyle='#fff2';for(const v of [-11,-7.5,-4,0,4,7.5,11])m.fillRect(X(v),0,1,150);
  const dot=(v,s,col,w,h)=>{m.fillStyle=col;m.fillRect(X(v)-w/2,Y(s)-h/2,w,h)};dot(-6,tollS(nextIndex(tollS,p.s-20)),'#ffb000',46,3);dot(-13,pumpS(nextIndex(pumpS,p.s-20)),'#3f8',8,8);
  for(const a of g.traffic.list)if(a.active)dot(a.x,a.s,a.type==='police'?(g.time*5%2<1?'#f33':'#38f'):a.onc?'#777':'#ddd',5,a.len);dot(p.x,p.s,'#ff9d2e',6,9);
  e.lines.style.opacity=Math.min(.55,(g.rig.lineI||0)*.55)}
 }