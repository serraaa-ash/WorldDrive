// Audi RS6-R ABT 2020 (modelo de Ddiaz Design, CC BY-NC-SA 4.0): sustituye al todoterreno dibujado.
// Pintura negra mate, llantas negras, pinzas rojas y lunas tintadas, como en la foto.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

const ESCALA = 100, DZ = -0.073, RADIO = 0.366;

export function pintar(o, tailM) {
  const m = o.material, n = m.name || '';
  if (n === 'red_glass') { o.material = tailM; return; }
  if (n.startsWith('BKit2_Paint') || n.startsWith('BKit2_Coloured')) {        // carrocería: negro mate satinado
    m.color.setRGB(0.012, 0.012, 0.013); m.metalness = 0.2; m.roughness = 0.5;
    if ('clearcoat' in m) m.clearcoat = 0; if ('specularIntensity' in m) m.specularIntensity = 0.6;
  } else if (n.startsWith('w3DWheel')) {                                       // llantas negras brillo
    m.color.setRGB(0.09, 0.09, 0.095); m.metalness = 0.55; m.roughness = 0.32;
  } else if (n.startsWith('BWindow')) {                                        // lunas tintadas
    if ('transmission' in m) m.transmission = 0;
    m.color.setRGB(0.01, 0.012, 0.015); m.transparent = true; m.opacity = 0.93; m.roughness = 0.04; m.metalness = 0.3; m.depthWrite = false; m.side = THREE.DoubleSide;
  }
  m.needsUpdate = true;
}

// El volante viene pegado al salpicadero: se separan las piezas (componentes conectadas) que forman el aro, los radios, el centro y las
// levas, y se cuelgan de un pivote en el eje real del volante. Las palancas de intermitentes y la columna se quedan quietas.
function separarVolante(m, tilt) {
  const C = new THREE.Vector3(0.3802, 0.8949, 0.3848), N = new THREE.Vector3(0.0017, -0.3847, 0.9231).normalize();   // centro y eje, medidos sobre el aro
  const piv = new THREE.Group(); piv.position.copy(C); piv.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), N);
  tilt.add(piv); piv.updateMatrixWorld(true); const q0 = piv.quaternion.clone();
  const invT = tilt.matrixWorld.clone().invert(), invP = piv.matrixWorld.clone().invert();
  const lista = []; m.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.geometry.index && /Interior|Carbon|Coloured|Base|Textured|Badge/.test(o.material.name)) lista.push(o); });
  const M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const o of lista) {
    const g = o.geometry, P = g.attributes.position, I = g.index.array; M.multiplyMatrices(invT, o.matrixWorld);
    // triángulos cercanos al volante, con su profundidad (al) y su distancia al eje (rad)
    const cand = [];
    for (let t = 0; t < I.length; t += 3) {
      a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]); c.fromBufferAttribute(P, I[t + 2]);
      a.add(b).add(c).divideScalar(3).applyMatrix4(M).sub(C);
      const al = a.dot(N); a.addScaledVector(N, -al); const rad = a.length();
      if (Math.abs(al) < 0.22 && rad < 0.26) cand.push(t, al, rad);
    }
    if (!cand.length) continue;
    // piezas: vértices compartidos entre esos triángulos
    const par = new Map(); const f = x => { let r = x; while (par.has(r) && par.get(r) !== r) r = par.get(r); if (!par.has(r)) par.set(r, r); while (par.has(x) && par.get(x) !== r) { const n = par.get(x); par.set(x, r); x = n; } return r; };
    for (let k = 0; k < cand.length; k += 3) { const t = cand[k]; par.set(f(I[t + 1]), f(I[t])); par.set(f(I[t + 2]), f(I[t])); }
    const st = new Map();
    for (let k = 0; k < cand.length; k += 3) { const r = f(I[cand[k]]); let s = st.get(r); if (!s) { s = { alMin: 9, alMax: -9, radMax: 0 }; st.set(r, s); } s.alMin = Math.min(s.alMin, cand[k + 1]); s.alMax = Math.max(s.alMax, cand[k + 2] * 0 + cand[k + 1]); s.radMax = Math.max(s.radMax, cand[k + 2]); }
    // el volante: piezas que tocan el plano del aro (o justo detrás, las levas) y no sobresalen de él; palancas y columna quedan fuera
    const ok = new Set(); for (const [r, s] of st) if (s.alMin < 0.085 && s.alMax < 0.165 && s.radMax < 0.2) ok.add(r);
    if (!ok.size) continue;
    const dentro = [], fuera = []; const sel = new Set(); for (let k = 0; k < cand.length; k += 3) if (ok.has(f(I[cand[k]]))) sel.add(cand[k]);
    for (let t = 0; t < I.length; t += 3) (sel.has(t) ? dentro : fuera).push(I[t], I[t + 1], I[t + 2]);
    const Arr = I.constructor; g.setIndex(new THREE.BufferAttribute(new Arr(fuera), 1));
    const g2 = new THREE.BufferGeometry(); for (const k in g.attributes) g2.setAttribute(k, g.attributes[k]); g2.setIndex(new THREE.BufferAttribute(new Arr(dentro), 1));
    const v = new THREE.Mesh(g2, o.material); v.castShadow = o.castShadow; v.renderOrder = 10;   // se dibuja después del salpicadero: si no, en posición recta queda tapado
    new THREE.Matrix4().multiplyMatrices(invP, o.matrixWorld).decompose(v.position, v.quaternion, v.scale); piv.add(v);
  }
  // aro: copia del giro del volante limitada a ±75°, de él cuelgan las manos del piloto (más allá, las manos se cambian de sitio)
  const aro = new THREE.Group(); aro.position.copy(piv.position); aro.quaternion.copy(q0); tilt.add(aro);
  const girar = ang => { piv.quaternion.copy(q0); piv.rotateZ(ang); aro.quaternion.copy(q0); aro.rotateZ(Math.max(-1.3, Math.min(1.3, ang))); };
  girar.aro = aro;
  return girar;
}

export function montarRS6(url, { root, tilt, wheels, tail, vista, propias: prop, onListo }) {
  const propias = prop || [...tilt.children];   // piezas del coche dibujado que se ocultan
  new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/')).load(url, gl => {
    const m = gl.scene; m.scale.setScalar(ESCALA); m.position.z = DZ;
    m.traverse(o => { if (o.isMesh) { o.castShadow = /Paint|Base|w3DWheel/.test(o.material.name); o.receiveShadow = false; pintar(o, tail); } });   // sombra solo de carrocería y ruedas: el interior no hace falta y cuesta FPS
    // lunas: desde fuera se ven tintadas por las dos caras; desde el asiento solo la cara exterior, para ver la calle
    const lunas = [], interiores = [];
    m.traverse(o => { if (o.isMesh && o.material.name.startsWith('BWindow')) { (/WindowInside/.test(o.name) ? interiores : lunas).push(o); } });
    let fpAntes = null;
    vista.setFP = fp => {
      if (fp === fpAntes) return; fpAntes = fp;
      for (const o of interiores) o.visible = !fp;
      for (const o of lunas) { o.material.side = fp ? THREE.FrontSide : THREE.DoubleSide; o.material.needsUpdate = true; }
    };
    vista.setFP(false);
    for (const c of propias) c.visible = false;
    // se monta con la carrocería recta para que las ruedas queden en su sitio
    const rot = tilt.rotation.clone(), pos = tilt.position.clone(); tilt.rotation.set(0, 0, 0); tilt.position.set(0, 0, 0);
    tilt.add(m); root.updateMatrixWorld(true);
    const box = new THREE.Box3(), c = new THREE.Vector3();
    for (const w of wheels) {
      const lado = w.pivot.position.x > 0 ? 'L' : 'R', eje = w.front ? 'Front' : 'Rear';
      const rueda = m.getObjectByName(`3DWheel_${eje}_${lado}`); if (!rueda) continue;
      box.setFromObject(rueda, true).getCenter(c);
      for (const k of w.pivot.children) k.visible = false;
      w.pivot.rotation.set(0, 0, 0); w.pivot.position.copy(root.worldToLocal(c.clone())); w.pivot.updateMatrixWorld(true);
      const giro = new THREE.Group(); w.pivot.add(giro); giro.updateMatrixWorld(true); giro.attach(rueda);
      for (const nom of (w.front ? [`CalliperExotic6_Front_${lado}`, `CalliperBadge_Front_${lado}`] : [`CalliperOnePot_Rear_${lado}`])) {
        const p = m.getObjectByName(nom); if (p) w.pivot.attach(p);
      }
      w.w = giro; w.r = RADIO;
    }
    if (vista) vista.volante = separarVolante(m, tilt);
    tilt.rotation.copy(rot); tilt.position.copy(pos);
    if (onListo) onListo(m);
  }, undefined, e => console.warn('No se pudo cargar el RS6, se queda el todoterreno dibujado', e));
}
