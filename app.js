(async()=>{const t0=performance.now();
const [topo,list]=await Promise.all([fetch('world.json').then(r=>r.json()),fetch('countries.json').then(r=>r.json())]);
await new Promise(r=>setTimeout(r,Math.max(0,1500-(performance.now()-t0))));document.getElementById('load').remove();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
const cv=document.getElementById('c'),ctx=cv.getContext('2d',{alpha:false,desynchronized:true});
const info=Object.fromEntries(list.map(c=>[c.c,c]));
const feats=topojson.feature(topo,topo.objects.countries).features;
const PAL=['#f4a261','#e9c46a','#8ecae6','#90be6d','#c9a0f5','#f28482','#7fc8b2','#f6d28a'];
// komşu ülkeler farklı renk: açgözlü grafik boyama
const nb=topojson.neighbors(topo.objects.countries.geometries);
const order=feats.map((_,i)=>i).sort((a,b)=>nb[b].length-nb[a].length);
const col=[];order.forEach(i=>{const used=new Set(nb[i].map(j=>col[j]));let c=0;while(used.has(c))c++;col[i]=c%PAL.length});
const rad=Math.PI/180;
feats.forEach((f,i)=>{
  f.color=PAL[col[i]];f.cc=f.id;f.area=d3.geoArea(f);
  const polys=f.geometry.type=='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  let best=polys[0],ba=-1;for(const p of polys){const a=d3.geoArea({type:'Polygon',coordinates:p});if(a>ba){ba=a;best=p}}
  f.cen=d3.geoCentroid({type:'Polygon',coordinates:best});
  const b=d3.geoBounds(f);f.r=Math.max(...[[b[0][0],b[0][1]],[b[1][0],b[1][1]],[b[0][0],b[1][1]],[b[1][0],b[0][1]]].map(p=>d3.geoDistance(f.cen,p)));
  if(f.r>3)f.r=Math.PI; // tarihsel çizgiyi aşan şekiller
});
const have=new Set(feats.map(f=>f.cc));
// çokgeni olmayan ülkeler (küçük adalar): nokta olarak çizilir
const pts=list.filter(c=>!have.has(c.c)&&c.ll&&c.ll.length==2).map((c,i)=>({cc:c.c,cen:[c.ll[1],c.ll[0]],color:PAL[(i*3)%PAL.length],point:true}));
const all=[...feats,...pts];
const proj=d3.geoOrthographic().clipAngle(90).precision(.7),path=d3.geoPath(proj,ctx);
let w,h,dpr,base,zoom=1,rot=[30,-20],sel=null,showNames=false,dirty=true;
function resize(){dpr=Math.min(devicePixelRatio||1,2);w=innerWidth;h=innerHeight;cv.width=w*dpr;cv.height=h*dpr;cv.style.width=w+'px';cv.style.height=h+'px';base=Math.min(w,h)*.46;dirty=true}
addEventListener('resize',resize);resize();
const sorted=[...feats].sort((a,b)=>b.area-a.area);
const grat=d3.geoGraticule10(),smallF=feats.filter(f=>info[f.cc]&&info[f.cc].s),labelOrder=[...sorted,...pts.map(p=>(p.area=0,p))],wcache={};
let moving=false,mt;
function bump(){moving=true;dirty=true;clearTimeout(mt);mt=setTimeout(()=>{moving=false;dirty=true},160)}
function draw(){
  dirty=false;proj.scale(base*zoom).translate([w/2,h/2]).rotate([rot[0],rot[1]]).clipExtent([[-40,-40],[w+40,h+40]]).precision(moving?2.5:.6);const k=proj.scale();
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#0b1220';ctx.fillRect(0,0,w,h);
  const vis=Math.asin(Math.min(1,Math.hypot(w,h)/2/k))+.06;
  const c=[-rot[0],-rot[1]];
  ctx.beginPath();path({type:'Sphere'});const g=ctx.createRadialGradient(w/2-k*.3,h/2-k*.3,k*.1,w/2,h/2,k);g.addColorStop(0,'#2b6cb0');g.addColorStop(1,'#123a6b');ctx.fillStyle=g;ctx.fill();
  if(zoom<5){ctx.beginPath();path(grat);ctx.strokeStyle='rgba(255,255,255,.12)';ctx.lineWidth=.5;ctx.stroke()}
  ctx.lineWidth=.6;ctx.strokeStyle='rgba(20,30,50,.75)';
  for(const f of feats){
    if(f.r<Math.PI&&d3.geoDistance(c,f.cen)-f.r>vis)continue;
    ctx.beginPath();path(f);ctx.fillStyle=f.color;ctx.fill();ctx.stroke();
  }
  // küçük ülkeler: ekranda çok küçükse nokta halkası
  for(const f of smallF.concat(pts)){
    if(!f.point&&Math.sqrt(f.area)*k>=6)continue;
    if(d3.geoDistance(c,f.cen)>Math.min(1.5,vis))continue;const p=proj(f.cen);if(!p)continue;
    ctx.beginPath();ctx.arc(p[0],p[1],3.6,0,7);ctx.fillStyle=f.color;ctx.fill();ctx.lineWidth=1;ctx.strokeStyle='#1b2540';ctx.stroke();
  }
  if(sel){
    if(sel.point){const p=proj(sel.cen);if(p){ctx.beginPath();ctx.arc(p[0],p[1],8,0,7);ctx.lineWidth=2.5;ctx.strokeStyle='#fff';ctx.stroke()}}
    else{ctx.beginPath();path(sel);ctx.lineWidth=2.5;ctx.strokeStyle='#fff';ctx.stroke();
      if(Math.sqrt(sel.area)*k<6){const p=proj(sel.cen);if(p){ctx.beginPath();ctx.arc(p[0],p[1],8,0,7);ctx.stroke()}}}
  }
  ctx.beginPath();path({type:'Sphere'});ctx.lineWidth=1.5;ctx.strokeStyle='rgba(255,255,255,.35)';ctx.stroke();
  if(showNames)drawNames(c,k);
}
function drawNames(c,k){
  const placed=[];ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  for(const f of labelOrder){
    const n=info[f.cc];if(!n||d3.geoDistance(c,f.cen)>1.2)continue;
    const p=proj(f.cen);if(!p)continue;
    const size=Math.max(9,Math.min(15,Math.sqrt(f.area)*k*.16));
    let m=wcache[n.nm];if(!m){ctx.font='600 10px system-ui,sans-serif';m=wcache[n.nm]=ctx.measureText(n.nm).width/10}
    const tw=m*size;
    if(f.area&&Math.sqrt(f.area)*k<tw*.45&&zoom<8)continue;
    const box=[p[0]-tw/2-2,p[1]-size/2-1,p[0]+tw/2+2,p[1]+size/2+1];
    if(box[0]<0||box[2]>w||box[1]<0||box[3]>h)continue;
    if(placed.some(b=>box[0]<b[2]&&box[2]>b[0]&&box[1]<b[3]&&box[3]>b[1]))continue;
    placed.push(box);ctx.font=`600 ${size}px system-ui,sans-serif`;if(!moving){ctx.lineWidth=3;ctx.strokeStyle='rgba(10,18,35,.85)';ctx.strokeText(n.nm,p[0],p[1])}else{ctx.shadowColor='#000';ctx.shadowBlur=3}ctx.fillStyle='#fff';ctx.fillText(n.nm,p[0],p[1]);ctx.shadowBlur=0;
  }
}
(function loop(){if(dirty)draw();requestAnimationFrame(loop)})();
// --- dokunma: sürükle = döndür, bırakınca dur; iki parmak = yakınlaştır
const ptr=new Map();let pinch0=0,zoom0=1,moved=0,startXY=null;
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);if(ptr.size==1){moved=0;startXY=[e.clientX,e.clientY]}if(ptr.size==2){const [a,b]=[...ptr.values()];pinch0=Math.hypot(a[0]-b[0],a[1]-b[1]);zoom0=zoom;moved=99}});
cv.addEventListener('pointermove',e=>{
  if(!ptr.has(e.pointerId))return;const o=ptr.get(e.pointerId);const n=[e.clientX,e.clientY];
  if(ptr.size==1){const d=180/Math.PI/(base*zoom);moved+=Math.abs(n[0]-o[0])+Math.abs(n[1]-o[1]);
    rot[0]+=(n[0]-o[0])*d;rot[1]=Math.max(-90,Math.min(90,rot[1]-(n[1]-o[1])*d));bump()}
  ptr.set(e.pointerId,n);
  if(ptr.size==2){const [a,b]=[...ptr.values()];zoom=Math.max(.7,Math.min(60,zoom0*Math.hypot(a[0]-b[0],a[1]-b[1])/pinch0));bump()}
});
const up=e=>{if(!ptr.has(e.pointerId))return;ptr.delete(e.pointerId);if(ptr.size==0&&moved<8)pick(e.clientX,e.clientY);if(ptr.size==1){moved=99}};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',e=>ptr.delete(e.pointerId));
cv.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.7,Math.min(60,zoom*Math.exp(-e.deltaY*.0015)));bump()},{passive:false});
// --- seçim
function pick(x,y){
  proj.scale(base*zoom).translate([w/2,h/2]).rotate([rot[0],rot[1]]);const k=proj.scale();
  const ll=proj.invert([x,y]);if(!ll||d3.geoDistance(ll,[-rot[0],-rot[1]])>Math.PI/2){return}
  let hit=null,bd=1e9;
  for(const f of [...feats.filter(f=>info[f.cc]&&info[f.cc].s&&Math.sqrt(f.area)*k<6),...pts]){ // küçükler öncelikli
    const d=d3.geoDistance(ll,f.cen)*k;if(d<16&&d<bd){bd=d;hit=f}}
  if(!hit)hit=feats.find(f=>d3.geoContains(f,ll));
  if(!hit){bd=1e9;for(const f of all){const d=d3.geoDistance(ll,f.cen)*k;if(d<22&&d<bd){bd=d;hit=f}}}
  select(hit);
}
function select(f){
  sel=f;dirty=true;const card=document.getElementById('card');if(!f){card.classList.remove('show');return}
  const n=info[f.cc];if(!n){card.classList.remove('show');return}
  document.getElementById('flag').textContent=String.fromCodePoint(...[...n.c].map(ch=>127397+ch.charCodeAt()));
  document.getElementById('tr').textContent=n.tr;document.getElementById('cap').textContent='Başkent: '+n.cap;
  document.getElementById('sub').textContent=n.nm+(n.s?'':' · bağlı bölge / özel statü');card.classList.add('show');
}
document.getElementById('x').onclick=()=>select(null);
const nb2=document.getElementById('names');
nb2.onclick=()=>{showNames=!showNames;nb2.classList.toggle('on',showNames);nb2.textContent=showNames?'İsimleri gizle':'İsimleri göster';dirty=true};
})();
