// WorldDrive · portada del menú principal (al estilo de WorldClaus): un garaje de noche con el vehículo elegido
// girando en una plataforma, scroll suave con Lenis y coreografía con GSAP + ScrollTrigger.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { pintar as pintarRS6 } from './coche-rs6.js';

gsap.registerPlugin(ScrollTrigger, SplitText);
const $ = id => document.getElementById(id);
const BASE = import.meta.env.BASE_URL + 'modelos/';
const lerp = (a, b, t) => a + (b - a) * t;
const CLAVE = 'spain-vehiculo';   // la misma que lee el juego al arrancar

// detalles rojos en azul (Africa Twin y Honda CR)
const azul = new THREE.Color('#0b46d8');
const pintar = {
  cross: mt => { if (mt.name === 'vehicle_generic_smallspecmap_PRIMARY') mt.color.copy(azul); },
  cr: mt => { const c = mt.color; if (c && c.r > 0.02 && c.g < c.r * 0.45 && c.b < c.r * 0.45) c.setRGB(0.02, 0.16, 0.85); },
};
export const VEHICULOS = {
  car: { glb: 'rs6.glb', largo: 4.95 }, scooter: { glb: 'tmax.glb', largo: 2.2 }, cross: { glb: 'africa.glb', largo: 2.33 },
  r1: { glb: 'r1.glb', largo: 2.06 }, yz: { glb: 'yz450f.glb', largo: 2.18 }, cr: { glb: 'crhonda.glb', largo: 2.17 }, f1: { glb: 'f1.glb', largo: 5.6 },
};

export function iniciarPortada() {
  const raiz = $('chooser'), contenido = $('chooserIn'), canvas = $('portada3d');
  const movil = matchMedia('(pointer:coarse)').matches;
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- escena: garaje oscuro con luces azules ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, movil ? 1.25 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.45;
  renderer.shadowMap.enabled = !movil; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#04060b'); scene.fog = new THREE.Fog('#04060b', 12, 42);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight('#9fb6e6', '#0b0f18', 1.3));
  const frente = new THREE.DirectionalLight('#ffffff', 2.2); frente.position.set(0, 4, 8); scene.add(frente);
  const lateral = new THREE.DirectionalLight('#cfe2ff', 1.4); lateral.position.set(-7, 3, -2); scene.add(lateral);
  const foco = new THREE.SpotLight('#ffffff', 320, 30, 0.6, 0.7, 1.4); foco.position.set(2.5, 9, 5); foco.castShadow = true; foco.shadow.mapSize.set(1024, 1024); scene.add(foco, foco.target);
  const luzA = new THREE.PointLight('#2f7bff', 90, 18, 1.5); luzA.position.set(-5, 2.2, -2); scene.add(luzA);
  const luzB = new THREE.PointLight('#19d3ff', 70, 16, 1.5); luzB.position.set(5, 1.6, -3); scene.add(luzB);
  // suelo brillante con rejilla azul
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(140, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#05070b', roughness: 0.55, metalness: 0.35 }));
  suelo.receiveShadow = true; scene.add(suelo);
  const rejilla = new THREE.GridHelper(120, 120, '#1d4fb8', '#12244a'); rejilla.position.y = 0.002; rejilla.material.transparent = true; rejilla.material.opacity = 0.35; scene.add(rejilla);
  // plataforma giratoria con anillo de luz
  const plataforma = new THREE.Group(); scene.add(plataforma);
  const disco = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.5, 0.12, 72), new THREE.MeshStandardMaterial({ color: '#10141d', roughness: 0.25, metalness: 0.85 }));
  disco.position.y = 0.06; disco.receiveShadow = true; plataforma.add(disco);
  const anillo = new THREE.Mesh(new THREE.TorusGeometry(3.47, 0.025, 8, 120).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#19d3ff', toneMapped: false }));
  anillo.position.y = 0.11; plataforma.add(anillo);
  const halo = new THREE.Mesh(new THREE.RingGeometry(3.5, 5.2, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2f7bff', transparent: true, opacity: 0.14, depthWrite: false }));
  halo.position.y = 0.004; scene.add(halo);
  // tiras de luz del techo
  for (let i = -2; i <= 2; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 9), new THREE.MeshBasicMaterial({ color: '#bfe6ff', toneMapped: false })); t.position.set(i * 2.2, 7, -1); scene.add(t); }

  /* ---------- vehículos ---------- */
  const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/'));
  const cache = {}; let actual = null, largo = 4.95, pedido = null;
  function preparar(k) {
    if (cache[k]) return cache[k];
    const V = VEHICULOS[k];
    return cache[k] = loader.loadAsync(BASE + V.glb).then(gl => {
      const m = gl.scene; m.updateMatrixWorld(true);
      const piloto = new THREE.MeshBasicMaterial({ color: '#8a120c', toneMapped: false });
      m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false; if (k === 'car') pintarRS6(o, piloto);
        if (pintar[k]) for (const mt of (Array.isArray(o.material) ? o.material : [o.material])) if (mt) pintar[k](mt); } });
      if (k === 'r1') m.traverse(o => { if (!o.isMesh || o.material.name !== 'Main_Decals') return; const g = o.geometry, P = g.attributes.position, I = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), K = [], v = new THREE.Vector3();
        for (let t = 0; t < I.length; t += 3) { v.set(0, 0, 0); for (let j = 0; j < 3; j++) v.add(new THREE.Vector3().fromBufferAttribute(P, I[t + j]).applyMatrix4(o.matrixWorld)); if (v.y / 3 > 0.12) K.push(I[t], I[t + 1], I[t + 2]); }
        const g2 = g.clone(); g2.setIndex(K); o.geometry = g2; });   // pieza suelta tirada en el suelo
      const bb = new THREE.Box3().setFromObject(m, true), sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
      const g = new THREE.Group(), s = V.largo / Math.max(sz.x, sz.z);
      m.position.set(-c.x, -bb.min.y, -c.z); g.add(m); g.scale.setScalar(s);
      if (sz.x > sz.z) g.rotation.y = Math.PI / 2;   // el lado largo a lo largo de la plataforma
      const h = new THREE.Group(); h.add(g); h.position.y = 0.12; return h;
    });
  }
  function mostrar(k) {
    if (!VEHICULOS[k]) k = 'car'; pedido = k; $('cargaM').textContent = 'Cargando vehículo…';
    preparar(k).then(h => {
      if (pedido !== k) return;
      if (actual && actual !== h) { const viejo = actual; gsap.to(viejo.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.35, ease: 'power2.in', onComplete: () => plataforma.remove(viejo) }); }
      if (actual !== h) { plataforma.add(h); h.scale.setScalar(0.001); gsap.to(h.scale, { x: 1, y: 1, z: 1, duration: 0.9, ease: 'back.out(1.5)', delay: actual ? 0.25 : 0 }); }
      actual = h; largo = VEHICULOS[k].largo; $('cargaM').textContent = '';
    }).catch(e => { console.warn('No se pudo cargar el vehículo de la portada', e); $('cargaM').textContent = ''; });
  }
  let k0 = 'car'; try { k0 = localStorage.getItem(CLAVE) || 'car'; } catch (_) {}
  function elegir(k, soloMarcar) {
    try { localStorage.setItem(CLAVE, k); } catch (_) {}
    document.querySelectorAll('[data-pveh]').forEach(b => b.classList.toggle('sel', b.dataset.pveh === k));
    const b = document.querySelector(`[data-pveh="${k}"]`); if (b) $('vehElegido').textContent = b.querySelector('b').textContent;
    if (!soloMarcar) mostrar(k);
  }
  document.querySelectorAll('[data-pveh]').forEach(b => b.addEventListener('click', () => elegir(b.dataset.pveh)));
  elegir(k0, true);
  { const ks = Object.keys(VEHICULOS); let ult = ''; try { ult = sessionStorage.getItem('wd-portada') || localStorage.getItem('wd-portada') || ''; } catch (_) {}
    const opc = ks.filter(k => k !== ult); const k = opc[Math.floor(Math.random() * opc.length)];
    try { localStorage.setItem('wd-portada', k); } catch (_) {} mostrar(k); }

  /* ---------- cámara y animación ---------- */
  const prog = { hero: 0, vuelo: 0, resto: 0 };
  const _cam = new THREE.Vector3(), _look = new THREE.Vector3();
  let t = 0, ratonX = 0, ratonY = 0, rx = 0, ry = 0, dist = 9, giroV = 0, arrastre = null;
  const interactivo = el => el.closest && el.closest('button,a,input,label,ul,.card');
  raiz.addEventListener('pointerdown', e => { if (e.button !== 0 || interactivo(e.target)) return; arrastre = { x: e.clientX, t: performance.now() }; raiz.classList.add('girando'); });
  addEventListener('pointermove', e => { ratonX = e.clientX / innerWidth - 0.5; ratonY = e.clientY / innerHeight - 0.5;
    if (arrastre) { const dx = e.clientX - arrastre.x; arrastre.x = e.clientX; plataforma.rotation.y += dx * 0.008; giroV = dx * 0.008 / Math.max(0.008, (performance.now() - arrastre.t) / 1000); arrastre.t = performance.now(); } });
  addEventListener('pointerup', () => { arrastre = null; raiz.classList.remove('girando'); });
  function tam() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', tam); tam();

  function cuadro(_, dtms) {
    const dt = Math.min(0.05, (dtms || 16) / 1000); t += dt;
    if (!arrastre) { plataforma.rotation.y += dt * (reducido ? 0.05 : 0.22) + giroV * dt; giroV *= Math.exp(-dt * 2.5); }
    rx = lerp(rx, ratonX, Math.min(1, dt * 3)); ry = lerp(ry, ratonY, Math.min(1, dt * 3));
    const h = prog.hero, v = prog.vuelo, r = prog.resto;
    // la distancia se adapta al tamaño del vehículo; en pantallas estrechas se aleja algo más
    const estrecho = camera.aspect < 1 ? 1.5 : 1;
    dist = lerp(dist, (largo * 1.25 + 3.2) * estrecho * lerp(1.12, 1, Math.min(1, h * 2)), Math.min(1, dt * 3));
    const ang = lerp(0.55, -0.35, h) + v * Math.PI * 1.2 + r * 0.4 - rx * 0.9;
    const rad = dist * lerp(1, 0.78, v) * lerp(1, 1.15, r);
    const alt = Math.max(0.35, lerp(1.1, 1.9, h) + Math.sin(v * Math.PI) * 1.6 + r * 0.8 + ry * 1.6);
    _cam.set(Math.sin(ang) * rad, alt, Math.cos(ang) * rad);
    // en la portada el vehículo va a la derecha del texto
    const lado = camera.aspect > 1 ? lerp(-(largo * 0.3 + 0.9), 0, Math.min(1, h * 1.6 + v)) : 0;
    _look.set(Math.cos(ang) * lado, 0.55 + largo * 0.05, -Math.sin(ang) * lado);
    camera.position.lerp(_cam, reducido ? 1 : Math.min(1, dt * 4)); camera.lookAt(_look);
    anillo.material.color.setHSL(0.55 + Math.sin(t * 0.8) * 0.03, 1, 0.55);
    $('velo').style.opacity = Math.min(1, r * 1.4).toFixed(3);
    renderer.render(scene, camera);
  }

  /* ---------- scroll suave + coreografía ---------- */
  const lenis = new Lenis({ wrapper: raiz, content: contenido, lerp: 0.085, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  const tick = time => lenis.raf(time * 1000); gsap.ticker.add(tick); gsap.ticker.lagSmoothing(0);
  gsap.ticker.add(cuadro);
  ScrollTrigger.defaults({ scroller: raiz });
  const ctx = gsap.context(() => {
    const split = new SplitText('#heroTit', { type: 'chars', charsClass: 'ch' });
    gsap.from(split.chars, { yPercent: 120, rotateX: -90, opacity: 0, duration: 1.1, ease: 'back.out(1.7)', stagger: 0.05, delay: 0.2 });
    gsap.from('.heroTxt .tag, #heroSub, .heroBtns > *', { y: 30, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.1, delay: 0.7 });
    gsap.to(prog, { hero: 1, ease: 'none', scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 1 } });
    gsap.to('.heroTxt', { yPercent: -35, opacity: 0, ease: 'none', scrollTrigger: { trigger: '#hero', start: '30% top', end: 'bottom top', scrub: 1 } });
    const tl = gsap.timeline({ scrollTrigger: { trigger: '#vuelo', start: 'top top', end: 'bottom bottom', scrub: 1, pin: '#vueloPin', onUpdate: s => { prog.vuelo = s.progress; } } });
    document.querySelectorAll('.frase').forEach((f, i) => {
      tl.fromTo(f, { opacity: 0, y: 70, clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, y: 0, clipPath: 'inset(-10% -5% -30% -5%)', duration: 1, ease: 'power3.out' }, i * 2)
        .to(f, { opacity: 0, y: -60, duration: 0.8, ease: 'power2.in' }, i * 2 + 1.4);
    });
    gsap.to(prog, { resto: 1, ease: 'none', scrollTrigger: { trigger: '#garaje', start: 'top bottom', end: 'top 20%', scrub: 1 } });
    document.querySelectorAll('.titSec').forEach(el => { const s = new SplitText(el, { type: 'words' });
      gsap.from(s.words, { yPercent: 100, opacity: 0, rotate: 4, duration: 0.9, ease: 'expo.out', stagger: 0.06, scrollTrigger: { trigger: el, start: 'top 85%' } }); });
    gsap.from('.gcard', { y: 80, opacity: 0, rotateX: 12, transformPerspective: 900, duration: 0.9, ease: 'back.out(1.4)', stagger: 0.07, scrollTrigger: { trigger: '.garajeG', start: 'top 85%' } });
    gsap.from('#ciudad .card', { y: 80, opacity: 0, scale: 0.96, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '#ciudad .card', start: 'top 88%' } });
    document.querySelectorAll('.gcard').forEach(b => {
      b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); gsap.to(b, { rotateY: ((e.clientX - r.left) / r.width - 0.5) * 10, rotateX: -((e.clientY - r.top) / r.height - 0.5) * 10, transformPerspective: 900, duration: 0.4, ease: 'power2.out' }); });
      b.addEventListener('pointerleave', () => gsap.to(b, { rotateX: 0, rotateY: 0, duration: 0.6, ease: 'power3.out' }));
    });
  }, raiz);
  document.fonts && document.fonts.ready.then(() => ScrollTrigger.refresh()); addEventListener('load', () => ScrollTrigger.refresh());
  document.querySelectorAll('[data-ir]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); lenis.scrollTo(a.dataset.ir, { duration: 1.6 }); }));

  return {
    irA(sel) { lenis.scrollTo(sel, { duration: 1.4 }); },
    // al empezar la partida se apaga todo para dejar la tarjeta gráfica al juego
    parar() {
      gsap.ticker.remove(cuadro); gsap.ticker.remove(tick); lenis.destroy(); ctx.revert(); ScrollTrigger.getAll().forEach(s => s.kill());
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}
