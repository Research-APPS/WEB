// CAR(A)VAN · motor de la fase de prueba: rejilla, cámara, puertas, diálogos y furgo.
// Sin imágenes: todo se dibuja con rectángulos para que la página pese unos pocos KB.
(() => {
  'use strict';

  const D = window.CARAVAN;
  const T = 16, VW = 15, VH = 11;               // 240 × 176 px internos
  const PASO_PIE = 0.2, PASO_FURGO = 0.11, GIRO = 0.09;
  const DIRS = { arriba: [0, -1], abajo: [0, 1], izquierda: [-1, 0], derecha: [1, 0] };
  const OPUESTA = { arriba: 'abajo', abajo: 'arriba', izquierda: 'derecha', derecha: 'izquierda' };
  const $ = (id) => document.getElementById(id);

  // ------------------------------------------------------------------ clave

  const LLAVE = 'caravan-clave';
  const guardado = {
    get: (k, s = localStorage) => { try { return s.getItem(k); } catch (e) { return null; } },
    set: (k, v, s = localStorage) => { try { s.setItem(k, v); } catch (e) { /* modo privado */ } },
  };

  async function huella(texto) {
    const datos = new TextEncoder().encode(texto.trim().toLowerCase());
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', datos);
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return sha256(datos);   // http sin localhost (p. ej. probando en el móvil por la red de casa)
  }

  function sha256(bytes) {
    const K = [], H = [];
    const primo = (n) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
    for (let n = 2, i = 0; i < 64; n++) {
      if (!primo(n)) continue;
      if (i < 8) H[i] = (Math.pow(n, 1 / 2) * 2 ** 32) | 0;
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
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
    }
    return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function abrir() {
    $('puerta').hidden = true;
    $('juego').hidden = false;
    arrancar();
  }


  // ------------------------------------------------------------------ entrada: teclado, mando y táctil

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
      const n = TECLAS[e.key]; if (!n || $('juego').hidden) return;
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
      dir() {
        if (ultima && ahora[ultima]) return ultima;
        return ['arriba', 'abajo', 'izquierda', 'derecha'].find((n) => ahora[n]) || null;
      },
    };
    // ------------------------------------------------------------------ puerta: al final, cuando todo está declarado

  if (guardado.get(LLAVE) === window.CARAVAN_CLAVE) abrir();
  $('form-clave').addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = await huella($('clave').value);
    if (h === window.CARAVAN_CLAVE) { guardado.set(LLAVE, h); abrir(); }
    else { $('clave-error').hidden = false; $('clave').select(); }
  });
})();

  // ------------------------------------------------------------------ estado

  let ctx, mapa, mapaId, jugador, furgo, npcs = [], humo = [];
  let modo = 'pie', dialogo = null, transicion = null, reloj = 0, nombre, corto;
  const flags = new Set();

  function arrancar() {
    if (ctx) return;
    const lienzo = $('lienzo');
    ctx = lienzo.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ajustar();
    window.addEventListener('resize', ajustar);

    nombre = guardado.get('caravan-nombre', sessionStorage);
    if (!nombre || !D.nombres.includes(nombre)) {
      nombre = D.nombres[Math.floor(Math.random() * D.nombres.length)];
      guardado.set('caravan-nombre', nombre, sessionStorage);
    }
    corto = nombre.split(' ')[0];

    furgo = { ...D.furgo, px: D.furgo.x * T, py: D.furgo.y * T };
    jugador = { x: 0, y: 0, px: 0, py: 0, dir: 'abajo', paso: null, pie: 0, quieto: true, espera: 0 };
    cargar(D.inicio.mapa, D.inicio.x, D.inicio.y, D.inicio.dir);
    rotulo(`Hoy eres: ${nombre}`, 2600);
    setTimeout(() => rotulo(mapa.nombre), 2800);

    let previo = performance.now();
    const bucle = (ms) => {
      const dt = Math.min(0.05, (ms - previo) / 1000); previo = ms;
      actualizar(dt); dibujar();
      requestAnimationFrame(bucle);
    };
    requestAnimationFrame(bucle);
  }

  function ajustar() {
    const tactil = matchMedia('(pointer: coarse)').matches;
    const ancho = window.innerWidth - 16, alto = window.innerHeight - (tactil ? 230 : 70);
    let s = Math.min(ancho / (VW * T), alto / (VH * T));
    s = s >= 2 ? Math.floor(s) : Math.max(1, s);
    $('lienzo').style.width = `${VW * T * s}px`;
    $('lienzo').style.height = `${VH * T * s}px`;
  }

  function cargar(id, x, y, dir) {
    mapaId = id; mapa = D.mapas[id];
    Object.assign(jugador, { x, y, px: x * T, py: y * T, dir, paso: null });
    npcs = (mapa.npcs || []).map((n) => ({
      ...n, x0: n.x, y0: n.y, px: n.x * T, py: n.y * T, paso: null, pie: 0, espera: 1 + Math.random() * 2,
    }));
    humo = [];
  }

  const ancho = () => mapa.filas[0].length;
  const alto = () => mapa.filas.length;
  const tile = (x, y) => (y >= 0 && y < alto() && x >= 0 && x < ancho()) ? mapa.filas[y][x] : ' ';
  const furgoAqui = () => furgo.mapa === mapaId;

  function ocupado(x, y, quien) {
    if (quien !== jugador && jugador.x === x && jugador.y === y) return true;
    if (modo === 'pie' && furgoAqui() && furgo.x === x && furgo.y === y) return true;
    return npcs.some((n) => n !== quien && n.x === x && n.y === y);
  }

  function libre(x, y, quien, enFurgo = false) {
    const ch = tile(x, y);
    return (enFurgo ? D.furgoPasable : D.pasable).includes(ch) && !ocupado(x, y, quien);
  }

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

  // ------------------------------------------------------------------ lógica

  function actualizar(dt) {
    reloj += dt;
    Entrada.actualizar();

    if (transicion) {
      transicion.t += dt;
      if (transicion.fase === 'sale' && transicion.t >= 0.18) {
        const p = transicion.puerta;
        cargar(p.a, p.ax, p.ay, p.dir);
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

    if (dialogo) { actualizarDialogo(dt); return; }

    if (jugador.paso) {
      if (modo === 'furgo' && Math.random() < dt * 14) {
        const [dx, dy] = DIRS[jugador.dir];
        humo.push({ x: jugador.px + 8 - dx * 9, y: jugador.py + 10 - dy * 6, t: 0 });
      }
      avanzarPaso(jugador, dt);
      if (modo === 'furgo') Object.assign(furgo, { x: jugador.x, y: jugador.y, px: jugador.px, py: jugador.py, dir: jugador.dir });
      if (jugador.paso) return;
    }

    if (Entrada.pulsa('a')) { interactuar(); return; }
    if (Entrada.pulsa('b') && modo === 'furgo') { bajar(); return; }

    const d = Entrada.dir();
    if (!d) { jugador.quieto = true; jugador.espera = 0; return; }
    if (jugador.quieto && d !== jugador.dir) {           // un toque solo gira, como en los RPG de rejilla
      jugador.dir = d; jugador.espera = GIRO; jugador.quieto = false;
      if (modo === 'furgo') furgo.dir = d;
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
    if (modo === 'pie') {
      const puerta = (mapa.puertas || []).find((p) => p.x === nx && p.y === ny);
      if (puerta) { transicion = { fase: 'sale', t: 0, puerta }; return; }
    }
    if (libre(nx, ny, jugador, modo === 'furgo')) andar(jugador, dir, modo === 'furgo' ? PASO_FURGO : PASO_PIE);
    else jugador.espera = 0.12;                           // chocar no repite el intento en cada fotograma
    if (modo === 'furgo') furgo.dir = dir;
  }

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
    if (modo === 'furgo') {
      const c = (mapa.carteles || []).find((o) => o.x === x && o.y === y);
      if (c) abrirDialogo(c.texto.split('\n\n')); else rotulo('Al volante. B para bajar.');
      return;
    }

    const npc = npcs.find((n) => n.x === x && n.y === y);
    if (npc) {
      if (!npc.paso) npc.dir = OPUESTA[jugador.dir];
      const d = npc.dialogos.find((o) => cumple(o.si)) || npc.dialogos[npc.dialogos.length - 1];
      abrirDialogo(d.lineas, npc, () => { if (d.hace) { flags.add(d.hace); alHacer(d.hace); } });
      return;
    }
    if (furgoAqui() && furgo.x === x && furgo.y === y) {
      if (!flags.has('llaves')) abrirDialogo(['La furgo del tío Pedro. Está cerrada con llave.']);
      else subir();
      return;
    }
    const cartel = (mapa.carteles || []).find((c) => c.x === x && c.y === y);
    if (cartel) { abrirDialogo(cartel.texto.split('\n\n')); return; }
    const texto = D.textoTile[tile(x, y)];
    if (texto) abrirDialogo([texto]);
  }

  function cumple(cond) {
    if (!cond) return true;
    return cond.startsWith('!') ? !flags.has(cond.slice(1)) : flags.has(cond);
  }

  function alHacer(flag) {
    if (flag === 'llaves') rotulo('Tienes las llaves de la furgo', 2200);
  }

  function subir() {
    modo = 'furgo';
    Object.assign(jugador, { x: furgo.x, y: furgo.y, px: furgo.px, py: furgo.py, dir: furgo.dir });
    rotulo(flags.has('conducido') ? 'Al volante' : 'Al volante. Solo por carretera. B para bajar.', 2400);
    flags.add('conducido');
  }

  function bajar() {
    const orden = [jugador.dir, 'arriba', 'abajo', 'izquierda', 'derecha'];
    for (const dir of orden) {
      const [dx, dy] = DIRS[dir];
      const x = furgo.x + dx, y = furgo.y + dy;
      if (!libre(x, y, jugador)) continue;
      modo = 'pie';
      Object.assign(jugador, { x, y, px: x * T, py: y * T, dir });
      return;
    }
    rotulo('No hay sitio para bajar aquí');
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
      const r = $('retrato').getContext('2d');
      r.clearRect(0, 0, 16, 16);
      if (quien.conejo) dibujarConejo(r, 0, 0, 'abajo', 0, false);
      else dibujarPersona(r, quien.aspecto, 0, 1, 'abajo', 0, false);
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
    const W = VW * T, H = VH * T;
    const centrar = (pos, mapaPx, vista) => (mapaPx <= vista ? (mapaPx - vista) / 2 : Math.max(0, Math.min(mapaPx - vista, pos)));
    const cx = Math.round(centrar(jugador.px + 8 - W / 2, ancho() * T, W));
    const cy = Math.round(centrar(jugador.py + 8 - H / 2, alto() * T, H));

    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const x0 = Math.floor(cx / T), y0 = Math.floor(cy / T);
    for (let y = y0; y <= y0 + VH + 1; y++) {
      for (let x = x0; x <= x0 + VW + 1; x++) dibujarTile(tile(x, y), x, y, x * T - cx, y * T - cy);
    }

    const ents = npcs.map((n) => ({ y: n.py, f: () => n.conejo
      ? dibujarConejo(ctx, n.px - cx, n.py - cy, n.dir, n.paso ? n.pie + 1 : 0, true)
      : dibujarPersona(ctx, n.aspecto, n.px - cx, n.py - cy - 2, n.dir, n.paso ? n.pie + 1 : 0, true) }));
    if (furgoAqui()) ents.push({ y: furgo.py, f: () => dibujarFurgo(furgo.px - cx, furgo.py - cy, furgo.dir) });
    if (modo === 'pie') {
      ents.push({ y: jugador.py, f: () => dibujarPersona(ctx, PROTA, jugador.px - cx, jugador.py - cy - 2,
        jugador.dir, jugador.paso ? jugador.pie + 1 : 0, true) });
    }
    ents.sort((a, b) => a.y - b.y).forEach((e) => e.f());

    for (const h of humo) {
      ctx.fillStyle = `rgba(110,110,110,${0.7 * (1 - h.t / 0.9)})`;
      const s = 2 + Math.floor(h.t * 3);
      ctx.fillRect(Math.round(h.x - cx), Math.round(h.y - cy), s, s);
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

  function suelo(x, y, sx, sy, ch) {
    if (ch === '-') {
      r(ctx, sx, sy, 16, 16, '#b9ad94'); r(ctx, sx, sy, 16, 1, '#a89c82'); r(ctx, sx, sy, 1, 16, '#a89c82');
    } else if (ch === '=') {
      r(ctx, sx, sy, 16, 16, '#4a4a52');
    } else if (ch === '_') {
      r(ctx, sx, sy, 16, 16, '#c08a50'); r(ctx, sx, sy + 7, 16, 1, '#a87440'); r(ctx, sx + (y % 2 ? 4 : 11), sy, 1, 7, '#a87440');
    } else {
      r(ctx, sx, sy, 16, 16, '#7a9a3c');
      const h = hash(x, y);
      for (let k = 0; k < 3; k++) r(ctx, sx + ((h >>> (k * 4)) & 15), sy + ((h >>> (k * 4 + 12)) & 15), 1, 1, '#5f7f2c');
    }
  }

  function dibujarTile(ch, x, y, sx, sy) {
    switch (ch) {
      case '.': case '-': case '_': suelo(x, y, sx, sy, ch); break;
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
      case '=': {
        suelo(x, y, sx, sy, '=');
        const horiz = '=X'.includes(tile(x - 1, y)) || '=X'.includes(tile(x + 1, y));
        const vert = tile(x, y - 1) === '=' || tile(x, y + 1) === '=';
        if (horiz && !vert && x % 2 === 0) r(ctx, sx + 3, sy + 7, 10, 2, '#e8c547');
        if (vert && !horiz && y % 2 === 0) r(ctx, sx + 7, sy + 3, 2, 10, '#e8c547');
        if (tile(x - 1, y) === '~') r(ctx, sx, sy, 2, 16, '#c9a56b');
        if (tile(x + 1, y) === '~') r(ctx, sx + 14, sy, 2, 16, '#c9a56b');
        break;
      }
      case 'X':
        suelo(x, y, sx, sy, '=');
        for (let i = 0; i < 7; i++) r(ctx, sx + 1 + i * 2, sy + 6, 2, 3, i % 2 ? '#f2f2f2' : '#d8312a');
        r(ctx, sx + 1, sy + 6, 1, 8, '#555'); r(ctx, sx + 14, sy + 6, 1, 8, '#555');
        break;
      case '#': {
        r(ctx, sx, sy, 16, 16, '#8a8d96');
        r(ctx, sx + 4, sy + 4, 8, 7, '#5fd0f0'); r(ctx, sx + 4, sy + 4, 8, 1, '#3a9fc0');
        if (!'#D'.includes(tile(x, y + 1))) r(ctx, sx, sy + 14, 16, 2, '#6c6f78');
        break;
      }
      case 'R':
        for (let i = 0; i < 16; i++) r(ctx, sx + i, sy, 1, 16, ARCOIRIS[Math.floor((x * 16 + i) / 12) % 7]);
        break;
      case 'D': {
        const vecino = tile(x - 1, y);
        if (vecino === 'R') dibujarTile('R', x, y, sx, sy); else r(ctx, sx, sy, 16, 16, '#8a8d96');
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
      case 'P':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 1, sy + 7, 14, 8, '#7a5230'); r(ctx, sx + 4, sy + 1, 8, 6, '#222');
        r(ctx, sx + 5, sy + 2, 6, 4, '#3fa9f5'); r(ctx, sx + 7, sy + 7, 2, 1, '#222');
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
    // piernas
    const izq = fase === 1 ? 2 : 3, der = fase === 2 ? 2 : 3;
    r(c, x + 5, y + 12, 2, izq, a.pantalon); r(c, x + 9, y + 12, 2, der, a.pantalon);
    y -= bote;
    // cuerpo
    if (a.camisa === 'arcoiris') ARCOIRIS.slice(0, 5).forEach((col, i) => r(c, x + 4, y + 7 + i, 8, 1, col));
    else r(c, x + 4, y + 7, 8, 5, a.camisa);
    r(c, x + 3, y + 8, 1, 3, a.piel); r(c, x + 12, y + 8, 1, 3, a.piel);
    // cabeza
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

  function dibujarFurgo(x, y, dir) {
    x = Math.round(x); y = Math.round(y);
    r(ctx, x + 1, y + 14, 14, 2, 'rgba(0,0,0,.3)');
    if (dir === 'izquierda' || dir === 'derecha') {
      const der = dir === 'derecha';
      r(ctx, x + 1, y + 4, 14, 9, '#d8312a'); r(ctx, x + 1, y + 4, 14, 1, '#f05a4a');
      r(ctx, x + (der ? 10 : 2), y + 5, 4, 4, '#2fb6e6');
      r(ctx, x + (der ? 1 : 13), y + 6, 2, 6, '#a7adb5');
      r(ctx, x + 3, y + 12, 3, 3, '#f3c53b'); r(ctx, x + 10, y + 12, 3, 3, '#f3c53b');
    } else {
      const arr = dir === 'arriba';
      r(ctx, x + 3, y + 1, 10, 14, '#d8312a');
      r(ctx, x + 4, y + (arr ? 2 : 10), 8, 3, '#2fb6e6');
      r(ctx, x + 4, y + (arr ? 12 : 1), 8, 2, '#a7adb5');
      [[2, 3], [13, 3], [2, 10], [13, 10]].forEach(([dx, dy]) => r(ctx, x + dx, y + dy, 1, 3, '#f3c53b'));
    }
  }
  // ------------------------------------------------------------------ puerta: al final, cuando todo está declarado

  if (guardado.get(LLAVE) === window.CARAVAN_CLAVE) abrir();
  $('form-clave').addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = await huella($('clave').value);
    if (h === window.CARAVAN_CLAVE) { guardado.set(LLAVE, h); abrir(); }
    else { $('clave-error').hidden = false; $('clave').select(); }
  });
})();
