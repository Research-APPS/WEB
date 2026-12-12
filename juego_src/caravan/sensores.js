// CAR(A)VAN · percepción de la furgo: el sonido de los vehículos de alrededor y, con el LiDAR montado, avisos de choque.
// No se simula cada rayo láser: con las posiciones y velocidades que ya lleva el motor se calcula, para cada vehículo,
// el momento y la distancia de máxima aproximación (CPA). Solo avisa si las trayectorias se van a cruzar de verdad
// en los próximos segundos; si se alejan o pasan lejos, silencio. Los obstáculos fijos se buscan recorriendo por
// delante la trayectoria de la furgo. El audio es Web Audio: motores (sierra filtrada, con un poco de Doppler) y pitidos
// panoramizados hacia el lado del peligro, más seguidos cuanto más cerca.
window.CaravanSensores = (() => {
  'use strict';
  const HORIZONTE = 1.8;       // segundos de anticipación del LiDAR
  const RADIO = 22;            // px: por debajo de esta distancia mínima, las trayectorias chocan
  const OIDO = 280;            // px: hasta dónde se oyen los motores
  const VOCES = 6;

  let ac = null, salida = null, voces = [], riesgos = [], obstaculo = null, reloj = 0;
  const pitidos = new WeakMap();
  let pitidoObstaculo = 0;

  // ------------------------------------------------------------------ audio

  function audio() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    salida = ac.createGain();
    salida.gain.value = 0.9;
    salida.connect(ac.destination);
    document.addEventListener('visibilitychange', () => { if (document.hidden) ac.suspend(); else ac.resume(); });
    for (let i = 0; i < VOCES; i++) {
      const osc = ac.createOscillator(), osc2 = ac.createOscillator(), filtro = ac.createBiquadFilter();
      const vol = ac.createGain(), pan = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
      osc.type = 'sawtooth'; osc2.type = 'square'; osc2.detune.value = -1200 + 7;
      filtro.type = 'lowpass'; filtro.frequency.value = 320; filtro.Q.value = 2;
      vol.gain.value = 0;
      osc.connect(filtro); osc2.connect(filtro); filtro.connect(vol); vol.connect(pan); pan.connect(salida);
      osc.start(); osc2.start();
      voces.push({ osc, osc2, filtro, vol, pan, de: null });
    }
    return ac;
  }
  ['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, () => { const a = audio(); if (a && a.state === 'suspended') a.resume(); }, { passive: true }));

  const sonando = () => !window.CaravanMusica || window.CaravanMusica.activa !== false;

  function pitar(pan, risk) {
    if (!ac || ac.state !== 'running' || !sonando()) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    o.type = 'sine'; o.frequency.value = 760 + 520 * risk;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09 + 0.07 * risk, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.07);
    o.connect(g);
    if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(salida); } else g.connect(salida);
    o.start(t); o.stop(t + 0.08);
  }

  // Motores: las VOCES más cercanas suenan; el resto, no. Volumen por distancia, lado por posición, Doppler leve.
  function motores(e) {
    if (!ac) return;
    const t = ac.currentTime, f = e.furgo;
    const oyente = e.oyente;
    const lista = e.vehiculos
      .map((v) => ({ v, d: Math.hypot(v.x - oyente.x, v.y - oyente.y) }))
      .filter((o) => o.d < OIDO).sort((a, b) => a.d - b.d).slice(0, VOCES - (e.conduciendo ? 1 : 0));
    if (e.conduciendo) lista.unshift({ v: { x: f.x, y: f.y, vx: 0, vy: 0, rapidez: Math.abs(f.v), propia: true }, d: 0 });
    voces.forEach((voz, i) => {
      const o = lista[i];
      if (!o || !sonando()) { voz.vol.gain.setTargetAtTime(0, t, 0.08); return; }
      const v = o.v, rap = v.rapidez ?? Math.hypot(v.vx, v.vy);
      const acerca = o.d > 1 ? -((v.x - oyente.x) * v.vx + (v.y - oyente.y) * v.vy) / o.d : 0;   // px/s hacia ti
      const doppler = 1 + Math.max(-0.12, Math.min(0.12, acerca / 900));
      const base = (v.propia ? 38 : 52) + rap * (v.propia ? 0.32 : 0.45);
      voz.osc.frequency.setTargetAtTime(base * doppler, t, 0.05);
      voz.osc2.frequency.setTargetAtTime(base * doppler, t, 0.05);
      voz.filtro.frequency.setTargetAtTime(220 + rap * 2.2, t, 0.1);
      const vol = v.propia ? 0.018 + rap / 9000 : 0.05 * Math.pow(1 - o.d / OIDO, 2) * (0.5 + Math.min(1, rap / 120));
      voz.vol.gain.setTargetAtTime(vol, t, 0.08);
      if (voz.pan.pan) voz.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, (v.x - oyente.x) / 160)), t, 0.06);
    });
  }

  // ------------------------------------------------------------------ riesgo de choque (CPA)

  function evaluar(e) {
    riesgos = []; obstaculo = null;
    const f = e.furgo, rumbo = f.rumbo ?? f.ang;
    const vf = { x: Math.cos(rumbo) * f.v, y: Math.sin(rumbo) * f.v };
    for (const v of e.vehiculos) {
      const px = v.x - f.x, py = v.y - f.y, rx = v.vx - vf.x, ry = v.vy - vf.y;
      const d = Math.hypot(px, py);
      if (d > 300) continue;
      const v2 = rx * rx + ry * ry;
      const t = v2 > 1 ? -(px * rx + py * ry) / v2 : 0;
      let risk = 0;
      if (t > 0 && t < HORIZONTE) {
        const dmin = Math.hypot(px + rx * t, py + ry * t);
        if (dmin < RADIO) risk = (1 - t / HORIZONTE) * (1 - 0.5 * dmin / RADIO);
      }
      if (d < 30 && t > 0) risk = Math.max(risk, 0.85);          // ya encima y acercándose
      if (risk > 0.05) riesgos.push({ v, risk, t });
    }
    // Obstáculos fijos: se recorre la trayectoria de la furgo hacia delante (o atrás si va marcha atrás).
    const rap = Math.abs(f.v);
    if (rap > 25) {
      const sentido = Math.sign(f.v), alcance = Math.min(220, rap * HORIZONTE);
      for (let s = 12; s <= alcance; s += 8) {
        const x = f.x + Math.cos(rumbo) * s * sentido, y = f.y + Math.sin(rumbo) * s * sentido;
        if (e.choca(x, y, f.ang)) {
          const t = s / rap;
          if (t < HORIZONTE) obstaculo = { x: x + Math.cos(rumbo) * 14 * sentido, y: y + Math.sin(rumbo) * 14 * sentido, risk: 1 - t / HORIZONTE };
          break;
        }
      }
    }
  }

  // ------------------------------------------------------------------ cada fotograma

  function actualizar(dt, e) {
    reloj += dt;
    motores(e);
    if (!e.lidar || !e.conduciendo) { riesgos = []; obstaculo = null; return; }
    evaluar(e);
    const f = e.furgo;
    for (const r of riesgos) {
      const espera = (pitidos.get(r.v.ref) ?? 0) - dt;
      if (espera <= 0) {
        pitar((r.v.x - f.x) / 120, r.risk);
        pitidos.set(r.v.ref, 0.75 - 0.62 * r.risk);
      } else pitidos.set(r.v.ref, espera);
    }
    if (obstaculo) {
      pitidoObstaculo -= dt;
      if (pitidoObstaculo <= 0) { pitar((obstaculo.x - f.x) / 120, obstaculo.risk); pitidoObstaculo = 0.7 - 0.55 * obstaculo.risk; }
    } else pitidoObstaculo = 0;
  }

  // Marcas rojas sutiles, temblando un poco, sobre lo que viene hacia ti. Si está fuera de la pantalla, una flecha
  // en el borde señala de dónde.
  function dibujar(c, cx, cy, W, H) {
    if (!riesgos.length && !obstaculo) return;
    c.save();
    const marca = (x, y, risk, tam) => {
      const jx = Math.sin(reloj * 47 + x) * risk * 1.2, jy = Math.cos(reloj * 53 + y) * risk * 1.2;
      const a = 0.25 + 0.6 * risk, s = tam + 2 * Math.sin(reloj * 12);
      x += jx; y += jy;
      if (x < 4 || y < 4 || x > W - 4 || y > H - 4) {                 // fuera de la vista: flecha en el borde
        const ex = Math.max(6, Math.min(W - 6, x)), ey = Math.max(6, Math.min(H - 6, y));
        const ang = Math.atan2(y - ey, x - ex) || Math.atan2(y - H / 2, x - W / 2);
        c.translate(ex, ey); c.rotate(ang);
        c.fillStyle = `rgba(229,57,53,${a})`;
        c.beginPath(); c.moveTo(5, 0); c.lineTo(-4, -4); c.lineTo(-4, 4); c.closePath(); c.fill();
        c.setTransform(1, 0, 0, 1, 0, 0);
        return;
      }
      c.strokeStyle = `rgba(229,57,53,${a})`; c.lineWidth = 1.5;
      const l = 4;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        c.beginPath();
        c.moveTo(x + sx * s, y + sy * (s - l)); c.lineTo(x + sx * s, y + sy * s); c.lineTo(x + sx * (s - l), y + sy * s);
        c.stroke();
      }
      c.fillStyle = `rgba(229,57,53,${a * 0.18})`;
      c.fillRect(x - s, y - s, s * 2, s * 2);
    };
    for (const r of riesgos) marca(r.v.x - cx, r.v.y - cy, r.risk, 12);
    if (obstaculo) marca(obstaculo.x - cx, obstaculo.y - cy, obstaculo.risk, 7);
    c.restore();
  }

  return {
    actualizar,
    dibujar,
    get riesgos() { return riesgos.map((r) => ({ x: Math.round(r.v.x), y: Math.round(r.v.y), risk: +r.risk.toFixed(2), t: +r.t.toFixed(2) })); },
    get obstaculo() { return obstaculo && { ...obstaculo, risk: +obstaculo.risk.toFixed(2) }; },
  };
})();
