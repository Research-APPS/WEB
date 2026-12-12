// CAR(A)VAN · reloj del juego, el Sol y la Luna.
// Un segundo de juego es un minuto (lo normal en los sandbox). La fecha de una partida nueva es la de hoy, a las 10:00
// (hora peninsular). El Sol y la Luna se calculan de verdad para la fecha y el sitio donde estás, con las fórmulas de
// baja precisión de Jean Meeus (Astronomical Algorithms, cap. 25 y 47 abreviado; las mismas que el Astronomical
// Almanac da para la Luna): del orden de 0,01° el Sol y unas décimas de grado la Luna. De sobra para mirar al cielo;
// no para navegar.
window.CaravanCielo = (() => {
  'use strict';
  const RAD = Math.PI / 180, DIA = 86400000;
  let t = null;                  // hora del juego (ms UTC)
  let ritmo = 1;                 // minutos de juego por segundo real
  let ultimoHud = '';

  const sin = (g) => Math.sin(g * RAD), cos = (g) => Math.cos(g * RAD);
  const norm = (g) => ((g % 360) + 360) % 360;

  // ------------------------------------------------------------------ hora peninsular (CET / CEST)

  // Horario de verano en la UE: del último domingo de marzo a las 01:00 UTC al último domingo de octubre a las 01:00 UTC.
  function ultimoDomingo(año, mes) {   // mes 0-11, 01:00 UTC
    const d = new Date(Date.UTC(año, mes + 1, 0, 1));
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getTime();
  }
  function desfase(ms) {
    const año = new Date(ms).getUTCFullYear();
    return ms >= ultimoDomingo(año, 2) && ms < ultimoDomingo(año, 9) ? 2 : 1;
  }
  // Partes de la hora local: { año, mes, dia, h, min, semana, zona }
  function local(ms = t) {
    const z = desfase(ms), d = new Date(ms + z * 3600000);
    return { año: d.getUTCFullYear(), mes: d.getUTCMonth(), dia: d.getUTCDate(), h: d.getUTCHours(), min: d.getUTCMinutes(),
      semana: d.getUTCDay(), zona: z === 2 ? 'CEST' : 'CET' };
  }
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const dos = (n) => String(n).padStart(2, '0');
  const hora = (ms = t) => { const l = local(ms); return `${dos(l.h)}:${dos(l.min)}`; };
  const fecha = (ms = t) => { const l = local(ms); return `${DIAS[l.semana]} ${l.dia} de ${MESES[l.mes]} de ${l.año}`; };

  // ------------------------------------------------------------------ astronomía

  const diasJ2000 = (ms) => ms / DIA + 2440587.5 - 2451545.0;

  // Coordenadas eclípticas aparentes del Sol (grados) y oblicuidad.
  function solEcliptica(n) {
    const L = norm(280.460 + 0.9856474 * n), g = norm(357.528 + 0.9856003 * n);
    return { lon: norm(L + 1.915 * sin(g) + 0.020 * sin(2 * g)), lat: 0, eps: 23.439 - 0.0000004 * n, dist: 1.00014 - 0.01671 * cos(g) - 0.00014 * cos(2 * g) };
  }
  // Luna: los términos mayores de la teoría ELP (los del Astronomical Almanac de baja precisión).
  function lunaEcliptica(n) {
    const Lp = 218.316 + 13.176396 * n, Mp = 134.963 + 13.064993 * n, F = 93.272 + 13.229350 * n;
    const Dm = 297.850 + 12.190749 * n, Ms = 357.529 + 0.98560028 * n;
    const lon = Lp + 6.289 * sin(Mp) + 1.274 * sin(2 * Dm - Mp) + 0.658 * sin(2 * Dm) + 0.214 * sin(2 * Mp)
      - 0.186 * sin(Ms) - 0.114 * sin(2 * F);
    const lat = 5.128 * sin(F) + 0.281 * sin(Mp + F) + 0.278 * sin(Mp - F) + 0.173 * sin(2 * Dm - F);
    const km = 385001 - 20905 * cos(Mp) - 3699 * cos(2 * Dm - Mp) - 2956 * cos(2 * Dm);
    return { lon: norm(lon), lat, km, eps: 23.439 - 0.0000004 * n };
  }
  function ecuatorial({ lon, lat, eps }) {
    const ra = Math.atan2(sin(lon) * cos(eps) - Math.tan(lat * RAD) * sin(eps), cos(lon)) / RAD;
    const dec = Math.asin(sin(lat) * cos(eps) + cos(lat) * sin(eps) * sin(lon)) / RAD;
    return { ra: norm(ra), dec };
  }
  // Altura y acimut (desde el norte, hacia el este) para un observador en lat, lng (grados).
  function horizontal(ms, { ra, dec }, lat, lng) {
    const n = diasJ2000(ms);
    const gmst = norm(280.46061837 + 360.98564736629 * n);
    const H = norm(gmst + lng - ra);
    const alt = Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H)) / RAD;
    const az = norm(Math.atan2(-cos(dec) * sin(H), sin(dec) * cos(lat) - cos(dec) * cos(H) * sin(lat)) / RAD);
    return { alt, az };
  }
  // Refracción atmosférica (Bennett), en grados, para alturas aparentes cerca del horizonte.
  const refraccion = (h) => (h < -1.5 ? 0 : 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * RAD) / 60);

  function sol(ms, lat, lng) {
    const e = solEcliptica(diasJ2000(ms)), q = ecuatorial(e), h = horizontal(ms, q, lat, lng);
    return { ...h, alt: h.alt + refraccion(h.alt), altGeo: h.alt, lon: e.lon, dec: q.dec, ra: q.ra };
  }
  function luna(ms, lat, lng) {
    const n = diasJ2000(ms), e = lunaEcliptica(n), q = ecuatorial(e), h = horizontal(ms, q, lat, lng);
    const paralaje = Math.asin(6378.14 / e.km) / RAD;           // la Luna está cerca: desde la superficie se ve más baja
    const altTopo = h.alt - paralaje * cos(h.alt);
    const s = solEcliptica(n);
    const elong = Math.acos(cos(e.lat) * cos(e.lon - s.lon)) / RAD;            // separación Sol-Luna
    // ángulo de fase (Sol-Luna-Tierra) con las distancias, e iluminación
    const R = s.dist * 149597870.7, i = Math.atan2(R * sin(elong), e.km - R * cos(elong)) / RAD;
    const ilum = (1 + cos(i)) / 2;
    const creciente = norm(e.lon - s.lon) < 180;
    return { alt: altTopo + refraccion(altTopo), az: h.az, altGeo: h.alt, km: e.km, ilum, fase: i, creciente, elong, lon: e.lon, dec: q.dec, ra: q.ra };
  }
  function nombreFase(l) {
    const p = l.ilum, c = l.creciente;
    if (p < 0.03) return 'luna nueva';
    if (p > 0.97) return 'luna llena';
    if (Math.abs(p - 0.5) < 0.04) return c ? 'cuarto creciente' : 'cuarto menguante';
    return p < 0.5 ? (c ? 'creciente' : 'menguante') : (c ? 'gibosa creciente' : 'gibosa menguante');
  }

  // Salida y puesta del día local (hora en que la altura cruza h0), muestreando cada 10 minutos e interpolando.
  function salidaPuesta(cual, ms, lat, lng) {
    const l = local(ms), z = desfase(ms);
    const ini = Date.UTC(l.año, l.mes, l.dia) - z * 3600000, h0 = cual === 'sol' ? -0.833 : 0.125;
    // h0: -0,833° para el borde del Sol con la refracción; +0,125° para la Luna (refracción, radio y paralaje; Meeus 15)
    const f = (x) => (cual === 'sol' ? sol(x, lat, lng).altGeo : luna(x, lat, lng).altGeo) - h0;
    let antes = f(ini), sale = null, pone = null;
    for (let m = 10; m <= 1440; m += 10) {
      const x = ini + m * 60000, ahora = f(x);
      if (antes < 0 && ahora >= 0 && sale === null) sale = x - 600000 * ahora / (ahora - antes);
      if (antes >= 0 && ahora < 0 && pone === null) pone = x - 600000 * ahora / (ahora - antes);
      antes = ahora;
    }
    return { sale, pone };
  }

  // Próximas fases principales (nueva, cuarto, llena…) desde ms: cuando la diferencia de longitudes cruza 0/90/180/270.
  function proximasFases(ms, dias = 30) {
    const out = [], dif = (x) => { const n = diasJ2000(x); return norm(lunaEcliptica(n).lon - solEcliptica(n).lon); };
    const nombres = { 0: 'luna nueva', 90: 'cuarto creciente', 180: 'luna llena', 270: 'cuarto menguante' };
    let x0 = ms, d0 = dif(x0);
    for (let x = ms + 3600000; x <= ms + dias * DIA; x += 3600000) {
      const d1 = dif(x);
      for (const objetivo of [0, 90, 180, 270]) {
        const a = norm(d0 - objetivo + 180) - 180, b = norm(d1 - objetivo + 180) - 180;
        if (a < 0 && b >= 0 && Math.abs(b - a) < 30) out.push({ ms: x0 + (x - x0) * (-a / (b - a)), nombre: nombres[objetivo] });
      }
      x0 = x; d0 = d1;
    }
    return out;
  }

  // ------------------------------------------------------------------ reloj del juego

  function nuevo() {
    const ahora = Date.now(), l = local(ahora);
    t = Date.UTC(l.año, l.mes, l.dia, 10) - desfase(ahora) * 3600000;   // hoy, 10:00 hora peninsular
  }
  function avanzar(dt) {
    if (t === null) nuevo();
    t += dt * ritmo * 60000;
    pintarHud();
  }
  function pintarHud() {
    const el = document.getElementById('hora');
    if (!el) return;
    const txt = hora();
    if (txt !== ultimoHud) { el.textContent = `🕑 ${txt}`; ultimoHud = txt; }
  }

  // ------------------------------------------------------------------ noche sobre el mapa

  let capa = null;
  function noche(c, W, H, luces, geo) {
    if (!geo || t === null) return;
    const s = sol(t, geo.lat, geo.lng);
    let oscuro = 0, calido = 0;
    if (s.alt < 10) calido = Math.max(0, Math.min(1, (10 - s.alt) / 10)) * (s.alt > -8 ? 1 : 0);
    if (s.alt < 0) oscuro = Math.min(0.62, (-s.alt / 12) * 0.62);
    if (oscuro > 0.05) {
      const l = luna(t, geo.lat, geo.lng);
      if (l.alt > 0) oscuro *= 1 - 0.25 * l.ilum;             // con luna llena se ve algo más
    }
    if (calido > 0 && oscuro < 0.3) { c.fillStyle = `rgba(255,140,60,${0.12 * calido})`; c.fillRect(0, 0, W, H); }
    if (oscuro <= 0.02) return;
    if (!capa) { capa = document.createElement('canvas'); capa.width = W; capa.height = H; }
    const k = capa.getContext('2d');
    k.globalCompositeOperation = 'source-over';
    k.clearRect(0, 0, W, H);
    k.fillStyle = `rgba(8,12,40,${oscuro})`; k.fillRect(0, 0, W, H);
    k.globalCompositeOperation = 'destination-out';
    for (const l of luces) {
      if (l.x < -100 || l.x > W + 100 || l.y < -100 || l.y > H + 100) continue;
      if (l.faros) {
        const largo = l.corto ? 40 : 90, abre = 0.42;
        const g = k.createRadialGradient(l.x, l.y, 4, l.x, l.y, largo);
        g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        k.fillStyle = g;
        k.beginPath(); k.moveTo(l.x, l.y);
        k.arc(l.x, l.y, largo, l.ang - abre, l.ang + abre); k.closePath(); k.fill();
      } else {
        const g = k.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r);
        g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        k.fillStyle = g; k.beginPath(); k.arc(l.x, l.y, l.r, 0, Math.PI * 2); k.fill();
      }
    }
    c.drawImage(capa, 0, 0);
  }

  // ------------------------------------------------------------------ mirar al cielo (vista panorámica)

  const PUNTOS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const rumbo = (az) => PUNTOS[Math.round(norm(az) / 45) % 8];
  const grados = (g, dec = 0) => `${g.toFixed(dec).replace('.', ',')}°`;
  const pct = (x) => `${Math.round(x * 100)} %`;

  // Dibuja el cielo hacia el acimut az0 (campo de 120°) en un lienzo de pocos píxeles.
  function dibujarCielo(cv, az0, geo, foco) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height;
    const s = sol(t, geo.lat, geo.lng), l = luna(t, geo.lat, geo.lng);
    const HOR = Math.round(H * 0.78), CAMPO = 120, ALT_MAX = 75;
    const aPantalla = (az, alt) => ({ x: W / 2 + (difAz(az, az0) / CAMPO) * W, y: HOR - (alt / ALT_MAX) * (HOR - 6) });
    // cielo según la altura del Sol
    const g = c.createLinearGradient(0, 0, 0, HOR);
    const [arriba, abajo] = s.alt > 6 ? ['#2f6fc4', '#9cc9ef'] : s.alt > -1 ? ['#3a4f8a', '#f2a65a'] : s.alt > -7 ? ['#1d2552', '#7a5a8a'] : s.alt > -13 ? ['#0d1230', '#2a2c55'] : ['#05060f', '#10142c'];
    g.addColorStop(0, arriba); g.addColorStop(1, abajo);
    c.fillStyle = g; c.fillRect(0, 0, W, HOR);
    // la Luna
    const pl = aPantalla(l.az, l.alt), ps = aPantalla(s.az, s.alt);
    if (l.alt > -3 && pl.x > -10 && pl.x < W + 10) dibujarLuna(c, pl.x, pl.y, 7, l, ps, pl);
    // el Sol (resplandor)
    if (s.alt > -3 && ps.x > -20 && ps.x < W + 20) {
      const gr = c.createRadialGradient(ps.x, ps.y, 2, ps.x, ps.y, 26);
      gr.addColorStop(0, 'rgba(255,245,200,.9)'); gr.addColorStop(1, 'rgba(255,220,120,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(ps.x, ps.y, 26, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(ps.x, ps.y, 5, 0, Math.PI * 2); c.fill();
    }
    // horizonte: dehesa (siempre la misma para cada acimut)
    c.fillStyle = s.alt > 0 ? '#6d7a3c' : '#1d2414'; c.fillRect(0, HOR, W, H - HOR);
    for (let x = 0; x < W; x++) {
      const az = norm(az0 + (x - W / 2) / W * CAMPO), k = Math.floor(az * 2);
      const h = ((k * 2654435761) >>> 0) % 97;
      const colina = Math.round(3 + 2 * Math.sin(az * RAD * 3) + 1.5 * Math.sin(az * RAD * 7 + 1));
      c.fillStyle = s.alt > 0 ? '#58652f' : '#161c10'; c.fillRect(x, HOR - colina, 1, colina);
      if (h < 6) { c.fillStyle = s.alt > 0 ? '#3e4f26' : '#0f140b'; c.fillRect(x - 2, HOR - colina - 6, 5, 5); c.fillRect(x, HOR - colina - 2, 1, 2); }
    }
    // rumbos (con la letra de píxeles del móvil y el mapa)
    const P = window.CaravanPantallas, txt = (t, x, y, col) => { if (P) P.escribir(c, t, Math.round(x), Math.round(y), col); };
    const ancho = (t) => t.length * 4 - 1;
    for (let a = 0; a < 360; a += 45) {
      const x = W / 2 + (difAz(a, az0) / CAMPO) * W, r = rumbo(a);
      if (x < 0 || x > W) continue;
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(Math.round(x - ancho(r) / 2) - 2, H - 10, ancho(r) + 4, 9);
      txt(r, x - ancho(r) / 2, H - 8, a === 0 ? '#ff6b6b' : '#f2ead8');
    }
    // marcas de altura a la izquierda
    c.fillStyle = 'rgba(242,234,216,.6)';
    for (const a of [0, 30, 60]) { const y = Math.round(HOR - (a / ALT_MAX) * (HOR - 6)); c.fillRect(0, y, 4, 1); if (a) txt(`${a}`, 6, y - 2, 'rgba(242,234,216,.7)'); }
    // avisos si el foco queda fuera
    const objetivo = foco === 'luna' ? { p: pl, d: l, n: 'Luna' } : { p: ps, d: s, n: 'Sol' };
    if (objetivo.d.alt < -3) { const t = `${objetivo.n} bajo el horizonte`; txt(t, W / 2 - ancho(t) / 2, HOR + 6, '#f2ead8'); }
    else if (objetivo.p.x < 0 || objetivo.p.x > W) { const t = objetivo.p.x < 0 ? `< ${objetivo.n}` : `${objetivo.n} >`; txt(t, objetivo.p.x < 0 ? 4 : W - ancho(t) - 4, 4, '#ffd54a'); }
    return { sol: s, luna: l };
  }
  const difAz = (a, b) => ((a - b + 540) % 360) - 180;

  // La Luna con su fase: iluminada hacia donde está el Sol (en la propia vista).
  function dibujarLuna(c, x, y, r, l, ps, pl) {
    const haciaSol = Math.atan2(ps.y - pl.y, ps.x - pl.x);
    const k = Math.cos(l.fase * RAD);
    for (let yy = -r; yy <= r; yy++) {
      for (let xx = -r; xx <= r; xx++) {
        if (xx * xx + yy * yy > r * r) continue;
        // coordenadas en el marco de la Luna: u hacia el Sol, v perpendicular
        const u = (xx * Math.cos(haciaSol) + yy * Math.sin(haciaSol)) / r, v = (-xx * Math.sin(haciaSol) + yy * Math.cos(haciaSol)) / r;
        const lit = u >= -k * Math.sqrt(Math.max(0, 1 - v * v));
        c.fillStyle = lit ? ((xx * 7 + yy * 3) % 5 === 0 ? '#d8d2bc' : '#f2ecd6') : 'rgba(40,44,70,.85)';
        c.fillRect(Math.round(x + xx), Math.round(y + yy), 1, 1);
      }
    }
  }

  // Un disquito con la fase de la Luna para el calendario del mes (siempre con la luz a la derecha si crece).
  function disco(cv, l) {
    const c = cv.getContext('2d'), r = cv.width / 2 - 1, k = Math.cos(l.fase * RAD);
    c.clearRect(0, 0, cv.width, cv.height);
    for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) {
      if (xx * xx + yy * yy > r * r) continue;
      const u = (l.creciente ? xx : -xx) / r, v = yy / r;
      c.fillStyle = u >= -k * Math.sqrt(Math.max(0, 1 - v * v)) ? '#f2ecd6' : '#2a2c46';
      c.fillRect(xx + r + 1, yy + r + 1, 1, 1);
    }
  }

  return {
    get t() { return t; },
    get ritmo() { return ritmo; },
    avanzar,
    pasar(min) { if (t === null) nuevo(); t += min * 60000; pintarHud(); },
    poner(ms) { t = ms; pintarHud(); },
    guardar: () => (t === null ? undefined : Math.round(t)),
    cargar(v) { if (typeof v === 'number' && isFinite(v)) t = v; else nuevo(); pintarHud(); },
    hora, fecha, local, sol, luna, nombreFase, salidaPuesta, proximasFases, noche, dibujarCielo, disco, rumbo, grados, pct,
    hoy: () => { const l = local(); return { ...l, txt: `${DIAS[l.semana]} ${l.dia} ${MESES[l.mes].slice(0, 3)}` }; },
  };
})();
