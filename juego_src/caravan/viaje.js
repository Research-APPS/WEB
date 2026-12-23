// CAR(A)VAN · viaje por España: mapa abierto a escala reducida hecho con carreteras, ríos y pueblos reales.
// Los datos los saca AIRAM (manage.py mapas_carreteras) de OpenStreetMap y del IGN: mundo/*.json, en metros.
// Aquí se convierten en un mapa de casillas más para el motor (la física de la furgo, los choques y la huella
// funcionan igual que en Badajoz), pero se dibuja aparte: carreteras con sus carriles de verdad (etiqueta lanes de
// OSM), ríos como líneas suaves, campo por parcelas, pueblos con calles, tráfico que circula por carriles,
// adelanta y frena, gasolineras con cabina (Bill el Púas), sitios por descubrir, drones y patrullas del INABA.
window.CaravanViaje = (() => {
  'use strict';
  const T = 16;
  // Casillas del mapa abierto (también en datos.js → tiles y furgo).
  const CAMPO = 0, AUTOVIA = 1, NACIONAL = 2, CALLE = 3, EDIFICIO = 4, AGUA = 5, VADO = 6, IMT = 7, FABRICA = 8;
  const LETRA = 'oanuHwyIZ';
  const CHUNK = 256;
  const MM = 220;            // metros por píxel del minimapa (antes de la escala de pantalla)
  // Carriles: la furgo mide 18 px de ancho y los coches 14, así que un carril son 16 px (en el mapa, ~500 m: la
  // escala de las carreteras es la del juego, no la real; el número de carriles sí es el real).
  const L = 16, MEDIANA = 6, ARCEN = 3;
  const M_LAT = 110574, M_LNG = 111320;
  const BILL = { nombre: 'Bill el Púas', aspecto: { pelo: '#c9ccd6', punta: true, piel: '#d9a37a', camisa: '#f08a24', pantalon: '#33333d' } };
  const ACTIVISTA = { pelo: '#2a2530', piel: '#e2b48c', camisa: '#4caf3a', pantalon: '#5d3a1a', gorra: '#2e7d32' };

  let M = null;              // el mundo construido
  let pendiente;             // partida que llegó antes que el mapa (basura recogida, lo ya visto)
  const VISTO = 2000;        // metros por celda de «lo que ya has visto» (el mapa grande tapa el resto)
  const BASURA_HUELLA = 2.5; // lo que baja la huella cada basura recogida

  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; };
  const difAng = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  function linea(p, k) {
    const out = []; let x = 0, y = 0;
    for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; out.push([x * 10 * k, y * 10 * k]); }
    return out;
  }

  // Radio del casco urbano según la población (en metros): un pueblo de 5.000 ≈ 500 m, una capital mediana ≈ 2,5 km.
  const radioPueblo = (pob) => Math.min(9000, Math.max(450, 220 * Math.sqrt(pob / 1000)));

  async function preparar(cfg, url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`mundo ${r.status}`);
    M = construir(await r.json(), cfg);
    if (pendiente !== undefined) { cargar(pendiente); pendiente = undefined; }
    return M.mapa;
  }

  // ------------------------------------------------------------------ carreteras con carriles

  // Carriles por sentido de cada segmento (datos: [[índice del punto, carriles]…]).
  function carrilesPorSegmento(tramos, nseg, tipo) {
    const out = new Uint8Array(Math.max(1, nseg)).fill(tipo === 'nacional' ? 1 : 2);
    (tramos || []).forEach(([i, n], t) => { const fin = t + 1 < tramos.length ? tramos[t + 1][0] : nseg; for (let j = i; j < fin && j < nseg; j++) out[j] = Math.max(1, Math.min(4, n)); });
    return out;
  }

  // Normal en cada vértice, a inglete (limitado): así las rayas de los carriles no se rompen en las curvas.
  function normales(pts) {
    const seg = [];
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy) || 1;
      seg.push([-dy / l, dx / l]);
    }
    return pts.map((_, i) => {
      const a = seg[Math.max(0, i - 1)], b = seg[Math.min(seg.length - 1, i)];
      let nx = a[0] + b[0], ny = a[1] + b[1];
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const k = 1 / Math.max(0.6, nx * b[0] + ny * b[1]);
      return [nx * k, ny * k];
    });
  }

  const semiAncho = (c, j) => c.med / 2 + c.n[Math.min(j, c.n.length - 1)] * L + ARCEN;
  const desplazado = (c, i, d) => [c.pts[i][0] + c.nrm[i][0] * d, c.pts[i][1] + c.nrm[i][1] * d];
  function segDe(c, s) {           // segmento j (de pts[j] a pts[j+1]) donde cae la distancia s
    let a = 0, b = c.acum.length - 2;
    while (a < b) { const m = (a + b + 1) >> 1; if (c.acum[m] <= s) a = m; else b = m - 1; }
    return a;
  }
  function puntoEn(c, s, lat) {
    const j = segDe(c, s), l = (c.acum[j + 1] - c.acum[j]) || 1, t = lim((s - c.acum[j]) / l, 0, 1);
    const a = desplazado(c, j, lat), b = desplazado(c, j + 1, lat);
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), j };
  }

  function construir(datos, cfg) {
    const mpc = cfg.metrosPorCasilla, k = T / mpc;
    const cols = Math.ceil(datos.metros[0] / mpc), filas = Math.ceil(datos.metros[1] / mpc);
    const g = new Uint8Array(cols * filas);
    const dentro = (x, y) => x >= 0 && y >= 0 && x < cols && y < filas;
    const poner = (x, y, c) => { if (dentro(x, y)) g[y * cols + x] = c; };
    const leer = (x, y) => (dentro(x, y) ? g[y * cols + x] : -1);
    const disco = (cx, cy, r, f) => {
      for (let y = Math.floor((cy - r) / T); y <= Math.floor((cy + r) / T); y++) {
        for (let x = Math.floor((cx - r) / T); x <= Math.floor((cx + r) / T); x++) {
          if (Math.hypot(x * T + 8 - cx, y * T + 8 - cy) <= r) f(x, y);
        }
      }
    };
    // Recorre una línea a pasos cortos y marca las casillas cuyo centro queda a menos de `ancho(i)` píxeles.
    const trazar = (pts, ancho, f) => {
      for (let i = 1; i < pts.length; i++) {
        const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 6));
        const a = ancho(i - 1), r = Math.ceil(a / T) + 1;
        for (let j = 0; j <= n; j++) {
          const x = x1 + (x2 - x1) * j / n, y = y1 + (y2 - y1) * j / n, tx = Math.floor(x / T), ty = Math.floor(y / T);
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.hypot((tx + dx) * T + 8 - x, (ty + dy) * T + 8 - y) <= a) f(tx + dx, ty + dy);
          }
        }
      }
    };

    const carreteras = datos.carreteras.map((c) => {
      const pts = linea(c.p, k), acum = [0];
      for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const rapida = c.tipo !== 'nacional';
      return { ref: c.ref, tipo: c.tipo, nombre: c.nombre || '', pts, acum, largo: acum[acum.length - 1], nrm: normales(pts),
        n: carrilesPorSegmento(c.carriles, pts.length - 1, c.tipo), rapida, med: rapida ? MEDIANA : 0 };
    });
    const largoDe = (pts) => pts.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
    const porRio = {};
    const rios = datos.rios.map((r) => { const pts = linea(r.p, k); porRio[r.nombre] = (porRio[r.nombre] || 0) + largoDe(pts); return { nombre: r.nombre, pts }; });
    for (const r of rios) r.grande = porRio[r.nombre] / k >= cfg.rioGrande;
    const pueblos = datos.pueblos.map((p) => ({ ...p, x: p.x * k, y: p.y * k, r: radioPueblo(p.pob) * k }));
    const sitios = Object.fromEntries(datos.sitios.map((s) => [s.id, { ...s, x: s.x * k, y: s.y * k }]));
    const pueblo = (nombre) => pueblos.find((p) => p.nombre === nombre);
    // Espacios de la Red Natura 2000 con campamento de WTF: se entra por su aparcamiento (datos de OSM).
    const espacios = (datos.espacios || []).map((e) => ({ ...e, x: e.x * k, y: e.y * k, px: e.aparcamiento.x * k, py: e.aparcamiento.y * k }));

    // 1. pueblos: manzanas y calles (una calle cada tres casillas)
    // Las ciudades con mapa propio (Badajoz) son un casco cerrado: se entra por sus accesos norte, sur, este y oeste.
    const conAccesos = new Set((cfg.entradas || []).filter((e) => e.accesos).map((e) => e.pueblo));
    for (const p of pueblos) {
      disco(p.x, p.y, p.r, (x, y) => poner(x, y, conAccesos.has(p.nombre) ? EDIFICIO : p.r < 1.6 * T || x % 3 === 0 || y % 3 === 0 ? CALLE : EDIFICIO));
    }
    // 2. ríos: los grandes (Tajo, Guadiana) cortan el paso; los demás se vadean despacio
    for (const r of rios) trazar(r.pts, () => (r.grande ? 7 : 5), (x, y) => poner(x, y, r.grande ? AGUA : VADO));
    // 3. carreteras encima de todo lo anterior (puentes incluidos), tan anchas como sus carriles
    // (media casilla de margen: así ninguna casa queda escondida bajo el asfalto dibujado)
    for (const c of carreteras.filter((c) => !c.rapida)) trazar(c.pts, (j) => semiAncho(c, j) + 8, (x, y) => poner(x, y, NACIONAL));
    for (const c of carreteras.filter((c) => c.rapida)) trazar(c.pts, (j) => semiAncho(c, j) + 8, (x, y) => poner(x, y, AUTOVIA));

    // 3b. Desvíos, como en las carreteras de España: a los espacios naturales y a las ciudades con mapa propio no se
    // llega por el medio de la carretera, sino por un ramal que sale del arcén (y otro que vuelve a entrar) hasta una
    // glorieta junto a la vía; de la glorieta sale el acceso. Antes del desvío, una señal en el arcén derecho de cada
    // sentido: fondo azul en autovía y blanco en carretera convencional (norma 8.1-IC); marrón para los espacios
    // naturales, como la señalización turística SISTHO. Sin número de salida: no tenemos los puntos kilométricos.
    const RG = 22, glorietas = [], senalesSalida = [], accesos = [];
    const principales = carreteras.length;
    const viaNueva = (pts, nombre) => {
      const acum = [0];
      for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const c = { ref: 'Salida', tipo: 'nacional', nombre, pts, acum, largo: acum[acum.length - 1], nrm: normales(pts),
        n: new Uint8Array(Math.max(1, pts.length - 1)).fill(1), rapida: false, med: 0, ramal: true };
      carreteras.push(c);
      trazar(pts, () => semiAncho(c, 0) + 4, (x, y) => { const q = leer(x, y); if (q !== AUTOVIA && q !== NACIONAL) poner(x, y, NACIONAL); });
      return c;
    };
    // El punto de una carretera principal (no ramal) más cercano a (x, y).
    const puntoVia = (x, y) => {
      let mejor = null;
      for (let ci = 0; ci < principales; ci++) {
        const c = carreteras[ci];
        for (let i = 1; i < c.pts.length; i++) {
          const [x1, y1] = c.pts[i - 1], [x2, y2] = c.pts[i], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1;
          const t = lim(((x - x1) * dx + (y - y1) * dy) / l2, 0, 1), d = Math.hypot(x1 + dx * t - x, y1 + dy * t - y);
          if (!mejor || d < mejor.d) mejor = { ci, c, j: i - 1, s: c.acum[i - 1] + t * Math.sqrt(l2), d, lado: Math.sign((x - x1) * -dy + (y - y1) * dx) || 1 };
        }
      }
      return mejor;
    };
    const glorieta = (x, y, nombre) => {
      disco(x, y, RG + 10, (tx, ty) => poner(tx, ty, NACIONAL));
      disco(x, y, 9, (tx, ty) => poner(tx, ty, CAMPO));             // la isleta del centro
      const G = { x, y, r: RG, nombre };
      glorietas.push(G);
      return G;
    };
    // Ramal de salida (antes) y de incorporación (después) entre el arcén de la vía v y la glorieta G; y las señales.
    const conectar = (v, G, nombre, color, conRamales = true) => {
      const c = v.c, borde = semiAncho(c, v.j);
      if (conRamales) for (const sg of [-1, 1]) {
        const p1 = puntoEn(c, lim(v.s + sg * 6 * T, 0, c.largo), v.lado * (borde - 4));
        const p2 = puntoEn(c, lim(v.s + sg * 3 * T, 0, c.largo), v.lado * (borde + 20));
        const a = Math.atan2(p2.y - G.y, p2.x - G.x);
        viaNueva([[p1.x, p1.y], [p2.x, p2.y], [G.x + Math.cos(a) * RG, G.y + Math.sin(a) * RG]], nombre);
      }
      for (const sentido of [1, -1]) {
        const p = puntoEn(c, lim(v.s - sentido * 15 * T, 0, c.largo), sentido * (borde + 10));
        // `antes`: en el carril derecho de ese sentido, un poco antes de la señal (para los hitos de prueba)
        const q = puntoEn(c, lim(v.s - sentido * 24 * T, 0, c.largo), sentido * ((c.med || 0) / 2 + L / 2));
        senalesSalida.push({ x: p.x, y: p.y, texto: nombre, color: color || (c.rapida ? 'azul' : 'blanco'), via: c.ref,
          antes: { x: q.x, y: q.y, ang: q.ang + (sentido < 0 ? Math.PI : 0) },
          flecha: sentido === v.lado ? 'derecha' : 'izquierda' });
      }
    };
    // Espacios de la Red Natura: glorieta al lado de la carretera más cercana al aparcamiento de OSM; el aparcamiento
    // del juego queda al final del acceso (la posición real sigue en e.aparcamiento, para los textos).
    for (const e of espacios) {
      const v = puntoVia(e.px, e.py);
      if (!v || v.d > 90 * T) continue;
      const base = puntoEn(v.c, v.s, 0), nx = -Math.sin(base.ang) * v.lado, ny = Math.cos(base.ang) * v.lado;
      const dG = semiAncho(v.c, v.j) + 4 * T + RG;
      const G = glorieta(base.x + nx * dG, base.y + ny * dG, e.nombre);
      conectar(v, G, e.nombre, 'marron');
      const P = { x: G.x + nx * (RG + 4 * T), y: G.y + ny * (RG + 4 * T) };
      viaNueva([[G.x + nx * RG, G.y + ny * RG], [P.x, P.y]], `Acceso a ${e.nombre}`);
      disco(P.x, P.y, 14, (tx, ty) => { if (leer(tx, ty) !== AUTOVIA) poner(tx, ty, CALLE); });
      Object.assign(e, { px: P.x, py: P.y, glorieta: G });
    }
    // Ciudades con mapa propio: una glorieta en cada punto cardinal, a las afueras; de ella sale el acceso a la
    // ciudad y, si la carretera queda lejos, los ramales hasta ella.
    const LADOS = { norte: [0, -1, 'Norte'], sur: [0, 1, 'Sur'], este: [1, 0, 'Este'], oeste: [-1, 0, 'Oeste'] };
    for (const ent of cfg.entradas || []) {
      const p = pueblo(ent.pueblo);
      if (!p || !ent.accesos) continue;
      for (const [lado, acc] of Object.entries(ent.accesos)) {
        const [dx, dy, Lado] = LADOS[lado], nombre = `${p.nombre} ${Lado}`;
        const G = glorieta(p.x + dx * (p.r + 3 * T + RG), p.y + dy * (p.r + 3 * T + RG), nombre);
        viaNueva([[G.x - dx * RG, G.y - dy * RG], [p.x + dx * (p.r - 2 * T), p.y + dy * (p.r - 2 * T)]], `Acceso ${nombre}`);
        const v = puntoVia(G.x, G.y);
        if (v && v.d < 70 * T) conectar(v, G, nombre, null, v.d > RG + semiAncho(v.c, v.j) + T);
        accesos.push({ pueblo: p.nombre, lado, nombre, a: acc.a, furgo: acc.furgo, G, dx, dy,
          puerta: { x: p.x + dx * (p.r - T), y: p.y + dy * (p.r - T) }, sale: { x: p.x + dx * (p.r + T), y: p.y + dy * (p.r + T) } });
      }
    }

    // Trozos de carretera y río por zonas de la pantalla, para dibujar solo lo que se ve (y buscar la vía más cercana).
    const zonas = new Map();
    const meter = (seg, margen) => {
      const x0 = Math.floor((Math.min(seg[0], seg[2]) - margen) / CHUNK), x1 = Math.floor((Math.max(seg[0], seg[2]) + margen) / CHUNK);
      const y0 = Math.floor((Math.min(seg[1], seg[3]) - margen) / CHUNK), y1 = Math.floor((Math.max(seg[1], seg[3]) + margen) / CHUNK);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const key = `${x},${y}`;
        if (!zonas.has(key)) zonas.set(key, []);
        zonas.get(key).push(seg);
      }
    };
    carreteras.forEach((c, ci) => c.pts.forEach((p, i) => { if (i) meter([c.pts[i - 1][0], c.pts[i - 1][1], p[0], p[1], 'c', ci, i], semiAncho(c, i - 1) + 4); }));
    rios.forEach((r, ri) => r.pts.forEach((p, i) => { if (i) meter([r.pts[i - 1][0], r.pts[i - 1][1], p[0], p[1], 'r', ri, i], 10); }));
    // Tramos que caen dentro del asfalto de otra carretera (enlaces, cruces): ahí no se pintan rayas.
    carreteras.forEach((c, ci) => {
      c.tapado = new Uint8Array(Math.max(1, c.pts.length - 1));
      for (let j = 0; j < c.pts.length - 1; j++) {
        const mx = (c.pts[j][0] + c.pts[j + 1][0]) / 2, my = (c.pts[j][1] + c.pts[j + 1][1]) / 2;
        for (const s of zonas.get(`${Math.floor(mx / CHUNK)},${Math.floor(my / CHUNK)}`) || []) {
          if (s[4] !== 'c' || s[5] === ci) continue;
          const o = carreteras[s[5]], dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy || 1;
          const t = lim(((mx - s[0]) * dx + (my - s[1]) * dy) / l2, 0, 1);
          if (Math.hypot(s[0] + dx * t - mx, s[1] + dy * t - my) < semiAncho(o, s[6] - 1)) { c.tapado[j] = 1; break; }
        }
      }
    });
    const masCercana = (x, y, radio = 600) => {
      let mejor = null;
      for (let cy = Math.floor((y - radio) / CHUNK); cy <= Math.floor((y + radio) / CHUNK); cy++) {
        for (let cx = Math.floor((x - radio) / CHUNK); cx <= Math.floor((x + radio) / CHUNK); cx++) {
          for (const s of zonas.get(`${cx},${cy}`) || []) {
            if (s[4] !== 'c') continue;
            const dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy || 1;
            const t = lim(((x - s[0]) * dx + (y - s[1]) * dy) / l2, 0, 1);
            const d = Math.hypot(s[0] + dx * t - x, s[1] + dy * t - y);
            if (!mejor || d < mejor.d) {
              const c = carreteras[s[5]], j = s[6] - 1;
              const lado = Math.sign((x - s[0]) * -dy + (y - s[1]) * dx) || 1;
              mejor = { d, c: s[5], j, s: c.acum[j] + t * (c.acum[j + 1] - c.acum[j]), lado, ang: Math.atan2(dy, dx) };
            }
          }
        }
      }
      return mejor;
    };

    // 4. gasolineras de OSM: junto a su carretera, fuera del asfalto, con explanada y cabina de teléfono
    const gasolineras = [];
    for (const gd of datos.gasolineras || []) {
      const x0 = gd.x * k, y0 = gd.y * k, v = masCercana(x0, y0);
      if (!v) continue;
      const c = carreteras[v.c], d = semiAncho(c, v.j) + 22, base = puntoEn(c, v.s, 0);
      const nx = -Math.sin(base.ang) * v.lado, ny = Math.cos(base.ang) * v.lado;
      const x = base.x + nx * d, y = base.y + ny * d;
      disco(x, y, 22, (tx, ty) => { if (leer(tx, ty) === CAMPO || leer(tx, ty) === EDIFICIO || leer(tx, ty) === VADO) poner(tx, ty, CALLE); });
      gasolineras.push({ ...gd, x, y, ang: base.ang, via: v.c, s: v.s, cabina: { x: x + Math.cos(base.ang) * 16, y: y + Math.sin(base.ang) * 16 } });
    }

    // 5. recintos cerrados: la IMT y las sucursales de InventRolla (sin carreteras dentro)
    const recintos = [];
    for (const z of cfg.restringidos || []) {
      let c = null;
      if (z.sitio && sitios[z.sitio]) c = { x: sitios[z.sitio].x, y: sitios[z.sitio].y };
      if (z.pueblo && pueblo(z.pueblo)) {
        // a las afueras, en el primer sitio sin carretera alrededor
        const p = pueblo(z.pueblo), rz = z.radio * k;
        for (let i = 0; i < 36 && !c; i++) {
          const a = (i / 24) * Math.PI * 2 + 0.4, d = p.r + rz + T * (1 + Math.floor(i / 24) * 3);
          const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
          let libre = true;
          disco(x, y, rz + T, (tx, ty) => { if ([AUTOVIA, NACIONAL, AGUA].includes(leer(tx, ty))) libre = false; });
          if (recintos.some((r) => Math.hypot(r.x - x, r.y - y) < r.r + rz + 3 * T)) libre = false;   // sin pisar otro recinto
          if (libre) c = { x, y };
        }
      }
      if (!c) continue;
      const rec = { ...z, x: c.x, y: c.y, r: z.radio * k, tipo: z.tipo || 'fabrica' };
      // explanada alrededor (en la IMT, la plaza de Castilla): se llega hasta la valla sin chocar con casas
      disco(rec.x, rec.y, rec.r + 2.2 * T, (x, y) => { if (leer(x, y) === EDIFICIO || leer(x, y) === CAMPO) poner(x, y, CALLE); });
      // el taller de Bill: la nave en medio (FABRICA, no se entra con la furgo) y una explanada de asfalto delante
      disco(rec.x, rec.y, Math.max(rec.r, T * 0.75), (x, y) => poner(x, y, rec.tipo === 'imt' ? IMT : FABRICA));
      if (rec.tipo !== 'imt') {
        // la puerta de la nave, en la valla sur: se entra a pie
        const gx = Math.floor(rec.x / T);
        let gy = Math.floor(rec.y / T);
        while (leer(gx, gy + 1) === FABRICA) gy++;
        rec.puerta = { x: gx, y: gy };
        poner(gx, gy + 1, CALLE);
      }
      recintos.push(rec);
    }

    // Casillas como texto, para que el motor las lea igual que las de Badajoz.
    const texto = [];
    for (let y = 0; y < filas; y++) {
      let s = '';
      for (let x = 0; x < cols; x++) s += LETRA[g[y * cols + x]];
      texto.push(s);
    }

    // Señales con la matrícula de la carretera, cada ~25 km, en el arcén y lejos de los pueblos.
    const senales = [];
    for (const c of carreteras) {
      let acum = 0;
      for (let i = 1; i < c.pts.length; i++) {
        const [x1, y1] = c.pts[i - 1], [x2, y2] = c.pts[i];
        acum += Math.hypot(x2 - x1, y2 - y1);
        if (acum > 25000 * k && !pueblos.some((p) => Math.hypot(p.x - x2, p.y - y2) < p.r + 2 * T)) {
          const [sx, sy] = desplazado(c, i, semiAncho(c, i - 1) + 8);
          senales.push({ x: sx, y: sy, ref: c.ref, tipo: c.tipo }); acum = 0;
        }
      }
    }

    // Basura en las cunetas (y algo en el campo de los pueblos): siempre en el mismo sitio, para poder guardarla.
    const basura = [], celdas = new Map();
    const rnd = (() => { let h = 20261212; return () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296); })();
    // Cada sitio de basura tiene un umbral: se ve si los residuos de su región (ecosim.js) lo superan. Así, con
    // más industria hay más basura y, con limpieza, menos. Junto a las naves de InventRolla, más residuo industrial.
    const echar = (x, y) => {
      const cod = leer(Math.floor(x / T), Math.floor(y / T));
      if (cod !== CAMPO && cod !== CALLE) return;
      const nave = recintos.some((r) => r.tipo === 'fabrica' && Math.hypot(r.x - x, r.y - y) < r.r + 30000 * k);
      const tipo = nave && rnd() < 0.45 ? (rnd() < 0.6 ? 7 : 6) : Math.floor(rnd() * 6);
      const b = { id: basura.length, x, y, tipo, umbral: rnd() };
      basura.push(b);
      const key = `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
      if (!celdas.has(key)) celdas.set(key, []);
      celdas.get(key).push(b);
    };
    for (const c of carreteras) {
      for (let s = 30 + rnd() * 120; s < c.largo; s += 40 + rnd() * 140) {
        const j = segDe(c, s);
        if (c.tapado[j]) continue;
        const p = puntoEn(c, s, (rnd() < 0.5 ? -1 : 1) * (semiAncho(c, j) + 5 + rnd() * 16));
        echar(p.x, p.y);
      }
    }
    for (const p of pueblos) for (let i = 0; i < 3 + Math.min(6, Math.floor((p.pob || 0) / 20000)); i++) {
      const a = rnd() * Math.PI * 2, d = p.r * (0.9 + rnd() * 0.8);
      echar(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
    }

    // Sitios por descubrir: los de OSM (polígonos, parques, minas, bares España), los espacios de WTF, las
    // sucursales de InventRolla y los dos del guion con base real (Basscolgado, SierraLAB).
    const lugares = [
      ...(datos.lugares || []).map((l) => ({ ...l, x: l.x * k, y: l.y * k })),
      ...espacios.map((e) => ({ id: `natura-${e.id}`, tipo: 'natura', nombre: e.nombre, codigo: e.codigo, wikidata: e.wikidata, x: e.px, y: e.py })),
      ...recintos.filter((r) => r.tipo !== 'imt').map((r) => ({ id: r.id, tipo: r.tipo === 'taller' ? 'taller' : 'inventrolla', nombre: r.texto.split('.')[0], x: r.x, y: r.y, ficcion: true, r: r.r })),
    ];

    const mapa = {
      nombre: cfg.nombre, exterior: true, mundo: true, filas: texto, npcs: [], objetos: [], carteles: [], puertas: [],
      salidas: ['arriba', 'abajo', 'izquierda', 'derecha'].map((lado) => ({ lado, desde: -1, hasta: 99999, texto: cfg.borde })),
    };
    const extra = Object.fromEntries(espacios.map((e) => [`wtf-${e.id}`, mapaWTF(e, cfg)]));
    // Sucursales de InventRolla: se entra a pie por la puerta sur; dentro, la nave con el grupo electrógeno.
    for (const rec of recintos) {
      if (!rec.puerta) continue;
      const dentro = rec.tipo === 'taller' ? mapaTaller(rec, cfg) : mapaInventRolla(rec, cfg);
      // se aparece justo encima de la puerta de salida del interior (la nave y el taller no miden lo mismo)
      const sal = dentro.puertas[0];
      mapa.puertas.push({ x: rec.puerta.x, y: rec.puerta.y, a: `inv-${rec.id}`, ax: sal.x, ay: sal.y - 1, dir: 'arriba' });
      extra[`inv-${rec.id}`] = dentro;
    }
    const [s, w, n] = datos.caja;
    const mundo = { cfg, k, cols, filas, g, leer, carreteras, rios, pueblos, recintos, sitios, zonas, senales, mapa,
      espacios, extra, gasolineras, lugares, masCercana, fuentes: datos.fuentes, coches: [], dentroDe: null, avisoT: 0,
      viaT: 0, cerca: null, fuera: null, gasCerca: null,
      geo: { n, w, cos: Math.cos((s + n) / 2 * Math.PI / 180) },
      puntos: { total: 0, mult: 1, comboT: 0, derrape: null, golpes: 0, popups: [], record: +(leerRecord() || 0) },
      inaba: { drones: [], patrullas: [], calma: 0, avisado: 0, respiro: 0 }, bill: null, J: null,
      basura, basuraCeldas: celdas, recogida: new Map(), avisoBasura: false, recogerT: 0, alAlcance: null, vuelan: [],
      animales: [], faunaT: 0, voluntario: {}, glorietas, senalesSalida, accesos, enAcceso: null,
      destino: null, ruta: null, rutaVista: null, marcas: [], grafo: null,
      visto: null, vistoCols: Math.ceil(cols * T / (VISTO * k)), vistoFilas: Math.ceil(filas * T / (VISTO * k)), vistoT: 0 };
    mundo.visto = new Uint8Array(mundo.vistoCols * mundo.vistoFilas);
    mundo.provincias = datos.provincias.map((p) => ({ nombre: p.nombre, anillos: p.p.map((a) => linea(a, k)) }));
    mundo.mini = preRenderMinimapa(mundo, mundo.provincias);
    return mundo;
  }

  const leerRecord = () => { try { return localStorage.getItem('caravan-record-esquiva'); } catch (e) { return 0; } };
  const guardarRecord = (n) => { try { localStorage.setItem('caravan-record-esquiva', String(n)); } catch (e) { /* nada */ } };

  // Latitud y longitud (grados) de un punto del mapa abierto: la proyección de AIRAM al revés.
  function geo(px, py) {
    if (!M) return null;
    const xm = px / M.k, ym = py / M.k;
    return { lat: M.geo.n - ym / M_LAT, lng: M.geo.w + xm / (M.geo.cos * M_LNG) };
  }

  // ------------------------------------------------------------------ puntos de entrada y salida

  // El punto de carretera (autovía o nacional) más cercano a (x, y), en el carril derecho del sentido que mira a `hacia`.
  function enCarretera(x, y, hacia) {
    let mejor = null;
    M.carreteras.forEach((c, ci) => {
      if (c.ramal) return;
      for (let i = 1; i < c.pts.length; i++) {
        const [x1, y1] = c.pts[i - 1], [x2, y2] = c.pts[i], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2));
        const px = x1 + dx * t, py = y1 + dy * t, d = Math.hypot(px - x, py - y) + (c.tipo === 'nacional' ? 2 * T : 0);
        if (!mejor || d < mejor.d) mejor = { d, x: px, y: py, ang: Math.atan2(dy, dx), c, j: i - 1, s: c.acum[i - 1] + t * Math.sqrt(l2) };
      }
    });
    let sentido = 1;
    if (hacia && Math.cos(mejor.ang - Math.atan2(hacia.y - mejor.y, hacia.x - mejor.x)) < 0) { mejor.ang += Math.PI; sentido = -1; }
    const c = mejor.c, n = c.n[mejor.j];
    const p = puntoEn(c, mejor.s, sentido * (c.med / 2 + L * (n - 0.5)));
    return { x: p.x, y: p.y, ang: mejor.ang };
  }

  // Dónde aparece la furgo al salir de un pueblo con salida (Badajoz) o en un lugar con nombre (hitos de prueba).
  function salidaDe(lugar) {
    if (String(lugar).startsWith('wtf:')) {
      // al salir del aparcamiento: a unos metros, en la primera dirección por la que la furgo pueda ir
      const e = M.espacios.find((x) => x.id === lugar.slice(4));
      if (!e) return null;
      for (let i = 0; i < 16; i++) {
        const a = Math.PI / 2 + i * Math.PI / 8, x = e.px + Math.cos(a) * 34, y = e.py + Math.sin(a) * 34;
        if (![EDIFICIO, AGUA, IMT, FABRICA, -1].includes(M.leer(Math.floor(x / T), Math.floor(y / T)))) return { x, y, ang: a };
      }
      return { x: e.px, y: e.py + 34, ang: Math.PI / 2 };
    }
    if (String(lugar).startsWith('gas:')) {
      const gs = M.gasolineras.find((x) => x.osm === lugar.slice(4)) || M.gasolineras[0];
      return { x: gs.x, y: gs.y, ang: gs.ang };
    }
    if (String(lugar).startsWith('via:')) {
      // via:A-5:3 → un tramo recto de esa carretera con esos carriles, lejos de cruces y pueblos (para los hitos)
      const [, ref, n] = String(lugar).split(':');
      for (const c of M.carreteras.filter((v) => v.ref === ref).sort((a, b) => b.largo - a.largo)) {
        const buenos = [];
        for (let j = 2; j < c.pts.length - 3; j++) {
          if ([j - 1, j, j + 1].some((q) => c.n[q] !== +n || c.tapado[q])) continue;
          const [x, y] = c.pts[j];
          if (M.pueblos.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 60)) continue;
          buenos.push(j);
        }
        if (!buenos.length) continue;
        const j = buenos[Math.floor(buenos.length / 2)], s = (c.acum[j] + c.acum[j + 1]) / 2;
        const p = puntoEn(c, s, c.med / 2 + L * (+n - 0.5));
        return { x: p.x, y: p.y, ang: p.ang };
      }
      return null;
    }
    if (String(lugar).startsWith('acceso:') || M.accesos.some((q) => q.pueblo === lugar)) {
      // al salir de la ciudad por un lado: en su acceso, mirando hacia la glorieta
      const [, pueblo, lado] = String(lugar).startsWith('acceso:') ? String(lugar).split(':') : [null, lugar, 'este'];
      const q = M.accesos.find((x) => x.pueblo === pueblo && x.lado === lado) || M.accesos.find((x) => x.pueblo === pueblo);
      if (!q) return null;
      M.fuera = q.nombre;
      return { x: q.sale.x, y: q.sale.y, ang: Math.atan2(q.dy, q.dx) };
    }
    if (String(lugar).startsWith('senal:')) {
      // senal:Badajoz Norte → en la carretera, antes de la señal de salida con ese texto
      const sg = M.senalesSalida.find((x) => x.texto === lugar.slice(6));
      return sg ? { ...sg.antes } : null;
    }
    if (String(lugar).startsWith('lugar:')) {
      const l = M.lugares.find((x) => x.id === lugar.slice(6));
      if (!l) return null;
      const e = enCarretera(l.x, l.y + 120, l);
      return { x: e.x, y: e.y, ang: e.ang };
    }
    const ent = (M.cfg.entradas || []).find((e) => e.pueblo === lugar);
    const p = M.pueblos.find((q) => q.nombre === lugar);
    const sitio = M.sitios[lugar] || M.recintos.find((r) => r.id === lugar);
    if (p) {
      const hacia = M.pueblos.find((q) => q.nombre === (ent && ent.hacia)) || p;
      const a = Math.atan2(hacia.y - p.y, hacia.x - p.x), d = p.r * (ent ? ent.salirA || 1.6 : 1.6) + 2 * T;
      const e = enCarretera(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, hacia);
      return { x: e.x, y: e.y, ang: e.ang };
    }
    if (sitio) {
      const e = enCarretera(sitio.x, sitio.y + (sitio.r || 0) + 3 * T, sitio);
      return { x: e.x, y: e.y, ang: e.ang };
    }
    return null;
  }

  // ------------------------------------------------------------------ cada fotograma

  function actualizar(dt, J) {
    M.J = J;
    const f = J.furgo, yo = J.pos, enFurgo = J.modo === 'furgo';
    M.avisoT = Math.max(0, M.avisoT - dt);
    const aqui0 = enFurgo ? f : yo;
    if (M.destino && Math.hypot(M.destino.x - aqui0.x, M.destino.y - aqui0.y) < LLEGADA + M.destino.r) {   // r: el casco urbano o el recinto
      J.rotulo(`📍 Has llegado: ${M.destino.nombre}`, 3000);
      quitarDestino();
    }
    // ¿En qué pueblo estás? Al entrar, su nombre; en uno con entrada (Badajoz), al mapa de la ciudad.
    const aqui = M.pueblos.find((p) => Math.hypot(p.x - yo.x, p.y - yo.y) < p.r);
    if (aqui !== M.dentroDe) {
      M.dentroDe = aqui || null;
      if (aqui) J.rotulo(`${aqui.nombre}${aqui.capital ? ' · capital' : ''}${aqui.pob ? ` · ${aqui.pob.toLocaleString('es-ES')} hab.` : ''}`, 2200);
    }
    // Accesos a una ciudad con mapa propio: al llegar a la glorieta, el aviso; al final del acceso, a la ciudad
    // (por el lado que toca: entrar por el norte te deja en la entrada norte del mapa).
    const acc = M.accesos.find((q) => Math.hypot(q.G.x - yo.x, q.G.y - yo.y) < q.G.r + 40);
    if (acc !== M.enAcceso) {
      M.enAcceso = acc || null;
      if (acc) J.rotulo(`🔁 Glorieta · ${acc.nombre}. Toma la salida hacia la ciudad${enFurgo ? '' : ' (a pie también se entra)'}.`, 3200);
    }
    for (const q of M.accesos) {
      const d = Math.hypot(q.puerta.x - yo.x, q.puerta.y - yo.y);
      if (M.fuera === q.nombre) { if (d > 40) M.fuera = null; continue; }
      if (d < 16 && enFurgo) {
        M.fuera = q.nombre;
        J.entrar(q.a, { furgo: { ...q.furgo, v: Math.min(50, Math.abs(f.v)) } });
        return;
      }
    }
    // Junto a la valla de un recinto: quién es y por qué no entras.
    if (!M.avisoT) {
      const rec = M.recintos.find((r) => Math.hypot(r.x - yo.x, r.y - yo.y) < r.r + 24);
      if (rec) { J.rotulo(rec.puerta ? `${rec.texto}${enFurgo ? ' Aparca y entra a pie por la puerta sur.' : ''}` : rec.texto, 3600); M.avisoT = 5; }
    }
    // Espacios naturales: al acercarte, cuál es; en el aparcamiento, al campamento de WTF.
    const cerca = M.espacios.find((e) => Math.hypot(e.px - yo.x, e.py - yo.y) < 70);
    if (cerca !== M.cerca) {
      M.cerca = cerca || null;
      if (cerca) J.rotulo(`🌳 Red Natura 2000 · ${cerca.nombre} (${cerca.codigo}). Aparcamiento: la P verde.`, 3200);
    }
    if (M.fuera && (!cerca || cerca.id !== M.fuera || Math.hypot(cerca.px - f.x, cerca.py - f.y) > 24)) M.fuera = null;
    if (cerca && enFurgo && cerca.id !== M.fuera && Math.hypot(cerca.px - f.x, cerca.py - f.y) < 12) {
      M.fuera = cerca.id;
      J.entrar(`wtf-${cerca.id}`, { furgo: { x: 3 * T, y: 10.5 * T, ang: 0, v: 0 } });
      J.experiencia('espacio_natura', cerca.id);
      return;
    }
    // Gasolineras: a pie, la cabina; en furgo, el nombre.
    const gas = M.gasolineras.find((gs) => Math.hypot(gs.x - yo.x, gs.y - yo.y) < 40);
    if (gas !== M.gasCerca) {
      M.gasCerca = gas || null;
      if (gas) J.rotulo(`⛽ ${gas.nombre || 'Gasolinera'}${enFurgo ? '' : ' · Cabina: acércate y pulsa A para llamar al seguro'}`, 2600);
    }
    descubrir(J, yo);
    ver(dt, yo);
    for (const v of M.vuelan) v.t += dt;
    M.vuelan = M.vuelan.filter((v) => v.t < 0.45);
    basuraCerca(J, yo, enFurgo);
    moverFauna(dt, J);
    moverCoches(dt, J);
    puntuar(dt, J);
    moverINABA(dt, J);
    moverBill(dt, J);
  }

  // ------------------------------------------------------------------ sitios por descubrir

  const ICONO = { poligono: '🏭', parque: '🌲', mina: '⛏', bar: '🍺', natura: '🌳', inventrolla: '⚙', taller: '🔧', basscolgado: '🏚', sierralab: '📡' };
  const CLASE = { poligono: 'polígono industrial', parque: 'parque natural', mina: 'minería', bar: 'Bar España', natura: 'Red Natura 2000',
    inventrolla: 'InventRolla', taller: 'Taller de Bill', basscolgado: 'España vaciada', sierralab: 'SierraLAB' };
  const radioLugar = (l) => (l.r || 0) + 60;

  function textoLugar(l) {
    switch (l.tipo) {
      case 'poligono': return `${l.nombre}. Polígono industrial según OpenStreetMap (${l.osm})${l.km2 ? `; su caja mide unos ${String(l.km2).replace('.', ',')} km²` : ''}.`;
      case 'parque': return `${l.nombre}. Espacio protegido según OpenStreetMap (${l.osm}).`;
      case 'mina': return `${l.nombre}. ${l.clase === 'historica' ? 'Mina histórica' : l.clase === 'pozo' ? 'Pozo minero' : 'Cantera o mina'} según OpenStreetMap (${l.osm})${l.recurso ? `; recurso: ${l.recurso}` : ''}.`;
      case 'bar': return `${l.nombre}${l.municipio ? ` (${l.municipio})` : ''}. Un bar que se llama así, según OpenStreetMap (${l.osm}).`;
      case 'natura': return `${l.nombre} (${l.codigo}). Red Natura 2000; hay campamento de WTF junto al aparcamiento.`;
      case 'inventrolla': return `${l.nombre}. Sucursal de InventRolla (ficción; sitio provisional). Se entra a pie por la puerta sur.`;
      case 'taller': return `${l.nombre}. El taller de Bill el Púas (ficción; sitio provisional): camperizaciones. Se entra a pie por la puerta sur.`;
      case 'basscolgado': return `${l.nombre}: ${l.pob} habitantes según la etiqueta population de OpenStreetMap, el municipio con menos del mapa. Dicen que aquí vive Basscolgado (ficción).`;
      case 'sierralab': return `${l.nombre}: ${String(l.ele).replace('.0', '')} m según OpenStreetMap (${l.osm}), la cumbre más alta de Cáceres y Badajoz en el mapa. SierraLAB está por aquí (ficción: sitio provisional).`;
      default: return l.nombre;
    }
  }

  let descubrirT = 0;
  function descubrir(J, yo) {
    if ((descubrirT -= 1) > 0) return;
    descubrirT = 10;
    for (const l of M.lugares) {
      if (J.tiene(`poi-${l.id}`) || Math.hypot(l.x - yo.x, l.y - yo.y) > radioLugar(l)) continue;
      J.ganar(`poi-${l.id}`);
      J.rotulo(`📍 Descubierto · ${ICONO[l.tipo] || ''} ${CLASE[l.tipo] || l.tipo}: ${l.nombre}. Ya sale en el mapa (M).`, 4200);
      return;
    }
  }

  // ------------------------------------------------------------------ lo que ya has visto (el mapa grande tapa el resto)

  function marcarVisto(x, y, metros) {
    const celda = VISTO * M.k, r = metros / VISTO;
    const cx = x / celda, cy = y / celda;
    for (let j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++) {
      for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
        if (i < 0 || j < 0 || i >= M.vistoCols || j >= M.vistoFilas) continue;
        if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) <= r) M.visto[j * M.vistoCols + i] = 1;
      }
    }
  }
  function ver(dt, yo) {
    if ((M.vistoT -= dt) > 0) return;
    M.vistoT = 0.5;
    marcarVisto(yo.x, yo.y, 9000);
  }
  // Badajoz sí lo conoce: es lo único que Tocarlos ha visto en su vida.
  function verCasa() {
    const casa = M.pueblos.find((p) => p.nombre === (M.cfg.casa || 'Badajoz'));
    if (casa) marcarVisto(casa.x, casa.y, 14000);
  }
  const vistoEn = (x, y) => {
    const celda = VISTO * M.k, i = Math.floor(x / celda), j = Math.floor(y / celda);
    return i >= 0 && j >= 0 && i < M.vistoCols && j < M.vistoFilas && M.visto[j * M.vistoCols + i] === 1;
  };

  function aBase64(bytes) { let t = ''; for (let i = 0; i < bytes.length; i += 4096) t += String.fromCharCode(...bytes.subarray(i, i + 4096)); return btoa(t); }
  function deBase64(t) { const b = atob(t), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; }

  function guardar() {
    if (!M) return pendiente;
    const bits = new Uint8Array(Math.ceil(M.visto.length / 8));
    M.visto.forEach((v, i) => { if (v) bits[i >> 3] |= 1 << (i & 7); });
    return { basura: [...M.recogida].map(([id, t]) => [id, Math.round(t)]), visto: aBase64(bits), vistoCols: M.vistoCols,
      destino: M.destino || undefined, marcas: M.marcas.length ? M.marcas : undefined };
  }
  function cargar(p) {
    if (!M) { pendiente = p; return; }
    // [id, minuto de juego] (las partidas antiguas guardaban solo el id: cuenta como recogida ahora mismo)
    M.recogida = new Map(((p && p.basura) || []).map((b) => (Array.isArray(b) ? b : [b, minutosAhora()])));
    M.marcas = (p && p.marcas) || [];
    M.destino = null; M.ruta = null;
    if (p && p.destino) ponerDestino(p.destino, true);
    M.visto.fill(0);
    if (p && p.visto && p.vistoCols === M.vistoCols) {
      const bits = deBase64(p.visto);
      for (let i = 0; i < M.visto.length; i++) M.visto[i] = (bits[i >> 3] >> (i & 7)) & 1;
    }
    verCasa();
  }

  // ------------------------------------------------------------------ basura: recogerla baja la huella y espanta drones

  const minutosAhora = () => (window.CaravanCielo && window.CaravanCielo.t !== null ? window.CaravanCielo.t / 60000 : 0);
  const Eco = () => window.CaravanEco;
  // Metros del mapa (para las regiones de ecosim.js) a partir de píxeles.
  const metros = (x, y) => [x / M.k, y / M.k];

  // ¿Está esta basura en el suelo? Depende de los residuos de su región y de cuándo la recogiste: lo recogido
  // vuelve a aparecer, pero tarda (más de un día de juego con pocos residuos; medio día si la región está fatal).
  function hayBasura(b, ahora) {
    const R = Eco() ? Eco().region(...metros(b.x, b.y)) : { residuos: 0.35 };
    if (b.umbral > R.residuos * 1.4) return false;
    const t = M.recogida.get(b.id);
    if (t === undefined) return true;
    if (ahora - t > 1440 / (0.3 + 2 * R.residuos)) { M.recogida.delete(b.id); return true; }
    return false;
  }

  // Basura cerca: a pie o en bici se recoge al pasar por encima; en la furgo, con A cuando estás al lado y despacio.
  function basuraCerca(J, yo, enFurgo) {
    const key = (x, y) => `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
    const ahora = minutosAhora();
    M.alAlcance = null;
    M.recogerT = Math.max(0, M.recogerT - 1 / 60);
    for (const k of [key(yo.x, yo.y), key(yo.x + 40, yo.y), key(yo.x - 40, yo.y), key(yo.x, yo.y + 40), key(yo.x, yo.y - 40)]) {
      for (const b of M.basuraCeldas.get(k) || []) {
        if (!hayBasura(b, ahora)) continue;
        const d = Math.hypot(b.x - yo.x, b.y - yo.y);
        if (enFurgo) {
          if (d < 30 && Math.abs(J.furgo.v) < 45 && (!M.alAlcance || d < M.alAlcance.d)) M.alAlcance = { b, d };
          if (d < 40 && !M.avisoBasura) { M.avisoBasura = true; J.rotulo('🗑 Basura en la cuneta. Arrímate despacio y pulsa A: la recoges desde la ventanilla.', 3600); }
          continue;
        }
        if (d < 13 && !J.emergencia) recogerBasura(J, b, false);
      }
    }
  }

  // Con A en la furgo (motor.js → conducir): recoge lo que tengas al alcance.
  function recogerDesdeFurgo(J) {
    if (!M || !M.alAlcance) return false;
    recogerBasura(J, M.alAlcance.b, true);
    M.alAlcance = null;
    return true;
  }

  // Tipos de basura: lo que es y adónde va (ecosim.js → RESIDUOS).
  const BASURAS = [['una botella de plástico', 'plastico'], ['una lata', 'metal'], ['una bolsa de plástico', 'plastico'],
    ['un montón de periódicos', 'papel'], ['una caja de cartón', 'papel'], ['una botella de vidrio', 'vidrio'],
    ['un móvil destripado', 'electronico'], ['un bidón con restos industriales', 'industrial']];
  function recogerBasura(J, b, enFurgo) {
    const [nombre, cat] = BASURAS[b.tipo] || BASURAS[0];
    const res = Eco() ? Eco().recogerResiduo(...metros(b.x, b.y), cat, true) : { ok: true };
    if (res.lleno) {
      if (!M.recogerT) { J.rotulo(`🗑 La furgo va llena de basura (${Eco().CAPACIDAD_RESIDUOS}). Llévala al centro de reciclaje de un campamento de WTF.`, 3600); J.efecto('lleno'); }
      M.recogerT = 4;
      return;
    }
    M.recogida.set(b.id, minutosAhora());
    J.limpiar(BASURA_HUELLA);
    J.efecto('recoger');
    // animación: la basura salta en arco hasta la furgo (o hasta ti)
    const yo = J.pos;
    M.vuelan.push({ tipo: b.tipo, x0: b.x, y0: b.y, x1: yo.x, y1: yo.y, t: 0 });
    popup(`+1 ${cat.toUpperCase()}`, b.x, b.y - 10, '#7bd66b', 1.2);
    const I = M.inaba;
    if (I.drones.length) {                                     // el dron más cercano se va: «conducta cívica»
      const d = I.drones.reduce((a, c) => (Math.hypot(c.x - b.x, c.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? c : a));
      popup('CONDUCTA CIVICA', d.x, d.y - 34, '#ff9ad5', 2.2, d);
      I.respiro = 25;
    }
    if (!J.tiene('basura-primera')) {
      J.ganar('basura-primera');
      J.rotulo(`🗑 Recoges ${nombre}${enFurgo ? ' desde la ventanilla' : ''}. Va a la furgo (${res.carga}/${Eco() ? Eco().CAPACIDAD_RESIDUOS : '∞'}). La huella baja; en un campamento de WTF la clasifican.`, 4200);
    }
    J.hud();
  }

  const NOMBRES_BASURA = ['botella', 'lata', 'bolsa', 'periódicos', 'caja de cartón', 'botella de vidrio', 'móvil', 'bidón'];
  function dibujarBasura(c, b, x, y) {
    x = Math.round(x); y = Math.round(y);
    const r = (px, py, w, h, color) => { c.fillStyle = color; c.fillRect(x + px, y + py, w, h); };
    const S = window.CaravanSprites;
    if (S && S.pinta(c, `basura/${b.tipo in NOMBRES_BASURA ? b.tipo : 7}`, x, y)) { /* dibujada a mano */ } else {
    r(-4, 3, 9, 2, 'rgba(0,0,0,.3)');
    switch (b.tipo) {
      case 0: r(-5, -3, 10, 6, '#14121a'); r(-4, -2, 7, 4, '#2e8b57'); r(3, -1, 2, 2, '#2e8b57'); r(-3, -2, 3, 1, '#9fe0b0'); break;   // botella
      case 1: r(-4, -3, 8, 7, '#14121a'); r(-3, -2, 6, 5, '#d23b3b'); r(-3, -2, 1, 5, '#e8e8f0'); r(1, -2, 2, 1, '#f2f2f2'); break;   // lata
      case 2: r(-5, -4, 10, 8, '#14121a'); r(-4, -3, 8, 6, '#eef2f6'); r(-2, -1, 4, 1, '#5a8fd8'); r(-1, -4, 2, 1, '#eef2f6'); break; // bolsa
      case 3: r(-5, -4, 10, 8, '#14121a'); r(-4, -3, 8, 6, '#e8e4d8'); r(-3, -2, 6, 1, '#7a7a86'); r(-3, 0, 5, 1, '#7a7a86'); break;  // periódicos
      case 4: r(-5, -5, 10, 10, '#14121a'); r(-4, -4, 8, 8, '#c9984a'); r(-4, -1, 8, 1, '#9a6f30'); r(-1, -4, 2, 3, '#e0c080'); break; // caja de cartón
      case 5: r(-5, -3, 10, 6, '#14121a'); r(-4, -2, 7, 4, '#1f6b3a'); r(3, -1, 2, 2, '#1f6b3a'); r(-3, -2, 2, 1, '#b8f0c8'); break;   // botella de vidrio
      case 6: r(-4, -5, 8, 10, '#14121a'); r(-3, -4, 6, 8, '#3a3a46'); r(-2, -3, 4, 4, '#2fb6e6'); r(-2, 2, 4, 1, '#e8c547'); break;  // móvil
      default: r(-5, -6, 10, 11, '#14121a'); r(-4, -5, 8, 9, '#d8a020'); r(-4, -2, 8, 1, '#14121a'); r(-1, -4, 2, 2, '#14121a');   // bidón
    }
    }
    const t = (performance.now() / 1000 + b.id * 0.37) % 3.2;                // un destello de vez en cuando
    if (t < 0.25 && !(window.CaravanSprites && window.CaravanSprites.exportando)) { c.fillStyle = '#fffbe0'; c.fillRect(x + 2, y - 6, 1, 3); c.fillRect(x + 1, y - 5, 3, 1); }
  }

  // ¿Hay algo sin descubrir a menos de 25 km? (Bill tarda más justo ahí: para que explores.)
  function zonaInteresante(J, x, y) {
    const r = 25000 * M.k;
    return M.lugares.find((l) => !J.tiene(`poi-${l.id}`) && Math.hypot(l.x - x, l.y - y) < r) || null;
  }

  // ------------------------------------------------------------------ gasolineras y Bill el Púas

  function interactuar(J) {
    if (!M || J.modo === 'furgo') return false;
    if (atenderAnimal(J)) return true;
    const yo = J.pos;
    const gs = M.gasolineras.find((x) => Math.hypot(x.cabina.x - yo.x, x.cabina.y - yo.y) < 22);
    if (gs) { llamarBill(J, gs); return true; }
    const pos = M.gasolineras.find((x) => Math.hypot(x.x - yo.x, x.y - yo.y) < 30);
    if (pos) { J.dialogo([`${pos.nombre || 'La gasolinera'}${pos.marca && pos.marca !== pos.nombre ? ` (${pos.marca})` : ''}. Datos de OpenStreetMap (${pos.osm}).`, 'La cabina de teléfono está al lado del surtidor. Desde ahí se llama al seguro.']); return true; }
    return false;
  }

  const horas = (min) => (min < 60 ? `${min} minutos` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);

  function llamarBill(J, gs) {
    if (M.bill) { J.dialogo(['Tuuu… tuuu… «Seguros La Púa. Bill ya va para allá: paciencia, que la grúa no vuela.»'], BILL); return; }
    const fu = J.furgo;
    if (J.furgoEnMundo && Math.hypot(fu.x - gs.x, fu.y - gs.y) < 90) {
      J.dialogo(['Tuuu… «¿Me llamas con la furgo aparcada ahí al lado? Eso no lo cubre la póliza.»'], BILL); return;
    }
    let minutos = 30 + Math.floor(Math.random() * 211);              // de 30 minutos a 4 horas
    const lineas = ['Metes una moneda en la cabina. Tuuu… tuuu…', '«Seguros La Púa, asistencia en carretera. Le habla Bill el Púas.»',
      `«¿${gs.nombre ? `En la ${gs.nombre}` : 'En la gasolinera'}? Me la sé. Le llevo la furgo, no se mueva.»`];
    const zona = zonaInteresante(J, gs.x, gs.y);
    if (zona) {
      minutos = Math.max(minutos, 150 + Math.floor(Math.random() * 91));
      lineas.push('«Uf. Esta vez tardo, ¿eh? Tengo la grúa en la otra punta.»',
        'Intuyes que Bill va a tardar. Algo te dice que merece la pena explorar por aquí mientras tanto. (Su grúa sale en el minimapa.)');
      J.dialogo(lineas, BILL, () => {
        M.bill = { gs, total: minutos, queda: minutos, ruta: rutaBill(gs) };
        J.sms('Bill el Púas', `Salgo con la grua. Llego en ${horas(minutos)}. Gasolinera: ${gs.nombre || 'la tuya'}.`);
      });
    } else {
      lineas.push('Cuelgas y te sientas en el bordillo a esperar…');
      J.dialogo(lineas, BILL, () => J.fundido(minutos, () => entregar(J, gs, minutos, true)));
    }
  }

  // Bill viene por la carretera de la gasolinera, desde 40 km (o lo que dé la vía) hacia allí.
  function rutaBill(gs) {
    const c = M.carreteras[gs.via], d = 40000 * M.k;
    const desde = gs.s + d <= c.largo ? gs.s + d : Math.max(0, gs.s - d);
    return { c: gs.via, desde, hasta: gs.s };
  }
  function posBill() {
    const b = M.bill;
    if (!b) return null;
    const k = 1 - b.queda / b.total, c = M.carreteras[b.ruta.c];
    return puntoEn(c, b.ruta.desde + (b.ruta.hasta - b.ruta.desde) * k, 0);
  }

  function moverBill(dt, J) {
    const b = M.bill;
    if (!b) return;
    b.queda -= dt * J.minutosPorSegundo;
    if (b.queda <= 0) entregar(J, b.gs, b.total, false);
  }

  function entregar(J, gs, minutos, esperando) {
    M.bill = null;
    J.traerFurgo(gs.x, gs.y, gs.ang);
    const yo = J.pos, cerca = Math.hypot(gs.x - yo.x, gs.y - yo.y) < 160;
    J.sms('Bill el Púas', `Furgo entregada en ${gs.nombre || 'la gasolinera'}. Llaves en la rueda delantera. Me debes una.`);
    if (esperando || cerca) {
      J.dialogo([esperando ? `Pasan ${horas(minutos)}. Un claxon: ¡mec-mec!` : 'Un claxon: ¡mec-mec! La grúa de Bill entra en la gasolinera.',
        'Bill el Púas baja de la grúa con el pelo de punta, como siempre.',
        '«Aquí la tienes. Firma aquí… y aquí. Y no me la vuelvas a dejar tirada en medio de ningún sitio.»'], BILL);
    } else J.rotulo(`🚚 Bill el Púas ha dejado la furgo en ${gs.nombre || 'la gasolinera'}. Mira el móvil (T).`, 4200);
  }

  // ------------------------------------------------------------------ campamentos de WTF

  // Un bosque por espacio: aparcamiento a la izquierda (por donde se vuelve a la carretera), sendero entre los árboles
  // hasta el claro del campamento y, si OpenStreetMap tiene minas o canteras alrededor, la valla de la explotación al
  // fondo con un cartel que dice cuál es y a cuántos km está de verdad.
  function mapaWTF(e, cfg) {
    const W = 32, H = 22, g = Array.from({ length: H }, () => Array(W).fill('T'));
    const rnd = (() => { let h = 0; for (const ch of e.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296); })();
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y][x] = c; };
    const ovalo = (cx, cy, rx, ry, c) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) put(x, y, c); };
    // claros de hojarasca entre los árboles (se pasa a pie, no en furgo)
    for (let i = 0; i < 26; i++) ovalo(11 + rnd() * 19, 1 + rnd() * 20, 1 + rnd() * 2, 1 + rnd() * 1.5, 'f');
    // carretera de entrada y aparcamiento
    for (let x = 0; x <= 1; x++) { put(x, 10, '='); put(x, 11, '='); }
    for (let y = 7; y <= 14; y++) for (let x = 2; x <= 9; x++) put(x, y, y === 7 || y === 14 || x === 9 ? '.' : 'A');
    // panel con el logo (2×2) y cartel del espacio
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(3 + dx, 5 + dy, 'p');
    put(5, 6, 'S');
    // sendero sinuoso hasta el claro del campamento
    const campo = { x: 21, y: 6 + Math.floor(rnd() * 9) };
    let x = 10, y = 10 + Math.floor(rnd() * 2);
    while (x < campo.x) {
      put(x, y, 'e');
      if (rnd() < 0.3 && Math.abs(y - campo.y) > 0) { y += Math.sign(campo.y - y); put(x, y, 'e'); } else x++;
    }
    while (y !== campo.y) { y += Math.sign(campo.y - y); put(x, y, 'e'); }
    ovalo(campo.x + 1, campo.y, 4.2, 3.2, 'f');
    put(campo.x - 1, campo.y - 2, 'j'); put(campo.x + 3, campo.y - 1, 'j'); put(campo.x + 2, campo.y + 2, 'j');
    // Puestos de campo: el árbol con cinta (árboles), el observatorio (aves) y el arroyo (agua).
    const sendero = (x0, y0, x1, y1) => {
      const libre = (x, y) => !'jpSids~'.includes(g[y] && g[y][x]);
      let x = x0, y = y0;
      while (x !== x1) { x += Math.sign(x1 - x); if (libre(x, y)) put(x, y, 'e'); }
      while (y !== y1) { y += Math.sign(y1 - y); if (libre(x, y)) put(x, y, 'e'); }
    };
    for (let xx = 10; xx < W; xx++) { put(xx, H - 2, '~'); put(xx, H - 1, '~'); }
    // Centro de WTF junto al aparcamiento: hospital de fauna (centro de recuperación), reciclaje, recepción y taller.
    put(5, 15, 'e'); for (let xx = 1; xx <= 9; xx++) put(xx, 16, 'e');
    put(2, 17, 'U'); put(4, 17, 'x'); put(6, 17, 'b'); put(8, 17, '1');
    for (let xx = 1; xx <= 9; xx++) if (g[18][xx] === 'T') put(xx, 18, 'f');
    const arbol = { x: 13, y: campo.y > 10 ? campo.y - 5 : campo.y + 5 };
    const obs = { x: campo.x + 2, y: 1 };
    const arroyo = { x: campo.x - 3, y: H - 2 };
    sendero(campo.x - 2, campo.y, arbol.x, arbol.y + (arbol.y < campo.y ? 1 : -1)); put(arbol.x, arbol.y, 'i');
    sendero(campo.x + 2, campo.y - 1, obs.x, obs.y + 1); put(obs.x, obs.y, 's');
    sendero(campo.x, campo.y + 1, arroyo.x, arroyo.y - 1); put(arroyo.x, arroyo.y, 'd');
    const minas = e.minas || [];
    if (minas.length) {
      // la explotación al fondo, tras la valla, y un ramal del sendero hasta el cartel
      for (let yy = 0; yy < H; yy++) { put(27, yy, 'k'); for (let xx = 28; xx < W; xx++) put(xx, yy, 'q'); }
      for (let xx = campo.x + 4; xx <= 25; xx++) put(xx, campo.y, 'e');
      put(26, campo.y, 'S');
    }
    const filas = g.map((f) => f.join(''));
    const m0 = minas[0];
    const km = (n) => String(n).replace('.', ',');
    const carteles = [
      { x: 5, y: 6, texto: `RED NATURA 2000 · ${e.codigo}\n${e.nombre}\n\nAparcamiento según OpenStreetMap (${e.aparcamiento.osm}), a ${km(e.aparcamiento.km)} km del punto de referencia del espacio en Wikidata (${e.wikidata}). Si es ZEC o ZEPA y su contorno exacto, pendiente de cruzar con la cartografía del MITECO.` },
      { x: 3, y: 5, texto: 'WTF\nCampamento a 300 pasos por el sendero.\nNo arranques nada. No sueltes nada. No te lleves nada que respire.' },
      { x: 4, y: 5, texto: 'Un panda con pañuelo verde te saca la lengua. Debajo, a rotulador: «Aquí no se viene a hacer fotos para Instagram».' },
      { x: 3, y: 6, texto: 'El poste del panel está lleno de pegatinas de WTF.' },
      { x: 4, y: 6, texto: 'El poste del panel está lleno de pegatinas de WTF.' },
    ];
    carteles.push(
      { x: 2, y: 17, wtf: 'hospital', texto: 'Hospital de fauna de WTF (centro de recuperación).' },
      { x: 4, y: 17, wtf: 'reciclaje', texto: 'Centro de reciclaje de WTF.' },
      { x: 6, y: 17, wtf: 'recepcion', texto: 'Recepción de WTF.' },
      { x: 8, y: 17, wtf: 'taller', texto: 'Taller de WTF.' },
      { x: arbol.x, y: arbol.y, analisis: 'arboles', texto: 'Un árbol con una cinta de inventario.' },
      { x: obs.x, y: obs.y, analisis: 'aves', texto: 'Un observatorio de aves de madera.' },
      { x: arroyo.x, y: arroyo.y, analisis: 'agua', texto: 'Una pasarela sobre el arroyo.' });
    if (m0) {
      carteles.push({ x: 26, y: campo.y, texto: `Tras la valla, la explotación.\n\nSegún OpenStreetMap, a ${km(m0.km)} km del aparcamiento: ${m0.nombre || 'una cantera sin nombre'}${m0.abandonada ? ' (en desuso)' : ''}.${minas.length > 1 ? ` Hay ${e.minasTotal} minas o canteras apuntadas a menos de 12 km.` : ''}\nEl mapa del juego la acerca: de verdad está más lejos.` });
    }
    const charla = `wtf-charla-${e.id}`;
    const lineasMina = m0 ? [`¿Has visto la valla del fondo? Es por ${m0.nombre || 'la cantera'}. Lo tenemos apuntado: a ${km(m0.km)} km del aparcamiento. Ni a favor ni en contra de nadie: a favor de mirar.`] : [];
    return {
      nombre: `WTF · ${e.nombre}`, exterior: true, sinTrafico: true, espacio: e.id, tinte: 'rgba(40,90,40,0.12)',
      filas, carteles, puertas: [], objetos: [],
      logos: [{ x: 3, y: 5, id: 'wtf' }],
      salidas: [{ lado: 'izquierda', desde: 9, hasta: 12, a: cfg.id, lugar: `wtf:${e.id}` }],
      npcs: [{
        id: `wtf-${e.id}`, nombre: 'Activista de WTF', x: campo.x + 1, y: campo.y + 1, dir: 'abajo',
        aspecto: ACTIVISTA,
        dialogos: [
          { si: `!${charla}`, hace: `${charla},wtf-conocido`, lineas: [
            '¡Eh, eh, eh! Despacito, que esto no es un aparcamiento de centro comercial.',
            'Somos WTF. Ecologistas, sí. Simpáticos, a ratos. Con camisetas, no: las hacemos con lo que nos sobra.',
            `Esto es ${e.nombre}: Red Natura 2000, código ${e.codigo}. Aquí mandan los hábitats y las especies, no nosotres.`,
            ...lineasMina,
            'Regla uno de WTF: no se toca nada vivo sin saber qué es. Regla dos: vuelve a leer la regla uno.',
            'Si quieres ayudar: el árbol con la cinta, el observatorio de aves y la pasarela del arroyo. Mira, apunta en tu libreta y no inventes nada.',
          ] },
          { lineas: ['Si vas a quedarte, pisa por el sendero. La hojarasca también es un hábitat, aunque no salga en las fotos.'] },
        ],
      }],
    };
  }

  // ------------------------------------------------------------------ fauna junto a la carretera (ecosim.js)
  //
  // Las poblaciones son datos (ecosim.js); aquí solo se materializan unos pocos ejemplares alrededor del jugador,
  // según la abundancia de cada especie en la región. No se pueden atropellar: esquivan (o la furgo los roza sin
  // daño). El humo del tubo de escape los marea y pueden desmayarse (mecánica de ficción, exagerada a propósito);
  // con la furgo de hidrógeno solo sale vapor y no les pasa nada.
  const VEL_ANIMAL = { conejo: 70, liebre: 85, zorro: 60, jabali: 45, erizo: 12, lince: 70, perdiz: 50, abubilla: 40 };
  // Caja de cada animal (px, ancho × alto, centrada en su cuerpo: a.x, a.y − 2). Son sólidos: la furgo, tú a pie y los
  // coches chocan con ellos (los coches frenan); los pájaros en vuelo, no.
  const CAJA_ANIMAL = { conejo: [8, 6], liebre: [10, 6], zorro: [12, 6], jabali: [14, 9], erizo: [6, 5], lince: [12, 7], perdiz: [7, 6], abubilla: [7, 5] };
  const cajaAnimal = (a) => CAJA_ANIMAL[a.tipo] || [8, 6];
  const solido = (a) => !(a.vuela > 0);
  // El animal que ocupa el punto (x, y), con `margen` px de más.
  function animalEn(x, y, margen = 0) {
    if (!M) return null;
    for (const a of M.animales) {
      if (!solido(a)) continue;
      const [w, h] = cajaAnimal(a);
      if (Math.abs(x - a.x) <= w / 2 + margen && Math.abs(y - (a.y - 2)) <= h / 2 + margen) return a;
    }
    return null;
  }
  // El animal que toca la furgo puesta en (x, y, ang): su caja (30 × 16) contra la del animal, en los ejes de la furgo.
  function animalBajoFurgo(x, y, ang) {
    if (!M) return null;
    const c = Math.cos(ang), s = Math.sin(ang);
    for (const a of M.animales) {
      if (!solido(a) || Math.abs(a.x - x) > 30 || Math.abs(a.y - y) > 30) continue;
      const [w, h] = cajaAnimal(a), dx = a.x - x, dy = a.y - 2 - y, r = (w + h) / 4;
      if (Math.abs(dx * c + dy * s) <= 15 + r && Math.abs(-dx * s + dy * c) <= 8 + r) return a;
    }
    return null;
  }
  // Algo choca con él: se asusta y sale corriendo (si puede; desmayado, se queda donde está).
  function asustar(a, dx, dy) {
    if (a.estado === 'desmayado') return;
    a.estado = a.estado === 'afectado' ? 'afectado' : 'asustado'; a.accion = 'huir'; a.accionT = 1.4 + Math.random();
    a.ang = Math.atan2(a.y - dy, a.x - dx) + (Math.random() - 0.5) * 0.5;
  }
  let sigAnimal = 1;

  function moverFauna(dt, J) {
    const Ec = Eco();
    if (!Ec) return;
    const yo = J.pos, f = J.furgo, enFurgo = J.modo === 'furgo';
    const fm = metros(yo.x, yo.y);
    M.faunaT -= dt;
    if (M.faunaT <= 0) {
      M.faunaT = 0.6;
      const lista = Ec.fauna(...fm), dens = lista.reduce((a, e) => a + e.peso, 0);
      const quiero = Math.round(Math.min(10, 1 + dens * 1.6));
      if (M.animales.filter((a) => a.estado !== 'desmayado').length < quiero && lista.length) nacerAnimal(J, yo, lista);
    }
    for (const a of M.animales) {
      a.t += dt; a.accionT -= dt;
      const dYo = Math.hypot(a.x - yo.x, a.y - yo.y);
      if (a.estado === 'desmayado') { a.zzz = (a.zzz || 0) + dt; continue; }
      // humo del escape: marea (más si la región ya está contaminada); se pasa poco a poco lejos de la furgo
      const humo = J.humoEn(a.x, a.y, 14);
      if (humo) a.humo += dt * humo * 0.5 * (0.6 + a.sens) * (1 + a.contaminacion);
      else a.humo = Math.max(0, a.humo - dt * 0.25);
      if (a.estado !== 'afectado' && a.humo > 1.2) { a.estado = 'afectado'; a.accion = 'quieto'; a.accionT = 1; }
      if (a.estado === 'afectado' && a.humo > 2.6) {
        a.estado = 'desmayado'; a.v = 0; a.ave = false;
        popup('ZZZ', a.x, a.y - 12, '#b8f08a', 2);
        if (!J.tiene('fauna-desmayo')) { J.ganar('fauna-desmayo'); J.rotulo(`😵 El humo de la furgo ha desmayado a ${articulo(a)}. Bájate, cógelo (A) y llévalo al hospital de fauna de WTF.`, 5200); }
        continue;
      }
      if (a.estado === 'afectado' && a.humo < 0.4) a.estado = 'sano';
      // ¿algo se le echa encima? (la furgo, tú a pie, los coches): esquiva de un salto
      const amenazas = [];
      if (J.furgoEnMundo && Math.abs(f.v) > 8) amenazas.push({ x: f.x, y: f.y, v: f.v, ang: f.ang });
      if (!enFurgo && dYo < 40) amenazas.push({ x: yo.x, y: yo.y, v: 20, ang: Math.atan2(a.y - yo.y, a.x - yo.x) });
      for (const car of M.coches) if (Math.abs(car.x - a.x) < 40 && Math.abs(car.y - a.y) < 40) amenazas.push({ x: car.x, y: car.y, v: car.v, ang: car.ang || 0 });
      for (const m of amenazas) {
        const d = Math.hypot(a.x - m.x, a.y - m.y);
        if (d < 26 && Math.abs(m.v) > 8 && a.estado !== 'afectado') {   // salto lateral: a toda velocidad no los pillas
          const lado = Math.sign((a.x - m.x) * -Math.sin(m.ang) + (a.y - m.y) * Math.cos(m.ang)) || 1;
          a.x += -Math.sin(m.ang) * lado * 20; a.y += Math.cos(m.ang) * lado * 20; a.salto = 0.25;
        }
        if (d < 70 && a.estado !== 'afectado') { a.estado = 'asustado'; a.accion = 'huir'; a.accionT = 1.6 + Math.random(); a.ang = Math.atan2(a.y - m.y, a.x - m.x) + (Math.random() - 0.5) * 0.6; }
      }
      if (a.salto) a.salto = Math.max(0, a.salto - dt);
      // comportamiento: andar, comer, descansar, cruzar; huir si se asusta
      if (a.accionT <= 0) {
        if (a.estado === 'asustado') a.estado = 'sano';
        const r = Math.random();
        a.accion = a.estado === 'afectado' ? (r < 0.6 ? 'quieto' : 'tambalea') : r < 0.35 ? 'andar' : r < 0.65 ? 'comer' : r < 0.85 ? 'descansar' : 'cruzar';
        a.accionT = 1.5 + Math.random() * 3;
        a.ang = a.accion === 'cruzar' ? a.cruce : Math.random() * Math.PI * 2;
      }
      let v = 0;
      if (a.accion === 'huir') v = a.tipo === 'erizo' ? 0 : VEL_ANIMAL[a.tipo];      // el erizo se hace una bola
      else if (a.accion === 'andar') v = VEL_ANIMAL[a.tipo] * 0.25;
      else if (a.accion === 'cruzar') v = VEL_ANIMAL[a.tipo] * 0.45;
      else if (a.accion === 'tambalea') { v = 8; a.ang += Math.sin(a.t * 5) * dt * 3; }
      if (a.ave && a.accion === 'huir') { a.vuela = Math.min(1, (a.vuela || 0) + dt * 2); v = 90; }
      const nx = a.x + Math.cos(a.ang) * v * dt, ny = a.y + Math.sin(a.ang) * v * dt;
      const cod = M.leer(Math.floor(nx / T), Math.floor(ny / T));
      const [aw, ah] = cajaAnimal(a);
      const dentro = (x, y) => {      // ¿en la caja de la furgo? (si ya está dentro, puede salir)
        const c = Math.cos(f.ang), s = Math.sin(f.ang), dx = x - f.x, dy = y - 2 - f.y;
        return Math.abs(dx * c + dy * s) <= 15 + aw / 2 && Math.abs(-dx * s + dy * c) <= 8 + ah / 2;
      };
      const contraFurgo = J.furgoEnMundo && dentro(nx, ny) && !dentro(a.x, a.y);
      const contraTi = !enFurgo && Math.abs(nx - yo.x) <= 5 + aw / 2 && Math.abs(ny - 2 - yo.y) <= 5 + ah / 2;
      if (a.vuela || (![EDIFICIO, AGUA, IMT, FABRICA, -1].includes(cod) && !contraFurgo && !contraTi)) { a.x = nx; a.y = ny; } else a.accionT = 0;
      if (Math.abs(Math.cos(a.ang)) > 0.2) a.dir = Math.cos(a.ang) < 0 ? 'izquierda' : 'derecha';
    }
    // se desmaterializan lejos (las poblaciones siguen en ecosim); los desmayados aguantan más
    M.animales = M.animales.filter((a) => { const d = Math.hypot(a.x - yo.x, a.y - yo.y); return d < (a.estado === 'desmayado' ? 900 : 480) && !(a.vuela >= 1 && d > 220); });
  }

  // Un ejemplar nuevo a 180–300 px, junto a una carretera (fuera del asfalto), de una especie según su abundancia.
  function nacerAnimal(J, yo, lista) {
    const total = lista.reduce((a, e) => a + e.peso, 0);
    let r = Math.random() * total, e = lista[0];
    for (const x of lista) { r -= x.peso; if (r <= 0) { e = x; break; } }
    const ang = Math.random() * Math.PI * 2, d = 180 + Math.random() * 120;
    const v = M.masCercana(yo.x + Math.cos(ang) * d, yo.y + Math.sin(ang) * d, 300);
    if (!v) return;
    const c = M.carreteras[v.c], p = puntoEn(c, v.s, (Math.random() < 0.5 ? -1 : 1) * (semiAncho(c, v.j) + 10 + Math.random() * 30));
    const cod = M.leer(Math.floor(p.x / T), Math.floor(p.y / T));
    if (cod !== CAMPO && cod !== VADO) return;
    const Ec = Eco(), info = Ec.ESP[e.id], R = Ec.region(...metros(p.x, p.y));
    const afectado = Math.random() < e.afectado;
    const a = { id: sigAnimal++, tipo: e.id, x: p.x, y: p.y, t: 0, accion: 'comer', accionT: 1 + Math.random() * 2, ang: 0, dir: Math.random() < 0.5 ? 'izquierda' : 'derecha',
      estado: afectado ? 'afectado' : 'sano', humo: afectado ? 1.3 : 0, sens: info.sens, contaminacion: R.contaminacion, region: R.key,
      // cruzar: perpendicular a la carretera, hacia el otro lado
      cruce: Math.atan2(puntoEn(c, v.s, 0).y - p.y, puntoEn(c, v.s, 0).x - p.x),
      mutante: e.id === 'conejo' && Math.random() < e.afectado * 1.5, cria: e.crias && Math.random() < 0.3, ave: !!info.ave };
    M.animales.push(a);
    if (a.cria && !J.tiene('fauna-cria')) { J.ganar('fauna-cria'); popup('CRIAS', a.x, a.y - 14, '#f2ead8', 2); }
  }
  const articulo = (a) => ({ conejo: a.mutante ? 'un conejo mutante' : 'un conejo', liebre: 'una liebre', zorro: 'un zorro', jabali: 'un jabalí', erizo: 'un erizo',
    lince: 'un lince ibérico', perdiz: 'una perdiz', abubilla: 'una abubilla' }[a.tipo] || 'un animal');

  // A pie junto a un animal desmayado (A): lo coges en brazos; las especies peligrosas o protegidas, no.
  function atenderAnimal(J) {
    const yo = J.pos, Ec = Eco();
    if (!Ec) return false;
    if (J.enBrazos) {
      // con un animal en brazos, junto a la furgo: al transportín
      if (J.furgoEnMundo && Math.hypot(J.furgo.x - yo.x, J.furgo.y - yo.y) < 30) {
        const a = J.enBrazos;
        if (!Ec.cargarAnimal(a)) { J.rotulo(`🐾 El transportín va lleno (${Ec.capacidadAnimales()}). Lleva los que tienes a un hospital de fauna de WTF.`, 3600); J.efecto('lleno'); return true; }
        J.sacarAnimal(null);
        J.efecto('rescate');
        J.rotulo(`🐾 Acomodas a ${articulo(a)} en el transportín de la furgo (${Ec.estado.carga.animales.length}/${Ec.capacidadAnimales()}). Al hospital de fauna de WTF.`, 3800);
        return true;
      }
      J.rotulo('🐾 Llévalo a la furgo (A junto a ella) y de ahí a un campamento de WTF.', 2600);
      return true;
    }
    const a = M.animales.find((q) => q.estado === 'desmayado' && Math.hypot(q.x - yo.x, q.y - yo.y) < 20);
    if (!a) return false;
    const info = Ec.ESP[a.tipo], rescates = Ec.estado.cuenta.rescates;
    if (info.protegida || (info.peligrosa && rescates < 3)) {
      // lince: especie protegida, solo con el equipo de WTF; jabalí: hace falta experiencia (3 rescates)
      M.animales.splice(M.animales.indexOf(a), 1);
      Ec.avisarWTF(a, ...metros(a.x, a.y));
      J.dialogo(info.protegida
        ? [`Es ${articulo(a)} (${info.cientifico}). Especie protegida: no se toca sin el personal especializado.`, 'Llamas al teléfono de fauna de WTF. Media hora después llega una furgoneta con dos técnicas, una manta y una caja grande.', '«Bien hecho: no lo has movido. Nos lo llevamos. Te avisamos.»']
        : [`Es ${articulo(a)} (${info.cientifico}), y pesa más que tú. Mejor no cogerlo sin experiencia (te faltan ${3 - rescates} rescates).`, 'Llamas a WTF. Llegan con una camilla y se lo llevan entre tres.', '«Gracias por llamar. La próxima, quizá puedas tú.»'],
        null, () => { J.experiencia('rescate_fauna', `asistido-${a.id}`); J.hud(); });
      return true;
    }
    M.animales.splice(M.animales.indexOf(a), 1);
    J.sacarAnimal({ tipo: a.tipo, region: a.region, mutante: a.mutante });
    J.efecto('recoger');
    J.rotulo(`🐾 Coges a ${articulo(a)} con cuidado. Respira. ${articulo(a).startsWith('una') ? 'Llévala' : 'Llévalo'} a la furgo (A junto a ella).`, 3600);
    return true;
  }

  // Dibujo de los animales (16×16, de lado, como el conejo del barrio).
  function dibujarAnimal(c, a, x, y, esc = 1) {
    x = Math.round(x); y = Math.round(y);
    const izq = a.dir === 'izquierda', fase = a.estado === 'desmayado' ? 0 : Math.floor((a.t || 0) * 8) % 2;
    const R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(x + (izq ? 16 - dx - w : dx) * esc, y + dy * esc, w * esc, h * esc); };
    const mareado = a.estado === 'afectado', ko = a.estado === 'desmayado', dormido = ko || a.estado === 'brazos';
    if (ko) { c.save(); c.translate(x + 8, y + 8); c.rotate(Math.PI / 2 * (izq ? -1 : 1)); c.translate(-x - 8, -y - 8); }
    const sube = a.vuela ? -Math.round(a.vuela * 10) : (a.salto ? -3 : 0) + (fase && a.accion !== 'comer' && a.accion !== 'descansar' ? -1 : 0);
    const S = window.CaravanSprites;
    if (!a.vuela && a.estado !== 'brazos' && !(S && S.exportando)) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + 3, y + 14, 10, 2); }
    y += sube;
    const k = a.cria ? 0.7 : 1;
    const bola = a.tipo === 'erizo' && a.accion === 'huir';
    const claveFauna = `fauna/${a.tipo}${a.mutante && a.tipo === 'conejo' ? '-mutante' : ''}${bola ? '-bola' : ''}/${izq ? 'izquierda' : 'derecha'}/${bola ? 0 : fase}`;
    if (!(S && S.pinta(c, claveFauna, x, y, esc))) switch (a.tipo) {
      case 'conejo': {
        const pelo = a.mutante ? '#e8ecd8' : '#b49a7a';
        R(3, 9, 8, 5, pelo); R(9, 6, 5, 5, pelo); R(10, 2, 1, 4, pelo); R(12, 3, 1, 3, pelo);
        R(12, 8, 1, 1, a.mutante ? '#39ff14' : '#1d1b24'); R(2, 10, 2, 2, '#f4f4f4');
        if (a.mutante) { R(5, 10, 3, 2, '#b8d88a'); R(7, 1, 1, 3, pelo); }
        break;
      }
      case 'liebre': R(2, 9, 10, 4, '#a07850'); R(10, 6, 4, 4, '#a07850'); R(10, 0, 1, 6, '#a07850'); R(12, 1, 1, 5, '#a07850'); R(10, 0, 1, 1, '#1d1b24'); R(12, 7, 1, 1, '#1d1b24'); R(3, 13, 2, 2, '#a07850'); R(10, 13, 2, 2, '#a07850'); break;
      case 'zorro': R(3, 8, 8, 4, '#d8742a'); R(10, 6, 4, 4, '#d8742a'); R(14, 8, 2, 1, '#1d1b24'); R(10, 4, 1, 2, '#d8742a'); R(12, 4, 1, 2, '#d8742a'); R(0, 7, 4, 3, '#d8742a'); R(0, 7, 1, 2, '#f2f2f2'); R(4, 12, 1, 2, '#1d1b24'); R(9, 12, 1, 2, '#1d1b24'); R(11, 9, 3, 1, '#f2f2f2'); break;
      case 'jabali': R(2, 6, 11, 7, '#4a3a2e'); R(12, 7, 3, 4, '#4a3a2e'); R(15, 9, 1, 2, '#c98e7a'); R(13, 10, 1, 1, '#f2f2f2'); R(3, 5, 6, 1, '#2e241c'); R(3, 13, 2, 2, '#2e241c'); R(10, 13, 2, 2, '#2e241c'); R(12, 7, 1, 1, '#1d1b24'); break;
      case 'erizo': {
        const bola = a.accion === 'huir';
        if (bola) { R(4, 8, 8, 6, '#6a5a48'); for (let i = 0; i < 4; i++) R(4 + i * 2, 7, 1, 1, '#3a3028'); }
        else { R(3, 9, 9, 5, '#6a5a48'); for (let i = 0; i < 5; i++) R(3 + i * 2, 8, 1, 1, '#3a3028'); R(11, 11, 3, 3, '#c8b090'); R(14, 12, 1, 1, '#1d1b24'); }
        break;
      }
      case 'lince': R(3, 7, 9, 5, '#c8a070'); R(11, 5, 4, 5, '#c8a070'); R(11, 3, 1, 2, '#1d1b24'); R(14, 3, 1, 2, '#1d1b24'); R(12, 9, 3, 2, '#f2e8d0'); R(5, 8, 1, 1, '#5a3a1a'); R(8, 9, 1, 1, '#5a3a1a'); R(6, 10, 1, 1, '#5a3a1a'); R(2, 7, 2, 2, '#1d1b24'); R(4, 12, 1, 3, '#c8a070'); R(10, 12, 1, 3, '#c8a070'); R(13, 6, 1, 1, '#1d1b24'); break;
      case 'perdiz': R(4, 8, 8, 5, '#a08870'); R(10, 5, 4, 4, '#a08870'); R(14, 7, 1, 1, '#d8312a'); R(11, 6, 1, 1, '#1d1b24'); R(10, 8, 4, 1, '#f2f2f2'); R(5, 9, 6, 2, '#7a6a90'); R(6, 13, 1, 2, '#d8312a'); R(9, 13, 1, 2, '#d8312a'); break;
      case 'abubilla': R(4, 8, 7, 4, '#d8a070'); R(10, 6, 3, 3, '#d8a070'); R(13, 7, 2, 1, '#3a3028'); R(9, 3, 3, 3, '#d8a070'); R(9, 3, 3, 1, '#1d1b24'); for (let i = 0; i < 3; i++) R(4 + i * 2, 9, 1, 3, '#1d1b24'); R(11, 7, 1, 1, '#1d1b24'); R(6, 12, 1, 2, '#3a3028'); R(9, 12, 1, 2, '#3a3028'); break;
      default: R(4, 8, 8, 5, '#888');
    }
    if (ko) c.restore();
    if (mareado) { c.fillStyle = 'rgba(140,220,60,.35)'; c.fillRect(x + 1, y + 4, 14 * esc, 11 * esc); }
    if (dormido) {                                    // estrellitas y «z»
      const t = Math.floor((a.zzz || 0) * 3) % 3;
      c.fillStyle = '#ffd54a'; c.fillRect(x + 3 + t * 4, y + 2, 2, 2);
      c.fillStyle = '#f2ead8'; c.font = '6px monospace'; c.fillText('z', x + 12, y + 2 - t);
    }
    void k;
  }

  // ------------------------------------------------------------------ centro de WTF y nave de InventRolla

  const VETERINARIA = { nombre: 'Veterinaria de WTF', aspecto: { pelo: '#5a3a2a', piel: '#d9a37a', camisa: '#eef0e6', pantalon: '#2e7d32', gorra: '#2e7d32' } };
  const OPERARIA = { nombre: 'Operaria de InventRolla', aspecto: { pelo: '#3a2a1a', piel: '#c98e5a', camisa: '#ffcc00', pantalon: '#2d3a5a', gorra: '#ffcc00' } };

  // Rejilla de sprites (nucleo/sprites.js): las personas de este módulo, la fauna y la basura de las cunetas.
  if (window.CaravanSprites) {
    const S = window.CaravanSprites, lados = ['izquierda', 'derecha'];
    S.aspectos('viaje', [['bill', BILL.nombre, BILL.aspecto], ['veterinaria', VETERINARIA.nombre, VETERINARIA.aspecto],
      ['operaria', OPERARIA.nombre, OPERARIA.aspecto], ['activista-wtf', 'Activista de WTF', ACTIVISTA]]);
    const FAUNA = [['conejo', 'Conejo de campo'], ['conejo', 'Conejo mutante', { mutante: true }], ['liebre', 'Liebre'], ['zorro', 'Zorro'],
      ['jabali', 'Jabalí'], ['erizo', 'Erizo'], ['erizo', 'Erizo hecho una bola', { accion: 'huir' }], ['lince', 'Lince'], ['perdiz', 'Perdiz'], ['abubilla', 'Abubilla']];
    S.catalogar('fauna', FAUNA.map(([tipo, nombre, extra = {}]) => {
      const sufijo = (extra.mutante ? '-mutante' : '') + (extra.accion === 'huir' ? '-bola' : '');
      const fases = extra.accion === 'huir' ? [0] : [0, 1];
      return { id: `fauna-${tipo}${sufijo}`, nombre: `${nombre} (viaje)`, marcos: lados.flatMap((dir) => fases.map((f) => ({
        clave: `fauna/${tipo}${sufijo}/${dir}/${f}`, etiqueta: `${dir.slice(0, 3)} ${f}`, w: 16, h: 16, ox: 0, oy: 0,
        // «comer» para que el paso no levante el dibujo: el juego ya lo sube al pintarlo
        pintar: (c, x, y) => dibujarAnimal(c, { tipo, dir, t: f ? 0.13 : 0, estado: '', accion: 'comer', ...extra }, x, y),
      }))) };
    }));
    S.catalogar('basura', [{ id: 'basura', nombre: 'Basura de las cunetas (el destello lo pone el juego)',
      marcos: NOMBRES_BASURA.map((n, tipo) => ({ clave: `basura/${tipo}`, etiqueta: n, w: 10, h: 11, ox: 5, oy: 6,
        pintar: (c, x, y) => dibujarBasura(c, { tipo, id: 0 }, x, y) })) }]);
  }
  const PAGA_TURNO = 45;
  const pct = (v) => `${Math.round(v * 100)} %`;

  // Dónde cae (en metros, para las regiones) el mapa interior en el que estás.
  function sitioDe(m) {
    if (m.espacio) { const e = M.espacios.find((q) => q.id === m.espacio); if (e) return metros(e.px, e.py); }
    if (m.inventrolla || m.taller) { const r = M.recintos.find((q) => q.id === (m.inventrolla || m.taller)); if (r) return metros(r.x, r.y); }
    const casa = M.pueblos.find((p) => p.nombre === (M.cfg.casa || 'Badajoz'));
    return casa ? metros(casa.x, casa.y) : [0, 0];
  }

  // Las líneas del estado de la región (la recepción de WTF y el observatorio lo usan).
  function informeRegion(xm, ym) {
    const Ec = Eco(), r = Ec.resumen(xm, ym), t = Ec.totales();
    return [
      `Estado de la zona (simulación del juego, no datos reales): contaminación ${pct(r.contaminacion)}, hábitat ${pct(r.habitat)}, residuos ${pct(r.residuos)}.`,
      `Riqueza: ${r.riqueza} especies presentes de ${r.especies.length} que vivían aquí. Abundancia: ${miles(r.abundancia)} ejemplares.${r.extintas.length ? ` Desaparecidas de la zona: ${r.extintas.map((id) => Ec.ESP[id].nombre).join(', ')}.` : ''}`,
      `Tu historial: ${t.cuenta.turnos} turnos en InventRolla, ${t.cuenta.voluntariados} voluntariados, ${t.cuenta.rescates} animales rescatados, ${t.cuenta.residuos} residuos recogidos.`,
    ];
  }

  // Nombre de una región para el observatorio: la del municipio más poblado que cae dentro (o el más cercano).
  function nombreZona(xm, ym) {
    const Ec = Eco(), key = Ec.claveDe(xm, ym), [rx, ry] = key.split(',').map(Number), R = Ec.REGION;
    const dentro = M.pueblos.filter((p) => Math.floor(p.x / M.k / R) === rx && Math.floor(p.y / M.k / R) === ry);
    const p = dentro.sort((a, b) => (b.pob || 0) - (a.pob || 0))[0]
      || M.pueblos.reduce((a, q) => (Math.hypot(q.x / M.k - xm, q.y / M.k - ym) < Math.hypot(a.x / M.k - xm, a.y / M.k - ym) ? q : a));
    return `Zona de ${p.nombre} (cuadro de ${R / 1000} km)`;
  }

  function centro(cartel, m, J) {
    const Ec = Eco();
    if (!M || !Ec) return false;
    const [xm, ym] = sitioDe(m);
    if (cartel.wtf === 'hospital') {
      const lista = Ec.entregarAnimales(xm, ym);
      if (lista) {
        J.efecto('entrega');
        J.dialogo([
          `Dejas ${lista.length === 1 ? 'el animal' : `${lista.length} animales`} en el hospital de fauna de WTF.`,
          ...lista.map((a) => `${Ec.ESP[a.tipo].nombre} (${Ec.ESP[a.tipo].cientifico})${a.mutante ? ', con mutaciones por la contaminación: a cuarentena' : ': a observación'}.`),
          '«Primero valoramos: hidratación, temperatura, que no tenga nada roto. Luego, rehabilitación. Si se recupera, vuelve a su sitio. Te avisamos por SMS.»',
          'Esto no baja tu huella de carbono, pero WTF se acuerda.',
        ], VETERINARIA, () => { J.experiencia('rescate_fauna', `${lista.map((a) => a.id).join('-')}`); J.hud(); });
        return true;
      }
      const aqui = Ec.estado.rehab;
      J.dialogo(aqui.length
        ? ['En el hospital, tus rescatados:', ...aqui.slice(-5).map((a) => `#${a.id} ${Ec.ESP[a.tipo].nombre}: ${{ rehabilitacion: 'en rehabilitación', recuperado: 'recuperado, preparando la suelta', reintroducido: 'ya liberado en su hábitat' }[a.estado]}.`)]
        : ['«Esto es un centro de recuperación de fauna silvestre. Si ves un animal desmayado en la carretera, no lo dejes ahí: tráelo.»',
          '«Los linces son especie protegida: esos, llámanos. Los jabalíes, solo si ya tienes experiencia.»'], VETERINARIA);
      return true;
    }
    if (cartel.wtf === 'reciclaje') {
      const r = Ec.entregarResiduos(xm, ym);
      if (!r) { J.dialogo(['Contenedores de colores: amarillo, azul, verde y el gris del punto limpio.', 'Trae la basura que recojas por las carreteras (va en la furgo) y aquí la clasifican.']); return true; }
      J.efecto('entrega');
      J.dialogo([`Descargas ${r.n === 1 ? 'un residuo' : `${r.n} residuos`} de la furgo y ${r.n === 1 ? 'lo clasificáis' : 'los clasificáis'} juntos:`, ...r.filas.map((f) => `${f.n} × ${f.nombre} → ${f.contenedor}.`),
        'El residuo industrial no va a ningún contenedor: WTF lo guarda aparte para un gestor autorizado (y apunta de dónde salió).'],
      null, () => { J.experiencia('reciclaje', `${Math.floor(J.minutos)}`); J.hud(); });
      return true;
    }
    if (cartel.wtf === 'recepcion') {
      const lineas = informeRegion(xm, ym);
      if (J.minutos - (M.voluntario[m.espacio] ?? -1e9) < 360) { J.dialogo([...lineas, '«Hoy ya has echado una mano. Vuelve otro día.»'], VETERINARIA); return true; }
      if (J.harta('wtf')) return true;
      J.dialogo([...lineas, '«¿Te apuntas a un turno de voluntariado? Limpieza del arroyo y censo de aves: tres horas. No pagamos, pero hay bocadillo.»'], VETERINARIA, () => {
        J.fundido(180, () => {
          M.voluntario[m.espacio] = J.minutos;
          Ec.voluntariadoWTF(xm, ym);
          J.harto('wtf', 'voluntariado');
          J.experiencia('voluntariado_wtf', `${Math.floor(J.minutos / 360)}`);
          J.dialogo(['Tres horas de limpieza y censo. Bolsas llenas, manos negras, bocadillo de tortilla.',
            `Reputación con WTF: ${Math.round(Ec.estado.rep.wtf)}. La zona lo irá notando (los cambios llegan poco a poco).`]);
          J.hud();
        }, 'Voluntariado con WTF…');
      });
      return true;
    }
    if (cartel.wtf === 'taller') {
      if (Ec.estado.equipo.transportin) { J.dialogo(['Tu furgo ya lleva el transportín grande: caben 4 animales.']); return true; }
      if (Ec.estado.rep.wtf < 10) { J.dialogo(['«¿Un transportín más grande para la furgo? Primero que te conozcamos un poco.»', '(Hace falta reputación con WTF: rescates, reciclaje o voluntariado.)']); return true; }
      if (J.dinero < 50) { J.dialogo(['«El transportín grande sale por 50 €, a precio de coste.»', `Llevas ${J.dinero} €.`]); return true; }
      J.cobrar(-50); Ec.equipar('transportin');
      J.dialogo(['Te montan un transportín grande con rejilla y manta en la parte de atrás. 50 €.', 'Ahora caben 4 animales en la furgo.']);
      return true;
    }
    if (cartel.turno) {
      if (J.harta('inventrolla')) return true;
      J.dialogo(['«¿Un turno? Cuatro horas vigilando el grupo, repostando y moviendo bidones. Se cobra al salir.»'], OPERARIA, () => {
        J.fundido(240, () => {
          Ec.turnoInventRolla(xm, ym);
          J.cobrar(PAGA_TURNO);
          J.harto('inventrolla', 'turno');
          J.experiencia('turno_inventrolla', `${Math.floor(J.minutos / 240)}`);
          J.dialogo([`Cuatro horas de turno. Cobras ${PAGA_TURNO} € en mano.`,
            'El grupo electrógeno no ha parado ni un segundo; los bidones vacíos, al contenedor de atrás… que no es de nadie.',
            `Reputación con InventRolla: ${Math.round(Ec.estado.rep.inventrolla)}. En la zona habrá más residuos y más contaminación (poco a poco).`], OPERARIA);
          J.hud();
        }, 'Turno en InventRolla…');
      });
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ análisis de campo (WTF): libreta a mano

  // Nombre de una especie para la libreta: científico y, si hay, el común (los dos primeros de GBIF).
  const especie = (t, n = 2) => `${t.cientifico}${t.comunes && t.comunes.length ? ` (${t.comunes.slice(0, n).join(', ')})` : ''}`;
  const miles = (n) => n.toLocaleString('es-ES');

  function analizar(espId, tipo) {
    const e = M && M.espacios.find((x) => x.id === espId);
    if (!e) return null;
    const c = e.campo, lado = c ? c.radio_km * 2 : 0;
    const zona = c ? `en un cuadrado de unos ${lado}×${lado} km alrededor del punto del espacio` : '';
    const fuente = c ? `GBIF.org, consulta del ${c.consulta.split('-').reverse().join('/')}; cuadrado de ${lado} km, no el contorno oficial` : '';
    const nota = (titulo, lineas) => ({ lugar: e.nombre, codigo: e.codigo, titulo, lineas, fuente });
    if (!c) return { lineas: ['Aquí no tienes datos que comparar: pendiente de cargar los registros de GBIF.'], minutos: 10 };
    if (tipo === 'arboles') {
      const a = c.arboles;
      const lineas = ['Sacas la libreta y la cinta métrica. Rodeas el claro mirando hojas, cortezas y frutos.'];
      const apunte = [];
      if (a.especies) {
        lineas.push(`En GBIF hay ${miles(a.registros)} registros de ${a.especies} especies de géneros de árboles ${zona}.`);
        lineas.push(`Las más apuntadas: ${a.top.slice(0, 4).map((t) => especie(t)).join('; ')}.`);
        apunte.push(`${a.especies} especies de géneros arbóreos (${miles(a.registros)} registros)`, ...a.top.slice(0, 6).map((t) => `· ${especie(t, 2)}: ${miles(t.n)}`));
      } else {
        lineas.push(`En GBIF no hay registros de árboles ${zona}. No quiere decir que no haya: quizá nadie los ha subido.`);
        apunte.push('Sin registros de árboles en GBIF');
      }
      lineas.push('Ojo: son observaciones (museos, censos, gente con el móvil), no un inventario forestal. Y más especies no siempre es mejor bosque: cuenta cuáles son.');
      return { lineas, minutos: 40, nota: nota('Árboles', apunte) };
    }
    if (tipo === 'aves') {
      const a = c.aves;
      const lineas = ['Te metes en el observatorio. Prismáticos, silencio… y paciencia.'];
      const apunte = [];
      if (a.top.length) {
        const total = a.top.reduce((n, t) => n + t.n, 0);
        let r = Math.random() * total, vista = a.top[0];
        for (const t of a.top) { r -= t.n; if (r <= 0) { vista = t; break; } }
        lineas.push(`¡Ahí! ${especie(vista, 2)}.`);
        lineas.push('(El avistamiento es del juego: la especie sale de las más registradas aquí en GBIF.)');
        lineas.push(`En GBIF: ${a.especies} especies de aves ${zona} (${miles(a.registros)} registros).`);
        apunte.push(`Visto (juego): ${especie(vista, 2)}`, `${a.especies} especies de aves en GBIF (${miles(a.registros)} registros)`,
          ...a.top.slice(0, 5).map((t) => `· ${especie(t)}: ${miles(t.n)}`));
      } else {
        lineas.push(`Nada. Y en GBIF tampoco hay aves registradas ${zona}.`);
        apunte.push('Sin aves en GBIF');
      }
      return { lineas, minutos: 30, nota: nota('Aves', apunte) };
    }
    const a = c.agua;
    const lineas = ['Te agachas en la pasarela con un colador y una bandeja blanca, como en los muestreos de bichos de río.'];
    const apunte = [];
    if (a.especies) {
      lineas.push(`En GBIF hay registros de ${a.especies} especies de efímeras, plecópteros y tricópteros ${zona}: ${a.top.slice(0, 3).map((t) => especie(t)).join('; ')}.`);
      lineas.push('Sus larvas necesitan agua limpia y con oxígeno: es una pista de buena calidad, no un análisis.');
      apunte.push(`Indicadores EPT en GBIF: ${a.especies} especies (${miles(a.registros)} registros)`, ...a.top.slice(0, 4).map((t) => `· ${especie(t)}`));
    } else {
      lineas.push(`Ni una efímera, plecóptero o tricóptero registrado en GBIF ${zona}. Eso no dice que el agua esté mal: puede que nadie haya muestreado.`);
      apunte.push('Indicadores EPT en GBIF: ninguno registrado');
    }
    lineas.push('El estado oficial de esta agua (Directiva Marco del Agua) está pendiente de cargar: la fuente de la Agencia Europea de Medio Ambiente no respondía al generar el mapa.');
    lineas.push('Con el robot explorador (más adelante) podrás medir pH, oxígeno disuelto y conductividad aquí mismo.');
    apunte.push('Estado oficial (DMA): pendiente', 'Pendiente: medir con el robot explorador');
    return { lineas, minutos: 25, nota: nota('Agua', apunte) };
  }

  // Nave de una sucursal de InventRolla: no está en la red eléctrica, todo sale de un grupo electrógeno enorme.
  function mapaInventRolla(rec, cfg) {
    const filas = [
      'WWWWWWWWWWWWWWWWWWWW',
      'W__________________W',
      'W_gggggg_____CCC_V_W',
      'W_gggggg___________W',
      'W_gggggg___________W',
      'W_gggggg____P__P___W',
      'W__________________W',
      'W_GG_______________W',
      'W_GG_____MM____CC__W',
      'W________MM________W',
      'W__________________W',
      'W__________________W',
      'WWWWWWWWWEWWWWWWWWWW',
    ];
    const sitio = rec.texto.split('·')[1] ? rec.texto.split('·')[1].split('.')[0].trim() : 'sucursal';
    const grupo = 'El grupo electrógeno: un motor diésel del tamaño de una furgo que hace girar un alternador. El gasóleo se quema, el motor gira y el alternador lo convierte en electricidad.\n\nRetumba el suelo. Huele a gasoil. Por el tubo sale humo negro hacia el tejado.';
    const carteles = [];
    for (let y = 2; y <= 5; y++) for (let x = 2; x <= 7; x++) carteles.push({ x, y, texto: grupo });
    for (const [x, y] of [[2, 7], [3, 7], [2, 8], [3, 8]]) carteles.push({ x, y, texto: 'El depósito de gasóleo del grupo. Una pegatina: «InventRolla · Energía 100 % independiente». Independiente de la red, sí. Del petróleo, no.' });
    carteles.push(
      { x: 12, y: 5, texto: 'Cuadro de control del grupo. Una pantalla verde: «MARCHA · RED: NO CONECTADA · AUTONOMÍA: lo que dure el depósito».' },
      { x: 15, y: 5, turno: true, texto: 'Hoja de turnos.' },
      { x: 9, y: 8, texto: 'Planos de la nave. En una esquina, a boli: «¿Y placas solares en el tejado? — Dirección: NO».' },
    );
    return {
      nombre: `InventRolla · ${sitio}`, exterior: false, inventrolla: rec.id,
      filas, carteles, objetos: [],
      puertas: [{ x: 9, y: 12, a: cfg.id, ax: rec.puerta.x, ay: rec.puerta.y + 1, dir: 'abajo' }],
      salidas: [],
      npcs: [{
        id: `op-${rec.id}`, nombre: 'Operaria de InventRolla', x: 10, y: 3, dir: 'abajo', vaga: true,
        aspecto: { pelo: '#3a2a1a', piel: '#c98e5a', camisa: '#ffcc00', pantalon: '#2d3a5a', gorra: '#ffcc00' },
        dialogos: [{ lineas: [
          '¡Eh! ¿Vienes de la central? Nadie viene nunca de la central.',
          'Esta sucursal no está enchufada a la red. Todo lo que ves funciona con ese bicho de ahí: el grupo electrógeno.',
          'Un motor diésel mueve un alternador. Gasóleo entra, electricidad sale… y humo, mucho humo.',
          'Si se para, se para todo: luces, ordenadores, la máquina de café. Así que no se para nunca.',
        ] }],
      }],
    };
  }

  // Taller de Bill el Púas: la nave con el elevador, el mostrador y Bill (la camperización la lleva recados.js).
  function mapaTaller(rec, cfg) {
    const filas = [
      'WWWWWWWWWWWWWWWWWWWW',
      'W__CC______________W',
      'W__________MM______W',
      'W__________MM___CC_W',
      'W__________________W',
      'W__KKKK____________W',
      'W__________________W',
      'W__________________W',
      'W__________________W',
      'WWWWWWWWWEWWWWWWWWWW',
    ];
    return {
      nombre: rec.texto.split('.')[0], exterior: false, taller: rec.id,
      filas, objetos: [],
      carteles: [
        { x: 3, y: 1, texto: 'Ruedas apiladas, una caja de herramientas y un calendario de 2011 que nadie ha cambiado.' },
        { x: 4, y: 1, texto: 'Ruedas apiladas, una caja de herramientas y un calendario de 2011 que nadie ha cambiado.' },
        { x: 11, y: 2, texto: 'El elevador. Aquí se le ven las tripas a cualquier furgo.' },
        { x: 12, y: 2, texto: 'El elevador. Aquí se le ven las tripas a cualquier furgo.' },
        { x: 11, y: 3, texto: 'El elevador. Aquí se le ven las tripas a cualquier furgo.' },
        { x: 12, y: 3, texto: 'El elevador. Aquí se le ven las tripas a cualquier furgo.' },
        { x: 17, y: 3, texto: 'Colchones enrollados, cortinas y hornillos de camping. Bill camperiza.' },
        { x: 18, y: 3, texto: 'Colchones enrollados, cortinas y hornillos de camping. Bill camperiza.' },
      ],
      puertas: [{ x: 9, y: 9, a: cfg.id, ax: rec.puerta.x, ay: rec.puerta.y + 1, dir: 'abajo' }],
      salidas: [],
      npcs: [{
        id: 'bill-taller', nombre: BILL.nombre, x: 4, y: 4, dir: 'abajo', aspecto: BILL.aspecto,
        dialogos: [{ lineas: ['¡Hombre, la furgo arcoíris! Aquí no se fía, pero se hace de todo.'] }],
      }],
    };
  }

  // ------------------------------------------------------------------ tráfico por carriles

  const TIPOS = ['gris', 'gris', 'reparto', 'imt', 'gris', 'gris', 'reparto', 'gris', 'patrulla'];
  const latCarril = (c, sentido, k) => sentido * (c.med / 2 + L * (k + 0.5));

  function nuevoCoche(yo) {
    const cx = Math.floor(yo.x / CHUNK), cy = Math.floor(yo.y / CHUNK), cand = [];
    for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) {
      for (const seg of M.zonas.get(`${x},${y}`) || []) {
        if (seg[4] !== 'c' || M.carreteras[seg[5]].ramal) continue;
        const d = Math.hypot((seg[0] + seg[2]) / 2 - yo.x, (seg[1] + seg[3]) / 2 - yo.y);
        if (d > 230 && d < 520) cand.push(seg);
      }
    }
    if (!cand.length) return null;
    const seg = cand[Math.floor(Math.random() * cand.length)], c = M.carreteras[seg[5]], j = seg[6] - 1;
    const s = c.acum[j] + Math.random() * (c.acum[j + 1] - c.acum[j]);
    const n = c.n[j], sentido = Math.random() < 0.5 ? 1 : -1;
    const kk = n - 1 - Math.min(n - 1, Math.floor(Math.random() ** 2 * n));     // más en el carril derecho
    const car = { c: seg[5], s, sentido, k: kk, lat: latCarril(c, sentido, kk), tipo: TIPOS[Math.floor(Math.random() * TIPOS.length)],
      vmax: c.rapida ? 112 + Math.random() * 52 : 72 + Math.random() * 34, v: 0, parado: 0, bocina: 0, cambioT: 1 + Math.random() * 2, adelanta: null };
    car.v = car.vmax * 0.9;
    // que no aparezca encima de otro
    if (M.coches.some((o) => o.c === car.c && o.sentido === sentido && Math.abs(o.s - s) < 50 && Math.abs(o.lat - car.lat) < L)) return null;
    const p = puntoEn(c, s, car.lat);
    car.x = p.x; car.y = p.y; car.ang = p.ang + (sentido < 0 ? Math.PI : 0);
    return car;
  }

  // ¿Hay hueco en ese desplazamiento lateral, de `atras` px por detrás a `delante` px por delante?
  function hueco(car, lat, atras, delante, obst) {
    for (const o of M.coches) {
      if (o === car || o.c !== car.c) continue;
      const ds = (o.s - car.s) * car.sentido;
      if (ds > -atras && ds < delante && (Math.abs(o.lat - lat) < L * 0.85 || Math.abs(o.latObj - lat) < L * 0.85)) return false;
    }
    for (const ob of obst) {
      const rel = enMarco(car, ob);
      if (rel.a > -atras && rel.a < delante && Math.abs(rel.l + car.lat * car.sentido - lat * car.sentido) < 7 + ob.r) return false;
    }
    return true;
  }
  // Posición de un obstáculo en el marco del coche: a = cuánto por delante, l = cuánto a su derecha.
  function enMarco(car, ob) {
    const dx = ob.x - car.x, dy = ob.y - car.y, ca = Math.cos(car.ang), sa = Math.sin(car.ang);
    return { a: dx * ca + dy * sa, l: -dx * sa + dy * ca };
  }

  function moverCoches(dt, J) {
    const f = J.furgo, cars = M.coches, yo = J.pos, enFurgo = J.modo === 'furgo';
    const vf = enFurgo ? { x: Math.cos(f.rumbo ?? f.ang) * f.v, y: Math.sin(f.rumbo ?? f.ang) * f.v } : { x: 0, y: 0 };
    // Obstáculos que no son coches: tú (en furgo o a pie), la furgo aparcada y las patrullas.
    const obst = [{ x: yo.x, y: yo.y, r: enFurgo ? 9 : 5, vx: vf.x, vy: vf.y, yo: true }];
    if (!enFurgo && J.furgoEnMundo) obst.push({ x: f.x, y: f.y, r: 9, vx: 0, vy: 0 });
    for (const p of M.inaba.patrullas) obst.push({ x: p.x, y: p.y, r: 7, vx: Math.cos(p.ang) * p.v, vy: Math.sin(p.ang) * p.v });
    for (const b of J.bolsas || []) obst.push({ x: b.x, y: b.y, r: 5, vx: 0, vy: 0, bolsa: true });   // basura tirada: frenan
    for (const a of M.animales) if (solido(a)) obst.push({ x: a.x, y: a.y - 2, r: cajaAnimal(a)[0] / 2, vx: 0, vy: 0 });   // animales en la calzada: frenan
    const P = M.puntos;
    for (let n = cars.length - 1; n >= 0; n--) {
      const car = cars[n], c = M.carreteras[car.c];
      // la palanca: mientras vuela lo mueve el motor; al caer, a su carril o tirado en la cuneta un rato
      if (car.vuelo) continue;
      if (car.siniestro) {
        car.siniestro -= dt;
        if (car.siniestro <= 0 || Math.hypot(car.x - yo.x, car.y - yo.y) > 700) cars.splice(n, 1);
        continue;
      }
      if (car.recolocar) {
        car.recolocar = false;
        const v = M.masCercana(car.x, car.y, 80);
        if (!v || v.c !== car.c || v.d > semiAncho(c, v.j) + 4) { car.siniestro = 8; car.v = 0; continue; }
        const p0 = puntoEn(c, v.s, 0), p1 = puntoEn(c, v.s, 1);
        car.s = v.s; car.lat = (car.x - p0.x) * (p1.x - p0.x) + (car.y - p0.y) * (p1.y - p0.y);
        car.v = 0; car.parado = 1.4; car.adelanta = null;
        if (Math.sign(car.lat) !== car.sentido) { car.sentido = Math.sign(car.lat) || car.sentido; car.k = 0; }   // ha caído al otro lado
      }
      const j = segDe(c, car.s), nc = c.n[j];
      car.bocina = Math.max(0, car.bocina - dt);
      car.cambioT -= dt;
      if (car.k > nc - 1) { car.k = nc - 1; car.cambioT = 1; }                      // se acaba un carril: a incorporarse
      // ¿Quién va delante en mi carril? Otro coche o un obstáculo.
      let hueco0 = Infinity, vDelante = car.vmax, porTi = false;
      for (const o of cars) {
        if (o === car || o.c !== car.c) continue;
        const ds = (o.s - car.s) * car.sentido;
        if (ds <= 0 || ds >= hueco0) continue;
        if (o.sentido === car.sentido ? Math.abs(o.lat - car.lat) < L * 0.8 : Math.abs(o.lat - car.lat) < L * 0.8 && ds < 140) {
          hueco0 = ds; vDelante = o.sentido === car.sentido ? o.v : -o.v;
        }
      }
      let veYo = false, porBolsa = false;
      for (const ob of obst) {
        const rel = enMarco(car, ob);
        if (!(rel.a > 0 && rel.a < hueco0 && Math.abs(rel.l) < 6 + ob.r)) continue;          // 6: medio coche
        // a pie o en bici: el conductor tarda en reaccionar (si te cruzas de golpe, te lleva por delante)
        if (ob.yo && !enFurgo) { if (rel.a > 170) continue; veYo = true; if ((car.veoT || 0) < 0.45 && !J.emergencia && !J.recienBajado) continue; }
        hueco0 = rel.a; vDelante = ob.vx * Math.cos(car.ang) + ob.vy * Math.sin(car.ang); porTi = !!ob.yo; porBolsa = !!ob.bolsa;
      }
      car.veoT = veYo ? (car.veoT || 0) + dt : 0;
      // una bolsa delante: frena y se queda quieto (sin buscar otro carril) mientras siga ahí
      car.porBolsa = porBolsa && hueco0 < 60;
      if (car.porBolsa) { car.cambioT = Math.max(car.cambioT, 0.5); car.adelanta = null; }
      // Velocidad: la suya, o la del de delante con distancia de seguridad.
      let objetivo = car.vmax * (car.adelanta ? 1.15 : 1);
      if (hueco0 < 100) objetivo = Math.min(objetivo, Math.max(0, vDelante + (hueco0 - 30) * 2.2));
      if (hueco0 < 24) objetivo = 0;
      if (car.parado > 0) { car.parado -= dt; objetivo = 0; }
      car.v += lim(objetivo - car.v, -320 * dt, 75 * dt);
      if (porTi && hueco0 < 70 && car.v < car.vmax * 0.6 && car.bocina <= 0) car.bocina = 1.8;
      // Cambios de carril: adelantar por la izquierda, volver a la derecha; en las nacionales, por el carril contrario.
      const atascado = hueco0 < 90 && vDelante < car.vmax - 12;
      if (car.adelanta) {
        const pasado = (car.s - car.adelanta.hasta) * car.sentido > 0;
        const viene = cars.some((o) => o.c === car.c && o.sentido !== car.sentido && (o.s - car.s) * car.sentido > -10 && (o.s - car.s) * car.sentido < 110);
        if (pasado || viene) { car.adelanta = null; car.cambioT = 2; }
      } else if (car.cambioT <= 0) {
        if (atascado && car.k > 0 && hueco(car, latCarril(c, car.sentido, car.k - 1), 45, 70, obst)) { car.k -= 1; car.cambioT = 1.6 + Math.random(); }
        else if (atascado && car.k < nc - 1 && Math.random() < 0.3 && hueco(car, latCarril(c, car.sentido, car.k + 1), 45, 70, obst)) { car.k += 1; car.cambioT = 1.6; }
        else if (atascado && nc === 1 && !c.rapida && Math.random() < 0.5 &&
          !cars.some((o) => o.c === car.c && o.sentido !== car.sentido && (o.s - car.s) * car.sentido > -10 && (o.s - car.s) * car.sentido < 260) &&
          hueco(car, -car.sentido * L * 0.5, 30, 200, obst.filter((o) => Math.hypot(o.x - car.x, o.y - car.y) < 170))) {
          car.adelanta = { hasta: car.s + car.sentido * (hueco0 + 70) }; car.cambioT = 0.5;
        } else if (!atascado && car.k < nc - 1 && Math.random() < 0.4 && hueco(car, latCarril(c, car.sentido, car.k + 1), 60, 110, obst)) { car.k += 1; car.cambioT = 2.5 + Math.random() * 2; }
        else car.cambioT = 0.6 + Math.random();
      }
      car.latObj = car.adelanta ? -car.sentido * L * 0.5 : latCarril(c, car.sentido, car.k);
      const dLat = lim(car.latObj - car.lat, -28 * dt, 28 * dt);
      car.lat += dLat;
      car.intermitente = Math.abs(car.latObj - car.lat) > 1.5 ? Math.sign(car.latObj - car.lat) * car.sentido : 0;
      // avanzar por la carretera
      car.s += car.sentido * car.v * dt;
      if (car.s < 0 || car.s > c.largo) { cars.splice(n, 1); continue; }
      const p = puntoEn(c, car.s, car.lat);
      if (Math.hypot(p.x - yo.x, p.y - yo.y) > 700) { cars.splice(n, 1); continue; }
      car.x = p.x; car.y = p.y;
      car.ang = p.ang + (car.sentido < 0 ? Math.PI : 0) + Math.atan2(dLat / Math.max(dt, 1e-3) * car.sentido, Math.max(30, car.v));
      // choque con la furgo; si no, quizá un roce (puntos)
      const d = Math.hypot(p.x - f.x, p.y - f.y);
      if (enFurgo && d < 34 && chocan(car, f)) {
        const rel = Math.hypot(vf.x - Math.cos(car.ang) * car.v, vf.y - Math.sin(car.ang) * car.v);
        if (car.parado <= 0) { J.golpe(rel); romperCombo(J, '¡Combo roto!'); }
        car.parado = 1.6; car.bocina = 1.2; car.choque = true;
        const dd = d || 1;
        J.empujar((f.x - p.x) / dd * 6, (f.y - p.y) / dd * 6);
      } else if (enFurgo) {
        const rel = Math.hypot(vf.x - Math.cos(car.ang) * car.v, vf.y - Math.sin(car.ang) * car.v);
        if (d < 31 && rel > 70 && Math.abs(f.v) > 45) car.roce = Math.min(car.roce ?? 99, d);
        else if (car.roce !== undefined && d > 44) {
          if (!car.choque) roce(J, car, car.roce, rel);
          car.roce = undefined;
        }
      }
      // a pie: si te alcanza lanzado, te atropella; si viene despacio, frena y pita
      const dYo = Math.hypot(p.x - yo.x, p.y - yo.y);
      if (!enFurgo && !J.emergencia && dYo < 11 && car.v > 30) { J.atropello(car.v); car.parado = 3; car.bocina = 2.5; car.v *= 0.2; }
      else if (!enFurgo && dYo < 13 && car.parado <= 0) {
        car.parado = 1.2; car.bocina = 1.8; J.rotulo('¡PIIIII! ¡Que esto es una carretera, no un paseo!', 1400);
      }
    }
    // Cuántos coches según los carriles de la vía en la que estás (o la más cercana).
    const v = M.masCercana(yo.x, yo.y, 300), cv = v && M.carreteras[v.c];
    const quiero = cv ? Math.min(22, (cv.rapida ? 6 : 4) + cv.n[v.j] * (cv.rapida ? 4 : 3)) : 6;
    if (cars.length < quiero && Math.random() < dt * 7) { const c = nuevoCoche(yo); if (c) cars.push(c); }
    if (P.golpes !== J.golpes) { if (J.golpes > P.golpes && P.derrape) romperCombo(J, '¡Derrape perdido!'); P.golpes = J.golpes; }
  }

  // ¿Se tocan el coche (24×14) y la furgo (30×18)? Esquinas y puntos medios de cada uno dentro del otro.
  function dentroRect(px, py, x, y, ang, a, b) {
    const dx = px - x, dy = py - y, c = Math.cos(ang), s = Math.sin(ang);
    return Math.abs(dx * c + dy * s) <= a && Math.abs(-dx * s + dy * c) <= b;
  }
  function puntosRect(x, y, ang, a, b) {
    const c = Math.cos(ang), s = Math.sin(ang), out = [];
    for (const [u, v] of [[a, b], [a, -b], [-a, b], [-a, -b], [a, 0], [-a, 0], [0, b], [0, -b]]) out.push([x + u * c - v * s, y + u * s + v * c]);
    return out;
  }
  function chocan(car, f) {
    return puntosRect(f.x, f.y, f.ang, 15, 9).some(([x, y]) => dentroRect(x, y, car.x, car.y, car.ang, 12, 7))
      || puntosRect(car.x, car.y, car.ang, 12, 7).some(([x, y]) => dentroRect(x, y, f.x, f.y, f.ang, 15, 9));
  }

  // ------------------------------------------------------------------ roces, derrapes y combo

  function popup(texto, x, y, color, vida = 1.3, sigue = null) { M.puntos.popups.push({ texto, x, y, t: 0, color, vida, sigue }); }
  function sumar(J, n) {
    const P = M.puntos;
    P.total += n;
    if (P.total > P.record) { P.record = P.total; guardarRecord(P.record); }
  }
  function roce(J, car, d, rel) {
    const P = M.puntos;
    const base = Math.round((31 - d) * 6 + rel * 0.5);
    P.mult = P.comboT > 0 ? Math.min(8, P.mult + 1) : 1;
    P.comboT = 4;
    sumar(J, base * P.mult);
    popup(`ROCE +${base * P.mult}${P.mult > 1 ? ` x${P.mult}` : ''}`, car.x, car.y - 10, P.mult > 3 ? '#ff6b6b' : '#ffd54a');
    if (P.mult === 5) J.rotulo('🔥 ¡x5! Esto ya es un deporte', 1200);
  }
  function romperCombo(J, texto) {
    const P = M.puntos;
    if (P.mult > 1 || P.derrape) popup(texto, J.furgo.x, J.furgo.y - 16, '#ff6b6b');
    P.mult = 1; P.comboT = 0; P.derrape = null;
  }
  function puntuar(dt, J) {
    const P = M.puntos, f = J.furgo;
    P.comboT = Math.max(0, P.comboT - dt);
    if (P.comboT === 0 && !P.derrape) P.mult = 1;
    for (const p of P.popups) {
      p.t += dt;
      if (p.sigue) { p.x = p.sigue.x; p.y = p.sigue.y - 34 - p.t * 4; } else p.y -= dt * 14;
    }
    P.popups = P.popups.filter((p) => p.t < p.vida);
    if (J.modo !== 'furgo') { P.derrape = null; return; }
    const desliz = Math.abs(difAng(f.ang, f.rumbo ?? f.ang)), rapidez = Math.abs(f.v);
    if (desliz > 0.3 && rapidez > 50) {
      if (!P.derrape) P.derrape = { t: 0, pts: 0, quieto: 0 };
      P.derrape.t += dt; P.derrape.quieto = 0;
      P.derrape.pts += dt * rapidez * Math.min(1.4, desliz) * 0.9;
    } else if (P.derrape) {
      P.derrape.quieto += dt;
      if (P.derrape.quieto > 0.3) {
        const d = P.derrape; P.derrape = null;
        if (d.t > 0.6) {
          P.mult = P.comboT > 0 ? Math.min(8, P.mult + 1) : 1; P.comboT = 4;
          const n = Math.round(d.pts) * P.mult;
          sumar(J, n);
          popup(`DERRAPE +${n}${P.mult > 1 ? ` x${P.mult}` : ''}`, f.x, f.y - 18, '#7bd66b');
        }
      }
    }
  }

  // ------------------------------------------------------------------ INABA: drones y patrullas en carretera

  function moverINABA(dt, J) {
    const I = M.inaba, h = J.huella / J.limite, yo = J.pos, enFurgo = J.modo === 'furgo';
    I.calma = Math.max(0, I.calma - dt);
    I.respiro = Math.max(0, I.respiro - dt);
    // Drones: con la huella alta, se te pegan y avisan (bajito: un letrero encima, sin parar el juego). Si recoges
    // basura, se apartan un rato.
    const quiero = J.detenido || I.respiro ? 0 : h > 0.95 ? 3 : h > 0.8 ? 2 : h > 0.55 ? 1 : 0;
    if (I.drones.length < quiero && Math.random() < dt) {
      const a = Math.random() * Math.PI * 2;
      I.drones.push({ x: yo.x + Math.cos(a) * 260, y: yo.y + Math.sin(a) * 260, t: Math.random() * 5, fase: Math.random() * 6, vx: 0, vy: 0 });
    }
    I.drones.forEach((d, i) => {
      d.t += dt;
      const sale = i >= quiero;
      const a = d.fase + d.t * 0.8, ox = sale ? (d.x - yo.x) * 3 : Math.cos(a) * 34, oy = sale ? (d.y - yo.y) * 3 : Math.sin(a) * 22 - 10;
      const tx = yo.x + ox, ty = yo.y + oy, dx = tx - d.x, dy = ty - d.y, dd = Math.hypot(dx, dy) || 1, v = Math.min(240, dd * 3);
      d.vx += (dx / dd * v - d.vx) * Math.min(1, dt * 3); d.vy += (dy / dd * v - d.vy) * Math.min(1, dt * 3);
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.lejos = Math.hypot(d.x - yo.x, d.y - yo.y) > 400;
      d.hablaT = (d.hablaT ?? 2 + Math.random() * 3) - dt;
      if (!sale && d.hablaT <= 0 && Math.hypot(d.x - yo.x, d.y - yo.y) < 90) {
        d.hablaT = 7 + Math.random() * 5;
        const frases = h >= 1 ? ['PATRULLA EN CAMINO', 'NO SE MUEVA'] : h > 0.8 ? ['PATRULLA AVISADA', `HUELLA ${Math.round(h * 100)}%`] : [`HUELLA ${Math.round(h * 100)}%`, 'REGISTRANDO', 'SONRIA'];
        popup(frases[Math.floor(Math.random() * frases.length)], d.x, d.y - 34, '#ff9ad5', 2.4, d);
      }
    });
    I.drones = I.drones.filter((d, i) => i < quiero || !d.lejos);
    const nivel = h >= 1 ? 3 : h > 0.8 ? 2 : h > 0.55 ? 1 : 0;
    const dronCerca = I.drones.some((d) => Math.hypot(d.x - yo.x, d.y - yo.y) < 60);
    if (dronCerca && nivel > I.avisado) {
      I.avisado = nivel;
      const pct = Math.round(h * 100);
      // el aviso va por SMS (el móvil vibra arriba a la izquierda) y el dron lo enseña en su letrero
      if (nivel === 1) J.sms('INABA', `Aviso: su huella de carbono esta al ${pct} % del limite. Ref. ${1000 + Math.floor(Math.random() * 9000)}.`);
      if (nivel === 2) J.sms('INABA', 'Patrulla avisada. Detenga el vehiculo en lugar seguro. O recoja basura.');
    }
    if (nivel < I.avisado && h < 0.5) I.avisado = 0;
    // Patrullas: con la huella al límite, salen a por ti por la carretera.
    if (h >= 1 && !I.patrullas.length && !I.calma && !J.detenido && !J.ocupado) {
      const v = M.masCercana(yo.x, yo.y, 600);
      const n = h > 1.3 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        let x = yo.x - 360, y = yo.y, ang = 0;
        if (v) {
          const c = M.carreteras[v.c], s = lim(v.s - 380 * (i ? -1 : 1) * (enFurgo && Math.cos(J.furgo.ang - v.ang) < 0 ? -1 : 1), 0, c.largo);
          const p = puntoEn(c, s, 0); x = p.x; y = p.y; ang = Math.atan2(yo.y - y, yo.x - x);
        }
        I.patrullas.push({ x, y, ang, v: 60, tipo: 'patrulla', pillado: 0, lejos: 0, bocina: 0, inaba: true, agente: J.nuevoAgente() });
      }
      J.rotulo('🚨 ¡Patrulla del INABA! Te persiguen. Piérdelos (o baja la huella en bici).', 4000);
    }
    for (const p of I.patrullas) {
      if (p.vuelo) continue;                     // ¡palancazo!: vuela hasta que el motor lo suelta
      if (p.retira !== undefined) { p.retira -= dt; p.v = 0; p.bocina = 0; continue; }   // ya te ha detenido
      const tx = yo.x, ty = yo.y, d = Math.hypot(tx - p.x, ty - p.y);
      const objetivo = Math.atan2(ty - p.y, tx - p.x);
      p.ang += lim(difAng(objetivo, p.ang), -2.6 * dt, 2.6 * dt);
      const cod = M.leer(Math.floor(p.x / T), Math.floor(p.y / T));
      const suelo = [0.5, 1.15, 1, 0.8, 0.3, 0.2, 0.35, 0.3, 0.3][cod] ?? 0.5;
      const vmax = 188 * suelo * (d < 60 ? 0.85 : 1);
      p.v += lim(vmax - p.v, -260 * dt, 150 * dt);
      const nx = p.x + Math.cos(p.ang) * p.v * dt, ny = p.y + Math.sin(p.ang) * p.v * dt;
      const cn = M.leer(Math.floor(nx / T), Math.floor(ny / T));
      if (cn === EDIFICIO || cn === IMT || cn === FABRICA || cn === -1) { p.ang += 1.1; p.v *= 0.5; } else { p.x = nx; p.y = ny; }
      for (const car of M.coches) {
        if (Math.hypot(car.x - p.x, car.y - p.y) < 15) { p.v *= 0.4; car.parado = 1.4; car.bocina = 1.5; }
      }
      if (d < 22) {
        if (enFurgo) {
          const f = J.furgo, rel = Math.hypot(Math.cos(f.rumbo ?? f.ang) * f.v - Math.cos(p.ang) * p.v, Math.sin(f.rumbo ?? f.ang) * f.v - Math.sin(p.ang) * p.v);
          if (d < 16 && rel > 70) { J.golpe(rel * 0.6); romperCombo(J, '¡Embestida!'); const dd = d || 1; J.empujar((f.x - p.x) / dd * 6, (f.y - p.y) / dd * 6); p.v *= 0.3; }
          p.pillado += dt * (Math.abs(f.v) < 45 ? 2.2 : 0.5);
        } else p.pillado += dt * 3;
      } else p.pillado = Math.max(0, p.pillado - dt * 0.5);
      p.lejos = d > 620 ? p.lejos + dt : 0;
    }
    const pilla = I.patrullas.find((p) => p.pillado > 1.2);
    if (pilla) {
      // la patrulla se queda parada a tu lado mientras sus arlequines hacen lo suyo; luego se van todos
      I.patrullas = [pilla]; pilla.v = 0; pilla.pillado = 0; pilla.retira = 6; I.drones = []; I.calma = 120; I.avisado = 0;
      J.detener({ x: pilla.x, y: pilla.y }, pilla.agente);
      return;
    }
    if (I.patrullas.length && I.patrullas.every((p) => p.retira !== undefined)) {
      I.patrullas = I.patrullas.filter((p) => p.retira > 0);
      return;
    }
    const antes = I.patrullas.length;
    I.patrullas = I.patrullas.filter((p) => p.lejos < 5);
    if (antes && !I.patrullas.length) { I.calma = 50; J.rotulo('😮‍💨 Has despistado a la patrulla del INABA… por ahora.', 3000); }
    if (I.patrullas.length && h < 0.8) { I.patrullas = []; I.calma = 30; J.rotulo('La patrulla del INABA se retira: tu huella ya no da para multa.', 3000); }
  }

  // ------------------------------------------------------------------ dibujo

  const PARCELAS = ['#c8b477', '#d6c26c', '#b89b6b', '#a3ad66', '#c9ad80', '#d1bd7a'];
  const TEJADOS = ['#b45a3c', '#a34a32', '#c96f4a', '#d8d2c4', '#8f8f96', '#bfa58a'];

  function dibujarCasilla(c, cod, x, y, sx, sy, reloj) {
    const h = hash(x, y);
    switch (cod) {
      case CAMPO: {
        const parc = hash(Math.floor(x / 4), Math.floor(y / 3));
        const color = PARCELAS[parc % PARCELAS.length];
        c.fillStyle = color; c.fillRect(sx, sy, T, T);
        if (parc % PARCELAS.length === 0 || parc % 7 === 3) {             // dehesa: encinas sueltas
          if (h % 3 === 0) {
            const ex = sx + 3 + (h >>> 4) % 9, ey = sy + 3 + (h >>> 8) % 9;
            c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(ex + 1, ey + 2, 5, 3);
            c.fillStyle = '#4e6b3a'; c.fillRect(ex, ey - 1, 5, 4); c.fillStyle = '#5f7f47'; c.fillRect(ex + 1, ey - 2, 3, 2);
          }
        } else if (parc % 5 === 1) {                                     // olivar en filas
          c.fillStyle = '#7d8a4c';
          for (let i = 0; i < 3; i++) c.fillRect(sx + 2 + i * 5, sy + 4 + (y % 2) * 6, 2, 2);
        } else if (h % 4 === 0) {                                        // cereal: surcos
          c.fillStyle = 'rgba(90,70,30,.12)'; c.fillRect(sx, sy + (h % 16), T, 1);
        }
        if (x % 4 === 0 && (parc !== hash(Math.floor((x - 1) / 4), Math.floor(y / 3)))) { c.fillStyle = 'rgba(80,60,30,.2)'; c.fillRect(sx, sy, 1, T); }
        break;
      }
      case CALLE:
        c.fillStyle = '#87837e'; c.fillRect(sx, sy, T, T);
        c.fillStyle = '#9d9993'; c.fillRect(sx, sy, T, 2); c.fillRect(sx, sy + 14, T, 2);
        if (h % 9 === 0) { c.fillStyle = '#5f7f47'; c.fillRect(sx + 2, sy + 2, 3, 3); }   // un árbol en la acera
        break;
      case EDIFICIO: {
        c.fillStyle = '#87837e'; c.fillRect(sx, sy, T, T);
        const tej = TEJADOS[h % TEJADOS.length];
        c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(sx + 3, sy + 3, 13, 13);
        c.fillStyle = tej; c.fillRect(sx + 1, sy + 1, 13, 13);
        c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(sx + 1, sy + 1, 13, 2);
        if (h % 5 === 0) { c.fillStyle = '#e8e4da'; c.fillRect(sx + 4 + (h >>> 3) % 6, sy + 5, 3, 2); }   // aire acondicionado
        if (h % 11 === 0) { c.fillStyle = '#4a7ab0'; c.fillRect(sx + 3, sy + 9, 4, 3); }                 // piscina
        break;
      }
      case AGUA:
        c.fillStyle = '#3d78b8'; c.fillRect(sx, sy, T, T);
        c.fillStyle = '#5a92cc'; c.fillRect(sx + ((h + Math.floor(reloj * 3)) % 12), sy + 4 + h % 8, 4, 1);
        break;
      case VADO:
        c.fillStyle = '#8fa86a'; c.fillRect(sx, sy, T, T);
        break;
      case IMT:
        c.fillStyle = '#2b2e3b'; c.fillRect(sx, sy, T, T);
        c.fillStyle = '#353a4c'; c.fillRect(sx + 1, sy + 1, 6, 6); c.fillRect(sx + 9, sy + 9, 6, 6);
        break;
      case FABRICA:
        c.fillStyle = '#56544c'; c.fillRect(sx, sy, T, T);
        c.fillStyle = '#4a4842'; c.fillRect(sx + 2, sy + 2, 12, 12);
        break;
      default:
        c.fillStyle = '#c8b477'; c.fillRect(sx, sy, T, T);
    }
  }

  function segmentosVisibles(cx, cy, W, H) {
    const vistos = new Set(), out = [];
    for (let y = Math.floor((cy - 20) / CHUNK); y <= Math.floor((cy + H + 20) / CHUNK); y++) {
      for (let x = Math.floor((cx - 20) / CHUNK); x <= Math.floor((cx + W + 20) / CHUNK); x++) {
        for (const s of M.zonas.get(`${x},${y}`) || []) if (!vistos.has(s)) { vistos.add(s); out.push(s); }
      }
    }
    return out;
  }

  function trazo(c, segs, cx, cy) {
    c.beginPath();
    for (const s of segs) { c.moveTo(s[0] - cx, s[1] - cy); c.lineTo(s[2] - cx, s[3] - cy); }
    c.stroke();
  }

  // Cómo se ve el campo de una región (ecosim.js): seco y gris si el hábitat se degrada, más verde si se recupera.
  function tinteCampo(x, y, cache) {
    const Ec = Eco();
    if (!Ec) return null;
    const key = Ec.claveDe(x / M.k, y / M.k);
    if (!cache.has(key)) {
      const R = Ec.region(x / M.k, y / M.k), h = R.habitat;
      cache.set(key, h < 0.72 ? `rgba(120,104,78,${Math.min(0.55, (0.72 - h) * 0.9).toFixed(2)})`
        : h > 0.9 ? `rgba(70,150,60,${Math.min(0.14, (h - 0.9) * 1.4).toFixed(2)})` : null);
    }
    return cache.get(key);
  }

  function dibujarSuelo(c, cx, cy, W, H, reloj) {
    const x0 = Math.floor(cx / T), y0 = Math.floor(cy / T), tintes = new Map();
    for (let y = y0; y <= y0 + Math.ceil(H / T) + 1; y++) {
      for (let x = x0; x <= x0 + Math.ceil(W / T) + 1; x++) {
        const cod = M.leer(x, y);
        if (cod < 0) { c.fillStyle = '#14121a'; c.fillRect(x * T - cx, y * T - cy, T, T); continue; }
        dibujarCasilla(c, cod, x, y, x * T - cx, y * T - cy, reloj);
        if (cod === CAMPO) { const t = tinteCampo(x * T, y * T, tintes); if (t) { c.fillStyle = t; c.fillRect(x * T - cx, y * T - cy, T, T); } }
      }
    }
    const segs = segmentosVisibles(cx, cy, W, H);
    const rios = segs.filter((s) => s[4] === 'r'), vias = segs.filter((s) => s[4] === 'c');
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    // ríos: orilla verde y agua
    for (const [ancho, color] of [[9, '#7f9a5a'], [5, '#3d78b8']]) {
      c.lineWidth = ancho; c.strokeStyle = color;
      trazo(c, rios.filter((s) => M.rios[s[5]].grande), cx, cy);
      c.lineWidth = Math.max(2, ancho - 4); trazo(c, rios.filter((s) => !M.rios[s[5]].grande), cx, cy);
    }
    dibujarVias(c, vias, cx, cy);
    c.restore();
    for (const G of M.glorietas) {                  // glorietas: anillo de asfalto, rayas y la isleta con su árbol
      const x = Math.round(G.x - cx), y = Math.round(G.y - cy);
      if (x < -60 || x > W + 60 || y < -60 || y > H + 60) continue;
      c.fillStyle = '#2a282e'; c.beginPath(); c.arc(x, y, G.r + 11, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#59565e'; c.beginPath(); c.arc(x, y, G.r + 10, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#e9e3d0'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, G.r + 8.5, 0, Math.PI * 2); c.stroke();
      c.setLineDash([5, 5]); c.beginPath(); c.arc(x, y, G.r - 1, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#e9e3d0'; c.beginPath(); c.arc(x, y, 11, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#6a8f3a'; c.beginPath(); c.arc(x, y, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2f5a2a'; c.fillRect(x - 4, y - 6, 8, 7); c.fillStyle = '#5d3a1a'; c.fillRect(x - 1, y + 1, 2, 3);
    }
    // gasolineras (bajo los coches)
    for (const gs of M.gasolineras) {
      if (gs.x < cx - 40 || gs.x > cx + W + 40 || gs.y < cy - 40 || gs.y > cy + H + 40) continue;
      dibujarGasolinera(c, gs, gs.x - cx, gs.y - cy, reloj);
    }
    // basura en el suelo (según los residuos de cada región y lo que ya has recogido)
    const ahora = minutosAhora();
    for (let j = Math.floor((cy - 8) / CHUNK); j <= Math.floor((cy + H + 8) / CHUNK); j++) {
      for (let i = Math.floor((cx - 8) / CHUNK); i <= Math.floor((cx + W + 8) / CHUNK); i++) {
        for (const b of M.basuraCeldas.get(`${i},${j}`) || []) {
          if (b.x < cx - 8 || b.x > cx + W + 8 || b.y < cy - 8 || b.y > cy + H + 8 || !hayBasura(b, ahora)) continue;
          dibujarBasura(c, b, b.x - cx, b.y - cy);
        }
      }
    }
    if (M.alAlcance) {                              // al alcance desde la furgo: un aro y «A»
      const b = M.alAlcance.b, x = Math.round(b.x - cx), y = Math.round(b.y - cy), on = Math.floor(reloj * 4) % 2;
      c.strokeStyle = on ? '#7bd66b' : '#f2ead8'; c.lineWidth = 1; c.strokeRect(x - 7.5, y - 7.5, 15, 15);
      c.fillStyle = '#14121a'; c.fillRect(x - 4, y - 18, 9, 9); c.fillStyle = '#7bd66b'; c.font = 'bold 8px monospace'; c.textAlign = 'center';
      c.fillText('A', x + 0.5, y - 11); c.textAlign = 'start';
    }
    for (const v of M.vuelan) {                     // basura que salta a la furgo
      const k = Math.min(1, v.t / 0.45), x = v.x0 + (v.x1 - v.x0) * k, y = v.y0 + (v.y1 - v.y0) * k - Math.sin(Math.PI * k) * 22;
      dibujarBasura(c, { tipo: v.tipo, id: 0 }, x - cx, y - cy);
    }
    // recintos: la IMT con las Torres KIO, las fábricas de InventRolla
    for (const r of M.recintos) {
      if (r.x + r.r < cx - 40 || r.x - r.r > cx + W + 40 || r.y + r.r < cy - 60 || r.y - r.r > cy + H + 40) continue;
      dibujarRecinto(c, r, r.x - cx, r.y - cy, reloj);
    }
  }

  // Asfalto del ancho de sus carriles, mediana con bionda en las autovías, rayas discontinuas entre carriles y
  // continuas en los bordes. Todo por tramos visibles, agrupado por estilo para pintar pocas veces.
  function dibujarVias(c, vias, cx, cy) {
    const anchos = new Map();
    const porAncho = (w, seg, col) => { const k = `${w}|${col}`; if (!anchos.has(k)) anchos.set(k, []); anchos.get(k).push(seg); };
    for (const s of vias) {
      const via = M.carreteras[s[5]], j = s[6] - 1, w = semiAncho(via, j) * 2;
      porAncho(w + 2, s, '#2a282e');
    }
    for (const [k, segs] of anchos) { const [w, col] = k.split('|'); c.strokeStyle = col; c.lineWidth = +w; trazo(c, segs, cx, cy); }
    anchos.clear();
    for (const s of vias) {
      const via = M.carreteras[s[5]], j = s[6] - 1;
      porAncho(semiAncho(via, j) * 2 - 1, s, via.rapida ? '#4b4850' : '#59565e');
    }
    for (const [k, segs] of anchos) { const [w, col] = k.split('|'); c.strokeStyle = col; c.lineWidth = +w; trazo(c, segs, cx, cy); }
    const continua = new Path2D(), discontinua = new Path2D(), mediana = new Path2D(), centro = new Path2D();
    const raya = (p, via, j, d) => {
      const a = desplazado(via, j, d), b = desplazado(via, j + 1, d);
      p.moveTo(a[0] - cx, a[1] - cy); p.lineTo(b[0] - cx, b[1] - cy);
    };
    for (const s of vias) {
      const via = M.carreteras[s[5]], j = s[6] - 1, n = via.n[j], m = via.med / 2;
      if (via.tapado[j]) continue;
      for (const lado of [-1, 1]) {
        raya(continua, via, j, lado * (m + n * L));
        for (let q = 1; q < n; q++) raya(discontinua, via, j, lado * (m + q * L));
      }
      if (via.rapida) raya(mediana, via, j, 0); else raya(centro, via, j, 0);
    }
    c.lineCap = 'butt';
    c.strokeStyle = '#5d6b45'; c.lineWidth = MEDIANA; c.stroke(mediana);
    c.strokeStyle = '#cfc8b8'; c.lineWidth = 1; c.stroke(mediana);
    c.strokeStyle = '#e9e3d0'; c.lineWidth = 1; c.stroke(continua);
    c.setLineDash([6, 6]); c.stroke(discontinua);
    c.setLineDash([8, 5]); c.strokeStyle = '#f2ead8'; c.stroke(centro);
    c.setLineDash([]);
  }

  const MARCAS = { Repsol: ['#ff7a00', '#d4002a'], Cepsa: ['#d4002a', '#f2f2f2'], Moeve: ['#00a19a', '#f2f2f2'], BP: ['#009b3a', '#ffe500'],
    Galp: ['#ff6600', '#f2f2f2'], Shell: ['#ffd500', '#dd1d21'], Petronor: ['#d4002a', '#2b2b2b'], Ballenoil: ['#1f4fa8', '#ffd54a'],
    Plenoil: ['#1f4fa8', '#7bd66b'], Valcarce: ['#2b6cb0', '#f2f2f2'] };
  function dibujarGasolinera(c, gs, x, y, reloj) {
    x = Math.round(x); y = Math.round(y);
    const [col, col2] = MARCAS[gs.marca] || MARCAS[(gs.nombre || '').split(' ')[0]] || ['#c62828', '#f2ead8'];
    c.save();
    c.translate(x, y); c.rotate(gs.ang);
    c.fillStyle = '#7b7873'; c.fillRect(-20, -15, 40, 30);             // explanada
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(-12, -6, 26, 16);
    c.fillStyle = '#d9d4c8'; c.fillRect(-13, -8, 26, 14);              // marquesina
    c.fillStyle = col; c.fillRect(-13, -8, 26, 3); c.fillStyle = col2; c.fillRect(-13, -5, 26, 1);
    c.fillStyle = '#3c3a40'; c.fillRect(-7, -1, 3, 4); c.fillRect(4, -1, 3, 4);   // surtidores
    c.restore();
    // cabina de teléfono, siempre derecha
    const cb = { x: Math.round(gs.cabina.x - gs.x + x), y: Math.round(gs.cabina.y - gs.y + y) };
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(cb.x - 2, cb.y + 4, 7, 2);
    c.fillStyle = '#1f4fa8'; c.fillRect(cb.x - 3, cb.y - 8, 7, 12);
    c.fillStyle = '#bfe3f2'; c.fillRect(cb.x - 2, cb.y - 5, 5, 6);
    c.fillStyle = '#f2ead8'; c.fillRect(cb.x - 3, cb.y - 8, 7, 2);
    c.fillStyle = '#1f4fa8'; c.font = 'bold 5px monospace'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('T', cb.x + 0.5, cb.y - 6.2);
    if (M.J && M.J.modo !== 'furgo' && Math.hypot(gs.cabina.x - M.J.pos.x, gs.cabina.y - M.J.pos.y) < 40) {
      const b = Math.floor(reloj * 3) % 2;
      c.fillStyle = b ? '#ffd54a' : '#fff6a0'; c.fillRect(cb.x - 1, cb.y - 14, 3, 4);
    }
  }

  function dibujarRecinto(c, r, x, y, reloj) {
    c.save();
    c.setLineDash([3, 2]); c.lineWidth = 2;
    c.strokeStyle = r.tipo === 'imt' ? '#e53935' : r.tipo === 'taller' ? '#f08a24' : '#ffcc00';
    c.beginPath(); c.arc(x, y, r.r, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    if (r.tipo === 'imt') {
      // las dos torres inclinadas una hacia la otra (Puerta de Europa) y, delante, el cubo de cristal de la IMT
      for (const lado of [-1, 1]) {
        c.save(); c.translate(x + lado * 7, y - 2); c.rotate(lado * -0.26);
        c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-3, -2, 9, 6);
        c.fillStyle = '#6d7a8c'; c.fillRect(-4, -26, 8, 28);
        c.fillStyle = '#8fa3bb'; c.fillRect(-4, -26, 3, 28);
        c.fillStyle = '#c9d6e6'; for (let i = 0; i < 6; i++) c.fillRect(-2, -23 + i * 4, 4, 1);
        c.restore();
      }
      const brillo = 0.5 + 0.5 * Math.sin(reloj * 2);
      c.fillStyle = '#1b2233'; c.fillRect(x - 9, y + 6, 18, 10);
      c.fillStyle = `rgba(80,200,255,${0.35 + brillo * 0.4})`; c.fillRect(x - 8, y + 7, 16, 3);
      c.fillStyle = '#e53935'; c.font = 'bold 6px monospace'; c.textAlign = 'center'; c.fillText('IMT', x, y + 15);
    } else if (r.tipo === 'taller') {
      // la nave de Bill: tejado de chapa, portón y su grúa naranja aparcada al lado
      c.fillStyle = '#7a8088'; c.fillRect(x - 11, y - 8, 22, 14);
      c.fillStyle = '#9aa0aa'; for (let i = 0; i < 6; i++) c.fillRect(x - 11 + i * 4, y - 8, 2, 14);
      c.fillStyle = '#f08a24'; c.font = 'bold 5px monospace'; c.textAlign = 'center'; c.fillText('BILL', x, y - 1);
      c.fillStyle = '#f08a24'; c.fillRect(x + 13, y - 2, 9, 5); c.fillStyle = '#33333d'; c.fillRect(x + 19, y - 6, 2, 5);
      if (r.puerta) {
        const px = r.puerta.x * T - r.x + x, py = r.puerta.y * T - r.y + y;
        c.fillStyle = '#4a4842'; c.fillRect(px + 2, py + 4, 12, 12);
        c.fillStyle = '#c9ccd6'; for (let i = 0; i < 4; i++) c.fillRect(px + 3, py + 6 + i * 3, 10, 1);
      }
    } else {
      c.fillStyle = '#3c3a34'; c.fillRect(x - 10, y - 7, 20, 13);
      c.fillStyle = '#ffcc00'; for (let i = 0; i < 5; i++) c.fillRect(x - 10 + i * 4, y - 7, 2, 2);
      c.fillStyle = '#6a6860'; c.fillRect(x + 4, y - 15, 3, 9);
      c.fillStyle = 'rgba(70,70,70,.5)'; c.fillRect(x + 3 + Math.sin(reloj) * 2, y - 19 - (reloj * 4) % 6, 4, 3);
      c.fillStyle = '#ffcc00'; c.font = 'bold 6px monospace'; c.textAlign = 'center'; c.fillText('IR', x - 1, y + 3);
      if (r.puerta) {                                  // la puerta sur, con su luz
        const px = r.puerta.x * T - r.x + x, py = r.puerta.y * T - r.y + y;
        c.fillStyle = '#3c3a34'; c.fillRect(px + 2, py + 4, 12, 12);
        c.fillStyle = '#8a6a3a'; c.fillRect(px + 4, py + 6, 8, 10);
        c.fillStyle = Math.floor(reloj * 2) % 2 ? '#7bd66b' : '#2e6b2e'; c.fillRect(px + 7, py + 2, 2, 2);
      }
    }
    c.restore();
  }

  // Logos en pixel art (datos.js → logos): un lienzo por logo, hecho una vez.
  const logos = {};
  function logo(id) {
    if (logos[id]) return logos[id];
    const Lg = window.CARAVAN && window.CARAVAN.logos && window.CARAVAN.logos[id];
    if (!Lg) return null;
    const cv = document.createElement('canvas');
    cv.width = Lg.filas[0].length; cv.height = Lg.filas.length;
    const c = cv.getContext('2d');
    Lg.filas.forEach((f, y) => [...f].forEach((ch, x) => { if (Lg.paleta[ch]) { c.fillStyle = Lg.paleta[ch]; c.fillRect(x, y, 1, 1); } }));
    return (logos[id] = cv);
  }

  // Aparcamiento de un espacio natural: zona verde, una P y el panda de WTF.
  function dibujarEspacio(c, e, x, y, reloj) {
    c.save();
    c.fillStyle = 'rgba(76,175,58,.18)'; c.beginPath(); c.arc(x, y, 30, 0, Math.PI * 2); c.fill();
    c.strokeStyle = `rgba(155,227,125,${0.5 + 0.3 * Math.sin(reloj * 3)})`; c.lineWidth = 1.5; c.setLineDash([3, 3]);
    c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#2e7d32'; c.fillRect(x - 5, y - 5, 10, 10);
    c.fillStyle = '#ffffff'; c.font = 'bold 8px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', x, y + 0.5);
    const l = logo('wtf');
    if (l) c.drawImage(l, Math.round(x + 8), Math.round(y - 30 + Math.sin(reloj * 2) * 1.5), 16, 16);
    c.restore();
  }

  // Iconos de los sitios descubiertos (pixel art 7×7, también en el mapa del menú).
  const ICONOS = {
    poligono: ['#8f8f96', '#5d5d66', '.....a.', '.....a.', 'a.a..a.', 'aaaaaaa', 'abababa', 'aaaaaaa', 'aaaaaaa'],
    parque: ['#2e7d32', '#5d3a1a', '...a...', '..aaa..', '.aaaaa.', '..aaa..', '.aaaaa.', 'aaaaaaa', '...b...'],
    mina: ['#9aa0aa', '#8a5a2b', 'aaaaa..', '.b..aa.', '..b..a.', '...b...', '....b..', '.....b.', '......b'],
    bar: ['#ffd54a', '#f2ead8', '.bbbb..', '.aaaa..', '.aaaaaa', '.aaaa.a', '.aaaaaa', '.aaaa..', '.aaaa..'],
    natura: ['#7bd66b', '#14121a', '..aaa..', '.aaaaa.', 'aabaaba', 'aaaaaaa', '.aabaa.', '..aaa..', '...a...'],
    inventrolla: ['#ffcc00', '#3c3a34', '.a.a.a.', 'aaaaaaa', 'abbbbba', 'abaaaba', 'abbbbba', 'aaaaaaa', '.a.a.a.'],
    taller: ['#f08a24', '#c9ccd6', '.bb....', 'b..b...', '.bbbb..', '...bbb.', '....bbb', '.....bb', '.......'],
    basscolgado: ['#b45a3c', '#d8d2c4', '...a...', '..aaa..', '.aaaaa.', 'aaaaaaa', '.bbbbb.', '.b.b.b.', '.bbbbb.'],
    sierralab: ['#57c7ff', '#9aa0aa', '...a...', '..a.a..', '...a...', '...b...', '..b.b..', '.b...b.', 'b.....b'],
  };
  const lienzosIcono = {};
  function icono(tipo) {
    if (lienzosIcono[tipo]) return lienzosIcono[tipo];
    const d = ICONOS[tipo];
    if (!d) return null;
    const cv = document.createElement('canvas'); cv.width = 9; cv.height = 9;
    const c = cv.getContext('2d');
    c.fillStyle = '#14121a'; c.fillRect(0, 0, 9, 9);
    d.slice(2).forEach((f, y) => [...f].forEach((ch, x) => { if (ch !== '.') { c.fillStyle = ch === 'a' ? d[0] : d[1]; c.fillRect(x + 1, y + 1, 1, 1); } }));
    return (lienzosIcono[tipo] = cv);
  }

  // Encima de la furgo: coches, patrullas, drones, nombres de pueblo, señales, sitios descubiertos y puntos.
  function dibujarEncima(c, cx, cy, W, H, dibujarCoche, dibujarDron) {
    const reloj = performance.now() / 1000;
    for (const e of M.espacios) {
      if (e.px < cx - 60 || e.px > cx + W + 60 || e.py < cy - 60 || e.py > cy + H + 60) continue;
      dibujarEspacio(c, e, e.px - cx, e.py - cy, reloj);
    }
    for (const l of M.lugares) {
      if (l.tipo === 'natura' || l.tipo === 'inventrolla' || l.tipo === 'taller' || !M.J || !M.J.tiene(`poi-${l.id}`)) continue;
      if (l.x < cx - 20 || l.x > cx + W + 20 || l.y < cy - 20 || l.y > cy + H + 20) continue;
      const ic = icono(l.tipo);
      if (ic) { c.fillStyle = '#14121a'; c.fillRect(Math.round(l.x - cx), Math.round(l.y - cy + 4), 1, 8); c.drawImage(ic, Math.round(l.x - cx - 4), Math.round(l.y - cy - 5)); }
    }
    // fauna (bajo los coches, que pasan por encima sin tocarla: los animales esquivan)
    for (const a of M.animales) {
      if (a.x < cx - 20 || a.x > cx + W + 20 || a.y < cy - 20 || a.y > cy + H + 20) continue;
      dibujarAnimal(c, a, a.x - cx - 8, a.y - cy - 10);
    }
    for (const car of M.coches) {
      if (car.x > cx - 20 && car.x < cx + W + 20 && car.y > cy - 20 && car.y < cy + H + 20) {
        dibujarCoche(car, car.x - cx, car.y - cy);
        if (car.intermitente && Math.floor(reloj * 4) % 2) {
          const ca = Math.cos(car.ang), sa = Math.sin(car.ang), lx = car.intermitente * 6;
          c.fillStyle = '#ffb02e';
          c.fillRect(Math.round(car.x - cx + 10 * ca - lx * sa) - 1, Math.round(car.y - cy + 10 * sa + lx * ca) - 1, 2, 2);
          c.fillRect(Math.round(car.x - cx - 10 * ca - lx * sa) - 1, Math.round(car.y - cy - 10 * sa + lx * ca) - 1, 2, 2);
        }
      }
    }
    for (const p of M.inaba.patrullas) if (p.x > cx - 20 && p.x < cx + W + 20 && p.y > cy - 20 && p.y < cy + H + 20) dibujarCoche(p, p.x - cx, p.y - cy);
    const b = posBill();
    if (b && b.x > cx - 20 && b.x < cx + W + 20 && b.y > cy - 20 && b.y < cy + H + 20) dibujarGrua(c, b.x - cx, b.y - cy, b.ang);
    if (dibujarDron) for (const d of M.inaba.drones) dibujarDron(d, d.x - cx, d.y - cy, true);
    c.save();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const s of M.senales) {
      const x = Math.round(s.x - cx), y = Math.round(s.y - cy - 12);
      if (x < -20 || x > W + 20 || y < -10 || y > H + 10) continue;
      c.font = 'bold 6px monospace';
      const w = Math.ceil(c.measureText(s.ref).width) + 4;
      c.fillStyle = s.tipo === 'nacional' ? '#c62828' : '#1f4fa8';
      c.fillRect(x - w / 2, y - 4, w, 8);
      c.fillStyle = '#fff'; c.fillRect(x - w / 2, y - 4, w, 1);
      c.fillText(s.ref, x, y + 0.5);
    }
    // Bruma de contaminación: en una región muy contaminada el aire se ve sucio.
    if (Eco() && M.J) {
      const yo = M.J.pos, R = Eco().region(yo.x / M.k, yo.y / M.k);
      if (R.contaminacion > 0.4) { c.fillStyle = `rgba(120,130,90,${Math.min(0.3, (R.contaminacion - 0.4) * 0.5).toFixed(2)})`; c.fillRect(0, 0, W, H); }
    }
    // Señales de desvío: «SALIDA» y el destino, con su flecha; azul (autovía), blanco (convencional), marrón (natural).
    const FONDO = { azul: ['#1f4fa8', '#ffffff'], blanco: ['#f2f2f2', '#14121a'], marron: ['#7a4a24', '#ffffff'] };
    for (const sn of M.senalesSalida) {
      const x = Math.round(sn.x - cx), y = Math.round(sn.y - cy - 16);
      if (x < -50 || x > W + 50 || y < -20 || y > H + 20) continue;
      const [fondo, tinta] = FONDO[sn.color];
      c.font = 'bold 6px monospace';
      const t = sn.texto.length > 22 ? `${sn.texto.slice(0, 21)}…` : sn.texto;
      const w = Math.ceil(Math.max(c.measureText(t).width, 30)) + 12;
      c.fillStyle = '#3a3a42'; c.fillRect(x - 1, y + 9, 2, 8);                       // poste
      c.fillStyle = '#14121a'; c.fillRect(x - w / 2 - 1, y - 9, w + 2, 18);
      c.fillStyle = fondo; c.fillRect(x - w / 2, y - 8, w, 16);
      c.fillStyle = tinta; c.fillText('SALIDA', x - 4, y - 3.5); c.fillText(t, x - 4, y + 4);
      // flecha en diagonal hacia el lado del desvío (↗ o ↖), a la derecha del texto
      const der = sn.flecha === 'derecha', ax = Math.round(x + w / 2 - 8), ay = Math.round(y - 3);
      for (let i = 0; i < 5; i++) c.fillRect(der ? ax + i : ax + 4 - i, ay + 4 - i, 1, 1);
      c.fillRect(der ? ax + 2 : ax, ay, 3, 1); c.fillRect(der ? ax + 4 : ax, ay, 1, 3);
    }
    for (const p of M.pueblos) {
      const x = Math.round(p.x - cx), y = Math.round(p.y - cy - p.r - 4);
      if (x < -60 || x > W + 60 || y < -10 || y > H + 10 || (p.pob < 12000 && !p.capital)) continue;
      c.font = p.capital ? 'bold 8px monospace' : '7px monospace';
      c.lineWidth = 3; c.strokeStyle = '#14121a'; c.strokeText(p.nombre, x, y);
      c.fillStyle = p.capital ? '#ffd54a' : '#f2ead8'; c.fillText(p.nombre, x, y);
    }
    // puntos que suben (roces, derrapes) y el combo arriba
    const P = M.puntos;
    c.font = 'bold 7px monospace';
    for (const p of P.popups) {
      const a = Math.min(1, (1 - p.t / p.vida) * (p.sigue ? 3 : 1));
      c.globalAlpha = a;
      c.lineWidth = 3; c.strokeStyle = '#14121a'; c.strokeText(p.texto, Math.round(p.x - cx), Math.round(p.y - cy));
      c.fillStyle = p.color; c.fillText(p.texto, Math.round(p.x - cx), Math.round(p.y - cy));
    }
    c.globalAlpha = 1;
    if ((P.comboT > 0 && P.mult > 1) || (P.derrape && P.derrape.t > 0.4)) {
      const txt = P.derrape ? `DERRAPE ${Math.round(P.derrape.pts)}${P.mult > 1 ? `  x${P.mult}` : ''}` : `COMBO x${P.mult}  ·  ${P.total.toLocaleString('es-ES')}`;
      c.font = 'bold 8px monospace';
      c.lineWidth = 3; c.strokeStyle = '#14121a'; c.strokeText(txt, W / 2, 26);
      c.fillStyle = P.derrape ? '#7bd66b' : '#ffd54a'; c.fillText(txt, W / 2, 26);
      if (P.comboT > 0) { c.fillStyle = '#14121a'; c.fillRect(W / 2 - 25, 32, 50, 3); c.fillStyle = '#ffd54a'; c.fillRect(W / 2 - 24, 33, Math.round(48 * P.comboT / 4), 1); }
    }
    c.restore();
  }

  function dibujarGrua(c, x, y, ang) {
    c.save(); c.translate(Math.round(x), Math.round(y)); c.rotate(ang);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-14, -6, 30, 14);
    c.fillStyle = '#f08a24'; c.fillRect(4, -7, 11, 14);
    c.fillStyle = '#2fb6e6'; c.fillRect(11, -5, 3, 10);
    c.fillStyle = '#d8d2c4'; c.fillRect(-15, -6, 19, 12);
    c.fillStyle = '#3c3a40'; c.fillRect(-15, -1, 19, 2);
    c.fillStyle = Math.floor(performance.now() / 250) % 2 ? '#ffb02e' : '#ff6b00'; c.fillRect(6, -2, 3, 4);
    c.restore();
  }

  // ------------------------------------------------------------------ minimapa

  function preRenderMinimapa(m, provincias) {
    const esc = 1 / (MM * m.k);                      // px del minimapa por px del mundo
    const W = Math.ceil(m.cols * T * esc), H = Math.ceil(m.filas * T * esc);
    const lienzo = document.createElement('canvas');
    lienzo.width = W; lienzo.height = H;
    const c = lienzo.getContext('2d');
    c.fillStyle = '#2d3a2a'; c.fillRect(0, 0, W, H);
    const camino = (pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x * esc, y * esc) : c.moveTo(x * esc, y * esc))); };
    c.fillStyle = '#3c4a36';
    for (const p of provincias) for (const a of p.anillos) { camino(a); c.closePath(); c.fill(); }
    c.strokeStyle = 'rgba(242,234,216,.28)'; c.lineWidth = 1; c.setLineDash([3, 3]);
    for (const p of provincias) for (const a of p.anillos) { camino(a); c.closePath(); c.stroke(); }
    c.setLineDash([]);
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = '#4f8fd0';
    for (const r of m.rios) { c.lineWidth = r.grande ? 2.2 : 1; camino(r.pts); c.stroke(); }
    c.fillStyle = 'rgba(200,190,170,.5)';
    for (const p of m.pueblos) { c.beginPath(); c.arc(p.x * esc, p.y * esc, Math.max(1.2, p.r * esc), 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = '#e8e2d0'; c.lineWidth = 1.4;
    for (const v of m.carreteras.filter((v) => v.tipo === 'nacional')) { camino(v.pts); c.stroke(); }
    c.strokeStyle = '#1b1a1f'; c.lineWidth = 4.2;
    for (const v of m.carreteras.filter((v) => v.tipo !== 'nacional')) { camino(v.pts); c.stroke(); }
    c.strokeStyle = '#ffb02e'; c.lineWidth = 2.6;
    for (const v of m.carreteras.filter((v) => v.tipo !== 'nacional')) { camino(v.pts); c.stroke(); }
    for (const p of m.pueblos.filter((q) => q.capital)) {
      c.fillStyle = '#14121a'; c.beginPath(); c.arc(p.x * esc, p.y * esc, 3.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffd54a'; c.beginPath(); c.arc(p.x * esc, p.y * esc, 2.2, 0, Math.PI * 2); c.fill();
    }
    return { lienzo, esc };
  }

  // ------------------------------------------------------------------ destino: cómo llegar por carretera
  // Las carreteras como grafo: sus vértices, unidos en orden y, donde dos vías se cruzan o se tocan, unidas entre sí.
  // Al poner un destino, Dijkstra desde él (una vez): cada vértice sabe por dónde se sigue hacia allí y cuánto falta.
  const LLEGADA = 60;                        // px del mundo: a menos de 2 km del destino, has llegado
  function grafo() {
    if (M.grafo) return M.grafo;
    const TOCA = 560 * M.k, PUENTE = 3000 * M.k;  // se tocan a menos de 560 m; puentes de hasta 3 km
    const xs = [], ys = [], via = [], ady = [];
    const nodo = (x, y, ci) => { xs.push(x); ys.push(y); via.push(ci); ady.push([]); return xs.length - 1; };
    const unir = (a, b, w) => { ady[a].push(b, w); ady[b].push(a, w); };
    const segs = [];
    M.carreteras.forEach((c, ci) => {
      let ant = -1;
      c.pts.forEach(([x, y], i) => {
        const n = nodo(x, y, ci);
        if (ant >= 0) { unir(ant, n, Math.hypot(x - xs[ant], y - ys[ant])); segs.push([ant, n, ci]); }
        ant = n;
      });
    });
    // cruces: segmentos de vías distintas que se cortan o se tocan (rejilla para no comparar todos con todos)
    const CEL = 96, celdas = new Map();
    segs.forEach((sg, k) => {
      const [a, b] = sg;
      const x0 = Math.floor((Math.min(xs[a], xs[b]) - TOCA) / CEL), x1 = Math.floor((Math.max(xs[a], xs[b]) + TOCA) / CEL);
      const y0 = Math.floor((Math.min(ys[a], ys[b]) - TOCA) / CEL), y1 = Math.floor((Math.max(ys[a], ys[b]) + TOCA) / CEL);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const key = cx * 100003 + cy;
        if (!celdas.has(key)) celdas.set(key, []);
        celdas.get(key).push(k);
      }
    });
    const hechos = new Set();
    const cerca = (px, py, a, b) => {            // punto más cercano del segmento ab a (px, py)
      const dx = xs[b] - xs[a], dy = ys[b] - ys[a], l2 = dx * dx + dy * dy || 1;
      const t = lim(((px - xs[a]) * dx + (py - ys[a]) * dy) / l2, 0, 1);
      return [xs[a] + dx * t, ys[a] + dy * t];
    };
    for (const lista of celdas.values()) {
      for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
        const A = segs[lista[i]], B = segs[lista[j]];
        if (A[2] === B[2]) continue;
        const clave = lista[i] < lista[j] ? `${lista[i]},${lista[j]}` : `${lista[j]},${lista[i]}`;
        if (hechos.has(clave)) continue;
        hechos.add(clave);
        // ¿se cortan? si no, ¿algún extremo toca el otro segmento?
        const [a1, a2] = A, [b1, b2] = B;
        const d1x = xs[a2] - xs[a1], d1y = ys[a2] - ys[a1], d2x = xs[b2] - xs[b1], d2y = ys[b2] - ys[b1];
        const den = d1x * d2y - d1y * d2x;
        let P = null;
        if (Math.abs(den) > 1e-9) {
          const t = ((xs[b1] - xs[a1]) * d2y - (ys[b1] - ys[a1]) * d2x) / den, u = ((xs[b1] - xs[a1]) * d1y - (ys[b1] - ys[a1]) * d1x) / den;
          if (t >= 0 && t <= 1 && u >= 0 && u <= 1) P = [xs[a1] + d1x * t, ys[a1] + d1y * t];
        }
        if (!P) {
          for (const [n, o1, o2] of [[a1, b1, b2], [a2, b1, b2], [b1, a1, a2], [b2, a1, a2]]) {
            const q = cerca(xs[n], ys[n], o1, o2);
            if (Math.hypot(q[0] - xs[n], q[1] - ys[n]) < TOCA) { P = q; break; }
          }
        }
        if (!P) continue;
        const pa = Math.hypot(xs[a1] - P[0], ys[a1] - P[1]) < Math.hypot(xs[a2] - P[0], ys[a2] - P[1]) ? a1 : a2;
        const pb = Math.hypot(xs[b1] - P[0], ys[b1] - P[1]) < Math.hypot(xs[b2] - P[0], ys[b2] - P[1]) ? b1 : b2;
        unir(pa, pb, Math.hypot(xs[pa] - P[0], ys[pa] - P[1]) + Math.hypot(xs[pb] - P[0], ys[pb] - P[1]));
      }
    }
    // puentes: OSM corta algunas vías en tramos (o en el borde de la caja); el final de cada una se une al vértice
    // de otra vía más cercano, si está a menos de 3 km
    const celN = new Map(), cel = (x, y) => Math.floor(x / PUENTE) * 100003 + Math.floor(y / PUENTE);
    for (let i = 0; i < xs.length; i++) { const key = cel(xs[i], ys[i]); if (!celN.has(key)) celN.set(key, []); celN.get(key).push(i); }
    let ini = 0;
    for (const c of M.carreteras) {
      for (const e of [ini, ini + c.pts.length - 1]) {
        let mejor = -1, dm = PUENTE;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          for (const j of celN.get(cel(xs[e] + dx * PUENTE, ys[e] + dy * PUENTE)) || []) {
            if (via[j] === via[e]) continue;
            const d = Math.hypot(xs[j] - xs[e], ys[j] - ys[e]);
            if (d < dm) { dm = d; mejor = j; }
          }
        }
        if (mejor >= 0) unir(e, mejor, dm);
      }
      ini += c.pts.length;
    }
    M.grafo = { xs, ys, via, ady, n: xs.length };
    return M.grafo;
  }
  function nodoCercano(x, y) {
    const G = grafo();
    let mejor = -1, dm = Infinity;
    for (let i = 0; i < G.n; i++) { const d = (G.xs[i] - x) ** 2 + (G.ys[i] - y) ** 2; if (d < dm) { dm = d; mejor = i; } }
    return { i: mejor, d: Math.sqrt(dm) };
  }
  // Dijkstra con un montículo binario: distancia de cada vértice al destino y el siguiente vértice hacia él.
  function calcularRuta() {
    const G = grafo(), D0 = M.destino, fin = nodoCercano(D0.x, D0.y);
    const dist = new Float64Array(G.n).fill(Infinity), sig = new Int32Array(G.n).fill(-1);
    const heap = [];
    const push = (d, i) => { heap.push([d, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } }
      return top;
    };
    dist[fin.i] = 0; push(0, fin.i);
    while (heap.length) {
      const [d, i] = pop();
      if (d > dist[i]) continue;
      const a = G.ady[i];
      for (let k = 0; k < a.length; k += 2) {
        const j = a[k], nd = d + a[k + 1];
        if (nd < dist[j]) { dist[j] = nd; sig[j] = i; push(nd, j); }
      }
    }
    M.ruta = { dist, sig, fin: fin.i, finD: fin.d };
  }
  function ponerDestino(p, callado) {
    if (!M || !p) return;
    M.destino = { x: p.x, y: p.y, nombre: p.nombre, tipo: p.tipo || 'marca', id: p.id || null, r: p.r || 0 };
    calcularRuta();
    M.rutaVista = null;
    if (!callado && M.J) M.J.rotulo(`📍 Destino: ${p.nombre}. El minimapa marca el camino.`, 2600);
  }
  function quitarDestino() { if (M) { M.destino = null; M.ruta = null; M.rutaVista = null; } }
  // El camino desde (x, y): puntos por carretera hasta el destino, km que faltan y por qué vía se sigue.
  function rutaDesde(x, y) {
    if (!M || !M.destino || !M.ruta) return null;
    const G = grafo(), R = M.ruta, D0 = M.destino, ini = nodoCercano(x, y);
    const recto = Math.hypot(D0.x - x, D0.y - y);
    if (!isFinite(R.dist[ini.i]) || ini.d + R.finD > recto) {             // campo a través sale más a cuenta
      return { pts: [[x, y], [D0.x, D0.y]], km: recto / M.k / 1000, via: null, recto: true };
    }
    // las vías por las que pasa, en orden y con lo que se va por cada una (los ramales y tramos de menos de 3 km no cuentan)
    const pts = [[x, y]], tramos = [];
    let i = ini.i, guarda = 0;
    while (i >= 0 && guarda++ < 20000) {
      const ant = pts[pts.length - 1];
      pts.push([G.xs[i], G.ys[i]]);
      const c = M.carreteras[G.via[i]];
      if (c && !c.ramal && c.ref) {
        const d = Math.hypot(G.xs[i] - ant[0], G.ys[i] - ant[1]), u = tramos[tramos.length - 1];
        if (u && u.ref === c.ref) u.d += d; else tramos.push({ ref: c.ref, d });
      }
      if (i === R.fin) break;
      i = R.sig[i];
    }
    pts.push([D0.x, D0.y]);
    const vias = [];
    for (const t of tramos) if (t.d > 3000 * M.k && vias[vias.length - 1] !== t.ref) vias.push(t.ref);
    const via = vias.length ? vias.slice(0, 3).join(' → ') + (vias.length > 3 ? ' …' : '') : (tramos[0] && tramos[0].ref) || null;
    return { pts, km: (ini.d + R.dist[ini.i] + R.finD) / M.k / 1000, via, vias, recto: false };
  }
  // Marcas a mano (desde el mapa grande): hasta 8; la más vieja se va.
  function marcar(x, y) {
    const n = (M.marcas.reduce((m, q) => Math.max(m, q.n || 0), 0)) + 1;
    const m = { id: `marca-${n}`, n, nombre: `Marca ${n}`, x: Math.round(x), y: Math.round(y), tipo: 'marca' };
    M.marcas.push(m);
    if (M.marcas.length > 8) M.marcas.shift();
    return m;
  }
  function borrarMarca(id) {
    M.marcas = M.marcas.filter((q) => q.id !== id);
    if (M.destino && M.destino.id === id) quitarDestino();
  }

  let mmVisible = false, mmFrame = 0;
  function minimapa(ver, f, reloj) {
    const caja = document.getElementById('minimapa');
    if (!caja) return;
    if (ver !== mmVisible) { mmVisible = ver; caja.classList.toggle('visible', ver); }
    if (!ver || !M || (mmFrame++ % 2)) return;
    const lienzo = document.getElementById('minimapa-lienzo'), c = lienzo.getContext('2d');
    const S = lienzo.width, R = S / 2, zoom = S / 150;        // el lienzo es el doble de su tamaño en pantalla
    const { lienzo: base, esc } = M.mini;
    const mx = f.x * esc, my = f.y * esc;
    const aMini = (x, y) => [R + (x * esc - mx) * zoom, R + (y * esc - my) * zoom];
    const alBorde = (x, y) => { const d = Math.hypot(x - R, y - R), l = R - 12; return d > l ? [R + (x - R) / d * l, R + (y - R) / d * l, true] : [x, y, false]; };
    c.save();
    c.fillStyle = '#1d2419'; c.fillRect(0, 0, S, S);
    c.imageSmoothingEnabled = true;
    const vista = S / zoom;
    c.drawImage(base, mx - vista / 2, my - vista / 2, vista, vista, 0, 0, S, S);
    // el camino hasta el destino: línea magenta por las carreteras (se recalcula unas veces por segundo)
    if (M.destino) {
      if (!M.rutaVista || mmFrame % 16 === 1) M.rutaVista = rutaDesde(f.x, f.y);
      const rv = M.rutaVista;
      if (rv) {
        c.save(); c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.clip();
        c.lineJoin = 'round'; c.lineCap = 'round';
        for (const [ancho, color] of [[9, '#14121a'], [5, '#ff3df0']]) {
          c.strokeStyle = color; c.lineWidth = ancho; c.setLineDash(rv.recto ? [8, 6] : []);
          c.beginPath();
          rv.pts.forEach(([x, y], i) => { const [px, py] = aMini(x, y); if (i) c.lineTo(px, py); else c.moveTo(px, py); });
          c.stroke();
        }
        c.setLineDash([]); c.restore();
      }
    }
    // gasolineras: una G pequeña
    for (const gs of M.gasolineras) {
      const [x, y] = aMini(gs.x, gs.y);
      if (Math.hypot(x - R, y - R) > R - 8) continue;
      c.fillStyle = '#14121a'; c.fillRect(x - 5, y - 5, 10, 10);
      c.fillStyle = '#e8e2d0'; c.fillRect(x - 4, y - 4, 8, 8);
      c.fillStyle = '#c62828'; c.font = 'bold 8px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('G', x, y + 0.5);
    }
    // sitios descubiertos
    for (const l of M.lugares) {
      if (l.tipo === 'natura' || l.tipo === 'inventrolla' || l.tipo === 'taller' || !M.J || !M.J.tiene(`poi-${l.id}`)) continue;
      const [x, y] = aMini(l.x, l.y);
      if (Math.hypot(x - R, y - R) > R - 10) continue;
      const ic = icono(l.tipo);
      if (ic) { c.imageSmoothingEnabled = false; c.drawImage(ic, x - 9, y - 9, 18, 18); c.imageSmoothingEnabled = true; }
    }
    // recintos: la IMT en rojo (late), InventRolla en amarillo; si quedan fuera, una flecha en el borde
    for (const r of M.recintos) {
      let [x, y] = aMini(r.x, r.y), fuera;
      [x, y, fuera] = alBorde(x, y);
      const col = r.tipo === 'imt' ? '#ff4d3d' : r.tipo === 'taller' ? '#f08a24' : '#ffcc00';
      if (r.tipo === 'imt' && !fuera) {
        c.strokeStyle = `rgba(255,77,61,${0.6 - (reloj % 1) * 0.6})`; c.lineWidth = 3;
        c.beginPath(); c.arc(x, y, 6 + (reloj % 1) * 14, 0, Math.PI * 2); c.stroke();
      }
      c.fillStyle = '#14121a'; c.fillRect(x - 6, y - 6, 12, 12);
      c.fillStyle = col; c.fillRect(x - 4.5, y - 4.5, 9, 9);
      c.fillStyle = '#14121a'; c.font = 'bold 8px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(r.tipo === 'imt' ? 'I' : r.tipo === 'taller' ? 'B' : 'R', x, y + 0.5);
    }
    // espacios naturales con WTF: un punto verde (solo los que caen dentro del minimapa)
    for (const e of M.espacios) {
      const [x, y] = aMini(e.px, e.py);
      if (Math.hypot(x - R, y - R) > R - 10) continue;
      c.fillStyle = '#14121a'; c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#7bd66b'; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#14121a'; c.font = 'bold 7px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('W', x, y + 0.5);
    }
    // casa: Badajoz, siempre a la vista (en el borde si está lejos)
    const casa = M.pueblos.find((p) => p.nombre === (M.cfg.casa || 'Badajoz'));
    if (casa) {
      const [x, y] = alBorde(...aMini(casa.x, casa.y));
      c.fillStyle = '#14121a'; c.beginPath(); c.arc(x, y, 8, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#9be37d'; c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + 6, y); c.lineTo(x + 4, y); c.lineTo(x + 4, y + 5);
      c.lineTo(x - 4, y + 5); c.lineTo(x - 4, y); c.lineTo(x - 6, y); c.closePath(); c.fill();
    }
    // la furgo, si vas a pie o en bici
    if (M.J && M.J.modo !== 'furgo' && M.J.furgoEnMundo) {
      const [x, y] = alBorde(...aMini(M.J.furgo.x, M.J.furgo.y));
      c.fillStyle = '#14121a'; c.fillRect(x - 7, y - 5, 14, 10);
      c.fillStyle = '#d8312a'; c.fillRect(x - 6, y - 4, 12, 8);
      c.fillStyle = '#fff'; c.font = 'bold 7px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('F', x, y + 0.5);
    }
    // la grúa de Bill, con su camino hasta la gasolinera
    const b = posBill();
    if (b) {
      const [gx, gy] = aMini(M.bill.gs.x, M.bill.gs.y), [x0, y0] = aMini(b.x, b.y);
      c.strokeStyle = 'rgba(240,138,36,.7)'; c.lineWidth = 2; c.setLineDash([4, 4]);
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(gx, gy); c.stroke(); c.setLineDash([]);
      const [x, y] = alBorde(x0, y0);
      c.fillStyle = '#14121a'; c.fillRect(x - 7, y - 7, 14, 14);
      c.fillStyle = '#f08a24'; c.fillRect(x - 6, y - 6, 12, 12);
      c.fillStyle = '#14121a'; c.font = 'bold 8px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('B', x, y + 0.5);
    }
    // INABA: patrullas (rojo y azul) y drones
    for (const p of M.inaba.patrullas) {
      const [x, y] = alBorde(...aMini(p.x, p.y));
      c.fillStyle = Math.floor(reloj * 6) % 2 ? '#e53935' : '#2f8fd8'; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill();
    }
    for (const d of M.inaba.drones) {
      const [x, y] = aMini(d.x, d.y);
      c.fillStyle = '#c9ccd6'; c.fillRect(x - 2, y - 2, 4, 4);
    }
    // marcas a mano y el destino (en el borde si queda lejos, como una chincheta)
    for (const m of M.marcas) {
      if (M.destino && M.destino.id === m.id) continue;
      const [x, y] = aMini(m.x, m.y);
      if (Math.hypot(x - R, y - R) > R - 10) continue;
      c.fillStyle = '#14121a'; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#b48cff'; c.beginPath(); c.arc(x, y, 3.5, 0, Math.PI * 2); c.fill();
    }
    if (M.destino) {
      const [x, y] = alBorde(...aMini(M.destino.x, M.destino.y));
      const lat = 1 + 0.15 * Math.sin(reloj * 6);
      c.save(); c.translate(x, y); c.scale(lat, lat);
      c.fillStyle = '#14121a'; c.beginPath(); c.arc(0, -6, 8, 0, Math.PI * 2); c.moveTo(-6, -2); c.lineTo(0, 8); c.lineTo(6, -2); c.fill();
      c.fillStyle = '#ff3df0'; c.beginPath(); c.arc(0, -6, 6, 0, Math.PI * 2); c.moveTo(-4.5, -3); c.lineTo(0, 6); c.lineTo(4.5, -3); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -6, 2.2, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    // tú: flecha blanca hacia donde miras, con un barrido de radar
    c.strokeStyle = 'rgba(155,227,125,.35)'; c.lineWidth = 2;
    c.beginPath(); c.arc(R, R, (reloj * 60) % R, 0, Math.PI * 2); c.stroke();
    c.translate(R, R); c.rotate(f.ang);
    c.fillStyle = '#14121a';
    c.beginPath(); c.moveTo(13, 0); c.lineTo(-9, -9); c.lineTo(-4, 0); c.lineTo(-9, 9); c.closePath(); c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.moveTo(10, 0); c.lineTo(-6, -6); c.lineTo(-2, 0); c.lineTo(-6, 6); c.closePath(); c.fill();
    c.restore();
    // etiqueta: carretera (con sus carriles) y pueblo
    M.viaT -= 1;
    if (M.viaT <= 0) {
      M.viaT = 12;
      const v = viaCercana(f);
      const p = M.dentroDe;
      const texto = p ? p.nombre : v ? `${v.via.ref}${v.via.nombre ? ` · ${v.via.nombre}` : ''} · ${v.n}+${v.n}` : 'Campo a través';
      const et = document.getElementById('minimapa-via');
      if (et.textContent !== texto) et.textContent = texto;
      et.className = `minimapa-via ${p ? 'pueblo' : v ? v.via.tipo : 'campo'}`;
      // el destino: nombre, km que faltan y por dónde
      const ed = document.getElementById('minimapa-destino'), rv = M.rutaVista;
      const td = M.destino && rv ? `📍 ${rv.km < 10 ? rv.km.toFixed(1).replace('.', ',') : Math.round(rv.km)} km${rv.recto ? ' · campo a través' : rv.via ? ` · ${rv.via}` : ''} · ${M.destino.nombre}` : '';
      if (ed && ed.textContent !== td) ed.textContent = td;
    }
  }

  function viaCercana(f) {
    const v = M.masCercana(f.x, f.y, 60);
    if (!v) return null;
    const via = M.carreteras[v.c];
    return v.d < semiAncho(via, v.j) + 2 ? { via, n: via.n[v.j] } : null;
  }

  return {
    preparar,
    get listo() { return !!M; },
    salidaDe,
    actualizar,
    interactuar,
    dibujarSuelo,
    dibujarEncima,
    minimapa,
    salir() { if (M) { M.coches = []; M.animales = []; M.dentroDe = null; M.inaba.patrullas = []; M.inaba.drones = []; M.puntos.derrape = null; } },
    guardar,
    cargar,
    analizar,
    vistoEn: (x, y) => (M ? vistoEn(x, y) : true),
    get basuraRecogida() { return M ? M.recogida.size : 0; },
    recogerDesdeFurgo, centro, dibujarAnimal, informeRegion, sitioDe, nombreZona, animalEn, animalBajoFurgo, asustar,
    animales: () => (M ? M.animales : []),        // para las pruebas
    get metrosPorPixel() { return M ? 1 / M.k : 0; },
    get mapasExtra() { return M ? M.extra : {}; },
    logo,
    icono,
    geo,
    textoLugar,
    CLASE,
    // destino y marcas (mapa grande y minimapa)
    get destino() { return M ? M.destino : null; },
    ponerDestino: (p) => ponerDestino(p),
    quitarDestino: () => quitarDestino(),
    get marcas() { return M ? M.marcas : []; },
    marcar: (x, y) => marcar(x, y),
    borrarMarca: (id) => borrarMarca(id),
    rutaDesde: (x, y) => rutaDesde(x, y),
    get bill() { return M && M.bill ? { ...posBill(), gs: M.bill.gs, queda: M.bill.queda } : null; },
    get puntos() { return M ? { total: M.puntos.total, record: M.puntos.record, mult: M.puntos.mult } : null; },
    get datos() { return M; },
  };
})();
