// WorldDrive · conducción por calles reales de cualquier sitio del mundo con Google Photorealistic 3D Tiles y OpenStreetMap
// La imagen sale de Google; las calles, el tráfico, los semáforos y las normas, de OpenStreetMap.
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// los modelos de los vehículos van comprimidos con Draco en la web publicada
const DRACO_URL='https://www.gstatic.com/draco/versioned/decoders/1.5.7/';let vehDraco=null;
const vehLoader=()=>{if(!vehDraco)vehDraco=new DRACOLoader().setDecoderPath(DRACO_URL);return new GLTFLoader().setDRACOLoader(vehDraco);};
import { montarRS6 } from './coche-rs6.js';
import { cargarPiloto } from './piloto.js';
import { svgMando, tipoMando } from './mando.js';
import { alturaSuelo } from './osm-vivo.js';
import * as TR from '3d-tiles-renderer';
import * as TP from '3d-tiles-renderer/plugins';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
const D=window.__MAPDATA;const CFG=window.__CFG;const PFX=CFG.key+'-';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches;
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const angDiff=(a,b)=>{let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d;};
const pick=(r,arr)=>arr[Math.floor(r()*arr.length)%arr.length];
const C=h=>new THREE.Color(h);
const white={r:1,g:1,b:1};

/* =========================================================
   COORDENADAS: del plano del mapa a un plano local exacto (ENU)
   x = este, y = arriba, z = sur
   ========================================================= */
const [LAT0,LON0]=D.origin;
const KX=Math.cos(LAT0*Math.PI/180)*111320, KZ=110540; // los mismos factores que usó el conversor del .osm
const WGS_A=6378137, WGS_E2=6.69437999014e-3;
function ecefA(latDeg,lonDeg,h){const la=latDeg*Math.PI/180,lo=lonDeg*Math.PI/180;const s=Math.sin(la),c=Math.cos(la);const N=WGS_A/Math.sqrt(1-WGS_E2*s*s);
  return[(N+h)*c*Math.cos(lo),(N+h)*c*Math.sin(lo),(N*(1-WGS_E2)+h)*s];}
const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function ecef(latDeg,lonDeg,h){const a=ecefA(latDeg,lonDeg,h);return new THREE.Vector3(a[0],a[1],a[2]);}
const H0=CFG.H0; // altura elipsoidal aproximada del suelo del mapa elegido; luego se calibra con el propio modelo
const P0=ecef(LAT0,LON0,H0);
const la0=LAT0*Math.PI/180,lo0=LON0*Math.PI/180;
const EV=new THREE.Vector3(-Math.sin(lo0),Math.cos(lo0),0);
const NV=new THREE.Vector3(-Math.sin(la0)*Math.cos(lo0),-Math.sin(la0)*Math.sin(lo0),Math.cos(la0));
const UV=new THREE.Vector3(Math.cos(la0)*Math.cos(lo0),Math.cos(la0)*Math.sin(lo0),Math.sin(la0));
const P0A=ecefA(LAT0,LON0,H0),EVA=[-Math.sin(lo0),Math.cos(lo0),0],NVA=[-Math.sin(la0)*Math.cos(lo0),-Math.sin(la0)*Math.sin(lo0),Math.cos(la0)];
function fix(x,z){const lon=LON0+x/KX,lat=LAT0-z/KZ;const q=ecefA(lat,lon,H0);const d=[q[0]-P0A[0],q[1]-P0A[1],q[2]-P0A[2]];return[dot3(d,EVA),-dot3(d,NVA)];}
function fixFlat(a,stride){stride=stride||2;for(let k=0;k+1<a.length;k+=stride){const r=fix(a[k],a[k+1]);a[k]=r[0];a[k+1]=r[1];}}
fixFlat(D.nodes);for(const e of D.edges)fixFlat(e.p);for(const b of D.buildings)fixFlat(b.p);fixFlat(D.trees,3);for(const p of D.paths)fixFlat(p.p);
// calles de toda la ciudad, solo para dibujar el minimapa y el mapa grande
const CALLES=window.__CALLES||[];for(const c of CALLES){fixFlat(c.p);let a=1e9,b=1e9,cc=-1e9,dd=-1e9,L=0;for(let k=0;k<c.p.length;k+=2){a=Math.min(a,c.p[k]);cc=Math.max(cc,c.p[k]);b=Math.min(b,c.p[k+1]);dd=Math.max(dd,c.p[k+1]);if(k)L+=Math.hypot(c.p[k]-c.p[k-2],c.p[k+1]-c.p[k-1]);}c.bb=[a,b,cc,dd];c.L=L;}
const CGRID=new Map(),CGS=400;for(const c of CALLES){for(let i=Math.floor(c.bb[0]/CGS);i<=Math.floor(c.bb[2]/CGS);i++)for(let j=Math.floor(c.bb[1]/CGS);j<=Math.floor(c.bb[3]/CGS);j++){const k=i+','+j;let l=CGRID.get(k);if(!l){l=[];CGRID.set(k,l);}l.push(c);}}
function callesNear(x0,z0,x1,z1){const out=new Set();for(let i=Math.floor(x0/CGS);i<=Math.floor(x1/CGS);i++)for(let j=Math.floor(z0/CGS);j<=Math.floor(z1/CGS);j++){const l=CGRID.get(i+','+j);if(l)for(const c of l)out.add(c);}return out;}
const CALLECOL={primary:'#e0a526',trunk:'#e0a526',motorway:'#e0a526',secondary:'#d8b45a',tertiary:'#cfc7a6'};
for(const c of D.crossings){const r=fix(c[0],c[1]);c[0]=r[0];c[1]=r[1];}for(const l of D.labels){const r=fix(l.x,l.z);l.x=r[0];l.z=r[1];}
{const r0=fix(D.bounds[0],D.bounds[1]),r1=fix(D.bounds[2],D.bounds[3]);D.bounds=[Math.min(r0[0],r1[0]),Math.min(r0[1],r1[1]),Math.max(r0[0],r1[0]),Math.max(r0[1],r1[1])];}

/* =========================================================
   MOTOR
   ========================================================= */
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(62,1,0.3,4000);
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();if(window.__tiles)window.__tiles.setResolutionFromRenderer(camera,renderer);}
addEventListener('resize',resize);
const hemi=new THREE.HemisphereLight(C('#d6e7ff'),C('#8a7a62'),1.6);scene.add(hemi);
const sun=new THREE.DirectionalLight(C('#fff4e2'),6.5);sun.position.set(-0.42,0.78,0.46).multiplyScalar(100);scene.add(sun);
scene.fog=new THREE.Fog(C('#c9dbe7'),900,3000);

/* geometría combinada */
function GB(){this.p=[];this.n=[];this.c=[];this.i=[];}
GB.prototype.v=function(x,y,z,nx,ny,nz,col){this.p.push(x,y,z);this.n.push(nx,ny,nz);this.c.push(col.r,col.g,col.b);return this.p.length/3-1;};
GB.prototype.geo=function(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.setIndex(this.i);g.computeBoundingSphere();return g;};
const _nm=new THREE.Matrix3(),_v=new THREE.Vector3();
GB.prototype.add=function(geo,mat,col){const P=geo.attributes.position,N=geo.attributes.normal,CA=geo.attributes.color;_nm.getNormalMatrix(mat);const base=this.p.length/3;const tmp={r:1,g:1,b:1};
  for(let k=0;k<P.count;k++){_v.fromBufferAttribute(P,k).applyMatrix4(mat);const x=_v.x,y=_v.y,z=_v.z;_v.fromBufferAttribute(N,k).applyMatrix3(_nm).normalize();
    let cc=col;if(!cc){if(CA){tmp.r=CA.getX(k);tmp.g=CA.getY(k);tmp.b=CA.getZ(k);}cc=tmp;}this.v(x,y,z,_v.x,_v.y,_v.z,cc);}
  const I=geo.index;if(I)for(let k=0;k<I.count;k++)this.i.push(base+I.getX(k));else for(let k=0;k<P.count;k++)this.i.push(base+k);};
const BOX=new THREE.BoxGeometry(1,1,1),_m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_e=new THREE.Euler(),_s=new THREE.Vector3(),_p=new THREE.Vector3();
function mat4(x,y,z,sx,sy,sz,ry,rx,rz){_e.set(rx||0,ry||0,rz||0,'YXZ');_q.setFromEuler(_e);return _m.compose(_p.set(x,y,z),_q,_s.set(sx,sy,sz));}
function box(gb,x,y,z,sx,sy,sz,col,ry,rx,rz){gb.add(BOX,mat4(x,y,z,sx,sy,sz,ry,rx,rz),col);}
const std=o=>new THREE.MeshStandardMaterial(Object.assign({roughness:0.9,metalness:0,envMapIntensity:0.6},o));
function canvasTex(w,h,draw){const cv=document.createElement('canvas');cv.width=w;cv.height=h;draw(cv.getContext('2d'),w,h);const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;return t;}
const shadowTex=canvasTex(128,128,(g)=>{const gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(0,0,0,.75)');gr.addColorStop(0.6,'rgba(0,0,0,.35)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);});

/* cielo y reflejos */
const skyU={top:{value:new THREE.Color().setHex(0x3f7fc4,THREE.LinearSRGBColorSpace)},hor:{value:new THREE.Color().setHex(0xcfe0ec,THREE.LinearSRGBColorSpace)},gnd:{value:new THREE.Color().setHex(0x8d8a80,THREE.LinearSRGBColorSpace)},
  sunDir:{value:new THREE.Vector3(-0.42,0.78,0.46).normalize()},sunCol:{value:new THREE.Color().setHex(0xfff1d6,THREE.LinearSRGBColorSpace)}};
const skyMat=new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false,
  vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:['uniform vec3 top;uniform vec3 hor;uniform vec3 gnd;uniform vec3 sunCol;uniform vec3 sunDir;varying vec3 vD;',
   'float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
   'float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hsh(i),hsh(i+vec2(1.0,0.0)),f.x),mix(hsh(i+vec2(0.0,1.0)),hsh(i+vec2(1.0,1.0)),f.x),f.y);}',
   'float fbm(vec2 p){float v=0.0,a=0.5;for(int k=0;k<5;k++){v+=a*nz(p);p*=2.03;a*=0.5;}return v;}',
   'void main(){vec3 d=normalize(vD);float h=d.y;vec3 c=h>0.0?mix(hor,top,pow(clamp(h,0.0,1.0),0.5)):mix(hor,gnd,clamp(-h*8.0,0.0,1.0));',
   ' float s=max(dot(d,normalize(sunDir)),0.0);c+=sunCol*(pow(s,1200.0)*7.0+pow(s,14.0)*0.3+pow(s,3.0)*0.1);',
   ' if(h>0.0){vec2 uv=d.xz/(h+0.12)*1.6;float cl=smoothstep(0.52,0.85,fbm(uv+vec2(3.1,1.7)));float sh=fbm(uv*1.3+vec2(9.0));vec3 cc=mix(hor*1.05,vec3(1.0)*mix(0.82,1.0,sh),0.6);c=mix(c,cc,cl*smoothstep(0.0,0.18,h));}',
   ' gl_FragColor=vec4(c,1.0);}'].join('\n')});
const sky=new THREE.Mesh(new THREE.SphereGeometry(450,32,20),skyMat);sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);
{const envScene=new THREE.Scene();envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50,32,16),skyMat));const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(envScene,0.04).texture;}

/* =========================================================
   GOOGLE PHOTOREALISTIC 3D TILES
   ========================================================= */
let tiles=null,groundDY=0,calibrated=false,tilesT0=0;
const tilesRoot=new THREE.Group();scene.add(tilesRoot);
const MAXANI=renderer.capabilities.getMaxAnisotropy();
function setupTiles(apiKey){
  tiles=new TR.TilesRenderer();tilesT0=performance.now();window.__tiles=tiles;
  // clave de Google (empieza por AIza) o token gratuito de Cesium ion (recurso 2275207 = Google Photorealistic 3D Tiles)
  if(/^AIza/.test(apiKey))tiles.registerPlugin(new TP.GoogleCloudAuthPlugin({apiToken:apiKey,autoRefreshToken:true}));
  else tiles.registerPlugin(new TP.CesiumIonAuthPlugin({apiToken:apiKey,assetId:'2275207',autoRefreshToken:true}));
  const draco=new DRACOLoader();draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  if(TP.GLTFExtensionsPlugin)tiles.registerPlugin(new TP.GLTFExtensionsPlugin({dracoLoader:draco}));
  if(TP.TileCompressionPlugin)tiles.registerPlugin(new TP.TileCompressionPlugin());
  if(TP.TilesFadePlugin)tiles.registerPlugin(new TP.TilesFadePlugin());
  tiles.errorTarget=QUAL[qi].err;
  // más memoria para no descargar zonas de calidad que acabas de ver
  if(tiles.lruCache){tiles.lruCache.maxSize=2500;tiles.lruCache.minSize=1200;if('maxBytesSize' in tiles.lruCache){tiles.lruCache.maxBytesSize=0.8*2**30;tiles.lruCache.minBytesSize=0.5*2**30;}}
  // ECEF -> plano local (este, arriba, sur) con origen en el centro del mapa
  const t=new THREE.Vector3(-EV.dot(P0),-UV.dot(P0),NV.dot(P0));
  const M=new THREE.Matrix4().set(EV.x,EV.y,EV.z,t.x, UV.x,UV.y,UV.z,t.y, -NV.x,-NV.y,-NV.z,t.z, 0,0,0,1);
  M.decompose(tiles.group.position,tiles.group.quaternion,tiles.group.scale);
  tilesRoot.add(tiles.group);
  tiles.addEventListener('load-model',({scene:s})=>{s.traverse(o=>{if(o.isMesh){if(o.geometry.computeBoundsTree)o.geometry.computeBoundsTree();const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms){m.toneMapped=false;if(m.map){m.map.anisotropy=MAXANI;m.map.needsUpdate=true;}}}});});
  tiles.addEventListener('dispose-model',({scene:s})=>{s.traverse(o=>{if(o.isMesh&&o.geometry.boundsTree)o.geometry.disposeBoundsTree();});});
  if(tiles.downloadQueue)tiles.downloadQueue.maxJobs=Math.max(tiles.downloadQueue.maxJobs||0,32);if(tiles.parseQueue)tiles.parseQueue.maxJobs=Math.max(tiles.parseQueue.maxJobs||0,10);
  tiles.setCamera(camera);tiles.setResolutionFromRenderer(camera,renderer);
}
const ray=new THREE.Raycaster();ray.firstHitOnly=true;const DOWN=new THREE.Vector3(0,-1,0),_o=new THREE.Vector3();
function groundAt(x,z,fromY,far){if(!tiles)return null;_o.set(x,fromY,z);ray.set(_o,DOWN);ray.far=far||Math.max(450,fromY+400);   // distancia desde donde sale el rayo: lejos del centro el suelo queda muy por debajo (curvatura de la Tierra)
  const h=ray.intersectObject(tiles.group,true);return h.length?h[0].point.y:null;}
// la primera vez busca el suelo en varios puntos de la calzada y se queda con el más bajo (evita copas de árboles y marquesinas)
let calPrev=null,calT=0;
function tryCalibrate(){if(calibrated||!tiles)return;const st=tiles.stats||{};if((st.downloading>0||st.parsing>0||st.queued>0)&&performance.now()-tilesT0<15000){calPrev=null;return;}if(performance.now()-calT<500)return;calT=performance.now();let lo=null;const fx=Math.cos(player.h),fz=Math.sin(player.h);
  for(const d of[-12,-6,0,6,12]){const y=groundAt(player.x+fx*d,player.z+fz*d,2500);if(y!==null)lo=lo===null?y:Math.min(lo,y);}
  // espera a que la carga se estabilice y a dos medidas iguales seguidas
  if(lo!==null&&calPrev===null){calPrev=lo;return;}
  if(lo!==null&&Math.abs(lo-calPrev)>0.5){calPrev=lo;return;}
  if(lo!==null&&tiles.group.children.length){groundDY=-lo;tilesRoot.position.y=groundDY;tilesRoot.updateMatrixWorld(true);calibrated=true;player.gy=0;
    $('loadTxt').textContent='Ciudad cargada';$('start').disabled=false;}}

/* =========================================================
   RED VIARIA (OpenStreetMap)
   ========================================================= */
const [minX,minZ,maxX,maxZ]=D.bounds;
const NX=D.nodes,NN=NX.length/2;
const E=D.edges.map((e,i)=>{const n=e.p.length/2,cum=[0];for(let k=1;k<n;k++)cum.push(cum[k-1]+Math.hypot(e.p[2*k]-e.p[2*k-2],e.p[2*k+1]-e.p[2*k-1]));
  return {i,a:e.a,b:e.b,p:e.p,n,cum,L:Math.max(cum[n-1],0.01),o:e.o,w:e.w,l:e.l,v:e.v,name:e.n,t:e.t,s:e.s,j:e.j||0,sf:[],sb:[]};});
function edgePoint(e,d){d=clamp(d,0,e.L);let lo=0,hi=e.n-2;while(lo<hi){const m=(lo+hi+1)>>1;if(e.cum[m]<=d)lo=m;else hi=m-1;}
  const k=lo,seg=e.cum[k+1]-e.cum[k];const x1=e.p[2*k],z1=e.p[2*k+1],x2=e.p[2*k+2],z2=e.p[2*k+3];
  if(seg<1e-6)return{x:x1,z:z1,tx:1,tz:0};const t=(d-e.cum[k])/seg;return{x:x1+(x2-x1)*t,z:z1+(z2-z1)*t,tx:(x2-x1)/seg,tz:(z2-z1)/seg};}
function travelPoint(e,dir,s){if(dir>0)return edgePoint(e,s);const p=edgePoint(e,e.L-s);p.tx=-p.tx;p.tz=-p.tz;return p;}
const dep=[];for(let k=0;k<NN;k++)dep.push([]);
for(const e of E){dep[e.a].push({e:e.i,dir:1});if(!e.o)dep[e.b].push({e:e.i,dir:-1});}
const CELL=25,GW=Math.ceil((maxX-minX)/CELL)+2,GH=Math.ceil((maxZ-minZ)/CELL)+2;
const cellOf=(x,z)=>{const i=Math.floor((x-minX)/CELL),j=Math.floor((z-minZ)/CELL);return(i<0||j<0||i>=GW||j>=GH)?-1:j*GW+i;};
function gridAdd(grid,x0,z0,x1,z1,val){for(let i=Math.floor((x0-minX)/CELL);i<=Math.floor((x1-minX)/CELL);i++)for(let j=Math.floor((z0-minZ)/CELL);j<=Math.floor((z1-minZ)/CELL);j++){if(i<0||j<0||i>=GW||j>=GH)continue;const k=j*GW+i;let L=grid.get(k);if(!L){L=[];grid.set(k,L);}L.push(val);}}
const sgrid=new Map();
for(const e of E)for(let k=0;k<e.n-1;k++){const x1=e.p[2*k],z1=e.p[2*k+1],x2=e.p[2*k+2],z2=e.p[2*k+3],m=e.w/2+2;gridAdd(sgrid,Math.min(x1,x2)-m,Math.min(z1,z2)-m,Math.max(x1,x2)+m,Math.max(z1,z2)+m,e.i*100000+k);}
function segDist(e,k,x,z){const ax=e.p[2*k],az=e.p[2*k+1],bx=e.p[2*k+2],bz=e.p[2*k+3];const dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz||1;const t=clamp(((x-ax)*dx+(z-az)*dz)/L2,0,1);const qx=ax+dx*t,qz=az+dz*t;return{d:Math.hypot(x-qx,z-qz),qx,qz,t,L:Math.sqrt(L2),dx,dz};}
function nearestRoad(x,z,heading){const L=sgrid.get(cellOf(x,z));let best=null,bs=1e9;if(!L)return null;
  for(const v of L){const e=E[Math.floor(v/100000)],k=v%100000;const s=segDist(e,k,x,z);
    let score=s.d-e.w/2;if(heading!==undefined)score-=Math.abs(Math.cos(heading)*s.dx/s.L+Math.sin(heading)*s.dz/s.L)*1.2;
    if(score<bs){bs=score;best={e,k,d:s.d,qx:s.qx,qz:s.qz,tx:s.dx/s.L,tz:s.dz/s.L};}}
  return best;}


/* =========================================================
   ASFALTO LIMPIO: tapa las deformidades de la carretera de Google
   - mide el suelo real bajo cada calle cercana (el punto más bajo, ignorando coches aparcados y árboles)
   - lo suaviza y dibuja encima un asfalto liso con sus marcas viales
   - oculta en el modelo de Google lo que sobresale de la calzada hasta 2 m de alto (coches aparcados, bultos)
   ========================================================= */
const ROAD={built:new Map(),nodeH:new Map(),on:false,t:0,maskT:0,dirty:false};
const roadGroup=new THREE.Group();scene.add(roadGroup);
const roadDeg=new Uint8Array(NN);for(const e of E){roadDeg[e.a]++;roadDeg[e.b]++;}
const asphaltTex=canvasTex(512,512,(g)=>{g.fillStyle='#57585b';g.fillRect(0,0,512,512);
  for(let i=0;i<26000;i++){const v=70+Math.random()*45|0;g.fillStyle=`rgba(${v},${v},${v+3},${0.15+Math.random()*0.45})`;const s=0.6+Math.random()*1.8;g.fillRect(Math.random()*512,Math.random()*512,s,s);}
  for(let i=0;i<14;i++){g.fillStyle=`rgba(40,40,42,${0.05+Math.random()*0.08})`;g.beginPath();g.ellipse(Math.random()*512,Math.random()*512,20+Math.random()*60,10+Math.random()*30,Math.random()*3,0,7);g.fill();}});
asphaltTex.wrapS=asphaltTex.wrapT=THREE.RepeatWrapping;asphaltTex.anisotropy=MAXANI;
const asphaltMat=new THREE.MeshStandardMaterial({map:asphaltTex,roughness:0.93,metalness:0,envMapIntensity:0.25,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const markMat=new THREE.MeshStandardMaterial({color:C('#ecebe4'),roughness:0.7,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6});
const rray=new THREE.Raycaster();
// punto más bajo del modelo bajo (x,z): la calzada, no la copa de un árbol o el techo de un coche
function lowAt(x,z){_o.set(x,player.gy+60,z);rray.set(_o,DOWN);rray.far=140;const h=rray.intersectObject(tiles.group,true);return h.length?h[h.length-1].point.y:null;}
function nodeHeight(n){if(ROAD.nodeH.has(n))return ROAD.nodeH.get(n);const x=NX[2*n],z=NX[2*n+1];const v=[];
  for(const [dx,dz] of[[0,0],[2,0],[-2,0],[0,2],[0,-2]]){const y=lowAt(x+dx,z+dz);if(y!==null)v.push(y);}if(v.length<3)return null;v.sort((a,b)=>a-b);const h=v[1];ROAD.nodeH.set(n,h);return h;}
function smoothArr(H,win,median){const n=H.length,o=new Float32Array(n);for(let i=0;i<n;i++){const a=[];for(let k=-win;k<=win;k++){const j=clamp(i+k,0,n-1);a.push(H[j]);}
  if(median){a.sort((x,y)=>x-y);o[i]=a[a.length>>1];}else o[i]=a.reduce((s,x)=>s+x,0)/a.length;}return o;}
function heightAlong(e,d){const f=clamp(d/e.Hstep,0,e.H.length-1.0001);const i=Math.floor(f);return lerp(e.H[i],e.H[i+1],f-i);}
// tira plana que sigue la calle (para asfalto y marcas)
function stripGeo(e,d0,d1,off,wid,lift,dash,gap){const pos=[],uv=[],idx=[];const seg=(a,b)=>{const n=Math.max(1,Math.ceil((b-a)/2));const base=pos.length/3;
    for(let i=0;i<=n;i++){const d=a+(b-a)*i/n;const P=edgePoint(e,d);const y=heightAlong(e,d)+lift;const rx=-P.tz,rz=P.tx;
      for(const s of[-1,1]){const o=off+s*wid/2;pos.push(P.x+rx*o,y,P.z+rz*o);uv.push((s+1)/2*wid/3.2,d/3.2);}}
    for(let i=0;i<n;i++){const k=base+i*2;idx.push(k,k+2,k+1,k+1,k+2,k+3);}};
  if(dash){for(let d=d0;d<d1-0.5;d+=dash+gap)seg(d,Math.min(d+dash,d1));}else if(d1>d0)seg(d0,d1);
  if(!idx.length)return null;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();const nm=g.attributes.normal;for(let i=0;i<nm.count;i++)if(nm.getY(i)<0)nm.setXYZ(i,-nm.getX(i),-nm.getY(i),-nm.getZ(i));return g;}
function buildRoadEdge(e){const h0=nodeHeight(e.a),h1=nodeHeight(e.b);if(h0===null||h1===null)return false;
  const n=Math.max(2,Math.ceil(e.L/3)+1),H=new Float32Array(n);let ok=0;
  for(let i=0;i<n;i++){const d=e.L*i/(n-1);const P=edgePoint(e,d);let lo=null;
    for(const o of[-0.3,0,0.3]){const y=lowAt(P.x-P.tz*o*e.w,P.z+P.tx*o*e.w);if(y!==null)lo=lo===null?y:Math.min(lo,y);}H[i]=lo===null?NaN:lo;if(lo!==null)ok++;}
  if(ok<n*0.6)return false;
  H[0]=h0;H[n-1]=h1;for(let i=1;i<n-1;i++)if(isNaN(H[i])){let j=i+1;while(j<n&&isNaN(H[j]))j++;for(let k=i;k<j;k++)H[k]=lerp(H[i-1],H[j],(k-i+1)/(j-i+1));i=j;}
  let S=smoothArr(H,3,true);S=smoothArr(S,3,false);
  // los extremos se clavan a la altura del cruce para que no haya escalones entre calles
  const step=e.L/(n-1);for(let i=0;i<n;i++){const d=i*step;const wa=clamp(1-d/12,0,1),wb=clamp(1-(e.L-d)/12,0,1);S[i]=S[i]*(1-wa-wb)+h0*wa+h1*wb;if(wa+wb>1)S[i]=(h0*wa+h1*wb)/(wa+wb);}
  e.H=S;e.Hstep=step;
  const meshes=[];const add=(g,mat)=>{if(!g)return;const m=new THREE.Mesh(g,mat);m.receiveShadow=true;roadGroup.add(m);meshes.push(m);};
  add(stripGeo(e,0,e.L,0,e.w+0.6,0.04),asphaltMat);
  const big=e.t==='primary'||e.t==='secondary'||e.t==='tertiary'||e.t==='primary_link'||e.t==='secondary_link';const m0=Math.min(9,e.L*0.3),m1=e.L-m0;
  if(m1-m0>3&&e.t!=='service'&&e.t!=='living_street'){
    if(!e.o&&e.w>=5.5)add(stripGeo(e,m0,m1,0,0.12,0.055,big?4.5:3,big?5.5:5),markMat);
    if(e.o&&e.l>=2)for(let k=1;k<e.l;k++)add(stripGeo(e,m0,m1,-e.w/2+k*e.w/e.l,0.12,0.055,3,5),markMat);
    if(big||e.j)for(const s of[-1,1])add(stripGeo(e,m0*0.5,e.L-m0*0.5,s*(e.w/2-0.2),0.13,0.055),markMat);}
  for(const nd of[e.a,e.b])if(roadDeg[nd]>=3&&!ROAD.built.has('n'+nd)){const g=new THREE.CircleGeometry(e.w/2+0.9,20);g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,asphaltMat);
    m.position.set(NX[2*nd],ROAD.nodeH.get(nd)+0.035,NX[2*nd+1]);roadGroup.add(m);ROAD.built.set('n'+nd,{meshes:[m],node:nd});}
  ROAD.built.set(e.i,{meshes,dist:Math.hypot(edgePoint(e,e.L/2).x-player.x,edgePoint(e,e.L/2).z-player.z)});ROAD.dirty=true;return true;}
function dropRoad(key){const b=ROAD.built.get(key);if(!b)return;for(const m of b.meshes){roadGroup.remove(m);m.geometry.dispose();}ROAD.built.delete(key);if(typeof key==='number')delete E[key].H;ROAD.dirty=true;}
// máscara alrededor del jugador: dónde hay asfalto nuevo y a qué altura (para ocultar lo que sobresale en el modelo)
const MASK_N=1024,MASK_S=640;const maskCv=document.createElement('canvas');maskCv.width=maskCv.height=MASK_N;const mctx=maskCv.getContext('2d');
const maskTex=new THREE.CanvasTexture(maskCv);maskTex.flipY=false;maskTex.minFilter=maskTex.magFilter=THREE.NearestFilter;maskTex.generateMipmaps=false;
const roadU={uRoadTex:{value:maskTex},uRoadO:{value:new THREE.Vector2(-1e6,-1e6)},uRoadS:{value:MASK_S},uRoadOn:{value:1}};
function drawMask(){const ox=Math.round(player.x-MASK_S/2),oz=Math.round(player.z-MASK_S/2),k=MASK_N/MASK_S;mctx.clearRect(0,0,MASK_N,MASK_N);mctx.lineCap='butt';mctx.lineJoin='round';
  for(const [key,b] of ROAD.built){if(typeof key!=='number')continue;const e=E[key];if(!e.H)continue;mctx.lineWidth=Math.max(1,(e.w-0.4)*k);
    for(let d=0;d<e.L-0.01;d+=4){const d2=Math.min(e.L,d+4.5);const A=edgePoint(e,d),B=edgePoint(e,d2);const h=heightAlong(e,(d+d2)/2)+100;if(h<0||h>255)continue;
      const r=Math.floor(h),gg=Math.floor((h-r)*255);mctx.strokeStyle=`rgb(${r},${gg},255)`;mctx.beginPath();mctx.moveTo((A.x-ox)*k,(A.z-oz)*k);mctx.lineTo((B.x-ox)*k,(B.z-oz)*k);mctx.stroke();}}
  maskTex.needsUpdate=true;roadU.uRoadO.value.set(ox,oz);ROAD.mx=player.x;ROAD.mz=player.z;ROAD.dirty=false;}
function patchTileMat(m){if(m.userData.roadPatched)return;m.userData.roadPatched=true;
  m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,roadU);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRWP;').replace('#include <project_vertex>','#include <project_vertex>\n  vRWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRWP;uniform sampler2D uRoadTex;uniform vec2 uRoadO;uniform float uRoadS;uniform float uRoadOn;')
      .replace('void main() {','void main() {\n  if(uRoadOn>0.5){vec2 ruv=(vRWP.xz-uRoadO)/uRoadS;if(ruv.x>0.0&&ruv.y>0.0&&ruv.x<1.0&&ruv.y<1.0){vec4 rr=texture2D(uRoadTex,ruv);\n    if(rr.b>0.97&&rr.a>0.97){float rh=floor(rr.r*255.0+0.5)-100.0+rr.g;if(vRWP.y<rh+2.0&&vRWP.y>rh-5.0)discard;}}}');};
  m.customProgramCacheKey=()=>'roadcut1';m.needsUpdate=true;}
function setCleanRoads(on){ROAD.on=on;roadGroup.visible=on;roadU.uRoadOn.value=on?1:0;toast(on?'Asfalto limpio':'Carretera original de Google','',true);}
function updateRoads(dt){if(!calibrated||!tiles||!ROAD.on)return;ROAD.t+=dt;ROAD.maskT+=dt;
  if(ROAD.t>0.2){ROAD.t=0;const t0=performance.now();const R=230;
    // las más cercanas primero; las de lejos se rehacen al acercarse (el modelo cercano es más preciso)
    const cand=[];const ci=Math.floor((player.x-minX)/CELL),cj=Math.floor((player.z-minZ)/CELL),rr=Math.ceil(R/CELL);const seen=new Set();
    for(let i=ci-rr;i<=ci+rr;i++)for(let j=cj-rr;j<=cj+rr;j++){if(i<0||j<0||i>=GW||j>=GH)continue;const L=sgrid.get(j*GW+i);if(!L)continue;
      for(const v of L){const ei=Math.floor(v/100000);if(seen.has(ei))continue;seen.add(ei);const e=E[ei];const M=edgePoint(e,e.L/2);const d=Math.hypot(M.x-player.x,M.z-player.z)-e.L/2;if(d>R)continue;
        const b=ROAD.built.get(ei);if(b&&!(b.dist>150&&d<80))continue;cand.push([d,e]);}}
    cand.sort((a,b)=>a[0]-b[0]);
    for(const [d,e] of cand){if(performance.now()-t0>7)break;if(ROAD.built.has(e.i))dropRoad(e.i);buildRoadEdge(e);}
    for(const [key,b] of ROAD.built){const p=typeof key==='number'?edgePoint(E[key],E[key].L/2):{x:NX[2*b.node],z:NX[2*b.node+1]};if(Math.hypot(p.x-player.x,p.z-player.z)>650)dropRoad(key);}}
  if(ROAD.maskT>0.6&&(ROAD.dirty||Math.hypot(player.x-(ROAD.mx||1e9),player.z-(ROAD.mz||1e9))>120)){ROAD.maskT=0;drawMask();}}
// altura del asfalto nuevo bajo un punto (para que el vehículo ruede liso)
function roadHeightAt(x,z){const nr=nearestRoad(x,z);if(!nr||!nr.e.H||nr.d>nr.e.w/2+0.4)return null;const k=nr.k;const d=nr.e.cum[k]+Math.hypot(nr.qx-nr.e.p[2*k],nr.qz-nr.e.p[2*k+1]);return heightAlong(nr.e,d)+0.04;}

/* colisiones con edificios (huellas de OSM, invisibles) */
const blds=[];
for(const b of D.buildings){if(b.r)continue;const p=b.p;const xs=p.filter((_,i)=>i%2===0),zs=p.filter((_,i)=>i%2===1);blds.push({p,minx:Math.min(...xs),maxx:Math.max(...xs),minz:Math.min(...zs),maxz:Math.max(...zs)});}
function inPoly(p,x,z){let c=false;const n=p.length/2;for(let i=0,j=n-1;i<n;j=i++){const xi=p[2*i],zi=p[2*i+1],xj=p[2*j],zj=p[2*j+1];if(((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/(zj-zi)+xi))c=!c;}return c;}
function closestOnPoly(p,x,z){let best=1e9,bx=0,bz=0;const n=p.length/2;for(let i=0;i<n;i++){const j=(i+1)%n;const ax=p[2*i],az=p[2*i+1],cx=p[2*j],cz=p[2*j+1];const dx=cx-ax,dz=cz-az;const L2=dx*dx+dz*dz||1;
  const t=clamp(((x-ax)*dx+(z-az)*dz)/L2,0,1);const qx=ax+dx*t,qz=az+dz*t;const d=(x-qx)*(x-qx)+(z-qz)*(z-qz);if(d<best){best=d;bx=qx;bz=qz;}}return{d:Math.sqrt(best),x:bx,z:bz};}
const bgrid=new Map();blds.forEach((b,idx)=>gridAdd(bgrid,b.minx,b.minz,b.maxx,b.maxz,idx));
function collideBuildings(x,z,r){const out=[];const seen=new Set();
  for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){const L=bgrid.get(cellOf(x+di*CELL*0.5,z+dj*CELL*0.5));if(!L)continue;
    for(const idx of L){if(seen.has(idx))continue;seen.add(idx);const b=blds[idx];if(x<b.minx-r||x>b.maxx+r||z<b.minz-r||z>b.maxz+r)continue;
      const q=closestOnPoly(b.p,x,z);const inside=inPoly(b.p,x,z);
      if(inside){const d=q.d||1;out.push({nx:(q.x-x)/d,nz:(q.z-z)/d,pen:q.d+r});}
      else if(q.d<r){const d=q.d||1;out.push({nx:(x-q.x)/d,nz:(z-q.z)/d,pen:r-q.d});}}}
  return out;}

/* =========================================================
   SEMÁFOROS (se apoyan en el suelo real cuando cargan)
   ========================================================= */
const CYCLE=34;
function light(g,t){const m=((t%CYCLE)+CYCLE)%CYCLE;if(g===0)return m<13?0:m<16?1:2;return m<17?2:m<30?0:m<33?1:2;}
const groupOf=(tx,tz)=>Math.abs(tx)>=Math.abs(tz)?0:1;
const stops=[];
{const seen=new Set();
 for(const e of E){for(const d of e.s){
   const add=(dir,s)=>{const P=travelPoint(e,dir,s);const g=groupOf(P.tx,P.tz);const st={e:e.i,dir,s,g,x:P.x,z:P.z,tx:P.tx,tz:P.tz,w:e.w,o:e.o,gy:null};(dir>0?e.sf:e.sb).push(st);
     const key=Math.round(P.x/2)+','+Math.round(P.z/2)+','+Math.round(Math.atan2(P.tz,P.tx)*2);if(!seen.has(key)){seen.add(key);stops.push(st);}};
   if(d>1)add(1,d);if(!e.o&&d<e.L-1)add(-1,e.L-d);}
  e.sf.sort((a,b)=>a.s-b.s);e.sb.sort((a,b)=>a.s-b.s);}}
const stopGrid=new Map();stops.forEach(s=>gridAdd(stopGrid,s.x,s.z,s.x,s.z,s));
const LAMP_ON=[C('#ff2a1a'),C('#ffb21a'),C('#2bff8a')].map(c=>c.multiplyScalar(2.2)),LAMP_OFF=[C('#2a0806'),C('#2a1e06'),C('#06200f')];
const lampMats=[0,1].map(()=>[0,1,2].map(k=>new THREE.MeshBasicMaterial({color:LAMP_OFF[k].clone(),toneMapped:false})));
const poleIM=(()=>{const g=new GB(),dark=C('#2c3330');g.add(new THREE.CylinderGeometry(0.07,0.08,3.3,8),mat4(0,1.65,0,1,1,1),dark);box(g,0,3.0,0,0.34,1.05,0.26,dark);box(g,0,3.0,-0.16,0.5,1.25,0.03,C('#1a1c1d'));
  const im=new THREE.InstancedMesh(g.geo(),std({vertexColors:true,roughness:0.5,metalness:0.3}),stops.length);im.frustumCulled=false;_m.makeScale(0,0,0);for(let i=0;i<stops.length;i++)im.setMatrixAt(i,_m);scene.add(im);return im;})();
const lampIM=[0,1].map(g=>[0,1,2].map(k=>{const n=stops.filter(s=>s.g===g).length;const im=new THREE.InstancedMesh(new THREE.SphereGeometry(0.11,10,8),lampMats[g][k],Math.max(1,n));im.frustumCulled=false;_m.makeScale(0,0,0);for(let i=0;i<Math.max(1,n);i++)im.setMatrixAt(i,_m);scene.add(im);return im;}));
{const cnt=[0,0];stops.forEach(s=>{s.li=cnt[s.g]++;});}
function placeStop(i){const s=stops[i];const side=s.w/2+0.9;const px=s.x-s.tz*side,pz=s.z+s.tx*side;const yaw=Math.atan2(s.tx,s.tz);
  poleIM.setMatrixAt(i,mat4(px,s.gy,pz,1,1,1,yaw));poleIM.instanceMatrix.needsUpdate=true;
  for(let k=0;k<3;k++){const im=lampIM[s.g][k];_m.makeTranslation(px-s.tx*0.17,s.gy+3.33-k*0.33,pz-s.tz*0.17);im.setMatrixAt(s.li,_m);im.instanceMatrix.needsUpdate=true;}}
let stopScan=0;
function groundStops(){if(!calibrated)return;let done=0;for(let n=0;n<stops.length&&done<3;n++){stopScan=(stopScan+1)%stops.length;const s=stops[stopScan];if(s.gy!==null)continue;
  if(Math.hypot(s.x-player.x,s.z-player.z)>180)continue;const y=groundAt(s.x-s.tz*(s.w/2+0.9),s.z+s.tx*(s.w/2+0.9),player.gy+40);done++;if(y!==null){s.gy=y;placeStop(stopScan);}}}
function updateLamps(t){for(let g=0;g<2;g++){const st=light(g,t);for(let k=0;k<3;k++)lampMats[g][k].color.copy(st===k?LAMP_ON[k]:LAMP_OFF[k]);}}

/* =========================================================
   COCHES
   ========================================================= */
const TYPES={
 hatch:{len:4.1,wid:1.78,wr:0.31,wz:[1.32,-1.28],body:[[-2.05,0.33],[2.02,0.33],[2.07,0.5],[2.02,0.76],[1.25,0.92],[0.75,0.95],[-1.7,0.98],[-2.0,0.92],[-2.08,0.55]],
   glass:[[0.78,0.94],[-0.02,1.42],[-1.45,1.44],[-1.95,0.97]],roof:[[0.0,1.39],[-1.47,1.41],[-1.47,1.48],[0.0,1.46]],lf:[[0.6,0.72,2.04],[-0.6,0.72,2.04]],lr:[[0.62,0.86,-2.06],[-0.62,0.86,-2.06]]},
 sedan:{len:4.6,wid:1.82,wr:0.32,wz:[1.45,-1.42],body:[[-2.3,0.33],[2.28,0.33],[2.33,0.55],[2.26,0.8],[1.2,0.92],[0.85,0.95],[-1.6,0.98],[-2.27,0.94],[-2.33,0.58]],
   glass:[[0.9,0.94],[0.1,1.42],[-1.0,1.44],[-1.68,0.98]],roof:[[0.1,1.39],[-1.02,1.41],[-1.02,1.48],[0.1,1.46]],lf:[[0.62,0.74,2.29],[-0.62,0.74,2.29]],lr:[[0.64,0.86,-2.3],[-0.64,0.86,-2.3]]},
 suv:{len:4.5,wid:1.88,wr:0.38,wz:[1.4,-1.38],body:[[-2.25,0.42],[2.22,0.42],[2.28,0.7],[2.2,1.02],[1.3,1.13],[0.95,1.16],[-2.02,1.2],[-2.25,1.12],[-2.29,0.7]],
   glass:[[1.0,1.15],[0.35,1.72],[-1.95,1.73],[-2.12,1.18]],roof:[[0.35,1.69],[-1.98,1.7],[-1.98,1.79],[0.35,1.78]],lf:[[0.66,0.92,2.24],[-0.66,0.92,2.24]],lr:[[0.7,1.05,-2.26],[-0.7,1.05,-2.26]]},
 van:{len:4.8,wid:1.9,wr:0.34,wz:[1.6,-1.55],body:[[-2.4,0.36],[2.38,0.36],[2.43,0.62],[2.36,0.95],[1.65,1.1],[1.0,1.98],[-2.4,1.98]],
   glass:[[1.66,1.1],[1.04,1.92],[0.5,1.92],[0.5,1.1]],roof:null,glassWide:true,lf:[[0.68,0.8,2.39],[-0.68,0.8,2.39]],lr:[[0.8,0.9,-2.41],[-0.8,0.9,-2.41]]},
 estate:{len:5.0,wid:1.95,wr:0.36,wz:[1.5,-1.45],body:[[-2.5,0.3],[2.45,0.3],[2.53,0.44],[2.5,0.66],[2.32,0.77],[1.25,0.9],[0.85,0.93],[-2.32,0.98],[-2.5,0.9],[-2.54,0.48]],
   glass:[[0.9,0.92],[0.1,1.33],[-2.0,1.36],[-2.36,0.98]],roof:[[0.12,1.31],[-2.05,1.34],[-2.05,1.41],[0.12,1.38]],lf:[[0.66,0.76,2.47],[-0.66,0.76,2.47]],lr:[[0.62,0.98,-2.52],[-0.62,0.98,-2.52]]}};
const CYL=new THREE.CylinderGeometry(1,1,1,12);CYL.rotateZ(Math.PI/2);
function extrudeProfile(pts,width,bevel){const sh=new THREE.Shape();pts.forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));
  const bt=bevel?0.06:0;const g=new THREE.ExtrudeGeometry(sh,{depth:width-2*bt,bevelEnabled:!!bevel,bevelThickness:bt,bevelSize:bevel?0.05:0,bevelSegments:2,steps:1,curveSegments:1});
  g.rotateY(-Math.PI/2);g.translate((width-2*bt)/2,0,0);return g;}
function buildCar(type,opts){opts=opts||{};const T=TYPES[type];const paint=new GB(),glass=new GB(),dark=new GB(),lit=new GB(),tail=new GB();const I=new THREE.Matrix4();
  paint.add(extrudeProfile(T.body,T.wid,true),I,white);glass.add(extrudeProfile(T.glass,T.wid-(T.glassWide?-0.02:0.14),!T.glassWide),I,white);
  if(T.roof)paint.add(extrudeProfile(T.roof,T.wid-0.12,false),I,white);
  if(opts.stripe)for(const s of[-1,1])box(paint,s*(T.wid/2+0.005),0.66,0.4,0.01,0.12,1.7,C(opts.stripe),0,0.38*s);
  const K=C('#111214'),G=C('#8e9499');
  if(!opts.noWheels)for(const z of T.wz)for(const s of[-1,1]){const x=s*(T.wid/2-0.14);dark.add(CYL,mat4(x,T.wr,z,0.23,T.wr,T.wr),K);dark.add(CYL,mat4(x+s*0.02,T.wr,z,0.2,T.wr*0.6,T.wr*0.6),G);}
  box(dark,0,0.4,T.len/2-0.02,T.wid-0.1,0.16,0.08,K);box(dark,0,0.4,-T.len/2+0.02,T.wid-0.1,0.16,0.08,K);
  for(const p of T.lf)box(lit,p[0],p[1],p[2],0.34,0.13,0.05,C('#fff6e0'));for(const p of T.lr)box(tail,p[0],p[1],p[2],0.32,0.13,0.05,white);
  if(opts.taxiLight)box(lit,0,(T.roof?T.roof[2][1]:1.5)+0.08,-0.3,0.4,0.12,0.16,C('#38ff7c'));
  return{paint,glass,dark,lit,tail,len:T.len,wid:T.wid};}
function buildBus(){const paint=new GB(),glass=new GB(),dark=new GB(),lit=new GB(),tail=new GB();const L=11.8,W=2.5,R=C('#c8102e'),Wt=C('#f3f1ec');
  box(paint,0,1.72,0,W,2.6,L,R);box(paint,0,3.1,0,W-0.16,0.2,L-0.4,Wt);box(paint,0,0.55,0,W+0.01,0.3,L-0.2,C('#2c2c2e'));
  box(glass,0,2.05,-0.2,W+0.02,1.05,L-1.6,white);box(glass,0,1.9,L/2+0.005,W-0.2,1.5,0.02,white);
  const K=C('#111214');for(const z of[3.9,-3.6])for(const s of[-1,1])dark.add(CYL,mat4(s*1.08,0.5,z,0.3,0.5,0.5),K);
  for(const s of[-1,1])box(lit,s*0.85,0.95,L/2+0.01,0.4,0.18,0.04,C('#fff6e0'));box(lit,0,2.85,L/2+0.02,1.4,0.24,0.04,C('#ffb000'));
  for(const s of[-1,1])box(tail,s*0.95,1.0,-L/2-0.01,0.3,0.4,0.04,white);return{paint,glass,dark,lit,tail,len:L,wid:W};}
const glassMat=std({color:C('#0d141b'),roughness:0.06,metalness:0.9,envMapIntensity:1.3});
const darkMat=std({vertexColors:true,roughness:0.75,envMapIntensity:0.3});
const litMat=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
const tailMat=new THREE.MeshBasicMaterial({color:C('#8a120c'),toneMapped:false});
const paintCache={};const paintMat=hex=>paintCache[hex]||(paintCache[hex]=std({color:C(hex),vertexColors:true,roughness:0.3,metalness:0.55,envMapIntensity:1.15}));
const PAINTS=['#c1c5ca','#2c3a4f','#8f1d22','#ecebe6','#1c1d20','#5a6b78','#7c7364','#204f3c','#d2cdbf','#303844','#a3342b','#e9e7e1','#9ea4aa','#151618','#3d5a80'];
const geoCache={};
function carGeos(kind,opts){const k=kind+'|'+(opts?JSON.stringify(opts):'');if(geoCache[k])return geoCache[k];const b=kind==='bus'?buildBus():buildCar(kind,opts);
  return geoCache[k]={paint:b.paint.geo(),glass:b.glass.geo(),dark:b.dark.geo(),lit:b.lit.geo(),tail:b.tail.geo(),len:b.len,wid:b.wid};}
const shadowGeo=new THREE.PlaneGeometry(1,1);shadowGeo.rotateX(-Math.PI/2);
const shadowMat=new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:0.8});
function carGroup(kind,paint,opts){const g=carGeos(kind,opts);const grp=new THREE.Group();const body=new THREE.Group();grp.add(body);
  body.add(new THREE.Mesh(g.paint,paintMat(paint)),new THREE.Mesh(g.glass,glassMat),new THREE.Mesh(g.dark,darkMat),new THREE.Mesh(g.lit,litMat),new THREE.Mesh(g.tail,tailMat));
  const sh=new THREE.Mesh(shadowGeo,shadowMat);sh.scale.set(g.wid+0.9,1,g.len+0.9);sh.position.y=0.04;grp.add(sh);scene.add(grp);return{grp,body,len:g.len,wid:g.wid};}

/* =========================================================
   VEHÍCULOS DEL JUGADOR: todoterreno, Yamaha TMAX, Honda Africa Twin y F1
   (diseños propios, con formas redondeadas)
   ========================================================= */
const player={x:0,z:0,h:0,vx:0,vz:0,steer:0,braking:false,pitch:0,roll:0,lastFs:0,acc:0,gy:0,slope:0,r:0,lean:0,pv:0,rv:0,ax:0,ay:0};
const pg=new THREE.Group();scene.add(pg);
const _up=new THREE.Vector3(0,1,0),_dir=new THREE.Vector3(),_qq=new THREE.Quaternion(),_mm=new THREE.Matrix4(),_pp=new THREE.Vector3(),_ss=new THREE.Vector3();
// caja de esquinas redondeadas (esfera estirada: normales suaves y sin aristas)
const rboxCache={};
function rboxGeo(w,h,d,r){r=Math.min(r,w/2-0.002,h/2-0.002,d/2-0.002);const k=[w,h,d,r].map(v=>v.toFixed(3)).join(',');if(rboxCache[k])return rboxCache[k];
  const g=new THREE.SphereGeometry(r,18,11,Math.PI/18);const p=g.attributes.position;const hx=w/2-r,hy=h/2-r,hz=d/2-r;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);p.setXYZ(i,x+Math.sign(x)*hx,y+Math.sign(y)*hy,z+Math.sign(z)*hz);}
  g.computeBoundingSphere();return rboxCache[k]=g;}
function rbox(gb,x,y,z,w,h,d,r,col,ry,rx,rz){gb.add(rboxGeo(w,h,d,r),mat4(x,y,z,1,1,1,ry,rx,rz),col);}
const CAPS=new THREE.CapsuleGeometry(0.5,1,6,14),SPH=new THREE.SphereGeometry(1,20,14),CYLV=new THREE.CylinderGeometry(0.5,0.5,1,20);
// pieza redondeada entre dos puntos: tubos, brazos, piernas
function limb(gb,a,b,rad,col,geo){_dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const L=_dir.length()||0.001;_dir.multiplyScalar(1/L);_qq.setFromUnitVectors(_up,_dir);
  if(geo){_mm.compose(_pp.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),_qq,_ss.set(rad*2,L,rad*2));gb.add(geo,_mm,col);return;}
  // cápsula: el cuerpo mide 1 y las semiesferas 0.5 → se ajusta para que llegue justo de a a b
  const body=Math.max(0.001,L-2*rad);_mm.compose(_pp.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),_qq,_ss.set(rad*2,body,rad*2));
  const g=CAPS.clone();const pa=g.attributes.position;for(let i=0;i<pa.count;i++){const y=pa.getY(i);const s=Math.sign(y);if(Math.abs(y)>0.5)pa.setY(i,s*0.5+(y-s*0.5)*(rad*2/body));}
  gb.add(g,_mm,col);}
// perfil lateral (z, y) con esquinas redondeadas, extruido a lo ancho con biselado suave
function roundPoly(pts,r){const out=[];const n=pts.length;for(let i=0;i<n;i++){const p=pts[i],a=pts[(i-1+n)%n],b=pts[(i+1)%n];const rr=Array.isArray(r)?r[i]:r;
    const da=Math.hypot(a[0]-p[0],a[1]-p[1]),db=Math.hypot(b[0]-p[0],b[1]-p[1]);const t=Math.min(rr,da*0.45,db*0.45);
    const p1=[p[0]+(a[0]-p[0])/da*t,p[1]+(a[1]-p[1])/da*t],p2=[p[0]+(b[0]-p[0])/db*t,p[1]+(b[1]-p[1])/db*t];
    for(let k=0;k<=5;k++){const u=k/5;const q=[(1-u)*(1-u)*p1[0]+2*(1-u)*u*p[0]+u*u*p2[0],(1-u)*(1-u)*p1[1]+2*(1-u)*u*p[1]+u*u*p2[1]];out.push(q);}}
  return out;}
function sideExtrude(pts,width,r,bev){const P=roundPoly(pts,r);const sh=new THREE.Shape();P.forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));
  const b=bev||0.04;const g=new THREE.ExtrudeGeometry(sh,{depth:width-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:4,steps:1,curveSegments:6});
  g.rotateY(-Math.PI/2);g.translate((width-2*b)/2,0,0);g.computeVertexNormals();return g;}
// neumático con hombros redondeados (torno) y llanta
function tireGeo(R,w){const t=w*0.5,pts=[];const ri=R-w*0.75;pts.push(new THREE.Vector2(ri,-t*0.9));
  for(let k=0;k<=8;k++){const a=-Math.PI/2+k/8*Math.PI/2;pts.push(new THREE.Vector2(R-t*0.5+Math.cos(a)*t*0.5,-t*0.5+Math.sin(a)*t*0.5));}
  for(let k=0;k<=8;k++){const a=k/8*Math.PI/2;pts.push(new THREE.Vector2(R-t*0.5+Math.cos(a)*t*0.5,t*0.5+Math.sin(a)*t*0.5));}
  pts.push(new THREE.Vector2(ri,t*0.9));const g=new THREE.LatheGeometry(pts,40);g.rotateZ(Math.PI/2);g.computeVertexNormals();return g;}
function wheelMesh(R,w,rimHex,style){const g=new THREE.Group();g.add(new THREE.Mesh(tireGeo(R,w),std({color:C('#151515'),roughness:0.88,side:THREE.DoubleSide})));
  const rimM=std({color:C(rimHex),roughness:0.32,metalness:0.75,envMapIntensity:1.2});const rr=R-w*0.72;
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(rr,rr,w*0.86,32,1,true),std({color:C('#2a2b2e'),roughness:0.5,metalness:0.6,side:THREE.DoubleSide}));barrel.rotation.z=Math.PI/2;g.add(barrel);
  const lip=new THREE.Mesh(new THREE.TorusGeometry(rr,0.012,8,40),rimM);lip.rotation.y=Math.PI/2;lip.position.x=w*0.42;g.add(lip);
  const hub=new THREE.Mesh(CYLV,rimM);hub.scale.set(rr*0.32,w*0.5,rr*0.32);hub.rotation.z=Math.PI/2;hub.position.x=w*0.18;g.add(hub);
  if(style==='spokes'){const sm=std({color:C('#c9cdd1'),roughness:0.3,metalness:0.9});for(let k=0;k<28;k++){const s=new THREE.Mesh(CYLV,sm);s.scale.set(0.005,rr*1.96,0.005);s.rotation.x=k/28*Math.PI+(k%2?0.06:-0.06);s.position.x=(k%2?0.02:-0.02);g.add(s);}}
  else{const n=style==='car'?5:6;for(let k=0;k<n;k++)for(const o of style==='car'?[-0.13,0.13]:[0]){const s=new THREE.Mesh(rboxGeo(0.03,rr*0.95,style==='car'?0.035:0.05,0.012),rimM);
      const a=k/n*Math.PI*2+o;s.position.set(w*0.3,Math.cos(a)*rr*0.5,Math.sin(a)*rr*0.5);s.rotation.x=a;g.add(s);}}
  const disc=new THREE.Mesh(CYLV,std({color:C('#a9adb1'),roughness:0.3,metalness:0.9}));disc.scale.set(rr*1.5,0.008,rr*1.5);disc.rotation.z=Math.PI/2;disc.position.x=style==='car'?w*0.05:-(w/2+0.015);g.add(disc);
  return g;}
const paintPhys=hex=>new THREE.MeshPhysicalMaterial({color:C(hex),vertexColors:true,metalness:0.45,roughness:0.28,clearcoat:1,clearcoatRoughness:0.04,envMapIntensity:1.5});
const vstd=(o)=>std(Object.assign({vertexColors:true,roughness:0.6,envMapIntensity:0.6},o||{}));
const outGlass=new THREE.MeshPhysicalMaterial({color:C('#0b1219'),metalness:0.2,roughness:0.03,clearcoat:1,envMapIntensity:1.8,transparent:true,opacity:0.92});
const addMesh=(grp,gb,mat)=>{if(!gb.i.length)return null;const x=new THREE.Mesh(gb.geo(),mat);grp.add(x);return x;};
const glow=hex=>new THREE.MeshBasicMaterial({color:C(hex),toneMapped:false});

/* ---------- todoterreno negro ---------- */
function buildSUV(){const root=new THREE.Group(),tilt=new THREE.Group();root.add(tilt);const W=C('#ffffff');
  const P=new GB(),K=new GB(),Ch=new GB(),Li=new GB(),Tl=new GB(),In=new GB(),InS=new GB(),Amb=new GB();
  const BLK=C('#0d0e10'),TRIM=C('#16171a'),CHR=C('#cfd3d6');
  // carrocería inferior con capó y cabina, perfiles redondeados
  // carrocería hueca por dentro: capó, zaga y laterales por separado (el habitáculo queda abierto para la vista interior)
  P.add(sideExtrude([[0.8,0.46],[2.12,0.46],[2.16,0.78],[2.1,1.17],[0.8,1.25]],1.86,[0.02,0.12,0.1,0.14,0.02],0.06),new THREE.Matrix4(),W);
  P.add(sideExtrude([[-2.16,0.8],[-2.12,0.46],[-1.9,0.46],[-1.9,1.25],[-2.1,1.25]],1.86,[0.1,0.12,0.02,0.02,0.12],0.06),new THREE.Matrix4(),W);
  for(const s of[-1,1])P.add(sideExtrude([[-1.96,0.46],[0.86,0.46],[0.86,1.25],[-1.96,1.25]],0.1,0.02,0.03),mat4(s*0.88,0,0,1,1,1),W);
  rbox(K,0,0.5,-0.55,1.8,0.06,2.8,0.02,TRIM);
  P.add(sideExtrude([[-1.95,1.2],[0.86,1.2],[0.62,1.84],[-1.9,1.84]],1.76,[0.04,0.06,0.1,0.1],0.05),new THREE.Matrix4(),W);
  // pasos de rueda redondeados
  for(const z of[1.36,-1.36])for(const s of[-1,1]){const fl=new THREE.TorusGeometry(0.5,0.075,10,24,Math.PI);fl.rotateY(Math.PI/2);fl.scale(1,1,1.05);K.add(fl,mat4(s*0.94,0.43,z,1,1,1),TRIM);
    rbox(K,s*0.93,0.43,z,0.12,0.1,1.1,0.04,TRIM);}
  // estribos, molduras, tiradores
  for(const s of[-1,1]){rbox(K,s*0.98,0.42,0,0.18,0.06,1.6,0.03,TRIM);rbox(Ch,s*1.04,0.455,0,0.06,0.012,1.55,0.006,CHR);
    rbox(K,s*0.935,0.98,-0.1,0.02,0.02,3.4,0.008,BLK);for(const z of[0.25,-0.75])rbox(Ch,s*0.95,1.1,z,0.03,0.035,0.18,0.015,CHR);
    // retrovisores
    limb(K,[s*0.9,1.32,0.72],[s*1.02,1.34,0.68],0.025,TRIM);rbox(P,s*1.1,1.36,0.66,0.16,0.14,0.08,0.04,W,s*0.15);rbox(Li,s*1.12,1.31,0.7,0.1,0.015,0.02,0.007,C('#ffb000'));}
  // frontal: faros rectangulares LED, parrilla horizontal, paragolpes y protector
  for(const s of[-1,1]){rbox(K,s*0.6,0.98,2.14,0.42,0.16,0.06,0.04,BLK);rbox(Li,s*0.6,1.0,2.17,0.36,0.035,0.02,0.015,W);rbox(Li,s*0.6,0.95,2.165,0.32,0.012,0.02,0.006,C('#bfe4ff'));
    rbox(Li,s*0.86,0.82,2.08,0.08,0.03,0.04,0.012,C('#ffb000'));}
  rbox(K,0,0.9,2.14,0.66,0.3,0.06,0.05,BLK);for(let k=0;k<4;k++)rbox(Ch,0,0.8+k*0.066,2.17,0.6,0.016,0.02,0.008,C('#3a3d42'));
  rbox(K,0,0.6,2.16,1.84,0.24,0.18,0.08,TRIM);rbox(Ch,0,0.5,2.18,0.9,0.05,0.12,0.03,C('#8e9399'));
  // trasera: pilotos verticales y paragolpes
  for(const s of[-1,1]){rbox(Tl,s*0.82,1.0,-2.14,0.12,0.42,0.05,0.04,W);}rbox(K,0,0.6,-2.15,1.84,0.22,0.16,0.07,TRIM);
  rbox(K,0,1.5,-1.93,1.4,0.03,0.02,0.01,BLK);rbox(Li,0,0.62,-2.24,0.08,0.06,0.02,0.01,W);
  for(const s of[-1,1])limb(Ch,[s*0.5,0.42,-2.0],[s*0.5,0.4,-2.22],0.045,C('#9aa0a6'),CYLV);
  for(const x of[-0.35,0.35])limb(K,[x-0.3,1.28,0.95],[x+0.32,1.3,0.93],0.012,BLK);rbox(K,0,1.27,0.97,1.5,0.03,0.06,0.015,BLK);
  limb(K,[0.1,1.4,-2.0],[0.55,1.42,-2.0],0.01,BLK);rbox(K,0.02,1.86,-1.2,0.06,0.06,0.16,0.03,BLK);
  for(const s of[-1,1]){for(const z of[0.6,-0.47,-1.62])rbox(K,s*0.932,0.85,z,0.012,0.7,0.012,0.004,BLK);rbox(K,s*0.882,1.52,-0.48,0.012,0.6,0.07,0.006,BLK);
    rbox(Li,s*0.94,0.98,1.62,0.012,0.03,0.09,0.008,C('#ffb000'));}
  rbox(K,-0.93,1.0,-1.55,0.012,0.1,0.14,0.03,TRIM);
  {const pt=canvasTex(256,56,g=>{g.fillStyle='#f4f4f0';g.fillRect(0,0,256,56);g.fillStyle='#1d3fa8';g.fillRect(0,0,30,56);g.fillStyle='#fff';g.font='bold 18px Arial';g.textAlign='center';g.fillText('E',15,46);
     g.strokeStyle='#111';g.lineWidth=3;g.strokeRect(1.5,1.5,253,53);g.fillStyle='#111';g.font='bold 38px Arial';g.fillText('7711 MXC',146,42);});
   for(const [z,ry] of[[2.255,0],[-2.255,Math.PI]]){const pl=new THREE.Mesh(new THREE.PlaneGeometry(0.52,0.115),new THREE.MeshStandardMaterial({map:pt,roughness:0.4}));pl.position.set(0,z>0?0.62:0.68,z);pl.rotation.y=ry;tilt.add(pl);}}
  // cristales (planos que solo se ven desde fuera)
  const glassG=new THREE.Group();tilt.add(glassG);
  const pane=(pts,mat4x)=>{const sh=new THREE.Shape();roundPoly(pts,0.05).forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));const g=new THREE.ShapeGeometry(sh);g.applyMatrix4(mat4x);glassG.add(new THREE.Mesh(g,outGlass));};
  for(const s of[-1,1]){const m=new THREE.Matrix4().makeRotationY(s>0?Math.PI/2:-Math.PI/2);m.setPosition(s*0.886,0,0);
    // en la rotación Y, la x de la forma pasa a ser -z (s>0) o z (s<0)
    const zz=z=>s>0?-z:z;pane([[zz(0.5),1.3],[zz(-0.42),1.3],[zz(-0.42),1.78],[zz(0.3),1.78]].map(p=>p),m);pane([[zz(-0.55),1.3],[zz(-1.78),1.3],[zz(-1.76),1.78],[zz(-0.55),1.78]],m);}
  {const a=new THREE.Vector3(0,1.25,0.88),b=new THREE.Vector3(0,1.82,0.64);const L=a.distanceTo(b);const g=new THREE.PlaneGeometry(1.58,L*0.92);const m=new THREE.Matrix4();
    const ang=Math.atan2(b.z-a.z,b.y-a.y);m.makeRotationX(ang);m.setPosition(0,(a.y+b.y)/2,(a.z+b.z)/2+0.055);g.applyMatrix4(m);glassG.add(new THREE.Mesh(g,outGlass));}
  {const g=new THREE.PlaneGeometry(1.3,0.42);g.rotateY(Math.PI);g.translate(0,1.56,-1.985);glassG.add(new THREE.Mesh(g,outGlass));}
  const inGlass=new THREE.MeshStandardMaterial({color:C('#a9bccb'),transparent:true,opacity:0.08,roughness:0.04,metalness:0.2,envMapIntensity:1.5,depthWrite:false});
  const paneIn=(pts,m4)=>{const sh=new THREE.Shape();roundPoly(pts,0.05).forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));const g=new THREE.ShapeGeometry(sh);g.applyMatrix4(m4);glassG.add(new THREE.Mesh(g,inGlass));};
  for(const s of[-1,1]){const m=new THREE.Matrix4().makeRotationY(s>0?-Math.PI/2:Math.PI/2);m.setPosition(s*0.872,0,0);const zz=z=>s>0?z:-z;
    paneIn([[zz(0.5),1.3],[zz(-0.42),1.3],[zz(-0.42),1.78],[zz(0.3),1.78]],m);paneIn([[zz(-0.55),1.3],[zz(-1.78),1.3],[zz(-1.76),1.78],[zz(-0.55),1.78]],m);}
  {const g=new THREE.PlaneGeometry(1.58,0.6);g.rotateY(Math.PI);g.rotateX(-0.4);g.translate(0,1.535,0.74);glassG.add(new THREE.Mesh(g,inGlass));}
  {const g=new THREE.PlaneGeometry(1.3,0.42);g.translate(0,1.56,-1.93);glassG.add(new THREE.Mesh(g,inGlass));}
  /* ---- habitáculo completo (lo que se ve desde dentro) ---- */
  const DASH=C('#17181b'),DASH2=C('#222327'),LEA=C('#cbc2b1'),LEAD=C('#9c9384'),STI=C('#b3a995'),PIP=C('#2a2b2f'),ALU=C('#a3a9af'),HL=C('#a8a193'),HLD=C('#8b8478'),CARP=C('#141414'),PB=C('#0c0d0f');
  // salpicadero con perfil curvo, almohadillado superior y costura
  In.add(sideExtrude([[0.36,0.9],[0.44,0.96],[0.4,1.16],[0.5,1.27],[0.92,1.27],[0.96,1.2],[0.96,0.9]],1.72,[0.03,0.05,0.08,0.06,0.04,0.04,0.03],0.05),new THREE.Matrix4(),DASH);
  rbox(In,0,1.268,0.7,1.66,0.03,0.38,0.012,DASH2);rbox(In,0,1.255,0.505,1.6,0.006,0.006,0.003,STI);
  rbox(In,0,1.0,0.43,1.62,0.012,0.04,0.006,ALU);                                                         // moldura de aluminio
  rbox(In,-0.42,1.06,0.425,0.62,0.004,0.012,0.002,PB);rbox(In,-0.42,1.13,0.42,0.06,0.02,0.02,0.008,ALU); // guantera
  // cuadro y pantalla multimedia en una sola pieza, con visera
  rbox(In,0.12,1.3,0.39,1.06,0.24,0.05,0.03,C('#0e0f11'));rbox(In,0.12,1.43,0.41,1.1,0.035,0.12,0.015,DASH);
  // aireadores rectangulares con lamas
  for(const x of[-0.72,-0.12,0.12,0.72]){rbox(In,x,1.1,0.4,0.15,0.1,0.05,0.035,ALU);rbox(InS,x,1.1,0.374,0.12,0.075,0.006,0.025,PB);for(let k=0;k<3;k++)rbox(In,x,1.08+k*0.02,0.371,0.11,0.005,0.008,0.002,ALU);}
  // consola central: mandos de clima, selector, posavasos, reposabrazos
  rbox(In,0,0.98,0.41,0.34,0.1,0.05,0.025,DASH2);for(let k=0;k<6;k++)rbox(Amb,-0.12+k*0.048,0.98,0.383,0.03,0.012,0.004,0.004,W);
  rbox(In,0,0.82,0.05,0.32,0.36,0.82,0.07,DASH);rbox(In,0,1.005,0.1,0.29,0.012,0.55,0.006,PB);
  limb(InS,[0.06,1.01,0.22],[0.06,1.08,0.18],0.018,ALU);rbox(In,0.06,1.09,0.17,0.05,0.035,0.07,0.02,DASH2);
  for(const x of[-0.06,0.06])rbox(InS,x,1.012,-0.02,0.075,0.006,0.075,0.03,PB);rbox(In,-0.06,1.015,0.15,0.1,0.01,0.12,0.02,DASH2);
  rbox(In,0,1.02,-0.45,0.3,0.11,0.5,0.05,LEA);rbox(In,0,1.077,-0.45,0.26,0.004,0.44,0.003,STI);
  // pedales
  for(const [x,w] of[[0.48,0.06],[0.36,0.1]])rbox(InS,x,0.68,0.62,w,0.1,0.015,0.008,ALU,0,0.5);rbox(In,0.38,0.565,0.35,0.5,0.01,0.5,0.005,CARP);
  // puertas: panel bicolor, reposabrazos, tirador, altavoz, botonera y tira de luz
  for(const s of[-1,1])for(const [zc,len] of[[0.0,1.0],[-1.12,0.95]]){const x=s*0.86;
    rbox(In,x,0.84,zc,0.08,0.42,len,0.04,DASH);rbox(In,x,1.13,zc,0.09,0.2,len,0.04,LEA);rbox(In,x-s*0.035,1.235,zc,0.06,0.04,len,0.02,DASH2);
    rbox(In,x-s*0.04,1.0,zc-0.05,0.08,0.05,len*0.55,0.025,LEA);rbox(In,x-s*0.035,1.03,zc-0.05,0.004,0.004,len*0.5,0.002,STI);
    rbox(InS,x-s*0.045,1.12,zc+len*0.3,0.02,0.03,0.12,0.012,ALU);
    const sp=new THREE.CylinderGeometry(0.075,0.075,0.012,24);sp.rotateZ(Math.PI/2);InS.add(sp,mat4(x-s*0.042,0.78,zc+len*0.28,1,1,1),PB);
    const ring=new THREE.TorusGeometry(0.075,0.006,6,24);ring.rotateY(Math.PI/2);InS.add(ring,mat4(x-s*0.045,0.78,zc+len*0.28,1,1,1),ALU);
    rbox(Amb,x-s*0.041,1.06,zc,0.004,0.006,len*0.85,0.003,W);
    if(zc===0)for(let k=0;k<4;k++)rbox(InS,x-s*0.06,1.03,zc-0.05+k*0.05,0.03,0.008,0.035,0.006,ALU);}
  // pilares, marcos de ventanillas y techo forrado
  for(const s of[-1,1]){limb(In,[s*0.84,1.26,0.86],[s*0.8,1.78,0.63],0.05,HL);rbox(In,s*0.845,1.5,-0.485,0.08,0.52,0.12,0.03,HL);rbox(In,s*0.845,1.52,-1.86,0.08,0.5,0.16,0.03,HL);
    rbox(In,s*0.83,1.77,-0.62,0.1,0.06,2.6,0.025,HL);rbox(In,s*0.845,1.275,-0.62,0.09,0.05,2.6,0.02,DASH2);
    rbox(In,s*0.76,1.735,-0.05,0.04,0.02,0.2,0.01,HLD);rbox(In,s*0.76,1.735,-1.2,0.04,0.02,0.2,0.01,HLD);                    // asideros
    limb(In,[s*0.82,1.66,-0.52],[-s*0.05+s*0.4-s*0.22,0.98,-0.66],0.022,PIP);}                                               // cinturones
  rbox(In,0,1.79,-0.62,1.68,0.025,2.56,0.012,HL);rbox(In,0,1.76,0.52,1.62,0.05,0.24,0.025,HL);for(const z of[-0.2,-1.0])rbox(In,0,1.775,z,1.5,0.004,0.004,0.002,HLD);
  rbox(Amb,0,1.772,-0.2,0.18,0.008,0.08,0.004,C('#fff2d6'));
  // portón trasero por dentro
  rbox(In,0,1.785,-1.92,1.6,0.04,0.07,0.02,HL);rbox(In,0,1.3,-1.93,1.62,0.1,0.09,0.03,DASH2);for(const s of[-1,1])rbox(In,s*0.74,1.55,-1.93,0.16,0.48,0.07,0.03,HL);
  rbox(In,0,0.88,-1.99,1.7,0.8,0.05,0.03,DASH);rbox(In,0,0.6,-1.7,1.6,0.04,0.55,0.01,CARP);
  // parasoles y retrovisor interior
  for(const s of[-1,1]){rbox(In,s*0.38,1.735,0.46,0.42,0.025,0.2,0.012,LEA,0,0.2);rbox(InS,s*0.38,1.722,0.44,0.14,0.004,0.06,0.002,C('#58626b'),0,0.2);}
  rbox(In,0,1.68,0.55,0.26,0.07,0.03,0.025,DASH);limb(In,[0,1.77,0.55],[0,1.71,0.55],0.012,DASH);rbox(InS,0,1.68,0.535,0.23,0.055,0.004,0.02,C('#5b6670'));
  // asientos delanteros con orejetas, acolchado y reposacabezas
  for(const s of[-1,1]){const x=s*0.4;
    rbox(In,x,0.66,-0.5,0.54,0.12,0.54,0.06,LEA);for(const o of[-1,1])rbox(In,x+o*0.24,0.7,-0.5,0.08,0.13,0.52,0.04,LEAD);
    rbox(In,x,1.02,-0.82,0.5,0.68,0.12,0.06,LEA,0,-0.12);for(const o of[-1,1])rbox(In,x+o*0.24,1.0,-0.8,0.08,0.62,0.16,0.04,LEAD,0,-0.12);
    for(let k=0;k<5;k++)rbox(In,x,0.82+k*0.1,-0.75+k*0.012,0.4,0.004,0.004,0.002,STI,0,-0.12);
    rbox(In,x,1.48,-0.9,0.28,0.2,0.1,0.05,LEA);for(const o of[-1,1])limb(InS,[x+o*0.07,1.36,-0.89],[x+o*0.07,1.4,-0.89],0.008,ALU);
    rbox(In,x,0.56,-0.5,0.5,0.04,0.5,0.02,CARP);}
  // banqueta trasera para tres
  rbox(In,0,0.66,-1.38,1.56,0.13,0.5,0.06,LEA);rbox(In,0,1.0,-1.62,1.56,0.62,0.12,0.06,LEA,0,-0.1);
  for(const x of[-0.52,0,0.52])rbox(In,x,1.4,-1.7,0.26,0.17,0.09,0.045,LEA);rbox(In,0,0.55,-0.6,1.7,0.03,2.6,0.01,CARP);
  // tiras de luz ambiente bajo el salpicadero
  rbox(Amb,0,0.98,0.43,1.58,0.006,0.008,0.003,W);
  // pantalla doble del salpicadero (se redibuja con la velocidad)
  const dc=document.createElement('canvas');dc.width=1024;dc.height=220;const dtex=new THREE.CanvasTexture(dc);dtex.colorSpace=THREE.SRGBColorSpace;dtex.anisotropy=4;
  const scr=new THREE.Mesh(new THREE.PlaneGeometry(1.0,0.215),new THREE.MeshBasicMaterial({map:dtex,toneMapped:false}));scr.position.set(0.12,1.3,0.362);scr.rotation.set(0,Math.PI,0);tilt.add(scr);
  function drawDash(kmh,rpm,gear,street){const g=dc.getContext('2d');g.fillStyle='#04060a';g.fillRect(0,0,1024,220);
    const gauge=(cx,v,max,lab,unit,red)=>{g.lineWidth=7;g.strokeStyle='#1d2733';g.beginPath();g.arc(cx,118,88,Math.PI*0.75,Math.PI*2.25);g.stroke();
      g.strokeStyle=red?'#ff6a3d':'#59b8ff';g.beginPath();g.arc(cx,118,88,Math.PI*0.75,Math.PI*0.75+Math.PI*1.5*clamp(v/max,0,1));g.stroke();
      g.fillStyle='#e8eef5';g.font='600 46px Arial';g.textAlign='center';g.fillText(lab,cx,130);g.font='16px Arial';g.fillStyle='#8b9aaa';g.fillText(unit,cx,160);};
    gauge(130,kmh,240,String(Math.round(kmh)),'km/h');gauge(370,rpm,7000,(rpm/1000).toFixed(1),'x1000 rpm',rpm>5800);
    g.fillStyle='#e8eef5';g.font='700 40px Arial';g.textAlign='center';g.fillText(gear,250,212);
    g.fillStyle='#0b1622';g.fillRect(520,14,490,192);g.strokeStyle='#26405c';g.lineWidth=2;g.strokeRect(520,14,490,192);
    g.fillStyle='#59b8ff';g.font='600 22px Arial';g.textAlign='left';g.fillText('Navegación',540,48);g.fillStyle='#c9d6e3';g.font='20px Arial';g.fillText(street||CFG.name,540,84);
    g.fillStyle='#2a3d52';for(let k=0;k<5;k++)g.fillRect(540,104+k*18,430-k*50,8);dtex.needsUpdate=true;}
  drawDash(0,800,'P',CFG.startStreet);
  // volante con aro de cuero, radios y manos del conductor
  const wheelG=new THREE.Group();wheelG.position.set(0.38,1.17,0.2);wheelG.rotation.x=0.42;tilt.add(wheelG);const SW=new GB(),SWa=new GB();
  {const t=new THREE.TorusGeometry(0.185,0.026,14,48);SW.add(t,new THREE.Matrix4(),C('#1a1a1c'));rbox(SW,0,0,0.02,0.11,0.1,0.06,0.04,C('#202124'));
   for(const a of[0,Math.PI,-Math.PI/2]){const x=Math.cos(a)*0.1,y=Math.sin(a)*0.1;rbox(SWa,x*0.9,y*0.9,0.01,a===-Math.PI/2?0.04:0.12,a===-Math.PI/2?0.12:0.035,0.02,0.012,ALU,0,0,0);}
   rbox(SW,0,-0.03,-0.04,0.07,0.07,0.12,0.03,C('#202124'));}
  addMesh(wheelG,SW,vstd({roughness:0.55}));addMesh(wheelG,SWa,vstd({roughness:0.25,metalness:0.8}));
  const SKIN=C('#c99a7a'),SLEEVE=C('#20242c');const handM=vstd({roughness:0.7});const hands=[];
  for(const s of[-1,1]){const hg=new GB();hg.add(SPH,mat4(0,0,0,0.045,0.04,0.055),SKIN);rbox(hg,0,0.02,-0.02,0.07,0.04,0.09,0.02,SKIN);const h=addMesh(wheelG,hg,handM);h.position.set(s*0.185,0.0,0.0);hands.push(h);}
  const armMat=std({color:SLEEVE,roughness:0.85});const armMesh=[0,1].map(()=>{const m=new THREE.Mesh(CAPS,armMat);tilt.add(m);return m;});
  const shoulder=[new THREE.Vector3(0.38-0.19,1.32,-0.4),new THREE.Vector3(0.38+0.19,1.32,-0.4)];
  const _hp=new THREE.Vector3(),_tp=new THREE.Vector3();
  function updateArms(){wheelG.updateMatrix();for(let i=0;i<2;i++){_hp.copy(hands[i].position);_hp.applyMatrix4(wheelG.matrix);const a=shoulder[i];
      _dir.subVectors(_hp,a);const L=_dir.length();_dir.normalize();armMesh[i].quaternion.setFromUnitVectors(_up,_dir);armMesh[i].position.copy(a).add(_hp).multiplyScalar(0.5);armMesh[i].scale.set(0.11,Math.max(0.05,L/2),0.11);}}
  addMesh(tilt,P,paintPhys('#0a0b0d'));addMesh(tilt,K,vstd({roughness:0.35,metalness:0.2,envMapIntensity:1}));addMesh(tilt,Ch,vstd({roughness:0.2,metalness:0.95,envMapIntensity:1.4}));
  addMesh(tilt,Li,litMat);const tailM=new THREE.MeshBasicMaterial({color:C('#8a120c'),toneMapped:false});addMesh(tilt,Tl,tailM);
  addMesh(tilt,In,vstd({roughness:0.75,envMapIntensity:0.35}));addMesh(tilt,InS,vstd({roughness:0.1,metalness:0.6}));addMesh(tilt,Amb,glow('#6fb6ff'));
  // ruedas (fuera del grupo inclinable: la carrocería balancea sobre ellas)
  const wheels=[];for(const [x,z] of[[0.8,1.36],[-0.8,1.36],[0.8,-1.36],[-0.8,-1.36]]){const pivot=new THREE.Group();pivot.position.set(x,0.4,z);const w=wheelMesh(0.4,0.27,'#121315','car');if(x<0)w.rotation.y=Math.PI;
    const spin=new THREE.Group();spin.add(w);pivot.add(spin);const cal=new THREE.Mesh(rboxGeo(0.06,0.17,0.24,0.03),std({color:C('#c4161c'),roughness:0.4}));cal.position.set(-Math.sign(x)*0.02,0.11,-0.05);pivot.add(cal);
    root.add(pivot);wheels.push({pivot,w:spin,r:0.4,front:z>0,steer:z>0});}
  const sh=new THREE.Mesh(shadowGeo,shadowMat);sh.scale.set(2.5,1,5.0);sh.position.y=0.04;root.add(sh);
  const out={root,tilt,wheels,tail:tailM,steerWheel:wheelG,updateArms,drawDash,eye:new THREE.Vector3(0.38,1.5,-0.3),fpPitch:-0.1,glass:glassG};
  const propias=[...tilt.children];let cargado=false;out.cargar=()=>{if(cargado)return;cargado=true;montarRS6(import.meta.env.BASE_URL+'modelos/rs6.glb',{root,tilt,wheels,propias,tail:tailM,vista:out,onListo:()=>{out.eye.set(0.42,1.14,-0.22);try{examinerFig.position.y=-0.27;}catch(e){}
    const aro=out.volante&&out.volante.aro;ponerPiloto(out,()=>({cadera:[0.38,0.46,-0.08],recline:0.32,espalda:-0.05,cabeza:0,
      manos:aro?[ancla(aro,[0.185,0.02,0]),ancla(aro,[-0.185,0.02,0])]:null,puno:[-0.35,0.1,0.93],codos:[0.35,-0.3,0],
      pies:[ancla(tilt,[0.48,0.24,0.8]),ancla(tilt,[0.28,0.24,0.8])],rodillas:[0.1,0.6,0.5],puntaPie:[0,0.5,0.85]}));}});};
  return out;}

/* ---------- piloto de moto ---------- */
function makeRider(o,suit){const gb=new GB(),hel=new GB(),vis=new GB();const J=C(suit.jacket),P=C(suit.pants),B=C(suit.boots),G=C(suit.gloves),A=C(suit.accent);
  for(const s of[-1,1]){const S=x=>[x[0]*s,x[1],x[2]];
    limb(gb,S(o.hip),S(o.knee),0.085,P);limb(gb,S(o.knee),S(o.foot),0.065,suit.tallBoots?B:P);
    rbox(gb,o.foot[0]*s,o.foot[1]-0.02,o.foot[2]+0.06,0.1,0.1,0.27,0.045,B);
    limb(gb,S(o.sh),S(o.elb),0.06,J);limb(gb,S(o.elb),S(o.hand),0.05,J);gb.add(SPH,mat4(o.hand[0]*s,o.hand[1],o.hand[2],0.055,0.048,0.065),G);
    limb(gb,S([o.sh[0]*0.9,o.sh[1]+0.01,o.sh[2]]),S([o.elb[0]*0.95,o.elb[1]+0.03,o.elb[2]]),0.062,A);gb.add(SPH,mat4(o.sh[0]*s,o.sh[1],o.sh[2],0.085,0.075,0.085),J);}
  limb(gb,[0,o.hip[1]+0.08,o.hip[2]],[0,o.sh[1]-0.06,o.sh[2]],0.17,J);gb.add(SPH,mat4(0,o.hip[1],o.hip[2]-0.02,0.19,0.12,0.16),P);
  limb(gb,[0,o.sh[1]-0.02,o.sh[2]],[0,o.head[1]-0.12,o.head[2]-0.02],0.05,C('#2b2b2b'));
  const hx=o.head;hel.add(SPH,mat4(hx[0],hx[1],hx[2],0.155,0.162,0.175),C(suit.helmet));hel.add(SPH,mat4(0,hx[1]-0.06,hx[2]-0.03,0.15,0.1,0.16),C(suit.helmet2));
  if(suit.mx){rbox(hel,0,hx[1]+0.1,hx[2]+0.17,0.24,0.025,0.17,0.012,C(suit.helmet2),0,-0.25);hel.add(SPH,mat4(0,hx[1]-0.1,hx[2]+0.13,0.07,0.06,0.09),C(suit.helmet));
    rbox(vis,0,hx[1]+0.02,hx[2]+0.155,0.21,0.07,0.04,0.03,C('#f08a2a'));rbox(gb,0,hx[1]+0.02,hx[2]+0.135,0.27,0.03,0.05,0.014,C('#1b1b1b'));}
  else{const v=new THREE.SphereGeometry(1,20,10,Math.PI/2-0.9,1.8,1.25,0.75);vis.add(v,mat4(0,hx[1]+0.01,hx[2]+0.012,0.162,0.168,0.182),C('#18202a'));}
  const g=new THREE.Group();g.add(new THREE.Mesh(gb.geo(),vstd({roughness:0.82,envMapIntensity:0.4})));
  const hm=new THREE.Mesh(hel.geo(),new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:0.25,metalness:0.1,clearcoat:1,clearcoatRoughness:0.05,envMapIntensity:1.2}));
  const vm=new THREE.Mesh(vis.geo(),vstd({roughness:0.05,metalness:0.6,envMapIntensity:1.6}));g.add(hm,vm);g.userData.head=[hm,vm];return g;}
function bikeTube(gb,pts,rad,col){const c=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],p[1],p[2])));gb.add(new THREE.TubeGeometry(c,24,rad,10,false),new THREE.Matrix4(),col);}

/* ---------- Yamaha TMAX: gris titanio, llantas bronce ---------- */
function buildScooter(){const root=new THREE.Group(),tilt=new THREE.Group();root.add(tilt);const W=C('#ffffff');
  const pt=new GB(),dk=new GB(),mt=new GB(),li=new GB(),tl=new GB();const DK=C('#1b1c1f'),SEAT=C('#26272a'),BR=C('#b07a3c'),GR=C('#3d4248');
  pt.add(sideExtrude([[-1.1,0.5],[-0.3,0.42],[0.35,0.42],[0.62,0.36],[0.98,0.78],[0.92,1.06],[0.62,1.12],[0.42,0.92],[0.3,0.55],[-0.2,0.58],[-0.62,0.84],[-1.12,0.94]],0.5,[0.08,0.1,0.1,0.12,0.14,0.12,0.08,0.12,0.06,0.12,0.12,0.1],0.07),new THREE.Matrix4(),W);
  dk.add(sideExtrude([[-0.95,0.86],[-0.2,0.84],[0.25,0.88],[0.24,0.96],[-0.55,0.96],[-0.7,1.06],[-0.92,1.08]],0.42,[0.04,0.05,0.04,0.04,0.08,0.05,0.04],0.05),new THREE.Matrix4(),SEAT);
  rbox(dk,0,0.4,0.03,0.42,0.06,0.62,0.03,DK);rbox(pt,0,0.5,0.0,0.22,0.16,0.5,0.07,GR);
  for(const s of[-1,1]){rbox(mt,s*0.255,0.66,-0.55,0.012,0.035,0.6,0.01,BR);rbox(li,s*0.17,0.95,0.93,0.16,0.04,0.04,0.018,W,s*0.35,-0.5);rbox(li,s*0.2,0.85,0.88,0.06,0.025,0.03,0.01,C('#ffb000'));}
  rbox(tl,0,0.96,-1.1,0.28,0.05,0.04,0.02,W);rbox(dk,0.13,0.42,-0.58,0.18,0.22,0.6,0.08,C('#2a2c30'));
  bikeTube(mt,[[0.24,0.42,-0.42],[0.27,0.5,-0.75],[0.27,0.62,-1.0]],0.07,C('#3a3d42'));rbox(mt,0.27,0.63,-1.04,0.13,0.13,0.06,0.06,C('#8e9399'));
  const steer=new THREE.Group();steer.position.set(0,0,0.8);tilt.add(steer);const sp=new GB(),sd=new GB(),sm=new GB();
  for(const s of[-1,1])limb(sm,[s*0.09,0.3,0],[s*0.09,0.92,-0.24],0.026,C('#d6d9dc'),CYLV);
  rbox(sp,0,0.62,0.03,0.14,0.05,0.44,0.025,W,0,0.1);
  bikeTube(sd,[[-0.36,1.1,-0.3],[-0.12,1.12,-0.27],[0.12,1.12,-0.27],[0.36,1.1,-0.3]],0.016,C('#202124'));
  for(const s of[-1,1]){limb(sd,[s*0.3,1.1,-0.3],[s*0.4,1.09,-0.32],0.022,DK);limb(sd,[s*0.28,1.13,-0.27],[s*0.36,1.4,-0.2],0.01,DK);rbox(sd,s*0.38,1.42,-0.18,0.15,0.09,0.04,0.035,DK);}
  rbox(sd,0,1.18,-0.2,0.42,0.14,0.08,0.05,C('#141518'),0,-0.6);
  addMesh(tilt,pt,paintPhys('#5d636a'));addMesh(tilt,dk,vstd({roughness:0.75}));addMesh(tilt,mt,vstd({roughness:0.28,metalness:0.85,envMapIntensity:1.3}));addMesh(tilt,li,litMat);
  const tailM=new THREE.MeshBasicMaterial({color:C('#8a120c'),toneMapped:false});addMesh(tilt,tl,tailM);
  addMesh(steer,sp,paintPhys('#5d636a'));addMesh(steer,sd,vstd({roughness:0.6}));addMesh(steer,sm,vstd({roughness:0.25,metalness:0.9}));
  {const s=new THREE.Mesh(sideExtrude([[0.3,0],[0.38,0],[0.1,0.46],[0.0,0.48]],0.48,0.04,0.01),std({color:C('#9fb4c4'),transparent:true,opacity:0.32,roughness:0.05,metalness:0.2}));s.position.set(0,1.0,-0.25);steer.add(s);}
  {const dc=canvasTex(256,96,g=>{g.fillStyle='#05070a';g.fillRect(0,0,256,96);g.strokeStyle='#3fa9ff';g.lineWidth=5;g.beginPath();g.arc(70,92,58,Math.PI*1.1,Math.PI*1.9);g.stroke();
    g.fillStyle='#dfe9f2';g.font='bold 34px Arial';g.textAlign='center';g.fillText('D',70,80);g.font='bold 22px Arial';g.fillText('12:00',190,42);g.fillStyle='#3fa9ff';g.fillRect(150,60,80,8);});
   const dp=new THREE.Mesh(new THREE.PlaneGeometry(0.34,0.11),new THREE.MeshBasicMaterial({map:dc,toneMapped:false}));dp.position.set(0,1.236,-0.243);dp.rotation.set(-(Math.PI/2+0.6),0,Math.PI);steer.add(dp);}
  const fw=wheelMesh(0.3,0.12,'#b07a3c','cast');fw.position.set(0,0.3,0);steer.add(fw);const rw=wheelMesh(0.3,0.15,'#b07a3c','cast');rw.position.set(0,0.3,-0.78);tilt.add(rw);
  const rider=makeRider({hip:[0.13,0.97,-0.32],knee:[0.18,0.99,0.12],foot:[0.17,0.46,0.24],sh:[0.19,1.47,-0.26],elb:[0.29,1.25,-0.02],hand:[0.36,1.11,0.5],head:[0,1.68,-0.22]},
    {jacket:'#2d3440',accent:'#c28a4a',pants:'#28344a',boots:'#1a1a1a',gloves:'#151515',helmet:'#e8e8e4',helmet2:'#2a2a2a'});tilt.add(rider);
  const sh=new THREE.Mesh(shadowGeo,shadowMat);sh.scale.set(1.0,1,2.6);sh.position.y=0.04;root.add(sh);
  const wheels=[{w:fw,r:0.3},{w:rw,r:0.3}];
  // TMAX 530 (modelo de Ritowelchapio, CC BY 4.0, recoloreado): sustituye a la carrocería dibujada en cuanto carga
  let cargado=false;const cargar=()=>{if(cargado)return;cargado=true;vehLoader().load(import.meta.env.BASE_URL+'modelos/tmax.glb',gl=>{
    const m=gl.scene;let fN=null,rN=null;
    m.traverse(o=>{if(o.name==='rueda_delantera')fN=o;if(o.name==='rueda_trasera')rN=o;
      if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material&&o.material.name==='piloto')o.material=tailM;}});
    for(const c of[...tilt.children])if(c!==rider)c.visible=false;for(const c of[...steer.children])c.visible=false;steer.visible=true;
    tilt.add(m);
    if(fN){const a=fN.position.clone();const sp2=new THREE.Group();sp2.position.set(0,a.y,a.z-steer.position.z);steer.add(sp2);fN.position.set(0,0,0);sp2.add(fN);wheels[0].w=sp2;wheels[0].r=0.284;}
    if(rN){const a=rN.position.clone();const sp3=new THREE.Group();sp3.position.copy(a);tilt.add(sp3);rN.position.set(0,0,0);sp3.add(rN);wheels[1].w=sp3;wheels[1].r=0.316;}
    rider.position.set(0,-0.1,-0.06);
    ponerPiloto(out,()=>({cadera:[0,0.86,-0.27],recline:0.04,espalda:0.2,cabeza:-0.1,manos:[ancla(tilt,[0.36,1.075,0.19]),ancla(tilt,[-0.36,1.075,0.19])],puno:[-0.1,-0.4,0.9],codos:[0.5,-0.1,0],
      pies:[ancla(tilt,[0.17,0.4,0.16]),ancla(tilt,[-0.17,0.4,0.16])],rodillas:[0.15,0.5,1],puntaPie:[0,0.1,1]}));
  },undefined,e=>console.warn('No se pudo cargar la TMAX, se queda la scooter dibujada',e));};
  const out={root,tilt,steer,rider,tail:tailM,wheels,eye:new THREE.Vector3(0,1.6,-0.18),fpPitch:-0.26,cargar};return out;}

/* ---------- moto trail (Honda Africa Twin azul; esta es la que se ve mientras carga el modelo) ---------- */
function buildCross(){const root=new THREE.Group(),tilt=new THREE.Group();root.add(tilt);const W=C('#ffffff');
  const pt=new GB(),dk=new GB(),mt=new GB(),ac=new GB();const DK=C('#1a1b1d'),AL=C('#c4c8cc'),T=C('#0b0c10');
  bikeTube(mt,[[0,1.0,0.5],[0,0.92,0.2],[0,0.84,-0.12]],0.035,AL);bikeTube(mt,[[0,0.98,0.5],[0,0.7,0.42],[0,0.42,0.26],[0,0.34,-0.05]],0.03,AL);
  for(const s of[-1,1]){bikeTube(mt,[[s*0.1,0.84,-0.12],[s*0.11,0.6,-0.14],[s*0.1,0.4,-0.1]],0.03,AL);bikeTube(mt,[[s*0.08,0.86,-0.12],[s*0.08,0.9,-0.45],[s*0.07,0.94,-0.72]],0.016,AL);
    rbox(mt,s*0.09,0.38,-0.38,0.04,0.08,0.66,0.03,AL,0,0.1);rbox(pt,s*0.15,0.86,-0.48,0.03,0.22,0.38,0.012,W);rbox(ac,s*0.165,0.86,-0.48,0.01,0.08,0.28,0.005,T);}
  rbox(dk,0,0.5,0.06,0.22,0.3,0.32,0.06,C('#2c2e31'));rbox(mt,0,0.64,0.02,0.15,0.14,0.15,0.04,C('#9ea3a8'));
  bikeTube(dk,[[0.04,0.62,0.3],[0.05,0.4,0.48],[0.08,0.28,0.36],[0.1,0.3,0.05],[0.12,0.45,-0.2]],0.06,DK);
  bikeTube(mt,[[0.11,0.62,-0.3],[0.12,0.76,-0.6],[0.12,0.86,-0.86]],0.05,C('#bfc3c7'));limb(mt,[0,0.86,-0.18],[0,0.5,-0.3],0.035,C('#d97a1e'),CYLV);
  pt.add(sideExtrude([[-0.02,0.82],[0.46,0.88],[0.52,1.0],[0.34,1.06],[0.0,1.02]],0.3,[0.04,0.06,0.06,0.06,0.04],0.05),new THREE.Matrix4(),W);
  for(const s of[-1,1]){const g=sideExtrude([[0.12,0.7],[0.52,0.84],[0.56,1.02],[0.38,1.04],[0.1,0.9]],0.05,[0.03,0.06,0.04,0.05,0.04],0.02);pt.add(g,mat4(s*0.18,0,0,1,1,1,0,0,-s*0.12),W);
    ac.add(sideExtrude([[0.2,0.78],[0.48,0.88],[0.5,0.96],[0.22,0.88]],0.01,0.02,0.004),mat4(s*0.21,0,0,1,1,1,0,0,-s*0.12),T);}
  dk.add(sideExtrude([[-0.75,0.98],[0.3,0.98],[0.32,1.06],[-0.7,1.08]],0.24,[0.03,0.03,0.04,0.04],0.04),new THREE.Matrix4(),DK);
  pt.add(sideExtrude([[-1.2,1.02],[-0.62,0.96],[-0.6,1.03],[-1.18,1.07]],0.2,0.03,0.02),new THREE.Matrix4(),W);
  const steer=new THREE.Group();steer.position.set(0,0,0.76);tilt.add(steer);const sp=new GB(),sd=new GB(),sm=new GB(),sa=new GB();
  for(const s of[-1,1]){limb(sm,[s*0.08,0.36,0],[s*0.08,0.78,-0.16],0.03,C('#2a2a2a'),CYLV);limb(sm,[s*0.08,0.78,-0.16],[s*0.08,1.12,-0.3],0.026,C('#c9a24a'),CYLV);}
  rbox(sm,0,1.1,-0.3,0.24,0.06,0.08,0.025,AL);
  sp.add(sideExtrude([[-0.18,0.84],[0.32,0.84],[0.36,0.88],[-0.16,0.89]],0.14,0.03,0.02),new THREE.Matrix4(),W);
  rbox(sp,0,1.02,-0.18,0.26,0.26,0.03,0.04,W,0,-0.35);rbox(sa,0,1.02,-0.163,0.18,0.15,0.01,0.03,T,0,-0.35);
  bikeTube(sd,[[-0.4,1.22,-0.33],[-0.15,1.19,-0.31],[0.15,1.19,-0.31],[0.4,1.22,-0.33]],0.014,DK);rbox(sd,0,1.18,-0.31,0.2,0.04,0.06,0.02,DK);
  for(const s of[-1,1])limb(sd,[s*0.33,1.215,-0.33],[s*0.43,1.225,-0.335],0.022,C('#222'));
  addMesh(tilt,pt,paintPhys('#0d3dff'));addMesh(tilt,dk,vstd({roughness:0.7}));addMesh(tilt,mt,vstd({roughness:0.28,metalness:0.85,envMapIntensity:1.3}));addMesh(tilt,ac,vstd({roughness:0.4}));
  addMesh(steer,sp,paintPhys('#0d3dff'));addMesh(steer,sd,vstd({roughness:0.6}));addMesh(steer,sm,vstd({roughness:0.25,metalness:0.9}));addMesh(steer,sa,vstd({roughness:0.4}));
  const fw=wheelMesh(0.36,0.09,'#0c0c0e','spokes');fw.position.set(0,0.36,0);steer.add(fw);const rw=wheelMesh(0.34,0.11,'#0c0c0e','spokes');rw.position.set(0,0.34,-0.7);tilt.add(rw);
  const rider=makeRider({hip:[0.13,1.08,-0.2],knee:[0.2,1.01,0.2],foot:[0.19,0.44,0.0],sh:[0.2,1.52,0.0],elb:[0.42,1.36,0.18],hand:[0.39,1.22,0.43],head:[0,1.72,0.1]},
    {mx:true,tallBoots:true,jacket:'#0d3dff',accent:'#f2f2ee',pants:'#1b1f2a',boots:'#f2f2ee',gloves:'#111318',helmet:'#f2f2ee',helmet2:'#0d3dff'});tilt.add(rider);
  const sh=new THREE.Mesh(shadowGeo,shadowMat);sh.scale.set(0.9,1,2.4);sh.position.y=0.04;root.add(sh);
  const wheels=[{w:fw,r:0.36},{w:rw,r:0.34}];
  const out={root,tilt,steer,rider,tail:new THREE.MeshBasicMaterial(),wheels,eye:new THREE.Vector3(0,1.68,0.18),fpPitch:-0.2};const eyeY=out.eye;
  // Honda CRF1100L Africa Twin 2023 (modelo de VTX, CC BY-NC-SA 4.0), pintada de azul: sustituye a la moto dibujada en cuanto carga.
  // Trae esqueleto: la dirección (forks_u) y las ruedas (wheel_lf / wheel_lr) son huesos, así que se cuelgan de pivotes del juego.
  let cargado=false;out.cargar=()=>{if(cargado)return;cargado=true;vehLoader().load(import.meta.env.BASE_URL+'modelos/africa.glb',gl=>{
    const m=gl.scene,box=new THREE.Group();box.rotation.y=Math.PI;box.position.y=0.56;box.add(m);
    m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.isSkinnedMesh)o.frustumCulled=false;
      const ms=Array.isArray(o.material)?o.material:[o.material];for(const mt of ms)if(mt&&mt.name==='vehicle_generic_smallspecmap_PRIMARY')mt.color.set('#0b46d8');}});   // el rojo de fábrica, en azul
    for(const c of[...tilt.children])if(c!==rider)c.visible=false;for(const c of[...steer.children])c.visible=false;
    tilt.add(box);root.updateMatrixWorld(true);
    const B=p=>{let r=null;m.traverse(o=>{if(!r&&o.name.startsWith(p))r=o;});return r;};
    const stB=B('forks_u_'),fwB=B('wheel_lf_'),rwB=B('wheel_lr_'),gl_=B('hbgrip_l_'),gr_=B('hbgrip_r_');
    const wp=new THREE.Vector3(),loc=o=>(o.getWorldPosition(wp),tilt.worldToLocal(wp.clone()).toArray());
    const pl=gl_?loc(gl_):[0.38,1.2,0.45],pr=gr_?loc(gr_):[-0.38,1.2,0.45];
    if(rwB){const g=new THREE.Group();rwB.getWorldPosition(wp);g.position.copy(tilt.worldToLocal(wp.clone()));tilt.add(g);g.updateMatrixWorld(true);g.attach(rwB);wheels[1].w=g;wheels[1].r=0.35;out.rearZ=g.position.z;}
    if(stB){const head=new THREE.Group();stB.getWorldPosition(wp);head.position.copy(tilt.worldToLocal(wp.clone()));head.rotation.x=-0.47;tilt.add(head);
      const rot=new THREE.Group();head.add(rot);head.updateMatrixWorld(true);rot.attach(stB);out.steer2=rot;
      if(fwB){const g=new THREE.Group();fwB.getWorldPosition(wp);g.position.copy(rot.worldToLocal(wp.clone()));rot.add(g);g.updateMatrixWorld(true);g.attach(fwB);wheels[0].w=g;wheels[0].r=0.37;}}
    rider.position.set(0,0.05,-0.2);eyeY.set(0,1.7,-0.05);
    ponerPiloto(out,()=>{const st=out.steer2,r0=st?st.rotation.y:0;if(st)st.rotation.y=0;tilt.updateMatrixWorld(true);
      const a=p=>{const o=ancla(tilt,p);if(st){o.updateMatrixWorld(true);st.attach(o);}return o;};const manos=[a(pl),a(pr)];if(st)st.rotation.y=r0;
      return {cadera:[0,0.98,-0.3],recline:-0.1,espalda:0.2,cabeza:-0.15,manos,puno:[-0.1,-0.77,0.62],codos:[0.6,0.1,0],pies:[ancla(tilt,[0.2,0.42,-0.12]),ancla(tilt,[-0.2,0.42,-0.12])],rodillas:[0.25,0.3,1],puntaPie:[0,0,1]};});
  },undefined,e=>console.warn('No se pudo cargar la Africa Twin, se queda la moto dibujada',e));};
  return out;}


/* ---------- motos desde .glb: R1, YZ450F y Honda CR ----------
   Mientras carga se ve la moto dibujada. Al cargar: se escala al largo real, se pone de pie sobre el suelo
   y las ruedas se separan del resto (por distancia al eje) para que giren; la delantera gira además con la dirección. */
const _bm=new THREE.Matrix4(),_bv=new THREE.Vector3(),_bw=new THREE.Vector3(),_bx=new THREE.Vector3();
function cajaEn(padre,obj,soloSi){padre.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(padre.matrixWorld).invert(),b=new THREE.Box3(),t=new THREE.Box3();
  obj.traverse(o=>{if(!o.isMesh||(soloSi&&!soloSi(o)))return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();t.copy(o.geometry.boundingBox).applyMatrix4(_bm.multiplyMatrices(inv,o.matrixWorld));b.union(t);});return b;}
function buildGlbBike(cfg){const out=buildCross();const {tilt,steer,rider,wheels}=out;out.rearZ=-cfg.b;
  let cargado=false;out.cargar=()=>{if(cargado)return;cargado=true;vehLoader().load(import.meta.env.BASE_URL+'modelos/'+cfg.url,gl=>{
    const m=gl.scene,box=new THREE.Group();box.add(m);box.rotation.y=cfg.rotY||0;
    m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(cfg.pintar){const ms=Array.isArray(o.material)?o.material:[o.material];for(const mt of ms)if(mt)cfg.pintar(mt);}}});
    const rot0=tilt.rotation.clone(),pos0=tilt.position.clone();tilt.rotation.set(0,0,0);tilt.position.set(0,0,0);
    for(const c of[...tilt.children])if(c!==rider)c.visible=false;for(const c of[...steer.children])c.visible=false;tilt.add(box);
    let bb=cajaEn(tilt,box);box.scale.setScalar(cfg.len/(bb.max.z-bb.min.z));bb=cajaEn(tilt,box);
    box.position.x-=(bb.min.x+bb.max.x)/2;box.position.y-=bb.min.y;
    const rb=cajaEn(tilt,box,cfg.ruedas),[rf,rr]=cfg.r;box.position.z+=cfg.a-(rb.max.z-rf);
    const zf=cfg.a,zr=rb.min.z+(cfg.a-(rb.max.z-rf))+rr;out.rearZ=zr;
    // pivotes de las ruedas
    const gR=new THREE.Group();gR.position.set(0,rr,zr);tilt.add(gR);
    const head=new THREE.Group();head.position.set(0,rf,zf);tilt.add(head);const rot=new THREE.Group();head.add(rot);const gF=new THREE.Group();rot.add(gF);out.steer2=rot;
    tilt.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(tilt.matrixWorld).invert();
    const cand=[];box.traverse(o=>{if(o.isMesh&&cfg.ruedas(o))cand.push(o);});
    for(const o of cand){const g=o.geometry,P=g.attributes.position,I=g.index?g.index.array:Array.from({length:P.count},(_,i)=>i);_bm.multiplyMatrices(inv,o.matrixWorld);
      const L={f:[],r:[],x:[]};
      for(let t=0;t<I.length;t+=3){_bv.fromBufferAttribute(P,I[t]).add(_bw.fromBufferAttribute(P,I[t+1])).add(_bx.fromBufferAttribute(P,I[t+2])).divideScalar(3).applyMatrix4(_bm);
        const k=Math.abs(_bv.x)>0.3?'x':Math.hypot(_bv.y-rf,_bv.z-zf)<rf*1.04?'f':Math.hypot(_bv.y-rr,_bv.z-zr)<rr*1.04?'r':'x';L[k].push(I[t],I[t+1],I[t+2]);}
      for(const [k,dest] of[['f',gF],['r',gR]]){if(!L[k].length)continue;const g2=new THREE.BufferGeometry();for(const a in g.attributes)g2.setAttribute(a,g.attributes[a]);g2.setIndex(L[k]);
        const p=new THREE.Mesh(g2,o.material);p.castShadow=true;o.updateMatrixWorld(true);p.applyMatrix4(o.matrixWorld);dest.attach(p);}
      if(L.x.length){const g3=g.clone();g3.setIndex(L.x);o.geometry=g3;}else o.visible=false;}
    if(cfg.limpiar)box.traverse(o=>{if(!o.isMesh||!cfg.limpiar(o))return;const g=o.geometry,P=g.attributes.position,I=g.index?g.index.array:Array.from({length:P.count},(_,i)=>i);_bm.multiplyMatrices(inv,o.matrixWorld);
      const K=[];for(let t=0;t<I.length;t+=3){_bv.fromBufferAttribute(P,I[t]).add(_bw.fromBufferAttribute(P,I[t+1])).add(_bx.fromBufferAttribute(P,I[t+2])).divideScalar(3).applyMatrix4(_bm);if(_bv.y>0.12)K.push(I[t],I[t+1],I[t+2]);}
      const g2=g.clone();g2.setIndex(K);o.geometry=g2;});   // piezas sueltas tiradas en el suelo
    if(cfg.gira){const gs=[];box.traverse(o=>{if(o.isMesh&&cfg.gira(o))gs.push(o);});for(const o of gs)rot.attach(o);}
    wheels[0].w=gF;wheels[0].r=rf;wheels[1].w=gR;wheels[1].r=rr;
    tilt.rotation.copy(rot0);tilt.position.copy(pos0);
    rider.position.set(0,cfg.p.cadera[1]-1.0,cfg.p.cadera[2]+0.2);
    ponerPiloto(out,()=>{const r0=rot.rotation.y;rot.rotation.y=0;tilt.updateMatrixWorld(true);const P=cfg.p;
      const a=q=>{const o=ancla(tilt,q);o.updateMatrixWorld(true);rot.attach(o);return o;};const manos=[a([P.mano[0],P.mano[1],zf+P.mano[2]]),a([-P.mano[0],P.mano[1],zf+P.mano[2]])];rot.rotation.y=r0;
      return {cadera:P.cadera,recline:P.recline,espalda:P.espalda,cabeza:P.cabeza,manos,puno:P.puno||[-0.1,-0.77,0.62],codos:P.codos||[0.6,0.1,0],
        pies:[ancla(tilt,P.pie),ancla(tilt,[-P.pie[0],P.pie[1],P.pie[2]])],rodillas:P.rodillas||[0.25,0.3,1],puntaPie:[0,0,1]};});
  },undefined,e=>console.warn('No se pudo cargar '+cfg.url+', se queda la moto dibujada',e));};
  return out;}
// detalles rojos de la Honda CR, en azul
const rojoAzul=mt=>{if(!mt.color)return;const c=mt.color;if(c.r>0.02&&c.g<c.r*0.45&&c.b<c.r*0.45)mt.color.setRGB(0.02,0.16,0.85);};
/* ---------- piloto: el mismo modelo en todos los vehículos ---------- */
const PILOTO_URL=import.meta.env.BASE_URL+'modelos/piloto.glb';
function ancla(padre,p){const o=new THREE.Object3D();o.position.fromArray(p);padre.add(o);return o;}
function ponerPiloto(V,cfg){cargarPiloto(vehLoader(),PILOTO_URL).then(p=>{const c=cfg();V.tilt.add(p.raiz);p.poner(c);V.pose=c;V.poseBase={espalda:c.espalda||0,cabeza:c.cabeza||0,recline:c.recline||0,y:c.cadera[1],z:c.cadera[2]};V.piloto=p;if(V.rider)V.rider.visible=false;p.ojos(V.eye);V.eye.z+=0.03;})   // la vista desde el asiento sale de los ojos del piloto
  .catch(e=>console.warn('No se pudo cargar el piloto',e));}

/* ---------- Fórmula 1 (Mercedes W13 concept de vecarz, CC BY 4.0) ---------- */
function buildF1(){const root=new THREE.Group(),tilt=new THREE.Group();root.add(tilt);
  const tailM=new THREE.MeshBasicMaterial({color:C('#8a120c'),toneMapped:false});
  const wheels=[];for(const [x,z] of[[0.8,1.525],[-0.8,1.525],[0.77,-1.876],[-0.77,-1.876]]){const pivot=new THREE.Group();pivot.position.set(x,0.36,z);root.add(pivot);const spin=new THREE.Group();pivot.add(spin);wheels.push({pivot,w:spin,r:0.36,front:z>0,steer:z>0});}
  const sh=new THREE.Mesh(shadowGeo,shadowMat);sh.scale.set(2.3,1,5.4);sh.position.y=0.04;root.add(sh);
  const out={root,tilt,wheels,tail:tailM,steerWheel:new THREE.Group(),updateArms(){},drawDash(){},eye:new THREE.Vector3(0,0.93,-0.12),fpPitch:-0.03};
  let cargado=false;out.cargar=()=>{if(cargado)return;cargado=true;vehLoader().load(import.meta.env.BASE_URL+'modelos/f1.glb',gl=>{
    const m=gl.scene;m.scale.setScalar(0.01);const rot=tilt.rotation.clone(),pos=tilt.position.clone();tilt.rotation.set(0,0,0);tilt.position.set(0,0,0);tilt.add(m);root.updateMatrixWorld(true);
    m.traverse(o=>{if(o.isMesh){o.castShadow=/Body_Main|Body_Wings|Tyre/.test(o.material.name);o.receiveShadow=false;}});
    const box=new THREE.Box3(),c=new THREE.Vector3(),rueda=(front,x)=>wheels.find(w=>w.front===front&&(w.pivot.position.x>0)===(x>0));
    // neumáticos: cada uno a su pivote (gira con la rueda y, delante, con la dirección)
    const tyres=[];m.traverse(o=>{if(o.isMesh&&o.material.name==='Tyre')tyres.push(o);});
    for(const t of tyres){box.setFromObject(t,true).getCenter(c);root.worldToLocal(c);const w=rueda(c.z>0,c.x);if(!w)continue;w.pivot.position.copy(c);w.pivot.updateMatrixWorld(true);w.w.attach(t);}
    // llantas y frenos: cada eje viene en una sola pieza, se parte por lados
    const M=new THREE.Matrix4(),inv=new THREE.Matrix4().copy(root.matrixWorld).invert(),a=new THREE.Vector3();
    const ejes=[];m.traverse(o=>{if(o.isMesh&&/WheelHub/.test(o.parent?o.parent.name:''))ejes.push(o);});
    for(const o of ejes){const n=o.parent.name,front=/Front|Frony/.test(n),gira=!/Inner/.test(n),g=o.geometry,P=g.attributes.position;
      const I=g.index?g.index.array:Array.from({length:P.count},(_,i)=>i);M.multiplyMatrices(inv,o.matrixWorld);const lados={1:[],[-1]:[]};
      for(let t=0;t<I.length;t+=3){a.fromBufferAttribute(P,I[t]).add(c.fromBufferAttribute(P,I[t+1])).add(c.fromBufferAttribute(P,I[t+2])).divideScalar(3).applyMatrix4(M);lados[a.x>0?1:-1].push(I[t],I[t+1],I[t+2]);}
      for(const sd of[1,-1]){if(!lados[sd].length)continue;const w=rueda(front,sd);const g2=new THREE.BufferGeometry();for(const k in g.attributes)g2.setAttribute(k,g.attributes[k]);
        g2.setIndex(lados[sd]);const p=new THREE.Mesh(g2,o.material);p.castShadow=false;p.applyMatrix4(o.matrixWorld);(gira?w.w:w.pivot).attach(p);}
      o.parent.remove(o);}
    // volante: gira sobre su eje; las manos del piloto van agarradas a él
    const piv=new THREE.Group();piv.position.set(0,0.64,0.573);tilt.add(piv);piv.updateMatrixWorld(true);
    const vol=[];m.traverse(o=>{if(o.isMesh&&/SteeringWheel/.test(o.parent?o.parent.name:''))vol.push(o);});for(const o of vol)piv.attach(o);
    out.volante=ang=>{piv.rotation.z=ang;};
    tilt.rotation.copy(rot);tilt.position.copy(pos);
    ponerPiloto(out,()=>({cadera:[0,0.25,0.25],recline:0.74,espalda:0,cabeza:-0.08,manos:[ancla(piv,[0.12,-0.005,-0.033]),ancla(piv,[-0.12,-0.005,-0.033])],puno:[-0.3,0,0.95],codos:[0.6,0.1,-0.1],
      pies:[ancla(tilt,[0.08,0.37,0.92]),ancla(tilt,[-0.08,0.37,0.92])],rodillas:[0.15,0.65,0.35],puntaPie:[0,0.85,0.5],ojos:true}));
  },undefined,e=>console.warn('No se pudo cargar el F1',e));};
  return out;}

const suvV=buildSUV(),scooterV=buildScooter(),crossV=buildCross(),f1V=buildF1();
const r1V=buildGlbBike({url:'r1.glb',rotY:Math.PI,len:2.06,a:0.7,b:0.705,r:[0.3,0.32],ruedas:o=>/Tire|Rims|Brake_Discs|Sprocket/.test(o.material.name),gira:o=>/^Forks$/.test(o.material.name),limpiar:o=>o.material.name==='Main_Decals',
  p:{cadera:[0,0.9,-0.24],recline:-0.42,espalda:0.3,cabeza:-0.25,mano:[0.3,0.9,-0.36],pie:[0.18,0.42,-0.28],rodillas:[0.4,0.3,1]}});
const yzV=buildGlbBike({url:'yz450f.glb',rotY:Math.PI/2,len:2.18,a:0.74,b:0.745,r:[0.36,0.345],ruedas:o=>/Backwheel/.test(o.material.name),
  p:{cadera:[0,1.0,-0.22],recline:-0.1,espalda:0.25,cabeza:-0.15,mano:[0.36,1.17,-0.35],pie:[0.2,0.42,-0.08]}});
const crV=buildGlbBike({url:'crhonda.glb',rotY:Math.PI/2,len:2.17,a:0.74,b:0.745,r:[0.36,0.345],ruedas:o=>/rueda/.test(o.parent?o.parent.name:''),pintar:rojoAzul,
  p:{cadera:[0,1.0,-0.22],recline:-0.1,espalda:0.25,cabeza:-0.15,mano:[0.36,1.16,-0.36],pie:[0.2,0.42,-0.08]}});scooterV.rearZ=-0.78;if(crossV.rearZ===undefined)crossV.rearZ=-0.7;
suvV.root.scale.setScalar(0.95);scooterV.root.scale.setScalar(0.92);crossV.root.scale.setScalar(0.92);
pg.add(suvV.root,scooterV.root,crossV.root,f1V.root,r1V.root,yzV.root,crV.root);
/* parámetros físicos: masa, ejes, rigidez de deriva, adherencia, potencia, aerodinámica */
const VEH={
 car:{name:'Audi RS6',V:suvV,bike:false,m:2350,a:1.22,b:1.36,hcg:0.72,mu:1.0,B:15,Iz:3350,rw:0.38,Tmax:650,redline:6500,upRpm:6000,downRpm:1300,engBrake:140,split:0.45,gears:[4.71,3.14,2.11,1.67,1.29,1.0,0.84,0.67,0.6],gearR:4.0,final:3.27,torqueCurve:[[0,0.55],[0.15,0.78],[0.3,1.0],[0.7,1.0],[0.92,0.86],[1,0.72]],P:240000,Fmax:10500,vmax:58,CdA:1.25,Crr:0.016,dmax:0.72,dk:420,co:1.25,cr:0.9,cam:6.2,camY:1.55,fov:74},
 scooter:{name:'Yamaha TMAX',V:scooterV,bike:true,whLift:8.2,whG:7,m:290,a:0.7,b:0.76,hcg:0.62,mu:1.1,leanK:28,leanD:9,P:34000,Fmax:2700,vmax:45,CdA:0.55,Crr:0.014,dmax:0.75,dk:260,co:0.6,cr:0.44,cam:4.3,camY:1.2,fov:80},
 cross:{name:'Honda Africa Twin',V:crossV,bike:true,tops:[13,22,31,40,49,58],whLift:8,whG:7,m:250,a:0.78,b:0.8,hcg:0.66,mu:1.0,leanK:34,leanD:9.5,P:75000,Fmax:5200,vmax:58,CdA:0.7,Crr:0.016,dmax:0.8,dk:200,co:0.58,cr:0.42,cam:4.1,camY:1.25,fov:80},
 r1:{name:'Yamaha R1',V:r1V,bike:true,whLift:8,whG:7,mu:1.0,leanK:34,leanD:9.5,Crr:0.016,dmax:0.8,dk:200,co:0.58,cr:0.42,m:230,a:0.7,b:0.705,hcg:0.62,P:147000,Fmax:6200,vmax:83,CdA:0.42,cam:4.0,camY:1.15,fov:80,tops:[20,32,44,56,68,83]},
 yz:{name:'Yamaha YZ450F',V:yzV,tops:[10,16,22,28,35,42],bike:true,whLift:8,whG:7,mu:1.0,leanK:34,leanD:9.5,Crr:0.016,dmax:0.8,dk:200,co:0.58,cr:0.42,m:150,a:0.74,b:0.745,hcg:0.68,P:40000,Fmax:3700,vmax:42,CdA:0.65,cam:4.1,camY:1.25,fov:80},
 cr:{name:'Honda CR',V:crV,tops:[10,16,22,28,35,42],bike:true,whLift:8,whG:7,mu:1.0,leanK:34,leanD:9.5,Crr:0.016,dmax:0.8,dk:200,co:0.58,cr:0.42,m:140,a:0.74,b:0.745,hcg:0.68,P:36000,Fmax:3500,vmax:40,CdA:0.65,cam:4.1,camY:1.25,fov:80},
 // F1: 798 kg con piloto, propulsión trasera, ~1000 CV, carga aerodinámica que crece con la velocidad (ClA) y frenos de carbono (brk)
 f1:{name:'Fórmula 1',V:f1V,bike:false,m:798,a:1.87,b:1.53,hcg:0.28,mu:1.7,B:18,Iz:1150,rw:0.36,Tmax:760,redline:12500,upRpm:12000,downRpm:6000,engBrake:80,split:0,gears:[5.4,4.2,3.5,2.95,2.5,2.15,1.82,1.55],gearR:5,final:3.0,shift:0.05,
   torqueCurve:[[0,0.45],[0.3,0.7],[0.6,0.95],[0.8,1.0],[0.95,0.92],[1,0.85]],ClA:4.2,aeroBal:0.42,brk:3.2,susp:0.25,volK:3.8,P:750000,Fmax:20000,vmax:97,CdA:1.25,Crr:0.012,dmax:0.42,dk:600,co:1.9,cr:0.95,cam:6.4,camY:1.35,fov:82}};
let VK='car',VV=VEH.car;
function cargarModelo(V){if(!V.cargar)return;const t0=performance.now();const ir=()=>{if(calibrated||!tiles||performance.now()-t0>25000)V.cargar();else setTimeout(ir,500);};ir();}
function setVehicle(k,quiet){if(!VEH[k])k='car';VK=k;VV=VEH[k];cargarModelo(VV.V);player.wh=0;player.whV=0;player.lean=0;player.leanV=0;player.gear=1;player.r=0;for(const v of Object.values(VEH))v.V.root.visible=v===VV;player.tailMat=VV.V.tail;
  try{localStorage.setItem(PFX+'vehiculo',k);}catch(_){}document.querySelectorAll('[data-veh]').forEach(b=>b.classList.toggle('sel',b.dataset.veh===k));
  const bv=$('bVeh');if(bv)bv.firstChild.textContent=VV.name;if(!quiet)toast(VV.name,'',true);}
function cycleVehicle(){const ks=Object.keys(VEH);setVehicle(ks[(ks.indexOf(VK)+1)%ks.length]);}
{let k0='car';try{k0=localStorage.getItem(PFX+'vehiculo')||'car';}catch(_){}setVehicle(k0,true);}

function placeOnRoad(x,z,heading){let best=null,bd=1e9;const cx=Math.floor((x-minX)/CELL),cz=Math.floor((z-minZ)/CELL);
  for(let rr=0;rr<6&&!best;rr++)for(let i=cx-rr;i<=cx+rr;i++)for(let j=cz-rr;j<=cz+rr;j++){if(i<0||j<0||i>=GW||j>=GH)continue;const L=sgrid.get(j*GW+i);if(!L)continue;
    for(const v of L){const e=E[Math.floor(v/100000)],k=v%100000;if(e.t==='service')continue;const ax=e.p[2*k],az=e.p[2*k+1],bx=e.p[2*k+2],bz=e.p[2*k+3];const dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz;if(L2<4)continue;
      const t=clamp(((x-ax)*dx+(z-az)*dz)/L2,0.15,0.85);const qx=ax+dx*t,qz=az+dz*t;const d=Math.hypot(x-qx,z-qz);if(d<bd){bd=d;best={e,qx,qz,tx:dx/Math.sqrt(L2),tz:dz/Math.sqrt(L2)};}}}
  if(!best)return;let {tx,tz}=best;if(best.e.o===0&&heading!==undefined&&(Math.cos(heading)*tx+Math.sin(heading)*tz)<0){tx=-tx;tz=-tz;}
  const off=best.e.o?0:best.e.w/4;player.x=best.qx-tz*off;player.z=best.qz+tx*off;player.h=Math.atan2(tz,tx);player.vx=player.vz=0;
  if(calibrated){const y=groundAt(player.x,player.z,player.gy+30);if(y!==null)player.gy=y;}}
if(CFG.live){// calle buscada: el tramo con ese nombre más cerca del punto encontrado
 const want=(CFG.startStreet||'').toLowerCase();const usable=E.filter(e=>e.t!=='service'&&e.L>8);let c=usable.filter(e=>e.name&&e.name.toLowerCase()===want);if(!c.length)c=usable.length?usable:E;
 let st=null,bd=1e18;for(const e of c){const P=edgePoint(e,e.L/2);const d=P.x*P.x+P.z*P.z;if(d<bd){bd=d;st=e;}}
 if(st){const P=edgePoint(st,st.L/2);placeOnRoad(P.x,P.z,Math.atan2(P.tz,P.tx));}}
else if(CFG.key==='chiclana'){let st=null,d0=0,dir=1;const mar=E.filter(e=>/Maracaibo/.test(e.name));
 for(const e of mar)for(const f of E){if(f.name!=='Avenida de América')continue;if(f.a===e.a||f.b===e.a){st=e;dir=1;}else if(f.a===e.b||f.b===e.b){st=e;dir=-1;}}
 if(!st&&mar.length)st=mar[0];if(!st)st=E.slice().sort((a,b)=>b.L-a.L)[0];
 const d=dir>0?Math.min(30,st.L*0.5):Math.max(st.L-30,st.L*0.5);const P=edgePoint(st,d);placeOnRoad(P.x,P.z,Math.atan2(P.tz*dir,P.tx*dir));}
else {const st=E.filter(e=>/Eduardo Dato|Luis Montoto/.test(e.name)&&e.L>60).sort((a,b)=>b.L-a.L)[0]||E.slice().sort((a,b)=>b.L-a.L)[0];
 const P=edgePoint(st,st.L/2);placeOnRoad(P.x,P.z,Math.atan2(P.tz,P.tx));}

/* =========================================================
   TRÁFICO
   ========================================================= */
const NAI=isTouch?14:26;const ai=[];
const busEdge=e=>e.t==='primary'||e.t==='secondary'||e.t==='busway';
function chooseNext(c){const e=E[c.e];const end=c.dir>0?e.b:e.a;const P=travelPoint(e,c.dir,e.L-0.1);let opts=dep[end].filter(o=>!(o.e===c.e&&o.dir===-c.dir)&&E[o.e].t!=='service');
  if(c.kind==='bus'){const b=opts.filter(o=>busEdge(E[o.e]));if(b.length)opts=b;}
  if(!opts.length)opts=dep[end].filter(o=>!(o.e===c.e&&o.dir===-c.dir));if(!opts.length)opts=dep[end];if(!opts.length)return{e:c.e,dir:-c.dir,cos:-1};
  let tot=0;const ws=opts.map(o=>{const Q=travelPoint(E[o.e],o.dir,0.5);const cs=P.tx*Q.tx+P.tz*Q.tz;const w=0.35+Math.max(0,cs)*2.2+(E[o.e].l>=2?0.4:0);tot+=w;return{o,w,cs};});
  let r=Math.random()*tot;for(const x of ws){r-=x.w;if(r<=0)return{e:x.o.e,dir:x.o.dir,cos:x.cs};}const x=ws[ws.length-1];return{e:x.o.e,dir:x.o.dir,cos:x.cs};}
function laneFor(c){const e=E[c.e];if(e.o){const i=Math.floor(Math.random()*e.l);return -e.w/2+(i+0.5)*e.w/e.l;}const per=Math.max(1,Math.floor(e.l/2));const i=Math.floor(Math.random()*per);return (e.w/2)*(i+0.5)/per;}
const spawnable=E.filter(e=>e.L>25&&e.t!=='service');
function spawn(c,near){for(let tries=0;tries<60;tries++){const e=spawnable[Math.floor(Math.random()*spawnable.length)];if(c.kind==='bus'&&!busEdge(e))continue;const m=edgePoint(e,e.L/2);const d=Math.hypot(m.x-player.x,m.z-player.z);
    if(near&&(d<near[0]||d>near[1]))continue;let ok=true;for(const o of ai)if(o!==c&&o.e!==undefined&&Math.hypot(o.x-m.x,o.z-m.z)<16){ok=false;break;}if(!ok)continue;
    c.e=e.i;c.dir=e.o?1:(Math.random()<0.5?1:-1);c.s=e.L*(0.2+Math.random()*0.5);c.speed=e.v/3.6*0.6;c.next=chooseNext(c);c.lane=c.laneT=laneFor(c);c.stuck=0;c.ghost=0;
    const P=travelPoint(e,c.dir,c.s);c.h=Math.atan2(P.tz,P.tx);c.x=P.x-P.tz*c.lane;c.z=P.z+P.tx*c.lane;c.gy=player.gy;c.gyOk=false;return true;}
  if(near)return spawn(c,null);if(c.e===undefined){const e=spawnable[0];c.e=e.i;c.dir=1;c.s=0;c.speed=0;c.next=chooseNext(c);c.lane=c.laneT=0;c.stuck=0;c.ghost=0;c.gy=0;}return false;}
for(let k=0;k<NAI;k++){const kind=k<2?'bus':(k%6===1?'taxi':pick(Math.random,['hatch','hatch','sedan','sedan','suv','van']));
  const paint=kind==='bus'?'#ffffff':kind==='taxi'?'#f4f3ee':PAINTS[k%PAINTS.length];
  const m=kind==='taxi'?carGroup('sedan',paint,{stripe:'#f2c21a',taxiLight:true}):carGroup(kind,paint);
  const c={kind,grp:m.grp,body:m.body,len:m.len,wid:m.wid,rad:kind==='bus'?1.4:0.95,temper:0.8+Math.random()*0.25,x:0,z:0,h:0,acc:0,gy:0,gyT:k};ai.push(c);spawn(c,[20,350]);}
function updateAI(c,dt,t){const e=E[c.e];const fx=Math.cos(c.h),fz=Math.sin(c.h);let vmax=e.v/3.6*c.temper;
  const rem=e.L-c.s;const chk=(list,base)=>{for(const st of list){const ds=base+st.s-c.s;if(ds<0.4)continue;if(ds>55)return;const ls=light(st.g,t);
      if(ls===2||(ls===1&&ds>c.speed*1.1+2))vmax=Math.min(vmax,Math.sqrt(2*4.5*Math.max(0,ds-3-c.len/2)));return;}};
  chk(c.dir>0?e.sf:e.sb,0);if(rem<55&&c.next){const ne=E[c.next.e];chk(c.next.dir>0?ne.sf:ne.sb,e.L);}
  if(c.next&&c.next.cos<0.6&&rem<30)vmax=Math.min(vmax,Math.sqrt(30+2*3*rem));
  if(c.ghost>0)c.ghost-=dt;else{let gap=1e9;const chkO=(ox,oz,orad,lw)=>{const dx=ox-c.x,dz=oz-c.z;const ah=dx*fx+dz*fz;if(ah<=0||ah>40)return;const lat=Math.abs(-dx*fz+dz*fx);if(lat<lw)gap=Math.min(gap,ah-orad-c.len/2);};
    for(const o of ai)if(o!==c)chkO(o.x,o.z,o.len/2,1.5);chkO(player.x,player.z,2.5,1.6);if(gap<1e9)vmax=Math.min(vmax,Math.sqrt(2*5*Math.max(0,gap-2.5)));}
  const prev=c.speed;if(c.speed<vmax)c.speed=Math.min(vmax,c.speed+(c.kind==='bus'?1.2:2.3)*dt);else c.speed=Math.max(vmax,c.speed-8*dt);
  c.acc=lerp(c.acc,(c.speed-prev)/Math.max(dt,1e-3),Math.min(1,dt*5));
  if(c.speed<0.2){c.stuck+=dt;if(c.stuck>9){c.ghost=2.5;c.stuck=0;}}else c.stuck=0;
  c.s+=c.speed*dt;let guard=0;while(c.s>=E[c.e].L&&guard++<4){c.s-=E[c.e].L;const n=c.next;c.e=n.e;c.dir=n.dir;c.next=chooseNext(c);c.laneT=laneFor(c);}
  c.lane=lerp(c.lane,c.laneT,Math.min(1,dt*0.8));
  const P=travelPoint(E[c.e],c.dir,c.s);const tx=P.x-P.tz*c.lane,tz=P.z+P.tx*c.lane;const k=Math.min(1,dt*7);c.x=lerp(c.x,tx,k);c.z=lerp(c.z,tz,k);
  c.h+=angDiff(c.h,Math.atan2(P.tz,P.tx))*Math.min(1,dt*6);
  // suelo real, consultado cada pocos fotogramas
  if(calibrated&&(++c.gyT%8===0)&&Math.hypot(c.x-player.x,c.z-player.z)<260){const y=groundAt(c.x,c.z,c.gy+4);if(y!==null&&(Math.abs(y-c.gy)<6||!c.gyOk||(c.gyMiss=(c.gyMiss||0)+1)>3)){c.gyT2=y;c.gyOk=true;c.gyMiss=0;}else if(y===null){const y2=groundAt(c.x,c.z,player.gy+150);if(y2!==null){c.gyT2=c.gy=y2;}}}
  if(c.gyT2!==undefined)c.gy=lerp(c.gy,c.gyT2,Math.min(1,dt*6));
  c.grp.position.set(c.x,c.gy,c.z);c.grp.rotation.set(0,Math.PI/2-c.h,0);c.body.rotation.x=clamp(c.acc*0.006,-0.03,0.03);}

/* frenadas */
const skid=(()=>{const N=1600;const g=new THREE.PlaneGeometry(0.24,0.45);g.rotateX(-Math.PI/2);const im=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:0x101010,transparent:true,opacity:0.5,depthWrite:false}),N);
  _m.makeScale(0,0,0);for(let k=0;k<N;k++)im.setMatrixAt(k,_m);im.frustumCulled=false;scene.add(im);return{im,N,i:0,last:[null,null]};})();
function addSkid(){const fx=Math.cos(player.h),fz=Math.sin(player.h),rx=-fz,rz=fx;
  for(let w=0;w<2;w++){const s=w?1:-1;const bk=VV.bike,rb=VV.b*(bk?0.92:0.95),tw=bk?0.02:0.76,x=player.x-fx*rb+rx*tw*s,z=player.z-fz*rb+rz*tw*s;const L=skid.last[w];if(L&&Math.hypot(x-L[0],z-L[1])<0.3)continue;
    skid.last[w]=[x,z];skid.im.setMatrixAt(skid.i,mat4(x,player.gy+0.04,z,1,1,1,Math.PI/2-player.h));skid.i=(skid.i+1)%skid.N;}skid.im.instanceMatrix.needsUpdate=true;}

/* =========================================================
   ESTADO, MULTAS Y ENTRADA
   ========================================================= */
const game={pts:8,eur:0,log:[],started:false,over:false,overspeed:null,lastRed:0,wrong:0,wrongEdge:-1,cam:0,sound:false,shake:0,curEdge:null,limit:50};
function speedFine(limit,v){const ex=v-limit;const B=limit<=50?[20,30,40,50]:[30,50,60,70];if(ex<=B[0])return[100,0];if(ex<=B[1])return[300,2];if(ex<=B[2])return[400,4];if(ex<=B[3])return[500,6];return[600,6];}
function renderPts(){const el=$('pts');el.innerHTML='';for(let k=0;k<8;k++){const i=document.createElement('i');if(k>=game.pts)i.className='lost';el.appendChild(i);}
  $('euros').textContent=game.eur.toLocaleString('es-ES')+' €';$('log').innerHTML=game.log.slice(-3).reverse().map(l=>`<div><b>${l.t}</b><br>${l.d}</div>`).join('');}
function toast(title,body,info){const d=document.createElement('div');d.className='toast'+(info?' info':'');d.innerHTML=`<b>${title}</b>${body}`;$('toasts').appendChild(d);setTimeout(()=>d.remove(),info?2600:4800);
  while($('toasts').children.length>3)$('toasts').firstChild.remove();}
function fine(title,eur,pts,detail){if(game.mode==='libre')return;if(game.mode==='examen'){examFineHook(title,detail);return;}game.eur+=eur;game.pts=Math.max(0,game.pts-pts);const where=game.curEdge&&game.curEdge.name?game.curEdge.name:'vía sin nombre';
  game.log.push({t:title,d:`${eur} € · ${pts?('−'+pts+' puntos'):'sin pérdida de puntos'} · ${where}`});
  toast(title,`${detail}<br>${eur} € · ${pts?('pierdes '+pts+(pts>1?' puntos':' punto')):'sin pérdida de puntos'}`);renderPts();
  if(game.pts<=0&&!game.over){game.over=true;$('overTxt').textContent=`Has perdido los 8 puntos del carnet y acumulas ${game.eur.toLocaleString('es-ES')} € en multas.`;setTimeout(()=>{$('over').hidden=false;},900);}}
renderPts();
const keys={};
const enPantalla=()=>!game.started||!$('result').hidden||!$('over').hidden||!$('ajustes').hidden;
function abrirAjustes(v){const a=$('ajustes');if(v===undefined)v=a.hidden;if(v&&!game.started)return;a.hidden=!v;if(v){for(const k in keys)keys[k]=false;}else canvas.focus();}
{const k=document.querySelector('#intro .keys');if(k)$('ajKeys').innerHTML=k.innerHTML;}
let padTipoVer=null;function pintarMando(t){padTipoVer=t;$('padDibujo').innerHTML=svgMando(t);document.querySelectorAll('[data-pad]').forEach(b=>b.classList.toggle('sel',b.dataset.pad===t));}
document.querySelectorAll('[data-pad]').forEach(b=>b.onclick=()=>pintarMando(b.dataset.pad));pintarMando('ps4');
$('bAjustes').onclick=()=>abrirAjustes(true);$('ajCerrar').onclick=()=>abrirAjustes(false);
document.querySelectorAll('#ajustes .tabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('#ajustes .tabs button').forEach(x=>x.classList.toggle('sel',x===b));document.querySelectorAll('#ajustes .panel').forEach(p=>p.hidden=p.id!==b.dataset.tab);});
addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.repeat&&game.started&&$('bigmap').hidden){abrirAjustes();return;}});
addEventListener('keydown',e=>{if(e.target&&(e.target.tagName==='BUTTON'||e.target.tagName==='INPUT'))return;keys[e.code]=true;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  if(e.repeat||enPantalla())return;if(e.code==='KeyC')cycleCam();if(e.code==='KeyR')resetCar();if(e.code==='KeyM')toggleSound();if(e.code==='KeyG')cycleQuality();if(e.code==='KeyV')cycleVehicle();if(e.code==='KeyP')toggleMap();if(e.code==='Escape'&&game.mapOpen)closeMap();if(e.code==='KeyF')setPhys(!ARC);if(e.code==='KeyZ')setBlink(-1);if(e.code==='KeyX')setBlink(1);if(e.code==='KeyT')toggleSport();});
addEventListener('keyup',e=>{keys[e.code]=false;});addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
const touch={L:false,R:false,G:false,B:false};
/* ---------- mando (Xbox, PlayStation o cualquiera con el esquema estándar del navegador) ----------
   Los botones se traducen a las mismas teclas del teclado, así todo funciona igual; el stick izquierdo gira de forma progresiva
   y el derecho mueve la cámara. */
const pad={activo:false,nombre:'',gas:0,freno:0,dir:0,prev:[],ejes:{}};
const PAD_TECLAS={0:'Space',1:'KeyC',2:'ShiftLeft',3:'KeyV',4:'KeyZ',5:'KeyX',8:'KeyP',9:'Escape',10:'KeyH',11:'KeyB',12:'KeyT',13:'KeyR',14:'KeyM',15:'KeyF',17:'KeyC'};
const padTecla=(code,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,key:code}));
function pollPad(dt){const gps=navigator.getGamepads?navigator.getGamepads():[];let gp=null;for(const g of gps)if(g&&g.connected){gp=g;break;}
  if(!gp){if(pad.activo){pad.activo=false;for(const c of['KeyW','KeyS','KeyQ','KeyE'])if(pad.ejes[c]){pad.ejes[c]=false;padTecla(c,false);}}return;}
  if(!pad.activo){pad.activo=true;pad.nombre=gp.id;toast('Mando conectado','Esquema de botones en Ajustes (botón Menú).',true);const t=$('padNombre');if(t)t.textContent=gp.id.replace(/\(.*\)/,'').trim()||'Mando';pintarMando(tipoMando(gp.id));}
  const B=i=>gp.buttons[i]?gp.buttons[i]:{pressed:false,value:0};
  const menu=!$('ajustes').hidden||!$('intro').hidden||!$('result').hidden||!$('over').hidden;
  for(const i in PAD_TECLAS){const on=B(+i).pressed;if(on!==!!pad.prev[i]){pad.prev[i]=on;if(menu&&on&&+i!==9)continue;padTecla(PAD_TECLAS[i],on);}}
  if(menu){pad.gas=pad.freno=pad.dir=0;return;}
  pad.gas=B(7).value;pad.freno=B(6).value;
  const eje=(code,on)=>{if(on!==!!pad.ejes[code]){pad.ejes[code]=on;padTecla(code,on);}};
  eje('KeyW',pad.gas>(pad.ejes.KeyW?0.08:0.15));eje('KeyS',pad.freno>(pad.ejes.KeyS?0.08:0.15));
  const lx=gp.axes[0]||0;pad.dir=Math.abs(lx)<0.12?0:Math.sign(lx)*(Math.abs(lx)-0.12)/0.88;
  const rx=gp.axes[2]||0,ry=gp.axes[3]||0;
  const zm=v=>Math.abs(v)<0.18?0:Math.sign(v)*((Math.abs(v)-0.18)/0.82)**2;   // zona muerta y respuesta suave
  if(zm(rx)||zm(ry)){look.yaw+=zm(rx)*dt*1.25;look.pitch=clamp(look.pitch+zm(ry)*dt*0.7,-0.35,0.3);look.idle=0;}}
for(const [id,k] of[['tL','L'],['tR','R'],['tG','G'],['tB','B']]){const el=$(id);const on=v=>e=>{e.preventDefault();touch[k]=v;el.classList.toggle('on',v);};
  el.addEventListener('pointerdown',on(true));el.addEventListener('pointerup',on(false));el.addEventListener('pointercancel',on(false));el.addEventListener('pointerleave',on(false));}
function cycleCam(){game.cam=(game.cam+1)%3;toast(['Cámara de persecución','Vista desde el asiento','Vista aérea'][game.cam],'',true);}
function resetCar(){placeOnRoad(player.x,player.z,player.h);player.r=0;player.gear=1;player.lean=0;player.leanV=0;player.brakeP=0;toast('De vuelta a la calzada','',true);}
document.querySelectorAll('[data-veh]').forEach(b=>b.onclick=()=>setVehicle(b.dataset.veh));
let ARC=true;try{ARC=localStorage.getItem(PFX+'fisica')!=='real';}catch(_){}
function setPhys(a,quiet){ARC=a;try{localStorage.setItem(PFX+'fisica',a?'arcade':'real');}catch(_){}const b=$('bPhys');if(b)b.firstChild.textContent=a?'Física arcade':'Física real';if(!quiet)toast(a?'Física arcade':'Física realista',a?'Más agarre, giros rápidos y frenada fuerte.':'Agarre y frenada de un vehículo de calle.',true);}
for(const [id,fn] of[['bPhys',()=>setPhys(!ARC)],['bMap',()=>toggleMap()],['bCam',cycleCam],['bReset',resetCar],['bSound',()=>toggleSound()],['bQual',()=>cycleQuality()]])$(id).onclick=()=>{fn();canvas.focus();};

/* sonido */
let audio=null,slip=0;
/* =========================================================
   SONIDO: motores sintetizados por tipo de motor (V8 biturbo, bicilíndrico 270°, 2 tiempos)
   + neumáticos, viento, claxon e intermitente. Si pones grabaciones propias en
   public/sonidos/ (rs6.mp3, f1.mp3, deportiva.mp3, cross.mp3, tmax.mp3) se usan en su lugar.
   ========================================================= */
const ENGINE_SRC=`class Motor extends AudioWorkletProcessor{
 static get parameterDescriptors(){return[{name:'rpm',defaultValue:900},{name:'load',defaultValue:0},{name:'type',defaultValue:0}]}
 constructor(){super();this.ph=0;this.p=[];this.s=12345;}
 r(){this.s=(this.s*16807)%2147483647;return this.s/2147483647}
 process(inp,out,P){const o=out[0][0];const sr=sampleRate;const type=P.type[0]|0;
  for(let n=0;n<o.length;n++){const rpm=P.rpm.length>1?P.rpm[n]:P.rpm[0],load=P.load.length>1?P.load[n]:P.load[0];
   const f=rpm/60/(type===2?1:2);const prev=this.ph;let ph=prev+f/sr;if(ph>=1)ph-=1;this.ph=ph;const adv=(ph-prev+1)%1;
   const fire=(pos,a)=>{if((pos-prev+1)%1<adv)this.p.push({t:0,a:a*(0.8+0.4*this.r()),pop:0});};
   if(type===0){const pat=[1,0.7,1,0.88,0.68,1,0.76,0.93];for(let k=0;k<8;k++)fire(k/8,pat[k]);}
   else if(type===1){fire(0,1);fire(0.375,0.9);}
   else if(type===3){for(let k=0;k<6;k++)fire(k/6,0.85+0.15*((k*7)%3)/2);}
   else{if(!(rpm<2600&&this.r()<0.3))fire(0,1);}
   const res=type===0?88+rpm*0.011:type===1?150+rpm*0.016:type===3?380+rpm*0.055:150+rpm*0.011;const tau=type===0?0.0075:type===1?0.0052:type===3?0.0021:0.0048;let s=0;
   for(let j=this.p.length-1;j>=0;j--){const q=this.p[j];const tt=q.t/sr;const e=Math.exp(-tt/(q.pop?0.014:tau));
     s+=q.a*e*(Math.sin(6.2832*res*tt)+0.55*Math.sin(6.2832*res*2.02*tt)+(type===2?0.45*Math.sin(6.2832*res*0.5*tt)+0.25*Math.sin(6.2832*res*1.5*tt):0.2*Math.sin(6.2832*res*0.5*tt))+(this.r()*2-1)*(q.pop?1.4:0.3+0.45*load));
     q.t++;if(e<0.003)this.p.splice(j,1);}
   if(this.p.length>48)this.p.splice(0,this.p.length-48);
   const d=1.3+load*2.4+(type===2?0.8:0);o[n]=Math.tanh(s*d)/Math.tanh(d)*(0.42+0.58*load);}
  for(let c=1;c<out[0].length;c++)out[0][c].set(o);return true;}}
registerProcessor('motor',Motor);`;
const SND_TYPE={car:0,scooter:1,cross:1,f1:3,r1:1,yz:2,cr:2},SND_FILE={car:null,scooter:null,cross:'deportiva',f1:null,r1:'deportiva',yz:'cross',cr:'cross'},SND_REF={car:2600,scooter:6500,cross:7000,f1:2600,r1:7000,yz:7000,cr:7000},SND_RPM={car:[750,6400],scooter:[1400,7900],cross:[1700,10300],f1:[2500,12500],r1:[1300,14000],yz:[1700,10300],cr:[1700,10300]};
async function initAudio(){if(audio)return;const ac=new (window.AudioContext||window.webkitAudioContext)();const A={ac,ready:false,rpm:900,load:0,files:{},src:null,srcKey:null};audio=A;
  const noiseBuf=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),nd=noiseBuf.getChannelData(0);for(let k=0;k<nd.length;k++)nd[k]=Math.random()*2-1;
  const noise=()=>{const s=ac.createBufferSource();s.buffer=noiseBuf;s.loop=true;s.start();return s;};
  A.master=ac.createGain();A.master.gain.value=0;A.master.connect(ac.destination);
  A.lp=ac.createBiquadFilter();A.lp.type='lowpass';A.lp.frequency.value=1800;A.lp.Q.value=0.7;A.eg=ac.createGain();A.eg.gain.value=0.5;A.lp.connect(A.eg);A.eg.connect(A.master);
  // turbo (silbido) y admisión
  A.turbo=ac.createOscillator();A.turbo.type='sine';A.tg=ac.createGain();A.tg.gain.value=0;A.turbo.connect(A.tg);A.tg.connect(A.master);A.turbo.start();
  A.intF=ac.createBiquadFilter();A.intF.type='bandpass';A.intF.Q.value=1.2;A.ig=ac.createGain();A.ig.gain.value=0;noise().connect(A.intF);A.intF.connect(A.ig);A.ig.connect(A.master);
  // neumáticos y viento
  A.sqF=ac.createBiquadFilter();A.sqF.type='bandpass';A.sqF.frequency.value=1150;A.sqF.Q.value=6;A.sqG=ac.createGain();A.sqG.gain.value=0;noise().connect(A.sqF);A.sqF.connect(A.sqG);A.sqG.connect(A.master);
  A.wF=ac.createBiquadFilter();A.wF.type='lowpass';A.wF.frequency.value=420;A.wG=ac.createGain();A.wG.gain.value=0;noise().connect(A.wF);A.wF.connect(A.wG);A.wG.connect(A.master);
  // claxon
  A.hg=ac.createGain();A.hg.gain.value=0;const hb=ac.createBiquadFilter();hb.type='bandpass';hb.frequency.value=1600;hb.Q.value=0.8;hb.connect(A.hg);A.hg.connect(A.master);
  for(const fq of[415,520]){const o=ac.createOscillator();o.type='square';o.frequency.value=fq;o.connect(hb);o.start();}
  A.click=(hi)=>{const o=ac.createOscillator(),g=ac.createGain();o.type='square';o.frequency.value=hi?1900:1300;g.gain.setValueAtTime(0.08,ac.currentTime);g.gain.exponentialRampToValueAtTime(0.0001,ac.currentTime+0.03);o.connect(g);g.connect(A.master);o.start();o.stop(ac.currentTime+0.04);};
  A.pop=(k=1)=>{const t0=ac.currentTime;
    const s=ac.createBufferSource();s.buffer=noiseBuf;const f=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=420+Math.random()*500;f.Q.value=0.9;const g=ac.createGain();
    g.gain.setValueAtTime(0.0001,t0);g.gain.exponentialRampToValueAtTime(0.32*k,t0+0.004);g.gain.exponentialRampToValueAtTime(0.0001,t0+0.05+Math.random()*0.05);s.connect(f);f.connect(g);g.connect(A.master);s.start(t0,Math.random()*1.5);s.stop(t0+0.13);
    const o=ac.createOscillator(),og=ac.createGain();o.type='sine';o.frequency.setValueAtTime(95+Math.random()*40,t0);o.frequency.exponentialRampToValueAtTime(45,t0+0.08);
    og.gain.setValueAtTime(0.0001,t0);og.gain.exponentialRampToValueAtTime(0.4*k,t0+0.005);og.gain.exponentialRampToValueAtTime(0.0001,t0+0.09);o.connect(og);og.connect(A.master);o.start(t0);o.stop(t0+0.11);};
  A.puff=()=>{const s=ac.createBufferSource();s.buffer=noiseBuf;const f=ac.createBiquadFilter();f.type='highpass';f.frequency.value=1800;const g=ac.createGain();g.gain.setValueAtTime(0.09,ac.currentTime);g.gain.exponentialRampToValueAtTime(0.0001,ac.currentTime+0.45);s.connect(f);f.connect(g);g.connect(A.master);s.start();s.stop(ac.currentTime+0.5);};
  try{const url=URL.createObjectURL(new Blob([ENGINE_SRC],{type:'application/javascript'}));await ac.audioWorklet.addModule(url);
    A.eng=new AudioWorkletNode(ac,'motor',{outputChannelCount:[1]});A.sg=ac.createGain();A.eng.connect(A.sg);A.sg.connect(A.lp);A.ready=true;}catch(e){console.warn('Motor sintetizado no disponible',e);}
  // grabaciones propias: public/sonidos/<nombre>.mp3 (rs6, f1, deportiva, cross, tmax). Si no está, suena el motor sintetizado.
  for(const k of Object.keys(SND_FILE)){if(!SND_FILE[k])continue;fetch(import.meta.env.BASE_URL+'sonidos/'+SND_FILE[k]+'.mp3').then(r=>r.ok?r.arrayBuffer():null).then(b=>b&&ac.decodeAudioData(b))
    .then(buf=>{if(buf)A.files[k]=[{buf,f0:SND_REF[k],byRpm:true}];}).catch(()=>{});}
  A.master.gain.setTargetAtTime(game.sound?0.9:0,ac.currentTime,0.1);}
function toggleSound(force){game.sound=force!==undefined?force:!game.sound;try{localStorage.setItem(PFX+'sonido',game.sound?'on':'off');}catch(_){}
  if(game.sound&&!audio)initAudio();if(audio){if(audio.ac.state==='suspended')audio.ac.resume();audio.master.gain.setTargetAtTime(game.sound?0.9:0,audio.ac.currentTime,0.08);}
  $('bSound').firstChild.textContent=game.sound?'Silencio':'Sonido';}
let horn=false,lastBlinkOn=false,prevUp=false;
// modo sport (tecla T): solo motos; mantiene la moto normal y al activarlo llega a unos 250 km/h
var SPORT_ON;function toggleSport(){SPORT_ON=!SPORT_ON;toast(SPORT_ON?'Modo sport activado':'Modo sport desactivado',SPORT_ON?(VV&&VV.bike?'Más potencia y hasta unos 250 km/h.':'Más potencia, más agarre y hasta unos 300 km/h.'):'Vuelves a la potencia normal.',true);}
// revoluciones de las motos: variador continuo en el scooter, 6 marchas en la cross
function bikeRpm(dt,fs,up){const sp=Math.abs(fs);let t;
  if(VK==='scooter')t=up?clamp(4300+sp*90,4300,7900):clamp(1500+sp*65,1450,3600);
  else{const tops=SPORT_ON&&VV.bike?[13,22,32,43,56,70]:(VV.tops||[9.7,14.4,18.9,23.3,27.8,33]);let g=0;while(g<5&&sp>tops[g]*0.93)g++;player.bgear=g+1;
    t=sp<1.5?(up?6800:1700):2600+clamp(sp/tops[g],0,1.05)*7600;if(!up)t*=0.82;if(player.wh>0.1)t+=900;}
  player.brpm=lerp(player.brpm||1500,t,Math.min(1,dt*(t<(player.brpm||0)-1500?16:up?9:5)));return player.brpm;}
function updateAudio(dt,fs){if(!audio||!game.sound)return;const A=audio,T=A.ac.currentTime,inp=game.started&&!game.mapOpen;
  const up=inp&&(keys.KeyW||keys.ArrowUp||touch.G);const rpm=VV.bike?bikeRpm(dt,fs,up&&!(VV.bike&&false)):player.rpm;const ld=up&&(VV.bike||player.shiftT<=0)?1:0;
  A.load=lerp(A.load,ld,Math.min(1,dt*(ld?10:6)));
  if(!up&&prevUp&&rpm>(VV.bike?6000:3800)&&!VV.bike)A.puff();
  // al soltar gas con el motor alto: unos cuantos petardeos sueltos durante un segundo, cada vez más flojos (si vuelves a acelerar, paran)
  if(!up&&prevUp&&rpm>(VV.bike?(VK==='scooter'?99999:5200):4200)&&VK!=='f1')A.crack={t:0,next:0.05+Math.random()*0.08,n:3+Math.floor(Math.random()*4)};
  if(up)A.crack=null;
  if(A.crack){const c=A.crack;c.t+=dt;if(c.t>=c.next&&c.n>0){A.pop(clamp(1.1-c.t*0.7,0.25,1)*(0.6+Math.random()*0.5));c.n--;c.next=c.t+0.07+Math.random()*(c.n<2?0.35:0.18);}if(c.n<=0||c.t>1.8)A.crack=null;}
  prevUp=up;
  // grabaciones: se mezclan los dos bucles más cercanos al tono que toca, con un ajuste fino de velocidad (sin efecto ardilla)
  const file=A.files[VK];
  if(file){if(A.srcKey!==VK){if(A.voices)for(const v of A.voices){try{v.s.stop();}catch(_){}}
      A.voices=file.map(it=>{const s=A.ac.createBufferSource();s.buffer=it.buf;s.loop=true;s.loopStart=0;const g=A.ac.createGain();g.gain.value=0;s.connect(g);g.connect(A.lp);s.start(0,Math.random()*it.buf.duration);return{s,g,f0:it.f0};});A.srcKey=VK;}
    const R=SND_RPM[VK],fl=Math.log(file[0].f0/1.18),fh=Math.log(file[file.length-1].f0*1.12);const x=clamp((rpm-R[0])/(R[1]-R[0]),0,1.05);const ft=file[0].byRpm?rpm:Math.exp(fl+(fh-fl)*x);
    let i=0;while(i<file.length-2&&ft>file[i+1].f0)i++;const a0=file[i],a1=file[Math.min(i+1,file.length-1)];
    const w=a0===a1?0:clamp(Math.log(ft/a0.f0)/Math.log(a1.f0/a0.f0),0,1);
    A.voices.forEach((v,k)=>{const on=k===i?Math.cos(w*Math.PI/2):k===i+1?Math.sin(w*Math.PI/2):0;v.g.gain.setTargetAtTime(on,T,0.04);v.s.playbackRate.setTargetAtTime(clamp(ft/v.f0,0.6,1.6),T,0.03);});
    if(A.sg)A.sg.gain.setTargetAtTime(0,T,0.03);
    const vol=(0.32+0.28*x)*(0.5+0.5*A.load)*(A.cut>0?0.55:1);A.eg.gain.setTargetAtTime(vol*(!VV.bike?1.25:1),T,0.03);}
  else{if(A.voices){for(const v of A.voices){try{v.s.stop();}catch(_){}}A.voices=null;A.srcKey=null;}
    if(A.ready){A.sg.gain.setTargetAtTime(1,T,0.05);const P=A.eng.parameters;P.get('rpm').setTargetAtTime(rpm,T,0.03);P.get('load').setTargetAtTime(A.cut>0?0:A.load,T,0.03);P.get('type').setValueAtTime(SND_TYPE[VK],T);}
    A.eg.gain.setTargetAtTime(!VV.bike?0.55:VK!=='scooter'?0.6:0.38,T,0.1);}
  // cambio de marcha: corte de gas, bajón de vueltas y petardeo del escape
  const gnow=VV.bike?(VK!=='scooter'?player.bgear:0):player.gear;if(A.lastGear!==undefined&&gnow>A.lastGear&&gnow>1&&up){A.cut=VV.bike?0.1:0.16;if(!VV.bike)A.pop(0.7);}A.lastGear=gnow;if(A.cut>0)A.cut-=dt;
  const inside=game.cam===1&&!VV.bike;   // dentro del coche el motor se oye amortiguado
  A.lp.frequency.setTargetAtTime(inside?650+rpm*0.08:file?1500+A.load*6500+rpm*0.4:VV.bike&&VK!=='scooter'?700+rpm*0.1+A.load*900:1200+rpm*0.35+A.load*1800,T,0.06);
  A.turbo.frequency.setTargetAtTime(1400+rpm*0.95,T,0.08);A.tg.gain.setTargetAtTime(!VV.bike?A.load*clamp((rpm-2200)/4000,0,1)*0.012:0,T,0.1);
  A.intF.frequency.setTargetAtTime(600+rpm*0.22,T,0.08);A.ig.gain.setTargetAtTime(A.load*clamp(rpm/7000,0.15,1)*(VV.bike?0.05:0.03),T,0.08);
  const sp=Math.abs(fs);A.sqG.gain.setTargetAtTime(!VV.bike&&slip>1.4&&sp>4?Math.min(0.09,(slip-1.2)*0.03):(player.brakeP>0.95&&sp>8?0.025:0),T,0.05);
  A.wG.gain.setTargetAtTime(Math.min(0.12,sp*sp*0.00009)*(inside?0.4:1),T,0.2);
  A.hg.gain.setTargetAtTime(horn?0.12:0,T,0.015);
  const bo=player.blink&&(blinkT%0.76)<0.38;if(player.blink&&bo!==lastBlinkOn&&!VV.bike)A.click(bo);lastBlinkOn=bo;}
addEventListener('keydown',e=>{if(e.code==='KeyH'&&!(e.target&&e.target.tagName==='INPUT')&&!enPantalla())horn=true;});addEventListener('keyup',e=>{if(e.code==='KeyH')horn=false;});

/* =========================================================
   GPS DE TODA ESPAÑA: mapa por imágenes (teselas de © OpenStreetMap, sin clave)
   Las teselas ya vienen dibujadas, así que mover o alejar el mapa no da tirones. Se oscurecen al llegar para que casen con el HUD.
   ========================================================= */
const TILE_URL=(z,x,y)=>`https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const TILE_PX=256,TILE_MAXZ=19;
const tileCache=new Map();let tileLoads=0,tileNew=false;
function oscurecer(img){const c=document.createElement('canvas');c.width=img.naturalWidth||TILE_PX;c.height=img.naturalHeight||TILE_PX;const g=c.getContext('2d');
  if('filter' in g){g.filter='invert(1) hue-rotate(180deg) brightness(0.86) contrast(0.92) saturate(0.55)';}g.drawImage(img,0,0);return c;}
function getTile(z,x,y){const n=1<<z;if(x<0||y<0||x>=n||y>=n)return null;const k=z+'/'+x+'/'+y;let t=tileCache.get(k);
  if(t){t.used=performance.now();return t;}if(tileLoads>=10)return null;
  t={img:new Image(),ok:false,used:performance.now()};tileCache.set(k,t);tileLoads++;
  t.img.onload=()=>{try{t.img=oscurecer(t.img);}catch(_){}t.ok=true;tileLoads--;tileNew=true;};t.img.onerror=()=>{tileLoads--;setTimeout(()=>tileCache.delete(k),15000);};
  t.img.src=TILE_URL(z,x,y);
  if(tileCache.size>800){const arr=[...tileCache.entries()].sort((a,b)=>a[1].used-b[1].used);for(let i=0;i<200;i++)tileCache.delete(arr[i][0]);}
  return t;}
// coordenadas: latitud/longitud <-> plano del juego (exacto también lejos del origen)
function ll2local(lat,lon){return fix((lon-LON0)*KX,(LAT0-lat)*KZ);}
function local2ll(x,z){let px=x,pz=z;for(let i=0;i<5;i++){const r=fix(px,pz);px+=x-r[0];pz+=z-r[1];}return[LAT0-pz/KZ,LON0+px/KX];}
const t2lon=(x,z)=>x/(1<<z)*360-180,t2lat=(y,z)=>{const n=Math.PI-2*Math.PI*y/(1<<z);return 180/Math.PI*Math.atan(Math.sinh(n));};
const lon2t=(lon,z)=>(lon+180)/360*(1<<z),lat2t=(lat,z)=>{const r=lat*Math.PI/180;return(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*(1<<z);};
// zoom de teselas para que 1 píxel de la imagen sea más o menos 1 píxel de pantalla
function tileZoom(pxPerM){return clamp(Math.round(Math.log2(40075016*Math.cos(LAT0*Math.PI/180)*pxPerM/TILE_PX)),3,TILE_MAXZ);}
// dibuja las teselas que cubren el rectángulo (x0,z0)-(x1,z1) del juego; P pasa del juego al lienzo
function drawTiles(g,P,x0,z0,x1,z1,z){let tx0=1e9,ty0=1e9,tx1=-1e9,ty1=-1e9;
  for(const [x,y] of[[x0,z0],[x1,z0],[x0,z1],[x1,z1],[(x0+x1)/2,z0],[(x0+x1)/2,z1]]){const [la,lo]=local2ll(x,y);const tx=lon2t(lo,z),ty=lat2t(la,z);tx0=Math.min(tx0,tx);tx1=Math.max(tx1,tx);ty0=Math.min(ty0,ty);ty1=Math.max(ty1,ty);}
  const n=1<<z;tx0=Math.max(0,Math.floor(tx0));ty0=Math.max(0,Math.floor(ty0));tx1=Math.min(n-1,Math.floor(tx1));ty1=Math.min(n-1,Math.floor(ty1));
  if((tx1-tx0+1)*(ty1-ty0+1)>260)return 0;let drawn=0;
  for(let ty=ty0;ty<=ty1;ty++)for(let tx=tx0;tx<=tx1;tx++){
    // si la tesela aún no ha llegado, se usa un trozo de una más grande que ya esté
    let t=getTile(z,tx,ty),sx=0,sy=0,sw=512;
    if(!t||!t.ok){t=null;for(let k=1;k<=5&&z-k>=0;k++){const p=tileCache.get((z-k)+'/'+(tx>>k)+'/'+(ty>>k));if(p&&p.ok){t=p;sw=512/(1<<k);sx=(tx-((tx>>k)<<k))*sw;sy=(ty-((ty>>k)<<k))*sw;break;}}}
    if(!t)continue;
    // lejos del punto de salida el plano del juego se curva: con poco zoom cada tesela se dibuja en trozos para que encajen
    const sub=z>=13?1:z>=10?2:z>=8?4:8,cell=512/sub,q=(t.img.naturalWidth||t.img.width||512)/512,G=[];
    for(let j=0;j<=sub;j++){const row=[];const la=t2lat(ty+j/sub,z);for(let i=0;i<=sub;i++)row.push(P(...ll2local(la,t2lon(tx+i/sub,z))));G.push(row);}
    for(let j=0;j<sub;j++)for(let i=0;i<sub;i++){const nw=G[j][i],ne=G[j][i+1],so=G[j+1][i];
      g.save();g.transform((ne[0]-nw[0])/cell,(ne[1]-nw[1])/cell,(so[0]-nw[0])/cell,(so[1]-nw[1])/cell,nw[0],nw[1]);
      g.drawImage(t.img,(sx+i*sw/sub)*q,(sy+j*sw/sub)*q,sw/sub*q,sw/sub*q,-0.6,-0.6,cell+1.2,cell+1.2);g.restore();}
    drawn++;}
  return drawn;}
setInterval(()=>{if(tileNew&&game.mapOpen){tileNew=false;drawBigMap();}},250);
/* mapa grande plano (proyección de Mercator, como en WorldClaus): nunca se dobla, y es un solo mapa del mundo (no se repite a los lados) */
const mX=lon=>(lon+180)/360,mY=lat=>{const r=clamp(lat,-85,85)*Math.PI/180;return(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2;};
const mLon=x=>x*360-180,mLat=y=>{const n=Math.PI-2*Math.PI*y;return 180/Math.PI*Math.atan(Math.sinh(n));};
function local2m(x,z){const [la,lo]=local2ll(x,z);return[mX(lo),mY(la)];}
const M_POR_U=40075016*Math.cos(LAT0*Math.PI/180);   // metros por unidad de Mercator a esta latitud
const M0=[mX(LON0),mY(LAT0)];
function tilesMerc(g,cx,cy,S,W,H,dpr){const z=clamp(Math.round(Math.log2(S*dpr/TILE_PX)),2,TILE_MAXZ),n=1<<z,ts=S/n;
  const x0=Math.max(0,Math.floor((cx-W/2/S)*n)),x1=Math.min(n-1,Math.floor((cx+W/2/S)*n)),y0=Math.max(0,Math.floor((cy-H/2/S)*n)),y1=Math.min(n-1,Math.floor((cy+H/2/S)*n));
  if((x1-x0+1)*(y1-y0+1)>320)return 0;let drawn=0;
  for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++){let t=getTile(z,tx,ty),sx=0,sy=0,sw=TILE_PX;
    if(!t||!t.ok){t=null;for(let k=1;k<=6&&z-k>=0;k++){const p=tileCache.get((z-k)+'/'+(tx>>k)+'/'+(ty>>k));if(p&&p.ok){t=p;sw=TILE_PX/(1<<k);sx=(tx-((tx>>k)<<k))*sw;sy=(ty-((ty>>k)<<k))*sw;break;}}}
    if(!t)continue;const q=(t.img.width||TILE_PX)/TILE_PX;g.drawImage(t.img,sx*q,sy*q,sw*q,sw*q,(tx/n-cx)*S+W/2-0.5,(ty/n-cy)*S+H/2-0.5,ts+1,ts+1);drawn++;}
  return drawn;}
// el mapa nunca enseña lo que hay fuera del mundo: zoom mínimo y desplazamiento limitados
function bmLimitar(W,H){BM.S=clamp(BM.S,Math.max(W,H,TILE_PX*2),TILE_PX*(1<<20));const hx=W/2/BM.S,hy=H/2/BM.S;BM.mx=clamp(BM.mx,hx,1-hx);BM.my=clamp(BM.my,hy,1-hy);}

/* minimapa */
const MS=0.55;const mmBase=document.createElement('canvas');mmBase.width=Math.ceil((maxX-minX)*MS);mmBase.height=Math.ceil((maxZ-minZ)*MS);
{const g=mmBase.getContext('2d');g.fillStyle='#232932';g.fillRect(0,0,mmBase.width,mmBase.height);const tp=(x,z)=>[(x-minX)*MS,(z-minZ)*MS];
 const fillP=(p,col)=>{g.fillStyle=col;g.beginPath();for(let k=0;k<p.length/2;k++){const [x,y]=tp(p[2*k],p[2*k+1]);k?g.lineTo(x,y):g.moveTo(x,y);}g.closePath();g.fill();};
 for(const b of D.buildings)fillP(b.p,'#3a414c');g.lineCap='round';g.lineJoin='round';
 for(const e of E){g.strokeStyle=e.t==='primary'||e.t==='secondary'?'#e0a526':'#9aa0a8';g.lineWidth=Math.max(1.6,e.w*MS);g.beginPath();for(let k=0;k<e.n;k++){const [x,y]=tp(e.p[2*k],e.p[2*k+1]);k?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();}}
const mm=$('mm'),mg=mm.getContext('2d');
function drawMinimap(){const W=mm.width,H=mm.height;mg.save();mg.clearRect(0,0,W,H);mg.beginPath();mg.arc(W/2,H/2,W/2,0,Math.PI*2);mg.clip();mg.fillStyle='#1a1f27';mg.fillRect(0,0,W,H);
  mg.translate(W/2,H/2);mg.rotate(-Math.PI/2-player.h);mg.scale(1.35,1.35);mg.translate(-(player.x-minX)*MS,-(player.z-minZ)*MS);{const R=W/2/(1.35*MS)+20;const nt=drawTiles(mg,(x,z)=>[(x-minX)*MS,(z-minZ)*MS],player.x-R,player.z-R,player.x+R,player.z+R,tileZoom(1.35*MS));if(!nt)mg.drawImage(mmBase,0,0);}if(CALLES.length&&!tileCache.size){const R=300;mg.lineCap='round';mg.lineJoin='round';for(const c of callesNear(player.x-R,player.z-R,player.x+R,player.z+R)){const col=CALLECOL[c.t];mg.strokeStyle=col||'#9aa0a8';mg.lineWidth=(col?10:6)*MS;mg.beginPath();for(let k=0;k<c.p.length;k+=2){const x=(c.p[k]-minX)*MS,y=(c.p[k+1]-minZ)*MS;k?mg.lineTo(x,y):mg.moveTo(x,y);}mg.stroke();}}drawRoute();drawGuide();
  mg.fillStyle='#f3eee4';for(const c of ai){mg.beginPath();mg.arc((c.x-minX)*MS,(c.z-minZ)*MS,c.kind==='bus'?3.2:2.2,0,7);mg.fill();}
  mg.restore();mg.fillStyle='#d0282e';mg.strokeStyle='#fff';mg.lineWidth=2;mg.beginPath();mg.moveTo(W/2,H/2-13);mg.lineTo(W/2+9,H/2+10);mg.lineTo(W/2,H/2+5);mg.lineTo(W/2-9,H/2+10);mg.closePath();mg.fill();mg.stroke();
  const na=-Math.PI-player.h;mg.fillStyle='#19d3ff';mg.font='700 22px "Chakra Petch", sans-serif';mg.textAlign='center';mg.textBaseline='middle';mg.fillText('N',W/2+Math.cos(na)*(W/2-18),H/2+Math.sin(na)*(H/2-18));}

/* =========================================================
   FÍSICA DEL JUGADOR
   ========================================================= */
let prevX=player.x,prevZ=player.z,groundT=0;
function capsulePush(ox,oz,oh,olen,orad,hitRef,soft){const dx=player.x-ox,dz=player.z-oz;if(dx*dx+dz*dz>(olen/2+3.5)**2)return;
  const cfx=Math.cos(oh),cfz=Math.sin(oh);const fx=Math.cos(player.h),fz=Math.sin(player.h);
  for(const o of[VV.co+0.1,-VV.co-0.1]){const px=player.x+fx*o,pz=player.z+fz*o;const al=clamp((px-ox)*cfx+(pz-oz)*cfz,-olen/2+orad*0.8,olen/2-orad*0.8);const qx=ox+cfx*al,qz=oz+cfz*al;const ex=px-qx,ez=pz-qz;const dd=Math.hypot(ex,ez);const need=VV.cr+0.05+orad;
    if(dd<need&&dd>0.01){const nx=ex/dd,nz=ez/dd;player.x+=nx*(need-dd);player.z+=nz*(need-dd);const vn=player.vx*nx+player.vz*nz;if(vn<0){hitRef.v=Math.max(hitRef.v,-vn);player.vx-=nx*vn*1.35;player.vz-=nz*vn*1.35;player.vx*=0.72;player.vz*=0.72;if(soft)soft();}}}}
let dashT=0;
/* =========================================================
   FÍSICA REALISTA
   Coche: modelo de dos ejes con neumáticos tipo Pacejka, círculo de fricción, reparto de pesos
   (longitudinal y lateral), motor con curva de par, cambio automático de 9 marchas, tracción 4x4,
   frenos con reparto 62/38 y ABS, freno de mano que bloquea el eje trasero.
   Motos: la inclinación manda el giro (giro coordinado g·tan(inclinación)/v), dinámica de
   inclinación con inercia, límite de caballito y de "stoppie", ABS en el scooter.
   ========================================================= */
const TQ=(rpm,V)=>{const x=rpm/V.redline;const k=V.torqueCurve;for(let i=1;i<k.length;i++)if(x<=k[i][0]){const a=k[i-1],b=k[i];return V.Tmax*lerp(a[1],b[1],(x-a[0])/(b[0]-a[0]));}return 0;};
const pac=(alpha,B)=>Math.sin(1.45*Math.atan(B*alpha))/Math.sin(1.45*Math.atan(1e9));   // curva de deriva normalizada (pico = 1)
player.gear=1;player.rpm=900;player.shiftT=0;player.brakeP=0;player.revHold=0;player.leanV=0;player.wh=0;player.whV=0;player.whT=0;
function carGearbox(dt,u,up,down){const V=VV;const rw=V.rw;const wheelRpm=Math.abs(u)/rw*60/(2*Math.PI);
  if(player.gear>0&&down&&Math.abs(u)<0.3){player.revHold+=dt;if(player.revHold>0.35){player.gear=-1;player.shiftT=0.3;}}else if(player.gear<0&&up&&Math.abs(u)<0.3){player.revHold+=dt;if(player.revHold>0.2){player.gear=1;player.shiftT=0.3;}}else player.revHold=0;
  const ratio=player.gear<0?V.gearR:V.gears[player.gear-1];let rpm=wheelRpm*ratio*V.final;
  if(player.gear>0&&player.shiftT<=0){const thr=player.gear>0?up:down;
    if(rpm>(thr?V.upRpm:V.upRpm*0.45)&&player.gear<V.gears.length){player.gear++;player.shiftT=V.shift||0.22;}
    else if(player.gear>1){const lower=wheelRpm*V.gears[player.gear-2]*V.final;if(rpm<(thr?V.downRpm*1.6:V.downRpm)&&lower<V.upRpm*0.92){player.gear--;player.shiftT=V.shift||0.18;}}}
  player.shiftT=Math.max(0,player.shiftT-dt);
  const thrIn=player.gear<0?down:up;const idle=thrIn?2200:800;player.rpm=lerp(player.rpm,clamp(Math.max(rpm,Math.abs(u)<1?idle:900),700,V.redline+200),Math.min(1,dt*18));}
function stepPlayer(dt){const inp=game.started&&!game.over&&!game.mapOpen;const shift=inp&&(keys.ShiftLeft||keys.ShiftRight);const V=VV,g=9.81;const SPC=SPORT_ON&&!V.bike;const MU=V.mu*(ARC?1.6:1)*(SPC?1.3:1),IZ=ARC?0.6:1;   // modo sport del coche: más agarre, más potencia y más estabilidad
  const up=inp&&(keys.KeyW||keys.ArrowUp||touch.G),down=inp&&(keys.KeyS||keys.ArrowDown||touch.B),left=inp&&(keys.KeyA||keys.ArrowLeft||touch.L),right=inp&&(keys.KeyD||keys.ArrowRight||touch.R),hb=inp&&keys.Space;
  let fx=Math.cos(player.h),fz=Math.sin(player.h);let u=player.vx*fx+player.vz*fz,v=player.vx*(-fz)+player.vz*fx,r=player.r||0;
  const target=inp&&pad.activo&&pad.dir?pad.dir:(right?1:0)-(left?1:0);const rate=target?(ARC?(V.bike?9:7):(V.bike?6:5))/(1+Math.abs(u)/(V.bike?(ARC?70:50):(ARC?30:26))):(ARC?10:7);player.steer+=clamp(target-player.steer,-rate*dt,rate*dt);
  const L=V.a+V.b,m=V.m;let ax=0,ay=0;
  // pedal de freno con subida progresiva (0,12 s) y suelta rápida
  const rev=!V.bike&&player.gear<0;const brakeIn=V.bike?(down&&u>0.2):(rev?(up&&u<-0.2):(down&&u>0.2));
  player.brakeP=brakeIn?Math.min(1,player.brakeP+dt*(ARC?25:9)):Math.max(0,player.brakeP-dt*14);player.braking=player.brakeP>0.05||hb;
  if(!V.bike)carGearbox(dt,u,up,down);
  const N=Math.max(6,Math.ceil(dt/0.002)),h=dt/N;
  for(let it=0;it<N;it++){const sp=Math.abs(u),sg=u>=0?1:-1;
    const drag=0.5*1.2*V.CdA*u*Math.abs(u)+V.Crr*m*g*Math.tanh(u*3)+m*g*Math.sin(player.slope);
    if(!V.bike){
      // dirección: el volante llega hasta el ángulo útil (máximo agarre), nunca más allá
      const DF=0.6*(V.ClA||0)*u*u,gE=g+DF/m;   // carga aerodinámica (solo el F1)
      const dl=Math.min(V.dmax,Math.atan(L*MU*gE/Math.max(u*u,0.01))+0.12*clamp(1-sp/40,0.4,1))*(SPC?clamp(1-sp/90,0.55,1):1);const delta=player.steer*dl;
      const Fzf=Math.max(m*g*0.12,m*g*V.b/L-m*ax*V.hcg/L)+DF*(V.aeroBal||0),Fzr=Math.max(m*g*0.12,m*g*V.a/L+m*ax*V.hcg/L)+DF*(1-(V.aeroBal||0));
      const latLoss=1-0.07*Math.min(1.4,Math.abs(ay)/g);   // sensibilidad a la carga: el reparto lateral resta agarre
      const muF=MU*latLoss,muR=MU*latLoss;
      // motor y transmisión
      let Fdrive=0;const thr=rev?down:up;
      if(player.shiftT<=0){const ratio=rev?V.gearR:V.gears[player.gear-1];const T=(thr?(player.rpm<V.redline?TQ(player.rpm,V):0):-V.engBrake*(ARC?2:1)*(player.rpm/V.redline))*(SPC&&thr?1.75:1);
        Fdrive=T*ratio*V.final*0.88/V.rw*(rev?-1:1);if(!thr&&sp<1.5)Fdrive=0;}
      if(!rev&&u>(SPC?Math.max(88,V.vmax*1.08):V.vmax))Fdrive=Math.min(Fdrive,0);if(rev&&u<-6)Fdrive=Math.max(Fdrive,0);   // marcha atrás limitada a unos 20 km/h
      // control de tracción: cada eje empuja solo con el agarre que le deja la curva; lo que sobra atrás pasa delante (quattro)
      const latF=Math.min(1,Math.abs(player.fyF||0)/(muF*Fzf)),latR=Math.min(1,Math.abs(player.fyR||0)/(muR*Fzr));
      const okF=Math.sqrt(Math.max(0.12,1-latF*latF)),okR=Math.sqrt(Math.max(0.12,1-latR*latR)),tcF=muF*Fzf*okF*0.92,tcR=muR*Fzr*okR*0.85;
      let Fdf=Fdrive*V.split,Fdr=clamp(Fdrive*(1-V.split),-tcR,tcR);Fdf=clamp(Fdf+Fdrive*(1-V.split)-Fdr,-tcF,tcF);
      // frenos con ABS: cada eje frena como mucho lo que su agarre permite
      const bm=ARC?1+sp/45:1;const dem=player.brakeP*(ARC?1.8:1.25)*(V.brk||1)*bm*m*g;let Fbf=Math.min(dem*0.62,muF*Fzf*0.96*bm*Math.max(0.55,okF)),Fbr=Math.min(dem*0.38,muR*Fzr*0.96*bm*Math.max(0.3,okR));let rearCap=1;
      if(hb){Fbr=muR*Fzr*0.75;rearCap=0.3;}
      if(sp<0.4&&(player.brakeP>0.1||hb)){u*=0.5;Fbf=Fbr=0;}
      const Fxf=Fdf-Fbf*sg,Fxr=Fdr-Fbr*sg;
      let Fyf=0,Fyr=0;
      if(sp>0.5){const af=Math.atan2(v+V.a*r,sp)-delta*sg,ar=Math.atan2(v-V.b*r,sp);
        const capF=muF*Fzf*Math.sqrt(Math.max(0.05,1-(Fxf/(muF*Fzf))**2)),capR=muR*Fzr*rearCap*Math.sqrt(Math.max(0.05,1-(Fxr/(muR*Fzr))**2));
        Fyf=-capF*pac(af,V.B);Fyr=-capR*pac(ar,V.B*(hb?0.6:1));}
      player.fyF=Fyf;player.fyR=Fyr;
      const cd=Math.cos(delta),sd=Math.sin(delta);
      const du=(Fxf*cd-Fyf*sd+Fxr-drag)/m+v*r,dv=(Fyf*cd+Fxf*sd+Fyr)/m-u*r,dr=(V.a*(Fyf*cd+Fxf*sd)-V.b*Fyr)/(V.Iz*IZ);
      u+=du*h;v+=dv*h;r+=dr*h;
      const kin=u<-0.3?1:clamp(1-sp/3,0,1);if(kin>0){r=lerp(r,u*Math.tan(delta)/L,kin);v*=1-kin*0.6;}
      // control de estabilidad suave (como el ESP de serie): solo corrige derrapes grandes sin freno de mano
      if(!hb&&sp>2){const beta=Math.atan2(v,sp);const rMax=MU*gE/sp,rT=clamp(u*Math.tan(delta)/L,-rMax,rMax),er=r-rT;
        if(Math.abs(er)>0.03)r-=Math.sign(er)*Math.min(Math.abs(er)-0.03,(ARC?9:5)*Math.abs(er)*h);
        if(Math.abs(beta)>(ARC?0.05:0.07))v*=Math.exp(-(ARC?8:5)*h);}
      // sport: el coche va pegado al suelo, la guiñada sigue a la dirección y el derrape se corta mucho antes
      if(SPC&&sp>3){const rk=u*Math.tan(delta)/L;r=lerp(r,rk,Math.min(1,h*6));v*=Math.exp(-4*h);}
      ax=du-v*r;ay=dv+u*r;}
    else{
      // MOTO
      const bm=ARC?1+sp/45:1;   // ayuda de frenada en arcade: a más velocidad, más mordiente
      const Fzf=Math.max(m*g*0.02,m*g*V.b/L-m*ax*V.hcg/L),Fzr=Math.max(m*g*0.02,m*g*V.a/L+m*ax*V.hcg/L);
      let latUse,rNew;
      if(ARC){// arcade: el manillar decide el giro (limitado por el agarre) y la inclinación es la que corresponde, más contenida
        const rmax=sp>0.5?MU*g/Math.max(sp,0.5):9;const rK=u*Math.tan(player.steer*0.62)/L;const rT=clamp(rK,-rmax,rmax);rNew=r+(rT-r)*Math.min(1,h*9);
        const lt=clamp(Math.atan(u*rNew/g)*0.62,-0.62,0.62);player.leanV+=((lt-player.lean)*70-player.leanV*15)*h;player.lean+=player.leanV*h;
        latUse=Math.min(0.97,Math.abs(u*rNew)/(MU*g));}
      else{// realista: la inclinación manda el giro (giro coordinado)
        const maxLean=Math.min(0.98,Math.atan(MU)*0.96);const want=player.steer*maxLean*clamp((sp-1)/7,0,1);
        player.leanV+=((want-player.lean)*V.leanK-player.leanV*V.leanD)*h;player.lean=clamp(player.lean+player.leanV*h,-maxLean,maxLean);
        const rLean=sp>0.5?g*Math.tan(player.lean)/Math.max(sp,0.5):0,rKin=u*Math.tan(player.steer*0.55)/L;const wk=clamp((sp-1.5)/3,0,1);rNew=lerp(rKin,rLean,wk);
        latUse=Math.min(0.97,Math.abs(Math.tan(player.lean))/MU);}
      const longCap=Math.sqrt(1-(ARC?0.45:1)*latUse*latUse);   // en curva queda menos agarre para acelerar o frenar
      // caballito: Mayús + acelerar levanta la rueda; la gravedad la baja; el freno trasero (Espacio) la baja rápido
      {const lift=shift&&up&&sp>1.5?V.whLift:0;const acc=lift-V.whG*Math.cos(player.wh)-2.2*player.whV-(hb?14:0)-(down?10:0);
       player.whV+=acc*h;player.wh+=player.whV*h;if(player.wh<=0){player.wh=0;if(player.whV<0)player.whV=0;}
       // giro estabilizado durante el caballito: el manillar marca el giro de forma suave y la moto no se tumba
       if(player.wh>0.05){const lt=clamp(player.steer*0.36*clamp(sp/6,0,1),-0.36,0.36);player.leanV+=((lt-player.lean)*16-player.leanV*6)*h;player.lean+=player.leanV*h;
         const rW=sp>0.5?g*Math.tan(player.lean)/Math.max(sp,2)*0.85:0;rNew=r+(rW-r)*Math.min(1,h*2.5);}}
      let F=0;
      if(up&&u>-0.3){const SP=SPORT_ON,vmx=SP?70:V.vmax,Pw=SP?165000:V.P,Fm=SP?V.Fmax*1.45:V.Fmax;const gov=1-clamp((u-vmx*0.95)/(vmx*0.05),0,1);F=Math.min(Fm,Pw/Math.max(sp,2.5))*gov;
        F=Math.min(F,MU*Fzr*longCap,m*g*V.b/V.hcg*(ARC?1.3:0.98));}                                  // tracción y caballito
      else if(!up&&!down&&!hb)F=-m*(ARC?1.2:0.6)*Math.tanh(u*2);                                       // freno motor
      if(down&&u<=0.2&&u>-2)F=-V.Fmax*0.15;                                                   // empujar marcha atrás despacio
      const dem=player.brakeP*(ARC?1.8:1.2)*bm*m*g;const wOn=player.wh>0.05;let Fbf=wOn?0:Math.min(dem*0.7,MU*Fzf*longCap*0.95*bm,m*g*V.a/V.hcg*(ARC?1.35:0.98)*bm),Fbr=Math.min(dem*0.3,MU*Fzr*longCap*0.9*bm);
      if(hb)Fbr=Math.max(Fbr,MU*Fzr*longCap*0.7);if(wOn&&down)Fbr=Math.max(Fbr,MU*m*g*0.5);
      if(sp<0.4&&(player.brakeP>0.1||hb)){u*=0.5;Fbf=Fbr=0;}
      const du=(F-(Fbf+Fbr)*sg-drag)/m;u+=du*h;
      r=rNew;v*=Math.exp(-20*h);ax=du;ay=u*r;}
    player.h+=r*h;}
  if(V.bike){if(player.wh>1.42){player.wh=0;player.whV=0;u=0;v=0;r=0;game.shake=1;toast('¡Te has caído!','Te has pasado de caballito. Dosifica con Mayús y frena atrás con Espacio.',false);if(exam.on)examFault('E','Caída de la motocicleta.');player.whT=0;}
    if(player.wh>0.12){player.whT=(player.whT||0)+dt;$('wheelie').hidden=false;$('whTxt').textContent=player.whT.toFixed(1)+' s';if(exam.on&&player.whT>0.4)examFault('E','Conducción temeraria: hacer el caballito.');}
    else if(player.whT>0){player.whT=0;$('wheelie').hidden=true;}}
  player.r=r;player.ax=lerp(player.ax,ax,Math.min(1,dt*10));player.ay=lerp(player.ay,ay,Math.min(1,dt*10));slip=Math.abs(v)+(player.brakeP>0.95&&Math.abs(u)>8?1.2:0);
  fx=Math.cos(player.h);fz=Math.sin(player.h);player.vx=fx*u-fz*v;player.vz=fz*u+fx*v;
  prevX=player.x;prevZ=player.z;player.x+=player.vx*dt;player.z+=player.vz*dt;
  const hit={v:0};
  for(const o of[V.co,-V.co]){const cx=player.x+fx*o,cz=player.z+fz*o;for(const c of collideBuildings(cx,cz,V.cr+0.15)){player.x+=c.nx*c.pen;player.z+=c.nz*c.pen;const vn=player.vx*c.nx+player.vz*c.nz;if(vn<0){hit.v=Math.max(hit.v,-vn);player.vx-=c.nx*vn*1.3;player.vz-=c.nz*vn*1.3;player.vx*=0.7;player.vz*=0.7;player.r*=0.4;}}}
  for(const c of ai)capsulePush(c.x,c.z,c.h,c.len,c.kind==='bus'?1.3:0.95,hit,()=>{c.speed*=0.3;});
  // VERSIÓN DE PRUEBA: sin límites del mapa, se puede salir del recuadro
  if(hit.v>2.5&&exam.on&&game.started)examFault('E','Colisión con otro vehículo u obstáculo.');
  if(hit.v>4){game.shake=Math.min(1,hit.v/14);if(hit.v>6&&game.started)toast('¡Golpe!',`Choque a ${Math.round(hit.v*3.6)} km/h. Pulsa R si te quedas atascado.`,true);}
  const fs=player.vx*fx+player.vz*fz;player.acc=player.ax;player.lastFs=fs;
  // suspensión: cabeceo (se hunde el morro al frenar) y balanceo con muelle y amortiguador
  if(V.bike){const tp=clamp(-player.ax*0.007,-0.07,0.06);player.pv+=((tp-player.pitch)*80-player.pv*11)*dt;player.pitch+=player.pv*dt;player.roll=0;}
  else{const sk=V.susp||1,tp=clamp(-player.ax*0.008,-0.08,0.08)*sk,tr=clamp(-player.ay*0.009,-0.09,0.09)*sk;
    player.pv+=((tp-player.pitch)*110-player.pv*11)*dt;player.pitch+=player.pv*dt;player.rv+=((tr-player.roll)*100-player.rv*11)*dt;player.roll+=player.rv*dt;player.lean=0;}
  const dl=V.bike?0.55:Math.min(V.dmax,Math.atan(L*V.mu*(ARC?1.6:1)*g/Math.max(fs*fs,0.01))+0.12);
  for(const w of V.V.wheels){if(!(player.brakeP>0.98&&V.bike&&V!==VEH.scooter&&w===V.V.wheels[0]))w.w.rotation.x+=fs*dt/w.r;if(w.steer)w.pivot.rotation.y=-player.steer*dl;}
  if(V.bike){V.V.steer.rotation.y=-player.steer*0.55*clamp(1-(Math.abs(fs)-2)/6,0.12,1);if(V.V.steer2)V.V.steer2.rotation.y=V.V.steer.rotation.y;}
  else{const sw=V.V.steerWheel;sw.rotation.z=clamp(player.steer*dl*15,-2.6,2.6);if(V.V.volante){const want=clamp(player.steer*dl*(V.volK||10.5),-7.5,7.5);player.volA=player.volA||0;const mx=6.5*dt;player.volA+=clamp(lerp(player.volA,want,Math.min(1,dt*9))-player.volA,-mx,mx);V.V.volante(player.volA);}V.V.updateArms();
    dashT+=dt;if(dashT>0.12){dashT=0;V.V.drawDash(Math.abs(fs)*3.6,player.rpm,player.gear<0?'R':(!game.started?'P':'D'+player.gear),lastStreet);}}
  // en moto: al ir rápido acelerando el piloto se agacha sobre el depósito; al frenar se va incorporando poco a poco
  if(V.bike&&V.V.pose){const sp=Math.abs(fs),acel=(keys.KeyW||keys.ArrowUp||touch.G||pad.gas>0.2)&&game.started,fren=player.brakeP>0.3||keys.KeyS||keys.ArrowDown||touch.B||pad.freno>0.2;
    const obj=fren?0:acel?clamp((sp-3)/22,0,1):player.tuck||0;player.tuck=lerp(player.tuck||0,obj,Math.min(1,dt*(fren?0.9:obj>(player.tuck||0)?1.8:0.5)));
    // tumbado: se inclina toda la espalda desde la cadera (no se encorva), adelanta el cuerpo y levanta la mirada; las manos siguen en los puños
    const t=player.tuck,b=V.V.poseBase,c=V.V.pose,dep=VK==='scooter'?0.3:VK==='r1'?1.15:1;c.espalda=b.espalda+t*0.08*dep;c.cabeza=b.cabeza+t*0.35*dep;
    const rz=V.V.piloto.raiz;if(rz){rz.rotation.x=-(b.recline-t*0.62*dep);rz.position.y=b.y-t*0.07*dep;rz.position.z=b.z+t*0.1*dep;}}
  if(V.V.piloto&&game.cam!==2)V.V.piloto.actualizar();   // manos al volante/manillar (no hace falta en la vista aérea)
  player.tailMat.color.copy(player.braking?C('#ff2a1a').multiplyScalar(2.5):C('#8a120c'));
  if(slip>1.4||(hb&&Math.abs(fs)>6&&!V.bike))addSkid();
  return fs;}
// altura del suelo real bajo el vehículo. El modelo de Google tiene baches (coches aparcados, errores de malla), así que en vez de dos
// puntos se miden varios a lo largo de la marcha, se descartan los que se salen y se ajusta una recta: altura y pendiente salen suaves.
const _gs=[];
function updateGround(dt){if(!calibrated)return;groundT+=dt;if(groundT<1/30)return;groundT=0;const fx=Math.cos(player.h),fz=Math.sin(player.h);const from=player.gy+1.6;
  const sp=Math.abs(player.lastFs||0);const ahead=Math.min(8,2+sp*0.2);   // a más velocidad se mira más adelante: los baches se ven venir y no sacuden
  const offs=[-1.6,-0.5,0.6,1.6,1.6+ahead*0.33,1.6+ahead*0.66,1.6+ahead];_gs.length=0;
  for(const d of offs){const x=player.x+fx*d,z=player.z+fz*d;let y=ROAD.on?roadHeightAt(x,z):null;if(y===null)y=groundAt(x,z,from);if(y!==null&&Math.abs(y-player.gy)<(d>2?3.5:1.2))_gs.push([d,y]);}
  if(_gs.length>=2){
    // mediana y descarte de los puntos que se desvían (un coche aparcado, una marquesina)
    const ys=_gs.map(p=>p[1]).sort((a,b)=>a-b);const med=ys[ys.length>>1];const pts=_gs.filter(p=>Math.abs(p[1]-med)<0.45);const P=pts.length>=2?pts:_gs;
    let sd=0,sy=0,sdd=0,sdy=0;for(const [d,y] of P){sd+=d;sy+=y;sdd+=d*d;sdy+=d*y;}const n=P.length;const den=n*sdd-sd*sd;
    const m=Math.abs(den)>1e-6?(n*sdy-sd*sy)/den:0;const b=(sy-m*sd)/n;
    player.gyT=b;player.slopeT=Math.atan(clamp(m,-0.25,0.25));player.miss=0;}
  else{// si el suelo está lejos de donde creíamos durante un rato, nos recolocamos
    player.miss=(player.miss||0)+1;if(player.miss>12){const y=groundAt(player.x,player.z,player.gy+150);if(y!==null){player.gyT=y;player.slopeT=0;}player.miss=0;}}}
function placePlayerMesh(dt){if(player.gyT!==undefined&&!player.snapPending){const vmax=Math.max(3,Math.abs(player.lastFs||0)*0.08);const dy=(player.gyT-player.gy)*Math.min(1,dt*8);player.gy+=clamp(dy,-vmax*dt,vmax*dt);}else if(player.gyT!==undefined)player.gy=player.gyT;if(player.slopeT!==undefined)player.slope=lerp(player.slope,player.slopeT,Math.min(1,dt*5));
  pg.position.set(player.x,player.gy,player.z);pg.rotation.set(0,Math.PI/2-player.h,0);
  if(VV.bike){const w=player.wh||0,zr=VV.V.rearZ;VV.V.tilt.rotation.set(player.pitch-player.slope-w,0,player.lean);VV.V.tilt.position.set(0,-Math.sin(w)*zr,zr-Math.cos(w)*zr);}else VV.V.tilt.rotation.set(player.pitch-player.slope,0,player.roll);}

/* normas */
let ruleT=0;
function checkRules(fs,dt,t){const kmh=Math.abs(fs)*3.6;
  ruleT+=dt;if(ruleT>0.12){ruleT=0;const nr=nearestRoad(player.x,player.z,player.h);
    if(nr&&nr.d<=nr.e.w/2+1.2){game.curEdge=nr.e;game.limit=nr.e.v;const along=player.vx*nr.tx+player.vz*nr.tz;
      if(nr.e.o&&along<-1.5&&nr.d<nr.e.w/2-0.3){game.wrong+=0.12;if(game.wrong>1.2&&game.wrongEdge!==nr.e.i){game.wrongEdge=nr.e.i;if(game.started)fine('Dirección prohibida',500,6,'Circulas en sentido contrario al de la vía.');}}
      else{game.wrong=0;if(along>1)game.wrongEdge=-1;}
      setKind(CFG.region);setStreet(nr.e.name||(nr.e.t==='service'?'Vía de servicio':'Calle sin nombre'),true);}
    else{game.curEdge=null;if(!dondeEstoy())setStreet('Fuera de la calzada',false);}
    $('limit').textContent=game.limit;}
  if(game.started&&game.curEdge&&kmh>game.limit+0.5){if(!game.overspeed)game.overspeed={peak:kmh,limit:game.limit,t:0,done:false};const o=game.overspeed;o.peak=Math.max(o.peak,kmh);o.t+=dt;
    if(!o.done&&o.t>1.5){o.done=true;const [eur,p]=speedFine(o.limit,o.peak);fine('Exceso de velocidad',eur,p,`Radar: ${Math.round(o.peak)} km/h en vía limitada a ${o.limit}.`);}}
  else if(game.overspeed&&kmh<game.limit-2)game.overspeed=null;
  $('limit').classList.toggle('over',kmh>game.limit+0.5&&!!game.curEdge);
  if(game.started&&Math.abs(fs)>1.5&&t-game.lastRed>3){const seen=new Set();outer:for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){const L=stopGrid.get(cellOf(player.x+di*CELL,player.z+dj*CELL));if(!L)continue;for(const s of L){if(seen.has(s))continue;seen.add(s);
      const a0=(prevX-s.x)*s.tx+(prevZ-s.z)*s.tz,a1=(player.x-s.x)*s.tx+(player.z-s.z)*s.tz;
      if(a0<0&&a1>=0){const lat=(player.x-s.x)*(-s.tz)+(player.z-s.z)*s.tx;const lo=s.o?-s.w/2-0.6:-0.6,hi=s.w/2+0.6;const vdir=(player.vx*s.tx+player.vz*s.tz);
        if(lat>=lo&&lat<=hi&&vdir>1&&light(s.g,t)===2){game.lastRed=t;fine('Semáforo en rojo',200,4,'Has rebasado la línea de detención con el semáforo en rojo.');break outer;}}}}}}
// dónde estoy fuera de la zona descargada: pregunta a OpenStreetMap (Nominatim) cada pocos segundos si te has movido
const DONDE={x:1e9,z:1e9,t:0,busy:false,calle:'',lugar:'',ok:false};
function dondeEstoy(){if(!game.started)return false;const now=performance.now();
  if(!DONDE.busy&&now-DONDE.t>3500&&Math.hypot(player.x-DONDE.x,player.z-DONDE.z)>120){DONDE.busy=true;DONDE.t=now;DONDE.x=player.x;DONDE.z=player.z;
    const [la,lo]=local2ll(player.x,player.z);
    fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=17&accept-language=es&lat=${la.toFixed(5)}&lon=${lo.toFixed(5)}`)
      .then(r=>r.json()).then(j=>{const a=(j&&j.address)||{};DONDE.calle=a.road||a.pedestrian||'';DONDE.lugar=[a.city||a.town||a.village||a.municipality||a.hamlet||'',a.province||a.state||''].filter((v,i,arr)=>v&&arr.indexOf(v)===i).join(' · ');DONDE.ok=true;})
      .catch(()=>{}).finally(()=>{DONDE.busy=false;});}
  if(!DONDE.ok||Math.hypot(player.x-DONDE.x,player.z-DONDE.z)>600)return false;
  if(DONDE.lugar)setKind(DONDE.lugar);setStreet(DONDE.calle||'Fuera de la calzada',!!DONDE.calle);return true;}
let lastKind='';function setKind(k){if(k!==lastKind){lastKind=k;$('plaqueKind').textContent=k;}}
let lastStreet='';function setStreet(n,on){if(n!==lastStreet){lastStreet=n;$('street').textContent=n;}$('plaque').classList.toggle('off',!on);}

/* cámara: se aleja al acelerar, se acerca al frenar; arrastrar para mirar */
const camPos=new THREE.Vector3(),camLook=new THREE.Vector3();let camInit=false,introA=0,accS=0;
const look={yaw:0,pitch:0,zoom:0,drag:false,lx:0,ly:0,idle:9};
const AER0={yaw:0,pitch:1.05,dist:65},aer={...AER0,base:null};   // vista aérea: giro libre, de casi horizontal a cenital, de 15 a 700 m
canvas.addEventListener('pointerdown',e=>{if(!game.started)return;look.drag=true;look.lx=e.clientX;look.ly=e.clientY;look.idle=0;try{canvas.setPointerCapture(e.pointerId);}catch(_){}});
canvas.addEventListener('pointermove',e=>{if(!look.drag)return;const dx=e.clientX-look.lx,dy=e.clientY-look.ly;look.lx=e.clientX;look.ly=e.clientY;if(game.cam===2){aer.yaw-=dx*0.006;aer.pitch=clamp(aer.pitch+dy*0.004,0.3,1.53);}else{look.yaw-=dx*0.0065;look.pitch=clamp(look.pitch+dy*0.0045,-0.45,0.95);}look.idle=0;});
const endDrag=()=>{look.drag=false;look.idle=0;};canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);
canvas.addEventListener('wheel',e=>{e.preventDefault();if(game.cam===2)aer.dist=clamp(aer.dist*Math.exp(e.deltaY*0.0012),15,700);else look.zoom=clamp(look.zoom+e.deltaY*0.004,-2.5,10);},{passive:false});
canvas.addEventListener('dblclick',()=>{look.yaw=0;look.pitch=0;look.zoom=0;Object.assign(aer,AER0);});
const camRig={yaw:0,yv:0,d:0,axs:0,f:1},head={lx:0,lz:0,turn:0};const _fpUp=new THREE.Vector3(),_Y=new THREE.Vector3(0,1,0),_eye=new THREE.Vector3();let fpOn=false;
const camSm={gy:null,slope:0};
function updateCamera(dt,fs){const fp=game.cam===1&&game.started;if(camSm.gy===null||Math.abs(player.gy-camSm.gy)>3)camSm.gy=player.gy;camSm.gy=lerp(camSm.gy,player.gy,Math.min(1,dt*14));camSm.slope=lerp(camSm.slope,player.slope,Math.min(1,dt*6));for(const v of[scooterV,crossV,r1V,yzV,crV])for(const o of v.rider.userData.head)o.visible=!(fp&&VV.V===v);for(const v of[suvV,scooterV,crossV,f1V,r1V,yzV,crV])if(v.piloto)v.piloto.verCabeza(!(fp&&VV.V===v));const hel=fp&&VV.bike;if(hel!==fpOn){fpOn=hel;$('helmet').hidden=!hel;}if(VV.V.setFP)VV.V.setFP(fp);{const nr=fp?0.06:0.3;if(camera.near!==nr){camera.near=nr;camera.updateProjectionMatrix();}}const fx=Math.cos(player.h),fz=Math.sin(player.h);let px,py,pz,lx,ly,lz;const gy=game.started?camSm.gy:player.gy;
  look.idle+=dt;const held=keys.KeyQ||keys.KeyE||keys.KeyB;
  if(!look.drag&&!held&&look.idle>1.6){const k=Math.min(1,dt*(Math.abs(fs)>2?2.0:0.5));look.yaw=lerp(look.yaw,0,k);look.pitch=lerp(look.pitch,0,k);}
  let yawUse=look.yaw;if(keys.KeyQ)yawUse=Math.PI*0.5;if(keys.KeyE)yawUse=-Math.PI*0.5;if(keys.KeyB)yawUse=Math.PI;
  accS=lerp(accS,player.acc||0,Math.min(1,dt*1.2));
  if(!game.started){camRig.yaw=player.h;introA+=dt*0.08;const r=16;px=player.x+Math.cos(introA)*r;pz=player.z+Math.sin(introA)*r;py=gy+4;lx=player.x;ly=gy+1.0;lz=player.z;}
  else if(game.cam===0){const fastL=look.drag||held,sp=Math.hypot(player.vx,player.vz);
    // dirección: la del coche, mezclada con la de la trayectoria cuando derrapa (así no da latigazos), con un muelle amortiguado
    let tgt=player.h;if(sp>4&&fs>0){const vy=Math.atan2(player.vz,player.vx);tgt+=angDiff(player.h,vy)*clamp((sp-4)/12,0,1)*0.5;}
    const e=angDiff(camRig.yaw,tgt+yawUse);
    if(fastL||Math.abs(e)>2.8&&sp<1){camRig.yaw+=e*Math.min(1,dt*12);camRig.yv=0;}
    else{const K=3.2;camRig.yv+=(K*K*e-2*K*camRig.yv)*dt;camRig.yv=clamp(camRig.yv,-3,3);camRig.yaw+=camRig.yv*dt;}
    // al acelerar se separa un poco y al frenar se acerca, suavizado (los golpes ya no la sacuden)
    camRig.axs=lerp(camRig.axs,clamp(player.ax||0,-15,15),Math.min(1,dt*2.5));camRig.d=lerp(camRig.d,clamp(-camRig.axs*0.025,-0.2,0.3),Math.min(1,dt*3));
    const dist=VV.cam+look.zoom-camRig.d+clamp(sp-20,0,70)*0.018,pa=0.2+look.pitch,a=camRig.yaw+Math.PI;
    px=player.x+Math.cos(a)*dist*Math.cos(pa);pz=player.z+Math.sin(a)*dist*Math.cos(pa);py=gy+VV.camY-0.15+Math.sin(pa)*dist;
    // si un edificio se mete entre la cámara y el vehículo, la cámara se acerca poco a poco (sin saltos)
    const hit=t=>collideBuildings(player.x+(px-player.x)*t,player.z+(pz-player.z)*t,0.5).length>0;let ff=1;
    if(hit(1)){let lo=0.25,hi=1;for(let i=0;i<5;i++){const m=(lo+hi)/2;if(hit(m))hi=m;else lo=m;}ff=lo;}
    camRig.f=lerp(camRig.f,ff,Math.min(1,dt*(ff<camRig.f?10:2)));
    px=player.x+(px-player.x)*camRig.f;pz=player.z+(pz-player.z)*camRig.f;py=gy+(py-gy)*(0.55+0.45*camRig.f);
    const ahead=2.5*(1-Math.min(1,Math.abs(yawUse)/1.2));lx=player.x+Math.cos(camRig.yaw)*ahead;ly=gy+VV.camY;lz=player.z+Math.sin(camRig.yaw)*ahead;}
  else if(game.cam===1){VV.V.tilt.updateWorldMatrix(true,false);_eye.copy(VV.V.eye);VV.V.tilt.localToWorld(_eye);const sp=Math.abs(fs);const bob=Math.sin(performance.now()*0.021)*Math.min(0.008,sp*0.0004)*(VV.bike?1:0.4);const rx2=-fz,rz2=fx;head.lx=lerp(head.lx,clamp(-(player.ay||0)*(VV.bike?0.002:0.009),-0.07,0.07),Math.min(1,dt*5));head.lz=lerp(head.lz,VV.bike?clamp((player.ax||0)*0.006,-0.05,0.05):clamp((player.ax||0)*0.002,-0.015,0.015),Math.min(1,dt*5));
    head.turn=lerp(head.turn,player.steer*Math.min(1,sp/6)*(VV.bike?0.08:0.16),Math.min(1,dt*3));
    const bump=(Math.sin(simT*17.3)*0.5+Math.sin(simT*7.1+1)*0.5)*Math.min(0.006,sp*0.0003);
    px=_eye.x+rx2*head.lx+fx*head.lz;py=_eye.y-(player.gy-camSm.gy)+bob+bump;pz=_eye.z+rz2*head.lx+fz*head.lz;const a=player.h+yawUse+head.turn,pp=VV.V.fpPitch-look.pitch*0.7+camSm.slope-(player.pitch||0)*0.5;lx=px+Math.cos(a)*Math.cos(pp)*20;lz=pz+Math.sin(a)*Math.cos(pp)*20;ly=py+Math.sin(pp)*20;_fpUp.setFromMatrixColumn(VV.V.tilt.matrixWorld,1).normalize().lerp(_Y,VV.bike?0.55:0.8).normalize();}
  else{if(aer.base===null)aer.base=player.h;aer.base+=angDiff(aer.base,player.h)*Math.min(1,dt*0.6);   // sigue al vehículo despacio; el giro del ratón se mantiene
    const dist=aer.dist,pa=aer.pitch,a=aer.base+Math.PI+aer.yaw,ah=Math.min(8,dist*0.08);px=player.x+Math.cos(a)*dist*Math.cos(pa);pz=player.z+Math.sin(a)*dist*Math.cos(pa);py=gy+Math.sin(pa)*dist;lx=player.x+fx*ah;ly=gy;lz=player.z+fz*ah;}
  const fast=look.drag||held;const k=game.started&&game.cam!==2?1:Math.min(1,dt*(game.started?(look.drag?14:6):2));
  if(!camInit){camPos.set(px,py,pz);camLook.set(lx,ly,lz);camInit=true;}
  camPos.x=lerp(camPos.x,px,k);camPos.y=lerp(camPos.y,py,k);camPos.z=lerp(camPos.z,pz,k);const kl=game.started&&game.cam===0?Math.min(1,dt*14):Math.min(1,k*1.6);camLook.x=lerp(camLook.x,lx,kl);camLook.y=lerp(camLook.y,ly,kl);camLook.z=lerp(camLook.z,lz,kl);
  if(game.cam!==1&&game.started&&camPos.y<gy+0.4)camPos.y=gy+0.4;
  // en la vista aérea se ve más lejos (niebla y distancia de dibujado según la altura)
  {const qf=QUAL[qi].far,wf=game.cam===2&&game.started?Math.max(qf,aer.dist*8+1500):qf;if(camera.far!==wf){camera.far=wf;camera.updateProjectionMatrix();scene.fog.far=wf*0.95;scene.fog.near=wf*(wf>qf?0.75:0.55);}}
  camera.position.copy(camPos);if(game.shake>0){camera.position.x+=(Math.random()-0.5)*game.shake*0.5;camera.position.y+=(Math.random()-0.5)*game.shake*0.35;game.shake=Math.max(0,game.shake-dt*2.5);}
  camera.up.copy(fp?_fpUp:_Y);camera.lookAt(camLook);
  const fov=(game.cam===1&&game.started?VV.fov:60)+(fp&&!VV.bike?0:clamp(Math.abs(fs)-12,0,30)*0.12);if(Math.abs(camera.fov-fov)>0.05){camera.fov=lerp(camera.fov,fov,Math.min(1,dt*3));camera.updateProjectionMatrix();}
  sky.position.copy(camera.position);}

/* calidad: resolución, detalle del modelo de Google y distancia */
const QUAL=[{name:'Baja',pr:0.75,err:20,far:1500},{name:'Media',pr:1,err:8,far:3000},{name:'Alta',pr:1.25,err:4,far:5000},{name:'Ultra',pr:1.5,err:1.5,far:5000}];
let qi=isTouch?0:1;try{const v=localStorage.getItem(PFX+'g-calidad');if(v!==null&&!isNaN(+v))qi=clamp(+v,0,QUAL.length-1);}catch(_){}
let dyn=1;
function setPR(){renderer.setPixelRatio(Math.min(devicePixelRatio,QUAL[qi].pr)*dyn);resize();}
function applyQuality(){const q=QUAL[qi];setPR();camera.far=q.far;camera.updateProjectionMatrix();scene.fog.far=q.far*0.95;scene.fog.near=q.far*0.55;if(tiles)tiles.errorTarget=q.err;$('bQual').firstChild.textContent='Calidad '+q.name.toLowerCase();}
function cycleQuality(){qi=(qi+1)%QUAL.length;dyn=1;try{localStorage.setItem(PFX+'g-calidad',String(qi));}catch(_){}applyQuality();toast('Calidad '+QUAL[qi].name.toLowerCase(),'',true);}
applyQuality();

/* atribución obligatoria de Google */
function updateAttribution(){if(!tiles)return;let txt='';try{const a=tiles.getAttributions?tiles.getAttributions():[];txt=a.filter(x=>x.type==='string').map(x=>x.value).join(' · ');}catch(_){}
  $('attr').textContent='Google'+(txt?' · '+txt:'')+' · Calles y GPS: © OpenStreetMap';}

/* =========================================================
   BUCLE
   ========================================================= */
/* =========================================================
   MODOS DE JUEGO: normal (con multas), libre y examen práctico
   ========================================================= */
game.mode='normal';try{const md=localStorage.getItem(PFX+'modo');if(/^(normal|libre|examen)$/.test(md||''))game.mode=md;}catch(_){}
function setMode(md){game.mode=md;try{localStorage.setItem(PFX+'modo',md);}catch(_){}
  document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('sel',b.dataset.mode===md));
  $('carnet').hidden=md!=='normal';$('examPanel').hidden=md!=='examen';examinerFig.visible=md==='examen';}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));

/* ---------- intermitentes (Z izquierda, X derecha) ---------- */
player.blink=0;let blinkT=0,blinkH0=0,blinkTurned=false;
const blinkMat=[0,1].map(()=>new THREE.MeshBasicMaterial({color:C('#5a3300'),toneMapped:false}));  // 0 = izquierdo, 1 = derecho
for(const [s,mi] of[[1,0],[-1,1]]){for(const p of[[s*0.62,0.66,2.25],[s*0.62,0.86,-2.43],[s*1.03,0.99,0.49]]){const b=new THREE.Mesh(rboxGeo(p[2]===0.49?0.02:0.09,0.035,p[2]===0.49?0.1:0.03,0.012),blinkMat[mi]);b.position.set(p[0],p[1],p[2]);suvV.tilt.add(b);}}
function setBlink(d){player.blink=player.blink===d?0:d;blinkH0=player.h;blinkTurned=false;blinkT=0;}
function updateBlink(dt){blinkT+=dt;const on=player.blink&&(blinkT%0.76)<0.38;
  $('bl').classList.toggle('on',on&&player.blink<0);$('br').classList.toggle('on',on&&player.blink>0);
  blinkMat[0].color.set(on&&player.blink<0?'#ffb000':'#5a3300');blinkMat[1].color.set(on&&player.blink>0?'#ffb000':'#5a3300');
  if(player.blink){if(Math.abs(angDiff(blinkH0,player.h))>0.9)blinkTurned=true;if(blinkTurned&&Math.abs(player.steer)<0.12&&Math.abs(player.r||0)<0.06)player.blink=0;}}

/* ---------- examinador sentado de copiloto ---------- */
const examinerFig=new THREE.Group();suvV.tilt.add(examinerFig);let exHead;
{const gb=new GB(),SH=C('#e9e6df'),JK=C('#2c3340'),PT=C('#3a3f47'),SK=C('#d2a689'),HR=C('#4a3a2c'),BL=C('#151515');const x=-0.4;
 for(const s of[-1,1]){const o=s*0.1;limb(gb,[x+o,0.8,-0.55],[x+o,0.8,-0.12],0.075,PT);limb(gb,[x+o,0.78,-0.12],[x+o,0.6,0.05],0.06,PT);rbox(gb,x+o,0.58,0.12,0.1,0.08,0.26,0.04,BL);
   limb(gb,[x+s*0.19,1.3,-0.7],[x+s*0.21,1.06,-0.55],0.055,JK);limb(gb,[x+s*0.21,1.06,-0.55],[x+s*0.09,0.97,-0.3],0.048,JK);gb.add(SPH,mat4(x+s*0.08,0.96,-0.27,0.045,0.04,0.05),SK);gb.add(SPH,mat4(x+s*0.19,1.31,-0.7,0.075,0.07,0.075),JK);}
 limb(gb,[x,0.9,-0.62],[x,1.28,-0.72],0.16,JK);rbox(gb,x,1.12,-0.6,0.12,0.36,0.02,0.01,SH,0,-0.25);gb.add(SPH,mat4(x,0.82,-0.6,0.18,0.1,0.15),PT);
 rbox(gb,x,0.94,-0.24,0.24,0.012,0.32,0.006,C('#8a6a44'),0,0.15);rbox(gb,x,0.947,-0.24,0.2,0.004,0.27,0.003,C('#f4f4f0'),0,0.15);
 limb(gb,[x,1.3,-0.71],[x,1.4,-0.71],0.045,SK);
 examinerFig.add(new THREE.Mesh(gb.geo(),vstd({roughness:0.8})));
 const hg=new GB();hg.add(SPH,mat4(0,0.09,0,0.1,0.12,0.11),SK);hg.add(SPH,mat4(0,0.13,-0.01,0.105,0.1,0.11),HR);rbox(hg,0,0.1,0.098,0.13,0.02,0.01,0.008,BL);
 exHead=new THREE.Mesh(hg.geo(),vstd({roughness:0.75}));exHead.position.set(x,1.42,-0.7);examinerFig.add(exHead);}

/* ---------- voz e indicaciones ---------- */
let voiceEs=null;const pickVoice=()=>{try{const vs=speechSynthesis.getVoices();voiceEs=vs.find(v=>/^es-ES/i.test(v.lang))||vs.find(v=>/^es/i.test(v.lang))||null;}catch(_){}};
try{pickVoice();speechSynthesis.onvoiceschanged=pickVoice;}catch(_){}
let lookAtDriver=0;
function say(text,arrow){$('exTxt').textContent=text;$('exArrow').textContent=arrow||'';$('examiner').hidden=false;$('examiner').classList.remove('pop');void $('examiner').offsetWidth;$('examiner').classList.add('pop');lookAtDriver=2.2;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='es-ES';if(voiceEs)u.voice=voiceEs;u.rate=1.02;speechSynthesis.speak(u);}catch(_){}}

/* ---------- ruta del examen sobre el grafo de calles ---------- */
const isRB=e=>!!e.j;const okEdge=e=>e.t!=='service'&&e.t!=='living_street';
const endNode=st=>st.dir>0?E[st.e].b:E[st.e].a;const nodeXZ=n=>[NX[2*n],NX[2*n+1]];
const outs=(n,fromE)=>dep[n].filter(o=>o.e!==fromE&&okEdge(E[o.e]));
function buildRoute(start,len){const R=[start];let tot=E[start.e].L*0.5;const used=new Set([start.e]);
  for(let g=0;g<500;g++){const cur=R[R.length-1];const n=endNode(cur);let o=outs(n,cur.e);if(!o.length)o=dep[n].filter(x=>x.e!==cur.e);if(!o.length)break;
    const fresh=o.filter(x=>!used.has(x.e));const pool=fresh.length?fresh:o;
    const w=pool.map(x=>{const e=E[x.e];const ahead=outs(endNode(x),x.e).length;return (ahead?1:0.05)*(e.L>25?1:0.6)*(isRB(e)?2.2:1)*(e.t==='residential'?1:1.5);});
    let r=Math.random()*w.reduce((a,b)=>a+b,0),pick=pool[pool.length-1];for(let i=0;i<pool.length;i++){r-=w[i];if(r<=0){pick=pool[i];break;}}
    R.push({e:pick.e,dir:pick.dir});used.add(pick.e);tot+=E[pick.e].L;if(tot>=len&&!isRB(E[pick.e])&&E[pick.e].L>45)break;}
  return R;}
const ORD=['primera','segunda','tercera','cuarta','quinta','sexta'];
function buildInstr(R){const I=[];let k=0;
  while(k<R.length-1){const a=R[k],b=R[k+1],n=endNode(a);
    if(isRB(E[b.e])&&!isRB(E[a.e])){let j=k+1,exits=0;while(j<R.length&&isRB(E[R[j].e])){if(dep[endNode(R[j])].some(o=>!isRB(E[o.e])&&okEdge(E[o.e])))exits++;j++;}
      if(j>=R.length)break;exits=Math.max(1,exits);const nm=E[R[j].e].name;
      I.push({k,node:n,type:'rb',exitK:j-1,exitNode:endNode(R[j-1]),req:1,text:`En la rotonda, tome la ${ORD[Math.min(exits,6)-1]} salida${nm?', hacia '+nm:''}.`,now:`${ORD[Math.min(exits,6)-1][0].toUpperCase()+ORD[Math.min(exits,6)-1].slice(1)} salida. Señalice antes de salir.`,arrow:'⟳ '+exits});k=j;continue;}
    if(isRB(E[a.e])){k++;continue;}
    const o=outs(n,a.e);if(o.length<=1){k++;continue;}
    const [nx,nz]=nodeXZ(n);const Pin=travelPoint(E[a.e],a.dir,Math.max(0,E[a.e].L-1)),Pout=travelPoint(E[b.e],b.dir,Math.min(10,E[b.e].L*0.6));
    const ang=angDiff(Math.atan2(Pin.tz,Pin.tx),Math.atan2(Pout.z-nz,Pout.x-nx));const nm=E[b.e].name&&E[b.e].name!==E[a.e].name?E[b.e].name:'';
    if(Math.abs(ang)<0.45){if(nm&&o.length>=2)I.push({k,node:n,type:'S',req:0,text:`En el próximo cruce, siga recto por ${nm}.`,now:'Siga recto.',arrow:'↑'});}
    else{const r=ang>0;I.push({k,node:n,type:r?'R':'L',req:r?1:-1,text:`En la próxima, gire a la ${r?'derecha':'izquierda'}${nm?', a '+nm:''}.`,now:`Aquí, a la ${r?'derecha':'izquierda'}.`,arrow:r?'↱':'↰'});}
    k++;}
  return I;}

const exam={on:false};
function startExam(){const nr=nearestRoad(player.x,player.z,player.h);let st;
  if(nr){const along=Math.cos(player.h)*nr.tx+Math.sin(player.h)*nr.tz;st={e:nr.e.i,dir:nr.e.o?1:(along>=0?1:-1)};}else st={e:0,dir:1};
  const R=buildRoute(st,2600);Object.assign(exam,{on:true,R,I:buildInstr(R),ri:0,ii:0,faults:[],cool:{},offT:0,offRoadT:0,laneT:0,slowT:0,stopT:0,phase:'drive',flags:{},sig:false,t:0,startT:simT});
  examHUD();const bike=VV.bike;
  say(bike?'Buenos días. Le sigo en el coche y le hablo por el intercomunicador. Cuando esté listo, inicie la marcha y siga recto hasta que le indique.':'Buenos días, soy su examinador. Abróchese el cinturón y, cuando esté listo, inicie la marcha. Siga recto hasta que le indique.','↑');}
function examFault(sev,text){if(!exam.on||exam.phase==='done')return;const now=simT;if(exam.cool[text]&&now-exam.cool[text]<7)return;exam.cool[text]=now;
  exam.faults.push({sev,text,where:lastStreet});const nm={L:'Falta leve',D:'Falta deficiente',E:'Falta eliminatoria'}[sev];toast(nm,text,sev==='L');examHUD();
  if(sev==='E'){say('Detenga el vehículo en cuanto pueda, por favor. El examen ha terminado.','■');exam.phase='done';setTimeout(()=>finishExam(),3200);}}
function examCounts(){const c={L:0,D:0,E:0};for(const f of exam.faults)c[f.sev]++;return c;}
function examHUD(){const c=examCounts();$('exL').textContent=c.L;$('exD').textContent=c.D;$('exE').textContent=c.E;
  const tot=exam.R?exam.R.length:1;$('exProg').style.width=Math.round(100*clamp((exam.ri||0)/Math.max(1,tot-1),0,1))+'%';}
function finishExam(){if(!exam.on)return;exam.on=false;exam.phase='done';const c=examCounts();
  const apto=c.E===0&&c.D<2&&!(c.D>=1&&c.L>=5)&&c.L<10;
  $('resTitle').innerHTML=apto?'<span>APTO</span>':'NO <span>APTO</span>';
  $('resTxt').textContent=apto?`Enhorabuena: has superado el examen práctico con ${c.D} falta${c.D===1?'':'s'} deficiente${c.D===1?'':'s'} y ${c.L} leve${c.L===1?'':'s'}.`:
    `No has superado el examen. ${c.E?'Has cometido una falta eliminatoria.':c.D>=2?'Has acumulado dos faltas deficientes.':c.D>=1?'Una deficiente y cinco o más leves.':'Has acumulado diez o más faltas leves.'}`;
  const ul=$('resList');ul.innerHTML='';if(!exam.faults.length){const li=document.createElement('li');li.textContent='Sin faltas. Conducción impecable.';ul.appendChild(li);}
  for(const f of exam.faults){const li=document.createElement('li');li.innerHTML=`<b class="sev${f.sev}">${{L:'Leve',D:'Deficiente',E:'Eliminatoria'}[f.sev]}</b> ${f.text}${f.where?` <span>· ${f.where}</span>`:''}`;ul.appendChild(li);}
  say(apto?'Hemos terminado. Enhorabuena, ha resultado apto.':'Hemos terminado. Lo siento, esta vez no ha resultado apto.',apto?'✓':'✗');
  setTimeout(()=>{$('result').hidden=false;},1400);}
function rerouteExam(){const nr=nearestRoad(player.x,player.z,player.h);if(!nr)return;const along=Math.cos(player.h)*nr.tx+Math.sin(player.h)*nr.tz;
  const left=Math.max(700,exam.R.slice(exam.ri).reduce((s,x)=>s+E[x.e].L,0));exam.R=buildRoute({e:nr.e.i,dir:nr.e.o?1:(along>=0?1:-1)},left);exam.I=buildInstr(exam.R);exam.ri=0;exam.ii=0;exam.flags={};exam.sig=false;
  say('No pasa nada, cambiamos el recorrido. Siga por esta calle hasta que le indique.','↑');}
let examTick=0;
function examUpdate(dt,fs){if(!exam.on||!game.started)return;exam.t+=dt;const sp=Math.abs(fs),kmh=sp*3.6;
  if(lookAtDriver>0){lookAtDriver-=dt;exHead.rotation.y=lerp(exHead.rotation.y,-0.55,Math.min(1,dt*5));}else exHead.rotation.y=lerp(exHead.rotation.y,Math.sin(simT*0.3)*0.25,Math.min(1,dt*2));
  if(exam.phase==='done')return;
  // faltas continuas
  if(player.ax<-7.2&&sp>4)examFault('L','Frenada brusca sin necesidad.');
  if(!game.curEdge&&sp>3){exam.offRoadT+=dt;if(exam.offRoadT>0.8){examFault('D','Salirse de la calzada o subirse a la acera.');exam.offRoadT=0;}}else exam.offRoadT=0;
  examTick+=dt;if(examTick<0.1)return;const tdt=examTick;examTick=0;
  const nr=nearestRoad(player.x,player.z,player.h);
  if(nr&&nr.d<=nr.e.w/2+1.5){let found=-1;for(let j=exam.ri;j<Math.min(exam.R.length,exam.ri+6);j++)if(exam.R[j].e===nr.e.i){found=j;break;}
    if(found>=0){exam.ri=found;exam.offT=0;}else if(sp>2&&exam.phase==='drive'){exam.offT+=tdt;if(exam.offT>2.5){exam.offT=0;rerouteExam();return;}}
    // carril contrario en calles de doble sentido
    if(!nr.e.o&&nr.e.w>=5.5&&sp>4){const along=player.vx*nr.tx+player.vz*nr.tz;const sg=along>=0?1:-1;const off=((player.x-nr.qx)*(-nr.tz)+(player.z-nr.qz)*nr.tx)*sg;
      if(off<-0.6){exam.laneT+=tdt;if(exam.laneT>2.5){examFault('D','Circular por el carril contrario.');exam.laneT=0;}}else exam.laneT=Math.max(0,exam.laneT-tdt);}
    // velocidad anormalmente reducida
    if(game.limit>=40&&kmh>1&&kmh<game.limit*0.35){exam.slowT+=tdt;if(exam.slowT>14){examFault('L','Circular a velocidad anormalmente reducida, entorpeciendo la circulación.');exam.slowT=0;}}else exam.slowT=0;}
  examHUD();
  // indicaciones del examinador
  const ins=exam.t>5?exam.I[exam.ii]:null;
  if(ins){const n=ins.type==='rb'?ins.node:ins.node;const [nx,nz]=nodeXZ(n);const d=Math.hypot(player.x-nx,player.z-nz);
    const passed=ins.type==='rb'?exam.ri>ins.exitK:exam.ri>ins.k;
    if(!exam.flags.a&&d<160){exam.flags.a=true;say(ins.text,ins.arrow);}
    if(!exam.flags.b&&d<38&&ins.type!=='S'){exam.flags.b=true;if(ins.type!=='rb')say(ins.now,ins.arrow);}
    if(ins.type==='rb'&&!exam.flags.c&&exam.ri>=ins.k+1){const [ex,ez]=nodeXZ(ins.exitNode);if(Math.hypot(player.x-ex,player.z-ez)<45){exam.flags.c=true;say(ins.now,ins.arrow);}}
    // ¿señaliza a tiempo?
    const sn=ins.type==='rb'?ins.exitNode:n;const [sx,sz]=nodeXZ(sn);const ds=Math.hypot(player.x-sx,player.z-sz);
    if(ins.req&&ds<42&&player.blink===ins.req&&(ins.type!=='rb'||exam.ri>ins.k))exam.sig=true;
    if(passed){if(ins.req&&!exam.sig)examFault('D',ins.type==='rb'?'No señalizar la salida de la glorieta.':`No señalizar el giro a la ${ins.req>0?'derecha':'izquierda'}.`);
      exam.ii++;exam.flags={};exam.sig=false;}}
  else if(exam.phase==='drive'&&exam.t>5&&exam.ii>=exam.I.length){const last=exam.R[exam.R.length-1];const P=travelPoint(E[last.e],last.dir,E[last.e].L*0.6);exam.end=[P.x,P.z];
    if(Math.hypot(player.x-P.x,player.z-P.z)<160||exam.ri>=exam.R.length-1){exam.phase='stop';say('Cuando pueda, detenga el vehículo a la derecha. Hemos terminado el recorrido.','⤓');}}
  if(exam.phase==='stop'){if(sp<0.4){exam.stopT+=tdt;if(exam.stopT>1.5){exam.phase='done';finishExam();}}else exam.stopT=0;}}
function examFineHook(title,detail,o){if(!exam.on)return;
  if(title==='Exceso de velocidad'){const ex=game.overspeed?game.overspeed.peak-game.overspeed.limit:0;examFault(ex>10?'E':'D',`Rebasar el límite de velocidad (${detail.replace(/^Radar: /,'')})`);}
  else if(title==='Semáforo en rojo')examFault('E','No respetar un semáforo en rojo.');
  else if(title==='Dirección prohibida')examFault('E','Circular en sentido contrario al establecido.');}
function drawRoute(){if(!exam.on||!exam.R)return;mg.strokeStyle='rgba(224,165,38,.85)';mg.lineWidth=4.5;mg.lineJoin='round';mg.lineCap='round';mg.beginPath();
  for(let j=exam.ri;j<exam.R.length;j++){const st=exam.R[j],e=E[st.e];const n=e.p.length/2;for(let k=0;k<n;k++){const q=st.dir>0?k:n-1-k;const x=(e.p[2*q]-minX)*MS,z=(e.p[2*q+1]-minZ)*MS;if(j===exam.ri&&k===0)mg.moveTo(x,z);else mg.lineTo(x,z);}}mg.stroke();}

setMode(game.mode);setPhys(ARC,true);
/* =========================================================
   MAPA GRANDE: todas las calles con nombre, marcas y ruta guiada
   ========================================================= */
const BM={cx:0,cz:0,s:0.5,markers:[],dest:null,route:null,chk:0,drag:null,labels:null};game.mapOpen=false;
try{const sv=JSON.parse(localStorage.getItem(PFX+'marcas')||'[]');if(Array.isArray(sv))BM.markers=sv.filter(p=>Array.isArray(p)&&p.length===2);}catch(_){}
const bmc=$('bm'),bmx=bmc.getContext('2d');
function saveMarks(){try{localStorage.setItem(PFX+'marcas',JSON.stringify(BM.markers));}catch(_){}}
// rótulos: para cada calle, los tramos más largos, separados entre sí
function buildLabels(){const by=new Map();for(const e of E){if(!e.name||e.t==='service')continue;if(!by.has(e.name))by.set(e.name,[]);by.get(e.name).push(e);}
  const L=[];for(const [nm,es] of by){es.sort((a,b)=>b.L-a.L);const placed=[];for(const e of es){if(e.L<35)break;const P=edgePoint(e,e.L/2);if(placed.some(q=>Math.hypot(q[0]-P.x,q[1]-P.z)<260))continue;
    placed.push([P.x,P.z]);let a=Math.atan2(P.tz,P.tx);if(a>Math.PI/2)a-=Math.PI;if(a<-Math.PI/2)a+=Math.PI;
    const major=/primary|secondary|tertiary/.test(e.t);L.push({nm,x:P.x,z:P.z,a,L:e.L,major});if(placed.length>=6)break;}}
  const by2=new Map();for(const c of CALLES){if(!c.n||c.L<35)continue;if(!by2.has(c.n))by2.set(c.n,[]);by2.get(c.n).push(c);}
  for(const [nm,cs] of by2){cs.sort((a,b)=>b.L-a.L);const placed=L.filter(l=>l.nm===nm).map(l=>[l.x,l.z]);for(const c of cs){const k=Math.max(0,Math.min(c.p.length/2-2,(c.p.length/4)|0));
    const x=(c.p[2*k]+c.p[2*k+2])/2,z=(c.p[2*k+1]+c.p[2*k+3])/2;if(placed.some(q=>Math.hypot(q[0]-x,q[1]-z)<260))continue;placed.push([x,z]);
    let a=Math.atan2(c.p[2*k+3]-c.p[2*k+1],c.p[2*k+2]-c.p[2*k]);if(a>Math.PI/2)a-=Math.PI;if(a<-Math.PI/2)a+=Math.PI;L.push({nm,x,z,a,L:c.L,major:!!CALLECOL[c.t]});if(placed.length>=6)break;}}
  L.sort((a,b)=>(b.major-a.major)||(b.L-a.L));return L;}
const ROADCOL_MAP={primary:'#e0a526',primary_link:'#e0a526',secondary:'#d8b45a',secondary_link:'#d8b45a',tertiary:'#cfc7a6',tertiary_link:'#cfc7a6'};
function drawBigMap(){const dpr=Math.min(2,devicePixelRatio||1),W=bmc.clientWidth,H=bmc.clientHeight;if(bmc.width!==Math.round(W*dpr)){bmc.width=Math.round(W*dpr);bmc.height=Math.round(H*dpr);}
  const g=bmx;g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#12161d';g.fillRect(0,0,W,H);bmLimitar(W,H);const S=BM.S,s=S/M_POR_U;
  // cerca de la zona cargada el plano del juego coincide con Mercator; los puntos sueltos (marcas, ruta, jugador) van exactos
  const X=x=>(M0[0]+x/M_POR_U-BM.mx)*S+W/2,Z=z=>(M0[1]+z/M_POR_U-BM.my)*S+H/2;const L=(x,z)=>{const m=local2m(x,z);return[(m[0]-BM.mx)*S+W/2,(m[1]-BM.my)*S+H/2];};
  const cx=(BM.mx-M0[0])*M_POR_U,cz=(BM.my-M0[1])*M_POR_U;
  const conTeselas=tilesMerc(g,BM.mx,BM.my,S,W,H,dpr)>0;
  if(!conTeselas&&s>0.02){
  const poly=(p,fill)=>{g.beginPath();for(let k=0;k<p.length;k+=2){const x=X(p[k]),y=Z(p[k+1]);k?g.lineTo(x,y):g.moveTo(x,y);}g.closePath();g.fillStyle=fill;g.fill();};
  for(const a of D.areas||[]){const c=a.k==='water'?'#1f3b57':a.k==='green'||a.k==='pitch'?'#1d3324':a.k==='sand'?'#4a4232':a.k==='marsh'?'#2a3328':null;if(c)poly(a.p,c);}
  if(s>0.35)for(const b of D.buildings)poly(b.p,'#262c36');
  g.lineCap='round';g.lineJoin='round';
  if(CALLES.length){const x0=cx-W/2/s,x1=cx+W/2/s,z0=cz-H/2/s,z1=cz+H/2/s;const set=callesNear(x0,z0,x1,z1);for(const pass of[0,1])for(const c of set){const col=CALLECOL[c.t];if(pass===0&&col||pass===1&&!col)continue;if(!col&&s<0.15)continue;
    g.strokeStyle=col||'#9aa3ae';g.lineWidth=Math.max(col?1.8:1.1,(col?10:6)*s);g.beginPath();for(let k=0;k<c.p.length;k+=2){const x=X(c.p[k]),y=Z(c.p[k+1]);k?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();}}
  for(const pass of[0,1])for(const e of E){const col=ROADCOL_MAP[e.t];if(pass===0&&col||pass===1&&!col)continue;g.strokeStyle=col||(e.t==='service'?'#4a5260':'#9aa3ae');g.lineWidth=Math.max(e.t==='service'?0.8:1.4,e.w*s);
    g.beginPath();for(let k=0;k<e.n;k++){const x=X(e.p[2*k]),y=Z(e.p[2*k+1]);k?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();}}
  // ruta guiada
  if(BM.route){g.strokeStyle='rgba(61,170,255,.95)';g.lineWidth=Math.max(4,6*s);g.beginPath();BM.route.forEach((p,i)=>{const [x,y]=L(p[0],p[1]);i?g.lineTo(x,y):g.moveTo(x,y);});g.stroke();}
  // nombres de calles
  if(!BM.labels)BM.labels=buildLabels();const boxes=[];g.textAlign='center';g.textBaseline='middle';
  if(!conTeselas)for(const l of BM.labels){if(!l.major&&s<0.45)continue;const x=X(l.x),y=Z(l.z);if(x<-100||y<-40||x>W+100||y>H+40)continue;const fs=l.major?13:11.5;g.font=`${l.major?700:600} ${fs}px Manrope, sans-serif`;
    const tw=g.measureText(l.nm).width;if(tw>l.L*s*1.15)continue;const r=tw/2+6;if(boxes.some(b=>Math.hypot(b[0]-x,b[1]-y)<b[2]+r*0.6))continue;boxes.push([x,y,r*0.6]);
    g.save();g.translate(x,y);g.rotate(l.a);g.lineWidth=3.5;g.strokeStyle='rgba(18,22,29,.9)';g.strokeText(l.nm,0,0);g.fillStyle=l.major?'#f6e7c1':'#e3e7ec';g.fillText(l.nm,0,0);g.restore();}
  // marcas y jugador
  for(const [i,m] of BM.markers.entries()){const [x,y]=L(m[0],m[1]);const act=BM.dest&&BM.dest[0]===m[0]&&BM.dest[1]===m[1];g.fillStyle=act?'#3daaff':'#e0a526';g.strokeStyle='#fff';g.lineWidth=2;
    g.beginPath();g.arc(x,y-14,8,Math.PI,0);g.lineTo(x,y);g.closePath();g.fill();g.stroke();g.fillStyle='#12161d';g.font='700 10px Manrope,sans-serif';g.fillText(String(i+1),x,y-14);}
  const [px,py]=L(player.x,player.z);g.save();g.translate(px,py);g.rotate(player.h+Math.PI/2);g.fillStyle='#d0282e';g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.moveTo(0,-12);g.lineTo(8,9);g.lineTo(0,5);g.lineTo(-8,9);g.closePath();g.fill();g.stroke();g.restore();
  $('bmInfo').textContent=BM.dest&&BM.route?`Ruta: ${fmtDist(routeLen())} hasta la marca`:(BM.markers.length?'Toca una marca para ir allí, o en el mapa para añadir otra':'Haz clic en el mapa para marcar un sitio');}
const fmtDist=d=>d>=1000?(d/1000).toFixed(1).replace('.',',')+' km':Math.round(d/10)*10+' m';
function routeLen(){if(!BM.route)return 0;let d=0;for(let i=1;i<BM.route.length;i++)d+=Math.hypot(BM.route[i][0]-BM.route[i-1][0],BM.route[i][1]-BM.route[i-1][1]);return d;}
// ruta más corta por las calles, respetando las direcciones prohibidas (Dijkstra)
function planRoute(tx,tz){const nr=nearestRoad(player.x,player.z,player.h);if(!nr)return null;const e0=nr.e;const along=Math.cos(player.h)*nr.tx+Math.sin(player.h)*nr.tz;const d0=e0.o?1:(along>=0?1:-1);
  const start=d0>0?e0.b:e0.a;let tr=null;{let best=1e9;for(const e of E){if(e.t==='service')continue;for(let k=0;k<e.n;k+=2){const d=Math.hypot(e.p[2*k]-tx,e.p[2*k+1]-tz);if(d<best){best=d;tr=e;}}}}
  if(!tr)return null;const goals=new Set([tr.a,tr.b]);
  const dist=new Float64Array(NN).fill(Infinity),prev=new Int32Array(NN).fill(-1),pe=new Int32Array(NN).fill(-1),pd=new Int8Array(NN);dist[start]=0;
  const heap=[[0,start]];const push=(c,n)=>{heap.push([c,n]);let i=heap.length-1;while(i>0){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p;}};
  const pop=()=>{const t=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){const a=2*i+1,b=a+1;let m=i;if(a<heap.length&&heap[a][0]<heap[m][0])m=a;if(b<heap.length&&heap[b][0]<heap[m][0])m=b;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m;}}return t;};
  let goal=-1;while(heap.length){const [c,n]=pop();if(c>dist[n])continue;if(goals.has(n)){goal=n;break;}
    for(const o of dep[n]){const e=E[o.e];const to=o.dir>0?e.b:e.a;const nc=c+e.L*(e.t==='service'?1.8:e.t==='residential'?1.1:1);if(nc<dist[to]){dist[to]=nc;prev[to]=n;pe[to]=o.e;pd[to]=o.dir;push(nc,to);}}}
  if(goal<0)return null;const chain=[];for(let n=goal;n!==start;n=prev[n])chain.push([pe[n],pd[n]]);chain.reverse();
  const pts=[[player.x,player.z],[NX[2*start],NX[2*start+1]]];for(const [ei,dr] of chain){const e=E[ei];for(let k=1;k<e.n;k++){const q=dr>0?k:e.n-1-k;pts.push([e.p[2*q],e.p[2*q+1]]);}}pts.push([tx,tz]);return pts;}
// ruta por las calles cargadas solo si llega de verdad a la marca; si la marca queda lejos de ellas, la ruta es por carretera (OSRM)
function rutaLocal(tx,tz){const r=planRoute(tx,tz);if(!r||r.length<3)return null;const q=r[r.length-2];return Math.hypot(q[0]-tx,q[1]-tz)<80?r:null;}
function setDest(m){BM.dest=m;BM.route=m?rutaLocal(m[0],m[1]):null;BM.chk=0;BM.ext=false;if(m&&!BM.route)rutaLejana(m);}
// marca fuera de la zona cargada: la ruta por carretera la calcula OSRM (OpenStreetMap) y se dibuja igual en el minimapa y el mapa grande
let osrmT=0,osrmBusy=false;
async function rutaLejana(m){if(osrmBusy||(BM.osrmFor===m&&performance.now()-osrmT<8000))return;BM.osrmFor=m;osrmBusy=true;osrmT=performance.now();
  try{const [la1,lo1]=local2ll(player.x,player.z),[la2,lo2]=local2ll(m[0],m[1]);
    const r=await fetch(`https://router.project-osrm.org/route/v1/driving/${lo1.toFixed(6)},${la1.toFixed(6)};${lo2.toFixed(6)},${la2.toFixed(6)}?overview=full&geometries=geojson`);
    const j=await r.json();const c=j.routes&&j.routes[0]&&j.routes[0].geometry.coordinates;
    if(!c||BM.dest!==m)throw new Error('sin ruta');
    const pts=[[player.x,player.z]];for(const [lo,la] of c){const q=ll2local(la,lo);pts.push([q[0],q[1]]);}pts.push([m[0],m[1]]);
    BM.route=pts;BM.ext=true;if(game.mapOpen)drawBigMap();}
  catch(e){if(BM.dest===m&&!BM.route)toast('Sin ruta','No encuentro un camino por carretera hasta esa marca.',true);}
  finally{osrmBusy=false;if(BM.dest&&BM.dest!==m&&!BM.route)rutaLejana(BM.dest);}}
// teletransporte a la marca elegida: el suelo se vuelve a medir cuando llega la ciudad de allí
function teleport(x,z){player.x=x;player.z=z;prevX=x;prevZ=z;player.vx=player.vz=0;player.r=0;player.lean=0;player.wh=0;player.pitch=0;player.roll=0;player.miss=0;
  // el plano del juego es tangente a la Tierra en el punto de salida: lejos, el suelo queda muy por debajo (d²/2R). Se estima y luego se mide
  const d=Math.hypot(x,z);player.gy=player.gyT=-(d*d)/(2*6371000);player.slope=player.slopeT=0;
  const y=groundAt(x,z,player.gy+3000,9000);if(y!==null)player.gy=player.gyT=y;player.snapPending=true;player.snapT=0;player.snapN=0;
  const [la,lo]=local2ll(x,z);alturaSuelo(la,lo).then(h=>{if(player.snapPending&&!player.snapHit){player.gy=player.gyT=-(d*d)/(2*6371000)+(h-H0);}});
  setDest(null);closeMap();toast('Teletransporte','Ya estás en la marca. La ciudad de allí tarda unos segundos en cargar; pulsa R si no caes sobre la calzada.',true);}
function updateSnap(dt){if(!player.snapPending||!tiles)return;player.snapT+=dt;player.snapN=(player.snapN||0)+1;if(player.snapN%10)return;
  const y=groundAt(player.x,player.z,player.gy+3000,9000);if(y!==null){player.snapHit=true;if(Math.abs(y-player.gy)>0.5)player.gy=player.gyT=y;const st=tiles.stats||{};if(!(st.downloading>0||st.parsing>0||st.queued>0)||player.snapT>40){player.snapPending=false;player.snapHit=false;}}
  else if(player.snapT>60){player.snapPending=false;}}
function openMap(){if(!game.started)return;game.mapOpen=true;[BM.mx,BM.my]=local2m(player.x,player.z);if(!BM.opened){BM.S=0.9*M_POR_U;BM.opened=true;}$('bigmap').hidden=false;drawBigMap();}
function closeMap(){game.mapOpen=false;$('bigmap').hidden=true;canvas.focus();}
function toggleMap(){game.mapOpen?closeMap():openMap();}
bmc.addEventListener('wheel',e=>{e.preventDefault();const r=bmc.getBoundingClientRect(),mx=e.clientX-r.left-r.width/2,my=e.clientY-r.top-r.height/2;const wx=BM.mx+mx/BM.S,wy=BM.my+my/BM.S;
  BM.S=BM.S*Math.exp(-e.deltaY*0.0015);bmLimitar(r.width,r.height);BM.mx=wx-mx/BM.S;BM.my=wy-my/BM.S;drawBigMap();},{passive:false});
bmc.addEventListener('pointerdown',e=>{BM.drag={x:e.clientX,y:e.clientY,mx:BM.mx,my:BM.my,moved:false};try{bmc.setPointerCapture(e.pointerId);}catch(_){}});
bmc.addEventListener('pointermove',e=>{const d=BM.drag;if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(Math.hypot(dx,dy)>5)d.moved=true;if(d.moved){BM.mx=d.mx-dx/BM.S;BM.my=d.my-dy/BM.S;drawBigMap();}});
bmc.addEventListener('pointerup',e=>{const d=BM.drag;BM.drag=null;if(!d||d.moved)return;const r=bmc.getBoundingClientRect();const sx=e.clientX-r.left,sy=e.clientY-r.top;
  const hit=BM.markers.findIndex(m=>{const q=local2m(m[0],m[1]);return Math.hypot((q[0]-BM.mx)*BM.S+r.width/2-sx,(q[1]-BM.my)*BM.S+r.height/2-14-sy)<14;});
  if(hit>=0){const m=BM.markers[hit];if(BM.dest&&BM.dest[0]===m[0]&&BM.dest[1]===m[1]){BM.markers.splice(hit,1);setDest(null);}else setDest(m);}
  else{const mxp=BM.mx+(sx-r.width/2)/BM.S,myp=BM.my+(sy-r.height/2)/BM.S;const q=ll2local(mLat(myp),mLon(mxp));const m=[Math.round(q[0]*10)/10,Math.round(q[1]*10)/10];
    BM.markers.push(m);if(BM.markers.length>12)BM.markers.shift();setDest(m);}
  saveMarks();drawBigMap();});
$('bmClose').onclick=closeMap;$('bmGo').onclick=()=>{if(BM.dest)teleport(BM.dest[0],BM.dest[1]);};$('bmClear').onclick=()=>{BM.markers=[];setDest(null);saveMarks();drawBigMap();};$('bmCenter').onclick=()=>{[BM.mx,BM.my]=local2m(player.x,player.z);drawBigMap();};
$('mmwrap').onclick=openMap;
// guía en el minimapa y seguimiento de la ruta mientras conduces
function drawGuide(){if(BM.route){mg.strokeStyle='rgba(61,170,255,.95)';mg.lineWidth=5;mg.lineJoin='round';mg.lineCap='round';mg.beginPath();BM.route.forEach((p,i)=>{const x=(p[0]-minX)*MS,y=(p[1]-minZ)*MS;i?mg.lineTo(x,y):mg.moveTo(x,y);});mg.stroke();}
  for(const m of BM.markers){const act=BM.dest&&BM.dest[0]===m[0]&&BM.dest[1]===m[1];mg.fillStyle=act?'#3daaff':'#e0a526';mg.strokeStyle='#fff';mg.lineWidth=2;mg.beginPath();mg.arc((m[0]-minX)*MS,(m[1]-minZ)*MS,act?6:4.5,0,7);mg.fill();mg.stroke();}}
/* ---------- línea guía en la calzada hacia la marca del mapa ----------
   Azul normalmente; amarilla si vas algo rápido para la próxima curva y roja si vas demasiado rápido. */
const guiaMat=new THREE.MeshBasicMaterial({color:'#2f8bff',transparent:true,opacity:0.82,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4});
const guia=new THREE.Mesh(new THREE.BufferGeometry(),guiaMat);guia.frustumCulled=false;guia.renderOrder=3;guia.visible=false;scene.add(guia);
const guiaAltura=new Map();let guiaT=0,guiaRuta=null;const G_AZUL=new THREE.Color('#2f8bff'),G_AMAR=new THREE.Color('#ffd23a'),G_ROJO=new THREE.Color('#ff3247'),_gc=new THREE.Color();
function alturaGuia(x,z){const k=Math.round(x/3)+','+Math.round(z/3);let y=guiaAltura.get(k);if(y===undefined){y=groundAt(x,z,player.gy+40,160);if(y===null)return player.gy;guiaAltura.set(k,y);if(guiaAltura.size>6000)guiaAltura.clear();}return y;}
function updateGuia3D(dt,fs){const R=BM.route;if(!R||R.length<2||!game.started){guia.visible=false;return;}
  guiaT-=dt;
  if(guiaT<=0||guiaRuta!==R){guiaT=0.25;guiaRuta=R;
    // tramo de ruta desde el punto más cercano, unos 320 m, cada 2,5 m
    let bi=0,bd=1e18;for(let i=0;i<R.length;i++){const d=(R[i][0]-player.x)**2+(R[i][1]-player.z)**2;if(d<bd){bd=d;bi=i;}}
    const P=[];let acc=0;for(let i=Math.max(0,bi);i<R.length-1&&acc<320;i++){const ax=R[i][0],az=R[i][1],bx=R[i+1][0],bz=R[i+1][1],L=Math.hypot(bx-ax,bz-az);if(L<0.01)continue;
      for(let t=0;t<L;t+=2.5){P.push([ax+(bx-ax)*t/L,az+(bz-az)*t/L]);}acc+=L;}
    const last=R[R.length-1];if(acc<320)P.push([last[0],last[1]]);
    if(P.length<2){guia.visible=false;return;}
    const W=0.6,pos=new Float32Array(P.length*6),idx=[];
    for(let i=0;i<P.length;i++){const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)];let tx=b[0]-a[0],tz=b[1]-a[1];const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;
      const y=alturaGuia(P[i][0],P[i][1])+0.09;pos.set([P[i][0]-tz*W,y,P[i][1]+tx*W,P[i][0]+tz*W,y,P[i][1]-tx*W],i*6);if(i)idx.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setIndex(idx);guia.geometry.dispose();guia.geometry=g;guia.visible=true;
    // curva más cerrada en lo que vas a recorrer en unos 4 s: velocidad segura con el agarre del vehículo
    const sp=Math.abs(fs),mira=clamp(sp*4,30,220);let rmin=1e9,d=0;
    for(let i=4;i<P.length-4&&d<mira;i++){d+=2.5;const a=P[i-4],b=P[i],c=P[i+4];const a1=Math.atan2(b[1]-a[1],b[0]-a[0]),a2=Math.atan2(c[1]-b[1],c[0]-b[0]);let da=Math.abs(a2-a1);if(da>Math.PI)da=2*Math.PI-da;if(da>0.02)rmin=Math.min(rmin,10/da);}
    const mu=VV.mu*(ARC?1.45:1)*0.85,vs=Math.sqrt(mu*9.81*Math.max(rmin,4)),q=sp/vs;
    guia.userData.col=q>1.05?G_ROJO:q>0.82?G_AMAR:G_AZUL;}
  if(guia.userData.col){_gc.copy(guiaMat.color).lerp(guia.userData.col,Math.min(1,dt*6));guiaMat.color.copy(_gc);}}
function updateGuide(dt){$('bmGo').hidden=!BM.dest;if(game.mapOpen){drawBigMap();return;}if(!BM.dest||!BM.route){$('dest').hidden=true;return;}BM.chk+=dt;
  const dEnd=Math.hypot(player.x-BM.dest[0],player.z-BM.dest[1]);if(dEnd<22){toast('Has llegado','Estás en la marca.',true);setDest(null);$('dest').hidden=true;return;}
  if(BM.chk>1){BM.chk=0;// recorta lo ya recorrido y recalcula si te sales
    let bi=0,bd=1e9;for(let i=0;i<BM.route.length;i++){const d=Math.hypot(BM.route[i][0]-player.x,BM.route[i][1]-player.z);if(d<bd){bd=d;bi=i;}}
    if(bd>(BM.ext?120:35)){if(BM.ext){BM.route=[[player.x,player.z]].concat(BM.route.slice(bi));rutaLejana(BM.dest);}else{const r2=rutaLocal(BM.dest[0],BM.dest[1]);if(r2)BM.route=r2;else{BM.ext=true;rutaLejana(BM.dest);}}}else if(bi>0){BM.route=[[player.x,player.z]].concat(BM.route.slice(bi+1));}}
  $('dest').hidden=false;$('destTxt').textContent=fmtDist(routeLen());}
if(BM.markers.length)setTimeout(()=>{},0);

const spdEl=$('spd');const clock=new THREE.Clock();let simT=0,hudT=0,slowT=0,fpsN=0,fpsT0=performance.now(),warm=0;
function frame(){requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),0.1);simT+=dt;warm+=dt;pollPad(dt);
  let fs=0;for(let s=0;s<2;s++)fs=stepPlayer(dt/2);updateGround(dt);updateRoads(dt);placePlayerMesh(dt);
  for(const c of ai){updateAI(c,dt,simT);if(Math.hypot(c.x-player.x,c.z-player.z)>420)spawn(c,[120,350]);}
  updateLamps(simT);groundStops();checkRules(fs,dt,simT);updateBlink(dt);examUpdate(dt,fs);updateCamera(dt,fs);
  if(tiles){camera.updateMatrixWorld();tiles.update();tryCalibrate();}
  slowT+=dt;if(slowT>1){slowT=0;updateAttribution();}
  hudT+=dt;if(hudT>0.05){hudT=0;$('kmh').textContent=Math.round(Math.abs(fs)*3.6);spdEl.style.setProperty('--v',Math.min(1,Math.abs(fs)*3.6/260).toFixed(3));$('gear').textContent=VV.bike?(fs<-0.3?'R':(Math.abs(fs)<0.3?'N':'D')):(player.gear<0?'R':'D'+player.gear);drawMinimap();}
  updateAudio(dt,fs);updateGuide(dt);updateGuia3D(dt,fs);updateSnap(dt);
  fpsN++;const now=performance.now();if(now-fpsT0>=1000){const fps=Math.round(fpsN*1000/(now-fpsT0));fpsN=0;fpsT0=now;$('fps').textContent=fps+' FPS';
    if(warm>6){if(fps<40&&dyn>0.6){dyn=Math.max(0.6,+(dyn-0.1).toFixed(2));setPR();}else if(fps>57&&dyn<1){dyn=Math.min(1,+(dyn+0.05).toFixed(2));setPR();}}}
  renderer.render(scene,camera);}
resize();frame();

/* =========================================================
   ARRANQUE: clave de Google
   ========================================================= */
const envKey=(import.meta.env&&import.meta.env.VITE_GOOGLE_API_KEY)||'';
let savedKey='';try{savedKey=localStorage.getItem('nervion-google-key')||'';}catch(_){}
const cesiumEnv=(import.meta.env&&import.meta.env.VITE_CESIUM_TOKEN)||'';
$('apikey').value=cesiumEnv||envKey||savedKey;
function begin(key){key=(key||'').trim();if(!key){$('loadTxt').textContent='Pega tu token de Cesium ion (o tu clave de Google) para cargar la ciudad.';return;}
  try{localStorage.setItem('nervion-google-key',key);}catch(_){}$('keyRow').hidden=true;$('loadTxt').textContent='Cargando '+CFG.name+' desde Google…';setupTiles(key);applyQuality();
  setTimeout(()=>{if(!calibrated){$('loadTxt').textContent='Está tardando: revisa que el token sea correcto (en Cesium ion, que incluya el recurso Google Photorealistic 3D Tiles). Puedes arrancar igualmente.';$('start').disabled=false;}},25000);}
$('loadKey').onclick=()=>begin($('apikey').value);
if(cesiumEnv||envKey||savedKey)begin(cesiumEnv||envKey||savedKey);
$('start').onclick=()=>{$('intro').hidden=true;game.started=true;camInit=false;canvas.focus();{let pref='on';try{pref=localStorage.getItem(PFX+'sonido')||'on';}catch(_){}if(pref==='on'&&!game.sound)toggleSound(true);}
  if(game.mode==='examen')startExam();else toast(game.mode==='libre'?'Modo libre':'Arrancado',game.mode==='libre'?'Sin normas ni multas: conduce como quieras.':`Sales desde ${lastStreet||CFG.name}. Circula por la derecha.`,true);};
$('resAgain').onclick=()=>{$('result').hidden=true;$('examiner').hidden=true;resetCar();startExam();canvas.focus();};
$('resMenu').onclick=()=>{$('result').hidden=true;$('examiner').hidden=true;game.started=false;$('intro').hidden=false;};
$('again').onclick=()=>{game.pts=8;game.eur=0;game.log=[];game.over=false;$('over').hidden=true;renderPts();resetCar();canvas.focus();};

