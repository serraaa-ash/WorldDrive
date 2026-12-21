// WorldDrive · esquemas del mando para Ajustes: PS4 (DualShock 4), PS5 (DualSense) y Xbox.
// Dibujos propios en líneas (no son imágenes), con lo que hace cada botón en el juego.

// qué mando es, por el nombre que da el navegador
export function tipoMando(id = '') {
  const s = id.toLowerCase();
  if (/0ce6|0df2|dualsense/.test(s)) return 'ps5';
  if (/054c|05c4|09cc|dualshock|playstation|wireless controller/.test(s)) return 'ps4';
  return 'xbox';
}

const ACC = {
  gatI: 'Frenar · marcha atrás', botI: 'Intermitente izquierdo', gatD: 'Acelerar', botD: 'Intermitente derecho',
  cruceta: ['↑ Modo sport · ↓ A la calzada', '← Sonido · → Física'], stickI: ['Dirección', 'pulsado: claxon'], stickD: ['Mirar alrededor', 'pulsado: mirar atrás'],
  arriba: 'Cambiar de vehículo', derecha: 'Cámara', abajo: 'Freno de mano', izquierda: 'Caballito (moto)', vista: 'Mapa', menu: 'Ajustes',
};

function etiqueta(x, y, txt, lado, sub) {
  const a = lado === 'd' ? 'end' : 'start';
  return `<text x="${x}" y="${y}" text-anchor="${a}" class="pt">${txt}</text>` + (sub ? `<text x="${x}" y="${y + 17}" text-anchor="${a}" class="ps">${sub}</text>` : '');
}
// línea con codo: del texto (x1,y1) al botón (x2,y2)
const chip = (x, y, t, lado, ancho = 34) => `<g class="chip"><rect x="${lado === 'd' ? x - ancho : x}" y="${y - 13}" width="${ancho}" height="22" rx="8"/><text x="${lado === 'd' ? x - ancho / 2 : x + ancho / 2}" y="${y + 3}" text-anchor="middle">${t}</text></g>`;

export function svgMando(tipo) {
  const ps = tipo !== 'xbox', ps5 = tipo === 'ps5';
  const N = ps ? { gI: 'L2', bI: 'L1', gD: 'R2', bD: 'R1', vista: ps5 ? 'Crear' : 'Share', menu: 'Options', sI: 'L3', sD: 'R3' }
    : { gI: 'LT', bI: 'LB', gD: 'RT', bD: 'RB', vista: 'Vista', menu: 'Menú', sI: 'L3', sD: 'R3' };
  // posiciones de cada mando
  const P = tipo === 'xbox'
    ? { cr: [372, 318], fc: [586, 230], sI: [300, 236], sD: [500, 318], vi: [398, 258], me: [462, 258] }
    : { cr: [262, 236], fc: [598, 236], sI: [345, 322], sD: [515, 322], vi: ps5 ? [300, 182] : [318, 190], me: ps5 ? [560, 182] : [542, 190] };
  let s = `<svg class="padSvg" viewBox="-70 0 1020 470" role="img" aria-label="Esquema del mando de ${tipo === 'xbox' ? 'Xbox' : tipo === 'ps5' ? 'PS5' : 'PS4'}">`;
  const blanco = ps5, CU = blanco ? 'cuB' : 'cu';
  s += `<defs><linearGradient id="gC${tipo}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${blanco ? '#f4f6fa' : '#20283a'}"/><stop offset="1" stop-color="${blanco ? '#c9d0db' : '#0b0f18'}"/></linearGradient>
    <radialGradient id="gS${tipo}"><stop offset="0" stop-color="#2a3346"/><stop offset="1" stop-color="#0b0e15"/></radialGradient>
    <linearGradient id="gL${tipo}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#19d3ff" stop-opacity="0"/><stop offset=".5" stop-color="#19d3ff"/><stop offset="1" stop-color="#19d3ff" stop-opacity="0"/></linearGradient></defs>`;
  const relleno = `fill="url(#gC${tipo})"`;
  // gatillos y botones superiores (detrás del cuerpo)
  const tg = tipo === 'xbox' ? [[268, 124], [592, 124]] : ps5 ? [[262, 104], [598, 104]] : [[262, 116], [598, 116]];
  for (const [x, y] of tg) s += `<path class="${CU}" ${relleno} d="M${x - 34} ${y + 22} Q${x - 30} ${y - 22} ${x} ${y - 24} Q${x + 30} ${y - 22} ${x + 34} ${y + 22} Z"/><rect class="${CU}" ${relleno} x="${x - 40}" y="${y + 14}" width="80" height="16" rx="8"/>`;
  // cuerpo
  if (tipo === 'xbox') s += `<path class="cu" ${relleno} d="M268 150 Q430 128 592 150 Q640 158 660 200 Q700 300 704 352 Q706 404 664 408 Q632 410 612 376 L578 330 Q430 312 282 330 L248 376 Q228 410 196 408 Q154 404 156 352 Q160 300 200 200 Q220 158 268 150 Z"/>`
    + `<circle cx="430" cy="206" r="19" fill="#e8eef8"/><path d="M418 194 Q430 204 442 194 M418 218 Q430 208 442 218 M418 194 Q426 206 418 218 M442 194 Q434 206 442 218" stroke="#0b0f18" stroke-width="3" fill="none"/>`
    + `<rect class="bt" x="420" y="276" width="20" height="12" rx="4"/>`;
  else if (ps5) s += `<path class="cuB" ${relleno} d="M262 140 Q430 118 598 140 Q650 148 672 196 Q712 290 722 350 Q730 410 684 420 Q648 426 626 386 L596 338 Q430 318 264 338 L234 386 Q212 426 176 420 Q130 410 138 350 Q148 290 188 196 Q210 148 262 140 Z"/>`
    + `<path d="M300 150 Q430 136 560 150 L590 300 Q430 286 270 300 Z" fill="#10141d" stroke="#9aa6b8" stroke-width="1.2"/>`
    + `<rect x="318" y="146" width="224" height="118" rx="20" fill="#eef1f6" stroke="#9aa6b8" stroke-width="1.4"/><path d="M330 150 Q430 140 530 150" stroke="url(#gL${tipo})" stroke-width="3" fill="none"/>`
    + `<g fill="#9aa6b8">${[0, 1, 2, 3, 4].map(i => `<circle cx="${414 + i * 8}" cy="282" r="2"/>`).join('')}</g><text x="430" y="306" text-anchor="middle" class="psLogo">PS</text>`;
  else s += `<path class="cu" ${relleno} d="M250 152 Q430 134 610 152 Q660 158 680 196 L720 300 Q744 384 700 402 Q664 414 640 372 L604 324 Q430 306 256 324 L220 372 Q196 414 160 402 Q116 384 140 300 L180 196 Q200 158 250 152 Z"/>`
    + `<rect x="336" y="160" width="188" height="96" rx="10" fill="#141a26" stroke="#e8eef8" stroke-width="1.4"/><rect x="342" y="166" width="176" height="84" rx="7" fill="none" stroke="rgba(232,238,248,.12)" stroke-dasharray="2 4"/>`
    + `<rect x="396" y="146" width="68" height="7" rx="3" fill="url(#gL${tipo})"/>`
    + `<g fill="#3a4660">${[0, 1, 2, 3, 4, 5].map(i => `<circle cx="${410 + (i % 3) * 10}" cy="${280 + Math.floor(i / 3) * 8}" r="2"/>`).join('')}</g><circle class="bt" cx="430" cy="306" r="10"/><text x="430" y="310" text-anchor="middle" class="psLogo" style="font-size:9px">PS</text>`;
  // cruceta
  { const [x, y] = P.cr; s += `<circle cx="${x}" cy="${y}" r="38" fill="rgba(0,0,0,.18)"/><path class="bt" d="M${x - 9} ${y - 30}h18v21h21v18h-21v21h-18v-21h-21v-18h21z"/>`; }
  // sticks
  for (const [x, y] of [P.sI, P.sD]) s += `<circle cx="${x}" cy="${y}" r="33" fill="rgba(0,0,0,.25)"/><circle class="bt" cx="${x}" cy="${y}" r="26" fill="url(#gS${tipo})"/><circle cx="${x}" cy="${y}" r="17" fill="none" stroke="rgba(232,238,248,.35)" stroke-dasharray="2 3"/>`;
  // botones de acción (en PlayStation, con sus símbolos dibujados)
  { const [x, y] = P.fc, d = 27;
    const pos = [[0, -d], [d, 0], [0, d], [-d, 0]];
    const C = ps ? ['#3fd3a0', '#ff5e6c', '#7fa8ff', '#f08fd0'] : ['#ffc83d', '#ff5e6c', '#5fd36a', '#4aa8ff'];
    s += `<circle cx="${x}" cy="${y}" r="48" fill="rgba(0,0,0,.18)"/>`;
    pos.forEach(([dx, dy], i) => { const cx = x + dx, cy = y + dy, c = C[i];
      s += `<circle class="bt" cx="${cx}" cy="${cy}" r="14"/>`;
      if (!ps) s += `<text x="${cx}" y="${cy + 5}" text-anchor="middle" class="fb" fill="${c}">${'YBAX'[i]}</text>`;
      else if (i === 0) s += `<path d="M${cx} ${cy - 7}L${cx + 7} ${cy + 5}H${cx - 7}Z" fill="none" stroke="${c}" stroke-width="2"/>`;
      else if (i === 1) s += `<circle cx="${cx}" cy="${cy}" r="6.5" fill="none" stroke="${c}" stroke-width="2"/>`;
      else if (i === 2) s += `<path d="M${cx - 6} ${cy - 6}L${cx + 6} ${cy + 6}M${cx + 6} ${cy - 6}L${cx - 6} ${cy + 6}" stroke="${c}" stroke-width="2"/>`;
      else s += `<rect x="${cx - 6}" y="${cy - 6}" width="12" height="12" fill="none" stroke="${c}" stroke-width="2"/>`; }); }
  // vista / menú
  for (const [x, y] of [P.vi, P.me]) s += `<rect class="bt" x="${x - 6}" y="${y - 9}" width="12" height="18" rx="6"/>`;
  // rótulos: a la izquierda empiezan en XI y a la derecha acaban en XD; las líneas salen del final del texto y van en L hasta el botón
  const XI = -60, XD = 940, w = t => t.length * 7.6;
  const izq = (y, ch, txt, sub, bx, by, ancho = 34) => { const tx = XI + ancho + 10; s += chip(XI, y, ch, 'i', ancho) + etiqueta(tx, y + 5, txt, 'i', sub) + `<path class="pc" d="M${tx + w(txt) + 8} ${y}H${bx}V${by}"/><circle class="pp" cx="${bx}" cy="${by}" r="3"/>`; };
  const der = (y, ch, txt, sub, bx, by, ancho = 34) => { const tx = XD - ancho - 10; s += chip(XD, y, ch, 'd', ancho) + etiqueta(tx, y + 5, txt, 'd', sub) + `<path class="pc" d="M${tx - w(txt) - 8} ${y}H${bx}V${by}"/><circle class="pp" cx="${bx}" cy="${by}" r="3"/>`; };
  izq(44, N.gI, ACC.gatI, '', tg[0][0] - 6, tg[0][1] - 10);
  izq(92, N.bI, ACC.botI, '', tg[0][0] - 20, tg[0][1] + 6);
  s += etiqueta(XI, P.cr[1] - 6, ACC.cruceta[0], 'i') + etiqueta(XI, P.cr[1] + 16, ACC.cruceta[1], 'i') + `<path class="pc" d="M${XI + w(ACC.cruceta[0]) + 6} ${P.cr[1]}H${P.cr[0] - 32}"/><circle class="pp" cx="${P.cr[0] - 32}" cy="${P.cr[1]}" r="3"/>`;
  izq(378, N.vista, ACC.vista, '', P.vi[0], P.vi[1] + 10, 58);
  izq(432, N.sI, ACC.stickI[0], ACC.stickI[1], P.sI[0], P.sI[1] + 30);
  der(44, N.gD, ACC.gatD, '', tg[1][0] + 6, tg[1][1] - 10);
  der(92, N.bD, ACC.botD, '', tg[1][0] + 20, tg[1][1] + 6);
  // botones de acción: lista a la derecha con una llave
  const ab = ps ? ['△', '○', '✕', '□'] : ['Y', 'B', 'A', 'X'], ac = [ACC.arriba, ACC.derecha, ACC.abajo, ACC.izquierda], LX = 762;
  ab.forEach((t, i) => { const y = 152 + i * 34; s += chip(XD, y, t, 'd', 26) + etiqueta(LX, y + 5, ac[i], 'i'); });
  s += `<path class="pc" d="M${LX - 10} 140V${152 + 3 * 34 + 12}M${LX - 10} ${P.fc[1]}H${P.fc[0] + 44}"/>`;
  der(378, N.menu, ACC.menu, '', P.me[0], P.me[1] + 10, 64);
  if (ps) s += `<text x="430" y="30" text-anchor="middle" class="pt">Panel táctil · Cámara</text><path class="pc" d="M430 38V${ps5 ? 158 : 168}"/><circle class="pp" cx="430" cy="${ps5 ? 158 : 168}" r="3"/>`;
  der(432, N.sD, ACC.stickD[0], ACC.stickD[1], P.sD[0], P.sD[1] + 30);
  return s + '</svg>';
}
