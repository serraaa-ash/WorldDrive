// WorldDrive · manejar los menús con el mando, sin ratón.
// Cruceta o stick izquierdo: moverse entre botones (el más cercano en esa dirección). ✕/A: pulsar. ○/B: atrás.
// Funciona en la portada, en la pantalla de antes de arrancar, en Ajustes, en el mapa y en los resultados.
const $ = id => document.getElementById(id);
const PANTALLAS = ['ajustes', 'bigmap', 'result', 'over', 'intro', 'chooser'];

function activa() {
  for (const id of PANTALLAS) { const el = $(id); if (el && !el.hidden && getComputedStyle(el).display !== 'none') return el; }
  return null;
}
function enfocables(cont) {
  return [...cont.querySelectorAll('button:not([disabled]), input, a[href], [data-pveh]')].filter(el => {
    if (el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
  });
}
let actual = null;
function marcar(el) {
  if (actual) actual.classList.remove('padFoco');
  actual = el; if (!el) return;
  el.classList.add('padFoco'); el.focus({ preventScroll: true });
  const r = el.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 60) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
// el botón más cercano en la dirección pedida (dx,dy), con preferencia por los que están alineados
function mover(dx, dy) {
  const cont = activa(); if (!cont) return; const L = enfocables(cont); if (!L.length) return;
  if (!actual || !L.includes(actual)) { marcar(L.find(el => el.classList.contains('sel')) || L[0]); return; }
  const a = actual.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let mejor = null, bd = Infinity;
  for (const el of L) {
    if (el === actual) continue; const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const vx = x - ax, vy = y - ay, along = vx * dx + vy * dy; if (along <= 4) continue;
    const lateral = Math.abs(vx * dy - vy * dx), d = along + lateral * 2.2;
    if (d < bd) { bd = d; mejor = el; }
  }
  if (mejor) marcar(mejor);
}
function pulsar() {
  const cont = activa(); if (!cont) return;
  if (!actual || !enfocables(cont).includes(actual)) { mover(0, 1); return; }
  if (actual.tagName === 'INPUT') { actual.focus(); return; }
  actual.click();
}
function atras() {
  if (!$('ajustes').hidden) { $('ajCerrar').click(); return; }
  if ($('bigmap') && !$('bigmap').hidden) { $('bmClose').click(); }
}

const prev = {}; let repTime = 0, repDir = null;
function bucle(t) {
  requestAnimationFrame(bucle);
  const gps = navigator.getGamepads ? navigator.getGamepads() : []; let gp = null; for (const g of gps) if (g && g.connected) { gp = g; break; }
  if (!gp || !activa()) { repDir = null; return; }
  const B = i => !!(gp.buttons[i] && gp.buttons[i].pressed), ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  let dir = null;
  if (B(12) || ay < -0.6) dir = [0, -1]; else if (B(13) || ay > 0.6) dir = [0, 1]; else if (B(14) || ax < -0.6) dir = [-1, 0]; else if (B(15) || ax > 0.6) dir = [1, 0];
  const k = dir ? dir.join() : null;
  if (k !== repDir) { repDir = k; repTime = t + 380; if (dir) mover(...dir); }
  else if (dir && t > repTime) { repTime = t + 130; mover(...dir); }
  if (B(0) && !prev[0]) pulsar();
  if (B(1) && !prev[1]) atras();
  prev[0] = B(0); prev[1] = B(1);
}
export function iniciarMandoMenu() { requestAnimationFrame(bucle); addEventListener('pointerdown', () => marcar(null)); }
