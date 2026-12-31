import * as THREE from 'three';
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
function canvas(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]}
function tex(c,srgb=true){const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t}
function speckle(g,w,h,n,cols,s){for(let i=0;i<n;i++){g.fillStyle=cols[rnd()*cols.length|0];g.fillRect(rnd()*w,rnd()*h,1+rnd()*s,1+rnd()*s)}}
function sobel(src,k){const w=src.width,h=src.height,d=src.getContext('2d').getImageData(0,0,w,h).data,[c,g]=canvas(w,h),o=g.createImageData(w,h),L=(x,y)=>d[(((y+h)%h)*w+(x+w)%w)*4]/255;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=(L(x+1,y)-L(x-1,y))*2*k,dy=(L(x,y+1)-L(x,y-1))*2*k,l=Math.hypot(dx,dy,1),i=(y*w+x)*4;
  o.data[i]=(-dx/l*.5+.5)*255;o.data[i+1]=(dy/l*.5+.5)*255;o.data[i+2]=(.5/l+.5)*255;o.data[i+3]=255}
 g.putImageData(o,0,0);return tex(c,false)}
function surface(base,cols,n,dot,k){const[c,g]=canvas(512);g.fillStyle=base;g.fillRect(0,0,512,512);speckle(g,512,512,n,cols,dot);return{map:tex(c),normal:sobel(c,k)}}
export function signTexture(lines,bg='#0b6b3a',w=512,h=160,fg='#fff'){const[c,g]=canvas(w,h);g.fillStyle=bg;g.fillRect(0,0,w,h);g.strokeStyle=fg;g.lineWidth=4;g.strokeRect(6,6,w-12,h-12);
 g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';lines.forEach((t,i)=>{g.font=`bold ${Math.floor(h/(lines.length+1))}px sans-serif`;g.fillText(t,w/2,h*(i+1)/(lines.length+1),w-24)});return tex(c)}
function leafCard(cols,n,rx,ry){const[c,g]=canvas(512);for(let i=0;i<n;i++){const a=rnd()*7,r=Math.sqrt(rnd())*225;g.fillStyle=cols[rnd()*cols.length|0];g.beginPath();g.ellipse(256+Math.cos(a)*r,256+Math.sin(a)*r,rx,ry,rnd()*7,0,7);g.fill()}return tex(c)}
export function createTextures(){
 const S=1024,[rc,r]=canvas(S),[oc,o]=canvas(S);
 r.fillStyle='#37393c';r.fillRect(0,0,S,S);
 for(let i=0;i<22;i++){r.fillStyle=['#2b2d30aa','#46484baa','#313336aa'][i%3];r.fillRect(rnd()*S,rnd()*S,60+rnd()*260,40+rnd()*220)}
 speckle(r,S,S,70000,['#292b2e','#45484b','#525558','#242628'],2);
 o.fillStyle='#c4c4c4';o.fillRect(0,0,S,S);
 for(let i=0;i<70;i++){o.fillStyle=`rgba(20,20,20,${.25+rnd()*.45})`;o.beginPath();o.ellipse(rnd()*S,rnd()*S,12+rnd()*55,25+rnd()*130,0,0,7);o.fill()}
 for(const u of [3.05,6.55,10.05])for(const d of [-.8,.8]){const x=(u+d)/12*S,gr=r.createLinearGradient(x-34,0,x+34,0);gr.addColorStop(0,'#0000');gr.addColorStop(.5,'#0006');gr.addColorStop(1,'#0000');r.fillStyle=gr;r.fillRect(x-34,0,68,S);o.fillStyle='#0003';o.fillRect(x-22,0,44,S)}
 r.strokeStyle='#121314';for(let i=0;i<55;i++){let x=rnd()*S,y=rnd()*S;r.lineWidth=1+rnd()*3;r.beginPath();r.moveTo(x,y);for(let j=0;j<7;j++){x+=rnd()*46-23;y+=rnd()*48;r.lineTo(x,y)}r.stroke()}
 const line=(u,col,dash)=>{const x=u/12*S-7;r.fillStyle=col;if(dash)for(let y=0;y<S;y+=S/3)r.fillRect(x,y,14,S/7);else r.fillRect(x,0,14,S);
  for(let i=0;i<600;i++){r.fillStyle='#3a3c3f';r.fillRect(x+rnd()*14,rnd()*S,2+rnd()*4,2+rnd()*7)}};
 line(1.3,'#d6a21f');line(4.8,'#d8d8d2',1);line(8.3,'#d8d8d2',1);line(11.75,'#d6a21f');
 const road={map:tex(rc),normal:sobel(rc,.8),rough:tex(oc,false)};
 const concrete=surface('#908f89',['#7c7b76','#9d9c95','#86857e','#6d7062'],10000,4,1.2),
  ground=surface('#b4b4b4',['#8c8c8c','#d0d0d0','#a0a0a0','#e0e0e0'],16000,5,1.5),
  rock=surface('#8a877c',['#5d5c52','#a39e8c','#6c735a','#c0bcae'],2600,24,2.5),
  tarp=surface('#5a7090',['#4c6282','#6a80a0'],6000,3,1);
 const[hz,h]=canvas(512,128);h.fillStyle='#8f8e87';h.fillRect(0,0,512,128);for(let x=-128;x<512;x+=128){h.fillStyle='#d5a516';h.beginPath();h.moveTo(x,128);h.lineTo(x+64,128);h.lineTo(x+128,40);h.lineTo(x+64,40);h.fill();h.fillStyle='#17181a';h.beginPath();h.moveTo(x+64,128);h.lineTo(x+128,128);h.lineTo(x+192,40);h.lineTo(x+128,40);h.fill()}
 speckle(h,512,128,2500,['#55564e99','#3d4a3399'],5);
 const[fc,f]=canvas(512,128);f.strokeStyle='#4f802c';f.lineWidth=8;f.beginPath();f.moveTo(0,64);f.lineTo(505,64);f.stroke();
 for(let x=10;x<490;x+=13){const L=60*Math.sin(Math.PI*(x+30)/560);f.lineWidth=7;f.strokeStyle=x%26?'#3f7427':'#5b9432';for(const s of [-1,1]){f.beginPath();f.moveTo(x,64);f.lineTo(x+34,64+s*L);f.stroke()}}
 const[bc,b]=canvas(512,192);b.fillStyle='#3d7a2a';b.beginPath();b.ellipse(256,96,250,88,0,0,7);b.fill();b.strokeStyle='#9cc25a';b.lineWidth=7;b.beginPath();b.moveTo(0,96);b.lineTo(505,96);b.stroke();b.lineWidth=2;for(let x=30;x<480;x+=22)for(const s of [-1,1]){b.beginPath();b.moveTo(x,96);b.lineTo(x+40,96+s*86);b.stroke()}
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
 return{road,concrete,ground,rock,tarp,hazard:tex(hz),frond:tex(fc),banana:tex(bc),leaves:leafCard(['#1f4a25','#336b2d','#4d8a35','#2a5a2a'],1500,16,7),tea:leafCard(['#2c6b33','#3f8a3a','#5aa443'],2600,9,5),
  tread:sobel(tc,2),flake:sobel(kc,.7),mesh:tex(xc),water:tex(wc),glow:tex(gc),art:tex(ac),city:tex(cc),outside:tex(vc)}}