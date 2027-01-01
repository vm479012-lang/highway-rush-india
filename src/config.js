export const CLIMATES={
 monsoon:{name:'Monsoon Night',top:0x0a1024,hor:0x46516c,fog:0x2b3449,dens:.0058,sun:0x97a9e8,sunI:.6,sunY:30,hemi:.75,exp:1.12,rain:1,wet:1,lamp:1},
 golden:{name:'Golden Hour',top:0x3d699f,hor:0xffbd78,fog:0xd6a880,dens:.0026,sun:0xffa94f,sunI:3,sunY:13,hemi:1,exp:1,rain:0,wet:0,lamp:0},
 fog:{name:'Morning Fog',top:0x93abb0,hor:0xc8d6d4,fog:0xb1c2c2,dens:.0105,sun:0xe6eff2,sunI:1.2,sunY:25,hemi:1.35,exp:.95,rain:0,wet:.5,lamp:.35},
 clear:{name:'Clear Day',top:0x2f6fc4,hor:0xbcd8ef,fog:0xbdd2e4,dens:.0017,sun:0xfff1d8,sunI:2.8,sunY:40,hemi:1.2,exp:.95,rain:0,wet:0,lamp:0},
 midnight:{name:'Midnight Wet',top:0x02040b,hor:0x141b31,fog:0x0b1020,dens:.0052,sun:0x6075b8,sunI:.4,sunY:30,hemi:.5,exp:1.18,rain:0,wet:1,lamp:1}
};
export const AUTO_ORDER=['golden','monsoon','fog','clear'];
export const GFX={
 low:{dpr:.85,shadow:512,bloom:false,rain:700,traffic:18,trees:.45,mirror:false},
 medium:{dpr:1.25,shadow:1024,bloom:false,rain:1400,traffic:26,trees:.7,mirror:true},
 high:{dpr:1.5,shadow:2048,bloom:true,rain:2400,traffic:32,trees:.85,mirror:true},
 ultra:{dpr:2,shadow:2048,bloom:true,rain:3600,traffic:40,trees:1,mirror:true}
};
export const MODES={rush:['Highway Rush','Endless traffic, tolls and cameras','mode-highway-rush'],time:['Time Attack','Beat the clock through checkpoints','mode-time-attack'],free:['Free Drive','Cruise with live Auto Climate','mode-free-drive'],chase:['Police Chase','Shake off the patrol SUVs','mode-police-chase']};
const B=(file,name,tag,cond,o)=>({file,name,tag,cond,a1:30,a2:9,ground:0x3f5c34,shoulder:0x8a8880,drop:-.3,veg:'leaf',...o});
export const BIOMES=[
 B('01-mumbai-pune','Mumbai–Pune Ghat','Ghat Viaduct','Weathered tarmac',{a1:34,a2:11,drop:-22,viaduct:1,cliff:1,falls:1,tunnel:1,peaks:1}),
 B('02-chennai-bengaluru','Chennai–Bengaluru NH48','Granite Plains','Sun-baked, dusty',{a1:9,a2:0,ground:0x8a7448,shoulder:0xa6583a,veg:'palm',boulders:1,dhaba:1}),
 B('03-coastal-highway','Konkan Coast','Ocean Cliff Road','Drifted sand',{ground:0x76804a,shoulder:0xc9ad7a,veg:'palm',sea:1,drop:-7,cliff:1}),
 B('04-himalayan-pass','Himalayan Pass','High Altitude','Patched, gravel',{a1:40,a2:14,ground:0x6f675a,shoulder:0x8d8171,drop:-18,veg:'rock',cliff:1,peaks:1,snow:1,flags:1,tunnel:1}),
 B('05-thar-desert','Thar Desert','Dune Highway','Windblown sand',{a1:3,a2:0,ground:0xc99b5c,shoulder:0xc7a066,veg:'scrub',dunes:1}),
 B('06-urban-expressway','Urban Night','City Flyovers','Oil-stained',{a1:18,ground:0x25272c,shoulder:0x55565a,veg:'none',city:1,drop:-10,viaduct:1}),
 B('07-kerala-monsoon','Kerala Backwaters','Monsoon Backwaters','Flooded, leaf-strewn',{ground:0x2f5a2c,shoulder:0x6d4a34,veg:'palm',banana:1,backwater:1,walls:1,leaves:1}),
 B('08-tea-estate-ghat','Misty Tea Ghat','Tea Terraces','Damp curves',{a1:38,a2:16,ground:0x2f6436,shoulder:0x70503a,drop:-12,tea:1,leaves:1,tunnel:1,peaks:1,mist:1.5}),
 B('09-countryside-nh','Countryside NH','Banyan Country','Worn 4-lane',{a1:14,ground:0x6f7f34,shoulder:0xa35a37,veg:'banyan',fields:1,dhaba:1}),
 B('10-sea-link','Coastal Sea-Link','Sea Bridge','Expansion joints',{a1:12,a2:0,veg:'none',sea:1,both:1,drop:-20,viaduct:1,cables:1})
];
export const PAINTS=[['Pearl White',0xecebe6],['Deep Sapphire',0x0c2b80],['Crimson',0x8c0716],['Electric Cyan',0x0b9fc4],['Emerald',0x0b6b42],['Burnt Orange',0xc4500f]];
export const RIMS=[['Machined Silver',0xc9ced4],['Matte Graphite',0x303338],['Satin Bronze',0x8c6b3c]];
export const TINTS=[['Warm Halogen',0xffd9a0],['Crisp LED',0xdfeaff],['Yellow Fog',0xffd23a]];
export const PREFIXES=['MH','TN','KA','AP','DL','KL'];
export const UPGRADES={engine:['Engine',.06],brakes:['Brakes',.04],tyres:['Wet-Grip Tyres',.06],nitro:['Nitro',.25]};
/* len,halfWidth,base,nose,hood,belt,tail,roof,cowl,roofFront,roofRear,cabEnd,wheelR */
export const STYLES={
 hatch:[4.1,.92,.22,.66,.94,1.02,1,1.48,-.95,-.2,1.2,1.85,.33],sedan:[4.75,.95,.22,.66,.92,1,.98,1.44,-.95,-.15,.85,1.75,.34],
 suv:[4.6,1,.34,.9,1.14,1.22,1.2,1.8,-1,-.35,1.6,2.1,.39],super:[4.55,1.01,.15,.42,.76,.86,.88,1.17,-1.1,-.15,.5,1.5,.34],
 hyper:[4.65,1.02,.13,.34,.72,.84,.8,1.14,-1.25,-.2,.45,1.75,.35],gt:[4.8,.99,.18,.62,.88,.94,.9,1.3,-.55,.2,.85,1.9,.36],
 offroad:[4.5,1.01,.45,1.05,1.24,1.26,1.25,1.98,-1,-.85,2,2.1,.43],cross:[4.45,.96,.36,.82,1.08,1.14,1.15,1.66,-.95,-.25,1.35,2,.37],
 track:[4.45,.98,.15,.5,.74,.94,.86,1.28,-.9,-.2,.45,1.85,.34],flag:[5.2,.98,.23,.74,.98,1.04,1.02,1.5,-1.05,-.25,1.05,1.9,.36],
 muscle:[4.9,1.02,.24,.78,.92,.98,.98,1.36,-.5,.1,.9,1.7,.35],wagon:[4.85,.97,.2,.66,.92,1.02,1,1.46,-.95,-.2,1.75,2.25,.35],
 coupe:[4.6,.97,.17,.55,.84,.96,1,1.3,-.8,0,.5,2,.35],rally:[4.55,1,.2,.66,.92,1,1.02,1.45,-.9,-.15,.85,1.65,.34]};
const C=(name,cls,style,color,price,top,engine,mass,mu,bias,sound,extra='',rim)=>({name,cls,style,color,price,top,engine,mass,mu,bias,sound,extra,rim});
export const CARS=[
 C('Apex RS Hot Hatch','Hatch','hatch',0xecebe6,0,225,8800,1240,1.14,.6,'i4','blackroof lip'),
 C('Vayu M-Sport Sedan','Sedan','sedan',0x0c2b80,0,250,10300,1560,1.18,.54,'i4','lip'),
 C('Shakti Urban SUV','SUV','suv',0x4a5057,0,222,11200,2080,1.08,.55,'i4','rails'),
 C('Agni V10 Supercar','Supercar','super',0x8c0716,0,312,15600,1460,1.32,.44,'v10','wing'),
 C('Vidyut Hyper EV','Hypercar EV','hyper',0x0b9fc4,30000,350,15000,1900,1.36,.48,'ev','wing carbonhood'),
 C('Malabar GT Coupe','Grand Tourer','gt',0x0b6b42,14000,295,13200,1720,1.22,.5,'v8','lip',2),
 C('Sahyadri 4x4 Overland','Off-Road','offroad',0x49523a,10000,190,11800,2300,1.05,.54,'v8','lightbar rails'),
 C('Deccan Trail Crossover','Crossover','cross',0x9a5a2e,6000,215,9600,1500,1.12,.58,'i4','rails'),
 C('Garuda GT Track Coupe','Track','track',0xf2c200,22000,305,13800,1430,1.36,.4,'flat','swan carbonhood'),
 C('Maharaja Flagship','Luxury V8','flag',0x07080c,16000,260,12600,2150,1.14,.52,'v8','chrome'),
 C('Toofan Classic Muscle','Muscle','muscle',0xc4500f,12000,255,14000,1750,1.08,.54,'v8','stripes lip'),
 C('Narmada RS Wagon','Estate','wagon',0xb9bec4,15000,280,13400,1950,1.22,.55,'v8','rails box'),
 C('Konkan Midnight Coupe','Sports','coupe',0x8a9098,18000,285,12800,1520,1.24,.5,'flat','lip'),
 C('Indus Rally Turbo','Rally AWD','rally',0x0c49c9,20000,270,12400,1450,1.3,.57,'flat','big',2)
];
export function tuned(i,up){const c=CARS[i],s=STYLES[c.style],tall=s[7]>1.6;return{...c,len:s[0],hw:s[1],wr:s[12],roofY:s[7],wb:s[0]*.6,
 engine:c.engine*(1+UPGRADES.engine[1]*up.engine),brakeDecel:(tall?18.3:19)+(c.mu-1.2)*3,brakeMul:1+UPGRADES.brakes[1]*up.brakes,wetBonus:UPGRADES.tyres[1]*up.tyres,nitroCap:1+UPGRADES.nitro[1]*up.nitro,
 steerLo:.47,steerHi:tall?.11:.13,cf:tall?5.2:6.2,cr:tall?5.6:6.5,nitro:1.42,cg:tall?.72:.46,drag:tall?.42:.31,roll:18,final:3.6,idle:900,
 red:{i4:7000,v8:6400,v10:8500,flat:8800,ev:12000}[c.sound],gears:c.sound==='ev'?[1.6]:[3.5,2.25,1.57,1.2,.95,.78],burn:tall?1.1:.95}}
export const REWARDS=[500,700,900,1200,1500,2000,4000];
export const MISSIONS=[['toll','Pass 2 clean FASTag lanes',2,900],['combo','Chain a 4× near-miss',4,1200],['camera','Hit 220 km/h past a camera',1,1500],['pass','Overtake 25 vehicles',25,1000],['draft','Draft a lorry or bus for 8 s',8,800],['near','Make 10 near misses',10,1100],['dist','Drive 5 km',5000,1000]];


export const world={biome:BIOMES[0]};
export const LANES=[-9.25,-5.75,-2.25],ONCOMING=[2.25,5.75,9.25],RAIL=12.5,MEDIAN=.55,TUNNEL_LEN=500,WORK_LEN=170;
export const cx=s=>world.biome.a1*Math.sin(s/290)+world.biome.a2*Math.sin(s/103);
export const dcx=s=>world.biome.a1/290*Math.cos(s/290)+world.biome.a2/103*Math.cos(s/103);
export const curvature=s=>(dcx(s+2)-dcx(s-2))/4;
export const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)};
export const tunnelS=k=>1250+3000*k;
function clearT(s,pad){const k=Math.max(0,Math.round((s-1250)/3000));for(let i=Math.max(0,k-1);i<=k+1;i++){const a=tunnelS(i);if(s>a-pad&&s<a+TUNNEL_LEN+pad)return a+TUNNEL_LEN+pad}return s}
export const tollS=k=>clearT(900+2200*k,160);
const nearToll=s=>tollS(Math.max(0,Math.round((s-900)/2200)));
export const pumpS=k=>{let s=clearT(1800+2500*k,100);const t=nearToll(s);if(Math.abs(s-t)<230)s=t+270;return clearT(s,100)};
export const camS=k=>{let s=clearT(450+1300*k,60);const t=nearToll(s);if(Math.abs(s-t)<120)s=t+180;return s};
export const workS=k=>{let s=clearT(2350+3100*k,240);for(let n=0;n<2;n++)for(const f of [tollS,pumpS])for(let j=0;j<40;j++){const q=f(j);if(q>s+450)break;if(Math.abs(q-s-80)<300)s=q+310}return s};
export const workLane=k=>k%2?2:0,openLane=k=>[2,1,2,0][k%4];
export function nextIndex(f,s){let k=0;while(f(k)<s&&k<999)k++;return k}
export function closedLane(s,before=0){const k=nextIndex(workS,s-WORK_LEN),a=workS(k);return s>a-before&&s<a+WORK_LEN?workLane(k):-1}
export function leftLimit(s){const d=s-pumpS(nextIndex(pumpS,s-90));if(d<-80||d>75)return -RAIL;return -RAIL-11*Math.min(1,(d+80)/30,(75-d)/30)}
export function puddle(i){return{s:i*29+hash(i)*20,x:-11+hash(i+7)*10,rx:.8+hash(i+3),rz:2+hash(i+5)*4}}
export function inPuddle(s,x){const i=Math.floor(s/29);for(let k=i-1;k<=i+1;k++){const p=puddle(k),a=(s-p.s)/p.rz,b=(x-p.x)/p.rx;if(a*a+b*b<1)return true}return false}
export const inTunnel=s=>{if(!world.biome.tunnel)return false;const k=Math.floor((s-1250)/3000);return k>=0&&s-tunnelS(k)<TUNNEL_LEN};
let rKey='',rVal=[];
export function rumbles(s){const a=tollS(nextIndex(tollS,s-10))-70,b=pumpS(nextIndex(pumpS,s-10))-105,key=a+','+b;if(key!==rKey){rKey=key;rVal=[a,a+5,a+10,b,b+5,b+10]}return rVal}