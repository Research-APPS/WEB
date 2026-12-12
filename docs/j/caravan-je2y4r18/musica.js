// CAR(A)VAN · música con el sonido del chip de las consolas portátiles de 1999: dos ondas cuadradas (melodía y
// arpegios), un canal de onda de 4 bits (bajo) y ruido (batería). Las notas salen de las partituras de Radio Micelio
// (juego_musica.py → musica/<tema>.json). Cada tema se descarga solo cuando va a sonar.
(() => {
  'use strict';

  const VOL = { p1: 0.10, p2: 0.055, w: 0.15, n: 0.09 };
  const ARPEGIO = 0.045;                 // segundos por nota del arpegio
  const ANTICIPO = 0.25;                 // se programan las notas con este margen
  const LLAVE = 'caravan-musica';
  const cache = {};

  let ctx = null, maestro = null, ondas = null, ruidos = null;
  let actual = null, pedido = null, reloj = null;
  let activa = (() => { try { return localStorage.getItem(LLAVE) !== 'no'; } catch (e) { return true; } })();

  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function crearContexto() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    maestro = ctx.createGain();
    maestro.gain.value = activa ? 1 : 0;
    maestro.connect(ctx.destination);
    ondas = { p1: pulso(0.25), p2: pulso(0.125), w: ondaBajo() };
    ruidos = { largo: lfsr(15), corto: lfsr(7) };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend(); else if (activa) ctx.resume();
    });
  }

  // Onda cuadrada con el ancho de pulso de la época (12,5 %, 25 %, 50 %).
  function pulso(ancho) {
    const N = 48, re = new Float32Array(N), im = new Float32Array(N);
    for (let k = 1; k < N; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * ancho);
    return ctx.createPeriodicWave(re, im);
  }

  // Triángulo escalonado de 32 pasos y 16 niveles, como el canal de onda programable.
  function ondaBajo() {
    const S = 32, N = 16, muestras = [];
    for (let i = 0; i < S; i++) muestras.push(Math.round((i < S / 2 ? i : S - 1 - i) / (S / 2 - 1) * 15) / 7.5 - 1);
    const re = new Float32Array(N), im = new Float32Array(N);
    for (let k = 1; k < N; k++) {
      for (let i = 0; i < S; i++) {
        re[k] += muestras[i] * Math.cos(2 * Math.PI * k * i / S) * 2 / S;
        im[k] += muestras[i] * Math.sin(2 * Math.PI * k * i / S) * 2 / S;
      }
    }
    return ctx.createPeriodicWave(re, im);
  }

  // Ruido de registro de desplazamiento: 15 bits suena a "shhh", 7 bits a ruido metálico (charles).
  function lfsr(bits) {
    const largo = ctx.sampleRate, buf = ctx.createBuffer(1, largo, ctx.sampleRate), d = buf.getChannelData(0);
    let r = 0x7fff, paso = 0;
    const cada = Math.max(1, Math.round(ctx.sampleRate / 22000));
    for (let i = 0; i < largo; i++) {
      if (++paso >= cada) {
        paso = 0;
        const x = (r ^ (r >> 1)) & 1;
        r = (r >> 1) | (x << 14);
        if (bits === 7) r = (r & ~0x40) | (x << 6);
      }
      d[i] = r & 1 ? -0.8 : 0.8;
    }
    return buf;
  }

  // ------------------------------------------------------------------ temas

  function decodificar(j) {
    const leer = (plano, conAcorde, conDur = true) => {
      const out = [];
      let t = 0;
      for (let i = 0; i < plano.length;) {
        t += plano[i++];
        if (!conDur) { out.push({ t: t / 1000, g: plano[i++] }); continue; }
        const d = plano[i++] / 1000;
        if (conAcorde) { const k = plano[i++]; out.push({ t: t / 1000, d, n: plano.slice(i, i + k) }); i += k; }
        else out.push({ t: t / 1000, d, n: plano[i++] });
      }
      return out;
    };
    return { titulo: j.titulo, dur: j.dur / 1000, p1: leer(j.p1), p2: leer(j.p2, true), w: leer(j.w), n: leer(j.n, false, false) };
  }

  async function cargar(id) {
    if (!cache[id]) {
      const v = window.CARAVAN_MUSICA_V && !window.CARAVAN_MUSICA_V.startsWith('__') ? `?v=${window.CARAVAN_MUSICA_V}` : '';
      cache[id] = fetch(`musica/${id}.json${v}`).then((r) => r.json()).then(decodificar);
    }
    return cache[id];
  }

  // ------------------------------------------------------------------ sintetizar

  function nota(canal, n, t, d, salida) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.setPeriodicWave(ondas[canal]);
    const fin = t + Math.max(0.03, d - 0.012);
    if (Array.isArray(n)) {
      if (n.length === 1) o.frequency.setValueAtTime(hz(n[0]), t);
      else for (let s = t, i = 0; s < fin; s += ARPEGIO, i++) o.frequency.setValueAtTime(hz(n[i % n.length]), s);
    } else o.frequency.setValueAtTime(hz(n), t);
    const v = VOL[canal];
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.004);
    if (canal === 'w') g.gain.setValueAtTime(v, fin - 0.01);
    else {
      g.gain.linearRampToValueAtTime(v * 0.7, t + Math.min(0.15, (fin - t) / 2));   // envolvente que decae un poco
      g.gain.setValueAtTime(v * 0.7, fin - 0.01);
    }
    g.gain.linearRampToValueAtTime(0, fin);
    if (canal === 'p1' && d > 0.3) {                 // vibrato en las notas largas, con retardo
      const lfo = ctx.createOscillator(), prof = ctx.createGain();
      lfo.frequency.value = 5.8;
      prof.gain.setValueAtTime(0, t);
      prof.gain.linearRampToValueAtTime(18, t + Math.min(0.5, d * 0.6));
      lfo.connect(prof).connect(o.detune);
      lfo.start(t); lfo.stop(fin);
    }
    o.connect(g).connect(salida);
    o.start(t); o.stop(fin + 0.01);
  }

  function golpe(g, t, salida) {
    const out = ctx.createGain();
    out.connect(salida);
    const v = VOL.n;
    if (g === 0) {                                   // bombo: barrido de onda grave + un poco de ruido
      const o = ctx.createOscillator();
      o.setPeriodicWave(ondas.w);
      o.frequency.setValueAtTime(160, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.09);
      const go = ctx.createGain();
      go.gain.setValueAtTime(v * 2.2, t); go.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      o.connect(go).connect(salida); o.start(t); o.stop(t + 0.14);
    }
    const largo = g === 2 ? 0.035 : g === 3 ? 0.55 : g === 1 ? 0.13 : 0.03;
    const s = ctx.createBufferSource();
    s.buffer = g === 2 ? ruidos.corto : ruidos.largo;
    s.playbackRate.value = g === 0 ? 0.25 : g === 1 ? 0.7 : 1;
    const filtro = ctx.createBiquadFilter();
    filtro.type = g === 0 ? 'lowpass' : 'highpass';
    filtro.frequency.value = g === 0 ? 600 : g === 1 ? 900 : g === 2 ? 5000 : 2500;
    out.gain.setValueAtTime(v * (g === 2 ? 0.55 : g === 0 ? 0.6 : 1), t);
    out.gain.exponentialRampToValueAtTime(0.001, t + largo);
    s.connect(filtro).connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + largo + 0.01);
  }

  // ------------------------------------------------------------------ reproducción en bucle

  function empezar(id, tema) {
    parar(0.25);
    const salida = ctx.createGain();
    salida.connect(maestro);
    const inicio = ctx.currentTime + 0.08;
    const pos = { p1: 0, p2: 0, w: 0, n: 0 };
    let vuelta = 0;
    actual = { id, salida, tema };
    reloj = setInterval(() => {
      const hasta = ctx.currentTime + ANTICIPO;
      for (;;) {
        const base = inicio + vuelta * tema.dur;
        let algo = false;
        for (const canal of ['p1', 'p2', 'w']) {
          const lista = tema[canal];
          while (pos[canal] < lista.length && base + lista[pos[canal]].t < hasta) {
            const ev = lista[pos[canal]++];
            if (base + ev.t >= ctx.currentTime - 0.05) nota(canal, ev.n, base + ev.t, ev.d, salida);
            algo = true;
          }
        }
        while (pos.n < tema.n.length && base + tema.n[pos.n].t < hasta) {
          const ev = tema.n[pos.n++];
          if (base + ev.t >= ctx.currentTime - 0.05) golpe(ev.g, base + ev.t, salida);
          algo = true;
        }
        if (base + tema.dur < hasta) {               // fin del tema: vuelta a empezar
          vuelta += 1; pos.p1 = pos.p2 = pos.w = pos.n = 0;
          continue;
        }
        if (!algo) break;
      }
    }, 50);
  }

  function parar(fundido = 0.2) {
    clearInterval(reloj); reloj = null;
    if (!actual) return;
    const { salida } = actual;
    const t = ctx.currentTime;
    salida.gain.setValueAtTime(salida.gain.value, t);
    salida.gain.linearRampToValueAtTime(0, t + fundido);
    setTimeout(() => salida.disconnect(), (fundido + 0.6) * 1000);
    actual = null;
  }

  window.CaravanMusica = {
    // Llamar desde un gesto del jugador (tecla, toque, botón): los navegadores no dejan sonar antes.
    desbloquear() {
      crearContexto();
      if (ctx && ctx.state === 'suspended' && activa && !document.hidden) ctx.resume();
      if (pedido && (!actual || actual.id !== pedido)) this.tocar(pedido, true);
    },
    // Toca el tema `id` en bucle (null = silencio). Si ya suena, no hace nada.
    tocar(id, forzar = false) {
      if (!forzar && id === pedido) return;
      pedido = id;
      if (!ctx) return;
      if (!id) { parar(); return; }
      if (actual && actual.id === id) return;
      cargar(id).then((tema) => { if (pedido === id && (!actual || actual.id !== id)) empezar(id, tema); })
        .catch(() => { cache[id] = null; });
    },
    get activa() { return activa; },
    alternar() {
      activa = !activa;
      try { localStorage.setItem(LLAVE, activa ? 'si' : 'no'); } catch (e) { /* modo privado */ }
      crearContexto();
      if (!ctx) return activa;
      maestro.gain.setTargetAtTime(activa ? 1 : 0, ctx.currentTime, 0.05);
      if (activa) ctx.resume();
      return activa;
    },
    get sonando() { return actual ? actual.id : null; },
    // Efectos cortos sintetizados con el mismo chip (no son música): recoger, rescate, entrega, golpe.
    efecto(id) {
      if (!ctx || !activa || ctx.state !== 'running') return;
      const t = ctx.currentTime + 0.01;
      const notas = { recoger: [[76, 0, 0.06], [83, 0.06, 0.09]], lleno: [[60, 0, 0.12], [55, 0.12, 0.16]],
        rescate: [[72, 0, 0.08], [76, 0.08, 0.08], [79, 0.16, 0.14]], entrega: [[67, 0, 0.08], [72, 0.08, 0.08], [76, 0.16, 0.08], [84, 0.24, 0.2]],
        golpe: [[40, 0, 0.05]] }[id];
      if (!notas) return;
      for (const [n, dt, d] of notas) nota('p1', n, t + dt, d, maestro);
    },
  };

  // Solo en local: renderiza un trozo de un tema sin tiempo real (para las pruebas). Devuelve las muestras.
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    window.CaravanMusica.renderizar = async (id, segundos = 20) => {
      const tema = await cargar(id);
      const vivo = [ctx, maestro, ondas, ruidos];
      ctx = new OfflineAudioContext(1, Math.round(44100 * segundos), 44100);
      maestro = ctx.createGain(); maestro.connect(ctx.destination);
      ondas = { p1: pulso(0.25), p2: pulso(0.125), w: ondaBajo() };
      ruidos = { largo: lfsr(15), corto: lfsr(7) };
      for (const canal of ['p1', 'p2', 'w']) for (const ev of tema[canal]) if (ev.t < segundos) nota(canal, ev.n, ev.t, ev.d, maestro);
      for (const ev of tema.n) if (ev.t < segundos) golpe(ev.g, ev.t, maestro);
      const offline = ctx;
      [ctx, maestro, ondas, ruidos] = vivo;
      const buf = await offline.startRendering();
      return Array.from(buf.getChannelData(0));
    };
  }
})();
