// WorldDrive: pantalla de inicio. Se busca una calle de cualquier país (o una reciente) y se descarga esa zona en directo.
import { buscarCalle, prepararCalle, RADIO } from './osm-vivo.js';
import { iniciarPortada } from './portada.js';
import { iniciarMandoMenu } from './mando-menu.js';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function abrirJuego(cfg) {
  document.title = 'WorldDrive · ' + cfg.name; $('plaqueKind').textContent = cfg.region; $('mapName').textContent = cfg.region;
  $('intro1').innerHTML = cfg.p1; $('intro2').innerHTML = cfg.p2;
  if (portada) { try { portada.parar(); } catch (e) { console.warn(e); } portada = null; }
  $('chooser').hidden = true; $('intro').hidden = false;
}
/* ---------- portada animada (garaje en 3D) ---------- */
let portada = null;
iniciarMandoMenu();
try { portada = iniciarPortada(); } catch (e) { console.warn('Portada sin 3D', e); }
/* ---------- calles recientes (las que has elegido antes, la última primero) ---------- */
const REC = 'spain-recientes', MAXREC = 15;
function leerRecientes() { try { const a = JSON.parse(localStorage.getItem(REC) || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
function guardarReciente(sel) {
  const a = leerRecientes().filter(r => !(r.calle === sel.calle && r.lugar === sel.lugar));
  a.unshift({ calle: sel.calle, lugar: sel.lugar, provincia: sel.provincia || '', pais: sel.pais || '', es: !!sel.es, lat: sel.lat, lon: sel.lon });
  try { localStorage.setItem(REC, JSON.stringify(a.slice(0, MAXREC))); } catch (_) {}
}
function pintarLista(res) {
  $('calleRes').innerHTML = res.map((r, i) => `<li><button type="button" data-i="${i}"><b>${esc(r.calle)}</b><span>${esc(r.lugar)}${r.provincia && r.provincia !== r.lugar ? ' · ' + esc(r.provincia) : ''}${r.pais && !r.es ? ' · ' + esc(r.pais) : ''}</span></button></li>`).join('');
  $('calleRes').querySelectorAll('button').forEach(b => b.onclick = () => elegir(res[+b.dataset.i]));
}
function recientes() {
  if (buscando) return; const a = leerRecientes();
  $('calleTxt').textContent = a.length ? 'Calles que has elegido antes:' : 'Todavía no has elegido ninguna calle. Busca una y aparecerá aquí.';
  pintarLista(a);
}

/* ---------- buscador de calles ---------- */
let buscando = false;
async function buscar() {
  const q = $('calleQ').value.trim(); if (!q || buscando) return;
  buscando = true; $('calleGo').disabled = true; $('calleRes').innerHTML = ''; $('calleTxt').textContent = 'Buscando «' + q + '»…';
  try {
    const res = await buscarCalle(q);
    if (!res.length) { $('calleTxt').textContent = 'No encuentro ninguna calle con ese nombre. Prueba a escribirlo de otra forma (por ejemplo «Calle Larga» o «Avenida de la Constitución»).'; return; }
    res.sort((a, b) => (b.es - a.es) || a.lugar.localeCompare(b.lugar, 'es'));   // primero las de España
    $('calleTxt').textContent = res.length === 1 ? 'He encontrado esta calle:' : `Hay ${res.length} sitios con una calle así. Elige dónde empezar:`;
    pintarLista(res);
  } catch (e) {
    $('calleTxt').textContent = 'No he podido buscar: ' + (e.name === 'AbortError' ? 'el buscador tarda demasiado' : e.message) + '. Comprueba la conexión y vuelve a probar.';
  } finally { buscando = false; $('calleGo').disabled = false; }
}
async function elegir(sel) {
  $('calleRes').querySelectorAll('button').forEach(b => b.disabled = true);
  const avisar = t => { $('calleTxt').textContent = t + ` (${sel.calle}, ${sel.lugar})`; };
  try {
    const { D, H0 } = await prepararCalle(sel, avisar);
    const region = (sel.provincia && sel.provincia !== sel.lugar ? sel.provincia + ' · ' : '') + sel.lugar;
    const cfg = {
      key: 'spain', live: true, name: sel.lugar, title: 'WorldDrive', region, H0, startStreet: sel.calle, pad: 0,
      p1: `Conduce por <b>${esc(sel.lugar)}</b> desde <b>${esc(sel.calle)}</b>. Las calles, los semáforos y los edificios de ${(RADIO / 1000).toLocaleString('es')} km a la redonda se acaban de descargar de OpenStreetMap, y las fachadas son las escaneadas por Google.`,
      p2: 'Sales con <b>8 puntos, como conductor novel</b>, en el vehículo que has elegido en el garaje (con la tecla V cambias cuando quieras). Fuera de la zona descargada puedes seguir conduciendo y el GPS te sigue enseñando dónde estás, pero ahí ya no hay tráfico, semáforos ni multas, y los edificios no paran el coche.'
    };
    // las marcas del mapa grande son de la zona anterior: si cambias de sitio, se borran
    try { const o = sel.lat.toFixed(4) + ',' + sel.lon.toFixed(4); if (localStorage.getItem('spain-origen') !== o) { localStorage.removeItem('spain-marcas'); localStorage.setItem('spain-origen', o); } } catch (_) {}
    guardarReciente(sel);
    abrirJuego(cfg); $('loadTxt').textContent = 'Cargando el mapa…';
    window.__MAPDATA = D; window.__CFG = cfg; await import('./juego.js');
  } catch (e) {
    $('calleRes').querySelectorAll('button').forEach(b => b.disabled = false);
    $('calleTxt').textContent = 'No he podido cargar esa zona: ' + (e.name === 'AbortError' ? 'el servidor de mapas tarda demasiado' : e.message) + '. Vuelve a intentarlo en un rato o elige otra.';
  }
}
$('calleGo').onclick = buscar;
$('calleRec').onclick = recientes;
$('calleQ').addEventListener('keydown', e => { if (e.key === 'Enter') buscar(); });

$('bMapa').onclick = () => { location.href = location.pathname; };

