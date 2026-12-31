import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {CARS,STYLES,PAINTS,RIMS,TINTS} from './config.js';
import {signTexture} from './textures.js';
let T,M;
const std=(color,roughness=.6,metalness=0,o={})=>new THREE.MeshStandardNodeMaterial({color,roughness,metalness,...o});
const glow=(c,i=2)=>new THREE.MeshStandardNodeMaterial({color:0x111111,emissive:c,emissiveIntensity:i});
export function initVehicleMaterials(t){T=t;M={
 tyre:std(0x0b0b0c,.85,0,{normalMap:t.tread}),black:std(0x0a0b0d,.55,.2),carbon:std(0x17181b,.3,.6,{normalMap:t.flake}),alu:std(0xc0c4ca,.22,1),grille:std(0xffffff,.5,.5,{map:t.mesh}),
 glass:new THREE.MeshPhysicalNodeMaterial({color:0x0a1118,roughness:.03,metalness:.5,transparent:true,opacity:.66,clearcoat:1,side:THREE.DoubleSide,depthWrite:false}),
 red:glow(0xff0a10,1.6),amber:glow(0xff9500,2.5),lamp:glow(0xfff2d8,2.5),blue:glow(0x1466ff,3),caliper:std(0xc4161c,.4,.4),
 busRed:std(0xa8191d,.45,.3),cream:std(0xe9dfc0,.5),white:std(0xdadcdc,.35,.4),navy:std(0x121a2c,.35,.5),
 tarp:std(0x8a7a52,.85,0,{map:t.tarp.map,normalMap:t.tarp.normal}),art:std(0xffffff,.6,0,{map:t.art}),cab:std(0xd0701a,.45,.3),cloth:std(0x233044,.9),
 traffic:[0xe2e2df,0x8e1a20,0x2b4670,0x6f767c].map(c=>std(c,.3,.55))}}
function mesh(p,geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=!mat.transparent;p.add(m);return m}
const box=(p,w,h,d,mat,x,y,z,rad=.03,rx=0)=>mesh(p,new RoundedBoxGeometry(w,h,d,2,Math.min(rad,w/2.1,h/2.1,d/2.1)),mat,x,y,z,rx);
const cyl=(p,r,len,mat,x,y,z,rx=0,ry=0,rz=0,seg=16)=>mesh(p,new THREE.CylinderGeometry(r,r,len,seg),mat,x,y,z,rx,ry,rz);
const tube=(p,pts,r,mat)=>mesh(p,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(a=>new THREE.Vector3(...a))),18,r,6),mat);
const cr=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
function sample(k,z){let i=0;while(i<k.length-2&&z>k[i+1][0])i++;const a=k[Math.max(0,i-1)],b=k[i],c=k[i+1],d=k[Math.min(k.length-1,i+2)],t=Math.max(0,Math.min(1,(z-b[0])/(c[0]-b[0])));
 return[cr(a[1],b[1],c[1],d[1],t),Math.min(cr(a[2],b[2],c[2],d[2],t),Math.max(b[2],c[2])+.015)]}
function loft(keys,yb,tuck=.12,n=72,seg=32){const pos=[],uv=[],idx=[],z0=keys[0][0],z1=keys[keys.length-1][0],ring=seg+1;
 for(let i=0;i<=n;i++){const z=z0+(z1-z0)*i/n,[w,yt]=sample(keys,z),b=Math.min(yb(z),yt-.04),mid=(yt+b)/2,h=(yt-b)/2;
  for(let j=0;j<=seg;j++){const a=j/seg*Math.PI*2,c=Math.cos(a),s=Math.sin(a);pos.push(w*Math.sign(c)*Math.abs(c)**.36*(1-tuck*Math.max(0,s)),mid+h*Math.sign(s)*Math.abs(s)**.42,z);uv.push(j/seg*6,i/n*8)}}
 for(let i=0;i<n;i++)for(let j=0;j<seg;j++){const a=i*ring+j,b=a+1,c=a+ring,d=c+1;idx.push(a,b,c,b,d,c)}
 for(const [row,front] of [[0,true],[n,false]]){const z=front?z0:z1,[,yt]=sample(keys,z),ci=pos.length/3;pos.push(0,(yt+Math.min(yb(z),yt-.04))/2,z);uv.push(.5,.5);
  for(let j=0;j<seg;j++){const a=row*ring+j;if(front)idx.push(ci,a+1,a);else idx.push(ci,a,a+1)}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g}
function ribbon(keys,x,w,z0,z1){const g=new THREE.PlaneGeometry(w,1,1,20);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const z=z0+(z1-z0)*(.5-p.getY(i));p.setXYZ(i,x+p.getX(i),sample(keys,z)[1]+.012,z)}g.computeVertexNormals();return g}
function bake(group){const by=new Map();for(const m of [...group.children]){if(!m.isMesh||m.userData.keep)continue;m.updateMatrix();let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);
  if(!by.has(m.material))by.set(m.material,[]);by.get(m.material).push(g);group.remove(m);m.geometry.dispose()}
 for(const [mat,list] of by){const m=new THREE.Mesh(mergeGeometries(list),mat);m.castShadow=!mat.transparent;group.add(m);list.forEach(g=>g.dispose())}}
function wheel(r,w,rim,spokes){const g=new THREE.Group(),prof=[[r*.66,-w/2],[r*.93,-w/2],[r,-w*.32],[r,w*.32],[r*.93,w/2],[r*.66,w/2]].map(p=>new THREE.Vector2(...p));
 mesh(g,new THREE.LatheGeometry(prof,32),M.tyre,0,0,0,0,0,Math.PI/2);mesh(g,new THREE.CylinderGeometry(r*.66,r*.66,w*.8,28,1,true),rim,0,0,0,0,0,Math.PI/2);
 for(const s of [-1,1]){mesh(g,new THREE.TorusGeometry(r*.65,.022,6,32),rim,s*w*.45,0,0,0,Math.PI/2);cyl(g,r*.14,.06,rim,s*w*.43,0,0,0,0,Math.PI/2);
  for(let i=0;i<spokes;i++){const a=i*Math.PI*2/spokes;mesh(g,new THREE.BoxGeometry(.035,r*.55,.04),rim,s*w*.42,Math.cos(a)*r*.37,Math.sin(a)*r*.37,a+(i%2?.1:-.1))}}
 bake(g);return g}

export function createPlayerCar(index,cfg,detail){
 const car=CARS[index],has=k=>car.extra.includes(k),[len,hw,base,nose,hood,belt,tail,roof,cowl,rf,rr,ce,r]=STYLES[car.style];
 const root=new THREE.Group(),chassis=new THREE.Group(),ext=new THREE.Group();root.add(chassis);chassis.add(ext);
 const axF=-len*.3,axR=len*.3,front=-len/2,back=len/2,fender=Math.max(hood-.05,r*2.22+.04),haunch=Math.max(belt+.02,r*2.22+.06);
 const body=[[front,hw*.74,nose],[front+.25,hw*.93,nose+.09],[axF,hw,fender],[cowl,hw*.94,hood+.02],[.5,hw*.96,belt],[axR,hw*1.01,haunch],[back-.2,hw*.94,tail],[back,hw*.82,tail-.12]];
 const cab=[[cowl,hw*.84,hood],[rf,hw*.76,roof],[rr,hw*.75,roof],[ce,hw*.78,belt]];
 const color=cfg.paint<0?car.color:PAINTS[cfg.paint][1];
 const matte=car.style==='offroad'&&cfg.paint<0;
 const paint=new THREE.MeshPhysicalNodeMaterial({color,metalness:matte?.35:.72,roughness:matte?.65:.3,clearcoat:matte?0:1,clearcoatRoughness:.07,normalMap:T.flake,normalScale:new THREE.Vector2(.06,.06)});
 const rimIdx=cfg.rim<0?(car.rim??0):cfg.rim,rim=std(RIMS[rimIdx][1],rimIdx===1?.65:.25,.95);
 const brake=glow(0xff0610,.5),reverse=glow(0xffffff,0),head=glow(TINTS[cfg.tint][1],3),disc=std(0x777b80,.4,.8,{emissive:0xff4a00,emissiveIntensity:0}),indL=glow(0xff9500,0),indR=glow(0xff9500,0);
 const yb=z=>{let y=base;for(const a of [axF,axR]){const d=Math.abs(z-a),R=r*1.22;if(d<R)y=Math.max(y,r+Math.sqrt(R*R-d*d))}return y};
 mesh(ext,loft(body,yb,.1),paint);mesh(ext,loft(cab,()=>Math.min(hood,belt)-.15,.22,40,24),M.glass);
 mesh(ext,loft([[rf-.04,hw*.58,roof],[(rf+rr)/2,hw*.6,roof+.035],[rr+.04,hw*.57,roof]],()=>roof-.07,.08,20,20),has('blackroof')?M.carbon:paint);
 const round=car.style==='offroad'||car.style==='muscle';
 for(const s of [-1,1]){
  tube(ext,[[s*hw*.8,hood,cowl],[s*hw*.6,roof,rf]],.04,has('blackroof')?M.black:paint);tube(ext,[[s*hw*.59,roof,rr],[s*hw*.75,belt,ce]],.06,paint);
  const zb=(rf+rr)/2;tube(ext,[[s*hw*.88,belt-.04,zb],[s*hw*.61,roof,zb]],.035,M.black);
  tube(ext,[[s*hw*.93,belt,cowl+.1],[s*hw*.94,belt+.02,ce-.15]],.014,has('chrome')?M.alu:M.black);
  for(const z of [axF,axR]){mesh(ext,new THREE.TorusGeometry(r*1.22,has('big')||car.style==='offroad'?.085:.045,6,24,Math.PI),M.carbon,s*(hw-.04),r,z,0,Math.PI/2);box(ext,.3,r*1.6,r*2.3,M.black,s*(hw-.52),r+.05,z,.1)}
  box(ext,.12,.13,len*.6-r*2.5,M.carbon,s*(hw-.05),base+.06,0);
  for(const z of [cowl+.15,.45,1.15])box(ext,.008,belt-base-.25,.012,M.black,s*(sample(body,z)[0]+.002),(belt+base)/2,z,.003);
  box(ext,.14,.028,.04,M.alu,s*(sample(body,.2)[0]),belt-.16,.25,.008);box(ext,.14,.028,.04,M.alu,s*(sample(body,.95)[0]),belt-.14,.95,.008);
  box(ext,.24,.13,.15,paint,s*(hw+.11),hood+.12,cowl+.28,.06);box(ext,.17,.035,.05,M.black,s*(hw-.01),hood+.08,cowl+.3);
  const hx=s*hw*.56,hy=nose-.02;
  if(round){cyl(ext,.1,.08,head,hx,hy,front,Math.PI/2);mesh(ext,new THREE.TorusGeometry(.115,.018,6,20),M.alu,hx,hy,front-.04)}
  else{box(ext,.34,.075,.1,head,hx,hy,front+.01,.035,0);box(ext,.28,.018,.04,M.lamp,hx,hy-.065,front-.02,.005)}
  box(ext,.08,.06,.08,s<0?indL:indR,s*hw*.72,hy-.02,front+.04,.02);
  box(ext,.09,.08,.07,s<0?indL:indR,s*hw*.72,tail-.2,back,.02);box(ext,.14,.05,.04,reverse,s*hw*.4,tail-.38,back+.01,.01);
  if(car.sound!=='ev')for(const px of car.sound==='v10'||car.sound==='v8'?[.34,.52]:[.48]){cyl(ext,.075,.2,M.alu,s*px,base+.15,back-.02,Math.PI/2);cyl(ext,.055,.21,M.black,s*px,base+.15,back-.015,Math.PI/2)}
  if(has('rails')){tube(ext,[[s*hw*.55,roof,rf],[s*hw*.55,roof+.13,rf+.25],[s*hw*.55,roof+.13,rr-.25],[s*hw*.55,roof,rr]],.028,M.black)}}
 box(ext,hw*1.3,.05,.04,brake,0,tail-.18,back+.015,.015);box(ext,hw*.28,.025,.03,brake,0,roof-.02,rr+.06,.008);
 const gh=Math.max(.14,nose-base-.18);
 mesh(ext,new THREE.PlaneGeometry(hw*.72,gh),M.grille,0,base+.09+gh/2,front-.012,0,Math.PI);
 if(has('chrome'))for(let i=-4;i<=4;i++)box(ext,.018,gh,.025,M.alu,i*hw*.08,base+.09+gh/2,front-.025,.004);
 box(ext,hw*1.55,.045,.32,M.carbon,0,base+.02,front+.17,.015);box(ext,hw*1.4,.15,.28,M.carbon,0,base+.09,back-.14,.04);
 for(let i=-2;i<=2;i++)box(ext,.022,.14,.34,M.black,i*.19,base+.04,back-.09,.005);
 for(const x of [-hw*.5,hw*.5])tube(ext,[[x*.9,sample(body,front+.3)[1]+.006,front+.3],[x,sample(body,cowl-.3)[1]+.008,cowl-.3],[x*1.1,hood+.012,cowl]],.006,M.black);
 if(has('carbonhood'))mesh(ext,ribbon(body,0,hw*.95,front+.3,cowl-.05),M.carbon);
 if(has('stripes'))for(const x of [-.2,.2]){mesh(ext,ribbon(body,x,.19,front+.03,cowl),M.black);mesh(ext,ribbon(body,x,.19,ce,back-.02),M.black);box(ext,.19,.008,rr-rf,M.black,x,roof+.046,(rf+rr)/2,.002)}
 if(has('lightbar')){box(ext,hw*1.2,.09,.13,M.black,0,roof+.15,rf+.15);for(let i=-3;i<=3;i++)box(ext,.12,.06,.03,head,i*.16,roof+.15,rf+.08,.008)}
 if(has('box'))box(ext,.85,.24,1.6,M.carbon,0,roof+.27,(rf+rr)/2+.1,.12);
 if(cfg.spoiler){const fast=rr>1.1,sz=fast?rr+.12:back-.22,deck=fast?roof:sample(body,back-.22)[1],h=has('swan')||has('big')?.32:has('wing')?.22:.045;
  box(ext,hw*(h>.1?1.75:1.45),.035,h>.1?.32:.18,M.carbon,0,deck+h,sz,.012,-.07);
  if(h>.1)for(const x of [-.55,.55]){box(ext,.045,h,.13,M.carbon,x,deck+h/2,sz-.04);box(ext,.03,.16,.36,M.carbon,x*1.57,deck+h-.02,sz)}}
 const plate=new THREE.MeshBasicNodeMaterial({map:signTexture([`${cfg.prefix} 00 HR 0001`],'#e8e8e8',256,64,'#111')});
 for(const [z,ry] of [[back+.045,0],[front-.04,Math.PI]]){const m=mesh(ext,new THREE.PlaneGeometry(.52,.13),plate,0,base+.28,z,0,ry);m.userData.keep=true}
 const lift=roof-1.46;
 if(detail){box(ext,hw*1.3,.1,.28,M.black,0,.86+lift,cowl+.4,.04);mesh(ext,new THREE.TorusGeometry(.16,.024,8,24),M.black,.38,.92+lift,cowl+.65,-.35);for(const x of [-.38,.38])box(ext,.46,.55,.15,M.black,x,.82+lift,.5,.07,-.18)}
 bake(ext);
 const blades=[],slope=Math.atan2(rf-cowl,roof-hood),base2=new THREE.Group();base2.position.set(0,hood+.035,cowl-.02);base2.rotation.x=slope;ext.add(base2);
 for(const x of [-hw*.55,hw*.12]){const p=new THREE.Group();p.position.x=x;box(p,.52,.02,.018,M.black,.26,0,.02,.006);base2.add(p);p.rotation.z=.06;blades.push(p)}
 const wheels=[];
 for(const z of [axF,axR])for(const s of [-1,1]){const pivot=new THREE.Group(),wide=car.style==='offroad'?.38:z>0&&car.price>13000?.34:.27,spin=wheel(r,wide,rim,car.rim===2?16:has('chrome')?20:10);
  pivot.position.set(s*(hw-.16),r,z);pivot.add(spin);mesh(pivot,new THREE.CylinderGeometry(r*.5,r*.5,.04,24),disc,s*.02,0,0,0,0,Math.PI/2);box(pivot,.09,.13,.2,M.caliper,s*.04,r*.3,.1);root.add(pivot);wheels.push({pivot,spin,front:z<0,y:r,side:s})}
 const flames=[];
 for(const x of [-.43,.43]){const g=new THREE.ConeGeometry(.09,1.1,10,1,true);g.rotateX(Math.PI/2);g.translate(0,0,.55);const f=mesh(chassis,g,new THREE.MeshBasicNodeMaterial({color:0x2a86ff,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),x,base+.15,back+.08);f.castShadow=false;f.visible=false;flames.push(f)}
 const out={index,root,chassis,exterior:ext,wheels,blades,brake,reverse,head,disc,indL,indR,flames,lift,front,back,cockpit:null,own:[paint,rim,brake,reverse,head,disc,indL,indR,plate]};
 if(detail)out.cockpit=buildCockpit(chassis,paint,lift);
 return out}
function buildCockpit(chassis,paint,lift){const k=new THREE.Group();k.position.y=lift;k.visible=false;chassis.add(k);
 const dash=std(0x15171b,.75,0,{normalMap:T.flake}),trim=std(0x8a9096,.3,.8);
 box(k,1.95,.26,.42,dash,0,.8,-.72,.1);box(k,1.95,.025,.04,trim,0,.86,-.5);box(k,1.7,.06,1.2,paint,0,.8,-1.6,.02,.05);
 for(const s of [-1,1]){tube(k,[[s*.98,.9,-1],[s*.78,1.66,-.62]],.05,dash);box(k,.1,.42,1.5,dash,s*.96,.66,.1,.04)}
 box(k,1.65,.09,.5,dash,0,1.68,-.45);box(k,.56,.08,.14,dash,.38,1.04,-.62).userData.keep=true;
 for(const x of [-.62,.02,.8]){const v=mesh(k,new THREE.TorusGeometry(.055,.012,6,18),trim,x,.83,-.5);v.userData.keep=true}
 const keep=m=>(m.userData.keep=true,m);
 const screen=(w,h,pw,ph,x,y,z)=>{const c=document.createElement('canvas');c.width=pw;c.height=ph;const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;keep(mesh(k,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicNodeMaterial({map:tx,}),x,y,z,-.14));return{g:c.getContext('2d'),tx}};
 const cluster=screen(.4,.14,512,180,.38,.95,-.5),nav=screen(.3,.17,256,144,-.1,.93,-.49);
 const col=new THREE.Group();col.position.set(.38,.82,-.3);col.rotation.x=-.32;k.add(col);const wh=new THREE.Group();col.add(wh);
 mesh(wh,new THREE.TorusGeometry(.175,.023,10,40),M.black);box(wh,.33,.035,.025,trim,0,0,0,.01);box(wh,.035,.17,.025,trim,0,-.08,0,.01);cyl(wh,.058,.045,dash,0,0,.01,Math.PI/2);
 const glass=new THREE.Group();glass.position.set(0,1.27,-.85);glass.rotation.x=.45;k.add(glass);
 const dc=document.createElement('canvas');dc.width=512;dc.height=184;const dtex=new THREE.CanvasTexture(dc);
 const pane=mesh(glass,new THREE.PlaneGeometry(2,.72),new THREE.MeshBasicNodeMaterial({map:dtex,transparent:true,depthWrite:false,opacity:.85}));pane.castShadow=false;pane.renderOrder=5;
 const wipers=[-.55,.25].map(x=>{const p=new THREE.Group();p.position.set(x,-.34,.012);p.rotation.z=.04;box(p,.62,.016,.012,M.black,.31,0,0,.004);glass.add(p);return p});
 const mirrors=[[0,1.5,-.6,.34,.1,0],[1.05,1.04,-.74,.22,.13,-.25],[-1.05,1.04,-.74,.22,.13,.25]].map(([x,y,z,w,h,ry])=>{keep(box(k,w+.03,h+.03,.02,dash,x,y,z-.025));return keep(mesh(k,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicNodeMaterial({color:0x2a3a4c}),x,y,z,0,ry))});
 bake(k);return{group:k,wheel:wh,cluster,nav,wipers,mirrors,drops:{g:dc.getContext('2d'),tx:dtex,prev:.04}}}
export function disposeCar(c){c.root.removeFromParent();c.root.traverse(o=>{if(o.isMesh)o.geometry.dispose()});for(const m of c.own){if(m.map&&m.map.isCanvasTexture)m.map.dispose();m.dispose()}}

const protos={};
function lamps(g,hw,f,k,y){for(const s of [-1,1]){box(g,.22,.12,.06,M.lamp,s*hw*.7,y,f);box(g,.18,.16,.06,M.red,s*hw*.75,y,k)}}
function addWheels(g,hw,r,zs){for(const z of zs)for(const s of [-1,1]){const w=wheel(r,.3,M.alu,6);for(const m of [...w.children]){m.position.set(s*(hw-.17),r,z);g.add(m)}}}
function prototype(type,v){const g=new THREE.Group();let len,wid;
 if(type==='bus'){len=10.5;wid=2.6;box(g,2.6,2.3,10.4,M.busRed,0,1.85,0,.25);box(g,2.63,.3,10.2,M.cream,0,1.55,0);box(g,2.62,.18,10.2,M.cream,0,2.82,0);
  for(let z=-4.4;z<4.5;z+=1.1)box(g,2.64,.72,.85,M.glass,0,2.28,z);box(g,2.3,.9,.05,M.glass,0,2.25,-5.22);box(g,1.9,.65,.05,M.glass,0,2.35,5.22);
  for(const x of [-.95,-.6])cyl(g,.03,2.2,M.alu,x,1.9,5.3);for(let y=.9;y<3;y+=.3)cyl(g,.022,.35,M.alu,-.775,y,5.3,0,0,Math.PI/2);
  for(const x of [-1,1])box(g,.06,.2,5,M.black,x,3.15,1);for(let z=-1.4;z<3.6;z+=.7)box(g,2,.05,.06,M.black,0,3.25,z);lamps(g,1.3,-5.23,5.23,1.15);addWheels(g,1.3,.5,[-3.5,3.3])}
 else if(type==='truck'){len=9;wid=2.6;box(g,2.5,2.1,2.1,M.cab,0,1.9,-3.4,.55);box(g,2.2,.7,.05,M.glass,0,2.35,-4.46);box(g,2.6,.35,6.6,M.black,0,.95,.9);
  box(g,2.55,1,6.4,M.cab,0,1.6,1,.08);box(g,2.6,1.25,6.3,M.tarp,0,2.65,1,.5);mesh(g,new THREE.PlaneGeometry(2.45,1.15),M.art,0,1.6,4.22);
  for(let x=-1;x<=1;x+=.5){box(g,.12,.09,.09,M.amber,x,3.3,4.15);box(g,.12,.09,.09,M.amber,x,3.02,-4)}
  for(const s of [-1,1])box(g,.55,.55,.05,M.black,s*.85,.45,4.15);lamps(g,1.3,-4.48,4.27,1.05);addWheels(g,1.3,.52,[-3.3,1.9,3.2])}
 else if(type==='bike'){len=2;wid=.75;for(const z of [-.7,.7])mesh(g,new THREE.TorusGeometry(.3,.07,8,20),M.tyre,0,.36,z,0,Math.PI/2);
  box(g,.26,.28,1,M.traffic[v%4],0,.65,0,.1);box(g,.24,.1,.6,M.black,0,.83,.25);box(g,.44,.65,.3,M.cloth,0,1.22,.12,.12,-.35);mesh(g,new THREE.SphereGeometry(.16,14,10),M.black,0,1.68,-.08);
  for(const s of [-1,1]){tube(g,[[s*.2,1.4,0],[s*.3,1.15,-.3],[s*.28,1,-.55]],.05,M.cloth);tube(g,[[s*.13,.95,.25],[s*.22,.85,-.15],[s*.22,.4,-.1]],.07,M.cloth)}
  box(g,.12,.1,.05,M.red,0,.75,.72);box(g,.16,.14,.08,M.lamp,0,.92,-.62)}
 else{const police=type==='police',st=STYLES[police?'suv':type],[L,hw,base,nose,hood,belt,tail,roof,cowl,rf,rr,ce,r]=st;len=L;wid=hw*2;const paint=police?M.navy:M.traffic[v%4],ax=[-L*.3,L*.3];
  const body=[[-L/2,hw*.75,nose],[-L/2+.3,hw*.93,nose+.1],[-L*.3,hw,Math.max(hood,r*2.25)],[cowl,hw*.95,hood],[.5,hw*.96,belt],[L*.3,hw,Math.max(belt,r*2.25)],[L/2,hw*.85,tail]];
  const yb=z=>{let y=base;for(const a of ax){const d=Math.abs(z-a),R=r*1.2;if(d<R)y=Math.max(y,r+Math.sqrt(R*R-d*d))}return y};
  mesh(g,loft(body,yb,.1,32,16),paint);mesh(g,loft([[cowl,hw*.84,hood],[rf,hw*.76,roof],[rr,hw*.75,roof],[ce,hw*.78,belt]],()=>hood-.15,.22,18,16),M.glass);
  box(g,hw*1.2,.08,rr-rf,police?M.white:paint,0,roof,(rf+rr)/2);lamps(g,hw,-L/2,L/2+.01,nose-.05);addWheels(g,hw,r,ax);
  if(police){for(const s of [-1,1]){box(g,.03,.4,1.8,M.white,s*(hw+.01),.85,.1,.01);box(g,.08,.45,.08,M.black,s*.5,.7,-L/2-.12)}box(g,1.4,.08,.08,M.black,0,.95,-L/2-.13);box(g,1.4,.08,.08,M.black,0,.65,-L/2-.13)}}
 bake(g);return{g,len,wid,roof:type==='police'?STYLES.suv[7]:2}}
export function createTraffic(type,v){const key=type+v%4,p=protos[key]||(protos[key]=prototype(type,v)),root=p.g.clone();
 const inds=[-1,1].map(s=>{const i=new THREE.Group();for(const z of [-p.len/2,p.len/2])mesh(i,new THREE.SphereGeometry(.1,8,6),M.amber,s*p.wid*.46,type==='bike'?.85:1.2,z);i.visible=false;root.add(i);return i});
 const bars=type==='police'?[M.red,M.blue].map((m,i)=>mesh(root,new THREE.BoxGeometry(.55,.14,.3),m,i?.32:-.32,p.roof+.14,.2)):null;
 return{root,len:p.len,wid:p.wid,inds,bars}}