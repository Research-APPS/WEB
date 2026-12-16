// CAR(A)VAN 3D · demo de conducción con vista trasera.
//
// Apartado aparte: no toca el juego 2D (../) ni su partida. Lee el mismo mapa de carreteras (../mundo/a5.json, de
// OpenStreetMap vía AIRAM) y lo monta en 3D a escala real, con las superficies de la tabla de diseño (autovía 100 %,
// nacional 85 %, calle/secundaria 70 %, tierra 60 %, campo 40 %, barro 25 %): cifras orientativas, para ajustarlas
// jugando. Salirse de la carretera no es un castigo: el campo va más lento y agarra menos, pero lleva a sitios.
//
// Lo real: el trazado de las carreteras (suavizado), sus carriles (etiqueta lanes), ríos, pueblos y su población,
// gasolineras, espacios Red Natura 2000 y sitios de OSM, y el relieve (MDT del IGN, malla de 300 m: ../mundo/
// a5_relieve.png, lo genera juego_relieve.py). Lo inventado (generado al vuelo, siempre igual en el mismo sitio): el
// detalle fino del relieve, Portugal (el MDT es de España), los edificios, los árboles, los caminos de tierra, los
// charcos de barro, el ancho de los ríos y los cambios de sentido con glorieta elevada.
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
const PIEZA = 100;                      // puntos por pieza de carretera (~800 m)
// El mapa va comprimido para que los viajes sean de juego (Badajoz–Madrid: ~17 min a 140 en vez de ~3 h): las
// distancias a 1/10 y las alturas a 1/5 (así las cuestas salen el doble que las de verdad y el relieve se nota).
// Los carriles, los coches y las personas tienen su tamaño real. La partida y ecosim.js van en metros de verdad: se
// convierte al leer y al escribir (aReal / aJuego).
const ESC = 0.1, ESC_V = 0.2;
const aReal = (v) => v / ESC, aJuego = (v) => v * ESC;
const PASO_VIA = 8;                     // un punto de carretera cada 8 m
const R_MIN = { autovia: 150, autopista: 150, nacional: 40 };   // radio mínimo de curva (m): se suaviza hasta él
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

const W = { vias: [], rios: [], pueblos: [], gas: [], lugares: [], espacios: [], hash: new Map(), hashT: new Map(), hashRio: new Map(),
  piezas: [], metros: [334275, 243263] };
const clave = (cx, cz) => (cx + 100) * 8192 + (cz + 100);

function linea(p) {
  const out = []; let x = 0, y = 0;
  for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; out.push([x * 10 * ESC, y * 10 * ESC]); }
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
// Al comprimir el mapa, las curvas se cierran diez veces: donde el radio baja de R_MIN se suaviza (laplaciano por
// tramos) hasta que no baje, sin mover los extremos ni los puntos donde empieza o acaba otra carretera (los cruces).
// Las carreteras se desplazan algo de su sitio en las curvas más cerradas (en los puertos, hasta ~80 m; 800 m reales).
W.extremos = new Map();
function cercaDeExtremo(x, z, r) {
  const i0 = Math.floor(x / CEL), j0 = Math.floor(z / CEL);
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++)
    for (const [ex, ez] of W.extremos.get(clave(i, j)) || []) if (Math.hypot(ex - x, ez - z) < r) return true;
  return false;
}
function radio3(P, k, j) {
  const a = P[k - j], b = P[k], c = P[k + j];
  const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ac = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const cruz = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  return cruz < 1e-9 ? 1e9 : ab * bc * ac / (2 * cruz);
}
function relajarCurvas(P, Rmin) {
  const n = P.length, J = 3;
  if (n < 2 * J + 2) return;
  const fijo = new Uint8Array(n); fijo[0] = fijo[n - 1] = 1;
  for (let k = 1; k < n - 1; k++) if (cercaDeExtremo(P[k][0], P[k][1], 25)) fijo[k] = 1;
  const mal = new Uint8Array(n), Q = P.map((p) => [p[0], p[1]]);
  for (let it = 0; it < 400; it++) {
    mal.fill(0); let hay = false;
    for (let k = J; k < n - J; k++) if (radio3(P, k, J) < Rmin) { hay = true; for (let q = Math.max(1, k - 8); q <= Math.min(n - 2, k + 8); q++) mal[q] = 1; }
    if (!hay) return;
    for (let k = 1; k < n - 1; k++) if (mal[k] && !fijo[k]) { Q[k][0] = P[k][0] + 0.5 * ((P[k - 1][0] + P[k + 1][0]) / 2 - P[k][0]); Q[k][1] = P[k][1] + 0.5 * ((P[k - 1][1] + P[k + 1][1]) / 2 - P[k][1]); }
    for (let k = 1; k < n - 1; k++) if (mal[k] && !fijo[k]) { P[k][0] = Q[k][0]; P[k][1] = Q[k][1]; }
  }
}
const medio = (tipo, n) => tipo === 'nacional' ? n * CARRIL + 1.2 : MED + n * CARRIL + 2.5;

function montarVia(c, vi) {
  const { pts, seg } = suavizar(linea(c.p), PASO_VIA);
  relajarCurvas(pts, R_MIN[c.tipo] || 40);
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
    s: new Float64Array(N), y: new Float32Array(N), yo: 0.05 + (vi % 7) * 0.004, i: vi };
  for (let k = 0; k < N; k++) {
    v.x[k] = pts[k][0]; v.z[k] = pts[k][1]; v.n[k] = porSeg[Math.min(porSeg.length - 1, seg[k])] || def;
    if (k) v.s[k] = v.s[k - 1] + Math.hypot(v.x[k] - v.x[k - 1], v.z[k] - v.z[k - 1]);
    v.y[k] = base(v.x[k], v.z[k]);
  }
  // la rasante: el terreno suavizado ±120 m (dos pasadas), como una carretera de verdad con sus terraplenes y desmontes
  suavizarAlturas(v.y, 15); suavizarAlturas(v.y, 15);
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
    // y el índice ancho, hasta donde llega el talud (lo usa el relieve)
    const mt = m + 6 + TALUD;
    const X0 = Math.floor((Math.min(v.x[k], v.x[k + 1]) - mt) / CEL), X1 = Math.floor((Math.max(v.x[k], v.x[k + 1]) + mt) / CEL);
    const Z0 = Math.floor((Math.min(v.z[k], v.z[k + 1]) - mt) / CEL), Z1 = Math.floor((Math.max(v.z[k], v.z[k + 1]) + mt) / CEL);
    for (let cx = X0; cx <= X1; cx++) for (let cz = Z0; cz <= Z1; cz++) {
      const key = clave(cx, cz);
      let l = W.hashT.get(key); if (!l) W.hashT.set(key, l = []);
      l.push(vi * 65536 + k);
    }
  }
  for (let a = 0; a < N - 1; a += PIEZA) W.piezas.push(pieza('via', v, a, Math.min(N - 1, a + PIEZA)));
  return v;
}
function montarRio(r, ri) {
  const { pts } = suavizar(linea(r.p), 12);
  const N = pts.length;
  const v = { nombre: r.nombre, x: new Float64Array(N), z: new Float64Array(N), y: new Float32Array(N), i: ri };
  for (let k = 0; k < N; k++) { v.x[k] = pts[k][0]; v.z[k] = pts[k][1]; v.y[k] = base(v.x[k], v.z[k]); }
  suavizarAlturas(v.y, 25);
  for (let k = 0; k < N; k++) v.y[k] -= 1.5;                    // el agua, un poco por debajo de la vega
  const mr = ORILLA + VEGA;
  for (let k = 0; k < N - 1; k++) {
    const x0 = Math.floor((Math.min(v.x[k], v.x[k + 1]) - mr) / CEL), x1 = Math.floor((Math.max(v.x[k], v.x[k + 1]) + mr) / CEL);
    const z0 = Math.floor((Math.min(v.z[k], v.z[k + 1]) - mr) / CEL), z1 = Math.floor((Math.max(v.z[k], v.z[k + 1]) + mr) / CEL);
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
// Con yRef (la altura a la que vas), donde dos carreteras se cruzan a distinto nivel (un paso elevado de verdad) te quedas
// en la que estás, no en la más cercana en planta: antes saltabas de golpe a la de arriba o a la de abajo.
function carreteraEn(x, z, yRef = Infinity) {
  const l = W.hash.get(clave(Math.floor(x / CEL), Math.floor(z / CEL)));
  if (!l) return null;
  let mejor = null, alto = null;
  for (const id of l) {
    const v = W.vias[Math.floor(id / 65536)], k = id % 65536;
    const { t, d } = aSegmento(v, k, x, z), m = medio(v.tipo, v.n[k]);
    if (Math.abs(d) > m) continue;
    const c = { v, k, t, d, m };
    if (!mejor || Math.abs(d) / m < Math.abs(mejor.d) / mejor.m) mejor = c;
    if (yRef !== Infinity) { c.y = alturaVia(v, k, t) + v.yo; if (!alto || Math.abs(c.y - yRef) < Math.abs(alto.y - yRef)) alto = c; }
  }
  if (alto && alto !== mejor && Math.abs(alturaVia(mejor.v, mejor.k, mejor.t) + mejor.v.yo - alto.y) > 1.5) return alto;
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

// ------------------------------------------------------------------ relieve: MDT del IGN (300 m) y lo que le hacen carreteras y ríos

const TALUD = 40;                       // metros en los que el terreno baja o sube hasta la carretera (terraplén o desmonte)
const VEGA = 26;                        // y en los que se hunde hasta el río
const REL = { w: 0, h: 0, paso: 300, d: null, real: false };
// La imagen guarda los metros en dos canales (R × 256 + G); se lee sin gestión de color para que lleguen tal cual.
async function cargarRelieve(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`relieve ${r.status}`);
    const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
    const px = x.getImageData(0, 0, c.width, c.height).data;
    REL.w = c.width; REL.h = c.height; REL.d = new Float32Array(REL.w * REL.h);
    for (let i = 0; i < REL.d.length; i++) REL.d[i] = px[i * 4] * 256 + px[i * 4 + 1];
    REL.real = true;
  } catch (e) { REL.d = null; REL.real = false; }      // sin la imagen: lomas inventadas
}
function cr(a, b, c, d, t) { return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }
// El terreno sin tocar: Catmull-Rom sobre la malla del MDT (sin aristas cada 300 m) y un poco de detalle inventado.
function base(x, z) {
  let h;
  if (REL.d) {
    REL.paso = W.metros[0] / REL.w;
    const fx = aReal(x) / REL.paso - 0.5, fz = aReal(z) / REL.paso - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const w = REL.w, d = REL.d, X = (i) => lim(ix + i, 0, w - 1);
    const fila = (j) => { const o = lim(iz + j, 0, REL.h - 1) * w; return cr(d[o + X(-1)], d[o + X(0)], d[o + X(1)], d[o + X(2)], tx); };
    h = cr(fila(-1), fila(0), fila(1), fila(2), tz) * ESC_V;
  } else h = (300 + ruido(x / 300, z / 300, 41) * 220 + ruido(x / 90, z / 90, 42) * 60) * ESC_V;
  return h + (ruido(x / 140, z / 140, 43) - 0.5) * 4 + (ruido(x / 37, z / 37, 44) - 0.5) * 0.8;
}
function suavizarAlturas(y, r) {
  const n = y.length, c = Float32Array.from(y);
  let suma = 0, cuenta = 0;
  for (let k = 0; k < Math.min(n, r); k++) { suma += c[k]; cuenta++; }
  for (let k = 0; k < n; k++) {
    if (k + r < n) { suma += c[k + r]; cuenta++; }
    if (k - r - 1 >= 0) { suma -= c[k - r - 1]; cuenta--; }
    y[k] = suma / cuenta;
  }
}
const suave = (t) => { t = lim(t, 0, 1); return t * t * (3 - 2 * t); };
const alturaVia = (v, k, t) => v.y[k] + (v.y[k + 1] - v.y[k]) * t;
// La carretera más cercana cuyo talud llega a (x, z).
function viaTalud(x, z) {
  const l = W.hashT.get(clave(Math.floor(x / CEL), Math.floor(z / CEL)));
  if (!l) return null;
  let mejor = null, md = Infinity;
  for (const id of l) {
    const v = W.vias[Math.floor(id / 65536)], k = id % 65536;
    const { t, d } = aSegmento(v, k, x, z), m = medio(v.tipo, v.n[k]), e = Math.abs(d) - m;
    if (e < md) { md = e; mejor = { v, k, t, d, m, e }; }
  }
  return mejor && mejor.e < 6 + TALUD ? mejor : null;
}
function rioTalud(x, z) {
  const l = W.hashRio.get(clave(Math.floor(x / CEL), Math.floor(z / CEL)));
  if (!l) return null;
  let mejor = null;
  for (const id of l) {
    const v = W.rios[Math.floor(id / 65536)], k = id % 65536;
    const { t, d } = aSegmento(v, k, x, z);
    if (!mejor || Math.abs(d) < mejor.d) mejor = { v, k, t, d: Math.abs(d) };
  }
  return mejor && mejor.d < ORILLA + VEGA ? mejor : null;
}
// El terreno de verdad del juego: la carretera lo allana a su rasante (con talud) y el río lo hunde (con vega). Bajo
// los puentes manda el río.
function altura(x, z) {
  let h = base(x, z);
  const c = viaTalud(x, z);
  if (c) { const yr = alturaVia(c.v, c.k, c.t) - 0.12; h += (yr - h) * (1 - suave((c.e - 6) / TALUD)); }
  const r = rioTalud(x, z);
  if (r) {
    const yr = alturaVia(r.v, r.k, r.t), d = r.d - RIO;
    const objetivo = d <= 0 ? yr - 1.2 : yr + d * 0.18;
    h = Math.min(h, h + (objetivo - h) * (1 - suave(d / (ORILLA - RIO + VEGA))));
  }
  return h;
}
// Dónde se apoya la furgo: la carretera (su rasante) o el terreno; y encima, lo que haya más alto sin pasarse de yRef
// (las glorietas elevadas y sus rampas).
function pisoEn(x, z, yRef = Infinity) {
  const c = carreteraEn(x, z, yRef);
  let y = c ? alturaVia(c.v, c.k, c.t) + c.v.yo : altura(x, z), plat = null;
  for (const P of plataformasEn(x, z)) if (P.y > y && P.y <= yRef + 0.6) { y = P.y; plat = P; }
  return { y, via: c, plat };
}

// ------------------------------------------------------------------ cambios de sentido: glorieta elevada sobre la autovía
// Como en tantas autovías de España: antes del enlace, un ramal sale por la derecha y sube a una glorieta que pasa por
// encima de las dos calzadas; das la vuelta que quieras y bajas por el ramal del otro sentido (o sigues por el tuyo).
// Su sitio es inventado (los datos de OSM no traen los enlaces): cada 1,5–2,5 km de autovía (15–25 km reales, con el mapa comprimido), en tramos rectos, lejos
// de pueblos, ríos, gasolineras y otras carreteras.
const CRUCE = { L: 170, alto: 7.2, ancho: 9, rampa: 7, hueco: Math.cos(0.3) };
W.cruces = []; W.hashPlat = new Map();
// El punto de la vía v a la distancia s (con su normal derecha y su rasante).
// Cada carretera calcula su rasante por su cuenta: donde dos se cruzan o se juntan podían quedar a metros de
// diferencia, y la furgo pasaba de una a otra de golpe (se metía debajo y luego saltaba). Aquí se igualan en la zona
// común (la media de las dos) y se reparte el cambio a lo largo de 90 m a cada lado.
function unirRasantes() {
  const F = 90;
  for (let it = 0; it < 2; it++) {
    const marcas = W.vias.map(() => new Map());
    for (const A of W.vias) {
      for (let k = 0; k < A.x.length; k++) {
        const l = W.hash.get(clave(Math.floor(A.x[k] / CEL), Math.floor(A.z[k] / CEL)));
        if (!l) continue;
        for (const id of l) {
          const B = W.vias[Math.floor(id / 65536)];
          if (B === A) continue;
          const kb = id % 65536, { t, d } = aSegmento(B, kb, A.x[k], A.z[k]);
          if (Math.abs(d) > medio(B.tipo, B.n[kb]) + 2) continue;
          const e = marcas[A.i].get(k) || [0, 0];
          e[0] += (A.y[k] + alturaVia(B, kb, t)) / 2 - A.y[k]; e[1]++;
          marcas[A.i].set(k, e);
        }
      }
    }
    for (const A of W.vias) {
      const M = marcas[A.i];
      if (!M.size) continue;
      const n = A.x.length, suma = new Float32Array(n), pesos = new Float32Array(n);
      for (const [k, [s0, c]] of M) {
        const dk = s0 / c;
        for (let j = k; j >= 0 && A.s[k] - A.s[j] < F; j--) { const w = 1 - (A.s[k] - A.s[j]) / F; suma[j] += w * dk; pesos[j] += w; }
        for (let j = k + 1; j < n && A.s[j] - A.s[k] < F; j++) { const w = 1 - (A.s[j] - A.s[k]) / F; suma[j] += w * dk; pesos[j] += w; }
      }
      for (let j = 0; j < n; j++) if (pesos[j] > 0) A.y[j] += suma[j] / pesos[j] * Math.min(1, pesos[j]);
    }
  }
}
function puntoS(v, s) {
  s = lim(s, 0, v.s[v.s.length - 1]);
  let a = 0, b = v.s.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (v.s[m] <= s) a = m; else b = m; }
  const t = (s - v.s[a]) / ((v.s[b] - v.s[a]) || 1), [nx, nz] = normalEn(v, a);
  return { x: v.x[a] + (v.x[b] - v.x[a]) * t, z: v.z[a] + (v.z[b] - v.z[a]) * t, y: v.y[a] + (v.y[b] - v.y[a]) * t + v.yo, nx, nz, k: a };
}
function montarCruces() {
  for (const v of W.vias) {
    if (v.tipo === 'nacional') continue;
    const largo = v.s[v.s.length - 1];
    let s = 600 + hash(v.i, 7, 61) * 900;
    while (s < largo - 500) {
      if (sitioCruce(v, s)) { hacerCruce(v, s); s += 1500 + hash(v.i, Math.floor(s), 62) * 1000; }
      else s += 120;
    }
  }
}
function sitioCruce(v, s) {
  const a = puntoS(v, s - 230), b = puntoS(v, s + 230), c = puntoS(v, s);
  if (a.nx * b.nx + a.nz * b.nz < Math.cos(0.45) || Math.abs(a.y - b.y) > 20) return false;     // recto y sin mucha cuesta
  if (W.pueblos.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < p.r + 60)) return false;
  if (W.cruces.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 1000)) return false;
  if (W.gas.some((g) => Math.hypot(g.x - c.x, g.z - c.z) < 150)) return false;
  for (const t of [-180, -90, 0, 90, 180]) {
    const p = puntoS(v, s + t), o = carreteraCerca(p.x, p.z, 70, (w) => w !== v);
    if (o && Math.abs(o.d) < 60) return false;
    for (const l of [-45, 0, 45]) if (rioEn(p.x + p.nx * l, p.z + p.nz * l)) return false;
  }
  return true;
}
function indexarPlat(P, x0, z0, x1, z1) {
  for (let cx = Math.floor(x0 / CEL); cx <= Math.floor(x1 / CEL); cx++) for (let cz = Math.floor(z0 / CEL); cz <= Math.floor(z1 / CEL); cz++) {
    const key = clave(cx, cz);
    let l = W.hashPlat.get(key); if (!l) W.hashPlat.set(key, l = []);
    l.push(P);
  }
}
function hacerCruce(v, s) {
  const c = puntoS(v, s), m = medio(v.tipo, v.n[c.k]);
  const R = m + 18, H = c.y + CRUCE.alto;
  const I = { v, s, x: c.x, z: c.z, ux: c.nz, uz: -c.nx, nx: c.nx, nz: c.nz, R, Ri: R - CRUCE.ancho / 2, Ro: R + CRUCE.ancho / 2, y: H, m, rampas: [] };
  // cada sentido (sg): su salida (sube de la carretera a la glorieta) y su incorporación (baja); se tocan en el lado de la
  // glorieta, tangentes a ella. Los primeros metros del ramal van a ras, apartándose: si sigues por tu carril, no subes.
  for (const sg of [1, -1]) for (const sal of [true, false]) {
    const pts = [];
    for (let q = 0; q <= 30; q++) {
      const t = q / 30, along = sal ? -CRUCE.L * (1 - t) : CRUCE.L * t, e = sal ? t : 1 - t;
      const p = puntoS(v, s + sg * along), lat = (m - 2) + (R - (m - 2)) * suave(e / 0.55);
      pts.push([p.x + p.nx * sg * lat, p.z + p.nz * sg * lat, p.y + (H - p.y) * suave((e - 0.3) / 0.7), p.y]);
    }
    const r = { tipo: 'rampa', pts, ancho: CRUCE.rampa, sg, sal, cruce: I };
    I.rampas.push(r);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    indexarPlat(r, x0 - CRUCE.rampa, z0 - CRUCE.rampa, x1 + CRUCE.rampa, z1 + CRUCE.rampa);
  }
  I.pilas = [50, 90, 130, -50, -90, -130].map((g) => { const a = g * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); return [I.x + (I.ux * ca + I.nx * sa) * R, I.z + (I.uz * ca + I.nz * sa) * R]; });
  I.anillo = { tipo: 'anillo', cruce: I, y: H };
  indexarPlat(I.anillo, c.x - I.Ro - 1, c.z - I.Ro - 1, c.x + I.Ro + 1, c.z + I.Ro + 1);
  W.cruces.push(I);
  W.piezas.push({ tipo: 'cruce', cruce: I, cx: c.x, cz: c.z, r: CRUCE.L + 60, malla: null });
}
// Lo que hay elevado en (x, z): la glorieta o un ramal, con su altura.
function plataformasEn(x, z, margen = 0.3) {
  const l = W.hashPlat.get(clave(Math.floor(x / CEL), Math.floor(z / CEL)));
  if (!l) return [];
  const out = [];
  for (const P of l) {
    if (P.tipo === 'anillo') {
      const I = P.cruce, r = Math.hypot(x - I.x, z - I.z);
      if (r >= I.Ri - 0.3 && r <= I.Ro + 0.3) out.push({ tipo: 'anillo', y: P.y, P, r });
      continue;
    }
    let mejor = null;
    for (let q = 0; q < P.pts.length - 1; q++) {
      const [ax, az, ay] = P.pts[q], [bx, bz, by] = P.pts[q + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = lim(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < P.ancho / 2 + margen && (!mejor || d < mejor.d)) mejor = { tipo: 'rampa', y: ay + (by - ay) * t, P, d, px, pz, alto: ay + (by - ay) * t - (P.pts[q][3] + (P.pts[q + 1][3] - P.pts[q][3]) * t) };
    }
    if (mejor) out.push(mejor);
  }
  return out;
}
// Pretiles: en la glorieta (menos donde llegan los ramales) y en los ramales cuando ya van altos.
function pretiles(o, empujar) {
  const P = o.plat;
  if (!P || o.aire) return;
  if (P.tipo === 'anillo') {
    const I = P.P.cruce, dx = o.x - I.x, dz = o.z - I.z, r = Math.hypot(dx, dz) || 1, ux = dx / r, uz = dz / r;
    const hueco = Math.abs(ux * I.nx + uz * I.nz) > CRUCE.hueco;
    if (r > I.Ro - 1.1 && !hueco) empujar(-ux, -uz, r - (I.Ro - 1.1));
    if (r < I.Ri + 1.1) empujar(ux, uz, I.Ri + 1.1 - r);
  } else if (P.tipo === 'rampa' && P.alto > 1.2 && P.d > P.P.ancho / 2 - 1.1) {
    const nx = (P.px - o.x) / (P.d || 1), nz = (P.pz - o.z) / (P.d || 1);
    empujar(nx, nz, P.d - (P.P.ancho / 2 - 1.1));
  }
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
  for (const b of t.barro) b.push(altura(b[0], b[1]));
  // los caminos, en tramos de ~18 m pegados al terreno (para dibujarlos)
  t.trazos = t.caminos.map((c) => {
    const out = [];
    for (let q = 0; q < c.length - 1; q++) for (let u = 0; u < 4; u++) {
      const x = c[q][0] + (c[q + 1][0] - c[q][0]) * u / 4, z = c[q][1] + (c[q + 1][1] - c[q][1]) * u / 4;
      out.push([x, z, altura(x, z)]);
    }
    const f = c[c.length - 1]; out.push([f[0], f[1], altura(f[0], f[1])]);
    return out;
  });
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
        // asiento: la esquina más baja (así no queda en el aire en las cuestas)
        const y0 = Math.min(altura(wx - hx, wz - hz), altura(wx + hx, wz - hz), altura(wx - hx, wz + hz), altura(wx + hx, wz + hz));
        t.casas.push([wx, wz, hx, hz, alto, rnd(), y0]);
      }
    }
  }
  // árboles (encinas): más cerca de los espacios Red Natura 2000
  let n = 34;
  for (const e of W.espacios) if (Math.hypot(e.x - cx, e.z - cz) < 1500) { n = 130; break; }
  for (let k = 0; k < n; k++) {
    const x = x0 + rnd() * TROZO, z = z0 + rnd() * TROZO, s = 0.8 + rnd() * 0.7;
    if (puebloEn(x, z) || !libreDeCarretera(x, z, 6) || rioEn(x, z) || enCamino(x, z, 4, t) || gasEn(x, z, 40)) continue;
    if (W.espacios.some((e) => Math.abs(e.x - x) < 30 && Math.abs(e.z - z) < 30)) continue;      // claro del campamento
    t.arboles.push([x, z, s, rnd(), altura(x, z)]);
  }
  return t;
}
function libreDeCarretera(x, z, margen) {
  for (const [dx, dz] of [[0, 0], [margen, 0], [-margen, 0], [0, margen], [0, -margen]]) if (carreteraEn(x + dx, z + dz) || plataformasEn(x + dx, z + dz).length) return false;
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
  sueloCerca: new THREE.MeshLambertMaterial({ vertexColors: true, map: texSuelo, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
};
// la textura del suelo va en coordenadas del mundo (uv = x/7, z/7 en las tiras; en los tableros, las de la geometría)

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
  negro: C('#1c1c1c'), agua: C('#3f7fb3'), orilla: C('#6b553a') };

function normalEn(v, k) {
  const a = Math.max(0, k - 1), b = Math.min(v.x.length - 1, k + 1);
  const dx = v.x[b] - v.x[a], dz = v.z[b] - v.z[a], l = Math.hypot(dx, dz) || 1;
  return [-dz / l, dx / l];
}
// La glorieta (tablero, pretiles, pilas) y sus cuatro ramales con muros hasta el suelo, y los carteles.
function construirCruce(I) {
  const T = new Tiras(Math.round(I.x), Math.round(I.z)), L = new Tiras(T.cx, T.cz);
  const H = I.y, N = 64, GRIS = C('#a8a49c'), GRIS2 = C('#8d8a84');
  const en = (r, ang) => { const ca = Math.cos(ang), sa = Math.sin(ang); return [I.x + (I.ux * ca + I.nx * sa) * r, I.z + (I.uz * ca + I.nz * sa) * r]; };
  const hueco = (ang) => Math.abs(Math.sin(ang)) > CRUCE.hueco;     // donde llegan los ramales (a los lados)
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    const [ix0, iz0] = en(I.Ri, a0), [ix1, iz1] = en(I.Ri, a1), [ox0, oz0] = en(I.Ro, a0), [ox1, oz1] = en(I.Ro, a1);
    T.quad([ix0, H, iz0], [ox0, H, oz0], [ox1, H, oz1], [ix1, H, iz1], COL.asfalto);
    L.quad([ix0, H - 1.3, iz0], [ix1, H - 1.3, iz1], [ox1, H - 1.3, oz1], [ox0, H - 1.3, oz0], GRIS2);       // por debajo
    L.quad([ox0, H, oz0], [ox0, H - 1.3, oz0], [ox1, H - 1.3, oz1], [ox1, H, oz1], GRIS);
    L.quad([ix0, H - 1.3, iz0], [ix0, H, iz0], [ix1, H, iz1], [ix1, H - 1.3, iz1], GRIS);
    // pretiles (el de fuera, abierto donde entran los ramales) y las rayas de los bordes
    const muro = (r0, r1) => {
      const [a, b] = en(r0, a0), [c, d] = en(r0, a1), [e, f] = en(r1, a0), [g, h] = en(r1, a1);
      L.quad([a, H, b], [a, H + 0.9, b], [c, H + 0.9, d], [c, H, d], GRIS); L.quad([e, H + 0.9, f], [e, H, f], [g, H, h], [g, H + 0.9, h], GRIS);
      L.quad([a, H + 0.9, b], [e, H + 0.9, f], [g, H + 0.9, h], [c, H + 0.9, d], GRIS);
    };
    muro(I.Ri, I.Ri + 0.3);
    if (!hueco((a0 + a1) / 2)) { muro(I.Ro - 0.3, I.Ro); const [p, q] = en(I.Ro - 0.6, a0), [r, t] = en(I.Ro - 0.6, a1), [p2, q2] = en(I.Ro - 0.75, a0), [r2, t2] = en(I.Ro - 0.75, a1); L.quad([p2, H + 0.012, q2], [p, H + 0.012, q], [r, H + 0.012, t], [r2, H + 0.012, t2], COL.blanco); }
    const [p, q] = en(I.Ri + 0.6, a0), [r, t] = en(I.Ri + 0.6, a1), [p2, q2] = en(I.Ri + 0.75, a0), [r2, t2] = en(I.Ri + 0.75, a1);
    L.quad([p, H + 0.012, q], [p2, H + 0.012, q2], [r2, H + 0.012, t2], [r, H + 0.012, t], COL.blanco);
  }
  // pilas: a los lados, fuera de las calzadas
  for (const g of [50, 90, 130, -50, -90, -130]) {
    const [x, z] = en(I.R, g * Math.PI / 180), y0 = altura(x, z) - 1;
    poste(L, x, z, 0.8, H - 1.3 - y0, GRIS2, y0);
  }
  // ramales: tablero, rayas de borde, muros hasta el suelo y pretiles cuando ya van altos
  for (const R of I.rampas) {
    const P = R.pts, w = R.ancho / 2;
    for (let q = 0; q < P.length - 1; q++) {
      const [ax, az, ay, ar] = P[q], [bx, bz, by, br] = P[q + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const A = (o, y) => [ax + nx * o, y, az + nz * o], B = (o, y) => [bx + nx * o, y, bz + nz * o];
      T.quad(A(-w, ay), A(w, ay), B(w, by), B(-w, by), COL.asfalto);
      for (const o of [-w + 0.5, w - 0.65]) L.quad(A(o, ay + 0.012), A(o + 0.15, ay + 0.012), B(o + 0.15, by + 0.012), B(o, by + 0.012), COL.blanco);
      if (Math.max(ay - ar, by - br) > 0.4) for (const o of [-w, w]) {
        const ya = altura(ax + nx * o, az + nz * o) - 1, yb = altura(bx + nx * o, bz + nz * o) - 1;
        L.quad(A(o, ya), A(o, ay), B(o, by), B(o, yb), GRIS2);
        if (Math.min(ay - ar, by - br) > 1.2) {
          const s = Math.sign(o);
          L.quad(A(o, ay), A(o, ay + 0.9), B(o, by + 0.9), B(o, by), GRIS); L.quad(A(o - s * 0.3, ay + 0.9), A(o - s * 0.3, ay), B(o - s * 0.3, by), B(o - s * 0.3, by + 0.9), GRIS);
          L.quad(A(o, ay + 0.9), A(o - s * 0.3, ay + 0.9), B(o - s * 0.3, by + 0.9), B(o, by + 0.9), GRIS);
        }
      }
    }
  }
  const g = new THREE.Group();
  const m1 = T.malla(MAT.asfalto), m2 = L.malla(MAT.lineas);
  if (m1) { m1.receiveShadow = true; m1.castShadow = true; g.add(m1); }
  if (m2) { m2.castShadow = true; m2.receiveShadow = true; g.add(m2); }
  // carteles azules antes de cada salida (y uno pequeño en la glorieta)
  for (const sg of [1, -1]) {
    const p = puntoS(I.v, I.s - sg * (CRUCE.L + 80)), fx = I.ux * sg, fz = I.uz * sg;
    g.add(panel('↻ Cambio de sentido  ·  100 m', p.x + p.nx * sg * (I.m + 3), p.y, p.z + p.nz * sg * (I.m + 3), Math.atan2(-fx, -fz)));
  }
  return g;
}
const PANEL = new Map();
function panel(texto, x, y, z, ang) {
  let tex = PANEL.get(texto);
  if (!tex) {
    const c = document.createElement('canvas'), k = c.getContext('2d'), alto = 96;
    k.font = `bold ${alto * 0.5}px Arial, Helvetica, sans-serif`;
    const w = Math.ceil(k.measureText(texto).width + alto * 0.8);
    c.width = w; c.height = alto;
    k.fillStyle = '#1d5fb4'; k.fillRect(0, 0, w, alto); k.strokeStyle = '#fff'; k.lineWidth = 6; k.strokeRect(6, 6, w - 12, alto - 12);
    k.font = `bold ${alto * 0.5}px Arial, Helvetica, sans-serif`; k.fillStyle = '#fff'; k.textBaseline = 'middle'; k.textAlign = 'center';
    k.fillText(texto, w / 2, alto / 2 + 2);
    tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData = { asp: w / alto };
    PANEL.set(texto, tex);
  }
  const G = new THREE.Group(), alto = 1.6, ancho = alto * tex.userData.asp;
  // por delante el texto; por detrás, chapa gris (con DoubleSide se leía en espejo desde el otro sentido)
  const geo = new THREE.PlaneGeometry(ancho, alto), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex }));
  m.position.y = 3.2; G.add(m);
  const dorso = new THREE.Mesh(geo, MAT_G.pilar); dorso.position.y = 3.2; dorso.rotation.y = Math.PI; G.add(dorso);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(GEO_CAJA, MAT_G.pilar); p.scale.set(0.12, 3.2, 0.12); p.position.set(s * ancho * 0.4, 1.6, 0); G.add(p); }
  G.position.set(x, y, z); G.rotation.y = ang;
  return G;
}

function construirPieza(P) {
  if (P.tipo === 'cruce') return construirCruce(P.cruce);
  const { v, a, b } = P, T = new Tiras(Math.round(P.cx), Math.round(P.cz)), L = new Tiras(T.cx, T.cz);
  const y0 = P.tipo === 'rio' ? 0 : v.yo;
  // y: altura sobre la rasante de ese punto
  const pt = (k, o, y) => { const [nx, nz] = normalEn(v, k); return [v.x[k] + nx * o, v.y[k] + y0 + y, v.z[k] + nz * o]; };
  const tira = (M, k, o0, o1, y, col) => M.quad(pt(k, o0, y), pt(k, o1, y), pt(k + 1, o1, y), pt(k + 1, o0, y), col);
  if (P.tipo === 'rio') {
    // la orilla baja hacia el agua (así no la tapa la vega)
    for (let k = a; k < b; k++) {
      for (const sg of [-1, 1]) T.quad(pt(k, sg * ORILLA, 1.1), pt(k, sg * RIO, 0.0), pt(k + 1, sg * RIO, 0.0), pt(k + 1, sg * ORILLA, 1.1), COL.orilla);
      tira(T, k, -RIO, RIO, 0.03, COL.agua);
    }
    const g = new THREE.Group(), m = T.malla(MAT.agua); if (m) { m.receiveShadow = true; g.add(m); }
    return g;
  }
  const y = 0, yl = 0.012, nac = v.tipo === 'nacional', asf = v.tipo === 'autopista' ? COL.autopista : COL.asfalto;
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
      // la mediana, de hierba y sin muro: se puede cruzar (con cuidado)
      tira(T, k, -(MED - 1), MED - 1, y - 0.01, COL.mediana);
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
        const P0 = [A[0] + (B[0] - A[0]) * t0, A[1] + (B[1] - A[1]) * t0, A[2] + (B[2] - A[2]) * t0];
        const P1 = [A[0] + (B[0] - A[0]) * t1, A[1] + (B[1] - A[1]) * t1, A[2] + (B[2] - A[2]) * t1];
        L.quad([P0[0] - nx * 0.08, P0[1], P0[2] - nz * 0.08], [P0[0] + nx * 0.08, P0[1], P0[2] + nz * 0.08],
          [P1[0] + nx * 0.08, P1[1], P1[2] + nz * 0.08], [P1[0] - nx * 0.08, P1[1], P1[2] - nz * 0.08], COL.blanco);
      }
    }
    // hitos de arista cada 50 m a los dos lados
    for (let m0 = Math.ceil(s0 / 50) * 50; m0 < s1; m0 += 50) {
      const t = (m0 - s0) / len, out = medio(v.tipo, n) + 0.7, [nx, nz] = normalEn(v, k), yp = alturaVia(v, k, t) + v.yo;
      for (const s of [-1, 1]) {
        const x = v.x[k] + (v.x[k + 1] - v.x[k]) * t + nx * out * s, z = v.z[k] + (v.z[k + 1] - v.z[k]) * t + nz * out * s;
        poste(L, x, z, 0.07, 1.0, COL.blanco, yp); poste(L, x, z, 0.075, 0.3, COL.negro, yp + 0.72);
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

// suelo: dos tableros con el relieve que te siguen, uno lejano (vértices cada 80 m) y otro cercano (cada 16 m, para que
// se vean los taludes de la carretera), con parcelas de colores (cereal, barbecho, dehesa…) por vértice. El lejano se
// hunde un poco donde lo tapa el cercano.
const SUELO = 4800, SEGS = 60, PASO = SUELO / SEGS;
const CERCA = 1024, SEGC = 64, PASOC = CERCA / SEGC;
const PARCELAS = ['#c9b56e', '#b9a160', '#a6a85c', '#94a052', '#8f7a52', '#c2a873', '#a99a63'].map((h) => new THREE.Color(h));
function tablero(lado, segs, mat) {
  const g = new THREE.PlaneGeometry(lado, lado, segs, segs); g.rotateX(-Math.PI / 2);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  g.userData.x0 = Float32Array.from({ length: g.attributes.position.count }, (_, i) => g.attributes.position.getX(i));
  g.userData.z0 = Float32Array.from({ length: g.attributes.position.count }, (_, i) => g.attributes.position.getZ(i));
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.en = [NaN, NaN]; m.frustumCulled = false;
  scene.add(m);
  return m;
}
const lejano = tablero(SUELO, SEGS, MAT.suelo), cercano = tablero(CERCA, SEGC, MAT.sueloCerca);
function colorCampo(x, z, out) {
  const wx = x + 260 * ruido(x / 700, z / 700, 11), wz = z + 260 * ruido(x / 650, z / 650, 12);
  const c = PARCELAS[Math.floor(hash(Math.floor(wx / 240), Math.floor(wz / 190), 13) * PARCELAS.length)];
  const k = 0.92 + ruido(x / 60, z / 60, 14) * 0.16;
  out[0] = c.r * k; out[1] = c.g * k; out[2] = c.b * k;
  const p = puebloEn(x, z);
  if (p) { const f = 1 - Math.hypot(p.x - x, p.z - z) / p.r; if (f > 0) { const g = Math.min(1, f * 3); out[0] += (0.6 - out[0]) * g; out[1] += (0.58 - out[1]) * g; out[2] += (0.55 - out[2]) * g; } }
}
function rehacerTablero(T, sx, sz, hundir) {
  T.userData.en = [sx, sz]; T.position.set(sx, 0, sz);
  const g = T.geometry, p = g.attributes.position, c = g.attributes.color, uv = g.attributes.uv, X = g.userData.x0, Z = g.userData.z0, o = [0, 0, 0];
  const [cx, cz] = cercano.userData.en, mitad = CERCA / 2 - PASOC;
  for (let i = 0; i < p.count; i++) {
    const x = sx + X[i], z = sz + Z[i];
    let y = altura(x, z);
    if (hundir && Math.abs(x - cx) < mitad && Math.abs(z - cz) < mitad) y -= 3;
    p.setY(i, y); uv.setXY(i, x / 40, z / 40);              // la textura, pegada al mundo (no se mueve con el tablero)
    colorCampo(x, z, o); c.setXYZ(i, o[0], o[1], o[2]);
  }
  p.needsUpdate = true; c.needsUpdate = true; uv.needsUpdate = true;
  g.computeVertexNormals();
}
function moverSuelo(x, z, todo) {
  const cx = Math.round(x / (PASOC * 3)) * PASOC * 3, cz = Math.round(z / (PASOC * 3)) * PASOC * 3;
  let cambia = false;
  if (todo || cx !== cercano.userData.en[0] || cz !== cercano.userData.en[1]) { rehacerTablero(cercano, cx, cz, false); cambia = true; }
  const sx = Math.round(x / PASO) * PASO, sz = Math.round(z / PASO) * PASO;
  if (todo || cambia || sx !== lejano.userData.en[0] || sz !== lejano.userData.en[1]) rehacerTablero(lejano, sx, sz, true);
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
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), QY = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), CC = new THREE.Color();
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
    for (const [ax, az, s, r, ay] of t.arboles) {
      if (nt >= 9000) break;
      M4.compose(V3.set(ax, ay - 0.2, az), Q.setFromAxisAngle(V3.clone().set(0, 1, 0), r * 6.28), S3.set(s, s * (0.85 + r * 0.3), s));
      tronco.setMatrixAt(nt, M4); copa.setMatrixAt(nt, M4);
      tronco.setColorAt(nt, CC.set('#5a4532')); copa.setColorAt(nt, CC.setHSL(0.22 + r * 0.06, 0.35, 0.22 + r * 0.08));
      nt++;
    }
    for (const [cx, cz, hx, hz, alto, r, cy] of t.casas) {
      if (nc >= 16000) break;
      // las paredes bajan un poco más (la cuesta) y el tejado va encima de la parte más alta
      const zocalo = Math.max(0.6, altura(cx, cz) - cy + 0.6);
      M4.compose(V3.set(cx, cy - 0.6, cz), Q.identity(), S3.set(hx * 2, alto + zocalo, hz * 2));
      paredes.setMatrixAt(nc, M4); paredes.setColorAt(nc, PAREDES[Math.floor(r * PAREDES.length)]);
      const tejado = alto < 13 ? 1 : 0;
      M4.compose(V3.set(cx, cy - 0.6 + alto + zocalo, cz), Q.identity(), S3.set(hx * 2.05 * tejado, 2.4 * tejado + 0.001, hz * 2.05 * tejado));
      tejados.setMatrixAt(nc, M4); tejados.setColorAt(nc, CC.setHSL(0.03 + r * 0.02, 0.55, 0.38 + r * 0.08));
      nc++;
    }
    for (const [bx, bz, r, by] of t.barro) {
      if (nb >= 1200) break;
      M4.compose(V3.set(bx, by + 0.06, bz), Q.identity(), S3.set(r, 1, r * 0.8));
      charcos.setMatrixAt(nb, M4); charcos.setColorAt(nb, CC.set('#ffffff')); nb++;
    }
    for (const c of t.trazos) for (let q = 0; q < c.length - 1; q++) {
      const [ax, az, ay] = c[q], [bx, bz, by] = c[q + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l * 2.6, nz = dx / l * 2.6;
      caminos.quad([ax - nx, ay + 0.08, az - nz], [ax + nx, ay + 0.08, az + nz], [bx + nx, by + 0.08, bz + nz], [bx - nx, by + 0.08, bz - nz], [1, 1, 1]);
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
  y: 0, h: 0, vy: 0, aire: false, plat: null, normal: new THREE.Vector3(0, 1, 0),
  cabeceo: 0, balanceo: 0, ruedaGiro: 0, golpeT: 0, puntos: 0, derrape: 0, derrapeT: 0, mult: 1, total: 0 };
// Coloca la furgo en el suelo de donde esté (al empezar o al volver a la carretera).
function posar() { const p = pisoEn(coche.x, coche.z); coche.h = p.y; coche.vy = 0; coche.aire = false; coche.plat = p.plat; }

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
  const y = alturaVia(v, k, t) + v.yo, pend = Math.atan2((v.y[k + 1] - v.y[k]) * c.dir, l);
  return { x: x - dz / l * off, z: z + dx / l * off, a: Math.atan2(dz * c.dir, dx * c.dir), y, pend };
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
    c.x = p.x; c.z = p.z; c.y = p.y;
    c.a += Math.atan2(Math.sin(p.a - c.a), Math.cos(p.a - c.a)) * Math.min(1, dt * 6);
    c.malla.position.set(c.x, p.y, c.z); c.malla.rotation.set(0, -c.a, p.pend);
  }
}

// ------------------------------------------------------------------ entradas: teclado, mando y dedos

const tecla = {}, dedo = {};
const MAPA_TECLAS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'freno', KeyS: 'freno', ArrowLeft: 'izq', KeyA: 'izq', ArrowRight: 'der', KeyD: 'der', Space: 'mano', ShiftLeft: 'correr', ShiftRight: 'correr' };
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const n = MAPA_TECLAS[e.code];
  if (n && jugando) { tecla[n] = true; e.preventDefault(); }
  if (e.repeat) return;
  if (dialogoAbierto && ['KeyE', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); seguirDialogo(); return; }
  if (e.code === 'KeyC') cambiarCamara();
  if ((e.code === 'KeyE' || e.code === 'Enter') && jugando) { e.preventDefault(); accion(); }
  if (e.code === 'KeyR') volverACarretera();
  if (e.code === 'KeyO') alternarSonido();
  if (e.code === 'KeyM' && (jugando || mapaAbierto)) { e.preventDefault(); alternarMapa(); }
  if (mapaAbierto) {
    if (e.code === 'Escape') cerrarMapa();
    const paso = 60 / MV.esc;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { MV.x -= paso; pintarMapa(); }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { MV.x += paso; pintarMapa(); }
    if (e.code === 'ArrowUp' || e.code === 'KeyW') { MV.z -= paso; pintarMapa(); }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { MV.z += paso; pintarMapa(); }
    if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') zoomMapa(1.5);
    if (e.key === '-' || e.code === 'NumpadSubtract') zoomMapa(1 / 1.5);
    if (e.code === 'Enter' || e.code === 'KeyE') ponerDestino(MV.x, MV.z);
    return;
  }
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
  let mano = !!(tecla.mano || dedo.mano), analogico = false, ejeY = 0;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p) continue;
    const b = (i) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
    const eje = p.axes[0] || 0;
    if (Math.abs(eje) > 0.12) { giro = eje; analogico = true; }
    gas = Math.max(gas, b(7), b(12) ? 1 : 0); freno = Math.max(freno, b(6), b(13) ? 1 : 0);
    if (b(14)) giro = -1; if (b(15)) giro = 1;
    mano = mano || b(0) > 0.5 || b(5) > 0.5;
    if (Math.abs(p.axes[1] || 0) > 0.15) ejeY = -p.axes[1];
    const ahora = { cam: b(3) > 0.5, carretera: b(2) > 0.5, menu: b(9) > 0.5, accion: b(1) > 0.5, cruz: b(0) > 0.5, mapa: b(8) > 0.5 };
    if (ahora.accion && !mandoAntes.accion && jugando) accion();
    if (ahora.cruz && !mandoAntes.cruz && dialogoAbierto) seguirDialogo();
    if (ahora.mapa && !mandoAntes.mapa) alternarMapa();
    if (ahora.cam && !mandoAntes.cam) cambiarCamara();
    if (ahora.carretera && !mandoAntes.carretera) volverACarretera();
    if (ahora.menu && !mandoAntes.menu && jugando) abrirMenu();
    mandoAntes = ahora;
    if (gas || freno) iniciarSonido();
    break;
  }
  return { gas, freno, giro, mano, analogico, ejeY, correr: !!tecla.correr };
}

// ------------------------------------------------------------------ física arcade

function fisica(dt, ent) {
  const s = coche.plat && !coche.aire ? { tipo: 'nacional', plat: coche.plat } : superficie(coche.x, coche.z), sup = SUP[s.tipo];
  coche.sup = s.tipo; coche.via = s.via ? s.via.v : coche.via && s.tipo === 'calle' ? coche.via : null; coche.aqui = s;
  const fx = Math.cos(coche.a), fz = Math.sin(coche.a), rx = -fz, rz = fx;
  let vF = coche.vx * fx + coche.vz * fz, vR = coche.vx * rx + coche.vz * rz;
  const vmax = VMAX * sup.vel * (1 - 0.5 * J.danio / 100) * (J.danio >= 100 ? 0.6 : 1), antes = vF;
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
  // cuesta: arriba frena y abajo empuja (la gravedad, a lo arcade)
  if (!coche.aire) {
    const yF = pisoEn(coche.x + nfx * 1.6, coche.z + nfz * 1.6, coche.h).y, yB = pisoEn(coche.x - nfx * 1.6, coche.z - nfz * 1.6, coche.h).y;
    const pend = lim((yF - yB) / 3.2, -0.6, 0.6);
    coche.vx -= nfx * 9.8 * pend * 0.75 * dt; coche.vz -= nfz * 9.8 * pend * 0.75 * dt;
  }
  const ax = coche.x, az = coche.z;
  coche.x += coche.vx * dt; coche.z += coche.vz * dt;
  chocar(ax, az);
  vertical(dt);
  // aspecto: balanceo en curva, cabeceo al acelerar o frenar, botes fuera del asfalto
  coche.balanceo += (lim(-coche.yaw * v * 0.012, -0.09, 0.09) - coche.balanceo) * Math.min(1, dt * 5);
  coche.cabeceo += (lim((vF - antes) / Math.max(dt, 1e-3) * 0.006, -0.06, 0.05) - coche.cabeceo) * Math.min(1, dt * 6);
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

// Arriba y abajo: pegada al suelo mientras el suelo no caiga más rápido que ella; si cae (un cambio de rasante, el
// borde de una glorieta), vuela y aterriza.
function vertical(dt) {
  const p = pisoEn(coche.x, coche.z, coche.h);
  if (coche.aire) {
    coche.vy -= 9.8 * dt; coche.h += coche.vy * dt;
    if (coche.h <= p.y) {
      if (coche.vy < -7) { coche.golpeT = Math.min(0.7, -coche.vy / 25); sonarGolpe(-coche.vy); golpear(-coche.vy * 0.8); avisar(coche.vy < -12 ? '¡PUMBA! Menudo aterrizaje' : 'Aterrizaje', 1200); }
      coche.h = p.y; coche.vy = 0; coche.aire = false;
    }
    coche.plat = p.plat;
    return;
  }
  const previsto = coche.h + coche.vy * dt - 9.8 * dt * dt;
  if (p.y < previsto - 0.08 && p.y < coche.h - 0.35) { coche.aire = true; coche.h = previsto; coche.vy -= 9.8 * dt; return; }
  coche.vy = lim((p.y - coche.h) / Math.max(dt, 1e-3), -40, 40);
  coche.h = p.y; coche.plat = p.plat;
}
// La inclinación de la furgo: la del suelo bajo sus cuatro ruedas (en el aire, poco a poco a plano).
const UP = new THREE.Vector3(0, 1, 0), VN = new THREE.Vector3(), VT = new THREE.Vector3(), VR = new THREE.Vector3();
function inclinacion(dt) {
  if (coche.aire) VN.set(0, 1, 0);
  else {
    const fx = Math.cos(coche.a), fz = Math.sin(coche.a), y = coche.h;
    const yF = pisoEn(coche.x + fx * 1.6, coche.z + fz * 1.6, y).y, yB = pisoEn(coche.x - fx * 1.6, coche.z - fz * 1.6, y).y;
    const yD = pisoEn(coche.x - fz * 0.95, coche.z + fx * 0.95, y).y, yI = pisoEn(coche.x + fz * 0.95, coche.z - fx * 0.95, y).y;
    VT.set(fx * 3.2, yF - yB, fz * 3.2); VR.set(-fz * 1.9, yD - yI, fx * 1.9);
    VN.crossVectors(VR, VT).normalize(); if (VN.y < 0) VN.negate();
  }
  coche.normal.lerp(VN, Math.min(1, dt * 10)).normalize();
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

// Dos cajas orientadas (centro, ángulo, media longitud, media anchura): lo que hay que mover la primera para sacarla de
// la segunda (separación por ejes), o null si no se tocan.
function cajas(ax, az, aa, al, aw, bx, bz, ba, bl, bw) {
  const ejes = [[Math.cos(aa), Math.sin(aa)], [-Math.sin(aa), Math.cos(aa)], [Math.cos(ba), Math.sin(ba)], [-Math.sin(ba), Math.cos(ba)]];
  const [fa, ra, fb, rb] = ejes, dx = ax - bx, dz = az - bz;
  let mejor = null;
  for (const [ux, uz] of ejes) {
    const pa = al * Math.abs(fa[0] * ux + fa[1] * uz) + aw * Math.abs(ra[0] * ux + ra[1] * uz);
    const pb = bl * Math.abs(fb[0] * ux + fb[1] * uz) + bw * Math.abs(rb[0] * ux + rb[1] * uz);
    const dist = dx * ux + dz * uz, pen = pa + pb - Math.abs(dist);
    if (pen <= 0) return null;
    if (!mejor || pen < mejor.pen) mejor = { nx: ux * (Math.sign(dist) || 1), nz: uz * (Math.sign(dist) || 1), pen };
  }
  return mejor;
}
const FURGO = { l: 2.45, w: 1.02 }, TURISMO = { l: 2.3, w: 0.97 };
// choques: árboles, casas, gasolineras, coches, terraplenes de los ramales y pilas (la mediana no tiene muro: se cruza)
function chocar(ax, az) {
  let golpe = 0;
  const empujar = (nx, nz, pen) => {
    coche.x += nx * pen; coche.z += nz * pen;
    const vn = coche.vx * nx + coche.vz * nz;
    if (vn < 0) { coche.vx -= vn * nx * 1.35; coche.vz -= vn * nz * 1.35; golpe = Math.max(golpe, -vn); }
  };
  const R = 1.4;
  for (const t of vecinos(coche.x, coche.z)) {
    for (const [x, z, s, , ty] of t.arboles) {
      const dx = coche.x - x, dz = coche.z - z;
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || coche.h > ty + 4) continue;       // por encima (una rampa), no choca
      const d = Math.hypot(dx, dz), r = R + 0.4 * s;
      if (d < r && d > 0.01) empujar(dx / d, dz / d, r - d);
    }
    for (const [x, z, hx, hz, alto, , cy] of t.casas) {
      if (coche.h > cy + alto + 2) continue;
      const dx = coche.x - x, dz = coche.z - z, px = hx + R - Math.abs(dx), pz = hz + R - Math.abs(dz);
      if (px > 0 && pz > 0) { if (px < pz) empujar(Math.sign(dx), 0, px); else empujar(0, Math.sign(dz), pz); }
    }
  }
  for (const g of W.gas) {
    if (Math.abs(g.x - coche.x) > 30 || Math.abs(g.z - coche.z) > 30) continue;
    for (const [x, z, r] of g.solidos) { const dx = coche.x - x, dz = coche.z - z, d = Math.hypot(dx, dz); if (d < r + R && d > 0.01) empujar(dx / d, dz / d, r + R - d); }
  }
  for (const t of W.talleres) {
    if (!t.caja || Math.abs(t.x - coche.x) > 30 || Math.abs(t.z - coche.z) > 30) continue;
    const k = cajas(coche.x, coche.z, coche.a, FURGO.l, FURGO.w, ...t.caja);
    if (k) empujar(k.nx, k.nz, k.pen);
  }
  for (const c of trafico) {
    if (!c.v || Math.abs(c.x - coche.x) > 7 || Math.abs(c.z - coche.z) > 7 || Math.abs((c.y ?? coche.h) - coche.h) > 2) continue;
    const k = cajas(coche.x, coche.z, coche.a, FURGO.l, FURGO.w, c.x, c.z, c.a, TURISMO.l, TURISMO.w);
    if (k) {
      const cvx = Math.cos(c.a) * c.vel, cvz = Math.sin(c.a) * c.vel, rel = (coche.vx - cvx) * k.nx + (coche.vz - cvz) * k.nz;
      coche.x += k.nx * k.pen; coche.z += k.nz * k.pen;
      if (rel < 0) {                                              // rebote con lo que se acercaban (y el coche lo nota)
        coche.vx -= rel * k.nx * 1.25; coche.vz -= rel * k.nz * 1.25;
        golpe = Math.max(golpe, -rel * 0.8);
        if (-rel > 4) { c.parado = -rel > 12 ? 20 : 3 + Math.random() * 2; c.vel *= 0.4; }   // siniestro: se queda un rato
      }
    }
  }
  // los ramales altos son terraplenes: no se pasa por debajo; las pilas de la glorieta, tampoco
  for (const P of plataformasEn(coche.x, coche.z, 1.6)) {
    if (P.tipo !== 'rampa' || P.alto < 0.4 || P.y - coche.h < 0.6 || P.d < 0.01) continue;
    empujar((coche.x - P.px) / P.d, (coche.z - P.pz) / P.d, P.P.ancho / 2 + 1.6 - P.d);
  }
  for (const I of W.cruces) {
    if (Math.abs(I.x - coche.x) > 60 || Math.abs(I.z - coche.z) > 60) continue;
    for (const [x, z] of I.pilas) { const dx = coche.x - x, dz = coche.z - z, d = Math.hypot(dx, dz); if (d < 2.2 && d > 0.01) empujar(dx / d, dz / d, 2.2 - d); }
  }
  pretiles(coche, empujar);
  golpear(golpe);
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
function emitir(x, z, col, cuanto, vel, y = coche.h) {
  const n = Math.min(4, Math.floor(cuanto) + (Math.random() < cuanto % 1 ? 1 : 0));
  const pos = polvo.p.geometry.attributes.position, c = polvo.p.geometry.attributes.color;
  for (let k = 0; k < n; k++) {
    const i = polvo.i = (polvo.i + 1) % NP;
    pos.setXYZ(i, x + (Math.random() - 0.5) * 1.6, y + 0.3 + Math.random() * 0.4, z + (Math.random() - 0.5) * 1.6);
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
    const pos = rodadas.m.geometry.attributes.position, y = coche.h + 0.05;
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
function cambiarCamara() { if (J.modo === 'pie') { camYaw += Math.PI / 2; return; } camIdx = (camIdx + 1) % CAMARAS.length; avisar(`🎥 Cámara: ${CAMARAS[camIdx].nombre}`, 1200); }
function moverCamara(dt, primera) {
  const C0 = CAMARAS[camIdx], v = Math.hypot(coche.vx, coche.vz);
  // mira entre hacia dónde apunta la furgo y hacia dónde va (así se ve el derrape)
  const dirVel = Math.atan2(coche.vz, coche.vx), mezcla = lim(v / 15, 0, 0.45);
  let objetivo = coche.a + Math.atan2(Math.sin(dirVel - coche.a), Math.cos(dirVel - coche.a)) * (Math.cos(dirVel - coche.a) > 0 ? mezcla : 0);
  if (primera) camDir = objetivo;
  camDir += Math.atan2(Math.sin(objetivo - camDir), Math.cos(objetivo - camDir)) * Math.min(1, dt * (camIdx === 2 ? 12 : 4.5));
  const fx = Math.cos(camDir), fz = Math.sin(camDir), d = C0.dist + v * 0.04 * (camIdx === 2 ? 0 : 1);
  const tx = coche.x - fx * d, tz = coche.z - fz * d, ty = Math.max(C0.alto + coche.y + coche.h, altura(tx, tz) + 1.2);
  const k = primera ? 1 : Math.min(1, dt * (camIdx === 2 ? 30 : 9));
  camara.position.x += (tx - camara.position.x) * k; camara.position.z += (tz - camara.position.z) * k; camara.position.y += (ty - camara.position.y) * k;
  if (coche.golpeT > 0) { camara.position.x += (Math.random() - 0.5) * coche.golpeT; camara.position.y += (Math.random() - 0.5) * coche.golpeT; coche.golpeT = Math.max(0, coche.golpeT - dt); }
  const mira = camIdx === 2 ? 25 : 6;
  camara.lookAt(coche.x + fx * mira, C0.mira + coche.y + coche.h, coche.z + fz * mira);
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
  const G = new THREE.Group(); G.position.set(g.x, c ? alturaVia(c.v, c.k, c.t) + c.v.yo + 0.02 : altura(g.x, g.z), g.z); G.rotation.y = -ang;
  ponerCaja(G, MAT_G.losa, 34, 3, 24, 0, -2.96, 0);              // la explanada, con su zócalo (por si hay cuesta)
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
  const G = new THREE.Group(); G.position.set(e.x, altura(e.x, e.z), e.z);
  const lona = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3, 4), MAT_G.lona); lona.position.y = 1.5; lona.castShadow = true; G.add(lona);
  const l2 = lona.clone(); l2.position.set(8, 1.5, 4); l2.scale.setScalar(0.8); G.add(l2);
  ponerCaja(G, MAT_G.madera, 3, 0.8, 1.2, -6, 0, -3); ponerCaja(G, MAT_G.madera, 0.2, 4, 0.2, 0, 0, -7);
  const s = cartelTexto(`WTF · ${e.nombre}`, { fondo: '#2e7d32ee', alto: 64 }); s.scale.set(16 * s.userData.aspecto / 4, 4, 1); s.position.set(0, 7, -7); G.add(s);
  G.visible = false; scene.add(G); e.malla = G;
}
// Gasolineras, puestos de WTF y talleres cada pocos km (decisión del usuario, 2026-12-16). Las gasolineras de OSM y
// los campamentos de Red Natura son de verdad; donde no llegan, se inventan (marcados: inventada / puesto / taller), en
// sitios fijos: gasolinera si no hay otra a ~2,6 km, puesto de WTF si no hay campamento a ~5,5 km y taller cada ~7,5 km.
W.talleres = [];
function inventarSitios() {
  const cerca = (lista, x, z, r) => lista.some((q) => Math.abs(q.x - x) < r && Math.abs(q.z - z) < r && Math.hypot(q.x - x, q.z - z) < r);
  const libre = (x, z) => libreDeCarretera(x, z, 9) && !rioEn(x, z) && !rioEn(x + 12, z) && !rioEn(x - 12, z) && !cerca(W.cruces, x, z, 260);
  for (const v of W.vias) {
    const largo = v.s[v.s.length - 1];
    for (let s = 300 + hash(v.i, 3, 90) * 600; s < largo - 200; s += 350) {
      const p = puntoS(v, s), lado = hash(v.i, Math.floor(s), 91) < 0.5 ? 1 : -1, m = medio(v.tipo, v.n[p.k]);
      const en = (o) => [p.x + p.nx * lado * o, p.z + p.nz * lado * o], id = `${v.i}-${Math.round(s)}`;
      const pb = W.pueblos.reduce((a, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z); return d < a.d ? { q, d } : a; }, { q: null, d: 4000 }).q;
      if (!cerca(W.gas, p.x, p.z, 2600)) {
        const [x, z] = en(m + 16);
        if (libre(x, z)) { W.gas.push({ x, z, nombre: 'Gasolinera', marca: null, osm: `inv-${id}`, inventada: true, solidos: [] }); continue; }
      }
      if (!cerca(W.espacios, p.x, p.z, 5500)) {
        const [x, z] = en(m + 45);
        if (libre(x, z) && !puebloEn(x, z)) { W.espacios.push({ id: `puesto-${id}`, nombre: `Puesto · ${pb ? pb.nombre : v.ref}`, x, z, puesto: true }); continue; }
      }
      if (!cerca(W.talleres, p.x, p.z, 7500)) {
        const [x, z] = en(m + 18);
        if (libre(x, z)) W.talleres.push({ id: `taller-${id}`, nombre: `Taller ${pb ? `de ${pb.nombre}` : `de la ${v.ref}`}`, x, z, a: Math.atan2(p.nx, -p.nz) });
      }
    }
  }
}
const MECANICO = { nombre: 'Mecánico del taller', aspecto: { pelo: '#3a2a1a', piel: '#d9a37a', camisa: '#3d5a80', pantalon: '#2b2b33', gorra: '#e07a1f' } };
const MAT_T = { nave: matCaja(0xd8d2c4), techo: matCaja(0x8f8f96), puerta: matCaja(0x3a3a40), mancha: matCaja(0x2a2a2a) };
function montarTaller(t) {
  const G = new THREE.Group(); G.position.set(t.x, altura(t.x, t.z), t.z); G.rotation.y = -t.a;
  ponerCaja(G, MAT_G.losa, 22, 3, 18, 0, -2.96, 0);
  ponerCaja(G, MAT_T.nave, 14, 6, 10, 0, 0, 3); ponerCaja(G, MAT_T.techo, 14.6, 0.5, 10.6, 0, 6, 3); ponerCaja(G, MAT_T.puerta, 6, 4.6, 0.1, 0, 0, -2.05);
  ponerCaja(G, MAT_T.mancha, 3, 0.02, 2, 1, 0.02, -5);
  const s = cartelTexto(`🔧 ${t.nombre}`, { fondo: '#e07a1fee', alto: 56 }); s.scale.set(2.6 * s.userData.aspecto, 2.6, 1); s.position.set(0, 9, 0); G.add(s);
  G.visible = false; scene.add(G); t.malla = G;
  const c = Math.cos(t.a), sn = Math.sin(t.a);
  t.caja = [t.x - sn * 3, t.z + c * 3, t.a, 7, 5];               // la nave, para chocar
}
const ICONO = { poligono: '🏭', parque: '🌲', mina: '⛏', bar: '🍺', basscolgado: '🏚', sierralab: '📡' };
function montarLugar(l) {
  const G = new THREE.Group(); G.position.set(l.x, altura(l.x, l.z), l.z);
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
    if (d < 40) descubrir(`gas-${g.osm}`, `⛽ ${g.nombre || 'Gasolinera'}${g.marca && g.marca !== g.nombre ? ` (${g.marca})` : ''}${g.inventada ? ' (inventada)' : ' · OpenStreetMap'}`);
  }
  for (const e of W.espacios) {
    const d = Math.hypot(e.x - x, e.z - z);
    if (!e.malla && d < 2600) montarCampamento(e);
    if (e.malla) e.malla.visible = d < 2600;
    if (d < 120) descubrir(`natura-${e.id}`, e.puesto ? `🌳 ${e.nombre} · puesto de WTF (ficción)` : `🌳 ${e.nombre} (Red Natura 2000 ${e.codigo}) · campamento de WTF (ficción)`);
  }
  for (const t of W.talleres) {
    const d = Math.hypot(t.x - x, t.z - z);
    if (!t.malla && d < 2600) montarTaller(t);
    if (t.malla) t.malla.visible = d < 2600;
    if (d < 60) descubrir(t.id, `🔧 ${t.nombre} (inventado)`);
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
      const h = p.pob > 100000 ? 0.05 : 0.036; s.material.sizeAttenuation = false; s.scale.set(h * s.userData.aspecto, h, 1); s.position.set(p.x, altura(p.x, p.z) + 45, p.z);
      scene.add(s); p.letrero = s;
    }
    if (p.letrero) p.letrero.visible = d < 6000 && d > p.r * 0.4;
  }
  $('descubiertos').textContent = descubiertos.size ? `📍 ${descubiertos.size} descubiertos` : '';
}

// ------------------------------------------------------------------ barrios (AIRAM: manage.py mapas_barrios → mundo/barrios.json)
// Los de las capitales salen de la base de datos de AIRAM (Madrid, también sus 21 distritos con contorno); los del resto
// de pueblos, de los place=suburb|quarter|neighbourhood de OSM. Cada barrio va dentro de su pueblo a la escala del pueblo
// (a 1/4, o menos si sus barrios se extienden más que el radio del pueblo en el juego, como Madrid): el punto real se
// acerca al centro en esa proporción.
// Al pasar: su nombre en el HUD, un letrero encima y, con el mapa grande muy cerca, su nombre en el mapa.
const radioNominal = (pob) => 220 * Math.sqrt(pob / 1000) * 0.8;   // m reales que el juego le da a un pueblo
async function cargarBarrios() {
  let datos;
  try {
    const r = await fetch(window.CARAVAN3D_MUNDO.replace(/[^/]+\.json/, 'barrios.json'));
    if (!r.ok) return;
    datos = await r.json();
  } catch (e) { return; }
  for (const p of W.pueblos) {
    const d = datos.pueblos[p.nombre];
    if (!d) continue;
    // escala: la del pueblo, salvo que sus barrios ocupen más que el radio que el juego le da; entonces se encogen
    // para que el 85 % quede dentro (el resto, pedanías lejanas, se queda fuera)
    const dist = d.barrios.map((b) => Math.hypot(b.p[0] - p.mx, b.p[1] - p.my)).sort((a, b) => a - b);
    const d85 = dist[Math.floor(dist.length * 0.85)] || 0;
    const k = Math.min(p.r / radioNominal(p.pob), d85 ? p.r * 0.9 / d85 : Infinity);
    p.escBarrio = k;
    p.barrios = []; p.distritos = [];
    for (const b of d.barrios) {
      const x = p.x + (b.p[0] - p.mx) * k, z = p.z + (b.p[1] - p.my) * k;
      if (Math.hypot(x - p.x, z - p.z) > p.r * 1.1) continue;          // pedanías y urbanizaciones de fuera
      const q = { nombre: b.nombre, distrito: b.distrito || null, x, z, popular: !!b.popular };
      if (b.tipo === 'distrito') {
        q.contornos = (b.contorno || []).map((c) => { const o = []; let cx = 0, cy = 0; for (let i = 0; i < c.length; i += 2) { cx += c[i]; cy += c[i + 1]; o.push([cx * 10, cy * 10]); } return o; });
        p.distritos.push(q);
      } else p.barrios.push(q);
    }
  }
}
const enPoligono = (x, y, anillo) => {
  let k = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [x1, y1] = anillo[i], [x2, y2] = anillo[j];
    if ((y1 > y) !== (y2 > y) && x < x1 + (y - y1) * (x2 - x1) / (y2 - y1)) k = !k;
  }
  return k;
};
// El barrio donde estás: el más cercano de tu pueblo (si hay alguno razonablemente cerca), y el distrito por contorno.
function barrioEn(p, x, z) {
  if (!p || !p.barrios) return null;
  let b = null, dm = Math.max(120, p.r * 0.35);
  for (const q of p.barrios) { const d = Math.hypot(q.x - x, q.z - z); if (d < dm) { dm = d; b = q; } }
  let dis = null;
  if (p.distritos.length) {
    const rx = p.mx + (x - p.x) / p.escBarrio, ry = p.my + (z - p.z) / p.escBarrio;
    dis = p.distritos.find((q) => q.contornos.some((a) => enPoligono(rx, ry, a))) || null;
  }
  return b || dis ? { barrio: b, distrito: dis ? dis.nombre : b && b.distrito } : null;
}
// Letreros de barrio (pequeños, a escala: se leen al acercarte), solo del pueblo en el que estás o al que llegas.
let barriosT = 0;
function letrerosBarrios(dt, P) {
  barriosT -= dt; if (barriosT > 0) return; barriosT = 0.5;
  for (const p of W.pueblos) {
    if (!p.barrios || !p.barrios.length) continue;
    const cerca = Math.hypot(p.x - P.x, p.z - P.z) < p.r + 400;
    if (!cerca) { if (p.letrerosB) for (const q of p.barrios) if (q.s) q.s.visible = false; continue; }
    p.letrerosB = true;
    for (const q of p.barrios) {
      const d = Math.hypot(q.x - P.x, q.z - P.z);
      if (!q.s && d < 320) {
        q.s = cartelTexto(q.nombre, { fondo: '#2a1f3dcc', color: '#ffe9a8', alto: 48 });
        const h = q.popular ? 3.2 : 2.6; q.s.scale.set(h * q.s.userData.aspecto, h, 1);
        q.s.position.set(q.x, altura(q.x, q.z) + 16, q.z); scene.add(q.s);
      }
      if (q.s) q.s.visible = d < 320 && d > 6;
    }
  }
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
  const P = yoPos(), pb = puebloEn(P.x, P.z), b = barrioEn(pb, P.x, P.z);
  $('barrio').textContent = b ? `🏘 ${b.barrio ? b.barrio.nombre : b.distrito}${b.barrio && b.distrito && b.distrito !== b.barrio.nombre ? ` · ${b.distrito}` : ''}${pb ? `, ${pb.nombre}` : ''}` : '';
  letrerosBarrios(0.1, P);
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
  mm.strokeStyle = '#ffb74d'; mm.lineWidth = 16;
  for (const I of W.cruces) if (Math.abs(I.x - coche.x) < 1400 && Math.abs(I.z - coche.z) < 1400) { mm.beginPath(); mm.arc(I.x, I.z, I.R, 0, 7); mm.stroke(); }
  mm.fillStyle = '#ffd54a';
  for (const g of W.gas) if (Math.abs(g.x - coche.x) < 1300 && Math.abs(g.z - coche.z) < 1300) mm.fillRect(g.x - 30, g.z - 30, 60, 60);
  mm.fillStyle = '#66bb6a';
  for (const e of W.espacios) if (Math.abs(e.x - coche.x) < 1300 && Math.abs(e.z - coche.z) < 1300) { mm.beginPath(); mm.arc(e.x, e.z, e.puesto ? 30 : 40, 0, 7); mm.fill(); }
  mm.fillStyle = '#ff8a3d';
  for (const t of W.talleres) if (Math.abs(t.x - coche.x) < 1300 && Math.abs(t.z - coche.z) < 1300) { mm.save(); mm.translate(t.x, t.z); mm.rotate(Math.PI / 4); mm.fillRect(-28, -28, 56, 56); mm.restore(); }
  if (W.destino) { mm.fillStyle = '#ff4fb8'; mm.beginPath(); mm.arc(W.destino.x, W.destino.z, 45, 0, 7); mm.fill(); }
  mm.restore();
  mm.fillStyle = '#fff'; mm.strokeStyle = '#14121a'; mm.lineWidth = 3;
  mm.beginPath(); mm.moveTo(R, R - 14); mm.lineTo(R + 9, R + 10); mm.lineTo(R, R + 5); mm.lineTo(R - 9, R + 10); mm.closePath(); mm.stroke(); mm.fill();
}

// ------------------------------------------------------------------ el mapa (M): el tramo entero, con lo que hay y tu destino
// Las carreteras se pintan una vez en un lienzo aparte; al abrirlo se dibuja encima lo demás. Arrastrar mueve, la rueda o
// + / − acercan, un clic (o Intro en el centro) pone el destino, que luego sale en el minimapa y en el HUD.
let mapaAbierto = false, mapaBase = null, mapaArrastre = null;
const MV = { x: 0, z: 0, esc: 0.08 };
function baseDelMapa() {
  const PX = 0.05, w = Math.ceil(aJuego(W.metros[0]) * PX), h = Math.ceil(aJuego(W.metros[1]) * PX);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#3a4228'; x.fillRect(0, 0, w, h);
  x.scale(PX, PX); x.lineCap = 'round'; x.lineJoin = 'round';
  x.fillStyle = '#5c5b52';
  for (const p of W.pueblos) { x.beginPath(); x.arc(p.x, p.z, p.r, 0, 7); x.fill(); }
  const linea = (v, color, ancho) => { x.strokeStyle = color; x.lineWidth = ancho; x.beginPath(); for (let k = 0; k < v.x.length; k += 3) (k ? x.lineTo : x.moveTo).call(x, v.x[k], v.z[k]); x.lineTo(v.x[v.x.length - 1], v.z[v.z.length - 1]); x.stroke(); };
  for (const r of W.rios) linea(r, '#3f7fb8', 22);
  // una copia sin carreteras: de cerca, las carreteras se pintan como líneas finas encima
  const f = document.createElement('canvas'); f.width = w; f.height = h; f.getContext('2d').drawImage(c, 0, 0);
  for (const v of W.vias) if (v.tipo === 'nacional') linea(v, '#e57373', 45);
  for (const v of W.vias) if (v.tipo !== 'nacional') linea(v, '#ffb74d', 70);
  return { c, f, PX };
}
function alternarMapa() { if (mapaAbierto) cerrarMapa(); else abrirMapa(); }
function abrirMapa() {
  if (!jugando || dialogoAbierto || !W.vias.length) return;
  if (!mapaBase) mapaBase = baseDelMapa();
  const P = yoPos(); MV.x = P.x; MV.z = P.z;
  mandoMapa = { mas: true, menos: true, x: true, fuera: true }; // lo que esté pulsado al abrir no cuenta hasta soltarlo
  mapaAbierto = true; jugando = false; $('mapa').hidden = false;
  pintarMapa(); requestAnimationFrame(bucleMapa);
}
function cerrarMapa() {
  mapaAbierto = false; $('mapa').hidden = true;
  jugando = true; ultimo = performance.now(); requestAnimationFrame(bucle);
}
function pintarMapa() {
  const cv = $('mapa-lienzo'), dpr = Math.min(2, devicePixelRatio || 1), Wc = cv.width = Math.round(cv.clientWidth * dpr), Hc = cv.height = Math.round(cv.clientHeight * dpr);
  const x = cv.getContext('2d'), k = MV.esc * dpr, u = 1 / k;
  x.fillStyle = '#1d2116'; x.fillRect(0, 0, Wc, Hc);
  x.save(); x.translate(Wc / 2, Hc / 2); x.scale(k, k); x.translate(-MV.x, -MV.z);
  x.drawImage(MV.esc > 0.2 ? mapaBase.f : mapaBase.c, 0, 0, mapaBase.c.width / mapaBase.PX, mapaBase.c.height / mapaBase.PX);
  const dentro = (q) => Math.abs(q.x - MV.x) < Wc / k && Math.abs(q.z - MV.z) < Hc / k;
  // de cerca, el lienzo base se pixela: las carreteras a la vista se repintan como líneas
  if (MV.esc > 0.2) {
    x.lineCap = x.lineJoin = 'round';
    for (const v of W.vias) {
      x.strokeStyle = v.tipo === 'nacional' ? '#e57373' : '#ffb74d'; x.lineWidth = Math.max(v.tipo === 'nacional' ? 9 : 16, 3 * u * dpr);
      x.beginPath(); let pen = false;
      for (let i = 0; i < v.x.length; i++) {
        const vis = Math.abs(v.x[i] - MV.x) < Wc / k && Math.abs(v.z[i] - MV.z) < Hc / k;
        if (vis) { if (pen) x.lineTo(v.x[i], v.z[i]); else { x.moveTo(v.x[i], v.z[i]); pen = true; } } else if (pen) { x.lineTo(v.x[i], v.z[i]); pen = false; }
      }
      x.stroke();
    }
  }
  x.strokeStyle = '#ffb74d'; x.lineWidth = 2 * u * dpr;
  for (const I of W.cruces) if (dentro(I)) { x.beginPath(); x.arc(I.x, I.z, Math.max(I.R, 4 * u * dpr), 0, 7); x.stroke(); }
  const marca = (q, color, forma, r) => {
    x.fillStyle = color; x.strokeStyle = '#14121a'; x.lineWidth = 1.5 * u * dpr; const R = r * u * dpr;
    x.beginPath();
    if (forma === 'cuadro') x.rect(q.x - R, q.z - R, 2 * R, 2 * R);
    else if (forma === 'rombo') { x.moveTo(q.x, q.z - R * 1.3); x.lineTo(q.x + R * 1.3, q.z); x.lineTo(q.x, q.z + R * 1.3); x.lineTo(q.x - R * 1.3, q.z); x.closePath(); }
    else x.arc(q.x, q.z, R, 0, 7);
    x.fill(); x.stroke();
  };
  for (const g of W.gas) if (dentro(g)) marca(g, '#ffd54a', 'cuadro', 4);
  for (const e of W.espacios) if (dentro(e)) marca(e, '#66bb6a', 'circulo', e.puesto ? 4.5 : 6.5);
  for (const t of W.talleres) if (dentro(t)) marca(t, '#ff8a3d', 'rombo', 4.5);
  if (W.destino) marca(W.destino, '#ff4fb8', 'circulo', 7);
  x.restore();
  // nombres de los pueblos (más cuanto más cerca) y tú
  const aPantalla = (q) => [Wc / 2 + (q.x - MV.x) * k, Hc / 2 + (q.z - MV.z) * k];
  x.font = `${Math.round(12 * dpr)}px system-ui, sans-serif`; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 3 * dpr; x.strokeStyle = '#14121a'; x.fillStyle = '#f2ead8';
  const minPob = MV.esc > 0.3 ? 1000 : MV.esc > 0.12 ? 8000 : 40000;
  for (const p of W.pueblos) if (p.pob >= minPob && dentro(p)) { const [sx, sy] = aPantalla(p); x.strokeText(p.nombre, sx, sy); x.fillText(p.nombre, sx, sy); }
  // barrios (y distritos) cuando te acercas mucho
  if (MV.esc > 0.25) {
    x.font = `${Math.round(10 * dpr)}px system-ui, sans-serif`; x.fillStyle = '#ffe9a8';
    for (const p of W.pueblos) {
      if (!p.barrios || !dentro(p)) continue;
      const lista = MV.esc > 0.9 ? p.barrios : MV.esc > 0.5 ? p.barrios.filter((q) => q.popular) : p.distritos.length ? p.distritos : p.barrios.filter((q) => q.popular);
      for (const q of lista) { const [sx, sy] = aPantalla(q); x.strokeText(q.nombre, sx, sy + 14 * dpr); x.fillText(q.nombre, sx, sy + 14 * dpr); }
    }
  }
  const P = yoPos(), [sx, sy] = aPantalla(P), a = J.modo === 'pie' ? yo.a : coche.a;
  x.save(); x.translate(sx, sy); x.rotate(a + Math.PI / 2); x.fillStyle = '#fff'; x.strokeStyle = '#14121a'; x.lineWidth = 2 * dpr;
  x.beginPath(); x.moveTo(0, -12 * dpr); x.lineTo(8 * dpr, 9 * dpr); x.lineTo(0, 5 * dpr); x.lineTo(-8 * dpr, 9 * dpr); x.closePath(); x.stroke(); x.fill(); x.restore();
  x.strokeStyle = '#ffffff88'; x.lineWidth = dpr; x.beginPath(); x.moveTo(Wc / 2 - 8 * dpr, Hc / 2); x.lineTo(Wc / 2 + 8 * dpr, Hc / 2); x.moveTo(Wc / 2, Hc / 2 - 8 * dpr); x.lineTo(Wc / 2, Hc / 2 + 8 * dpr); x.stroke();
  $('mapa-escala').textContent = `${(Math.round(100 / MV.esc) >= 1000 ? `${(100 / MV.esc / 1000).toFixed(1)} km` : `${Math.round(100 / MV.esc)} m`)} cada 100 px`;
}
function zoomMapa(f) { MV.esc = lim(MV.esc * f, 0.012, 1.2); pintarMapa(); }
function ponerDestino(x, z) {
  if (W.destino && Math.hypot(W.destino.x - x, W.destino.z - z) < 12 / MV.esc) { W.destino = null; avisar('🏁 Destino quitado', 1500); }
  else { W.destino = { x, z }; avisar('🏁 Destino marcado: sale en el minimapa', 1800); }
  pintarMapa();
}
let mandoMapa = {};
function bucleMapa() {
  if (!mapaAbierto) return;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p) continue;
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed), ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    if (Math.hypot(ax, ay) > 0.2) { MV.x += ax * 12 / MV.esc; MV.z += ay * 12 / MV.esc; pintarMapa(); }
    const ahora = { mas: b(5), menos: b(4), x: b(0), fuera: b(8) || b(1) };
    if (ahora.mas && !mandoMapa.mas) zoomMapa(1.5);
    if (ahora.menos && !mandoMapa.menos) zoomMapa(1 / 1.5);
    if (ahora.x && !mandoMapa.x) ponerDestino(MV.x, MV.z);
    if (ahora.fuera && !mandoMapa.fuera) { mandoMapa = ahora; cerrarMapa(); return; }
    mandoMapa = ahora; break;
  }
  requestAnimationFrame(bucleMapa);
}
{
  const cv = $('mapa-lienzo');
  cv.addEventListener('pointerdown', (e) => { mapaArrastre = { x: e.clientX, y: e.clientY, mx: MV.x, mz: MV.z, movido: 0 }; cv.setPointerCapture?.(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    const A = mapaArrastre; if (!A) return;
    A.movido = Math.max(A.movido, Math.hypot(e.clientX - A.x, e.clientY - A.y));
    MV.x = A.mx - (e.clientX - A.x) / MV.esc; MV.z = A.mz - (e.clientY - A.y) / MV.esc; pintarMapa();
  });
  cv.addEventListener('pointerup', (e) => {
    const A = mapaArrastre; mapaArrastre = null;
    if (!A || A.movido > 6) return;
    const r = cv.getBoundingClientRect();
    ponerDestino(MV.x + (e.clientX - r.left - r.width / 2) / MV.esc, MV.z + (e.clientY - r.top - r.height / 2) / MV.esc);
  });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomMapa(e.deltaY < 0 ? 1.25 : 0.8); }, { passive: false });
  $('mapa-mas').addEventListener('click', () => zoomMapa(1.5));
  $('mapa-menos').addEventListener('click', () => zoomMapa(1 / 1.5));
  $('mapa-cerrar').addEventListener('click', cerrarMapa);
  $('b-mapa').addEventListener('click', (e) => { e.currentTarget.blur(); abrirMapa(); });
}
function hudDestino() {
  const el = $('destino');
  if (!W.destino) { el.textContent = ''; return; }
  const P = yoPos(), dx = W.destino.x - P.x, dz = W.destino.z - P.z, d = Math.hypot(dx, dz);
  if (d < 40) { W.destino = null; avisar('🏁 Has llegado a tu destino', 2200); el.textContent = ''; return; }
  const rumbo = Math.atan2(dz, dx) - (J.modo === 'pie' ? camYaw : coche.a), flechas = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  const i = ((Math.round(rumbo / (Math.PI / 4)) % 8) + 8 + 2) % 8;
  el.textContent = `🏁 ${d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`} ${flechas[i]}`;
}

// ------------------------------------------------------------------ salidas, menú y bucle

function colocar(x, z, preferirRapida = true) {
  const r = (preferirRapida && carreteraCerca(x, z, 5000, (v) => v.tipo !== 'nacional')) || carreteraCerca(x, z, 8000);
  if (!r) return false;
  const v = r.v, k = Math.min(r.k, v.x.length - 2), dx = v.x[k + 1] - v.x[k], dz = v.z[k + 1] - v.z[k], l = Math.hypot(dx, dz) || 1;
  const off = (v.tipo === 'nacional' ? 0 : MED) + (v.n[k] - 0.5) * CARRIL;
  coche.x = v.x[k] + dx * r.t - dz / l * off; coche.z = v.z[k] + dz * r.t + dx / l * off;
  coche.a = Math.atan2(dz, dx); coche.vx = coche.vz = 0; coche.giro = coche.yaw = 0; coche.atascado = 0;
  posar();
  return true;
}
function volverACarretera() {
  if (!jugando) return;
  if (J.modo === 'pie') { avisar('A pie no: vuelve a la furgo (A) y luego R.', 1800); return; }
  const fx = Math.cos(coche.a), fz = Math.sin(coche.a);
  if (colocar(coche.x, coche.z, false)) {
    if (Math.cos(coche.a) * fx + Math.sin(coche.a) * fz < 0) {   // en el sentido en que ibas: al otro carril
      const r = carreteraEn(coche.x, coche.z); coche.a += Math.PI;
      if (r) { const [nx, nz] = normalEn(r.v, r.k); const off = 2 * Math.abs(r.d); coche.x -= nx * off * Math.sign(r.d); coche.z -= nz * off * Math.sign(r.d); }
      posar();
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

// ------------------------------------------------------------------ el juego en la carretera
// Lo que pasa en las carreteras del 2D (viaje.js y motor.js), rehecho a escala real. Las cifras vienen del 2D: la huella
// sube por segundo lo mismo a toda velocidad (contamina igual de deprisa), los drones del INABA llegan a los mismos
// porcentajes, los golpes rompen la furgo con la misma cuenta, la basura baja la huella lo mismo y va a la furgo
// (ecosim.js, compartido). Las ciudades con mapa propio (Badajoz) y los campamentos de WTF se juegan en el 2D.

const D = window.CARAVAN || {};
const Eco = window.CaravanEco || null, Personas = window.CaravanPersonas || null, Portada = window.CaravanPortada || null;
const LIMITE = D.limiteHuella || 100;
// motor.js: V_MAX × HUELLA_GASOIL × mundo.huella, y en 3D por HUELLA_3D: decisión del usuario (2026-12-16) de que en la
// carretera 3D la furgo contamine mucho más desde el principio (a tope, el límite en ~1 min).
const HUELLA_3D = 3;
const HUELLA_SEG = 150 * 0.007 * ((D.mundo && D.mundo.huella) || 0.5) * HUELLA_3D;
const H2 = 0.0008 / 0.007;                                                 // HUELLA_H2 / HUELLA_GASOIL
const BASURA_HUELLA = 2.5;
const J = { huella: 0, contaminado: 0, danio: 0, flags: new Set(), agentes: 0, modo: 'furgo', dinero: 100 };
const PROTA = D.prota || { pelo: '#4fd04a', punta: true, piel: '#f1c79a', camisa: 'arcoiris', pantalon: '#2f3f8a' };
const quitar = (o) => { if (!o) return; scene.remove(o); o.traverse((n) => { if (n.geometry && n.geometry !== GEO_CAJA && n.geometry !== GEO_HELICE) n.geometry.dispose(); }); };

// --- huella de carbono (y el humo del tubo de escape)
function contaminar(dt, v) {
  if (J.modo !== 'furgo' || v < 1) return;
  const h2 = J.flags.has('hidrogeno'), sube = (v / VMAX) * HUELLA_SEG * dt * (h2 ? H2 : 1);
  J.huella += sube;
  if (!h2) J.contaminado += sube;
  if (J.huella > LIMITE * 0.75 && !J.flags.has('aviso-huella')) {
    J.flags.add('aviso-huella');
    avisar('Ojo: la huella de carbono está muy alta. El INABA vigila (y sus arlequines no tienen sentido del humor).', 3400);
  }
  if (J.huella < LIMITE * 0.5) J.flags.delete('aviso-huella');
}
function humoEscape(dt, gas) {
  const fx = Math.cos(coche.a), fz = Math.sin(coche.a), rx = -fz, rz = fx, h2 = J.flags.has('hidrogeno');
  if (gas && Math.random() < dt * 18) emitir(coche.x - fx * 2.6 + rx * 0.6, coche.z - fz * 2.6 + rz * 0.6, h2 ? [0.9, 0.95, 1] : [0.22, 0.22, 0.24], 1, 1.5, coche.h);
  if (J.danio >= 80 && Math.random() < dt * 10) emitir(coche.x + fx * 2, coche.z + fz * 2, [0.12, 0.12, 0.13], 1, 2, coche.h + 0.8);   // el motor echa humo
}

// --- golpes: la furgo se rompe (motor.js → romper), con los mismos avisos
const AVISO_DANIO = { 50: '🔧 La furgo empieza a sonar a chatarra. Bill el Púas la arregla (Mérida).', 80: '🔥 ¡Sale humo del motor! A Bill el Púas, ya.',
  100: '💀 La furgo está destrozada: apenas anda. Llévala a Bill, o llama a su grúa desde una gasolinera.' };
function golpear(g) {
  const v2 = g / VMAX * 150;                                     // en las unidades del 2D (px/s; la furgo va a 150)
  if (v2 < 45) return;
  const antes = J.danio, n = Math.min(100, antes + (v2 - 40) * 0.22);
  J.danio = n;
  for (const u of [100, 80, 50]) if (antes < u && n >= u) { avisar(AVISO_DANIO[u], 3200); return; }
  const fx = Math.cos(coche.a), fz = Math.sin(coche.a);
  for (let i = 0; i < 3; i++) emitir(coche.x + fx * 2.4, coche.z + fz * 2.4, [1, 0.72, 0.25], 4, 7, coche.h + 0.4);
  if (v2 > 90 && Math.random() < 0.5) avisar(['¡CRAAASH!', '¡Ese parachoques!', '¡Ay, la furgo del tío Pedro!'][Math.floor(Math.random() * 3)], 900);
}

// --- textos que flotan (¡PAF!, +1 PLÁSTICO…)
const flotantes = [];
function flotante(texto, x, y, z, fondo = '#14121add', vida = 1.3) {
  const s = cartelTexto(texto, { fondo, color: '#ffffff', alto: 48 }); s.scale.set(0.9 * s.userData.aspecto, 0.9, 1); s.position.set(x, y, z);
  scene.add(s); flotantes.push({ s, t: 0, vida });
}
function moverFlotantes(dt) {
  for (const f of flotantes) { f.t += dt; f.s.position.y += dt * 0.8; f.s.material.opacity = lim(1.6 - f.t / f.vida * 1.6, 0, 1); }
  for (const f of flotantes.filter((q) => q.t >= q.vida)) { scene.remove(f.s); f.s.material.map.dispose(); f.s.material.dispose(); }
  for (let i = flotantes.length - 1; i >= 0; i--) if (flotantes[i].t >= flotantes[i].vida) flotantes.splice(i, 1);
}
let smsT = 0;
function sms(de, texto) { $('sms').hidden = false; $('sms').textContent = `📱 ${de}: ${texto}`; smsT = 7; }

// --- personas en pixel art (nucleo/personas.js), de cartel que mira a la cámara
const TEX_PERSONA = new Map();
function texPersona(a, dir, fase) {
  const key = `${JSON.stringify(a)}|${dir}|${fase}`;
  let t = TEX_PERSONA.get(key);
  if (!t) {
    const c = document.createElement('canvas'); c.width = 16; c.height = 20;
    if (Personas) Personas.dibujar(c.getContext('2d'), a, 0, 4, dir, fase, false, 0);
    t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
    TEX_PERSONA.set(key, t);
  }
  return t;
}
function persona(aspecto) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texPersona(aspecto, 'abajo', 0), alphaTest: 0.5 }));
  s.scale.set(1.6, 2.0, 1); s.center.set(0.5, 0.02); scene.add(s);
  const o = { s, aspecto, x: 0, z: 0, y: 0, a: 0, fase: 0, ko: false,
    mover(x, z, y, a, fase = 0) { o.x = x; o.z = z; o.y = y; if (a !== undefined) o.a = a; o.fase = fase; s.position.set(x, y, z); } };
  personas.add(o);
  return o;
}
const personas = new Set();
// la cara que se ve depende de hacia dónde mira respecto a la cámara (como en el 2D: arriba, abajo, izquierda, derecha)
function pintarPersonas() {
  camara.getWorldDirection(V3);
  const l = Math.hypot(V3.x, V3.z) || 1, fx = V3.x / l, fz = V3.z / l;
  for (const o of personas) {
    if (!o.s.visible) continue;
    const dx = Math.cos(o.a), dz = Math.sin(o.a), dot = dx * fx + dz * fz, cruz = fx * dz - fz * dx;
    const dir = dot > 0.6 ? 'arriba' : dot < -0.6 ? 'abajo' : cruz > 0 ? 'derecha' : 'izquierda';
    const t = texPersona(o.aspecto, dir, o.fase);
    if (o.s.material.map !== t) { o.s.material.map = t; o.s.material.needsUpdate = true; }
    o.s.material.rotation = o.ko ? Math.PI / 2 : 0;
  }
}

// --- a pie: bajarse de la furgo, andar (correr con el freno de mano) y volver a subir
const yo = { x: 0, z: 0, y: 0, a: 0, vx: 0, vz: 0, plat: null, aire: false, paso: 0, p: null };
let camYaw = 0;
function bajar(forzado) {
  if (J.modo === 'pie') return false;
  if (!forzado && Math.hypot(coche.vx, coche.vz) > 3.3) return false;
  const lx = Math.sin(coche.a), lz = -Math.cos(coche.a);         // por la puerta del conductor (a la izquierda)
  yo.x = coche.x + lx * 1.9; yo.z = coche.z + lz * 1.9; yo.a = Math.atan2(lz, lx); yo.vx = yo.vz = 0;
  const p = pisoEn(yo.x, yo.z, coche.h); yo.y = p.y; yo.plat = p.plat;
  if (!yo.p) yo.p = persona(PROTA);
  yo.p.s.visible = true; yo.p.ko = false; yo.p.mover(yo.x, yo.z, yo.y, yo.a);
  J.modo = 'pie'; camYaw = coche.a;
  coche.vx = coche.vz = 0; coche.giro = coche.yaw = 0;
  camaraPie(0, true);
  return true;
}
function subir() {
  J.modo = 'furgo'; if (yo.p) yo.p.s.visible = false;
  moverCamara(0, true);
}
// Andar con las flechas (relativas a la cámara), correr con Mayús o si llevas un rato andando, saltar con Espacio / ✕.
let saltoAntes = false, andandoT = 0;
function moverAPie(dt, ent) {
  const fx = Math.cos(camYaw), fz = Math.sin(camYaw), rx = -fz, rz = fx;
  const ad = (ent.gas ? 1 : 0) - (ent.freno ? 1 : 0) + (ent.ejeY || 0), lat = ent.giro;
  let ax = fx * ad + rx * lat, az = fz * ad + rz * lat;
  const l = Math.hypot(ax, az);
  andandoT = l > 0.15 ? andandoT + dt : 0;
  const corre = ent.correr || andandoT > 1.2, vel = corre ? 5.4 : 2.6;
  if (l > 0.15) {
    ax /= Math.max(1, l); az /= Math.max(1, l); yo.a = Math.atan2(az, ax); yo.paso += dt * (corre ? 9 : 6);
    // la cámara se va poniendo detrás, despacio (si no vas hacia ella)
    const dif = Math.atan2(Math.sin(yo.a - camYaw), Math.cos(yo.a - camYaw));
    if (Math.abs(dif) < 2.3) camYaw += dif * Math.min(1, dt * 1.6);
  } else { ax = az = 0; }
  yo.vx = ax * vel; yo.vz = az * vel;
  if (ent.mano && !saltoAntes && !yo.aire) { yo.vy = 5.4; yo.aire = true; }
  saltoAntes = !!ent.mano;
  const ox = yo.x, oz = yo.z;
  yo.x += yo.vx * dt; yo.z += yo.vz * dt;
  chocarPie();
  const p = pisoEn(yo.x, yo.z, yo.y + (yo.aire ? 0 : 0.3));
  if (yo.aire) {
    yo.vy -= 15 * dt; yo.y += yo.vy * dt;
    if (yo.y <= p.y) { yo.y = p.y; yo.vy = 0; yo.aire = false; yo.plat = p.plat; }
  } else if (p.y > yo.y + 0.9) { yo.x = ox; yo.z = oz; }      // un muro: no se sube (se salta)
  else if (p.y < yo.y - 0.6) { yo.aire = true; yo.vy = 0; }    // un escalón hacia abajo: caes
  else { yo.y = p.y; yo.plat = p.plat; }
  pretiles(yo, (nx, nz, pen) => { yo.x += nx * pen; yo.z += nz * pen; });
  yo.p.mover(yo.x, yo.z, yo.y, yo.a, yo.aire ? 1 : l > 0.15 ? (Math.floor(yo.paso) % 2) + 1 : 0);
  const b = basuraAlAlcance(yo, 1.7);
  if (b) recoger(b, false);
}
function chocarPie() {
  const R = 0.45;
  for (const t of vecinos(yo.x, yo.z)) {
    for (const [x, z, s, , ty] of t.arboles) {
      const dx = yo.x - x, dz = yo.z - z;
      if (Math.abs(dx) > 2 || Math.abs(dz) > 2 || yo.y > ty + 4) continue;
      const d = Math.hypot(dx, dz), r = R + 0.3 * s;
      if (d < r && d > 0.01) { yo.x += dx / d * (r - d); yo.z += dz / d * (r - d); }
    }
    for (const [x, z, hx, hz, alto, , cy] of t.casas) {
      if (yo.y > cy + alto + 2) continue;
      const dx = yo.x - x, dz = yo.z - z, px = hx + R - Math.abs(dx), pz = hz + R - Math.abs(dz);
      if (px > 0 && pz > 0) { if (px < pz) yo.x += Math.sign(dx) * px; else yo.z += Math.sign(dz) * pz; }
    }
  }
  // la furgo: un rectángulo de 5 × 2 m
  const fx = Math.cos(coche.a), fz = Math.sin(coche.a), dx = yo.x - coche.x, dz = yo.z - coche.z;
  const lx = dx * fx + dz * fz, lz = -dx * fz + dz * fx, px = 2.45 + R - Math.abs(lx), pz = 1.0 + R - Math.abs(lz);
  if (px > 0 && pz > 0 && Math.abs(yo.y - coche.h) < 2) {
    if (px < pz) { yo.x += fx * Math.sign(lx) * px; yo.z += fz * Math.sign(lx) * px; }
    else { yo.x += -fz * Math.sign(lz) * pz; yo.z += fx * Math.sign(lz) * pz; }
  }
}
// cámara a pie: detrás y algo por encima, mirando al frente (en tercera persona normal). C la gira un cuarto de vuelta.
function camaraPie(dt, primera) {
  const fx = Math.cos(camYaw), fz = Math.sin(camYaw);
  const tx = yo.x - fx * 5.2, tz = yo.z - fz * 5.2, ty = Math.max(yo.y + 2.4, altura(tx, tz) + 1.2);
  const k = primera ? 1 : Math.min(1, dt * 6);
  camara.position.x += (tx - camara.position.x) * k; camara.position.y += (ty - camara.position.y) * k; camara.position.z += (tz - camara.position.z) * k;
  if (coche.golpeT > 0) { camara.position.x += (Math.random() - 0.5) * coche.golpeT; camara.position.y += (Math.random() - 0.5) * coche.golpeT; coche.golpeT = Math.max(0, coche.golpeT - dt); }
  camara.lookAt(yo.x + fx * 3, yo.y + 1.3, yo.z + fz * 3);
  camara.fov += (60 - camara.fov) * (primera ? 1 : Math.min(1, dt * 3)); camara.updateProjectionMatrix();
  furgo.visible = true;
}
const yoPos = () => (J.modo === 'pie' ? { x: yo.x, z: yo.z, y: yo.y, vx: yo.vx, vz: yo.vz } : { x: coche.x, z: coche.z, y: coche.h, vx: coche.vx, vz: coche.vz });

// --- basura en las cunetas: recogerla baja la huella y espanta a los drones (viaje.js). Su sitio es inventado (en el 2D
// tampoco es de verdad), siempre el mismo; si se ve o no depende de los residuos de la región (ecosim.js).
const TIPOS_BASURA = [['una botella de plástico', 'plastico', '#dfe9f2'], ['una lata', 'metal', '#c62828'], ['una bolsa de plástico', 'plastico', '#f4f4f4'],
  ['un montón de periódicos', 'papel', '#b8b4a8'], ['una caja de cartón', 'papel', '#a87e52'], ['una botella de vidrio', 'vidrio', '#2e7d32']];
W.basura = []; W.basuraTrozo = new Map(); W.basuraVista = [];
function echarBasura(v) {
  for (let k = 2; k < v.x.length - 2; k++) {
    if (hash(v.i, k, 77) > 0.015) continue;
    const [nx, nz] = normalEn(v, k), lado = hash(v.i, k, 78) < 0.5 ? -1 : 1, off = lado * (medio(v.tipo, v.n[k]) + 1.5 + hash(v.i, k, 79) * 5);
    const b = { id: `${v.i}-${k}`, x: v.x[k] + nx * off, z: v.z[k] + nz * off, tipo: Math.floor(hash(v.i, k, 80) * TIPOS_BASURA.length), umbral: hash(v.i, k, 81), y: null };
    const key = clave(Math.floor(b.x / TROZO), Math.floor(b.z / TROZO));
    let l = W.basuraTrozo.get(key); if (!l) W.basuraTrozo.set(key, l = []);
    l.push(b); W.basura.push(b);
  }
}
const recogida = new Map(Object.entries((() => { try { return JSON.parse(localStorage.getItem('caravan3d-basura') || '{}'); } catch (e) { return {}; } })()));
const minutosAhora = () => (Cielo && Cielo.t !== null && Cielo.t !== undefined ? Cielo.t / 60000 : 0);
function hayBasura(b, ahora) {
  const R = Eco ? Eco.region(aReal(b.x), aReal(b.z)) : { residuos: 0.35 };
  if (b.umbral > R.residuos * 1.4) return false;
  const t = recogida.get(b.id);
  if (t === undefined) return true;
  if (ahora - t > 1440 / (0.3 + 2 * R.residuos)) { recogida.delete(b.id); return true; }     // vuelve a aparecer, tarda
  return false;
}
const basuraMalla = instancias(new THREE.IcosahedronGeometry(0.32, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), 800);
function pintarBasura() {
  const i0 = Math.floor(coche.x / TROZO), j0 = Math.floor(coche.z / TROZO), ahora = minutosAhora();
  let n = 0; W.basuraVista = [];
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    for (const b of W.basuraTrozo.get(clave(i0 + di, j0 + dj)) || []) {
      if (n >= 800 || !hayBasura(b, ahora)) continue;
      if (b.y === null) b.y = altura(b.x, b.z);
      const r = hash(b.tipo, n, 5);
      M4.compose(V3.set(b.x, b.y + 0.15, b.z), Q.setFromAxisAngle(UP, r * 6.28), S3.set(1, b.tipo === 3 || b.tipo === 4 ? 0.6 : 1.1, b.tipo === 0 || b.tipo === 5 ? 0.55 : 1));
      basuraMalla.setMatrixAt(n, M4); basuraMalla.setColorAt(n, CC.set(TIPOS_BASURA[b.tipo][2]));
      W.basuraVista.push(b); n++;
    }
  }
  basuraMalla.count = n; basuraMalla.instanceMatrix.needsUpdate = true; if (basuraMalla.instanceColor) basuraMalla.instanceColor.needsUpdate = true;
}
function basuraAlAlcance(P, r) {
  let mejor = null, dm = r;
  for (const b of W.basuraVista) { const d = Math.hypot(b.x - P.x, b.z - P.z); if (d < dm) { dm = d; mejor = b; } }
  return mejor;
}
let recogerT = 0, avisoBasura = false;
function recoger(b, enFurgo) {
  const [nombre, cat] = TIPOS_BASURA[b.tipo];
  const res = Eco ? Eco.recogerResiduo(aReal(b.x), aReal(b.z), cat, true) : { ok: true, carga: 0 };
  if (res.lleno) {
    if (recogerT <= 0) avisar(`🗑 La furgo va llena de basura (${Eco.CAPACIDAD_RESIDUOS}). Llévala al centro de reciclaje de un campamento de WTF.`, 3600);
    recogerT = 4;
    return;
  }
  recogida.set(b.id, minutosAhora());
  try { localStorage.setItem('caravan3d-basura', JSON.stringify(Object.fromEntries(recogida))); } catch (e) { /* modo privado */ }
  J.huella = Math.max(0, J.huella - BASURA_HUELLA);
  flotante(`+1 ${cat.toUpperCase()}`, b.x, (b.y || coche.h) + 1.2, b.z, '#2e7d32dd', 1.2);
  if (INABA.drones.length) {                                     // el dron más cercano se va: «conducta cívica»
    const d = INABA.drones.reduce((a, c) => (Math.hypot(c.x - b.x, c.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z) ? c : a));
    letrero(d, 'CONDUCTA CÍVICA', 2.2);
    INABA.respiro = 25;
  }
  if (!J.flags.has('basura-primera')) {
    J.flags.add('basura-primera');
    avisar(`🗑 Recoges ${nombre}${enFurgo ? ' desde la ventanilla' : ''}. Va a la furgo (${res.carga}/${Eco ? Eco.CAPACIDAD_RESIDUOS : '∞'}). La huella baja; en un campamento de WTF la clasifican.`, 4200);
  } else avisar(`🗑 ${nombre[0].toUpperCase()}${nombre.slice(1)} · huella −${BASURA_HUELLA}`, 1500);
  pintarBasura();
}

// --- INABA: drones con letrero y patrullas (viaje.js → moverINABA), detención con fundido al calabozo (motor.js)
const INABA = { drones: [], patrullas: [], calma: 0, avisado: 0, respiro: 0, detencion: null };
const GEO_HELICE = new THREE.CylinderGeometry(0.42, 0.42, 0.02, 12);
const MAT_DRON = { cuerpo: matCaja(0x2b2d33), brazo: matCaja(0x4a4d55), helice: new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.4 }),
  luz: new THREE.MeshBasicMaterial({ color: 0xff4fb8 }) };
function hacerDron(M = MAT_DRON) {
  const g = new THREE.Group(), helices = [];
  g.add(caja(0.9, 0.28, 0.9, M.cuerpo), caja(1.9, 0.07, 0.12, M.brazo), caja(0.12, 0.07, 1.9, M.brazo), caja(0.22, 0.12, 0.22, M.luz, 0, -0.2, 0));
  for (const [x, z] of [[0.95, 0], [-0.95, 0], [0, 0.95], [0, -0.95]]) { const h = new THREE.Mesh(GEO_HELICE, M.helice); h.position.set(x, 0.12, z); g.add(h); helices.push(h); }
  g.userData.helices = helices; scene.add(g);
  return g;
}
function hacerPatrulla() {
  const g = new THREE.Group(), blanco = matCaja(0xf2f2f2), negro = matCaja(0x1d1b24);
  g.add(caja(4.5, 0.85, 1.9, blanco, 0, 0.78, 0), caja(4.52, 0.22, 1.92, negro, 0, 0.62, 0), caja(2.2, 0.62, 1.74, MAT_CRISTAL, -0.2, 1.5, 0));
  const azul = new THREE.MeshBasicMaterial({ color: 0x2a7bff }), rosa = new THREE.MeshBasicMaterial({ color: 0xff4fb8 });
  g.add(caja(0.35, 0.2, 0.7, azul, -0.2, 1.92, -0.4), caja(0.35, 0.2, 0.7, rosa, -0.2, 1.92, 0.4));
  for (const [x, z] of [[1.4, -0.85], [1.4, 0.85], [-1.4, -0.85], [-1.4, 0.85]]) { const r = rueda(); r.position.set(x, 0.38, z); g.add(r); }
  const s = cartelTexto('INABA', { fondo: '#1d1b24ee', color: '#ff9ad5', alto: 48 }); s.scale.set(0.7 * s.userData.aspecto, 0.7, 1); s.position.y = 2.7; g.add(s);
  g.userData.luces = [azul, rosa]; g.rotation.order = 'YXZ'; scene.add(g);
  return g;
}
function letrero(d, texto, seg) {
  if (d.cartel) { d.malla.remove(d.cartel); d.cartel.material.map.dispose(); d.cartel.material.dispose(); }
  const s = cartelTexto(texto, { fondo: '#ff4fb8ee', color: '#ffffff', alto: 48 }); s.scale.set(0.9 * s.userData.aspecto, 0.9, 1); s.position.y = 1.6;
  d.malla.add(s); d.cartel = s; d.cartelT = seg;
}
function moverINABA(dt) {
  const I = INABA, h = J.huella / LIMITE, P = yoPos(), pie = J.modo === 'pie';
  I.calma = Math.max(0, I.calma - dt); I.respiro = Math.max(0, I.respiro - dt);
  // drones: con la huella alta se te pegan y avisan (un letrero encima); si recoges basura, se apartan un rato
  const quiero = I.detencion || I.respiro ? 0 : h > 0.95 ? 3 : h > 0.8 ? 2 : h > 0.55 ? 1 : 0;
  if (I.drones.length < quiero && Math.random() < dt) {
    const a = Math.random() * Math.PI * 2;
    I.drones.push({ x: P.x + Math.cos(a) * 160, z: P.z + Math.sin(a) * 160, y: P.y + 35, vx: 0, vy: 0, vz: 0, t: Math.random() * 5, fase: Math.random() * 6,
      hablaT: 2 + Math.random() * 3, malla: hacerDron() });
  }
  I.drones.forEach((d, i) => {
    d.t += dt;
    const sale = i >= quiero, a = d.fase + d.t * 0.8, encima = !sale && h > 0.9;
    // con la huella muy alta se plantan delante, a la altura del parabrisas, para acojonar
    const vP = Math.hypot(P.vx, P.vz), fx = vP > 2 ? P.vx / vP : Math.cos(J.modo === 'pie' ? yo.a : coche.a), fz = vP > 2 ? P.vz / vP : Math.sin(J.modo === 'pie' ? yo.a : coche.a);
    const delante = 8 + vP * 0.45, lado = (i - (quiero - 1) / 2) * 4.2;
    const ox = sale ? (d.x - P.x) * 3 : encima ? fx * delante - fz * lado : Math.cos(a) * 14, oz = sale ? (d.z - P.z) * 3 : encima ? fz * delante + fx * lado : Math.sin(a) * 9;
    const tx = P.x + ox, tz = P.z + oz, ty = P.y + (sale ? 70 : encima ? 2.4 + Math.sin(d.t * 3) * 0.3 : 6.5 + Math.sin(d.t * 1.3) * 0.6);
    const dx = tx - d.x, dy = ty - d.y, dz = tz - d.z, dd = Math.hypot(dx, dy, dz) || 1, v = Math.min(encima ? 90 : 70, dd * (encima ? 4 : 2.5)), k = Math.min(1, dt * (encima ? 5 : 3));
    d.vx += (dx / dd * v - d.vx) * k; d.vy += (dy / dd * v - d.vy) * k; d.vz += (dz / dd * v - d.vz) * k;
    d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    d.lejos = Math.hypot(d.x - P.x, d.z - P.z) > 320;
    d.malla.position.set(d.x, d.y, d.z); d.malla.rotation.set(d.vz * 0.012, 0, -d.vx * 0.012);
    for (const hl of d.malla.userData.helices) hl.rotation.y += dt * 40;
    if (d.cartel) { d.cartelT -= dt; if (d.cartelT <= 0) { d.malla.remove(d.cartel); d.cartel.material.map.dispose(); d.cartel = null; } }
    d.hablaT -= dt;
    if (!sale && d.hablaT <= 0 && Math.hypot(d.x - P.x, d.z - P.z) < 40) {
      d.hablaT = 7 + Math.random() * 5;
      const frases = h >= 1 ? ['PATRULLA EN CAMINO', 'NO SE MUEVA'] : h > 0.8 ? ['PATRULLA AVISADA', `HUELLA ${Math.round(h * 100)}%`] : [`HUELLA ${Math.round(h * 100)}%`, 'REGISTRANDO', 'SONRÍA'];
      letrero(d, frases[Math.floor(Math.random() * frases.length)], 2.4);
    }
  });
  I.drones = I.drones.filter((d, i) => { const queda = i < quiero || !d.lejos; if (!queda) quitar(d.malla); return queda; });
  const nivel = h >= 1 ? 3 : h > 0.8 ? 2 : h > 0.55 ? 1 : 0;
  if (I.drones.some((d) => Math.hypot(d.x - P.x, d.z - P.z) < 30) && nivel > I.avisado) {
    I.avisado = nivel;
    const pct = Math.round(h * 100);
    if (nivel === 1) sms('INABA', `Aviso: su huella de carbono está al ${pct} % del límite. Ref. ${1000 + Math.floor(Math.random() * 9000)}.`);
    if (nivel === 2) sms('INABA', 'Patrulla avisada. Detenga el vehículo en lugar seguro. O recoja basura.');
    if (nivel === 3) sms('INABA', `Huella al ${pct} %: patrulla en camino. No se mueva. Sonría.`);
  }
  if (nivel < I.avisado && h < 0.5) I.avisado = 0;
  // patrullas: con la huella al límite salen a por ti por la carretera (una por detrás y, si te pasas mucho, otra por delante)
  if (h >= 1 && !I.patrullas.length && !I.calma && !I.detencion) {
    const c = carreteraCerca(P.x, P.z, 600), n = h > 1.3 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      let x = P.x - Math.cos(coche.a) * 380 * (i ? -1 : 1), z = P.z - Math.sin(coche.a) * 380 * (i ? -1 : 1);
      if (c && Math.abs(c.d) < 600) {
        const v = c.v, s0 = v.s[c.k] + c.t * (v.s[c.k + 1] - v.s[c.k]), dx = v.x[c.k + 1] - v.x[c.k], dz = v.z[c.k + 1] - v.z[c.k];
        const sentido = Math.sign(Math.cos(coche.a) * dx + Math.sin(coche.a) * dz) || 1, q = puntoS(v, s0 - 380 * sentido * (i ? -1 : 1));
        x = q.x; z = q.z;
      }
      I.patrullas.push({ x, z, y: pisoEn(x, z).y, a: Math.atan2(P.z - z, P.x - x), v: 15, pillado: 0, lejos: 0, agente: J.agentes++, malla: hacerPatrulla() });
    }
    avisar('🚨 ¡Patrulla del INABA! Te persiguen. Piérdelos (o baja la huella recogiendo basura).', 4000);
  }
  for (const p of I.patrullas) {
    if (p.retira !== undefined) { p.retira -= dt; p.v = 0; ponerPatrulla(p); continue; }
    const d = Math.hypot(P.x - p.x, P.z - p.z), adelanto = Math.min(1.2, d / 40);
    const obj = Math.atan2(P.z + P.vz * adelanto - p.z, P.x + P.vx * adelanto - p.x);
    p.a += lim(Math.atan2(Math.sin(obj - p.a), Math.cos(obj - p.a)), -1.9 * dt, 1.9 * dt);
    const sup = SUP[superficie(p.x, p.z).tipo] || SUP.campo, vmax = VMAX * 1.22 * sup.vel * (d < 15 ? 0.7 : 1);
    p.v += lim(vmax - p.v, -14 * dt, 7 * dt);
    p.x += Math.cos(p.a) * p.v * dt; p.z += Math.sin(p.a) * p.v * dt;
    for (const car of trafico) if (car.v && Math.hypot(car.x - p.x, car.z - p.z) < 3.2) { p.v *= 0.4; car.parado = Math.max(car.parado, 1.4); }
    if (d < 7) {
      if (!pie) {
        const rel = Math.hypot(coche.vx - Math.cos(p.a) * p.v, coche.vz - Math.sin(p.a) * p.v);
        if (d < 4.2 && rel > VMAX * 0.45) {                    // ¡embestida!
          golpear(rel * 0.6); coche.golpeT = 0.5; sonarGolpe(rel);
          coche.vx += (coche.x - p.x) / (d || 1) * 6; coche.vz += (coche.z - p.z) / (d || 1) * 6; p.v *= 0.3;
          if (coche.derrape > 0) { coche.derrape = 0; coche.mult = 1; }
          avisar('¡Embestida!', 1200);
        }
        p.pillado += dt * (Math.hypot(coche.vx, coche.vz) < VMAX * 0.3 ? 2.2 : 0.5);
      } else p.pillado += dt * 3;
    } else p.pillado = Math.max(0, p.pillado - dt * 0.5);
    p.lejos = d > 600 ? p.lejos + dt : 0;
    ponerPatrulla(p);
  }
  const pilla = I.patrullas.find((p) => p.pillado > 1.2);
  if (pilla) {
    for (const p of I.patrullas) if (p !== pilla) quitar(p.malla);
    for (const d of I.drones) quitar(d.malla);
    I.patrullas = [pilla]; pilla.v = 0; pilla.pillado = 0; pilla.retira = 6; I.drones = []; I.calma = 120; I.avisado = 0;
    detener(pilla);
    return;
  }
  if (I.patrullas.length && I.patrullas.every((p) => p.retira !== undefined)) {
    I.patrullas = I.patrullas.filter((p) => { if (p.retira > 0) return true; quitar(p.malla); return false; });
    return;
  }
  const antes = I.patrullas.length;
  I.patrullas = I.patrullas.filter((p) => { if (p.lejos < 5) return true; quitar(p.malla); return false; });
  if (antes && !I.patrullas.length) { I.calma = 50; avisar('😮‍💨 Has despistado a la patrulla del INABA… por ahora.', 3000); }
  if (I.patrullas.length && h < 0.8) {
    for (const p of I.patrullas) quitar(p.malla);
    I.patrullas = []; I.calma = 30; avisar('La patrulla del INABA se retira: tu huella ya no da para multa.', 3000);
  }
}
function ponerPatrulla(p) {
  p.y = pisoEn(p.x, p.z, p.y + 1).y;
  p.malla.position.set(p.x, p.y, p.z); p.malla.rotation.set(0, -p.a, 0);
  const [a, b] = p.malla.userData.luces, on = Math.floor(performance.now() / 180) % 2;
  a.color.setHex(on ? 0x2a7bff : 0x0a1a40); b.color.setHex(on ? 0x40102a : 0xff4fb8);
}
// Te pillan: dos arlequines te sacan de la furgo, paliza (breve y de dibujos), fundido a negro y al calabozo (en el 2D).
const PALIZA = { llegan: 0.7, pegan: 2.6, ko: 3.4 };
const GOLPES = ['¡PAF!', '¡ZAS!', '¡TOMA!', '¡PLOF!', '¡JIJI!', '¡ZASCA!'];
function detener(p) {
  if (J.modo === 'furgo') bajar(true);
  const ags = [0, 1].map((i) => {
    const a = Personas ? Personas.agente(D, p.agente + i) : { nombre: 'Agente del INABA', aspecto: PROTA };
    const o = persona(a.aspecto); o.mover(p.x + (i ? 1.2 : -1.2), p.z, p.y); return { nombre: a.nombre, o };
  });
  INABA.detencion = { t: 0, de: { x: p.x, z: p.z }, x: yo.x, z: yo.z, ags, golpe: 0, n: p.agente };
  flotante('¡QUEDA DETENIDO! ¡JIJIJI!', p.x, p.y + 3, p.z, '#ff4fb8ee', 1.6);
}
function actualizarDetencion(dt) {
  const d = INABA.detencion;
  d.t += dt;
  d.ags.forEach(({ o }, i) => {
    let tx, tz;
    if (d.t < PALIZA.llegan) { const k = d.t / PALIZA.llegan; tx = d.de.x + (d.x - d.de.x) * k + (i ? 0.6 : -0.6) * k; tz = d.de.z + (d.z - d.de.z) * k; }
    else { const ang = (d.t - PALIZA.llegan) * 7 + i * Math.PI, rr = d.t < PALIZA.pegan ? 0.9 : 1.5; tx = d.x + Math.cos(ang) * rr; tz = d.z + Math.sin(ang) * rr; }
    o.mover(tx, tz, pisoEn(tx, tz, yo.y + 1).y, Math.atan2(d.z - tz, d.x - tx), Math.floor(d.t * 8) % 2 + 1);
  });
  if (d.t > PALIZA.llegan && d.t < PALIZA.pegan) {
    d.golpe -= dt;
    if (d.golpe <= 0) {
      d.golpe = 0.26; coche.golpeT = 0.35;
      flotante(GOLPES[Math.floor(Math.random() * GOLPES.length)], yo.x + (Math.random() - 0.5), yo.y + 2.2, yo.z + (Math.random() - 0.5), '#ff4fb8ee', 0.5);
      emitir(yo.x, yo.z, [1, 0.85, 0.3], 3, 4, yo.y + 1);
    }
    yo.p.mover(yo.x + Math.sin(d.t * 40) * 0.05, yo.z, yo.y, yo.a, 0);
  }
  if (d.t >= PALIZA.pegan) yo.p.ko = true;
  if (d.t >= PALIZA.ko && !d.fundido) { d.fundido = true; fundir(true, () => encarcelar(d)); }
}
function encarcelar(d) {
  if (enPartida) {
    guardarEnPartida({ pendiente: { tipo: 'carcel', agente: d.n } });
    jugando = false; irAl2D();
    return;
  }
  // en una prueba suelta no hay calabozo: se sigue, con la huella a medias
  for (const { o } of d.ags) { scene.remove(o.s); personas.delete(o); }
  for (const p of INABA.patrullas) quitar(p.malla);
  INABA.patrullas = []; INABA.detencion = null;
  J.huella = LIMITE * 0.45; yo.p.ko = false;
  avisar('En una prueba suelta no hay calabozo: sigues, con la huella al 45 %. Con tu partida, acabarías en la celda (2D).', 4200);
  fundir(false);
}
let fundidoFin = null;
function fundir(negro, alFinal) {
  const f = $('fundido'); f.hidden = false;
  requestAnimationFrame(() => { f.classList.toggle('negro', negro); });
  clearTimeout(fundidoFin);
  fundidoFin = setTimeout(() => { if (!negro) f.hidden = true; if (alFinal) alFinal(); }, 1300);
}

// --- ciudades con mapa propio (Badajoz) y campamentos de WTF: se entra al 2D
const ENTRADAS = (D.mundo && D.mundo.entradas) || [];
let ciudadFuera = null, avisoCiudad = null;
function revisarCiudades() {
  const P = yoPos();
  for (const ent of ENTRADAS) {
    const p = W.pueblos.find((q) => q.nombre === ent.pueblo);
    if (!p || !ent.accesos) continue;
    const d = Math.hypot(P.x - p.x, P.z - p.z), dentro = p.r * 0.75;
    if (ciudadFuera === p.nombre) { if (d > dentro + 250) ciudadFuera = null; continue; }
    if (d < p.r * 1.2 && avisoCiudad !== p.nombre) {
      avisoCiudad = p.nombre;
      avisar(enPartida ? `🏙 ${p.nombre}: la ciudad se juega en 2D. Entra y sigues allí.` : `🏙 ${p.nombre} se juega en 2D (con tu partida; en una prueba suelta, sigues en 3D).`, 3600);
    }
    if (d > p.r * 1.6 && avisoCiudad === p.nombre) avisoCiudad = null;
    if (d < dentro && enPartida && !INABA.detencion) {
      const dx = P.x - p.x, dz = P.z - p.z, lado = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'este' : 'oeste') : (dz > 0 ? 'sur' : 'norte');
      const acc = ent.accesos[lado] || Object.values(ent.accesos)[0];
      ciudadFuera = p.nombre;
      entrarAl2D(acc.a, acc.furgo, `${p.nombre} ${lado}`);
    }
  }
}
function entrarWTF(e) {
  if (!enPartida) { avisar(`🌳 Con tu partida, aquí entras al campamento de WTF (${e.nombre}), en 2D.`, 3200); return; }
  entrarAl2D(`wtf-${e.id}`, { x: 3 * 16, y: 10.5 * 16, ang: 0 }, `campamento de WTF · ${e.nombre}`, { x: coche.x, z: coche.z, a: coche.a + Math.PI });
}
// Al 2D en un mapa suyo (la ciudad o el campamento): en la furgo, entra la furgo; a pie, entras tú y la furgo se queda
// aparcada en la carretera. `retorno`: dónde aparecer al volver al 3D (el 2D sale por otro sitio del mapa grande).
function entrarAl2D(mapa, furgo2d, nombre, retorno) {
  jugando = false;
  avisar(`→ ${nombre} (2D)`, 2000);
  fundir(true, () => {
    const T = 16, cambios = { mapa };
    if (J.modo === 'furgo') Object.assign(cambios, { modo: 'furgo', furgo: { mapa, x: furgo2d.x, y: furgo2d.y, ang: furgo2d.ang }, jugador: { x: Math.floor(furgo2d.x / T), y: Math.floor(furgo2d.y / T), dir: 'abajo' } });
    else Object.assign(cambios, { modo: 'pie', bici: false, jugador: { x: Math.floor(furgo2d.x / T), y: Math.floor(furgo2d.y / T), dir: 'abajo' } });
    if (retorno) cambios.retorno3d = retorno;
    guardarEnPartida(cambios);
    irAl2D();
  });
}
// Escribe en la partida del juego lo que ha pasado aquí: dónde está la furgo (y tú), la hora, la huella, los golpes,
// la basura de la furgo (ecosim.js) y los flags.
function guardarEnPartida(cambios = {}) {
  if (!enPartida || !Partida) return;
  const p = Partida.leer();
  if (!p) return;
  Partida.desde3D(p, { x: aReal(coche.x), z: aReal(coche.z), a: coche.a, reloj: Cielo ? Cielo.guardar() : undefined });
  if (J.modo === 'pie') { const K = Partida.k; p.modo = 'pie'; p.bici = false; p.jugador = { x: Math.floor(aReal(yo.x) * K / 16), y: Math.floor(aReal(yo.z) * K / 16), dir: 'abajo' }; }
  Object.assign(p, { huella: +J.huella.toFixed(2), contaminado: +J.contaminado.toFixed(2), danio: Math.round(J.danio), flags: [...J.flags], agentes: J.agentes,
    dinero: J.dinero, psico: Math.max(0, Math.round(psico)) });
  if (Eco) p.eco = Eco.guardar();
  delete p.retorno3d; delete p.pendiente;
  Object.assign(p, cambios);
  Partida.escribir(p);
}
function cargarDePartida(p) {
  J.huella = p.huella || 0; J.contaminado = p.contaminado || 0; J.danio = p.danio || 0; J.agentes = p.agentes || 0;
  J.flags = new Set(p.flags || []); J.modo = 'furgo'; J.dinero = p.dinero ?? 100; psico = p.psico || 0;
  if (Eco) Eco.cargar(p.eco);
}
function partidaNueva() { Object.assign(J, { huella: 0, contaminado: 0, danio: 0, agentes: 0, flags: new Set(), modo: 'furgo', dinero: 100 }); psico = 0; if (Eco) Eco.cargar(null); }

// --- diálogos: un cuadro con la cara del que habla (pixel art); el juego se para hasta que lo cierras (E / ✋ / ○)
let dialogoAbierto = null;
function dialogo(lineas, quien, alFinal) {
  dialogoAbierto = { lineas, i: 0, quien, alFinal };
  $('dialogo').hidden = false; pintarDialogo();
}
function pintarDialogo() {
  const d = dialogoAbierto, c = $('dialogo-cara'), x = c.getContext('2d');
  $('dialogo-nombre').textContent = d.quien ? d.quien.nombre : '';
  $('dialogo-texto').textContent = d.lineas[d.i];
  x.clearRect(0, 0, c.width, c.height); c.hidden = !d.quien;
  if (d.quien && Personas) Personas.dibujar(x, d.quien.aspecto, 0, 4, 'abajo', 0, false, 0);
}
function seguirDialogo() {
  const d = dialogoAbierto;
  if (!d) return false;
  if (++d.i < d.lineas.length) { pintarDialogo(); return true; }
  dialogoAbierto = null; $('dialogo').hidden = true; ultimo = performance.now();
  if (d.alFinal) d.alFinal();
  return true;
}

// --- atropellos a pie (motor.js → atropellar): con 60 € o más, el dron del seguro privado; sin ellos, la ambulancia
// chunga y su pinchazo (colores que bailan un rato). Personajes y textos de datos.js (atropello).
const AT = D.atropello || null;
const MAT_SEGURO = { cuerpo: matCaja(0xe8edf2), brazo: matCaja(0xb0b8c4), helice: MAT_DRON.helice, luz: new THREE.MeshBasicMaterial({ color: 0x40ff80 }) };
let emergencia = null, psico = 0, psicoT = 0;
function hacerAmbulancia() {
  const g = new THREE.Group(), blanco = matCaja(0xf0efe6), franja = matCaja(0xc9d36a), naranja = new THREE.MeshBasicMaterial({ color: 0xff9a00 });
  g.add(caja(5.2, 2.1, 2.1, blanco, 0, 1.45, 0), caja(5.22, 0.35, 2.12, franja, 0, 1.2, 0), caja(1.2, 0.8, 1.9, MAT_CRISTAL, 2.0, 2.0, 0), caja(0.4, 0.22, 1.2, naranja, 0.6, 2.62, 0));
  for (const [x, z] of [[1.7, -0.9], [1.7, 0.9], [-1.7, -0.9], [-1.7, 0.9]]) { const r = rueda(); r.position.set(x, 0.38, z); g.add(r); }
  g.rotation.order = 'YXZ'; scene.add(g);
  return g;
}
function revisarAtropellos() {
  if (J.modo !== 'pie' || emergencia || INABA.detencion || !AT) return;
  for (const c of trafico) {
    if (!c.v || c.vel < 3 || Math.abs((c.y ?? yo.y) - yo.y) > 1.6) continue;
    const dx = yo.x - c.x, dz = yo.z - c.z, ca = Math.cos(c.a), sa = Math.sin(c.a);
    if (Math.abs(dx * ca + dz * sa) < TURISMO.l + 0.35 && Math.abs(-dx * sa + dz * ca) < TURISMO.w + 0.35) { atropellar(c); return; }
  }
}
function atropellar(c) {
  const v = c.vel;
  emergencia = { fase: 'suelo', t: 0 };
  yo.x += Math.cos(c.a) * Math.min(6, v * 0.25); yo.z += Math.sin(c.a) * Math.min(6, v * 0.25); yo.y = pisoEn(yo.x, yo.z, yo.y + 0.3).y;
  yo.p.ko = true; yo.p.mover(yo.x, yo.z, yo.y, yo.a, 0); coche.golpeT = 0.6; sonarGolpe(v * 1.5);
  for (let i = 0; i < 6; i++) emitir(yo.x, yo.z, [1, 0.8, 0.3], 3, 5, yo.y + 1);
  c.parado = 4; c.vel *= 0.3;
  avisar(v * KMH > 60 ? '💥 ¡Te ha atropellado un coche! Ves estrellitas.' : '💥 ¡Un coche te ha arrollado!', 2400);
}
function actualizarEmergencia(dt) {
  const e = emergencia;
  e.t += dt;
  if (e.fase === 'suelo' && e.t > 1.6) {
    e.fase = 'espera';
    if (J.dinero >= AT.precio) dialogo(AT.llamada(AT.precio), AT.seguro, () => {
      const m = hacerDron(MAT_SEGURO); m.position.set(yo.x + 14, yo.y + 30, yo.z - 10);
      Object.assign(e, { fase: 'dron', t: 0, m, de: m.position.clone() });
    });
    else dialogo(AT.sinDinero(J.dinero, AT.precio), null, () => {
      const c = carreteraCerca(yo.x, yo.z, 200), m = hacerAmbulancia();
      let ax = yo.x + 60, az = yo.z;
      if (c) { const q = puntoS(c.v, c.v.s[c.k] + 70); ax = q.x; az = q.z; }
      Object.assign(e, { fase: 'ambulancia', t: 0, m, ax, az });
    });
    return;
  }
  if (e.fase === 'dron') {                        // baja en picado, te escanea y te cura con lucecitas verdes
    const k = Math.min(1, e.t / 2.4);
    e.m.position.set(e.de.x + (yo.x - e.de.x) * k, e.de.y + (yo.y + 2.6 - e.de.y) * k, e.de.z + (yo.z - e.de.z) * k);
    for (const h of e.m.userData.helices) h.rotation.y += dt * 40;
    if (e.t > 2.4 && e.t < 4.2 && Math.random() < dt * 14) emitir(yo.x + (Math.random() - 0.5), yo.z + (Math.random() - 0.5), [0.3, 1, 0.5], 1, 2, yo.y + 0.5);
    if (e.t > 4.4) {
      J.dinero -= AT.precio; quitar(e.m); emergencia = null; yo.p.ko = false;
      dialogo(AT.curado(J.dinero), AT.seguro);
    }
    return;
  }
  if (e.fase === 'ambulancia') {                  // llega dando tumbos, echando humo
    const k = Math.min(1, e.t / 3.2), ease = 1 - (1 - k) * (1 - k);
    const tx = yo.x + 5, tz = yo.z, x = e.ax + (tx - e.ax) * ease, z = e.az + (tz - e.az) * ease;
    e.m.position.set(x, pisoEn(x, z, yo.y + 3).y, z); e.m.rotation.set(0, -Math.atan2(tz - e.az, tx - e.ax), Math.sin(e.t * 9) * 0.03);
    if (Math.random() < dt * 8) emitir(x, z, [0.25, 0.25, 0.27], 1, 1.5, e.m.position.y + 0.6);
    if (e.t > 3.4) {
      e.fase = 'pinchazo';
      const s = persona(AT.sanitario.aspecto); s.mover(yo.x + 1.2, yo.z + 0.6, yo.y, Math.PI);
      dialogo(AT.pinchazo, AT.sanitario, () => {
        scene.remove(s.s); personas.delete(s); quitar(e.m);
        emergencia = null; yo.p.ko = false; psico = 75; psicoT = 0;
        avisar('🌈 Todo brilla un poquito demasiado…', 3000);
      });
    }
  }
}
// El pinchazo: colores que bailan y la pantalla que respira (como efectoPsico en motor.js)
function efectoPsico(dt) {
  const l = renderer.domElement;
  if (psico <= 0) { if (l.style.filter) { l.style.filter = ''; l.style.transform = ''; } return; }
  psico -= dt; psicoT += dt;
  const f = Math.min(1, psico / 10);
  l.style.filter = `hue-rotate(${Math.round((psicoT * 70) % 360)}deg) saturate(${(1 + 1.2 * f).toFixed(2)}) contrast(${(1 + 0.15 * f).toFixed(2)})`;
  l.style.transform = `rotate(${(Math.sin(psicoT * 1.3) * 0.9 * f).toFixed(2)}deg) scale(${(1 + 0.02 * f * (1 + Math.sin(psicoT * 2.1))).toFixed(3)})`;
  if (AT && Math.floor(psicoT / 12) !== Math.floor((psicoT - dt) / 12) && psico > 5) avisar(`🌈 ${AT.delirios[Math.floor(psicoT / 12) % AT.delirios.length]}`, 2600);
  if (psico <= 0) { l.style.filter = ''; l.style.transform = ''; avisar('Se te pasa el colocón de la vitamina especial. Uf.', 2600); }
}

// --- la acción (A / E / ○): lo que toque según dónde estés
function accionAqui() {
  if (INABA.detencion || emergencia || dialogoAbierto || !jugando) return null;
  const P = yoPos(), pie = J.modo === 'pie', lento = pie || Math.hypot(coche.vx, coche.vz) < 3.3;
  if (!pie && lento) { const b = basuraAlAlcance(P, 6.5); if (b) return { texto: '🗑 Recoger basura', hacer: () => recoger(b, true) }; }
  const t = W.talleres.find((q) => Math.hypot(q.x - P.x, q.z - P.z) < 26);
  if (t && lento && J.danio >= 1) return { texto: `🔧 Arreglar la furgo (${Math.ceil(J.danio) * 2} €)`, hacer: () => taller(t) };
  const e = W.espacios.find((q) => Math.hypot(q.x - P.x, q.z - P.z) < 24);
  if (e && lento && e.puesto && cargaBasura()) return { texto: `♻ Entregar la basura (${cargaBasura()})`, hacer: () => entregarBasura(e) };
  if (e && lento && !e.puesto) return { texto: '🌳 Entrar al campamento de WTF', hacer: () => entrarWTF(e) };
  if (pie && Math.hypot(coche.x - yo.x, coche.z - yo.z) < 4) return { texto: '🚐 Subir a la furgo', hacer: subir };
  if (!pie && lento) return { texto: '🚶 Bajar de la furgo', hacer: () => bajar(false) };
  if (!pie && !avisoBasura && basuraAlAlcance(P, 30)) { avisoBasura = true; avisar('🗑 Basura en la cuneta. Arrímate despacio y pulsa A: la recoges desde la ventanilla.', 3600); }
  return null;
}
let accionActual = null;
// El taller (inventado): 2 € por punto de golpes, como Bill el Púas (recados.js), y una hora de espera.
function taller(t) {
  const d = Math.ceil(J.danio), precio = d * 2;
  if (J.dinero < precio) { dialogo([`«Tiene un ${d} % de golpes: son ${precio} € (2 € por punto). Llevas ${J.dinero} €.»`, '«Sin dinero no hay chapa. Vuelve cuando lo tengas.»'], MECANICO); return; }
  dialogo([`«Madre mía, cómo me la has traído. Tiene un ${d} % de golpes.»`, `«Te la dejo como nueva por ${precio} € (2 € por punto). Una horita.»`], MECANICO, () => {
    jugando = false;
    fundir(true, () => {
      J.dinero -= precio; J.danio = 0; if (Cielo) Cielo.pasar(60);
      fundir(false); jugando = true; ultimo = performance.now(); requestAnimationFrame(bucle);
      dialogo(['Chapa, pintura y un par de tornillos que le faltaban. Como nueva. Bueno, como antes.'], MECANICO);
    });
  });
}
const cargaBasura = () => (Eco ? Object.values(Eco.estado.carga.residuos).reduce((a, b) => a + b, 0) : 0);
function entregarBasura(e) {
  const r = Eco.entregarResiduos(aReal(e.x), aReal(e.z));
  if (!r) return;
  avisar(`♻ ${e.nombre}: clasifican ${r.n} residuo${r.n > 1 ? 's' : ''} (${r.filas.map((f) => `${f.n} de ${(f.nombre || f.id).toLowerCase()}`).join(', ')}). WTF te lo apunta.`, 4200);
}
// En los campamentos y puestos de WTF la huella baja sola, parado (motor.js → huellaWtf).
let wtfAviso = null;
function huellaWtf(dt, v) {
  const P = yoPos(), e = v < 3 ? W.espacios.find((q) => Math.abs(q.x - P.x) < 45 && Math.abs(q.z - P.z) < 45) : null;
  if (!e) { wtfAviso = null; return; }
  if (wtfAviso !== e.id) { wtfAviso = e.id; if (J.huella > 0) avisar('🌱 WTF: aquí tu huella de carbono baja poco a poco.', 2800); }
  J.huella = Math.max(0, J.huella - LIMITE * 0.004 * dt);
}
function accion() { if (seguirDialogo()) return; const a = accionAqui(); if (a) a.hacer(); }
let juegoT = 0, guardarT = 10, ecoT = 0;
function juego(dt, ent, v) {
  if (smsT > 0) { smsT -= dt; if (smsT <= 0) $('sms').hidden = true; }
  recogerT -= dt;
  calado = Math.max(0, calado - dt);
  if (J.danio >= 100 && J.modo === 'furgo' && v > 2) { caladoT -= dt; if (caladoT <= 0) { caladoT = 6 + Math.random() * 9; calado = 1.6; avisar('💀 La furgo se cala… (cof, cof)', 1500); } }
  contaminar(dt, v);
  huellaWtf(dt, v);
  if (J.modo === 'furgo') humoEscape(dt, ent.gas);
  moverINABA(dt);
  revisarAtropellos();
  if (emergencia) actualizarEmergencia(dt);
  efectoPsico(dt);
  if (INABA.detencion) actualizarDetencion(dt);
  moverFlotantes(dt);
  pintarPersonas();
  revisarCiudades();
  ecoT -= dt; if (ecoT <= 0 && Eco && Cielo && Cielo.t !== null) { ecoT = 2; Eco.avanzar(Cielo.t / 60000); }
  guardarT -= dt; if (guardarT <= 0) { guardarT = 10; guardarEnPartida(); }
  juegoT -= dt;
  if (juegoT > 0) return;
  juegoT = 0.2;
  accionActual = accionAqui();
  $('accion').hidden = !accionActual;
  if (accionActual) $('accion-texto').textContent = accionActual.texto;
  const pct = J.huella / LIMITE * 100;
  $('huella-barra').style.width = `${Math.min(100, pct)}%`;
  $('huella').classList.toggle('peligro', pct > 75);
  $('huella').title = `Huella de carbono: ${Math.round(pct)} %`;
  $('danio').textContent = J.danio >= 1 ? `🔧 ${Math.round(J.danio)} %` : '';
  $('dinero').textContent = `💶 ${J.dinero} €`;
  hudDestino();
  $('danio').classList.toggle('peligro', J.danio >= 80);
}

// ------------------------------------------------------------------ tu partida (nucleo/partida.js)
// Si la partida del juego ya tiene la furgo, se sigue con ella: empiezas donde está y, al volver al 2D, la furgo se
// queda donde la dejes aquí, con la hora que haya pasado. Las salidas de prueba no tocan la partida.

const Partida = window.CaravanPartida, Cielo = window.CaravanCielo;
let enPartida = false;
function puebloCercano(x, z, max = 4000) {
  let mejor = null, dm = max;
  for (const p of W.pueblos) { const d = Math.hypot(p.x - x, p.z - z); if (d < dm) { dm = d; mejor = p; } }
  return mejor;
}
function montarTuPartida() {
  const p = Partida && Partida.leer();
  if (!Partida || !Partida.conFurgo(p)) return;
  const mr = Partida.furgoEnMetros(p), m = mr && { x: aJuego(mr.x), z: aJuego(mr.z), a: mr.a };
  let punto, texto;
  if (m) {
    // al salir de un campamento de WTF, el 2D deja la furgo en el campamento: se vuelve al sitio de la carretera
    const R = p.retorno3d && Math.hypot(p.retorno3d.x - m.x, p.retorno3d.z - m.z) < 800 ? p.retorno3d : null;
    const c = carreteraCerca((R || m).x, (R || m).z, 400), pb = puebloCercano((R || m).x, (R || m).z);
    punto = R ? { x: R.x, z: R.z, a: R.a, exacto: true } : { x: m.x, z: m.z, a: m.a, exacto: true };
    texto = `La furgo${c ? ` en la ${c.v.ref}` : ' en el campo'}${pb ? `, cerca de ${pb.nombre}` : ''}`;
  } else {
    const nombre = Partida.ciudadDe(p), pb = W.pueblos.find((q) => q.nombre === nombre);
    if (!pb) return;
    punto = { x: pb.x, z: pb.z };
    texto = `Sales de ${nombre} a su carretera (la ciudad se juega en 2D)`;
  }
  if (p.modo === 'pie' && m && p.jugador) {                      // a pie en el mapa grande: tú, cerca de la furgo
    const K = Partida.k, x = aJuego((p.jugador.x + 0.5) * Partida.T / K), z = aJuego((p.jugador.y + 0.5) * Partida.T / K);
    if (Math.hypot(x - m.x, z - m.z) < 100) punto.pie = { x, z };
  }
  const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `▶ Seguir tu partida<small>${texto}</small>`;
  b.addEventListener('click', () => {
    iniciarSonido(); enPartida = true; cargarDePartida(p); if (Cielo) Cielo.cargar(p.reloj);
    ciudadFuera = null;
    for (const ent of ENTRADAS) {                                  // si empiezas en la ciudad (acabas de salir), no te vuelve a meter
      const q = W.pueblos.find((c) => c.nombre === ent.pueblo);
      if (q && Math.hypot(q.x - punto.x, q.z - punto.z) < q.r * 1.1) ciudadFuera = q.nombre;
    }
    empezar(punto);
    if (punto.pie) { bajar(true); yo.x = punto.pie.x; yo.z = punto.pie.z; yo.y = pisoEn(yo.x, yo.z).y; yo.p.mover(yo.x, yo.z, yo.y, yo.a); camaraPie(0, true); }
  });
  $('tu-partida-botones').appendChild(b);
  $('tu-partida').hidden = false;
  $('salidas-titulo').textContent = 'O una prueba suelta (no toca tu partida):';
  // viene del 2D (al salir a la carretera): se sigue directamente
  if (location.hash === '#seguir') { history.replaceState(null, '', location.pathname + location.search); b.click(); }
}
function salidaDePrueba(punto) { iniciarSonido(); enPartida = false; partidaNueva(); if (Cielo) Cielo.cargar(); empezar(punto); }
// Al 2D (ciudad, campamento, calabozo o el botón «2D»): con la portada puesta, que el 2D quita al dibujar.
function irAl2D() { if (Portada) Portada.mostrar(); jugando = false; location.href = '../'; }
// «2D»: la carretera vuelve a jugarse en 2D (hasta que en el juego pulses «🧪 3D»)
function volverAl2D() {
  guardarEnPartida();
  if (Partida) Partida.ponerCarretera('2d');
  jugando = false;
  irAl2D();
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
    posar();
    trozoActual = '';
  } else if (punto) {
    // sin carretera grande cerca (los datos solo traen autovías y nacionales): se empieza en el sitio, campo a través
    if (punto.rapida === false || !colocar(punto.x, punto.z, true)) {
      const c = carreteraCerca(punto.x, punto.z, 1500);
      if (punto.rapida !== false && c) colocar(punto.x, punto.z, false);
      else { Object.assign(coche, { x: punto.x, z: punto.z + 25, a: -Math.PI / 2, vx: 0, vz: 0, giro: 0, yaw: 0, atascado: 0, hundir: 0 }); posar(); }
    }
    trozoActual = '';
  }
  $('salida').hidden = true; $('puerta').hidden = true; $('juego').hidden = false;
  $('b-2d').hidden = !enPartida;
  if (J.modo === 'pie' && !yo.p) J.modo = 'furgo';
  medida.calentar = 3; medida.n = medida.t = 0;
  ajustar();
  actualizarPiezas(coche.x, coche.z, true); rellenarTrozos(coche.x, coche.z); moverSuelo(coche.x, coche.z, true); revisarSitios();
  if (!empezado) { for (let i = 0; i < 22; i++) { const c = { malla: hacerCoche(i), v: null, x: 0, z: 0, a: 0, vel: 0 }; scene.add(c.malla); trafico.push(c); } empezado = true; }
  moverCamara(0, true);
  jugando = true; ultimo = performance.now();
  requestAnimationFrame(bucle);
  if (Portada) { Portada.quitar(); Portada.precargar(); }   // venías del 2D: fuera la portada cuando ya se ve la carretera
}
function ajustar() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix();
}
addEventListener('resize', ajustar);
document.addEventListener('visibilitychange', () => { if (document.hidden && jugando) { guardarEnPartida(); abrirMenu(); } });
addEventListener('pagehide', () => { if (jugando) guardarEnPartida(); });

let sitiosT = 0, calado = 0, caladoT = 8;
function bucle(ahora) {
  if (!jugando) return;
  const dtReal = Math.max(0, (ahora - ultimo) / 1000), dt = Math.min(0.05, dtReal); ultimo = ahora;
  if (dt < 1e-4) { requestAnimationFrame(bucle); return; }     // dos fotogramas con la misma hora: nada que mover
  if (dialogoAbierto) { leerEntrada(); renderer.render(scene, camara); requestAnimationFrame(bucle); return; }   // en un diálogo, quieto
  medir(dtReal);
  if (Cielo) Cielo.avanzar(dt);                                 // el reloj del juego: 1 s = 1 min
  const ent = leerEntrada();
  if (calado > 0) ent.gas = 0;
  const pie = J.modo === 'pie';
  let r = { vF: 0, vR: 0 };
  if (!pie) for (let s = 0; s < 2; s++) r = fisica(dt / 2, ent);             // a pie, la furgo se queda donde la dejas
  if (pie && !INABA.detencion && !emergencia) moverAPie(dt, ent);
  moverTrafico(dt);
  moverPolvo(dt);
  actualizarPiezas(coche.x, coche.z, false);
  rellenarTrozos(coche.x, coche.z);
  moverSuelo(coche.x, coche.z);
  sitiosT -= dt; if (sitiosT <= 0) { sitiosT = 0.5; revisarSitios(); pintarBasura(); }
  // la furgo
  inclinacion(dt);
  furgo.position.set(coche.x, coche.h + coche.y, coche.z);
  furgo.quaternion.setFromUnitVectors(UP, coche.normal).multiply(QY.setFromAxisAngle(UP, -coche.a));
  const U = furgo.userData;
  U.cuerpo.rotation.x = coche.balanceo; U.cuerpo.rotation.z = coche.cabeceo;
  U.ruedas.forEach(({ piv, r: rr }, i) => { rr.rotation.z = -coche.ruedaGiro; if (i < 2) piv.rotation.y = -coche.giro * 0.5; });
  U.freno.color.setHex(ent.freno && !pie ? 0xff2a2a : 0x7a1010);
  juego(dt, ent, pie ? 0 : Math.hypot(coche.vx, coche.vz));
  sol.position.set(coche.x - 140, coche.h + 260, coche.z - 90); sol.target.position.set(coche.x, coche.h, coche.z);
  if (J.modo === 'pie') camaraPie(dt, false); else moverCamara(dt, false);
  cupula.position.copy(camara.position);
  hud(dt, r.vF);
  minimapa(dt);
  sonar(r.vF, r.vR, pie ? 0 : ent.gas);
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
  const [r] = await Promise.all([fetch(window.CARAVAN3D_MUNDO), cargarRelieve(window.CARAVAN3D_RELIEVE)]);
  if (!r.ok) throw new Error(`mapa ${r.status}`);
  const m = await r.json();
  if (m.metros) W.metros = m.metros;
  for (const c of m.carreteras) {                              // dónde empieza y acaba cada carretera (los cruces no se mueven)
    const P = linea(c.p);
    for (const [x, z] of [P[0], P[P.length - 1]]) { const key = clave(Math.floor(x / CEL), Math.floor(z / CEL)); let l = W.extremos.get(key); if (!l) W.extremos.set(key, l = []); l.push([x, z]); }
  }
  W.vias = m.carreteras.map((c, i) => montarVia(c, i));
  unirRasantes();
  W.rios = m.rios.map((rr, i) => montarRio(rr, i));
  // los pueblos, a 1/4 de su tamaño (no a 1/10: si no, un pueblo serían cuatro casas)
  W.pueblos = m.pueblos.map((p) => ({ ...p, mx: p.x, my: p.y, x: aJuego(p.x), z: aJuego(p.y), r: Math.min(1500, Math.max(70, radioNominal(p.pob) * 0.25)) }));
  await cargarBarrios();
  W.gas = m.gasolineras.map((g) => ({ ...g, x: aJuego(g.x), z: aJuego(g.y), solidos: [] }));
  W.lugares = m.lugares.map((l) => ({ ...l, x: aJuego(l.x), z: aJuego(l.y) }));
  W.espacios = m.espacios.map((e) => ({ ...e, x: aJuego((e.aparcamiento || e).x), z: aJuego((e.aparcamiento || e).y) }));
  montarCruces();
  inventarSitios();
  W.vias.forEach(echarBasura);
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
  cargarMundo().then(() => { if (Portada && !jugando) Portada.quitar(0); })
    .catch((e) => { if (Portada) Portada.quitar(0); $('cargando').textContent = `No se ha podido cargar el mapa (${e.message}).`; });
}
tablaSuperficies();
$('b-menu').addEventListener('click', (e) => { e.currentTarget.blur(); abrirMenu(); });
$('b-camara').addEventListener('click', (e) => { e.currentTarget.blur(); cambiarCamara(); });
$('b-carretera').addEventListener('click', (e) => { e.currentTarget.blur(); volverACarretera(); });
$('b-sonido').addEventListener('click', (e) => { e.currentTarget.blur(); alternarSonido(); });
$('b-2d').addEventListener('click', (e) => { e.currentTarget.blur(); volverAl2D(); });
$('b-accion').addEventListener('pointerdown', (e) => { e.preventDefault(); accion(); });
$('dialogo').addEventListener('pointerdown', (e) => { e.preventDefault(); seguirDialogo(); });
let guardada = null;
try { guardada = localStorage.getItem('caravan-clave'); } catch (e) { /* modo privado */ }
if (guardada === window.CARAVAN_CLAVE) abrirSalida();
else if (Portada) Portada.quitar(0);
$('form-clave').addEventListener('submit', async (e) => {
  e.preventDefault();
  const h = await huellaClave($('clave').value);
  if (h === window.CARAVAN_CLAVE) { try { localStorage.setItem('caravan-clave', h); } catch (er) { /* nada */ } abrirSalida(); }
  else { $('clave-error').hidden = false; $('clave').select(); }
});

// Solo en local: para las pruebas automáticas.
if (PRUEBA) {
  window.__c3d = {
    estado: () => ({ x: Math.round(coche.x), z: Math.round(coche.z), y: +coche.h.toFixed(1), aire: coche.aire, plat: coche.plat ? coche.plat.tipo : null, a: +coche.a.toFixed(2), kmh: Math.round(Math.hypot(coche.vx, coche.vz) * KMH),
      sup: coche.sup, via: coche.via ? coche.via.ref : null, atascado: !!coche.atascado, piezas: W.piezas.filter((p) => p.malla).length,
      arboles: tronco.count, casas: paredes.count, trafico: trafico.filter((c) => c.v).length, derrape: Math.round(coche.derrape), total: coche.total,
      jugando, descubiertos: descubiertos.size, huella: +J.huella.toFixed(2), danio: Math.round(J.danio), modo: J.modo,
      drones: INABA.drones.length, patrullas: INABA.patrullas.length, detencion: !!INABA.detencion, basura: W.basuraVista.length, accion: accionActual ? accionActual.texto : null }),
    juego: (o) => { if (o.huella !== undefined) J.huella = o.huella; if (o.danio !== undefined) J.danio = o.danio; if (o.flags) J.flags = new Set(o.flags); },
    accion, bajar: () => bajar(false), subir, yo: () => ({ x: yo.x, z: yo.z, y: yo.y }), golpear,
    basuraCerca: () => W.basuraVista.slice(0, 5).map((b) => ({ x: b.x, z: b.z, tipo: TIPOS_BASURA[b.tipo][1] })),
    ciudadFuera: () => ciudadFuera, entradas: ENTRADAS.map((e) => e.pueblo),
    espacios: () => W.espacios.map((e) => ({ id: e.id, nombre: e.nombre, x: e.x, z: e.z, aparcamiento: !!e.aparcamiento })),
    poner: (x, z, a = coche.a) => { coche.x = x; coche.z = z; coche.a = a; coche.vx = coche.vz = 0; coche.atascado = 0; coche.hundir = 0; posar(); moverSuelo(x, z, true); moverCamara(0, true); revisarSitios(); },
    coche: () => ({ ...coche, normal: coche.normal.toArray() }), camara: () => camara.position.toArray(), furgo: () => ({ pos: furgo.position.toArray(), q: furgo.quaternion.toArray(), cuerpo: furgo.userData.cuerpo.rotation.toArray() }),
    cruces: () => W.cruces.map((I) => ({ x: I.x, z: I.z, y: I.y, ux: I.ux, uz: I.uz, nx: I.nx, nz: I.nz, R: I.R, m: I.m, via: I.v.ref })),
    altura: (x, z) => +altura(x, z).toFixed(1), base: (x, z) => +base(x, z).toFixed(1), relieve: () => ({ real: REL.real, w: REL.w, h: REL.h }),
    velocidad: (v) => { coche.vx = Math.cos(coche.a) * v; coche.vz = Math.sin(coche.a) * v; },
    superficie: (x, z) => superficie(x, z).tipo,
    gas: () => W.gas.map((g) => [g.x, g.z, g.nombre]), caminoCerca: () => { for (const t of vecinos(coche.x, coche.z)) if (t.caminos.length) return t.caminos[0][5]; return null; },
    sup: SUP, tecla, pueblos: () => W.pueblos.map((p) => ({ nombre: p.nombre, x: p.x, z: p.z, r: p.r })),
    barroCerca: () => { for (const t of vecinos(coche.x, coche.z)) if (t.barro.length) return t.barro[0]; return null; },
    sitios: () => ({ gas: W.gas.length, gasInv: W.gas.filter((g) => g.inventada).length, puestos: W.espacios.filter((e) => e.puesto).length, wtf: W.espacios.length,
      talleres: W.talleres.map((t) => ({ x: t.x, z: t.z, nombre: t.nombre })), puestosL: W.espacios.filter((e) => e.puesto).map((e) => ({ x: e.x, z: e.z, nombre: e.nombre })),
      gasL: W.gas.map((g) => ({ x: g.x, z: g.z, inv: !!g.inventada })) }),
    vias: () => W.vias.map((v) => ({ ref: v.ref, tipo: v.tipo, n: v.x.length, x: Array.from(v.x).filter((_, i) => i % 20 === 0), z: Array.from(v.z).filter((_, i) => i % 20 === 0) })),
    extra: () => ({ dinero: J.dinero, psico: +psico.toFixed(1), emergencia: emergencia ? emergencia.fase : null, dialogo: dialogoAbierto ? { quien: dialogoAbierto.quien && dialogoAbierto.quien.nombre, linea: dialogoAbierto.lineas[dialogoAbierto.i] } : null,
      mapa: mapaAbierto, destino: W.destino, yo: { x: +yo.x.toFixed(1), z: +yo.z.toFixed(1), y: +yo.y.toFixed(2), a: +yo.a.toFixed(2) },
      drones: INABA.drones.map((d) => [d.x, d.y, d.z]).map((p) => p.map((n) => +n.toFixed(1))) }),
    dinero: (n) => { J.dinero = n; },
    barrios: (nombre) => { const p = W.pueblos.find((q) => q.nombre === nombre); return p && p.barrios ? { n: p.barrios.length, d: p.distritos.length, r: p.r, k: p.escBarrio, b: p.barrios.map((q) => ({ nombre: q.nombre, x: Math.round(q.x), z: Math.round(q.z) })) } : null; },
    barrioAqui: () => { const P = yoPos(), p = puebloEn(P.x, P.z), b = barrioEn(p, P.x, P.z); return b ? { barrio: b.barrio && b.barrio.nombre, distrito: b.distrito } : null; },
    detrasDeCoche: (d = 14) => { const c = trafico.find((q) => q.v && q.vel > 8); if (!c) return null; c.marcado = true; coche.x = c.x - Math.cos(c.a) * d; coche.z = c.z - Math.sin(c.a) * d; coche.a = c.a; posar(); coche.vx = Math.cos(c.a) * (c.vel + 15); coche.vz = Math.sin(c.a) * (c.vel + 15); return c.vel; },
    marcado: () => { const c = trafico.find((q) => q.marcado && q.v); if (!c) return null; const dx = c.x - coche.x, dz = c.z - coche.z, ca = Math.cos(coche.a), sa = Math.sin(coche.a); return { largo: +(dx * ca + dz * sa).toFixed(2), lado: +(-dx * sa + dz * ca).toFixed(2), dy: +((c.y || 0) - coche.h).toFixed(2), vel: +c.vel.toFixed(1), kmh: Math.round(Math.hypot(coche.vx, coche.vz) * KMH), danio: Math.round(J.danio) }; },
    // saltos de rasante a lo largo de las vías: pisoEn cada 2 m por el carril derecho; devuelve los peores
    saltosRasante: (lim = 0.35) => {
      const malos = []; let n = 0;
      for (const v of W.vias) {
        let prev = null, prev2 = null;
        for (let s = 0; s < v.s[v.s.length - 1]; s += 2) {
          const q = puntoS(v, s), o = v.tipo === 'nacional' ? CARRIL * 0.5 : MED + CARRIL, x = q.x + q.nx * o, z = q.z + q.nz * o;
          const y = pisoEn(x, z, prev === null ? q.y + 0.3 : prev + 0.3).y; n++;
          // escalón = cambio brusco de pendiente (la cuesta en sí no cuenta)
          if (prev !== null && prev2 !== null && Math.abs(y - 2 * prev + prev2) > lim) malos.push({ ref: v.ref, s: Math.round(s), x: Math.round(x), z: Math.round(z), d: +(y - 2 * prev + prev2).toFixed(2) });
          prev2 = prev; prev = y;
        }
      }
      malos.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
      return { n, malos: malos.length, peores: malos.slice(0, 12), todos: malos };
    },
    yoDelanteDeCoche: () => { const c = trafico.find((q) => q.v && q.vel > 8); if (!c) return null; const d = 5 + c.vel * 0.6; yo.x = c.x + Math.cos(c.a) * d; yo.z = c.z + Math.sin(c.a) * d; yo.y = pisoEn(yo.x, yo.z, (c.y ?? 0) + 2).y; yo.vy = 0; return { vel: c.vel, y: c.y, yy: yo.y }; },
    seguir: () => seguirDialogo(), atropellar: () => { const c = trafico.find((q) => q.v); if (c) atropellar(c); }, coches: () => trafico.filter((c) => c.v).map((c) => ({ x: +c.x.toFixed(1), z: +c.z.toFixed(1), y: +(c.y || 0).toFixed(1), a: +c.a.toFixed(2), vel: +(c.vel || 0).toFixed(1) })),
    traficoRaw: () => trafico.filter((c) => c.v).slice(0, 2).map((c) => Object.keys(c)),
    rioCerca: () => { const r = W.rios.find((v) => v.x.some((x, i) => Math.hypot(x - coche.x, v.z[i] - coche.z) < 3000)); if (!r) return null; let mi = 0, md = Infinity; r.x.forEach((x, i) => { const d = Math.hypot(x - coche.x, r.z[i] - coche.z); if (d < md) { md = d; mi = i; } }); return [r.x[mi], r.z[mi]]; },
  };
}
