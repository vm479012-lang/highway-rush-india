import * as THREE from 'three';
let seed=11;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
function canvas(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]}
function tex(c,srgb=true){const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.minFilter=t.magFilter=THREE.LinearMipmapLinearFilter;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t}
function speckle(g,w,h,n,cols,s){for(let i=0;i<n;i++){g.fillStyle=cols[rnd()*cols.length|0];g.fillRect(rnd()*w,rnd()*h,1+rnd()*s,1+rnd()*s)}}
function sobel(src,k){const w=src.width,h=src.height,d=src.getContext('2d').getImageData(0,0,w,h).data,[c,g]=canvas(w,h),o=g.createImageData(w,h),L=(x,y)=>d[(((y+h)%h)*w+(x+w)%w)*4]/255;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=(L(x+1,y)-L(x-1,y))*2*k,dy=(L(x,y+1)-L(x,y-1))*2*k,l=Math.hypot(dx,dy,1),i=(y*w+x)*4;
  o.data[i]=(-dx/l*.5+.5)*255;o.data[i+1]=(dy/l*.5+.5)*255;o.data[i+2]=(.5/l+.5)*255;o.data[i+3]=255}
 g.putImageData(o,0,0);return tex(c,false)}
/* --------------------------------------------------------------------------
   Periodic (seamless-tileable) multi-octave fBm value noise.
   Each octave samples a wrapped random lattice, so any power-of-two tile
   repeats without seams. Used for the asphalt PBR set and detail surfaces.
--------------------------------------------------------------------------- */
function tileNoise(size){const grid=Array.from({length:size},()=>Array.from({length:size},()=>rnd()));
 return(u,v)=>{const x=u*size,y=v*size,ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const X=((ix%size)+size)%size,Y=((iy%size)+size)%size,X1=(((ix+1)%size)+size)%size,Y1=(((iy+1)%size)+size)%size;
  const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
  const a=grid[X][Y],b=grid[X1][Y],c=grid[X][Y1],d=grid[X1][Y1];
  return(a*(1-sx)+b*sx)*(1-sy)+(c*(1-sx)+d*sx)*sy}}
const fbmTile=(u,v,oct,lac=2,gain=.5,base=1)=>{let s=0,a=.5,f=base;for(let i=0;i<oct;i++){s+=a*tileNoise(1<<Math.min(9,3+i))(u*f,v*f);a*=gain;f*=lac}return s};
/* --------------------------------------------------------------------------
   Standing-water puddle mask — the EXACT spatial formula mirrored by the
   TSL road shader (src/environment.js). Shared constants keep both in sync.
--------------------------------------------------------------------------- */
export const PUDDLE={seedX:13.7,seedZ:23.29,scaleLow:.038,octLow:4,scaleHigh:.095,octHigh:3,lo:.47,hi:.62,wl:.68,wh:.32};
const hash2=(x,z)=>{const v=Math.sin(x*127.1+z*311.7)*43758.5453;return v-Math.floor(v)};
const vnoise2=(x,z)=>{const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
 const a=hash2(ix,iz),b=hash2(ix+1,iz),c=hash2(ix,iz+1),d=hash2(ix+1,iz+1);return(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v};
const fbm2=(x,z,oct,scale)=>{let s=0,a=.5,f=scale;for(let i=0;i<oct;i++){s+=a*vnoise2(x*f,z*f);a*=.5;f*=2}return s};
const smooth=(e0,e1,x)=>{const t=Math.max(0,Math.min(1,(x-e0)/(e1-e0)));return t*t*(3-2*t)};
export function puddleMask(x,z,wet=1){
 const l=fbm2(x+PUDDLE.seedX,z+PUDDLE.seedZ,PUDDLE.octLow,PUDDLE.scaleLow);
 const h=fbm2(x*1.9+3.1-PUDDLE.seedX,z*1.9+1.3-PUDDLE.seedZ,PUDDLE.octHigh,PUDDLE.scaleHigh);
 return smooth(PUDDLE.lo,PUDDLE.hi,l*PUDDLE.wl+h*PUDDLE.wh)*wet}
export function queryPuddleWetness(x,z,wet=1){return puddleMask(x,z,wet)}
/* --------------------------------------------------------------------------
   Road PBR set — 1024x1024 seamless asphalt: albedo, height (for normals),
   roughness. NO circular puddles anywhere (tyre wear, cracks, joints,
   faded dashed lane lines, weathered ochre edge stripes only).
--------------------------------------------------------------------------- */
function roadSet(){const S=1024,[rc,r]=canvas(S),[hc,h]=canvas(S),[oc,o]=canvas(S);
 const tx=(u,v)=>(u/S,v/S);
 r.fillStyle='#2c2f33';r.fillRect(0,0,S,S);
 h.fillStyle='#808080';h.fillRect(0,0,S,S);
 o.fillStyle='#969696';o.fillRect(0,0,S,S);
 const put=(g,c,x,y,w,hh,a=1)=>{g.globalAlpha=a;g.fillStyle=c;g.fillRect(x,y,w,hh);g.globalAlpha=1};
 /* base aggregate variation (periodic fBm) */
 for(let y=0;y<S;y+=2)for(let x=0;x<S;x+=2){const n=fbmTile(x/S,y/S,5);const v=28+n*26;
  put(r,`rgb(${v|0},${(v+2)|0},${(v+6)|0})`,x,y,2,2);put(h,`rgb(${(60+n*90)|0},${(60+n*90)|0},${(60+n*90)|0})`,x,y,2,2);
  put(o,`rgb(${(110+n*110)|0})`,x,y,2,2)}
 /* longitudinal tyre-wear tracks in lane centres (dark, texture-space vertical) */
 const lanes=[.124,.267,.407,.590,.733,.874];
 for(const u0 of lanes){const x=u0*S,w=26+rnd()*34;
  for(let y=0;y<S;y+=2){const n=fbmTile((x/S),y/S,4);const a=.16+n*.2;
   put(r,`rgba(20,21,24,${a})`,x-w/2,y,w,2);put(h,`rgba(30,30,30,${a*.8})`,x-w/2,y,w,2);put(o,`rgba(40,40,40,${a*.5})`,x-w/2,y,w,2)}}
 /* fine branching tar cracks */
 for(let i=0;i<64;i++){let x=rnd()*S,y=rnd()*S;const pts=[[x,y]];r.strokeStyle=`rgba(14,15,17,${.35+rnd()*.4})`;r.lineWidth=1+rnd()*2.4;
  r.beginPath();r.moveTo(x,y);for(let j=0;j<8;j++){x+=rnd()*52-26;y+=rnd()*60-30;pts.push([x,y]);r.lineTo(x,y)}r.stroke();
  h.strokeStyle='rgba(20,20,20,.5)';h.lineWidth=r.lineWidth;h.beginPath();h.moveTo(pts[0][0],pts[0][1]);for(const[px,py]of pts)h.lineTo(px,py);h.stroke()}
 /* expansion joints (transverse, every half tile = 12 m) */
 for(const v0 of [.5]){const y=v0*S;
  for(let x=0;x<S;x+=2){const n=fbmTile(x/S,v0,3);const w=10+n*16;
   put(r,`rgba(16,17,19,${.5+n*.3})`,x,y-w/2,2,w);put(h,`rgba(50,50,50,${.6+n*.3})`,x,y-w/2,2,w);put(o,`rgba(60,60,60,.4)`,x,y-w/2,2,w)}}
 /* faded/chipped white dashed lane lines (centre lanes) */
 const dash=(u0)=>{const x=u0*S-7;
  for(let y=0;y<S;y+=S/8){const fade=.45+rnd()*.3;const ch=rnd()<.12;
   if(ch){r.fillStyle=`rgba(60,62,66,${fade*.9})`;r.fillRect(x,y,14,S/16);h.fillStyle='rgba(60,60,60,.5)';h.fillRect(x,y,14,S/16)}
   else{r.fillStyle=`rgba(206,209,200,${fade})`;r.fillRect(x,y,14,S/16);h.fillStyle='rgba(180,180,180,.7)';h.fillRect(x,y,14,S/16)}}}
 dash(.407);dash(.590);
 /* weathered ochre edge stripes (solid, grime-stained, chipped) */
 const edge=(u0,side)=>{const x=(side<0?u0:u0)*S,w=30;
  for(let y=0;y<S;y+=2){const n=fbmTile(x/S,y/S,4);const g=96+n*46;
   put(r,`rgb(${(g*.6)|0},${(g*.48)|0},${(g*.2)|0})`,x,y,w,2);put(h,`rgb(120,110,90,${.5+n*.4})`,x,y,w,2);put(o,`rgb(150,140,120,${.4+n*.3})`,x,y,w,2)}
  /* chips */
  for(let i=0;i<40;i++){const cx=x+rnd()*w,cy=rnd()*S;r.fillStyle=`rgba(43,46,51,${.4+rnd()*.4})`;r.fillRect(cx,cy,2+rnd()*6,2+rnd()*10)}}
 edge(.012,-1);edge(.988,1);
 /* dust / gravel darkening near shoulders */
 for(const [u0,sd] of [[.05,-1],[.95,1]]){const x=u0*S;
  for(let y=0;y<S;y+=2){const d=(sd<0?x:S-x);const a=Math.max(0,1-d/(S*.12));const n=fbmTile(x/S,y/S,3);
   put(r,`rgba(38,36,33,${a*(.25+n*.3)})`,x,y,2,2)}}
 /* roughness: damp/dry aggregate 0.58–0.84 by organic fBm */
 for(let y=0;y<S;y+=2)for(let x=0;x<S;x+=2){const n=fbmTile(x/S,y/S,5);o.fillStyle=`rgb(${(148+n*66)|0})`;o.fillRect(x,y,2,2)}
 return{map:tex(rc),normal:sobel(hc,.9),rough:tex(oc,false)}}
/* --------------------------------------------------------------------------
   Weathered Jersey dividers + shoulder aprons + cat's-eye / rock details
--------------------------------------------------------------------------- */
function jersey(){const[c,g]=canvas(512,128);g.fillStyle='#2b2e33';g.fillRect(0,0,512,128);
 for(let x=-128;x<512;x+=128){g.fillStyle='#9c7d34';g.save();g.translate(x+64,64);g.rotate(-0.5);g.fillRect(-46,-40,92,80);g.restore();
  g.fillStyle='#7a5f28';g.save();g.translate(x,64);g.rotate(-0.5);g.fillRect(-46,-40,92,80);g.restore()}
 for(let i=0;i<900;i++){g.fillStyle=`rgba(20,18,16,${rnd()*.4})`;g.fillRect(rnd()*512,rnd()*128,1+rnd()*6,1+rnd()*10)}
 for(let i=0;i<260;i++){g.fillStyle=`rgba(190,170,120,${rnd()*.14})`;g.fillRect(rnd()*512,rnd()*128,1,1+rnd()*8)}
 g.strokeStyle='rgba(10,10,10,.5)';g.lineWidth=1;for(let y=0;y<128;y+=64){g.beginPath();g.moveTo(0,y);g.lineTo(512,y);g.stroke()}
 g.strokeStyle='rgba(255,255,255,.05)';for(let i=0;i<120;i++){const x=rnd()*512;g.beginPath();g.moveTo(x,0);g.lineTo(x+rnd()*6-3,128);g.stroke()}
 return tex(c)}
function apron(base,cols,n){const[c,g]=canvas(512);g.fillStyle=base;g.fillRect(0,0,512,512);
 for(let i=0;i<n;i++){g.fillStyle=cols[rnd()*cols.length|0];const a=.25+rnd()*.5;g.globalAlpha=a;
  g.beginPath();g.ellipse(rnd()*512,rnd()*512,8+rnd()*40,5+rnd()*26,rnd()*7,0,7);g.fill();g.globalAlpha=1}
 for(let i=0;i<n*4;i++){g.fillStyle=`rgba(0,0,0,${rnd()*.2})`;g.fillRect(rnd()*512,rnd()*512,1+rnd()*5,1+rnd()*5)}
 return{map:tex(c),normal:sobel(c,1.2)}}
/* --------------------------------------------------------------------------
   Botanical alpha-cutout textures (512x512) for instanced trees
--------------------------------------------------------------------------- */
function leafShape(g,x,y,w,h,rot,col,serrate){g.fillStyle=col;g.beginPath();
 const s=serrate?1:0;g.moveTo(x,y-h/2);
 g.quadraticCurveTo(x+w/2,y-h/2-w*.2,x+w,y);g.quadraticCurveTo(x+w/2,y+h/2+w*.2,x,y+h/2);
 g.closePath();g.fill();
 if(s){g.strokeStyle=col;g.lineWidth=1.5;g.beginPath();g.moveTo(x,y-h/2);
  for(let i=1;i<=6;i++){const t=i/6;const px=x+t*w,py=y-h/2+t*h;g.lineTo(px+(i%2?3:-3),py);}
  g.stroke()}}
function palmFrond(){const[c,g]=canvas(512);g.clearRect(0,0,512,512);
 g.strokeStyle='#3d5a2c';g.lineWidth=7;g.beginPath();g.moveTo(10,262);g.quadraticCurveTo(256,236,502,196);g.stroke();
 for(let i=0;i<14;i++){const t=i/13,x=10+t*492,y=262-t*66;const len=150-t*108,wid=20+t*16;
  for(const s of[-1,1]){const col=`hsl(${95+t*22},${38+t*18}%,${22+t*26}%)`;
   leafShape(g,x,y,wid,len,s*.3,col,true);
   g.strokeStyle=`rgba(30,50,20,${.4})`;g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(x+s*wid*.7,y-len*.82);g.stroke()}}
 g.strokeStyle='rgba(255,240,200,.18)';g.lineWidth=2;g.beginPath();g.moveTo(10,262);g.quadraticCurveTo(256,236,502,196);g.stroke();
 return tex(c)}
function leafCard(cols,n,rx,ry,veins=true){const[c,g]=canvas(512);
 for(let i=0;i<n;i++){const a=rnd()*7,r=Math.sqrt(rnd())*230;const x=256+Math.cos(a)*r,y=256+Math.sin(a)*r;
  const col=cols[rnd()*cols.length|0];leafShape(g,x,y,rx,ry,rnd()*7,col,true);
  if(veins&&rnd()<.6){g.strokeStyle=`rgba(10,30,10,.35)`;g.lineWidth=1;g.beginPath();g.moveTo(x,y-ry/2);g.lineTo(x,y+ry/2);g.stroke()}}
 return tex(c)}
function bananaFan(){const[c,g]=canvas(512);g.clearRect(0,0,512,512);
 for(let k=0;k<5;k++){const x=120+k*78,tilt=(k-2)*.5;
  g.save();g.translate(x,470);g.rotate(tilt);
  g.fillStyle=`hsl(${100+k*8},${45}%,${26+k*6}%)`;
  g.beginPath();g.moveTo(-26,0);g.quadraticCurveTo(40,-260,120,-330);g.quadraticCurveTo(90,-300,118,-80);g.quadraticCurveTo(40,-40,-26,0);g.closePath();g.fill();
  g.strokeStyle='rgba(20,50,15,.5)';g.lineWidth=3;g.beginPath();g.moveTo(-20,-4);g.quadraticCurveTo(50,-200,110,-300);g.stroke();
  g.restore()}
 return tex(c)}
function teaBush(){const[c,g]=canvas(512);g.clearRect(0,0,512,512);
 for(let i=0;i<26;i++){const x=rnd()*512,y=rnd()*512,r=24+rnd()*52;
  g.fillStyle=`hsl(${100+rnd()*30},${35+rnd()*20}%,${20+rnd()*14}%)`;g.beginPath();g.arc(x,y,r,0,7);g.fill();
  g.fillStyle=`hsl(${100+rnd()*20},${40}%,${30+rnd()*10}%)`;g.beginPath();g.arc(x-r*.2,y-r*.2,r*.5,0,7);g.fill()}
 return tex(c)}
function scrubTuft(){const[c,g]=canvas(512);g.clearRect(0,0,512,512);
 for(let i=0;i<44;i++){const x=rnd()*512,y=360+rnd()*180;
  g.fillStyle=`hsl(${50+rnd()*30},${25+rnd()*20}%,${28+rnd()*16}%)`;
  for(let j=0;j<7;j++){g.beginPath();g.moveTo(x,y);g.lineTo(x+rnd()*16-8,y-20-rnd()*30);g.lineWidth=2.5;g.strokeStyle=g.fillStyle;g.stroke()}}
 return tex(c)}
/* water normal maps (dual-wave) */
function waterNormal(seedOff,freq){const[hc,h]=canvas(256);h.fillStyle='#808080';h.fillRect(0,0,256,256);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){const u=x/256,v=y/256;
  const hh=Math.sin((u*8+seedOff)*freq)*.5+Math.sin((v*7-seedOff*1.3)*freq*1.2)*.4+Math.sin((u+v)*freq*3+seedOff)*.15;
  h.fillStyle=`rgb(${(128+hh*110)|0})`;h.fillRect(x,y,1,1)}
 return sobel(hc,1.4)}
export function signTexture(lines,bg='#0b6b3a',w=512,h=160,fg='#fff'){const[c,g]=canvas(w,h);g.fillStyle=bg;g.fillRect(0,0,w,h);g.strokeStyle=fg;g.lineWidth=4;g.strokeRect(6,6,w-12,h-12);
 g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';lines.forEach((t,i)=>{g.font=`bold ${Math.floor(h/(lines.length+1))}px sans-serif`;g.fillText(t,w/2,h*(i+1)/(lines.length+1),w-24)});return tex(c)}
export function flagTexture(){const[c,g]=canvas(128,512);const cols=['#2456c8','#f2f2f2','#c8242c','#1f9a4a','#f2c21a'];
 for(let i=0;i<5;i++){g.fillStyle=cols[i];g.fillRect(i*128/5,0,128/5,512)}
 return tex(c)}
export function createTextures(){
 const road=roadSet();
 const concrete=apron('#8f8d86',['#7c7b76','#9d9c95','#86857e','#6d7062','#a09e96'],14000),
  ground=apron('#b4b4b4',['#8c8c8c','#d0d0d0','#a0a0a0','#e0e0e0','#9a9a9a'],16000),
  rock=apron('#8a877c',['#5d5c52','#a39e8c','#6c735a','#c0bcae','#77756a'],2600),
  shoulder=apron('#9a9078',['#7d7260','#b3a88c','#8f8672','#c4b89c','#6e6757'],12000),
  tarp=apron('#5a7090',['#4c6282','#6a80a0','#55688a'],6000);
 const[hz,h]=canvas(512,128);h.fillStyle='#8f8e87';h.fillRect(0,0,512,128);for(let x=-128;x<512;x+=128){h.fillStyle='#d5a516';h.beginPath();h.moveTo(x,128);h.lineTo(x+64,128);h.lineTo(x+128,40);h.lineTo(x+64,40);h.fill();h.fillStyle='#17181a';h.beginPath();h.moveTo(x+64,128);h.lineTo(x+128,128);h.lineTo(x+192,40);h.lineTo(x+128,40);h.fill()}
 speckle(h,512,128,2500,['#55564e99','#3d4a3399'],5);
 const[fc,f]=canvas(512,128);f.strokeStyle='#4f802c';f.lineWidth=8;f.beginPath();f.moveTo(0,64);f.lineTo(505,64);f.stroke();
 for(let x=10;x<490;x+=13){const L=60*Math.sin(Math.PI*(x+30)/560);f.lineWidth=7;f.strokeStyle=x%26?'#3f7427':'#5b9432';for(const s of[-1,1]){f.beginPath();f.moveTo(x,64);f.lineTo(x+34,64+s*L);f.stroke()}}
 const[bc,b]=canvas(512,192);b.fillStyle='#3d7a2a';b.beginPath();b.ellipse(256,96,250,88,0,0,7);b.fill();b.strokeStyle='#9cc25a';b.lineWidth=7;b.beginPath();b.moveTo(0,96);b.lineTo(505,96);b.stroke();b.lineWidth=2;for(let x=30;x<480;x+=22)for(const s of[-1,1]){b.beginPath();b.moveTo(x,96);b.lineTo(x+40,96+s*86);b.stroke()}
 const[tc,t]=canvas(256);t.fillStyle='#888';t.fillRect(0,0,256,256);t.strokeStyle='#222';t.lineWidth=8;for(let x=0;x<256;x+=32){t.beginPath();t.moveTo(x,0);t.lineTo(x+18,128);t.lineTo(x,256);t.stroke()}
 const[kc,k]=canvas(128);speckle(k,128,128,9000,['#707070','#909090','#a0a0a0','#606060'],1);
 const[xc,x]=canvas(128);x.fillStyle='#07080a';x.fillRect(0,0,128,128);x.strokeStyle='#2c3037';x.lineWidth=2;for(let j=0;j<12;j++)for(let i=0;i<10;i++){const px=i*14+(j%2)*7,py=j*11;x.beginPath();for(let a=0;a<7;a++)x.lineTo(px+Math.cos(a*1.047)*7,py+Math.sin(a*1.047)*7);x.stroke()}
 const[wc,w]=canvas(128,512);for(let i=0;i<700;i++){w.fillStyle=`rgba(225,242,255,${rnd()*.55})`;w.fillRect(8+rnd()*112,rnd()*512,2+rnd()*4,20+rnd()*90)}
 const[gc,g]=canvas(128);const gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'#fff');gr.addColorStop(.35,'#fff7');gr.addColorStop(1,'#fff0');g.fillStyle=gr;g.fillRect(0,0,128,128);
 const[ac,a]=canvas(512);a.fillStyle='#b9351c';a.fillRect(0,0,512,512);['#f2b318','#148a5a','#1f4fa8','#f4ead2'].forEach((c,i)=>{a.strokeStyle=c;a.lineWidth=14;a.strokeRect(14+i*20,14+i*20,484-i*40,484-i*40)});
 for(let i=0;i<12;i++){a.save();a.translate(256,285);a.rotate(i*Math.PI/6);a.fillStyle=i%2?'#f26b8a':'#f2b318';a.beginPath();a.ellipse(0,-55,18,48,0,0,7);a.fill();a.restore()}
 a.fillStyle='#fff';a.font='bold 44px sans-serif';a.textAlign='center';a.fillText('HORN OK PLEASE',256,160);a.fillText('शुभ यात्रा',256,430);
 const[cc,q]=canvas(256,512);q.fillStyle='#000';q.fillRect(0,0,256,512);for(let y=8;y<500;y+=20)for(let i=8;i<250;i+=22)if(rnd()<.45){q.fillStyle=['#ffd28a','#bcd8ff','#fff2c8'][rnd()*3|0];q.fillRect(i,y,13,9)}
 const[vc,v]=canvas(512,256);const sk=v.createLinearGradient(0,0,0,256);sk.addColorStop(0,'#34435c');sk.addColorStop(1,'#77879a');v.fillStyle=sk;v.fillRect(0,0,512,256);v.fillStyle='#2b3442';v.fillRect(0,100,512,22);for(let i=40;i<512;i+=130){v.fillRect(i,120,24,136)}v.fillStyle='#24352c';v.fillRect(0,215,512,41);
 for(let i=40;i<512;i+=90){v.fillStyle='#ffc277';v.fillRect(i,190,4,4)}v.strokeStyle='#dbe8ff55';for(let i=0;i<450;i++){const px=rnd()*512,py=rnd()*256;v.beginPath();v.moveTo(px,py);v.lineTo(px-3,py+8+rnd()*16);v.stroke()}
 const[sc,s]=canvas(256);s.fillStyle='#3a3528';s.fillRect(0,0,256,256);for(let i=0;i<500;i++){s.fillStyle=`rgba(${60+rnd()*60|0},${50+rnd()*50|0},${35+rnd()*40|0},${.3+rnd()*.5})`;s.fillRect(rnd()*256,rnd()*256,1+rnd()*5,1+rnd()*5)}
 const[bc2,b2]=canvas(256);b2.fillStyle='#5a4326';b2.fillRect(0,0,256,256);for(let i=0;i<400;i++){b2.fillStyle=`rgba(${80+rnd()*60|0},${55+rnd()*45|0},${30+rnd()*30|0},${.25+rnd()*.5})`;b2.fillRect(rnd()*256,rnd()*256,1+rnd()*6,1+rnd()*8)}
 return{road,concrete,ground,rock,shoulder,tarp,hazard:tex(hz),jersey:jersey(),frond:tex(fc),banana:tex(bc),tea:tex(bc2),
  leaves:leafCard(['#1f4a25','#336b2d','#4d8a35','#2a5a2a'],1500,16,7),palm:palmFrond(),bananaFan:bananaFan(),teaBush:teaBush(),scrub:scrubTuft(),
  tread:sobel(tc,2),flake:sobel(kc,.7),mesh:tex(xc),water:tex(wc),waterN1:waterNormal(0,1),waterN2:waterNormal(2.7,1.6),glow:tex(gc),art:tex(ac),city:tex(cc),outside:tex(vc),wood:tex(sc),brick:tex(b2),flagTex:flagTexture()}}
