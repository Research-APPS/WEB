// CAR(A)VAN 3D · demo de conducción con vista trasera.
//
// Apartado aparte: no toca el juego 2D (../) ni su partida. Lee el mismo mapa de carreteras (../mundo/a5.json, de
// OpenStreetMap vía AIRAM) y lo monta en 3D a escala real, con las superficies de la tabla de diseño (autovía 100 %,
// nacional 85 %, calle/secundaria 70 %, tierra 60 %, campo 40 %, barro 25 %): cifras orientativas, para ajustarlas
// jugando. Salirse de la carretera no es un castigo: el campo va más lento y agarra menos, pero lleva a sitios.
//
// Lo real: el trazado de las carreteras (suavizado), sus carriles (etiqueta lanes), ríos, pueblos y su población,
// gasolineras, espacios Red Natura 2000 y sitios de OSM. Lo inventado (generado al vuelo, siempre igual en el mismo
// sitio): el relieve plano, los edificios, los árboles, los caminos de tierra, los charcos de barro y el ancho de los ríos.
//
// Motor: three.js 0.187 (MIT), copiado tal cual en vendor/.
import * as THREE from './vendor/three-0.187.0/three.min.js';

const $ = (id) => document.getElementById(id);
const PRUEBA = ['localhost', '127.0.0.1'].includes(location.hostname);
const KMH = 3.6;
const VMAX = 140 / KMH;                 // 100 %: 140 km/h
const CARRIL = 3.5, MED = 4;            // ancho de carril; media mediana de las autovías (m)
const RIO = 7, ORILLA = 13;             // medio ancho del río y hasta dónde llega el barro de la orilla (inventado)
const CEL = 100;                        // celdas del índice de carreteras (m)
const TROZO = 700;                      // trozos de campo generados (m)
let RADIO_TROZOS = 3;                   // trozos a cada lado del tuyo (según la calidad)
const PIEZA = 48;                       // puntos por pieza de carretera (~1,2 km)
let CARGA = 2600, DESCARGA = 3400;      // distancia a la que se montan y se desmontan las piezas (según la calidad)
const LEJOS = 2400;                     // niebla y horizonte

// Superficies: velocidad máxima (fracción de VMAX), agarre lateral, resistencia y cuánto frena si entras más rápido.
const SUP = {
  autovia:   { nombre: 'Autovía', vel: 1.00, agarre: 1.00, rodar: 0.012, frena: 0.5, texto: 'Velocidad y adelantamientos' },
  autopista: { nombre: 'Autopista', vel: 1.00, agarre: 1.00, rodar: 0.012, frena: 0.5, texto: 'Velocidad y adelantamientos' },
  nacional:  { nombre: 'Carretera nacional', vel: 0.85, agarre: 0.95, rodar: 0.018, frena: 0.7, texto: 'Curvas y tráfico' },
  calle:     { nombre: 'Calle o secundaria', vel: 0.70, agarre: 0.90, rodar: 0.03, frena: 1.0, texto: 'Conducción técnica (los datos no traen secundarias: son las calles de los pueblos y las gasolineras)' },
  tierra:    { nombre: 'Camino de tierra', vel: 0.60, agarre: 0.55, rodar: 0.06, frena: 1.2, texto: 'Derrapes y polvo', polvo: [0.79, 0.66, 0.45] },
  campo:     { nombre: 'Campo', vel: 0.40, agarre: 0.45, rodar: 0.12, frena: 1.5, texto: 'Obstáculos y menos agarre', polvo: [0.72, 0.63, 0.44], bache: 1 },
  mediana:   { nombre: 'Mediana', vel: 0.40, agarre: 0.45, rodar: 0.12, frena: 1.5, texto: 'Hierba entre los dos sentidos', polvo: [0.45, 0.5, 0.3], bache: 1 },
  barro:     { nombre: 'Barro', vel: 0.25, agarre: 0.30, rodar: 0.35, frena: 2.6, texto: 'Riesgo de atascarse', polvo: [0.35, 0.27, 0.19], atasca: true, bache: 0.6 },
  agua:      { nombre: 'Río (vadeo)', vel: 0.15, agarre: 0.35, rodar: 0.6, frena: 3.0, texto: 'Vadear despacio', polvo: [0.85, 0.93, 0.97], bache: 0.4 },
};
const TABLA = ['autovia', 'nacional', 'calle', 'tierra', 'campo', 'barro', 'agua'];

// ------------------------------------------------------------------ azar con semilla (lo generado sale siempre igual)

function hash(a, b, c = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function azar(semilla) {
  let s = semilla >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function ruido(x, z, c) {                // ruido de valor suave, 0..1
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, c), b = hash(ix + 1, iz, c), d = hash(ix, iz + 1, c), e = hash(ix + 1, iz + 1, c);
  return a + (b - a) * sx + (d - a) * sz + (a - b - d + e) * sx * sz;
}
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ el mundo: carreteras, ríos, pueblos…

const W = { vias: [], rios: [], pueblos: [], gas: [], lugares: [], espacios: [], hash: new Map(), hashRio: new Map(), piezas: [] };
const clave = (cx, cz) => (cx + 100) * 8192 + (cz + 100);

function linea(p) {
  const out = []; let x = 0, y = 0;
  for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; out.push([x * 10, y * 10]); }
  return out;
}
// Catmull-Rom centrípeta: curvas suaves sin bucles aunque los tramos sean muy desiguales.
function suavizar(pts, paso) {
  const out = [], seg = [];
  const d = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-4;
  const L = (a, b, ta, tb, t) => { const k = (t - ta) / (tb - ta); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / paso));
    for (let k = 0; k < n; k++) {
      const t = t1 + (t2 - t1) * k / n;
      const A1 = L(p0, p1, t0, t1, t), A2 = L(p1, p2, t1, t2, t), A3 = L(p2, p3, t2, t3, t);
      const B1 = L(A1, A2, t0, t2, t), B2 = L(A2, A3, t1, t3, t);
      out.push(L(B1, B2, t1, t2, t)); seg.push(i);
    }
  }
  out.push(pts[pts.length - 1]); seg.push(pts.length - 2);
  return { pts: out, seg };
}
const medio = (tipo, n) => tipo === 'nacional' ? n * CARRIL + 1.2 : MED + n * CARRIL + 2.5;

function montarVia(c, vi) {
  const { pts, seg } = suavizar(linea(c.p), 25);
  const porSeg = [];
  const nOrig = Math.floor(c.p.length / 2) - 1;
  const def = c.tipo === 'nacional' ? 1 : 2;
  let tramo = 0, n = def;
  for (let s = 0; s < Math.max(1, nOrig); s++) {
    while (c.carriles && tramo < c.carriles.length && c.carriles[tramo][0] <= s) { n = c.carriles[tramo][1]; tramo++; }
    porSeg.push(n);
  }
  const N = pts.length;
  const v = { ref: c.ref, tipo: c.tipo, nombre: c.nombre || '', x: new Float64Array(N), z: new Float64Array(N), n: new Uint8Array(N),
    s: new Float64Array(N), y: 0.05 + (vi % 7) * 0.004, i: vi };
  for (let k = 0; k < N; k++) {
    v.x[k] = pts[k][0]; v.z[k] = pts[k][1]; v.n[k] = porSeg[Math.min(porSeg.length - 1, seg[k])] || def;
    if (k) v.s[k] = v.s[k - 1] + Math.hypot(v.x[k] - v.x[k - 1], v.z[k] - v.z[k - 1]);
  }
  // índice: cada segmento, en las celdas que toca (con su ancho)
  for (let k = 0; k < N - 1; k++) {
    const m = medio(v.tipo, v.n[k]);
    const x0 = Math.floor((Math.min(v.x[k], v.x[k + 1]) - m) / CEL), x1 = Math.floor((Math.max(v.x[k], v.x[k + 1]) + m) / CEL);
    const z0 = Math.floor((Math.min(v.z[k], v.z[k + 1]) - m) / CEL), z1 = Math.floor((Math.max(v.z[k], v.z[k + 1]) + m) / CEL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const key = clave(cx, cz);
      let l = W.hash.get(key); if (!l) W.hash.set(key, l = []);
      l.push(vi * 65536 + k);
    }
  }
  for (let a = 0; a < N - 1; a += PIEZA) W.piezas.push(pieza('via', v, a, Math.min(N - 1, a + PIEZA)));
  return v;
}
function montarRio(r, ri) {
  const { pts } = suavizar(linea(r.p), 40);
  const N = pts.length;
  const v = { nombre: r.nombre, x: new Float64Array(N), z: new Float64Array(N), i: ri };
  for (let k = 0; k < N; k++) { v.x[k] = pts[k][0]; v.z[k] = pts[k][1]; }
  for (let k = 0; k < N - 1; k++) {
    const x0 = Math.floor((Math.min(v.x[k], v.x[k + 1]) - ORILLA) / CEL), x1 = Math.floor((Math.max(v.x[k], v.x[k + 1]) + ORILLA) / CEL);
    const z0 = Math.floor((Math.min(v.z[k], v.z[k + 1]) - ORILLA) / CEL), z1 = Math.floor((Math.max(v.z[k], v.z[k + 1]) + ORILLA) / CEL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const key = clave(cx, cz);
      let l = W.hashRio.get(key); if (!l) W.hashRio.set(key, l = []);
      l.push(ri * 65536 + k);
    }
  }
  for (let a = 0; a < N - 1; a += PIEZA) W.piezas.push(pieza('rio', v, a, Math.min(N - 1, a + PIEZA)));
  return v;
}
function pieza(tipo, v, a, b) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let k = a; k <= b; k++) { x0 = Math.min(x0, v.x[k]); x1 = Math.max(x1, v.x[k]); z0 = Math.min(z0, v.z[k]); z1 = Math.max(z1, v.z[k]); }
  return { tipo, v, a, b, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2, malla: null };
}

// Distancia con signo (positiva a la derecha del sentido de la línea) del punto al segmento k de v.
function aSegmento(v, k, x, z) {
  const ax = v.x[k], az = v.z[k], dx = v.x[k + 1] - ax, dz = v.z[k + 1] - az, l2 = dx * dx + dz * dz || 1;
  const t = lim(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
  const px = ax + dx * t, pz = az + dz * t, l = Math.sqrt(l2);
  const lado = ((x - ax) * -dz + (z - az) * dx) / l;      // normal derecha: (-dz, dx)
  return { t, d: Math.hypot(x - px, z - pz) * (lado < 0 ? -1 : 1) };
}
function carreteraEn(x, z) {
  const l = W.hash.get(clave(Math.floor(x / CEL), Math.floor(z / CEL)));
  if (!l) return null;
  let mejor = null;
  for (const id of l) {
    const v = W.vias[Math.floor(id / 65536)], k = id % 65536;
    const { t, d } = aSegmento(v, k, x, z), m = medio(v.tipo, v.n[k]);
    if (Math.abs(d) <= m && (!mejor || Math.abs(d) / m < Math.abs(mejor.d) / mejor.m)) mejor = { v, k, t, d, m };
  }
  return mejor;
}
// La carretera más cercana (para volver a ella, el tráfico y el letrero), mirando celdas hasta `radio`.
function carreteraCerca(x, z, radio, filtro) {
  const r = Math.ceil(radio / CEL), cx = Math.floor(x / CEL), cz = Math.floor(z / CEL);
  let mejor = null;
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const l = W.hash.get(clave(cx + dx, cz + dz));
    if (!l) continue;
    for (const id of l) {
      const v = W.vias[Math.floor(id / 65536)], k = id % 65536;
      if (filtro && !filtro(v)) continue;
      const { t, d } = aSegmento(v, k, x, z);
      if (!mejor || Math.abs(d) < Math.abs(mejor.d)) mejor = { v, k, t, d, m: medio(v.tipo, v.n[k]) };
    }
  }
  return mejor;
}
function rioEn(x, z) {
  const l = W.hashRio.get(clave(Math.floor(x / CEL), Math.floor(z / CEL)));
  if (!l) return null;
  let mejor = null;
  for (const id of l) {
    const v = W.rios[Math.floor(id / 65536)], k = id % 65536;
    const { d } = aSegmento(v, k, x, z);
    if (Math.abs(d) < ORILLA && (!mejor || Math.abs(d) < mejor.d)) mejor = { v, d: Math.abs(d) };
  }
  return mejor;
}
function puebloEn(x, z) {
  for (const p of W.pueblos) if (Math.abs(p.x - x) < p.r && Math.abs(p.z - z) < p.r && Math.hypot(p.x - x, p.z - z) < p.r) return p;
  return null;
}
function gasEn(x, z, r = 32) {
  for (const g of W.gas) if (Math.abs(g.x - x) < r && Math.abs(g.z - z) < r) return g;
  return null;
}

// ------------------------------------------------------------------ campo generado por trozos (caminos, barro, árboles, casas)

const trozos = new Map();
// Los caminos de tierra son una red de lados de una rejilla de 700 m con los vértices movidos al azar: un lado existe
// o no según su semilla, así que los vecinos coinciden.
function vertice(i, j) { return [i * TROZO + (hash(i, j, 1) - 0.5) * 320, j * TROZO + (hash(i, j, 2) - 0.5) * 320]; }
function camino(i, j, i2, j2, sal) {
  const [ax, az] = vertice(i, j), [bx, bz] = vertice(i2, j2);
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l;
  const pts = [];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10, w = Math.sin(t * Math.PI) * (ruido(i * 3.1 + t * 2.3, j * 1.7 + sal, 9) - 0.5) * 90;
    pts.push([ax + dx * t + nx * w, az + dz * t + nz * w]);
  }
  return pts;
}
function trozo(i, j) {
  const key = clave(i, j);
  let t = trozos.get(key);
  if (t) return t;
  t = { i, j, caminos: [], barro: [], arboles: [], casas: [] };
  trozos.set(key, t);
  if (trozos.size > 600) { const viejo = trozos.keys().next().value; trozos.delete(viejo); }
  const rnd = azar(Math.floor(hash(i, j, 3) * 4294967296));
  if (hash(i, j, 4) < 0.42) t.caminos.push(camino(i, j, i, j + 1, 0.3));
  if (hash(i, j, 5) < 0.42) t.caminos.push(camino(i, j, i + 1, j, 0.7));
  const x0 = i * TROZO, z0 = j * TROZO;
  // barro: charcos en los caminos y alguno en el campo
  for (const c of t.caminos) if (rnd() < 0.7) { const p = c[1 + Math.floor(rnd() * 9)]; t.barro.push([p[0], p[1], 5 + rnd() * 9]); }
  if (rnd() < 0.35) t.barro.push([x0 + rnd() * TROZO, z0 + rnd() * TROZO, 8 + rnd() * 14]);
  // pueblos que tocan este trozo: manzanas de casas con calles cada cuatro filas
  const cx = x0 + TROZO / 2, cz = z0 + TROZO / 2;
  for (const p of W.pueblos) {
    if (Math.abs(p.x - cx) > p.r + TROZO || Math.abs(p.z - cz) > p.r + TROZO) continue;
    const grande = p.pob > 100000, enorme = p.pob > 1000000;
    for (let gx = 0; gx < TROZO; gx += 24) for (let gz = 0; gz < TROZO; gz += 24) {
      const wx = x0 + gx + 12, wz = z0 + gz + 12;
      const ix = Math.floor(wx / 24), iz = Math.floor(wz / 24);
      if (ix % 5 === 0 || iz % 4 === 0) continue;                       // calles
      const d = Math.hypot(wx - p.x, wz - p.z) / p.r;
      if (d > 1 || rnd() > 0.85 * (1 - d * d)) continue;
      if (t.casas.length >= 420) break;
      const hx = 4 + rnd() * 3, hz = 4 + rnd() * 3;
      if (libreDeCarretera(wx, wz, Math.max(hx, hz) + 4) && !rioEn(wx, wz) && !rioEn(wx + hx, wz + hz) && !rioEn(wx - hx, wz - hz)) {
        const alto = 4 + rnd() * 5 + (grande ? rnd() * 12 : 0) + (enorme && d < 0.35 ? rnd() * 45 : 0);
        t.casas.push([wx, wz, hx, hz, alto, rnd()]);
      }
    }
  }
  // árboles (encinas): más cerca de los espacios Red Natura 2000
  let n = 34;
  for (const e of W.espacios) if (Math.hypot(e.x - cx, e.z - cz) < 4000) { n = 130; break; }
  for (let k = 0; k < n; k++) {
    const x = x0 + rnd() * TROZO, z = z0 + rnd() * TROZO, s = 0.8 + rnd() * 0.7;
    if (puebloEn(x, z) || !libreDeCarretera(x, z, 6) || rioEn(x, z) || enCamino(x, z, 4, t) || gasEn(x, z, 40)) continue;
    if (W.espacios.some((e) => Math.abs(e.x - x) < 30 && Math.abs(e.z - z) < 30)) continue;      // claro del campamento
    t.arboles.push([x, z, s, rnd()]);
  }
  return t;
}
function libreDeCarretera(x, z, margen) {
  for (const [dx, dz] of [[0, 0], [margen, 0], [-margen, 0], [0, margen], [0, -margen]]) if (carreteraEn(x + dx, z + dz)) return false;
  return true;
}
function distPolilinea(pts, x, z) {
  let m = Infinity;
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = lim(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
    m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return m;
}
function enCamino(x, z, ancho, solo) {
  const lista = solo ? [solo] : vecinos(x, z);
  for (const t of lista) for (const c of t.caminos) if (distPolilinea(c, x, z) < ancho) return true;
  return false;
}
function vecinos(x, z) {
  const i = Math.floor(x / TROZO), j = Math.floor(z / TROZO), out = [];
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) out.push(trozo(i + di, j + dj));
  return out;
}
function enBarro(x, z) {
  for (const t of vecinos(x, z)) for (const [bx, bz, r] of t.barro) if (Math.abs(bx - x) < r && Math.hypot(bx - x, bz - z) < r) return true;
  return false;
}

// Qué pisas: la carretera manda (los puentes pasan por encima del río), luego río, gasolinera, pueblo, barro y camino.
function superficie(x, z) {
  const c = carreteraEn(x, z);
  if (c) return { tipo: c.v.tipo !== 'nacional' && Math.abs(c.d) < MED - 1 ? 'mediana' : c.v.tipo, via: c };
  const r = rioEn(x, z);
  if (r) return { tipo: r.d < RIO ? 'agua' : 'barro', rio: r.v };
  if (gasEn(x, z)) return { tipo: 'calle' };
  const p = puebloEn(x, z);
  if (p && Math.hypot(p.x - x, p.z - z) < p.r * 0.85) return { tipo: 'calle', pueblo: p };
  if (enBarro(x, z)) return { tipo: 'barro' };
  if (enCamino(x, z, 2.6)) return { tipo: 'tierra' };
  return { tipo: 'campo' };
}

// ------------------------------------------------------------------ escena

const lienzo = $('lienzo');
const movil = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: !movil, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, movil ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const CIELO = new THREE.Color('#cfdde6');
scene.background = CIELO;
scene.fog = new THREE.Fog(CIELO, 260, LEJOS);
const camara = new THREE.PerspectiveCamera(64, 1, 0.3, LEJOS + 300);
scene.add(new THREE.HemisphereLight(0xdfeeff, 0x8a7a55, 1.25));
const sol = new THREE.DirectionalLight(0xfff2dc, 2.1);
sol.castShadow = true;
sol.shadow.mapSize.set(movil ? 1024 : 2048, movil ? 1024 : 2048);
Object.assign(sol.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 600 });
sol.shadow.bias = -0.0008;
scene.add(sol, sol.target);

// cielo: una cúpula con degradado que va con la cámara
{
  const g = new THREE.IcosahedronGeometry(LEJOS, 3), col = [], arriba = new THREE.Color('#6fa3d8');
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = lim(p.getY(i) / LEJOS, 0, 1) ** 0.6; const c = CIELO.clone().lerp(arriba, k); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  var cupula = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  cupula.renderOrder = -1;
  scene.add(cupula);
}

function texturaRuido(tam, base, var_, motas) {
  const c = document.createElement('canvas'); c.width = c.height = tam;
  const x = c.getContext('2d'), img = x.createImageData(tam, tam);
  for (let i = 0; i < tam * tam; i++) {
    let v = base + (Math.random() - 0.5) * var_;
    if (motas && Math.random() < motas) v -= 40 + Math.random() * 40;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = lim(v, 0, 255); img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const texAsfalto = texturaRuido(128, 225, 50, 0.02);
const texSuelo = texturaRuido(256, 230, 40, 0.06);

const MAT = {
  asfalto: new THREE.MeshLambertMaterial({ vertexColors: true, map: texAsfalto, side: THREE.DoubleSide }),
  lineas: new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  agua: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x0d2235 }),
  camino: new THREE.MeshLambertMaterial({ color: 0xb89a6a, map: texSuelo, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
  barro: new THREE.MeshLambertMaterial({ color: 0x5b4632, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 }),
  suelo: new THREE.MeshLambertMaterial({ vertexColors: true, map: texSuelo }),
};

// Mallas de tiras: posiciones relativas al centro de la pieza (precisión), colores por vértice y uv al mundo.
class Tiras {
  constructor(cx, cz) { this.cx = cx; this.cz = cz; this.p = []; this.c = []; this.uv = []; this.nm = []; this.ix = []; }
  quad(a, b, c, d, col) {
    const n0 = this.p.length / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uz * vy - uy * vz, ny = ux * vz - uz * vx, nz = uy * vx - ux * vy;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny < -0.5) { nx = -nx; ny = -ny; nz = -nz; }
    for (const q of [a, b, c, d]) {
      this.p.push(q[0] - this.cx, q[1], q[2] - this.cz); this.c.push(col[0], col[1], col[2]);
      this.uv.push(q[0] / 7, q[2] / 7); this.nm.push(nx, ny, nz);
    }
    this.ix.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
  }
  malla(mat) {
    if (!this.ix.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nm, 3));
    g.setIndex(this.ix);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.position.set(this.cx, 0, this.cz);
    return m;
  }
}
const C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const COL = { asfalto: C('#45474c'), autopista: C('#3d3f44'), arcen: C('#55575c'), blanco: C('#f1f0ea'), mediana: C('#6d7a42'),
  bionda: C('#a9afb5'), negro: C('#1c1c1c'), agua: C('#3f7fb3'), orilla: C('#6b553a') };

function normalEn(v, k) {
  const a = Math.max(0, k - 1), b = Math.min(v.x.length - 1, k + 1);
  const dx = v.x[b] - v.x[a], dz = v.z[b] - v.z[a], l = Math.hypot(dx, dz) || 1;
  return [-dz / l, dx / l];
}
function construirPieza(P) {
  const { v, a, b } = P, T = new Tiras(Math.round(P.cx), Math.round(P.cz)), L = new Tiras(T.cx, T.cz);
  const pt = (k, o, y) => { const [nx, nz] = normalEn(v, k); return [v.x[k] + nx * o, y, v.z[k] + nz * o]; };
  const tira = (M, k, o0, o1, y, col) => M.quad(pt(k, o0, y), pt(k, o1, y), pt(k + 1, o1, y), pt(k + 1, o0, y), col);
  if (P.tipo === 'rio') {
    for (let k = a; k < b; k++) { tira(T, k, -ORILLA, -RIO, 0.018, COL.orilla); tira(T, k, RIO, ORILLA, 0.018, COL.orilla); tira(T, k, -RIO, RIO, 0.03, COL.agua); }
    const g = new THREE.Group(), m = T.malla(MAT.agua); if (m) { m.receiveShadow = true; g.add(m); }
    return g;
  }
  const y = v.y, yl = y + 0.012, nac = v.tipo === 'nacional', asf = v.tipo === 'autopista' ? COL.autopista : COL.asfalto;
  for (let k = a; k < b; k++) {
    const n = v.n[k], W0 = n * CARRIL;
    if (nac) {
      tira(T, k, -(W0 + 1.2), W0 + 1.2, y, asf);
      tira(L, k, -W0 - 0.08, -W0 + 0.08, yl, COL.blanco); tira(L, k, W0 - 0.08, W0 + 0.08, yl, COL.blanco);
      if (n >= 2) { tira(L, k, -0.28, -0.12, yl, COL.blanco); tira(L, k, 0.12, 0.28, yl, COL.blanco); }
    } else {
      for (const s of [-1, 1]) {
        const i0 = s * (MED - 1), i1 = s * (MED + W0 + 2.5);
        tira(T, k, Math.min(i0, i1), Math.max(i0, i1), y, asf);
        const e0 = s * MED, e1 = s * (MED + W0);
        tira(L, k, e0 - 0.08, e0 + 0.08, yl, COL.blanco); tira(L, k, e1 - 0.08, e1 + 0.08, yl, COL.blanco);
      }
      tira(T, k, -(MED - 1), MED - 1, y - 0.01, COL.mediana);
      // bionda en el centro de la mediana
      const p0 = pt(k, 0, 0.45), p1 = pt(k + 1, 0, 0.45);
      T.quad(p0, [p0[0], 0.85, p0[2]], [p1[0], 0.85, p1[2]], p1, COL.bionda);
    }
    // discontinuas entre carriles (y en el centro de una nacional de un carril): 5 m de raya cada 14 m
    const sep = [];
    if (nac && n === 1) sep.push(0);
    for (let q = 1; q < n; q++) { const o = (nac ? 0 : MED) + q * CARRIL; sep.push(o, -o); }
    const s0 = v.s[k], s1 = v.s[k + 1], len = s1 - s0 || 1;
    for (let m0 = Math.floor(s0 / 14) * 14; m0 < s1; m0 += 14) {
      const t0 = lim((m0 - s0) / len, 0, 1), t1 = lim((m0 + 5 - s0) / len, 0, 1);
      if (t1 <= t0) continue;
      for (const o of sep) {
        const A = pt(k, o, yl), B = pt(k + 1, o, yl), [nx, nz] = normalEn(v, k);
        const P0 = [A[0] + (B[0] - A[0]) * t0, yl, A[2] + (B[2] - A[2]) * t0], P1 = [A[0] + (B[0] - A[0]) * t1, yl, A[2] + (B[2] - A[2]) * t1];
        L.quad([P0[0] - nx * 0.08, yl, P0[2] - nz * 0.08], [P0[0] + nx * 0.08, yl, P0[2] + nz * 0.08],
          [P1[0] + nx * 0.08, yl, P1[2] + nz * 0.08], [P1[0] - nx * 0.08, yl, P1[2] - nz * 0.08], COL.blanco);
      }
    }
    // hitos de arista cada 50 m a los dos lados
    for (let m0 = Math.ceil(s0 / 50) * 50; m0 < s1; m0 += 50) {
      const t = (m0 - s0) / len, out = medio(v.tipo, n) + 0.7, [nx, nz] = normalEn(v, k);
      for (const s of [-1, 1]) {
        const x = v.x[k] + (v.x[k + 1] - v.x[k]) * t + nx * out * s, z = v.z[k] + (v.z[k + 1] - v.z[k]) * t + nz * out * s;
        poste(L, x, z, 0.07, 1.0, COL.blanco); poste(L, x, z, 0.075, 0.3, COL.negro, 0.72);
      }
    }
  }
  const g = new THREE.Group();
  const m1 = T.malla(MAT.asfalto), m2 = L.malla(MAT.lineas);
  if (m1) { m1.receiveShadow = true; g.add(m1); }
  if (m2) g.add(m2);
  return g;
}
function poste(M, x, z, r, alto, col, y0 = 0) {
  const a = [x - r, z - r], b = [x + r, z - r], c = [x + r, z + r], d = [x - r, z + r], y1 = y0 + alto;
  for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) M.quad([p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], [q[0], y0, q[1]], col);
  M.quad([a[0], y1, a[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], [b[0], y1, b[1]], col);
}

// suelo: un tablero que te sigue a saltos de 80 m, con parcelas de colores (cereal, barbecho, dehesa…) por vértice
const SUELO = 4800, SEGS = 60, PASO = SUELO / SEGS;
const PARCELAS = ['#c9b56e', '#b9a160', '#a6a85c', '#94a052', '#8f7a52', '#c2a873', '#a99a63'].map((h) => new THREE.Color(h));
const suelo = (() => {
  const g = new THREE.PlaneGeometry(SUELO, SUELO, SEGS, SEGS); g.rotateX(-Math.PI / 2);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  texSuelo.repeat.set(SUELO / 40, SUELO / 40);
  const m = new THREE.Mesh(g, MAT.suelo); m.receiveShadow = true; m.userData.en = [NaN, NaN];
  scene.add(m);
  return m;
})();
function colorCampo(x, z, out) {
  const wx = x + 260 * ruido(x / 700, z / 700, 11), wz = z + 260 * ruido(x / 650, z / 650, 12);
  const c = PARCELAS[Math.floor(hash(Math.floor(wx / 240), Math.floor(wz / 190), 13) * PARCELAS.length)];
  const k = 0.92 + ruido(x / 60, z / 60, 14) * 0.16;
  out[0] = c.r * k; out[1] = c.g * k; out[2] = c.b * k;
  const p = puebloEn(x, z);
  if (p) { const f = 1 - Math.hypot(p.x - x, p.z - z) / p.r; if (f > 0) { const g = Math.min(1, f * 3); out[0] += (0.6 - out[0]) * g; out[1] += (0.58 - out[1]) * g; out[2] += (0.55 - out[2]) * g; } }
}
function moverSuelo(x, z) {
  const sx = Math.round(x / PASO) * PASO, sz = Math.round(z / PASO) * PASO;
  if (sx === suelo.userData.en[0] && sz === suelo.userData.en[1]) return;
  suelo.userData.en = [sx, sz]; suelo.position.set(sx, 0, sz);
  const p = suelo.geometry.attributes.position, c = suelo.geometry.attributes.color, o = [0, 0, 0];
  for (let i = 0; i < p.count; i++) { colorCampo(sx + p.getX(i), sz + p.getZ(i), o); c.setXYZ(i, o[0], o[1], o[2]); }
  c.needsUpdate = true;
}

// instancias: árboles, casas, charcos
function instancias(geo, mat, max, sombra = true) {
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.count = 0; m.castShadow = sombra; m.receiveShadow = true; m.frustumCulled = false;
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  scene.add(m);
  return m;
}
const tronco = instancias(new THREE.CylinderGeometry(0.22, 0.32, 2.2, 5).translate(0, 1.1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), 9000);
const copa = instancias(new THREE.IcosahedronGeometry(2.6, 0).scale(1.25, 0.8, 1.25).translate(0, 3.6, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), 9000);
const paredes = instancias(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), 16000);
const tejados = instancias(new THREE.ConeGeometry(0.75, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), 16000);
const charcos = instancias(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), MAT.barro, 1200, false);
let mallaCaminos = null;
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), CC = new THREE.Color();
const PAREDES = ['#efe9dc', '#f3efe6', '#e8dcc4', '#d9c3a0', '#e6e1d8', '#c98f6a'].map((h) => new THREE.Color(h));
let trozoActual = '';
function rellenarTrozos(x, z) {
  const i0 = Math.floor(x / TROZO), j0 = Math.floor(z / TROZO), k = `${i0},${j0}`;
  if (k === trozoActual) return;
  trozoActual = k;
  let nt = 0, nc = 0, nb = 0;
  const caminos = new Tiras(i0 * TROZO, j0 * TROZO);
  for (let dj = -RADIO_TROZOS; dj <= RADIO_TROZOS; dj++) for (let di = -RADIO_TROZOS; di <= RADIO_TROZOS; di++) {
    const t = trozo(i0 + di, j0 + dj);
    for (const [ax, az, s, r] of t.arboles) {
      if (nt >= 9000) break;
      M4.compose(V3.set(ax, 0, az), Q.setFromAxisAngle(V3.clone().set(0, 1, 0), r * 6.28), S3.set(s, s * (0.85 + r * 0.3), s));
      tronco.setMatrixAt(nt, M4); copa.setMatrixAt(nt, M4);
      tronco.setColorAt(nt, CC.set('#5a4532')); copa.setColorAt(nt, CC.setHSL(0.22 + r * 0.06, 0.35, 0.22 + r * 0.08));
      nt++;
    }
    for (const [cx, cz, hx, hz, alto, r] of t.casas) {
      if (nc >= 16000) break;
      M4.compose(V3.set(cx, 0, cz), Q.identity(), S3.set(hx * 2, alto, hz * 2));
      paredes.setMatrixAt(nc, M4); paredes.setColorAt(nc, PAREDES[Math.floor(r * PAREDES.length)]);
      const tejado = alto < 13 ? 1 : 0;
      M4.compose(V3.set(cx, alto, cz), Q.identity(), S3.set(hx * 2.05 * tejado, 2.4 * tejado + 0.001, hz * 2.05 * tejado));
      tejados.setMatrixAt(nc, M4); tejados.setColorAt(nc, CC.setHSL(0.03 + r * 0.02, 0.55, 0.38 + r * 0.08));
      nc++;
    }
    for (const [bx, bz, r] of t.barro) {
      if (nb >= 1200) break;
      M4.compose(V3.set(bx, 0.025, bz), Q.identity(), S3.set(r, 1, r * 0.8));
      charcos.setMatrixAt(nb, M4); charcos.setColorAt(nb, CC.set('#ffffff')); nb++;
    }
    for (const c of t.caminos) for (let q = 0; q < c.length - 1; q++) {
      const [ax, az] = c[q], [bx, bz] = c[q + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l * 2.6, nz = dx / l * 2.6;
      caminos.quad([ax - nx, 0.015, az - nz], [ax + nx, 0.015, az + nz], [bx + nx, 0.015, bz + nz], [bx - nx, 0.015, bz - nz], [1, 1, 1]);
    }
  }
  for (const m of [tronco, copa]) { m.count = nt; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  for (const m of [paredes, tejados]) { m.count = nc; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  charcos.count = nb; charcos.instanceMatrix.needsUpdate = true; charcos.instanceColor.needsUpdate = true;
  if (mallaCaminos) { scene.remove(mallaCaminos); mallaCaminos.geometry.dispose(); }
  mallaCaminos = caminos.malla(MAT.camino);
  if (mallaCaminos) { mallaCaminos.receiveShadow = true; scene.add(mallaCaminos); }
}

// piezas de carretera y río: se montan cerca y se desmontan lejos (dos por fotograma, para no dar tirones)
function actualizarPiezas(x, z, todas) {
  let hechas = 0;
  for (const P of W.piezas) {
    const d = Math.hypot(P.cx - x, P.cz - z) - P.r;
    if (!P.malla && d < CARGA && (todas || hechas < 3)) { P.malla = construirPieza(P); scene.add(P.malla); hechas++; }
    else if (P.malla && d > DESCARGA) {
      scene.remove(P.malla); P.malla.traverse((o) => o.geometry && o.geometry.dispose()); P.malla = null;
    }
  }
}

// carteles con texto (nombres de pueblo, sitios)
function cartelTexto(texto, { fondo = '#14121acc', color = '#ffffff', alto = 64, borde = null } = {}) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = `bold ${alto * 0.62}px Arial, Helvetica, sans-serif`;
  const w = Math.ceil(x.measureText(texto).width + alto * 0.6);
  c.width = w; c.height = alto;
  x.fillStyle = fondo; x.fillRect(0, 0, w, alto);
  if (borde) { x.strokeStyle = borde; x.lineWidth = alto * 0.08; x.strokeRect(alto * 0.06, alto * 0.06, w - alto * 0.12, alto - alto * 0.12); }
  x.font = `bold ${alto * 0.62}px Arial, Helvetica, sans-serif`; x.fillStyle = color; x.textBaseline = 'middle'; x.textAlign = 'center';
  x.fillText(texto, w / 2, alto / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false }));
  s.userData.aspecto = w / alto;
  return s;
}

// ------------------------------------------------------------------ la furgo y los coches

const matCaja = (c) => new THREE.MeshLambertMaterial({ color: c });
function caja(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; return m; }
const GEO_RUEDA = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 12).rotateX(Math.PI / 2);
const MAT_RUEDA = matCaja(0x1b1b1f), MAT_LLANTA = matCaja(0xcfcfcf), MAT_CRISTAL = new THREE.MeshLambertMaterial({ color: 0x1d2a38, emissive: 0x0a1520 });
function rueda() {
  const g = new THREE.Group(), r = new THREE.Mesh(GEO_RUEDA, MAT_RUEDA); r.castShadow = true;
  const l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 8).rotateX(Math.PI / 2), MAT_LLANTA);
  g.add(r, l); return g;
}
// La furgo (MicelliA): roja con el techo crema y el arcoíris; mirando a +X.
function hacerFurgo() {
  const g = new THREE.Group(), cuerpo = new THREE.Group();
  const rojo = matCaja(0xd8312a), crema = matCaja(0xf2ead8);
  cuerpo.add(caja(4.8, 1.15, 1.95, rojo, 0, 0.98, 0));
  cuerpo.add(caja(4.4, 0.85, 1.9, crema, -0.15, 1.98, 0));
  cuerpo.add(caja(0.08, 0.6, 1.7, MAT_CRISTAL, 2.06, 1.98, 0));                 // parabrisas
  cuerpo.add(caja(2.6, 0.5, 1.94, MAT_CRISTAL, -0.4, 2.02, 0));                 // ventanillas
  cuerpo.add(caja(0.08, 0.5, 1.5, MAT_CRISTAL, -2.37, 2.02, 0));                // luna trasera
  cuerpo.add(caja(0.1, 0.24, 0.5, matCaja(0x222222), -2.42, 0.62, 0));           // matrícula (sin texto)
  ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'].forEach((c, i) => {
    cuerpo.add(caja(3.6, 0.04, 0.22, matCaja(c), -0.3, 2.42, -0.55 + i * 0.22));            // arcoíris del techo
    cuerpo.add(caja(4.82, 0.06, 1.97, matCaja(c), 0, 1.34 - i * 0.065, 0));                 // y la raya del lateral
  });
  cuerpo.add(caja(0.06, 0.22, 0.4, new THREE.MeshBasicMaterial({ color: 0xfff6cf }), 2.41, 0.95, -0.65));
  cuerpo.add(caja(0.06, 0.22, 0.4, new THREE.MeshBasicMaterial({ color: 0xfff6cf }), 2.41, 0.95, 0.65));
  const frenoL = caja(0.06, 0.25, 0.3, new THREE.MeshBasicMaterial({ color: 0x7a1010 }), -2.41, 1.0, -0.72);
  const frenoR = caja(0.06, 0.25, 0.3, frenoL.material, -2.41, 1.0, 0.72);
  cuerpo.add(frenoL, frenoR);
  g.add(cuerpo);
  const ruedas = [];
  for (const [x, z] of [[1.55, -0.9], [1.55, 0.9], [-1.5, -0.9], [-1.5, 0.9]]) {
    const piv = new THREE.Group(); piv.position.set(x, 0.38, z);
    const r = rueda(); piv.add(r); g.add(piv); ruedas.push({ piv, r });
  }
  g.userData = { cuerpo, ruedas, freno: frenoL.material };
  return g;
}
const COLORES_COCHE = [0xe8e8e8, 0x2b2d33, 0x8c939c, 0x1e4f9c, 0xb71c1c, 0x2e6b3a, 0xd6c29a, 0x5a2d82];
function hacerCoche(i) {
  const g = new THREE.Group(), mat = matCaja(COLORES_COCHE[i % COLORES_COCHE.length]);
  const furgon = i % 7 === 3;
  g.add(caja(furgon ? 5.6 : 4.3, furgon ? 1.6 : 0.8, 1.8, furgon ? matCaja(0xf0f0f0) : mat, 0, furgon ? 1.25 : 0.75, 0));
  if (!furgon) g.add(caja(2.2, 0.6, 1.66, MAT_CRISTAL, -0.2, 1.42, 0));
  else g.add(caja(1.2, 1.2, 1.8, mat, 2.6, 1.05, 0));
  for (const [x, z] of [[1.35, -0.82], [1.35, 0.82], [-1.35, -0.82], [-1.35, 0.82]]) { const r = rueda(); r.position.set(x * (furgon ? 1.3 : 1), 0.38, z); g.add(r); }
  return g;
}

const furgo = hacerFurgo();
scene.add(furgo);
const coche = { x: 0, z: 0, a: 0, vx: 0, vz: 0, giro: 0, yaw: 0, sup: 'autovia', atascado: 0, salir: 0, ultimoPedal: null, cambioT: 0,
  y: 0, cabeceo: 0, balanceo: 0, ruedaGiro: 0, golpeT: 0, puntos: 0, derrape: 0, derrapeT: 0, mult: 1, total: 0 };

// ------------------------------------------------------------------ tráfico

const trafico = [];
function soltarCoche(c) {
  // en una carretera a 300–1500 m de la furgo
  for (let intento = 0; intento < 30; intento++) {
    const ang = Math.random() * Math.PI * 2, d = 300 + Math.random() * 1200;
    const x = coche.x + Math.cos(ang) * d, z = coche.z + Math.sin(ang) * d;
    const r = carreteraCerca(x, z, 200);
    if (!r) continue;
    c.v = r.v; c.k = r.k; c.t = r.t; c.dir = Math.random() < 0.5 ? 1 : -1;
    c.carril = Math.floor(Math.random() * r.v.n[r.k]);
    c.vmax = VMAX * (SUP[r.v.tipo] || SUP.nacional).vel * (0.62 + Math.random() * 0.3);
    c.vel = c.vmax; c.parado = 0; c.malla.visible = true;
    return true;
  }
  c.malla.visible = false; c.v = null;
  return false;
}
function posTrafico(c) {
  const v = c.v, k = c.k, t = c.t;
  const x = v.x[k] + (v.x[k + 1] - v.x[k]) * t, z = v.z[k] + (v.z[k + 1] - v.z[k]) * t;
  const dx = v.x[k + 1] - v.x[k], dz = v.z[k + 1] - v.z[k], l = Math.hypot(dx, dz) || 1;
  const off = ((v.tipo === 'nacional' ? 0 : MED) + (v.n[k] - 1 - Math.min(c.carril, v.n[k] - 1) + 0.5) * CARRIL) * c.dir;
  return { x: x - dz / l * off, z: z + dx / l * off, a: Math.atan2(dz * c.dir, dx * c.dir) };
}
function moverTrafico(dt) {
  for (const c of trafico) {
    if (!c.v || Math.hypot(c.x - coche.x, c.z - coche.z) > 1900) { soltarCoche(c); if (!c.v) continue; Object.assign(c, posTrafico(c)); }
    if (c.parado > 0) { c.parado -= dt; c.vel *= Math.exp(-3 * dt); }
    else {
      // frena si tiene a alguien delante en su carril (la furgo u otro coche)
      let objetivo = c.vmax;
      const fx = Math.cos(c.a), fz = Math.sin(c.a);
      const delante = (ox, oz, ov) => {
        const dx = ox - c.x, dz = oz - c.z, ad = dx * fx + dz * fz, lat = Math.abs(-dx * fz + dz * fx);
        if (ad > 0 && ad < 40 && lat < 2.2) objetivo = Math.min(objetivo, Math.max(0, ov + (ad - 12) * 0.6));
      };
      delante(coche.x, coche.z, Math.hypot(coche.vx, coche.vz));
      for (const o of trafico) if (o !== c && o.v) delante(o.x, o.z, o.vel);
      c.vel += lim(objetivo - c.vel, -9 * dt, 3 * dt);
    }
    // avanzar por la línea
    const v = c.v;
    let paso = c.vel * dt * c.dir;
    while (paso !== 0) {
      const len = (v.s[c.k + 1] - v.s[c.k]) || 1, t = c.t + paso / len;
      if (t > 1) { paso -= (1 - c.t) * len; c.k++; c.t = 0; if (c.k >= v.x.length - 1) { c.v = null; break; } }
      else if (t < 0) { paso += c.t * len; c.k--; c.t = 1; if (c.k < 0) { c.v = null; break; } }
      else { c.t = t; paso = 0; }
    }
    if (!c.v) { c.malla.visible = false; continue; }
    const p = posTrafico(c);
    c.x = p.x; c.z = p.z;
    c.a += Math.atan2(Math.sin(p.a - c.a), Math.cos(p.a - c.a)) * Math.min(1, dt * 6);
    c.malla.position.set(c.x, 0, c.z); c.malla.rotation.y = -c.a;
  }
}

// ------------------------------------------------------------------ entradas: teclado, mando y dedos

const tecla = {}, dedo = {};
const MAPA_TECLAS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'freno', KeyS: 'freno', ArrowLeft: 'izq', KeyA: 'izq', ArrowRight: 'der', KeyD: 'der', Space: 'mano' };
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const n = MAPA_TECLAS[e.code];
  if (n && jugando) { tecla[n] = true; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'KeyC') cambiarCamara();
  if (e.code === 'KeyR') volverACarretera();
  if (e.code === 'KeyM') alternarSonido();
  if (e.code === 'Escape' && jugando) abrirMenu();
});
addEventListener('keyup', (e) => { const n = MAPA_TECLAS[e.code]; if (n) tecla[n] = false; });
addEventListener('blur', () => { for (const k in tecla) tecla[k] = false; });
document.querySelectorAll('.tactil [data-t]').forEach((b) => {
  const n = b.dataset.t;
  const on = (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); dedo[n] = true; b.classList.add('pulsado'); iniciarSonido(); };
  const off = () => { dedo[n] = false; b.classList.remove('pulsado'); };
  b.addEventListener('pointerdown', on);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, off);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
});
let mandoAntes = {};
function leerEntrada() {
  let gas = tecla.gas || dedo.gas ? 1 : 0, freno = tecla.freno || dedo.freno ? 1 : 0, giro = (tecla.der || dedo.der ? 1 : 0) - (tecla.izq || dedo.izq ? 1 : 0);
  let mano = !!(tecla.mano || dedo.mano), analogico = false;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p) continue;
    const b = (i) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
    const eje = p.axes[0] || 0;
    if (Math.abs(eje) > 0.12) { giro = eje; analogico = true; }
    gas = Math.max(gas, b(7), b(12) ? 1 : 0); freno = Math.max(freno, b(6), b(13) ? 1 : 0);
    if (b(14)) giro = -1; if (b(15)) giro = 1;
    mano = mano || b(0) > 0.5 || b(5) > 0.5;
    const ahora = { cam: b(3) > 0.5, carretera: b(2) > 0.5, menu: b(9) > 0.5 };
    if (ahora.cam && !mandoAntes.cam) cambiarCamara();
    if (ahora.carretera && !mandoAntes.carretera) volverACarretera();
    if (ahora.menu && !mandoAntes.menu && jugando) abrirMenu();
    mandoAntes = ahora;
    if (gas || freno) iniciarSonido();
    break;
  }
  return { gas, freno, giro, mano, analogico };
}

// ------------------------------------------------------------------ física arcade

function fisica(dt, ent) {
  const s = superficie(coche.x, coche.z), sup = SUP[s.tipo];
  coche.sup = s.tipo; coche.via = s.via ? s.via.v : coche.via && s.tipo === 'calle' ? coche.via : null; coche.aqui = s;
  const fx = Math.cos(coche.a), fz = Math.sin(coche.a), rx = -fz, rz = fx;
  let vF = coche.vx * fx + coche.vz * fz, vR = coche.vx * rx + coche.vz * rz;
  const vmax = VMAX * sup.vel, antes = vF;
  // volante: con teclas se va girando poco a poco; con stick, directo
  if (ent.analogico) coche.giro = ent.giro;
  else if (ent.giro) coche.giro = lim(coche.giro + ent.giro * dt * 3.2, -1, 1);
  else coche.giro -= Math.sign(coche.giro) * Math.min(Math.abs(coche.giro), dt * 5);
  // atascado en el barro: el acelerador patina; balancear (gas ↔ marcha atrás) saca la furgo antes
  if (coche.atascado) {
    const pedal = ent.gas ? 'gas' : ent.freno ? 'freno' : null;
    if (pedal) {
      coche.salir += dt * 0.22;
      if (coche.ultimoPedal && pedal !== coche.ultimoPedal && coche.cambioT < 0.9) coche.salir += 0.2;
      if (pedal !== coche.ultimoPedal) { coche.cambioT = 0; coche.ultimoPedal = pedal; }
      emitir(coche.x - fx * 1.5, coche.z - fz * 1.5, sup.polvo || [0.35, 0.27, 0.19], 2, 4);
    }
    coche.cambioT += dt;
    vF = 0; vR = 0;
    if (coche.salir >= 1) {
      coche.atascado = 0; coche.salir = 0; vF = pedal === 'freno' ? -5 : 7;
      avisar('¡Fuera! La furgo sale del barro', 1800);
    }
  } else {
    if (ent.gas) {
      if (vF < -0.5) vF += 16 * dt * ent.gas;                                         // frenar la marcha atrás
      else vF += ent.gas * 8.5 * lim(1 - vF / vmax, -0.5, 1) * (sup.atasca ? 0.3 : 0.55 + sup.agarre * 0.45) * dt;
    }
    if (ent.freno) {
      if (vF > 0.5) vF -= 15 * ent.freno * dt;
      else vF = Math.max(-8, vF - 5 * ent.freno * dt);
    }
    if (vF > vmax) vF -= (vF - vmax) * sup.frena * dt;                                // entras rápido a algo más lento
    vF -= vF * (0.03 + sup.rodar) * dt;
    if (!ent.gas && !ent.freno && Math.abs(vF) < 0.3) vF = 0;
    // agarre lateral: con freno de mano, casi nada (derrape)
    const agarre = sup.agarre * (ent.mano ? 0.55 : 6.5);
    vR *= Math.exp(-agarre * dt);
    if (ent.mano) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 3.5 * dt);
    // el barro te va tragando si vas despacio o patinas; si lo cruzas con impulso, pasas
    if (sup.atasca) {
      const lento = Math.abs(vF) < 5.5;
      coche.hundir = Math.max(0, (coche.hundir || 0) + dt * (lento ? 0.75 : -0.5) + (lento && (ent.gas || ent.freno) ? dt * 0.5 : 0));
      if (coche.hundir >= 1) { coche.atascado = 1; coche.hundir = 0; coche.salir = 0; coche.ultimoPedal = null; avisar('🟫 ¡Atascado en el barro! Alterna acelerar y marcha atrás para balancearte', 3500); }
    } else coche.hundir = Math.max(0, (coche.hundir || 0) - dt);
  }
  // giro: responde a la intención (arcade); poco giro parado, menos a toda velocidad; en derrape, más
  const v = Math.abs(vF), derrapando = ent.mano || Math.abs(vR) > 3;
  const giroMax = 1.75 * Math.min(1, v / 4) / (1 + v / 26) * (derrapando ? 1.45 : 1);
  const objetivo = coche.giro * giroMax * Math.sign(vF || 1);
  coche.yaw += (objetivo - coche.yaw) * Math.min(1, dt * 7);
  coche.a += coche.yaw * dt;
  const nfx = Math.cos(coche.a), nfz = Math.sin(coche.a);
  coche.vx = nfx * vF + -nfz * vR; coche.vz = nfz * vF + nfx * vR;
  // el impulso que sobra al girar con poco agarre se queda de lado (por eso derrapa)
  if (derrapando) { const keep = Math.exp(-sup.agarre * 1.2 * dt); coche.vx = coche.vx * (1 - keep) + (fx * vF + rx * vR) * keep; coche.vz = coche.vz * (1 - keep) + (fz * vF + rz * vR) * keep; }
  const ax = coche.x, az = coche.z;
  coche.x += coche.vx * dt; coche.z += coche.vz * dt;
  chocar(ax, az);
  // aspecto: balanceo en curva, cabeceo al acelerar o frenar, botes fuera del asfalto
  coche.balanceo += (lim(-coche.yaw * v * 0.012, -0.09, 0.09) - coche.balanceo) * Math.min(1, dt * 5);
  coche.cabeceo += (lim((vF - antes) / dt * 0.006, -0.06, 0.05) - coche.cabeceo) * Math.min(1, dt * 6);
  coche.y = sup.bache ? (ruido(coche.x / 3, coche.z / 3, 21) - 0.5) * 0.18 * sup.bache * Math.min(1, v / 8) : 0;
  coche.ruedaGiro += vF * dt / 0.38;
  // polvo, humo y rodadas
  const lateral = Math.abs(vR);
  if (sup.polvo && v > 4) emitir(coche.x - nfx * 2.4, coche.z - nfz * 2.4, sup.polvo, v / 12, 2 + v * 0.1);
  if (!sup.polvo && lateral > 3.2 && v > 6) { emitir(coche.x - nfx * 2.2, coche.z - nfz * 2.2, [0.85, 0.85, 0.85], lateral / 10, 3); rodada(true); }
  else if (!sup.polvo && ent.freno && vF > 12) rodada(true);
  else rodada(false);
  puntuar(dt, lateral, v);
  return { vF, vR };
}

// derrapes: puntos mientras vas de lado; un golpe los pierde
function puntuar(dt, lateral, v) {
  if (lateral > 3 && v > 9) {
    coche.derrape += lateral * dt * 12 * coche.mult; coche.derrapeT = 0.7;
    coche.mult = Math.min(5, 1 + Math.floor(coche.derrape / 600));
  } else if (coche.derrape > 0) {
    coche.derrapeT -= dt;
    if (coche.derrapeT <= 0) {
      coche.total += Math.round(coche.derrape);
      if (coche.derrape > 120) avisar(`Derrape: +${Math.round(coche.derrape).toLocaleString('es-ES')} · total ${coche.total.toLocaleString('es-ES')}`, 2200);
      coche.derrape = 0; coche.mult = 1;
    }
  }
}

// choques: árboles, casas, gasolineras, coches y la bionda de la mediana
function chocar(ax, az) {
  let golpe = 0;
  const empujar = (nx, nz, pen) => {
    coche.x += nx * pen; coche.z += nz * pen;
    const vn = coche.vx * nx + coche.vz * nz;
    if (vn < 0) { coche.vx -= vn * nx * 1.35; coche.vz -= vn * nz * 1.35; golpe = Math.max(golpe, -vn); }
  };
  const R = 1.4;
  for (const t of vecinos(coche.x, coche.z)) {
    for (const [x, z, s] of t.arboles) {
      const dx = coche.x - x, dz = coche.z - z;
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
      const d = Math.hypot(dx, dz), r = R + 0.4 * s;
      if (d < r && d > 0.01) empujar(dx / d, dz / d, r - d);
    }
    for (const [x, z, hx, hz] of t.casas) {
      const dx = coche.x - x, dz = coche.z - z, px = hx + R - Math.abs(dx), pz = hz + R - Math.abs(dz);
      if (px > 0 && pz > 0) { if (px < pz) empujar(Math.sign(dx), 0, px); else empujar(0, Math.sign(dz), pz); }
    }
  }
  for (const g of W.gas) {
    if (Math.abs(g.x - coche.x) > 30 || Math.abs(g.z - coche.z) > 30) continue;
    for (const [x, z, r] of g.solidos) { const dx = coche.x - x, dz = coche.z - z, d = Math.hypot(dx, dz); if (d < r + R && d > 0.01) empujar(dx / d, dz / d, r + R - d); }
  }
  for (const c of trafico) {
    if (!c.v) continue;
    const dx = coche.x - c.x, dz = coche.z - c.z, d = Math.hypot(dx, dz);
    if (d < 3.0 && d > 0.01) {
      const rel = Math.hypot(coche.vx - Math.cos(c.a) * c.vel, coche.vz - Math.sin(c.a) * c.vel);
      empujar(dx / d, dz / d, 3.0 - d); golpe = Math.max(golpe, rel * 0.6);
      if (rel > 4) { c.parado = 3 + Math.random() * 2; c.vel *= 0.4; }
    }
  }
  // bionda: no se cruza la mediana de una autovía por el centro
  const a = carreteraEn(ax, az), b = carreteraEn(coche.x, coche.z);
  if (a && b && a.v === b.v && a.v.tipo !== 'nacional' && Math.abs(a.d) < MED && Math.sign(a.d) !== Math.sign(b.d) && Math.abs(b.d) < MED) {
    const [nx, nz] = normalEn(a.v, a.k), s = Math.sign(a.d) || 1;
    coche.x = ax; coche.z = az; empujar(nx * s, nz * s, 0.05);
  }
  if (golpe > 2.5) {
    coche.golpeT = Math.min(0.6, golpe / 20);
    if (coche.derrape > 0) { avisar('💥 Golpe: adiós al derrape', 1500); coche.derrape = 0; coche.mult = 1; }
    sonarGolpe(golpe);
  }
}

// ------------------------------------------------------------------ partículas y rodadas

const NP = 500;
const polvo = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NP * 3).fill(-9999), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(NP * 3), 3).setUsage(THREE.DynamicDrawUsage));
  // cada mota, un círculo difuminado (si no, el polvo sale en cuadrados)
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }));
  p.frustumCulled = false; scene.add(p);
  return { p, vida: new Float32Array(NP), v: new Float32Array(NP * 3), i: 0 };
})();
function emitir(x, z, col, cuanto, vel) {
  const n = Math.min(4, Math.floor(cuanto) + (Math.random() < cuanto % 1 ? 1 : 0));
  const pos = polvo.p.geometry.attributes.position, c = polvo.p.geometry.attributes.color;
  for (let k = 0; k < n; k++) {
    const i = polvo.i = (polvo.i + 1) % NP;
    pos.setXYZ(i, x + (Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 0.4, z + (Math.random() - 0.5) * 1.6);
    c.setXYZ(i, col[0], col[1], col[2]);
    polvo.v[i * 3] = (Math.random() - 0.5) * vel * 0.4; polvo.v[i * 3 + 1] = 0.6 + Math.random() * vel * 0.25; polvo.v[i * 3 + 2] = (Math.random() - 0.5) * vel * 0.4;
    polvo.vida[i] = 1.2 + Math.random();
  }
}
function moverPolvo(dt) {
  const pos = polvo.p.geometry.attributes.position;
  for (let i = 0; i < NP; i++) {
    if (polvo.vida[i] <= 0) continue;
    polvo.vida[i] -= dt;
    if (polvo.vida[i] <= 0) { pos.setY(i, -9999); continue; }
    pos.setXYZ(i, pos.getX(i) + polvo.v[i * 3] * dt, pos.getY(i) + polvo.v[i * 3 + 1] * dt, pos.getZ(i) + polvo.v[i * 3 + 2] * dt);
    polvo.v[i * 3 + 1] *= 0.97;
  }
  pos.needsUpdate = true; polvo.p.geometry.attributes.color.needsUpdate = true;
}
const NR = 360;
const rodadas = (() => {
  const g = new THREE.BufferGeometry(), ix = [];
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NR * 4 * 3).fill(-9999), 3).setUsage(THREE.DynamicDrawUsage));
  for (let q = 0; q < NR; q++) ix.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
  g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x151515, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  m.frustumCulled = false; scene.add(m);
  return { m, i: 0, antes: null };
})();
function rodada(si) {
  if (!si) { rodadas.antes = null; return; }
  const fx = Math.cos(coche.a), fz = Math.sin(coche.a), rx = -fz, rz = fx;
  const ruedas = [-1, 1].map((s) => [coche.x - fx * 1.5 + rx * 0.9 * s, coche.z - fz * 1.5 + rz * 0.9 * s]);
  if (rodadas.antes && Math.hypot(ruedas[0][0] - rodadas.antes[0][0], ruedas[0][1] - rodadas.antes[0][1]) < 0.6) return;
  if (rodadas.antes) {
    const pos = rodadas.m.geometry.attributes.position, y = 0.11;
    for (let w = 0; w < 2; w++) {
      const [ax, az] = rodadas.antes[w], [bx, bz] = ruedas[w], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l * 0.13, nz = dx / l * 0.13;
      const q = rodadas.i = (rodadas.i + 1) % NR;
      pos.setXYZ(q * 4, ax - nx, y, az - nz); pos.setXYZ(q * 4 + 1, ax + nx, y, az + nz); pos.setXYZ(q * 4 + 2, bx + nx, y, bz + nz); pos.setXYZ(q * 4 + 3, bx - nx, y, bz - nz);
    }
    pos.needsUpdate = true;
  }
  rodadas.antes = ruedas;
}

// ------------------------------------------------------------------ sonido (motor y derrape), con Web Audio

let audio = null, sonido = false;
function iniciarSonido() {
  if (audio || !sonido) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC(), salida = ctx.createGain(); salida.gain.value = 0.5; salida.connect(ctx.destination);
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), filtro = ctx.createBiquadFilter(), g = ctx.createGain();
  o1.type = 'sawtooth'; o2.type = 'square'; filtro.type = 'lowpass'; filtro.frequency.value = 600; g.gain.value = 0.08;
  o1.connect(filtro); o2.connect(filtro); filtro.connect(g); g.connect(salida); o1.start(); o2.start();
  const ruidoB = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = ruidoB.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const r = ctx.createBufferSource(); r.buffer = ruidoB; r.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 3;
  const gr = ctx.createGain(); gr.gain.value = 0; r.connect(bp); bp.connect(gr); gr.connect(salida); r.start();
  audio = { ctx, o1, o2, g, gr, filtro, salida };
}
function alternarSonido() {
  sonido = !sonido;
  $('b-sonido').textContent = sonido ? '🔊' : '🔇';
  if (sonido) iniciarSonido();
  if (audio) audio.salida.gain.value = sonido ? 0.5 : 0;
}
function sonar(vF, vR, gas) {
  if (!audio || !sonido) return;
  const kmh = Math.abs(vF) * KMH, cortes = [0, 30, 60, 90, 120, 160];
  let m = 0; while (m < cortes.length - 2 && kmh > cortes[m + 1]) m++;
  const rpm = (kmh - cortes[m]) / (cortes[m + 1] - cortes[m]);
  const f = 48 + rpm * 85 + m * 6 + (gas ? 8 : 0), t = audio.ctx.currentTime;
  audio.o1.frequency.setTargetAtTime(f, t, 0.05); audio.o2.frequency.setTargetAtTime(f / 2, t, 0.05);
  audio.filtro.frequency.setTargetAtTime(400 + rpm * 900 + (gas ? 400 : 0), t, 0.08);
  audio.gr.gain.setTargetAtTime(SUP[coche.sup].polvo ? 0 : lim((Math.abs(vR) - 2.5) / 10, 0, 0.18), t, 0.05);
}
function sonarGolpe(f) {
  if (!audio || !sonido) return;
  const t = audio.ctx.currentTime, o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.25);
  g.gain.setValueAtTime(Math.min(0.5, f / 30), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g); g.connect(audio.salida); o.start(t); o.stop(t + 0.32);
}

// ------------------------------------------------------------------ cámara

const CAMARAS = [{ nombre: 'detrás', dist: 8, alto: 2.9, mira: 1.3 }, { nombre: 'lejos', dist: 14, alto: 5.2, mira: 1.0 }, { nombre: 'capó', dist: -0.6, alto: 1.9, mira: 1.7 }];
let camIdx = 0, camDir = 0;
function cambiarCamara() { camIdx = (camIdx + 1) % CAMARAS.length; avisar(`🎥 Cámara: ${CAMARAS[camIdx].nombre}`, 1200); }
function moverCamara(dt, primera) {
  const C0 = CAMARAS[camIdx], v = Math.hypot(coche.vx, coche.vz);
  // mira entre hacia dónde apunta la furgo y hacia dónde va (así se ve el derrape)
  const dirVel = Math.atan2(coche.vz, coche.vx), mezcla = lim(v / 15, 0, 0.45);
  let objetivo = coche.a + Math.atan2(Math.sin(dirVel - coche.a), Math.cos(dirVel - coche.a)) * (Math.cos(dirVel - coche.a) > 0 ? mezcla : 0);
  if (primera) camDir = objetivo;
  camDir += Math.atan2(Math.sin(objetivo - camDir), Math.cos(objetivo - camDir)) * Math.min(1, dt * (camIdx === 2 ? 12 : 4.5));
  const fx = Math.cos(camDir), fz = Math.sin(camDir), d = C0.dist + v * 0.04 * (camIdx === 2 ? 0 : 1);
  const tx = coche.x - fx * d, tz = coche.z - fz * d, ty = C0.alto + coche.y;
  const k = primera ? 1 : Math.min(1, dt * (camIdx === 2 ? 30 : 9));
  camara.position.x += (tx - camara.position.x) * k; camara.position.z += (tz - camara.position.z) * k; camara.position.y += (ty - camara.position.y) * k;
  if (coche.golpeT > 0) { camara.position.x += (Math.random() - 0.5) * coche.golpeT; camara.position.y += (Math.random() - 0.5) * coche.golpeT; coche.golpeT = Math.max(0, coche.golpeT - dt); }
  const mira = camIdx === 2 ? 25 : 6;
  camara.lookAt(coche.x + fx * mira, C0.mira + coche.y, coche.z + fz * mira);
  camara.fov += (64 + lim(v / VMAX, 0, 1.1) * 16 - camara.fov) * Math.min(1, dt * 3);
  camara.updateProjectionMatrix();
  furgo.visible = camIdx !== 2;
}

// ------------------------------------------------------------------ gasolineras, campamentos WTF y sitios

const GEO_CAJA = new THREE.BoxGeometry(1, 1, 1);
function ponerCaja(g, mat, w, h, d, x, y, z) { const m = new THREE.Mesh(GEO_CAJA, mat); m.scale.set(w, h, d); m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; }
const MAT_G = { techo: matCaja(0xf4f4f0), banda: matCaja(0x2e7d32), pilar: matCaja(0xb0b4b8), surtidor: matCaja(0xe8e8e8), tienda: matCaja(0xe9e1cf),
  cristal: MAT_CRISTAL, losa: matCaja(0x8e9094), lona: matCaja(0x3f8f3f), madera: matCaja(0x8a6a44), poste: matCaja(0xdddddd) };
function montarGasolinera(g) {
  const c = carreteraCerca(g.x, g.z, 120);
  let ang = 0;
  if (c) {
    const v = c.v, dx = v.x[c.k + 1] - v.x[c.k], dz = v.z[c.k + 1] - v.z[c.k];
    ang = Math.atan2(dz, dx);
    // que la marquesina no pise la calzada: se aparta hacia su lado
    const falta = c.m + 14 - Math.abs(c.d);
    if (falta > 0) { const [nx, nz] = normalEn(v, c.k), s = Math.sign(c.d) || 1; g.x += nx * s * falta; g.z += nz * s * falta; }
  }
  const G = new THREE.Group(); G.position.set(g.x, 0, g.z); G.rotation.y = -ang;
  ponerCaja(G, MAT_G.losa, 34, 0.04, 24, 0, 0, 0);
  ponerCaja(G, MAT_G.techo, 20, 0.7, 12, 0, 5, 0); ponerCaja(G, MAT_G.banda, 20.1, 0.25, 12.1, 0, 5.15, 0);
  for (const [x, z] of [[-7, -3.5], [7, -3.5], [-7, 3.5], [7, 3.5]]) ponerCaja(G, MAT_G.pilar, 0.4, 5, 0.4, x, 0, z);
  for (const x of [-4, 0, 4]) ponerCaja(G, MAT_G.surtidor, 0.7, 1.7, 1.1, x, 0, 0);
  ponerCaja(G, MAT_G.tienda, 12, 4, 7, 0, 0, 13); ponerCaja(G, MAT_G.cristal, 8, 2.2, 0.1, 0, 0.6, 9.45);
  G.visible = false; scene.add(G);
  const cos = Math.cos(ang), sin = Math.sin(ang), aMundo = (x, z) => [g.x + x * cos - z * sin, g.z + x * sin + z * cos];
  g.solidos = [...[[-7, -3.5], [7, -3.5], [-7, 3.5], [7, 3.5]].map(([x, z]) => [...aMundo(x, z), 0.3]), ...[-4, 0, 4].map((x) => [...aMundo(x, 0), 0.7]),
    ...[-4.5, -1.5, 1.5, 4.5].map((x) => [...aMundo(x, 13), 3.6])];
  g.malla = G;
}
function montarCampamento(e) {
  const G = new THREE.Group(); G.position.set(e.x, 0, e.z);
  const lona = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3, 4), MAT_G.lona); lona.position.y = 1.5; lona.castShadow = true; G.add(lona);
  const l2 = lona.clone(); l2.position.set(8, 1.5, 4); l2.scale.setScalar(0.8); G.add(l2);
  ponerCaja(G, MAT_G.madera, 3, 0.8, 1.2, -6, 0, -3); ponerCaja(G, MAT_G.madera, 0.2, 4, 0.2, 0, 0, -7);
  const s = cartelTexto(`WTF · ${e.nombre}`, { fondo: '#2e7d32ee', alto: 64 }); s.scale.set(16 * s.userData.aspecto / 4, 4, 1); s.position.set(0, 7, -7); G.add(s);
  G.visible = false; scene.add(G); e.malla = G;
}
const ICONO = { poligono: '🏭', parque: '🌲', mina: '⛏', bar: '🍺', basscolgado: '🏚', sierralab: '📡' };
function montarLugar(l) {
  const G = new THREE.Group(); G.position.set(l.x, 0, l.z);
  ponerCaja(G, MAT_G.poste, 0.25, 9, 0.25, 0, 0, 0);
  const s = cartelTexto(`${ICONO[l.tipo] || '📍'} ${l.nombre}`, { fondo: '#14121add', alto: 56 }); s.scale.set(3.4 * s.userData.aspecto, 3.4, 1); s.position.y = 11; G.add(s);
  G.visible = false; scene.add(G); l.malla = G;
}
const descubiertos = new Set(JSON.parse(localStorage.getItem('caravan3d-descubiertos') || '[]'));
function descubrir(id, texto) {
  if (descubiertos.has(id)) return;
  descubiertos.add(id);
  try { localStorage.setItem('caravan3d-descubiertos', JSON.stringify([...descubiertos])); } catch (e) { /* modo privado */ }
  avisar(`📍 Descubierto: ${texto}`, 3800);
}
function revisarSitios() {
  const x = coche.x, z = coche.z;
  for (const g of W.gas) {
    const d = Math.hypot(g.x - x, g.z - z);
    if (!g.malla && d < 2600) montarGasolinera(g);
    if (g.malla) g.malla.visible = d < 2600;
    if (d < 40) descubrir(`gas-${g.osm}`, `⛽ ${g.nombre || 'Gasolinera'}${g.marca && g.marca !== g.nombre ? ` (${g.marca})` : ''} · OpenStreetMap`);
  }
  for (const e of W.espacios) {
    const d = Math.hypot(e.x - x, e.z - z);
    if (!e.malla && d < 2600) montarCampamento(e);
    if (e.malla) e.malla.visible = d < 2600;
    if (d < 120) descubrir(`natura-${e.id}`, `🌳 ${e.nombre} (Red Natura 2000 ${e.codigo}) · campamento de WTF (ficción)`);
  }
  for (const l of W.lugares) {
    const d = Math.hypot(l.x - x, l.z - z);
    if (!l.malla && d < 2000) montarLugar(l);
    if (l.malla) l.malla.visible = d < 2000;
    if (d < 150) descubrir(l.id, `${ICONO[l.tipo] || '📍'} ${l.nombre}${l.ficcion ? ' (ficción)' : l.osm ? ` · OSM ${l.osm}` : ''}`);
  }
  for (const p of W.pueblos) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (!p.letrero && d < 6000) {
      const s = cartelTexto(p.nombre, { fondo: '#ffffffee', color: '#111', borde: '#111', alto: 64 });
      // tamaño fijo en pantalla (no encoge con la distancia): así se ven los pueblos de lejos
      const h = p.pob > 100000 ? 0.05 : 0.036; s.material.sizeAttenuation = false; s.scale.set(h * s.userData.aspecto, h, 1); s.position.set(p.x, 45, p.z);
      scene.add(s); p.letrero = s;
    }
    if (p.letrero) p.letrero.visible = d < 6000 && d > p.r * 0.4;
  }
  $('descubiertos').textContent = descubiertos.size ? `📍 ${descubiertos.size} descubiertos` : '';
}

// ------------------------------------------------------------------ HUD

let avisoT = 0;
function avisar(texto, ms = 2500) { $('aviso').textContent = texto; avisoT = ms / 1000; }
let puebloDentro = null, hudT = 0;
function hud(dt, vF) {
  avisoT -= dt; if (avisoT <= 0 && $('aviso').textContent) $('aviso').textContent = '';
  // carteles de entrada y salida de población (blanco con borde negro; el de salida, tachado en rojo)
  const p = puebloEn(coche.x, coche.z);
  if (p !== puebloDentro) {
    const cartel = $('cartel');
    if (p) { $('cartel-nombre').textContent = p.nombre; cartel.className = 'cartel'; }
    else if (puebloDentro) { $('cartel-nombre').textContent = puebloDentro.nombre; cartel.className = 'cartel fin'; }
    cartel.hidden = false; cartel.style.animation = 'none'; void cartel.offsetWidth; cartel.style.animation = '';
    puebloDentro = p;
  }
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.1;
  const kmh = Math.round(Math.abs(vF) * KMH), sup = SUP[coche.sup];
  $('kmh').textContent = kmh;
  $('tope').style.width = `${lim(Math.abs(vF) / (VMAX * sup.vel), 0, 1) * 100}%`;
  $('superficie').innerHTML = coche.atascado ? `🟫 <b>¡Atascado!</b> saliendo: ${Math.round(coche.salir * 100)} %`
    : `${sup.nombre} · <b>${Math.round(sup.vel * 100)} %</b>${coche.hundir > 0.25 ? ` · te hundes ${Math.round(coche.hundir * 100)} %` : ''}`;
  const via = coche.via || (carreteraCerca(coche.x, coche.z, 150) || {}).v, el = $('via');
  const n = coche.aqui && coche.aqui.via ? coche.aqui.via.v.n[coche.aqui.via.k] : null;
  el.textContent = via ? `${via.ref}${via.nombre ? ` · ${via.nombre}` : ''}${n ? ` · ${n}+${n}` : ''}` : puebloDentro ? puebloDentro.nombre : '';
  el.className = `via ${via ? via.tipo : ''}`;
  const dr = $('derrape');
  if (coche.derrape > 30) { dr.hidden = false; dr.innerHTML = `DERRAPE ${Math.round(coche.derrape).toLocaleString('es-ES')} <small>×${coche.mult}</small>`; }
  else dr.hidden = true;
}

// minimapa: carreteras, ríos y pueblos a 1,3 km, con tu dirección hacia arriba
const mm = $('minimapa').getContext('2d');
let mmT = 0;
function minimapa(dt) {
  mmT -= dt; if (mmT > 0) return; mmT = 0.08;
  const S = 320, R = S / 2, esc = R / 1300;
  mm.save(); mm.clearRect(0, 0, S, S);
  mm.beginPath(); mm.arc(R, R, R, 0, Math.PI * 2); mm.clip();
  mm.fillStyle = '#3a4228'; mm.fillRect(0, 0, S, S);
  mm.translate(R, R); mm.rotate(-coche.a - Math.PI / 2); mm.scale(esc, esc); mm.translate(-coche.x, -coche.z);
  mm.fillStyle = '#6b6a60';
  for (const p of W.pueblos) if (Math.abs(p.x - coche.x) < 1300 + p.r && Math.abs(p.z - coche.z) < 1300 + p.r) { mm.beginPath(); mm.arc(p.x, p.z, p.r, 0, Math.PI * 2); mm.fill(); }
  const r = Math.ceil(1300 / CEL), cx = Math.floor(coche.x / CEL), cz = Math.floor(coche.z / CEL), vistos = new Set();
  mm.lineCap = 'round';
  for (const [hashMapa, color, ancho] of [[W.hashRio, '#4f8fcc', 14], [W.hash, null, 0]]) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const l = hashMapa.get(clave(cx + dx, cz + dz));
      if (!l) continue;
      for (const id of l) {
        if (vistos.has(id + (color ? 0.5 : 0))) continue;
        vistos.add(id + (color ? 0.5 : 0));
        const v = (color ? W.rios : W.vias)[Math.floor(id / 65536)], k = id % 65536;
        mm.strokeStyle = color || (v.tipo === 'nacional' ? '#e57373' : '#ffb74d'); mm.lineWidth = color ? ancho : v.tipo === 'nacional' ? 18 : 26;
        mm.beginPath(); mm.moveTo(v.x[k], v.z[k]); mm.lineTo(v.x[k + 1], v.z[k + 1]); mm.stroke();
      }
    }
  }
  mm.fillStyle = '#ffd54a';
  for (const g of W.gas) if (Math.abs(g.x - coche.x) < 1300 && Math.abs(g.z - coche.z) < 1300) mm.fillRect(g.x - 30, g.z - 30, 60, 60);
  mm.fillStyle = '#66bb6a';
  for (const e of W.espacios) if (Math.abs(e.x - coche.x) < 1300 && Math.abs(e.z - coche.z) < 1300) { mm.beginPath(); mm.arc(e.x, e.z, 40, 0, 7); mm.fill(); }
  mm.restore();
  mm.fillStyle = '#fff'; mm.strokeStyle = '#14121a'; mm.lineWidth = 3;
  mm.beginPath(); mm.moveTo(R, R - 14); mm.lineTo(R + 9, R + 10); mm.lineTo(R, R + 5); mm.lineTo(R - 9, R + 10); mm.closePath(); mm.stroke(); mm.fill();
}

// ------------------------------------------------------------------ salidas, menú y bucle

function colocar(x, z, preferirRapida = true) {
  const r = (preferirRapida && carreteraCerca(x, z, 5000, (v) => v.tipo !== 'nacional')) || carreteraCerca(x, z, 8000);
  if (!r) return false;
  const v = r.v, k = Math.min(r.k, v.x.length - 2), dx = v.x[k + 1] - v.x[k], dz = v.z[k + 1] - v.z[k], l = Math.hypot(dx, dz) || 1;
  const off = (v.tipo === 'nacional' ? 0 : MED) + (v.n[k] - 0.5) * CARRIL;
  coche.x = v.x[k] + dx * r.t - dz / l * off; coche.z = v.z[k] + dz * r.t + dx / l * off;
  coche.a = Math.atan2(dz, dx); coche.vx = coche.vz = 0; coche.giro = coche.yaw = 0; coche.atascado = 0;
  return true;
}
function volverACarretera() {
  if (!jugando) return;
  const fx = Math.cos(coche.a), fz = Math.sin(coche.a);
  if (colocar(coche.x, coche.z, false)) {
    if (Math.cos(coche.a) * fx + Math.sin(coche.a) * fz < 0) {   // en el sentido en que ibas: al otro carril
      const r = carreteraEn(coche.x, coche.z); coche.a += Math.PI;
      if (r) { const [nx, nz] = normalEn(r.v, r.k); const off = 2 * Math.abs(r.d); coche.x -= nx * off * Math.sign(r.d); coche.z -= nz * off * Math.sign(r.d); }
    }
    moverCamara(0, true); avisar('↺ De vuelta a la carretera', 1500);
  }
}

// ------------------------------------------------------------------ calidad y rendimiento
// Tres niveles. En «automática» baja sola si van menos de 24 fps dos medidas seguidas. La última medida se guarda
// (caravan3d-rendimiento) y sale en el menú, para saber cómo va en cada móvil.

const CALIDADES = {
  baja:  { px: 0.75, sombra: 0, carga: 1700, descarga: 2300, trozos: 2, lejos: 1500 },
  media: { px: 1, sombra: 1024, carga: 2200, descarga: 2900, trozos: 2, lejos: 2000 },
  alta:  { px: 2, sombra: 2048, carga: 2600, descarga: 3400, trozos: 3, lejos: 2400 },
};
const ORDEN = ['baja', 'media', 'alta'];
const leerLS = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
const ponerLS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* modo privado */ } };
let calidadElegida = leerLS('caravan3d-calidad', 'auto'), calidad = null, verFps = leerLS('caravan3d-fps', '0') === '1';
if (!CALIDADES[calidadElegida]) calidadElegida = 'auto';
function aplicarCalidad(id) {
  const q = CALIDADES[id]; calidad = id;
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.px));
  sol.castShadow = q.sombra > 0;
  if (q.sombra && sol.shadow.mapSize.x !== q.sombra) { sol.shadow.mapSize.set(q.sombra, q.sombra); if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } }
  CARGA = q.carga; DESCARGA = q.descarga; RADIO_TROZOS = q.trozos;
  scene.fog.far = q.lejos; scene.fog.near = Math.min(260, q.lejos * 0.15);
  camara.far = q.lejos + 300; camara.updateProjectionMatrix();
  cupula.scale.setScalar((q.lejos + 250) / LEJOS);
  trozoActual = '';
  ajustar();
}
const calidadInicial = () => (calidadElegida !== 'auto' ? calidadElegida : movil ? 'media' : 'alta');
aplicarCalidad(calidadInicial());
const medida = { n: 0, t: 0, calentar: 3, bajos: 0, fps: 0 };
function medir(dtReal) {
  if (medida.calentar > 0) { medida.calentar -= dtReal; return; }     // los primeros segundos montan el mundo
  medida.n++; medida.t += dtReal;
  if (medida.t < 2) return;
  const fps = medida.fps = medida.n / medida.t; medida.n = 0; medida.t = 0;
  ponerLS('caravan3d-rendimiento', JSON.stringify({ fps: Math.round(fps), calidad, pantalla: `${innerWidth}×${innerHeight}`,
    dpr: devicePixelRatio, movil, fecha: new Date().toISOString().slice(0, 16) }));
  if (verFps) { $('fps').hidden = false; $('fps').textContent = `${Math.round(fps)} fps · calidad ${calidad}`; }
  if (calidadElegida !== 'auto') return;
  if (fps < 24) {
    if (++medida.bajos >= 2 && calidad !== 'baja') {
      const n = ORDEN[ORDEN.indexOf(calidad) - 1];
      aplicarCalidad(n); medida.bajos = 0; medida.calentar = 3;
      avisar(`Calidad ${n}: con ${Math.round(fps)} fps no iba fluido`, 2400);
    }
  } else medida.bajos = 0;
}
function pintarRendimiento() {
  let r = null;
  try { r = JSON.parse(leerLS('caravan3d-rendimiento', 'null')); } catch (e) { /* nada */ }
  $('rendimiento').textContent = r ? `Última medida: ${r.fps} fps con calidad ${r.calidad} (${r.pantalla}${r.movil ? ', móvil' : ''}, ${r.fecha.replace('T', ' ')}).` : 'Aún no hay medida de fps en este navegador.';
}
$('calidad').value = calidadElegida;
$('calidad').addEventListener('change', (e) => { calidadElegida = e.target.value; ponerLS('caravan3d-calidad', calidadElegida); aplicarCalidad(calidadInicial()); });
$('ver-fps').checked = verFps;
$('ver-fps').addEventListener('change', (e) => { verFps = e.target.checked; ponerLS('caravan3d-fps', verFps ? '1' : '0'); $('fps').hidden = !verFps; });

// ------------------------------------------------------------------ tu partida (nucleo/partida.js)
// Si la partida del juego ya tiene la furgo, se sigue con ella: empiezas donde está y, al volver al 2D, la furgo se
// queda donde la dejes aquí, con la hora que haya pasado. Las salidas de prueba no tocan la partida.

const Partida = window.CaravanPartida, Cielo = window.CaravanCielo;
let enPartida = false;
function puebloCercano(x, z, max = 30000) {
  let mejor = null, dm = max;
  for (const p of W.pueblos) { const d = Math.hypot(p.x - x, p.z - z); if (d < dm) { dm = d; mejor = p; } }
  return mejor;
}
function montarTuPartida() {
  const p = Partida && Partida.leer();
  if (!Partida || !Partida.conFurgo(p)) return;
  const m = Partida.furgoEnMetros(p);
  let punto, texto;
  if (m) {
    const c = carreteraCerca(m.x, m.z, 400), pb = puebloCercano(m.x, m.z);
    punto = { x: m.x, z: m.z, a: m.a, exacto: true };
    texto = `La furgo${c ? ` en la ${c.v.ref}` : ' en el campo'}${pb ? `, cerca de ${pb.nombre}` : ''}`;
  } else {
    const nombre = Partida.ciudadDe(p), pb = W.pueblos.find((q) => q.nombre === nombre);
    if (!pb) return;
    punto = { x: pb.x, z: pb.z };
    texto = `Estás en ${nombre}: sales a su carretera (las ciudades en 3D llegan más adelante)`;
  }
  const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `▶ Seguir tu partida<small>${texto}</small>`;
  b.addEventListener('click', () => { iniciarSonido(); enPartida = true; if (Cielo) Cielo.cargar(p.reloj); empezar(punto); });
  $('tu-partida-botones').appendChild(b);
  $('tu-partida').hidden = false;
  $('salidas-titulo').textContent = 'O una prueba suelta (no toca tu partida):';
}
function salidaDePrueba(punto) { iniciarSonido(); enPartida = false; if (Cielo) Cielo.cargar(); empezar(punto); }
function volverAl2D() {
  const p = Partida && Partida.leer();
  if (p && enPartida) { Partida.desde3D(p, { x: coche.x, z: coche.z, a: coche.a, reloj: Cielo ? Cielo.guardar() : undefined }); Partida.escribir(p); }
  jugando = false;
  location.href = '../';
}

let jugando = false, ultimo = 0, empezado = false;
function abrirMenu() {
  jugando = false;
  $('juego').hidden = true; $('salida').hidden = false;
  pintarRendimiento();
  const seguir = document.getElementById('seguir');
  if (!seguir) {
    const b = document.createElement('button'); b.id = 'seguir'; b.type = 'button'; b.innerHTML = '▶ Seguir conduciendo';
    b.addEventListener('click', () => empezar());
    $('salidas-lista').prepend(b);
    const v = document.createElement('button'); v.id = 'volver-2d'; v.type = 'button'; v.innerHTML = '⇦ Volver al 2D<small>con la furgo donde está</small>';
    v.addEventListener('click', volverAl2D);
    $('salidas-lista').prepend(v);
  }
  $('volver-2d').hidden = !enPartida;
}
function empezar(punto) {
  if (punto && punto.exacto) {
    Object.assign(coche, { x: punto.x, z: punto.z, a: punto.a || 0, vx: 0, vz: 0, giro: 0, yaw: 0, atascado: 0, hundir: 0 });
    trozoActual = '';
  } else if (punto) {
    // sin carretera grande cerca (los datos solo traen autovías y nacionales): se empieza en el sitio, campo a través
    if (punto.rapida === false || !colocar(punto.x, punto.z, true)) {
      const c = carreteraCerca(punto.x, punto.z, 1500);
      if (punto.rapida !== false && c) colocar(punto.x, punto.z, false);
      else { Object.assign(coche, { x: punto.x, z: punto.z + 25, a: -Math.PI / 2, vx: 0, vz: 0, giro: 0, yaw: 0, atascado: 0, hundir: 0 }); }
    }
    trozoActual = '';
  }
  $('salida').hidden = true; $('puerta').hidden = true; $('juego').hidden = false;
  $('b-2d').hidden = !enPartida;
  medida.calentar = 3; medida.n = medida.t = 0;
  ajustar();
  actualizarPiezas(coche.x, coche.z, true); rellenarTrozos(coche.x, coche.z); moverSuelo(coche.x, coche.z); revisarSitios();
  if (!empezado) { for (let i = 0; i < 22; i++) { const c = { malla: hacerCoche(i), v: null, x: 0, z: 0, a: 0, vel: 0 }; scene.add(c.malla); trafico.push(c); } empezado = true; }
  moverCamara(0, true);
  jugando = true; ultimo = performance.now();
  requestAnimationFrame(bucle);
}
function ajustar() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix();
}
addEventListener('resize', ajustar);
document.addEventListener('visibilitychange', () => { if (document.hidden && jugando) abrirMenu(); });

let sitiosT = 0;
function bucle(ahora) {
  if (!jugando) return;
  const dtReal = Math.max(0, (ahora - ultimo) / 1000), dt = Math.min(0.05, dtReal); ultimo = ahora;
  medir(dtReal);
  if (Cielo) Cielo.avanzar(dt);                                 // el reloj del juego: 1 s = 1 min
  const ent = leerEntrada();
  let r = { vF: 0, vR: 0 };
  for (let s = 0; s < 2; s++) r = fisica(dt / 2, ent);
  moverTrafico(dt);
  moverPolvo(dt);
  actualizarPiezas(coche.x, coche.z, false);
  rellenarTrozos(coche.x, coche.z);
  moverSuelo(coche.x, coche.z);
  sitiosT -= dt; if (sitiosT <= 0) { sitiosT = 0.5; revisarSitios(); }
  // la furgo
  furgo.position.set(coche.x, coche.y, coche.z); furgo.rotation.y = -coche.a;
  const U = furgo.userData;
  U.cuerpo.rotation.x = coche.balanceo; U.cuerpo.rotation.z = coche.cabeceo;
  U.ruedas.forEach(({ piv, r: rr }, i) => { rr.rotation.z = -coche.ruedaGiro; if (i < 2) piv.rotation.y = -coche.giro * 0.5; });
  U.freno.color.setHex(ent.freno ? 0xff2a2a : 0x7a1010);
  sol.position.set(coche.x - 140, 260, coche.z - 90); sol.target.position.set(coche.x, 0, coche.z);
  moverCamara(dt, false);
  cupula.position.copy(camara.position);
  hud(dt, r.vF);
  minimapa(dt);
  sonar(r.vF, r.vR, ent.gas);
  renderer.render(scene, camara);
  requestAnimationFrame(bucle);
}

// ------------------------------------------------------------------ arranque: clave, datos y salidas

async function huellaClave(texto) {
  const datos = new TextEncoder().encode(texto.trim().toLowerCase());
  const h = await crypto.subtle.digest('SHA-256', datos);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const SALIDAS = [
  { pueblo: 'Mérida', texto: 'A-5 y A-66' }, { pueblo: 'Badajoz', texto: 'A-5, junto a la frontera' }, { pueblo: 'Trujillo', texto: 'A-5 y A-58' },
  { pueblo: 'Navalmoral de la Mata', texto: 'A-5' }, { pueblo: 'Talavera de la Reina', texto: 'A-5' }, { pueblo: 'Madrid', texto: 'M-40 y radiales' },
];
async function cargarMundo() {
  const r = await fetch(window.CARAVAN3D_MUNDO);
  if (!r.ok) throw new Error(`mapa ${r.status}`);
  const m = await r.json();
  W.vias = m.carreteras.map((c, i) => montarVia(c, i));
  W.rios = m.rios.map((rr, i) => montarRio(rr, i));
  W.pueblos = m.pueblos.map((p) => ({ ...p, z: p.y, r: Math.min(9000, Math.max(450, 220 * Math.sqrt(p.pob / 1000))) * 0.8 }));
  W.gas = m.gasolineras.map((g) => ({ ...g, z: g.y, solidos: [] }));
  W.lugares = m.lugares.map((l) => ({ ...l, z: l.y }));
  W.espacios = m.espacios.map((e) => ({ ...e, x: (e.aparcamiento || e).x, z: (e.aparcamiento || e).y }));
  const lista = $('salidas-lista');
  for (const s of SALIDAS) {
    const p = W.pueblos.find((q) => q.nombre === s.pueblo);
    if (!p) continue;
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${p.nombre}<small>${s.texto}</small>`;
    b.addEventListener('click', () => salidaDePrueba({ x: p.x, z: p.z }));
    lista.appendChild(b);
  }
  const e = W.espacios.find((q) => q.aparcamiento);
  if (e) {
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `Campamento WTF<small>${e.nombre}</small>`;
    b.addEventListener('click', () => salidaDePrueba({ x: e.x, z: e.z, rapida: false }));
    lista.appendChild(b);
  }
  montarTuPartida();
  pintarRendimiento();
  $('cargando').hidden = true; $('salidas').hidden = false;
}
function tablaSuperficies() {
  $('tabla-superficies').innerHTML = TABLA.map((k) => `<tr><td>${SUP[k].nombre}</td><td>${Math.round(SUP[k].vel * 100)} %</td><td>${SUP[k].texto}</td></tr>`).join('');
}
function abrirSalida() {
  $('puerta').hidden = true; $('salida').hidden = false;
  cargarMundo().catch((e) => { $('cargando').textContent = `No se ha podido cargar el mapa (${e.message}).`; });
}
tablaSuperficies();
$('b-menu').addEventListener('click', (e) => { e.currentTarget.blur(); abrirMenu(); });
$('b-camara').addEventListener('click', (e) => { e.currentTarget.blur(); cambiarCamara(); });
$('b-carretera').addEventListener('click', (e) => { e.currentTarget.blur(); volverACarretera(); });
$('b-sonido').addEventListener('click', (e) => { e.currentTarget.blur(); alternarSonido(); });
$('b-2d').addEventListener('click', (e) => { e.currentTarget.blur(); volverAl2D(); });
let guardada = null;
try { guardada = localStorage.getItem('caravan-clave'); } catch (e) { /* modo privado */ }
if (guardada === window.CARAVAN_CLAVE) abrirSalida();
$('form-clave').addEventListener('submit', async (e) => {
  e.preventDefault();
  const h = await huellaClave($('clave').value);
  if (h === window.CARAVAN_CLAVE) { try { localStorage.setItem('caravan-clave', h); } catch (er) { /* nada */ } abrirSalida(); }
  else { $('clave-error').hidden = false; $('clave').select(); }
});

// Solo en local: para las pruebas automáticas.
if (PRUEBA) {
  window.__c3d = {
    estado: () => ({ x: Math.round(coche.x), z: Math.round(coche.z), a: +coche.a.toFixed(2), kmh: Math.round(Math.hypot(coche.vx, coche.vz) * KMH),
      sup: coche.sup, via: coche.via ? coche.via.ref : null, atascado: !!coche.atascado, piezas: W.piezas.filter((p) => p.malla).length,
      arboles: tronco.count, casas: paredes.count, trafico: trafico.filter((c) => c.v).length, derrape: Math.round(coche.derrape), total: coche.total,
      jugando, descubiertos: descubiertos.size }),
    poner: (x, z, a = coche.a) => { coche.x = x; coche.z = z; coche.a = a; coche.vx = coche.vz = 0; coche.atascado = 0; coche.hundir = 0; moverCamara(0, true); revisarSitios(); },
    velocidad: (v) => { coche.vx = Math.cos(coche.a) * v; coche.vz = Math.sin(coche.a) * v; },
    superficie: (x, z) => superficie(x, z).tipo,
    gas: () => W.gas.map((g) => [g.x, g.z, g.nombre]), caminoCerca: () => { for (const t of vecinos(coche.x, coche.z)) if (t.caminos.length) return t.caminos[0][5]; return null; },
    sup: SUP, tecla, pueblos: () => W.pueblos.map((p) => ({ nombre: p.nombre, x: p.x, z: p.z, r: p.r })),
    barroCerca: () => { for (const t of vecinos(coche.x, coche.z)) if (t.barro.length) return t.barro[0]; return null; },
    rioCerca: () => { const r = W.rios.find((v) => v.x.some((x, i) => Math.hypot(x - coche.x, v.z[i] - coche.z) < 3000)); if (!r) return null; let mi = 0, md = Infinity; r.x.forEach((x, i) => { const d = Math.hypot(x - coche.x, r.z[i] - coche.z); if (d < md) { md = d; mi = i; } }); return [r.x[mi], r.z[mi]]; },
  };
}
