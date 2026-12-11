// CAR(A)VAN · motor de la fase beta: a pie por casillas, en furgo libre (vista cenital), puertas, bordes, diálogos.
// Sin imágenes: todo se dibuja con rectángulos para que la página pese pocos KB.
(() => {
  'use strict';

  const D = window.CARAVAN;
  const T = 16, VW = 15, VH = 11, W = VW * T, H = VH * T;     // 240 × 176 px internos
  const PASO_PIE = 0.2, GIRO = 0.09;
  const DIRS = { arriba: [0, -1], abajo: [0, 1], izquierda: [-1, 0], derecha: [1, 0] };
  const OPUESTA = { arriba: 'abajo', abajo: 'arriba', izquierda: 'derecha', derecha: 'izquierda' };
  // Furgo: medidas en píxeles y conducción.
  const LARGO = 30, ANCHO = 18, V_MAX = 150, V_ATRAS = -55, ACEL = 220, FRENO = 330, ROCE = 120, GIRO_FURGO = 2.8;
  const $ = (id) => document.getElementById(id);

  // ------------------------------------------------------------------ clave

  const LLAVE = 'caravan-clave';
  const guardado = {
    get: (k, s = localStorage) => { try { return s.getItem(k); } catch (e) { return null; } },
    set: (k, v, s = localStorage) => { try { s.setItem(k, v); } catch (e) { /* modo privado */ } },
  };

  async function huellaClave(texto) {
    const datos = new TextEncoder().encode(texto.trim().toLowerCase());
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', datos);
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return sha256(datos);   // http sin localhost (p. ej. probando en el móvil por la red de casa)
  }

  function sha256(bytes) {
    const K = [], Hh = [];
    const primo = (n) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
    for (let n = 2, i = 0; i < 64; n++) {
      if (!primo(n)) continue;
      if (i < 8) Hh[i] = (Math.pow(n, 1 / 2) * 2 ** 32) | 0;
      K[i++] = (Math.pow(n, 1 / 3) * 2 ** 32) | 0;
    }
    const l = bytes.length, total = ((l + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(total); m.set(bytes); m[l] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(total - 4, l * 8); dv.setUint32(total - 8, Math.floor(l / 2 ** 29));
    const rot = (x, n) => (x >>> n) | (x << (32 - n));
    const w = new Array(64);
    for (let o = 0; o < total; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = Hh;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      [a, b, c, d, e, f, g, h].forEach((v, i) => { Hh[i] = (Hh[i] + v) | 0; });
    }
    return Hh.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  // ------------------------------------------------------------------ entrada: teclado, mando y táctil

  const enTerminal = () => !!(window.CaravanTerminal && window.CaravanTerminal.abierto);

  const Entrada = (() => {
    const TECLAS = {
      ArrowUp: 'arriba', w: 'arriba', W: 'arriba', ArrowDown: 'abajo', s: 'abajo', S: 'abajo',
      ArrowLeft: 'izquierda', a: 'izquierda', A: 'izquierda', ArrowRight: 'derecha', d: 'derecha', D: 'derecha',
      z: 'a', Z: 'a', ' ': 'a', Enter: 'a', x: 'b', X: 'b', Escape: 'b', Backspace: 'b',
    };
    const teclado = {}, tactil = {}, retenido = {};   // retenido: toques más cortos que un fotograma
    let ahora = {}, antes = {}, ultima = null;

    const pulsar = (origen, n, v) => { origen[n] = v; if (v) { retenido[n] = true; if (DIRS[n]) ultima = n; } };
    window.addEventListener('keydown', (e) => {
      const n = TECLAS[e.key]; if (!n || $('juego').hidden || enTerminal()) return;
      e.preventDefault(); if (!e.repeat) pulsar(teclado, n, true);
    });
    window.addEventListener('keyup', (e) => { const n = TECLAS[e.key]; if (n) teclado[n] = false; });
    window.addEventListener('blur', () => { for (const k in teclado) teclado[k] = false; });

    document.querySelectorAll('.tactil button').forEach((btn) => {
      const n = btn.dataset.tecla;
      const on = (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); btn.classList.add('pulsado'); pulsar(tactil, n, true); };
      const off = () => { btn.classList.remove('pulsado'); tactil[n] = false; };
      btn.addEventListener('pointerdown', on);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btn.addEventListener(ev, off));
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    function mando() {
      const out = {};
      const lista = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const g of lista) {
        if (!g) continue;
        const b = (i) => !!(g.buttons[i] && g.buttons[i].pressed);
        out.arriba = b(12) || g.axes[1] < -0.5; out.abajo = b(13) || g.axes[1] > 0.5;
        out.izquierda = b(14) || g.axes[0] < -0.5; out.derecha = b(15) || g.axes[0] > 0.5;
        out.a = b(0); out.b = b(1);
        break;
      }
      return out;
    }

    return {
      actualizar() {
        antes = ahora;
        const m = mando();
        ahora = {};
        for (const n of ['arriba', 'abajo', 'izquierda', 'derecha', 'a', 'b']) {
          ahora[n] = !!(teclado[n] || tactil[n] || m[n] || retenido[n]);
          retenido[n] = false;
          if (ahora[n] && !antes[n] && DIRS[n] && m[n]) ultima = n;
        }
      },
      pulsa: (n) => ahora[n] && !antes[n],
      mantiene: (n) => !!ahora[n],
      soltarTodo() { for (const k in teclado) teclado[k] = false; for (const k in tactil) tactil[k] = false; },
      dir() {
        if (ultima && ahora[ultima]) return ultima;
        return ['arriba', 'abajo', 'izquierda', 'derecha'].find((n) => ahora[n]) || null;
      },
    };
  })();

  // ------------------------------------------------------------------ estado

  let ctx, mapa, mapaId, jugador, furgo, npcs = [], humo = [], ceniza = [], cambios = {};
  let modo = 'pie', dialogo = null, transicion = null, reloj = 0, nombre, corto, huella = 0;
  const cam = { x: 0, y: 0 };
  const flags = new Set();
  const pisado = {};          // mapa → { "x,y": "m" }: césped que ha matado la furgo
  let spriteFurgo;

  function arrancar() {
    if (ctx) return;
    ctx = $('lienzo').getContext('2d');
    ctx.imageSmoothingEnabled = false;
    spriteFurgo = crearSpriteFurgo();
    ajustar();
    window.addEventListener('resize', ajustar);
    window.addEventListener('orientationchange', () => setTimeout(ajustar, 200));

    nombre = guardado.get('caravan-nombre', sessionStorage);
    if (!nombre || !D.nombres.includes(nombre)) {
      nombre = D.nombres[Math.floor(Math.random() * D.nombres.length)];
      guardado.set('caravan-nombre', nombre, sessionStorage);
    }
    corto = nombre.split(' ')[0];

    furgo = { ...D.furgoInicio, v: 0 };
    jugador = { x: 0, y: 0, px: 0, py: 0, dir: 'abajo', paso: null, pie: 0, quieto: true, espera: 0 };
    cargar(D.inicio.mapa, { x: D.inicio.x, y: D.inicio.y, dir: D.inicio.dir });
    rotulo(`Hoy eres: ${nombre}`, 2600);
    setTimeout(() => rotulo(mapa.nombre), 2800);
    actualizarHud();

    let previo = performance.now();
    const bucle = (ms) => {
      const dt = Math.min(0.05, (ms - previo) / 1000); previo = ms;
      actualizar(dt); dibujar();
      requestAnimationFrame(bucle);
    };
    requestAnimationFrame(bucle);
  }

  // En horizontal con pantalla táctil, el lienzo ocupa todo el alto y los controles van encima, translúcidos.
  function ajustar() {
    const tactil = matchMedia('(pointer: coarse)').matches;
    const horizontal = window.innerWidth > window.innerHeight;
    document.body.classList.toggle('apaisado', tactil && horizontal);
    const reservaAlto = tactil ? (horizontal ? 8 : 230) : 70;
    const ancho = window.innerWidth - 16, alto = window.innerHeight - reservaAlto;
    let s = Math.min(ancho / W, alto / H);
    s = s >= 2 && !tactil ? Math.floor(s) : Math.max(1, s);
    $('lienzo').style.width = `${Math.floor(W * s)}px`;
    $('lienzo').style.height = `${Math.floor(H * s)}px`;
  }

  // destino: { x, y, dir } a pie, o { furgo: { x, y } } si se llega conduciendo.
  function cargar(id, destino) {
    mapaId = id; mapa = D.mapas[id];
    pisado[id] = pisado[id] || {};
    recalcularCambios();
    if (destino.furgo) {
      Object.assign(furgo, destino.furgo, { mapa: id });
    } else {
      Object.assign(jugador, { x: destino.x, y: destino.y, px: destino.x * T, py: destino.y * T, dir: destino.dir, paso: null });
    }
    npcs = (mapa.npcs || []).map((n) => ({
      ...n, x0: n.x, y0: n.y, px: n.x * T, py: n.y * T, paso: null, pie: 0, espera: 1 + Math.random() * 2,
    }));
    humo = []; ceniza = [];
    moverCamara(0, true);
  }

  const ancho = () => mapa.filas[0].length;
  const alto = () => mapa.filas.length;
  function tile(x, y) {
    if (y < 0 || y >= alto() || x < 0 || x >= ancho()) return ' ';
    const k = `${x},${y}`;
    return pisado[mapaId][k] || cambios[k] || mapa.filas[y][x];
  }
  const furgoAqui = () => furgo.mapa === mapaId;

  function cumple(cond) {
    if (!cond) return true;
    return cond.split(',').every((c) => (c.startsWith('!') ? !flags.has(c.slice(1)) : flags.has(c)));
  }

  function recalcularCambios() {
    cambios = {};
    for (const c of mapa.cambios || []) if (cumple(c.si)) cambios[`${c.x},${c.y}`] = c.ch;
  }

  function ganar(lista) {
    for (const f of (lista || '').split(',').filter(Boolean)) {
      if (flags.has(f)) continue;
      flags.add(f);
      const aviso = AVISOS[f];
      if (aviso) setTimeout(() => rotulo(aviso, 2400), 60);
    }
    recalcularCambios();
    actualizarHud();
  }

  const AVISOS = {
    llaves: 'Tienes las llaves de la furgo',
    oferta: 'Apuntado: oferta de trabajo en InventRolla',
    curso: 'Conseguido: certificado del curso de prevención',
    tarjeta: 'Conseguido: la tarjeta de fichar de Fermín',
    recomendacion: 'Conseguido: recomendación de Fermín',
    contrato: '¡Contrato con InventRolla! La barrera se abrirá',
    sismico: 'Has hablado con Sísmico',
  };

  function objetivo() {
    if (!flags.has('llaves')) return 'Habla con el tío Pedro';
    if (!flags.has('oferta')) return 'Busca trabajo en InventRolla: Centro (cruza el puente)';
    if (!flags.has('curso') || !flags.has('recomendacion')) {
      const falta = [!flags.has('curso') && 'curso (Academia)', !flags.has('recomendacion') && 'recomendación (bar)'].filter(Boolean);
      return `Consigue: ${falta.join(' y ')}`;
    }
    if (!flags.has('contrato')) return 'Vuelve a la Oficina de Empleo';
    return 'Ve a InventRolla: carretera al este del barrio';
  }

  function actualizarHud() {
    $('objetivo').textContent = objetivo();
    $('huella').hidden = huella <= 0 && modo !== 'furgo';
    $('huella-barra').style.width = `${Math.min(100, huella)}%`;
  }

  // ------------------------------------------------------------------ ocupación

  function bajoFurgo(px, py, margen = 3) {
    if (!furgoAqui()) return false;
    const dx = px - furgo.x, dy = py - furgo.y, c = Math.cos(furgo.ang), s = Math.sin(furgo.ang);
    return Math.abs(dx * c + dy * s) <= LARGO / 2 + margen && Math.abs(-dx * s + dy * c) <= ANCHO / 2 + margen;
  }

  const objetoEn = (x, y) => (mapa.objetos || []).find((o) => o.x === x && o.y === y && !flags.has(o.hace));

  function ocupado(x, y, quien) {
    if (quien !== jugador && modo === 'pie' && jugador.x === x && jugador.y === y) return true;
    if (bajoFurgo(x * T + 8, y * T + 8)) return true;
    if (objetoEn(x, y)) return true;
    return npcs.some((n) => n !== quien && n.x === x && n.y === y);
  }

  const libre = (x, y, quien) => D.pasable.includes(tile(x, y)) && !ocupado(x, y, quien);

  function andar(ent, dir, dur) {
    const [dx, dy] = DIRS[dir];
    ent.dir = dir;
    ent.paso = { ox: ent.x, oy: ent.y, t: 0, dur };
    ent.x += dx; ent.y += dy;
    ent.pie ^= 1;
  }

  function avanzarPaso(ent, dt) {
    if (!ent.paso) return false;
    const p = ent.paso;
    p.t += dt;
    const k = Math.min(1, p.t / p.dur);
    ent.px = (p.ox + (ent.x - p.ox) * k) * T;
    ent.py = (p.oy + (ent.y - p.oy) * k) * T;
    if (k >= 1) { ent.paso = null; return true; }
    return false;
  }

  // ------------------------------------------------------------------ bucle

  function actualizar(dt) {
    reloj += dt;
    Entrada.actualizar();

    if (transicion) {
      transicion.t += dt;
      if (transicion.fase === 'sale' && transicion.t >= 0.18) {
        cargar(transicion.a, transicion.destino);
        transicion = { fase: 'entra', t: 0 };
        rotulo(mapa.nombre);
      } else if (transicion.fase === 'entra' && transicion.t >= 0.18) {
        transicion = null;
      }
      return;
    }

    for (const n of npcs) moverNpc(n, dt);
    for (const h of humo) { h.t += dt; h.y -= dt * 6; }
    humo = humo.filter((h) => h.t < 0.9);
    for (const c of ceniza) { c.t += dt; c.y += dt * 4; }
    ceniza = ceniza.filter((c) => c.t < 1.2);

    if (enTerminal()) { moverCamara(dt); return; }
    if (dialogo) { actualizarDialogo(dt); moverCamara(dt); return; }

    if (modo === 'furgo') conducir(dt);
    else andarJugador(dt);
    moverCamara(dt);
  }

  // ------------------------------------------------------------------ a pie

  function andarJugador(dt) {
    if (jugador.paso) { avanzarPaso(jugador, dt); if (jugador.paso) return; }
    if (Entrada.pulsa('a')) { interactuar(); return; }

    const d = Entrada.dir();
    if (!d) { jugador.quieto = true; jugador.espera = 0; return; }
    if (jugador.quieto && d !== jugador.dir) {           // un toque solo gira, como en los RPG de rejilla
      jugador.dir = d; jugador.espera = GIRO; jugador.quieto = false;
      return;
    }
    jugador.quieto = false;
    if (jugador.espera > 0) { jugador.espera -= dt; return; }
    intentarPaso(d);
  }

  function intentarPaso(dir) {
    const [dx, dy] = DIRS[dir];
    const nx = jugador.x + dx, ny = jugador.y + dy;
    jugador.dir = dir;
    const puerta = (mapa.puertas || []).find((p) => p.x === nx && p.y === ny);
    if (puerta) { transicion = { fase: 'sale', t: 0, a: puerta.a, destino: { x: puerta.ax, y: puerta.ay, dir: puerta.dir } }; return; }
    if (nx < 0 || ny < 0 || nx >= ancho() || ny >= alto()) {
      const lado = nx < 0 ? 'izquierda' : nx >= ancho() ? 'derecha' : ny < 0 ? 'arriba' : 'abajo';
      const salida = buscarSalida(lado, lado === 'arriba' || lado === 'abajo' ? nx : ny);
      if (salida && salida.a) {
        const otro = D.mapas[salida.a];
        const destino = { x: nx, y: ny, dir };
        if (lado === 'abajo') destino.y = 0;
        if (lado === 'arriba') destino.y = otro.filas.length - 1;
        if (lado === 'derecha') destino.x = 0;
        if (lado === 'izquierda') destino.x = otro.filas[0].length - 1;
        transicion = { fase: 'sale', t: 0, a: salida.a, destino };
      } else if (salida && salida.texto) abrirDialogo([salida.texto]);
      jugador.espera = 0.15;
      return;
    }
    if (libre(nx, ny, jugador)) andar(jugador, dir, PASO_PIE);
    else jugador.espera = 0.12;                           // chocar no repite el intento en cada fotograma
  }

  const buscarSalida = (lado, pos) => (mapa.salidas || []).find((s) => s.lado === lado && pos >= s.desde && pos <= s.hasta);

  function moverNpc(n, dt) {
    if (avanzarPaso(n, dt) || n.paso || !n.vaga) return;
    if (dialogo && dialogo.quien === n) return;
    n.espera -= dt;
    if (n.espera > 0) return;
    n.espera = 0.6 + Math.random() * 1.8;
    const dir = Object.keys(DIRS)[Math.floor(Math.random() * 4)];
    const [dx, dy] = DIRS[dir];
    const nx = n.x + dx, ny = n.y + dy;
    n.dir = dir;
    if (Math.abs(nx - n.x0) <= n.vaga && Math.abs(ny - n.y0) <= n.vaga && libre(nx, ny, n)) andar(n, dir, 0.22);
  }

  function interactuar() {
    const [dx, dy] = DIRS[jugador.dir];
    const x = jugador.x + dx, y = jugador.y + dy;

    const hablar = (npc) => {
      if (!npc.paso) npc.dir = OPUESTA[jugador.dir];
      const d = npc.dialogos.find((o) => cumple(o.si)) || npc.dialogos[npc.dialogos.length - 1];
      abrirDialogo(d.lineas, npc, () => ganar(d.hace));
    };
    let npc = npcs.find((n) => n.x === x && n.y === y);
    if (!npc && tile(x, y) === 'K') npc = npcs.find((n) => n.x === x + dx && n.y === y + dy);   // por encima del mostrador
    if (npc) { hablar(npc); return; }

    if (bajoFurgo(x * T + 8, y * T + 8)) {
      if (!flags.has('llaves')) abrirDialogo(['La furgo del tío Pedro. Está cerrada con llave.']);
      else subir();
      return;
    }
    const obj = objetoEn(x, y);
    if (obj) { abrirDialogo(obj.texto.split('\n\n'), null, () => ganar(obj.hace)); return; }

    const cartel = (mapa.carteles || []).find((c) => c.x === x && c.y === y);
    if (cartel && !D.pasable.includes(tile(x, y))) {
      if (cartel.terminal && window.CaravanTerminal) {
        Entrada.soltarTodo();
        window.CaravanTerminal.abrir(cartel.terminal, { nombre, ganar, tiene: (f) => flags.has(f) });
      } else abrirDialogo(cartel.texto.split('\n\n'), null, () => ganar(cartel.hace));
      return;
    }
    const texto = D.textoTile[tile(x, y)];
    if (texto) abrirDialogo([texto]);
  }

  // ------------------------------------------------------------------ furgo

  function subir() {
    modo = 'furgo'; furgo.v = 0;
    rotulo(flags.has('conducido') ? 'Al volante' : '↑ acelera · ↓ frena · ← → gira · B: bajar', 3200);
    ganar('conducido');
  }

  function bajar() {
    if (Math.abs(furgo.v) > 12) { rotulo('Para la furgo antes de bajar'); return; }
    const cx = Math.floor(furgo.x / T), cy = Math.floor(furgo.y / T);
    const sitios = [];
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        if (bajoFurgo(x * T + 8, y * T + 8, 1) || !D.pasable.includes(tile(x, y))) continue;
        if (npcs.some((n) => n.x === x && n.y === y) || objetoEn(x, y)) continue;
        sitios.push({ x, y, d: Math.hypot(x * T + 8 - furgo.x, y * T + 8 - furgo.y) });
      }
    }
    if (!sitios.length) { rotulo('No hay sitio para bajar aquí'); return; }
    const s = sitios.sort((a, b) => a.d - b.d)[0];
    modo = 'pie'; furgo.v = 0;
    const horiz = Math.abs(s.x * T + 8 - furgo.x) > Math.abs(s.y * T + 8 - furgo.y);
    const dir = horiz ? (s.x * T + 8 > furgo.x ? 'derecha' : 'izquierda') : (s.y * T + 8 > furgo.y ? 'abajo' : 'arriba');
    Object.assign(jugador, { x: s.x, y: s.y, px: s.x * T, py: s.y * T, dir, paso: null, quieto: true });
    actualizarHud();
  }

  // Puntos del contorno de la furgo, en el mundo.
  function contorno(x, y, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), pts = [];
    for (const lx of [-14, -5, 5, 14]) for (const ly of [-8, 8]) pts.push([x + lx * c - ly * s, y + lx * s + ly * c]);
    pts.push([x + 15 * c, y + 15 * s], [x - 15 * c, y - 15 * s]);
    return pts;
  }

  function choca(x, y, ang) {
    for (const [px, py] of contorno(x, y, ang)) {
      const tx = Math.floor(px / T), ty = Math.floor(py / T);
      if (tx < 0 || ty < 0 || tx >= ancho() || ty >= alto()) {
        const lado = tx < 0 ? 'izquierda' : tx >= ancho() ? 'derecha' : ty < 0 ? 'arriba' : 'abajo';
        if (!buscarSalida(lado, lado === 'arriba' || lado === 'abajo' ? tx : ty)) return true;
        continue;
      }
      if (D.furgo[tile(tx, ty)] === undefined) return true;
      if (npcs.some((n) => n.x === tx && n.y === ty) || objetoEn(tx, ty)) return true;
    }
    return false;
  }

  function conducir(dt) {
    if (Entrada.pulsa('b')) { bajar(); return; }
    if (Entrada.pulsa('a')) {
      const c = Math.cos(furgo.ang), s = Math.sin(furgo.ang);
      const tx = Math.floor((furgo.x + c * 24) / T), ty = Math.floor((furgo.y + s * 24) / T);
      const cartel = (mapa.carteles || []).find((o) => o.x === tx && o.y === ty);
      if (cartel && !cartel.terminal && !D.pasable.includes(tile(tx, ty))) { abrirDialogo(cartel.texto.split('\n\n')); return; }
      rotulo('¡Mec-meeec!');
    }

    const suelo = D.furgo[tile(Math.floor(furgo.x / T), Math.floor(furgo.y / T))] ?? 0.5;
    const vmax = V_MAX * suelo;
    const acel = Entrada.mantiene('arriba'), freno = Entrada.mantiene('abajo');
    const giro = (Entrada.mantiene('derecha') ? 1 : 0) - (Entrada.mantiene('izquierda') ? 1 : 0);
    if (acel) furgo.v += ACEL * dt;
    if (freno) furgo.v -= (furgo.v > 0 ? FRENO : ACEL * 0.6) * dt;
    if (!acel && !freno) furgo.v -= Math.sign(furgo.v) * Math.min(Math.abs(furgo.v), ROCE * dt);
    if (furgo.v > vmax) furgo.v = Math.max(vmax, furgo.v - 300 * dt);
    if (furgo.v < V_ATRAS) furgo.v = V_ATRAS;

    const fuerza = Math.max(-1, Math.min(1, furgo.v / 60));      // gira más cuanto más rápido, y al revés marcha atrás
    const angNuevo = furgo.ang + giro * GIRO_FURGO * dt * fuerza;
    if (!choca(furgo.x, furgo.y, angNuevo)) furgo.ang = angNuevo;

    const nx = furgo.x + Math.cos(furgo.ang) * furgo.v * dt, ny = furgo.y + Math.sin(furgo.ang) * furgo.v * dt;
    if (salirPorBorde(nx, ny)) return;
    if (!choca(nx, ny, furgo.ang)) { furgo.x = nx; furgo.y = ny; }
    else if (!choca(nx, furgo.y, furgo.ang)) { furgo.x = nx; furgo.v *= 0.85; }
    else if (!choca(furgo.x, ny, furgo.ang)) { furgo.y = ny; furgo.v *= 0.85; }
    else furgo.v = -furgo.v * 0.25;

    const rapidez = Math.abs(furgo.v);
    if (rapidez > 5) {
      huella += rapidez * dt * 0.004;                              // la furgo sin mejorar contamina al andar
      if (Math.random() < dt * (4 + rapidez / 10)) {
        const c = Math.cos(furgo.ang), s = Math.sin(furgo.ang);
        humo.push({ x: furgo.x - c * 16 + (Math.random() - 0.5) * 3, y: furgo.y - s * 16, t: 0 });
      }
      pisarHierba();
    }
    if (Math.random() < dt * 3) actualizarHud();
  }

  function pisarHierba() {
    const c = Math.cos(furgo.ang), s = Math.sin(furgo.ang);
    for (const [lx, ly] of [[-10, -8], [-10, 8], [10, -8], [10, 8]]) {
      const px = furgo.x + lx * c - ly * s, py = furgo.y + lx * s + ly * c;
      const tx = Math.floor(px / T), ty = Math.floor(py / T);
      if (!D.hierbaViva.includes(tile(tx, ty))) continue;
      pisado[mapaId][`${tx},${ty}`] = 'm';
      huella += 1.5;
      for (let i = 0; i < 3; i++) ceniza.push({ x: px + (Math.random() - 0.5) * 8, y: py, t: Math.random() * 0.3 });
      if (!flags.has('aviso-cesped')) { flags.add('aviso-cesped'); rotulo('Has matado el césped. La huella de carbono sube.', 2600); }
    }
  }

  function salirPorBorde(nx, ny) {
    const mw = ancho() * T, mh = alto() * T;
    if (nx >= 0 && ny >= 0 && nx < mw && ny < mh) return false;
    const lado = nx < 0 ? 'izquierda' : nx >= mw ? 'derecha' : ny < 0 ? 'arriba' : 'abajo';
    const salida = buscarSalida(lado, Math.floor((lado === 'arriba' || lado === 'abajo' ? nx : ny) / T));
    if (salida && salida.a) {
      const otro = D.mapas[salida.a], ow = otro.filas[0].length * T, oh = otro.filas.length * T;
      const pos = { x: nx, y: ny, ang: furgo.ang, v: furgo.v };
      if (lado === 'abajo') pos.y = 18;
      if (lado === 'arriba') pos.y = oh - 18;
      if (lado === 'derecha') pos.x = 18;
      if (lado === 'izquierda') pos.x = ow - 18;
      transicion = { fase: 'sale', t: 0, a: salida.a, destino: { furgo: pos } };
    } else {
      if (salida && salida.texto && Math.abs(furgo.v) > 20) abrirDialogo([salida.texto]);
      furgo.v = -furgo.v * 0.3;
    }
    return true;
  }

  // ------------------------------------------------------------------ cámara

  function moverCamara(dt, inmediata = false) {
    let tx, ty;
    if (modo === 'furgo' && furgoAqui()) {
      tx = furgo.x + Math.cos(furgo.ang) * furgo.v * 0.45;     // mira hacia donde vas, como en los GTA de vista cenital
      ty = furgo.y + Math.sin(furgo.ang) * furgo.v * 0.45;
    } else { tx = jugador.px + 8; ty = jugador.py + 8; }
    const centrar = (pos, mapaPx, vista) => (mapaPx <= vista ? (mapaPx - vista) / 2 : Math.max(0, Math.min(mapaPx - vista, pos)));
    tx = centrar(tx - W / 2, ancho() * T, W);
    ty = centrar(ty - H / 2, alto() * T, H);
    const k = inmediata ? 1 : 1 - Math.exp(-dt * (modo === 'furgo' ? 4 : 12));
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  }

  // ------------------------------------------------------------------ diálogo (HTML encima del lienzo)

  function abrirDialogo(lineas, quien = null, alTerminar = null) {
    const txt = lineas.map((l) => l.replaceAll('{nombre}', nombre).replaceAll('{corto}', corto));
    dialogo = { lineas: txt, i: 0, chars: 0, quien, alTerminar, pintado: -1 };
    $('dialogo').hidden = false;
    const retrato = $('retrato').parentElement;
    retrato.hidden = !quien;
    if (quien) {
      $('dialogo-nombre').textContent = quien.nombre;
      const rc = $('retrato').getContext('2d');
      rc.clearRect(0, 0, 16, 16);
      if (quien.conejo) dibujarConejo(rc, 0, 0, 'abajo', 0, false);
      else dibujarPersona(rc, quien.aspecto, 0, 1, 'abajo', 0, false);
    }
  }

  function actualizarDialogo(dt) {
    const d = dialogo, linea = d.lineas[d.i];
    if (Entrada.pulsa('a') || Entrada.pulsa('b')) {
      if (d.chars < linea.length) d.chars = linea.length;
      else if (++d.i >= d.lineas.length) {
        dialogo = null; $('dialogo').hidden = true;
        if (d.alTerminar) d.alTerminar();
        return;
      } else d.chars = 0;
    }
    d.chars = Math.min(d.lineas[d.i].length, d.chars + dt * 50);
    const n = Math.floor(d.chars) + d.i * 10000;
    if (n !== d.pintado) {
      d.pintado = n;
      const el = $('dialogo-texto'), actual = d.lineas[d.i];
      el.textContent = actual.slice(0, Math.floor(d.chars));
      el.classList.toggle('completo', d.chars >= actual.length);
    }
  }

  let rotuloTimer;
  function rotulo(texto, ms = 1600) {
    const el = $('rotulo');
    el.textContent = texto; el.classList.add('visible');
    clearTimeout(rotuloTimer);
    rotuloTimer = setTimeout(() => el.classList.remove('visible'), ms);
  }

  // ------------------------------------------------------------------ dibujo

  function dibujar() {
    const cx = Math.round(cam.x), cy = Math.round(cam.y);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const x0 = Math.floor(cx / T), y0 = Math.floor(cy / T);
    for (let y = y0; y <= y0 + VH + 1; y++) {
      for (let x = x0; x <= x0 + VW + 1; x++) dibujarTile(tile(x, y), x, y, x * T - cx, y * T - cy);
    }

    for (const o of mapa.objetos || []) {
      if (flags.has(o.hace)) continue;
      const sx = o.x * T - cx, sy = o.y * T - cy, brillo = Math.floor(reloj * 3) % 2;
      r(ctx, sx + 4, sy + 6, 8, 6, '#f2f2f2'); r(ctx, sx + 4, sy + 6, 8, 2, '#d8312a');
      if (brillo) r(ctx, sx + 12, sy + 3, 2, 2, '#fff6a0');
    }

    const ents = npcs.map((n) => ({ y: n.py + 16, f: () => (n.conejo
      ? dibujarConejo(ctx, n.px - cx, n.py - cy, n.dir, n.paso ? n.pie + 1 : 0, true)
      : dibujarPersona(ctx, n.aspecto, n.px - cx, n.py - cy - 2, n.dir, n.paso ? n.pie + 1 : 0, true)) }));
    if (furgoAqui()) ents.push({ y: furgo.y + 6, f: () => dibujarFurgo(furgo.x - cx, furgo.y - cy, furgo.ang) });
    if (modo === 'pie') {
      ents.push({ y: jugador.py + 16, f: () => dibujarPersona(ctx, PROTA, jugador.px - cx, jugador.py - cy - 2,
        jugador.dir, jugador.paso ? jugador.pie + 1 : 0, true) });
    }
    ents.sort((a, b) => a.y - b.y).forEach((e) => e.f());

    for (const h of humo) {
      ctx.fillStyle = `rgba(110,110,110,${0.7 * (1 - h.t / 0.9)})`;
      const s = 2 + Math.floor(h.t * 3);
      ctx.fillRect(Math.round(h.x - cx), Math.round(h.y - cy), s, s);
    }
    for (const c of ceniza) {
      ctx.fillStyle = `rgba(70,70,70,${0.8 * (1 - c.t / 1.2)})`;
      ctx.fillRect(Math.round(c.x - cx), Math.round(c.y - cy), 1, 1);
    }

    if (mapa.tinte) { ctx.fillStyle = mapa.tinte; ctx.fillRect(0, 0, W, H); }
    if (transicion) {
      const k = Math.min(1, transicion.t / 0.18);
      ctx.fillStyle = `rgba(0,0,0,${transicion.fase === 'sale' ? k : 1 - k})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  const r = (c, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const hash = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0);
  const ARCOIRIS = ['#e43b3b', '#f08a24', '#f3d03b', '#4cb84a', '#2f8fd8', '#4b3cc0', '#a43cc0'];
  const ASFALTO = '#4a4a52', RAYA = '#e8c547';
  const esCarretera = (ch) => '=|+AX'.includes(ch);

  function suelo(x, y, sx, sy, ch) {
    if (ch === '-') {
      r(ctx, sx, sy, 16, 16, '#b9ad94'); r(ctx, sx, sy, 16, 1, '#a89c82'); r(ctx, sx, sy, 1, 16, '#a89c82');
    } else if (esCarretera(ch)) {
      r(ctx, sx, sy, 16, 16, ASFALTO);
    } else if (ch === '_') {
      r(ctx, sx, sy, 16, 16, '#c08a50'); r(ctx, sx, sy + 7, 16, 1, '#a87440'); r(ctx, sx + (y % 2 ? 4 : 11), sy, 1, 7, '#a87440');
    } else if (ch === 'm') {
      r(ctx, sx, sy, 16, 16, '#8a7f5a');
      const h = hash(x, y);
      for (let k = 0; k < 4; k++) r(ctx, sx + ((h >>> (k * 4)) & 15), sy + ((h >>> (k * 4 + 12)) & 15), 1, 1, '#5d5540');
    } else {
      r(ctx, sx, sy, 16, 16, '#7a9a3c');
      const h = hash(x, y);
      for (let k = 0; k < 3; k++) r(ctx, sx + ((h >>> (k * 4)) & 15), sy + ((h >>> (k * 4 + 12)) & 15), 1, 1, '#5f7f2c');
    }
  }

  function barandilla(x, y, sx, sy) {
    if (tile(x - 1, y) === '~') r(ctx, sx, sy, 2, 16, '#c9a56b');
    if (tile(x + 1, y) === '~') r(ctx, sx + 14, sy, 2, 16, '#c9a56b');
    if (tile(x, y - 1) === '~') r(ctx, sx, sy, 16, 2, '#c9a56b');
    if (tile(x, y + 1) === '~') r(ctx, sx, sy + 14, 16, 2, '#c9a56b');
  }

  function dibujarTile(ch, x, y, sx, sy) {
    switch (ch) {
      case '.': case '-': case '_': case 'm': suelo(x, y, sx, sy, ch); break;
      case 'F': {
        suelo(x, y, sx, sy, '.');
        const h = hash(x, y);
        ['#f06292', '#fff176', '#ffffff'].forEach((c, k) => r(ctx, sx + 2 + ((h >>> (k * 5)) % 12), sy + 2 + ((h >>> (k * 5 + 3)) % 12), 2, 2, c));
        break;
      }
      case 'T':
        suelo(x, y, sx, sy, '.');
        r(ctx, sx + 7, sy + 11, 2, 4, '#6b4a24');
        r(ctx, sx + 2, sy + 2, 12, 9, '#46603a'); r(ctx, sx + 3, sy + 1, 10, 11, '#46603a');
        r(ctx, sx + 4, sy + 3, 4, 3, '#5c7a4a');
        break;
      case '=':                       // carretera horizontal: raya discontinua entre carriles
        suelo(x, y, sx, sy, '=');
        if (tile(x, y - 1) === '=' && x % 2 === 0) r(ctx, sx + 3, sy - 1, 10, 2, RAYA);
        if (tile(x, y - 1) === '-') r(ctx, sx, sy, 16, 1, '#7a7a80');
        if (tile(x, y + 1) === '-') r(ctx, sx, sy + 15, 16, 1, '#7a7a80');
        barandilla(x, y, sx, sy);
        break;
      case '|':                       // carretera vertical
        suelo(x, y, sx, sy, '|');
        if (tile(x - 1, y) === '|' && y % 2 === 0) r(ctx, sx - 1, sy + 3, 2, 10, RAYA);
        if (tile(x - 1, y) === '-') r(ctx, sx, sy, 1, 16, '#7a7a80');
        if (tile(x + 1, y) === '-') r(ctx, sx + 15, sy, 1, 16, '#7a7a80');
        barandilla(x, y, sx, sy);
        break;
      case '+':
        suelo(x, y, sx, sy, '+');
        break;
      case 'A':
        suelo(x, y, sx, sy, 'A');
        if (x % 2 === 0) r(ctx, sx, sy + 2, 1, 12, '#d8d8d8');
        break;
      case 'X':
        suelo(x, y, sx, sy, 'X');
        r(ctx, sx + 6, sy, 4, 16, '#555');
        for (let i = 0; i < 8; i++) r(ctx, sx + 7, sy + i * 2, 2, 2, i % 2 ? '#f2f2f2' : '#d8312a');
        break;
      case '#': case 'L': {
        const ladrillo = ch === 'L';
        r(ctx, sx, sy, 16, 16, ladrillo ? '#9a5a3c' : '#8a8d96');
        if (ladrillo) { r(ctx, sx, sy + 5, 16, 1, '#7a4430'); r(ctx, sx, sy + 11, 16, 1, '#7a4430'); }
        r(ctx, sx + 4, sy + 3, 8, 7, '#5fd0f0'); r(ctx, sx + 4, sy + 3, 8, 1, '#3a9fc0');
        if (!'#LD'.includes(tile(x, y + 1))) r(ctx, sx, sy + 14, 16, 2, ladrillo ? '#6a3a28' : '#6c6f78');
        break;
      }
      case 'R':
        for (let i = 0; i < 16; i++) r(ctx, sx + i, sy, 1, 16, ARCOIRIS[Math.floor((x * 16 + i) / 12) % 7]);
        break;
      case 'D': {
        const vecino = tile(x - 1, y);
        if ('RL#'.includes(vecino)) dibujarTile(vecino, x, y, sx, sy); else r(ctx, sx, sy, 16, 16, '#8a8d96');
        r(ctx, sx + 3, sy + 2, 10, 14, '#5a3a1c'); r(ctx, sx + 10, sy + 9, 1, 1, '#f3c53b');
        break;
      }
      case 'S': {
        const acera = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tile(x + dx, y + dy) === '-');
        suelo(x, y, sx, sy, acera ? '-' : '.');
        r(ctx, sx + 7, sy + 9, 2, 6, '#6b4a24'); r(ctx, sx + 2, sy + 3, 12, 7, '#c9a56b');
        r(ctx, sx + 4, sy + 5, 8, 1, '#6b4a24'); r(ctx, sx + 4, sy + 7, 6, 1, '#6b4a24');
        break;
      }
      case '~': {
        r(ctx, sx, sy, 16, 16, '#3b6f8f');
        const o = Math.floor(reloj * 4 + x * 3 + y * 5);
        r(ctx, sx + (o % 12), sy + 4, 4, 1, '#6aa0bf'); r(ctx, sx + ((o + 7) % 12), sy + 11, 4, 1, '#6aa0bf');
        break;
      }
      case 'O':
        suelo(x, y, sx, sy, '-');
        r(ctx, sx + 2, sy + 2, 12, 12, '#8f8f8f'); r(ctx, sx + 4, sy + 4, 8, 8, '#9a8f74');
        break;
      case 'W':
        r(ctx, sx, sy, 16, 16, '#d9c9a3'); r(ctx, sx, sy + 13, 16, 3, '#a8916a');
        break;
      case 'N':
        dibujarTile('W', x, y, sx, sy);
        r(ctx, sx + 1, sy + 2, 14, 10, '#8a6a3a'); r(ctx, sx + 2, sy + 3, 12, 8, '#c9a56b');
        r(ctx, sx + 3, sy + 4, 4, 3, '#fff'); r(ctx, sx + 8, sy + 5, 5, 4, '#fff6a0');
        break;
      case 'P':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 1, sy + 7, 14, 8, '#7a5230'); r(ctx, sx + 4, sy + 1, 8, 6, '#222');
        r(ctx, sx + 5, sy + 2, 6, 4, '#3fa9f5'); r(ctx, sx + 7, sy + 7, 2, 1, '#222');
        break;
      case 'K':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx, sy + 3, 16, 11, '#6b4a24'); r(ctx, sx, sy + 3, 16, 3, '#9a7040');
        break;
      case 'M':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 1, sy + 3, 14, 10, '#8a5a30'); r(ctx, sx + 4, sy + 6, 3, 3, '#f2f2f2');
        break;
      case 'E':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 2, sy + 3, 12, 11, '#b33a3a'); r(ctx, sx + 3, sy + 4, 10, 1, '#d45a5a');
        break;
      default:
        r(ctx, sx, sy, 16, 16, '#000');
    }
  }

  // Protagonista: pelo verde de punta y camiseta arcoíris, como en el boceto del pitch.
  const PROTA = { pelo: '#4fd04a', punta: true, piel: '#f1c79a', camisa: 'arcoiris', pantalon: '#2f3f8a' };

  function dibujarPersona(c, a, x, y, dir, fase, sombra) {
    x = Math.round(x); y = Math.round(y);
    const bote = fase ? 1 : 0;
    if (sombra) r(c, x + 3, y + 15, 10, 2, 'rgba(0,0,0,.25)');
    const izq = fase === 1 ? 2 : 3, der = fase === 2 ? 2 : 3;
    r(c, x + 5, y + 12, 2, izq, a.pantalon); r(c, x + 9, y + 12, 2, der, a.pantalon);
    y -= bote;
    if (a.camisa === 'arcoiris') ARCOIRIS.slice(0, 5).forEach((col, i) => r(c, x + 4, y + 7 + i, 8, 1, col));
    else r(c, x + 4, y + 7, 8, 5, a.camisa);
    r(c, x + 3, y + 8, 1, 3, a.piel); r(c, x + 12, y + 8, 1, 3, a.piel);
    r(c, x + 5, y + 2, 6, 5, a.piel);
    if (dir === 'arriba') {
      r(c, x + 4, y + 1, 8, 6, a.pelo);
      if (a.largo) r(c, x + 4, y + 7, 8, 3, a.pelo);
    } else {
      r(c, x + 4, y + 1, 8, 2, a.pelo);
      if (dir !== 'derecha') r(c, x + 4, y + 3, 1, a.largo ? 7 : 3, a.pelo);
      if (dir !== 'izquierda') r(c, x + 11, y + 3, 1, a.largo ? 7 : 3, a.pelo);
      if (dir === 'izquierda') r(c, x + 9, y + 3, 3, a.largo ? 7 : 3, a.pelo);
      if (dir === 'derecha') r(c, x + 4, y + 3, 3, a.largo ? 7 : 3, a.pelo);
      const ojo = '#1d1b24';
      if (dir === 'abajo') {
        r(c, x + 6, y + 4, 1, 1, ojo);
        if (a.parche) r(c, x + 8, y + 4, 3, 2, '#111'); else r(c, x + 9, y + 4, 1, 1, ojo);
      } else if (dir === 'izquierda') r(c, x + 5, y + 4, 1, 1, ojo);
      else if (a.parche) r(c, x + 9, y + 4, 2, 2, '#111'); else r(c, x + 10, y + 4, 1, 1, ojo);
    }
    if (a.punta) { r(c, x + 5, y, 1, 1, a.pelo); r(c, x + 8, y, 1, 1, a.pelo); r(c, x + 10, y, 1, 1, a.pelo); }
    if (a.cinta) r(c, x + 4, y + 2, 8, 1, a.cinta);
    if (a.gorra) {
      r(c, x + 4, y + 1, 8, 2, a.gorra);
      if (dir === 'abajo') r(c, x + 4, y + 3, 8, 1, a.gorra);
      if (dir === 'izquierda') r(c, x + 2, y + 2, 3, 1, a.gorra);
      if (dir === 'derecha') r(c, x + 11, y + 2, 3, 1, a.gorra);
    }
  }

  function dibujarConejo(c, x, y, dir, fase, sombra) {
    x = Math.round(x); y = Math.round(y) - (fase ? 1 : 0);
    const izq = dir === 'izquierda';
    const f = (dx, w) => (izq ? 16 - dx - w : dx);
    if (sombra) r(c, x + 3, y + 14 + (fase ? 1 : 0), 10, 2, 'rgba(0,0,0,.25)');
    r(c, x + f(3, 8), y + 9, 8, 5, '#f4f4f4');
    r(c, x + f(9, 5), y + 6, 5, 5, '#f4f4f4');
    r(c, x + f(10, 1), y + 2, 1, 4, '#f4f4f4'); r(c, x + f(12, 1), y + 3, 1, 3, '#f4f4f4');
    r(c, x + f(12, 1), y + 8, 1, 1, '#e05a7a');
    r(c, x + f(2, 2), y + 10, 2, 2, '#ffffff');
  }

  // La furgo vista desde arriba (morro hacia la derecha), pintada una vez y girada al dibujar.
  function crearSpriteFurgo() {
    const cv = document.createElement('canvas');
    cv.width = 32; cv.height = 20;
    const c = cv.getContext('2d');
    [[5, 0], [22, 0], [5, 18], [22, 18]].forEach(([x, y]) => r(c, x, y, 6, 2, '#1d1b24'));   // ruedas
    r(c, 1, 1, 30, 18, '#d8312a');                              // carrocería
    r(c, 25, 2, 5, 16, '#2fb6e6'); r(c, 25, 2, 5, 1, '#9fe3f7'); // parabrisas
    r(c, 30, 3, 1, 3, '#fff6a0'); r(c, 30, 14, 1, 3, '#fff6a0'); // faros
    r(c, 1, 2, 2, 16, '#a7adb5');                               // trasera gris (del boceto)
    r(c, 6, 4, 17, 12, '#e8483a');                              // techo
    ARCOIRIS.forEach((col, i) => r(c, 9 + i * 2, 7, 2, 6, col)); // franja arcoíris en el techo
    r(c, 24, 0, 2, 2, '#d8312a'); r(c, 24, 18, 2, 2, '#d8312a'); // retrovisores
    return cv;
  }

  function dibujarFurgo(x, y, ang) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y) + 2);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.fillRect(-15, -9, 30, 18);
    ctx.restore();
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(ang);
    ctx.drawImage(spriteFurgo, -16, -10);
    ctx.restore();
  }

  // Solo en local: estado y teletransporte para las pruebas automáticas. En la web publicada no existe.
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    window.__caravan = {
      estado: () => ({ mapa: mapaId, modo, dialogo: !!dialogo, jugador: { x: jugador.x, y: jugador.y, dir: jugador.dir },
        furgo: { mapa: furgo.mapa, x: Math.round(furgo.x), y: Math.round(furgo.y), ang: +furgo.ang.toFixed(2), v: Math.round(furgo.v) },
        flags: [...flags], huella: Math.round(huella) }),
      ir: (id, x, y, dir = 'abajo') => { modo = 'pie'; cargar(id, { x, y, dir }); },
      furgoA: (id, x, y, ang = 0) => { Object.assign(furgo, { mapa: id, x, y, ang, v: 0 }); },
    };
  }

  // ------------------------------------------------------------------ puerta: al final, cuando todo está declarado

  function abrir() {
    $('puerta').hidden = true;
    $('juego').hidden = false;
    arrancar();
  }

  if (guardado.get(LLAVE) === window.CARAVAN_CLAVE) abrir();
  $('form-clave').addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = await huellaClave($('clave').value);
    if (h === window.CARAVAN_CLAVE) { guardado.set(LLAVE, h); abrir(); }
    else { $('clave-error').hidden = false; $('clave').select(); }
  });
})();
