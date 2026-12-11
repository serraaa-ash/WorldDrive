// Piloto (modelo «Race Car Driver - Low Poly» de tomkart, CC BY 4.0, recoloreado en negro y azul eléctrico).
// El modelo viene de pie y sin esqueleto, pero en piezas rígidas (brazo, antebrazo, guante, muslo...).
// Aquí se cuelgan esas piezas de articulaciones y se colocan con cinemática inversa de dos huesos:
// las manos van al volante o al manillar y los pies a los pedales o estriberas de cada vehículo.
import * as THREE from 'three';

const ESCALA = 1.78 / 4.35;   // el .glb mide 4,35 unidades de alto: se deja en 1,78 m
// articulaciones en el modelo de pie (unidades del .glb). +X es el lado izquierdo del piloto, +Z hacia delante
const J = {
  pelvis: [0, -0.05, 0.21], cintura: [0, 0.4, 0.22], cuello: [0, 1.45, 0.22],
  hombro: [0.44, 1.22, 0.2], codo: [0.745, 0.54, 0.17], muneca: [0.87, 0.3, 0.22], mano: [0.96, 0.06, 0.24],
  cadera: [0.22, -0.12, 0.21], rodilla: [0.26, -1.05, 0.16], tobillo: [0.285, -1.98, 0.13], punta: [0.3, -2.12, 0.55],
};
// pieza del .glb -> articulación de la que cuelga (s: lado, +1 izquierda, -1 derecha)
const PIEZAS = {
  head_0: 'cuello', HELMET_SUB1_1: 'cuello', HELMET_SUB0_2: 'cuello', HELMET_GLASS_SUB1_3: 'cuello', HELMET_GLASS_SUB0_4: 'cuello',
  COLLARE_HANS1_12: 'cintura', polymsh_detached4_11: 'cintura', polymsh_detached2_13: 'cintura', polymsh_detached3_20: 'pelvis',
  polymsh_detached1_7: 'hombro+', polymsh_extracted_6: 'codo+', polymsh_extracted3_5: 'muneca+',
  polymsh_detached5_10: 'hombro-', polymsh_extracted4_9: 'codo-', polymsh_extracted5_8: 'muneca-',
  Driver_Body_16: 'cadera+', polymsh_extracted8_15: 'rodilla+', polymsh_extracted9_14: 'tobillo+',
  Driver_Body1_19: 'cadera-', polymsh_extracted6_18: 'rodilla-', polymsh_extracted7_17: 'tobillo-',
};
const CABEZA = /head_0|HELMET/;

const v3 = (a, s = 1) => new THREE.Vector3(a[0] * s, a[1], a[2]);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _p = new THREE.Vector3(), _t = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qo = new THREE.Quaternion();

// gira la articulación o (en coordenadas de mundo) para llevar la dirección «de» a «a»
function girar(o, de, a) {
  _q.setFromUnitVectors(de, a);
  o.parent.getWorldQuaternion(_qp); o.getWorldQuaternion(_qo);
  o.quaternion.copy(_qp.invert().multiply(_q.multiply(_qo)));
  o.updateMatrixWorld(true);
}
// dos huesos: a (hombro/cadera) -> b (codo/rodilla) -> c (muñeca/tobillo), con el final en T y el codo/rodilla hacia «polo»
function ik(a, b, c, T, polo) {
  const A = a.getWorldPosition(_a), B = b.getWorldPosition(_b), C = c.getWorldPosition(_c);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  const D = _d.subVectors(T, A); const d = Math.min(Math.max(D.length(), Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3); D.normalize();
  const ca = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const P = _p.subVectors(polo, A); P.addScaledVector(D, -P.dot(D)).normalize();
  const E = _e.copy(A).addScaledVector(D, l1 * ca).addScaledVector(P, l1 * sa);
  girar(a, _t.subVectors(B, A).normalize(), E.sub(A).normalize());
  b.getWorldPosition(B); c.getWorldPosition(C);
  const Tt = _e.copy(A).addScaledVector(D, d);
  girar(b, _t.subVectors(C, B).normalize(), Tt.sub(B).normalize());
}

// gltfScene: escena del piloto.glb (cada vehículo usa un clon). Devuelve el piloto montado.
export function crearPiloto(gltfScene) {
  const raiz = new THREE.Group();          // espacio del piloto: metros, origen en la pelvis
  const crudo = new THREE.Group(); raiz.add(crudo); crudo.add(gltfScene); crudo.updateMatrixWorld(true);
  const art = {};
  const nueva = (nombre, padre, pos, padrePos) => { const g = new THREE.Group(); g.name = nombre; g.position.copy(pos).sub(padrePos); padre.add(g); art[nombre] = g; return g; };
  const P0 = v3(J.pelvis);
  const pelvis = nueva('pelvis', crudo, P0, new THREE.Vector3());
  const cintura = nueva('cintura', pelvis, v3(J.cintura), P0);
  nueva('cuello', cintura, v3(J.cuello), v3(J.cintura));
  for (const s of [1, -1]) {
    const k = s > 0 ? '+' : '-';
    const h = nueva('hombro' + k, cintura, v3(J.hombro, s), v3(J.cintura));
    const c = nueva('codo' + k, h, v3(J.codo, s), v3(J.hombro, s));
    const m = nueva('muneca' + k, c, v3(J.muneca, s), v3(J.codo, s));
    nueva('mano' + k, m, v3(J.mano, s), v3(J.muneca, s));
    const ca = nueva('cadera' + k, pelvis, v3(J.cadera, s), P0);
    const r = nueva('rodilla' + k, ca, v3(J.rodilla, s), v3(J.cadera, s));
    const t = nueva('tobillo' + k, r, v3(J.tobillo, s), v3(J.rodilla, s));
    nueva('punta' + k, t, v3(J.punta, s), v3(J.tobillo, s));
  }
  // marcador de hacia dónde mira la cabeza
  const mira = new THREE.Group(); mira.position.set(0, 0, 1); art.cuello.add(mira);
  const ojos = new THREE.Group(); ojos.position.set(0, 0.33, 0.2); art.cuello.add(ojos);   // entre los ojos, dentro del casco
  crudo.updateMatrixWorld(true);
  const cabeza = [], piezas = [];
  gltfScene.traverse(o => { if (o.isMesh) piezas.push(o); });
  for (const o of piezas) {
    const nom = (o.parent && o.parent.name || o.name).replace(/^DRIVER:?/, '');
    const dest = art[PIEZAS[nom]] || pelvis;
    dest.attach(o); o.castShadow = true; o.receiveShadow = false;
    if (CABEZA.test(nom)) cabeza.push(o);
    if (o.material && /Glass|trasparent/i.test(o.material.name)) { o.material.transparent = true; o.material.opacity = 0.55; o.material.depthWrite = false; }
  }
  crudo.remove(gltfScene);
  crudo.scale.setScalar(ESCALA); crudo.position.copy(P0).multiplyScalar(-ESCALA);

  const reposo = new Map(); for (const g of Object.values(art)) reposo.set(g, g.quaternion.clone());
  const ws = new THREE.Vector3(), wt = new THREE.Vector3(), wp = new THREE.Vector3();
  let cfg = null;
  const pil = {
    raiz, art, cabeza,
    // cfg: { cadera:[x,y,z], recline: giro de la pelvis (rad, + hacia atrás), espalda: giro extra de la cintura,
    //        cabeza: inclinación de la mirada, manos:[Object3D izq, Object3D der], pies:[Object3D izq, Object3D der],
    //        codos:[x,y,z] y rodillas:[x,y,z] (hacia dónde apuntan, respecto a la cadera), puntaPie: dirección de la punta del pie,
    //        puno: hacia dónde van los dedos del guante (espacio del padre del ancla, x se refleja en la mano derecha) }
    poner(c) {
      cfg = c; raiz.position.fromArray(c.cadera); raiz.rotation.set(-(c.recline || 0), 0, 0);
      pil.actualizar();
    },
    // se llama cada fotograma con el vehículo visible: sigue al volante/manillar
    actualizar() {
      if (!cfg) return;
      for (const [g, q] of reposo) g.quaternion.copy(q);
      art.cintura.rotation.set(-(cfg.espalda || 0), 0, 0);
      const esp = raiz.parent; raiz.updateWorldMatrix(true, true);
      // si una mano no llega (manillar girado del todo), el piloto gira el tronco hacia ese lado
      if (cfg.manos) {
        const falta = giro => {
          art.cintura.rotation.y = giro; art.cintura.updateMatrixWorld(true); let peor = -1;
          for (const k of ['+', '-']) {
            const S = art['hombro' + k].getWorldPosition(ws), E = art['codo' + k].getWorldPosition(wp), H = art['mano' + k].getWorldPosition(wt);
            const alcance = (S.distanceTo(E) + E.distanceTo(H)) * 0.97;
            cfg.manos[k === '+' ? 0 : 1].getWorldPosition(H); peor = Math.max(peor, S.distanceTo(H) - alcance);
          }
          return peor;
        };
        let giro = 0;
        for (let i = 0; i < 6 && falta(giro) > 0; i++) { const a = falta(giro + 0.1), b = falta(giro - 0.1); giro += a < b ? 0.1 : -0.1; }
        art.cintura.rotation.y = Math.max(-0.6, Math.min(0.6, giro)); art.cintura.updateMatrixWorld(true);
      }
      for (const s of [0, 1]) {
        const k = s === 0 ? '+' : '-', sg = s === 0 ? 1 : -1;
        if (cfg.manos && cfg.manos[s]) {
          cfg.manos[s].getWorldPosition(wt);
          wp.set(cfg.cadera[0] + cfg.codos[0] * sg, cfg.cadera[1] + cfg.codos[1], cfg.cadera[2] + cfg.codos[2]); esp.localToWorld(wp);
          if (cfg.puno) {
            // agarre: el puño se cierra sobre el volante/manillar. La muñeca se coloca detrás del punto de agarre
            // y el guante se orienta según cfg.puno (dirección de los dedos, en el espacio del padre del ancla)
            const dir = new THREE.Vector3(cfg.puno[0] * sg, cfg.puno[1], cfg.puno[2]).transformDirection(cfg.manos[s].parent.matrixWorld);
            const lm = art['muneca' + k].getWorldPosition(ws).distanceTo(art['mano' + k].getWorldPosition(_t));
            const W = wt.clone().addScaledVector(dir, -lm);
            ik(art['hombro' + k], art['codo' + k], art['muneca' + k], W, wp);
            const M = art['muneca' + k].getWorldPosition(ws), H = art['mano' + k].getWorldPosition(_t);
            girar(art['muneca' + k], H.sub(M).normalize(), dir);
          } else ik(art['hombro' + k], art['codo' + k], art['mano' + k], wt, wp);
        }
        if (cfg.pies && cfg.pies[s]) {
          cfg.pies[s].getWorldPosition(wt);
          wp.set(cfg.cadera[0] + cfg.rodillas[0] * sg, cfg.cadera[1] + cfg.rodillas[1], cfg.cadera[2] + cfg.rodillas[2]); esp.localToWorld(wp);
          ik(art['cadera' + k], art['rodilla' + k], art['tobillo' + k], wt, wp);
          if (cfg.puntaPie) {
            const T = art['tobillo' + k].getWorldPosition(ws), P = art['punta' + k].getWorldPosition(new THREE.Vector3());
            const dir = new THREE.Vector3().fromArray(cfg.puntaPie).transformDirection(esp.matrixWorld);
            girar(art['tobillo' + k], P.sub(T).normalize(), dir);
          }
        }
      }
      // la cabeza mira hacia delante aunque la espalda vaya reclinada
      const N = art.cuello.getWorldPosition(ws), F = mira.getWorldPosition(wt).sub(N).normalize();
      const quiere = new THREE.Vector3(0, Math.sin(cfg.cabeza || 0), Math.cos(cfg.cabeza || 0)).transformDirection(esp.matrixWorld);
      girar(art.cuello, F, quiere);
    },
    verCabeza(v) { for (const o of cabeza) o.visible = v; },
    // posición de los ojos en el espacio del vehículo (para la cámara desde el asiento)
    ojos(destino) { raiz.updateWorldMatrix(true, true); ojos.getWorldPosition(destino); return raiz.parent.worldToLocal(destino); },
  };
  return pil;
}

let promesa = null;
// carga el piloto una sola vez; cada vehículo se lleva un clon (comparten geometría y texturas)
export function cargarPiloto(loader, url) {
  if (!promesa) promesa = new Promise((ok, mal) => loader.load(url, gl => ok(gl.scene), undefined, mal));
  return promesa.then(s => crearPiloto(s.clone(true)));
}
