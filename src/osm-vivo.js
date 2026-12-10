// WorldDrive: buscar una calle en cualquier país y montar esa zona en directo con datos de OpenStreetMap.
// - Nominatim (OpenStreetMap) para encontrar en qué ciudades hay una calle con ese nombre
// - Overpass (OpenStreetMap) para descargar calles, edificios, semáforos, árboles y comercios de la zona
// - Open-Meteo para saber a qué altura está el suelo (así la ciudad 3D aparece a la altura correcta)
// El conversor es el mismo que se usó para Nervión y Chiclana (build_data.py), pasado a JavaScript.

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.osm.jp/api/interpreter'];
export const RADIO = 1200;          // metros alrededor de la calle elegida que se descargan
const GEOIDE = 50;                  // en España el geoide está unos 50 m por encima del elipsoide

async function conTiempo(url, opt = {}, ms = 30000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opt, signal: ac.signal }); } finally { clearTimeout(t); }
}

const LUGAR = a => a.city || a.town || a.village || a.municipality || a.hamlet || a.suburb || a.county || '';
const PROV = a => a.province || a.county || a.state || '';

// Devuelve una lista de {calle, lugar, provincia, lat, lon}, una por ciudad
export async function buscarCalle(q) {
  q = q.trim(); if (!q) return [];
  const pedir = async params => {
    const u = NOMINATIM + '?' + new URLSearchParams({ format: 'jsonv2', addressdetails: '1', limit: '50', 'accept-language': 'es', ...params });
    const r = await conTiempo(u, { headers: { 'Accept': 'application/json' } }, 20000);
    if (!r.ok) throw new Error('El buscador de calles no responde (' + r.status + ')');
    return r.json();
  };
  let res = await pedir({ street: q });
  if (!res.length) res = await pedir({ q });
  const vistos = new Map();
  for (const r of res) {
    const a = r.address || {};
    const calle = a.road || a.pedestrian || a.footway || (r.category === 'highway' || r.class === 'highway' ? r.name : '') || '';
    const lugar = LUGAR(a); if (!calle || !lugar) continue;
    const k = (calle + '|' + lugar).toLowerCase(); if (vistos.has(k)) continue;
    vistos.set(k, { calle, lugar, provincia: PROV(a), comunidad: a.state || '', pais: a.country || '', es: (a.country_code || '') === 'es', lat: +r.lat, lon: +r.lon });
  }
  return [...vistos.values()];
}

export async function alturaSuelo(lat, lon) {
  try {
    const r = await conTiempo(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`, {}, 12000);
    const j = await r.json(); const e = j && j.elevation && j.elevation[0];
    if (typeof e === 'number' && isFinite(e)) return e + GEOIDE;
  } catch (_) {}
  return 60;
}

export async function descargarZona(lat, lon, avisar) {
  const dLat = RADIO / 110540, dLon = RADIO / (111320 * Math.cos(lat * Math.PI / 180));
  const S = lat - dLat, N = lat + dLat, W = lon - dLon, E = lon + dLon;
  // consulta ligera: solo lo que usa el juego (sin relaciones ni grandes zonas de usos del suelo)
  const q = `[out:json][timeout:60][bbox:${S},${W},${N},${E}];
(
  way[highway]; way[building]; way["building:part"];
  way[leisure~"^(park|garden|pitch|swimming_pool)$"]; way[landuse~"^(grass|village_green|recreation_ground|railway)$"]; way[natural~"^(water|beach|sand|tree_row)$"];
  way[amenity=parking]; way[railway~"^(rail|tram|light_rail)$"];
  node[highway~"^(traffic_signals|crossing)$"]; node[natural=tree]; node[shop][name]; node[amenity][name]; way[shop][name]; way[amenity][name]; node[tourism~"^(attraction|museum)$"];
);
(._;>;);
out body qt;`;
  let ultimo = null;
  for (const [i, url] of OVERPASS.entries()) {
    try {
      if (avisar) avisar(i ? `El servidor de mapas está ocupado, pruebo con otro (${i + 1}/${OVERPASS.length})…` : 'Descargando las calles y edificios de la zona…');
      const r = await conTiempo(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 70000);
      if (!r.ok) throw new Error('Servidor de mapas: ' + r.status);
      const j = await r.json();
      if (!j.elements || !j.elements.length) throw new Error('El servidor de mapas no devolvió datos');
      return { json: j, bbox: [S, W, N, E] };
    } catch (e) { ultimo = e; }
  }
  throw ultimo || new Error('No se pudo descargar la zona');
}

/* ---------- conversor OSM → datos del juego (igual que build_data.py) ---------- */
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 0xffffff) / 0xffffff; }
function num(v) { if (v == null) return null; const x = parseFloat(String(v).replace(',', '.').split(/\s+/)[0].replace('m', '')); return isFinite(x) ? x : null; }
const r1 = v => Math.round(v * 10) / 10;
const DRIVE = { motorway: 4, trunk: 4, primary: 4, secondary: 3, tertiary: 2, unclassified: 2, residential: 2, living_street: 1, service: 1, primary_link: 1, secondary_link: 1, tertiary_link: 1, trunk_link: 1, motorway_link: 1, busway: 2 };
const FOOT = { footway: 2.5, pedestrian: 6, cycleway: 2.2, path: 2, steps: 3 };
const SHOPK = { bar: 'bar', pub: 'bar', cafe: 'cafe', restaurant: 'rest', fast_food: 'rest', ice_cream: 'cafe', pharmacy: 'farm', bank: 'banco', bakery: 'pan', clothes: 'ropa', shoes: 'ropa', hairdresser: 'pelu', supermarket: 'super', convenience: 'super', optician: 'optica', tobacco: 'estanco', books: 'libros', florist: 'flores', butcher: 'carne', greengrocer: 'fruta', mobile_phone: 'tienda', jewelry: 'joya' };

export function convertir(json, lat0, lon0, bbox) {
  const KX = Math.cos(lat0 * Math.PI / 180) * 111320, KZ = 110540;
  const proj = (lat, lon) => [r1((lon - lon0) * KX), r1(-(lat - lat0) * KZ)];
  const nodes = new Map(), ntags = new Map(), ways = new Map(), rels = [];
  for (const el of json.elements) {
    if (el.type === 'node') { nodes.set(el.id, proj(el.lat, el.lon)); if (el.tags) ntags.set(el.id, el.tags); }
    else if (el.type === 'way') ways.set(el.id, { refs: el.nodes || [], tags: el.tags || {} });
    else if (el.type === 'relation') rels.push(el);
  }
  for (const w of ways.values()) w.refs = w.refs.filter(r => nodes.has(r));
  const P = r => nodes.get(r);

  // edificios
  const buildings = [];
  const addBuilding = (refs, tags, key) => {
    if (refs.length < 4 || refs[0] !== refs[refs.length - 1]) return;
    const pts = refs.slice(0, -1).map(P);
    let hgt = num(tags.height); const lv = num(tags['building:levels']); let minh = num(tags.min_height) || 0;
    const kind = tags.building || tags['building:part'] || 'yes';
    if (hgt == null) {
      if (lv != null) hgt = lv * 3.2 + 1.0;
      else if (['garage', 'garages', 'shed', 'kiosk', 'service', 'hut'].includes(kind)) hgt = 3.5;
      else if (kind === 'roof') hgt = 5.5;
      else if (['house', 'detached', 'semidetached_house', 'terrace', 'bungalow'].includes(kind)) hgt = r1(6 + hash(String(key)) * 3);
      else hgt = r1(10 + hash(String(key)) * 14);
    }
    if (kind === 'roof') minh = Math.max(minh, hgt - 0.6);
    buildings.push({ p: pts.flat(), h: r1(hgt), m: r1(minh), r: kind === 'roof' ? 1 : 0, s: Math.round(hash(key + 's') * 100) / 100, n: tags.name || '' });
  };
  for (const [id, w] of ways) {
    const t = w.tags;
    if ((t.building && t.building !== 'no') || t['building:part']) {
      if (t.location === 'underground' || String(t.layer || '0').startsWith('-')) continue;
      addBuilding(w.refs, t, id);
    }
  }
  for (const rel of rels) {
    const t = rel.tags || {}; if (!t.building || t.type !== 'multipolygon') continue;
    for (const m of rel.members || []) if (m.type === 'way' && m.role === 'outer' && ways.has(m.ref)) { const w = ways.get(m.ref); addBuilding(w.refs, { ...t, ...w.tags }, m.ref); }
  }

  // zonas verdes y otras
  const areas = [];
  for (const w of ways.values()) {
    const { refs, tags: t } = w; if (refs.length < 4 || refs[0] !== refs[refs.length - 1] || t.building) continue;
    let k = null;
    if (t.leisure === 'pitch') k = 'pitch';
    else if (['park', 'garden'].includes(t.leisure) || ['grass', 'village_green', 'recreation_ground', 'meadow'].includes(t.landuse)) k = 'green';
    else if (t.leisure === 'swimming_pool' || t.natural === 'water') k = 'water';
    else if (t.amenity === 'parking' && (t.parking || 'surface') === 'surface') k = 'parking';
    else if (t.landuse === 'railway') k = 'rail';
    else if (t.natural === 'beach' || t.natural === 'sand') k = 'sand';
    if (k) areas.push({ k, p: refs.slice(0, -1).map(P).flat() });
  }

  // vías de tren y tranvía
  const rails = [];
  for (const w of ways.values()) if (['rail', 'tram', 'light_rail'].includes(w.tags.railway) && w.tags.tunnel !== 'yes' && w.refs.length > 1) rails.push({ t: w.tags.railway, p: w.refs.map(P).flat() });

  // caminos peatonales
  const paths = [];
  for (const w of ways.values()) { const hw = w.tags.highway; if (FOOT[hw] && w.tags.tunnel !== 'yes' && w.tags.area !== 'yes' && w.refs.length > 1) paths.push({ w: FOOT[hw], t: hw, p: w.refs.map(P).flat() }); }

  // grafo de calles
  const drive = [];
  for (const [id, w] of ways) { const hw = w.tags.highway; if (DRIVE[hw] && w.tags.tunnel !== 'yes' && w.tags.area !== 'yes' && !['private', 'no'].includes(w.tags.access) && w.refs.length > 1) drive.push([id, w.refs, w.tags]); }
  const use = new Map();
  for (const [, refs] of drive) refs.forEach((r, i) => use.set(r, (use.get(r) || 0) + (i === 0 || i === refs.length - 1 ? 2 : 1)));
  const gnodes = [], gindex = new Map();
  const gid = r => { if (!gindex.has(r)) { gindex.set(r, gnodes.length); gnodes.push(P(r)); } return gindex.get(r); };
  const limite = (hw, ld) => hw === 'living_street' || hw === 'service' ? 20 : hw === 'motorway' ? 120 : hw === 'trunk' ? 100 : (ld >= 2 ? 50 : 30);
  const edges = [], crossings = [], vistosCruce = new Set();
  for (let [, refs, t] of drive) {
    const hw = t.highway, ow = t.oneway;
    let oneway = ['yes', 'true', '1'].includes(ow) || ['roundabout', 'circular'].includes(t.junction) || hw === 'motorway' ? 1 : (ow === '-1' ? -1 : 0);
    if (oneway === -1) { refs = refs.slice().reverse(); oneway = 1; }
    let lanes = num(t.lanes);
    if (lanes == null) lanes = !oneway ? DRIVE[hw] : Math.max(1, Math.floor(DRIVE[hw] / 2) + (['primary', 'secondary'].includes(hw) ? 1 : 0));
    lanes = Math.max(1, Math.floor(lanes));
    const width = num(t.width) || (lanes > 1 ? lanes * 3.3 : (hw !== 'service' ? 4.2 : 3.6));
    const ld = oneway ? lanes : Math.max(1, Math.floor(lanes / 2));
    const ms = num(t.maxspeed); const v = ms ? Math.round(ms) : limite(hw, ld);
    let name = t.name || ''; if (['roundabout', 'circular'].includes(t.junction) && !name) name = 'Glorieta';
    const cut = [0]; for (let i = 1; i < refs.length - 1; i++) if ((use.get(refs[i]) || 0) > 1) cut.push(i); cut.push(refs.length - 1);
    for (let c = 0; c + 1 < cut.length; c++) {
      const seg = refs.slice(cut[c], cut[c + 1] + 1), pts = seg.map(P); const sig = []; let d = 0;
      seg.forEach((r, i) => {
        if (i) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const nt = ntags.get(r) || {};
        if (nt.highway === 'traffic_signals') sig.push(r1(d));
        if ((nt.highway === 'crossing' || 'crossing' in nt) && !vistosCruce.has(r) && nt.crossing !== 'unmarked') {
          vistosCruce.add(r); const j = Math.min(i, pts.length - 2);
          crossings.push([pts[i][0], pts[i][1], Math.round(Math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0]) * 1000) / 1000, r1(width)]);
        }
      });
      edges.push({ a: gid(seg[0]), b: gid(seg[seg.length - 1]), p: pts.flat(), o: oneway, w: r1(width), l: lanes, v, n: name, t: hw, s: sig });
    }
  }

  // árboles
  const ttype = t => { const s = ((t.genus || '') + (t.species || '') + (t['species:es'] || '')).toLowerCase();
    if (s.includes('citrus') || s.includes('naranjo')) return 1; if (s.includes('palm') || s.includes('phoenix') || s.includes('washingtonia')) return 2;
    if (s.includes('jacaranda')) return 3; if (s.includes('platanus')) return 4; return 0; };
  const trees = [];
  for (const [id, t] of ntags) if (t.natural === 'tree' && nodes.has(id)) trees.push(...P(id), ttype(t));
  for (const w of ways.values()) if (w.tags.natural === 'tree_row') for (let i = 0; i + 1 < w.refs.length; i++) {
    const [x1, z1] = P(w.refs[i]), [x2, z2] = P(w.refs[i + 1]); const L = Math.hypot(x2 - x1, z2 - z1), k = Math.max(1, Math.floor(L / 8));
    for (let j = 0; j < k; j++) { const f = j / k; trees.push(r1(x1 + (x2 - x1) * f), r1(z1 + (z2 - z1) * f), ttype(w.tags)); }
  }

  // rótulos y comercios
  const labels = [];
  for (const [id, t] of ntags) if ((['attraction', 'museum'].includes(t.tourism) || t.amenity === 'place_of_worship') && t.name) { const [x, z] = P(id); labels.push({ n: t.name, x, z }); }
  for (const b of buildings) if (b.n) {
    const xs = b.p.filter((_, i) => i % 2 === 0), zs = b.p.filter((_, i) => i % 2 === 1); let a = 0;
    for (let i = 0; i < xs.length; i++) { const j = (i + xs.length - 1) % xs.length; a += xs[i] * zs[j] - xs[j] * zs[i]; }
    if (Math.abs(a) / 2 > 1500) labels.push({ n: b.n, x: r1(xs.reduce((s, v) => s + v, 0) / xs.length), z: r1(zs.reduce((s, v) => s + v, 0) / zs.length), h: b.h });
  }
  const shopkind = t => { const a = t.amenity, s = t.shop; if (SHOPK[a]) return SHOPK[a]; if (SHOPK[s]) return SHOPK[s]; if (s) return 'tienda'; if (['dentist', 'doctors', 'clinic'].includes(a)) return 'salud'; return null; };
  const shops = [];
  for (const [id, t] of ntags) { const k = shopkind(t); if (k && t.name) { const [x, z] = P(id); shops.push([x, z, t.name.slice(0, 34), k]); } }
  for (const w of ways.values()) { const k = shopkind(w.tags); if (k && w.tags.name && w.refs.length > 2) { const ps = w.refs.map(P); shops.push([r1(ps.reduce((s, p) => s + p[0], 0) / ps.length), r1(ps.reduce((s, p) => s + p[1], 0) / ps.length), w.tags.name.slice(0, 34), k]); } }

  // límites: la zona descargada (las vías largas pueden salirse mucho, no cuentan)
  const [S, W, N, E] = bbox, a = proj(N, W), b = proj(S, E);
  const bounds = [a[0] - 150, a[1] - 150, b[0] + 150, b[1] + 150];
  return { shops, bounds, origin: [lat0, lon0], buildings, areas, rails, paths, nodes: gnodes.flat(), edges, crossings, trees, labels };
}

/* ---------- caché de zonas ya descargadas (IndexedDB): las recientes cargan al momento y sin servidor ---------- */
function idb() { return new Promise((ok, ko) => { const r = indexedDB.open('spain-drive', 1); r.onupgradeneeded = () => r.result.createObjectStore('zonas'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); }
async function cacheGet(k) { try { const db = await idb(); return await new Promise((ok, ko) => { const r = db.transaction('zonas').objectStore('zonas').get(k); r.onsuccess = () => ok(r.result || null); r.onerror = () => ko(r.error); }); } catch (_) { return null; } }
async function cachePut(k, v) { try { const db = await idb(); await new Promise((ok, ko) => { const t = db.transaction('zonas', 'readwrite'); t.objectStore('zonas').put(v, k); t.oncomplete = ok; t.onerror = () => ko(t.error); }); } catch (_) {} }

// Prepara todo lo que necesita el juego para empezar en esa calle
export async function prepararCalle(sel, avisar) {
  const clave = sel.lat.toFixed(4) + ',' + sel.lon.toFixed(4);
  const guardada = await cacheGet(clave);
  if (guardada && guardada.D && guardada.D.edges) { avisar('Zona ya descargada, cargando…'); return guardada; }
  avisar('Midiendo la altura del terreno…');
  const [H0, zona] = await Promise.all([alturaSuelo(sel.lat, sel.lon), descargarZona(sel.lat, sel.lon, avisar)]);
  avisar('Montando las calles…');
  const D = convertir(zona.json, sel.lat, sel.lon, zona.bbox);
  cachePut(clave, { D, H0, t: Date.now() });
  if (D.edges.filter(e => e.t !== 'service').length < 3) throw new Error('En esa zona no hay calles por las que conducir');
  return { D, H0 };
}
