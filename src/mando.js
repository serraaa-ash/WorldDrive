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
  cruceta: ['↑ Cámara · ↓ A la calzada', '← Sonido · → Física'], stickI: ['Dirección', 'pulsado: modo sport'], stickD: ['Mirar alrededor', 'pulsado: mirar atrás'],
  arriba: 'Cambiar de vehículo', derecha: 'Claxon', abajo: 'Freno de mano', izquierda: 'Caballito (moto)', vista: 'Mapa', menu: 'Ajustes',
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
  // cuerpo
  if (tipo === 'xbox') s += `<path class="cu" d="M268 150 Q430 128 592 150 Q640 158 660 200 Q700 300 704 352 Q706 404 664 408 Q632 410 612 376 L578 330 Q430 312 282 330 L248 376 Q228 410 196 408 Q154 404 156 352 Q160 300 200 200 Q220 158 268 150 Z"/>`
    + `<path class="cu" d="M262 150 Q270 128 300 124 L330 128 M598 150 Q590 128 560 124 L530 128"/><circle class="cu" cx="430" cy="206" r="17"/><path class="cu" d="M420 197 L440 215 M440 197 L420 215"/>`;
  else if (ps5) s += `<path class="cu" d="M262 140 Q430 118 598 140 Q650 148 672 196 Q712 290 722 350 Q730 410 684 420 Q648 426 626 386 L596 338 Q430 318 264 338 L234 386 Q212 426 176 420 Q130 410 138 350 Q148 290 188 196 Q210 148 262 140 Z"/>`
    + `<rect class="cu" x="318" y="146" width="224" height="118" rx="20"/><path class="cu" d="M250 138 Q260 112 300 108 L320 132 M610 138 Q600 112 560 108 L540 132"/>`;
  else s += `<path class="cu" d="M250 152 Q430 134 610 152 Q660 158 680 196 L720 300 Q744 384 700 402 Q664 414 640 372 L604 324 Q430 306 256 324 L220 372 Q196 414 160 402 Q116 384 140 300 L180 196 Q200 158 250 152 Z"/>`
    + `<rect class="cu" x="336" y="160" width="188" height="96" rx="10"/><rect class="cu" x="400" y="146" width="60" height="7" rx="3"/><path class="cu" d="M236 150 Q244 124 282 120 L306 142 M624 150 Q616 124 578 120 L554 142"/>`;
  // gatillos y botones superiores
  const tg = tipo === 'xbox' ? [[268, 124], [592, 124]] : ps5 ? [[262, 104], [598, 104]] : [[262, 116], [598, 116]];
  s += `<path class="cu" d="M${tg[0][0] - 26} ${tg[0][1] + 4} Q${tg[0][0]} ${tg[0][1] - 30} ${tg[0][0] + 26} ${tg[0][1] + 4}"/><path class="cu" d="M${tg[1][0] - 26} ${tg[1][1] + 4} Q${tg[1][0]} ${tg[1][1] - 30} ${tg[1][0] + 26} ${tg[1][1] + 4}"/>`;
  // cruceta
  { const [x, y] = P.cr; s += `<path class="bt" d="M${x - 9} ${y - 30}h18v21h21v18h-21v21h-18v-21h-21v-18h21z"/>`; }
  // sticks
  for (const [x, y] of [P.sI, P.sD]) s += `<circle class="cu" cx="${x}" cy="${y}" r="30"/><circle class="bt" cx="${x}" cy="${y}" r="18"/>`;
  // botones de acción
  { const [x, y] = P.fc, d = 27;
    const B = ps ? [['△', 0, -d, '#3fd3a0'], ['○', d, 0, '#ff5e6c'], ['✕', 0, d, '#7fa8ff'], ['□', -d, 0, '#f08fd0']]
      : [['Y', 0, -d, '#ffc83d'], ['B', d, 0, '#ff5e6c'], ['A', 0, d, '#5fd36a'], ['X', -d, 0, '#4aa8ff']];
    for (const [t, dx, dy, c] of B) s += `<circle class="bt" cx="${x + dx}" cy="${y + dy}" r="14"/><text x="${x + dx}" y="${y + dy + 5}" text-anchor="middle" class="fb" fill="${c}">${t}</text>`; }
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
  der(432, N.sD, ACC.stickD[0], ACC.stickD[1], P.sD[0], P.sD[1] + 30);
  return s + '</svg>';
}
