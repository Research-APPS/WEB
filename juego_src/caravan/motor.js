// CAR(A)VAN · motor de la fase beta: a pie por casillas, en furgo libre (vista cenital), sigilo, escenas.
// Sin imágenes: todo se dibuja con rectángulos para que la página pese pocos KB.
// Las escenas (aventura gráfica, pelea, ajedrez, despiece) viven en sus propios archivos y se registran en
// window.CaravanEscenas; el motor les presta el lienzo, la entrada y los flags.
(() => {
  'use strict';

  const D = window.CARAVAN;
  const T = 16, VW = 15, VH = 11, W = VW * T, H = VH * T;     // 240 × 176 px internos
  const PASO_PIE = 0.2, PASO_BICI = 0.11, GIRO = 0.09;
  const DIRS = { arriba: [0, -1], abajo: [0, 1], izquierda: [-1, 0], derecha: [1, 0] };
  const OPUESTA = { arriba: 'abajo', abajo: 'arriba', izquierda: 'derecha', derecha: 'izquierda' };
  // Furgo: medidas en píxeles y conducción.
  const LARGO = 30, ANCHO = 18, V_MAX = 150, V_ATRAS = -55, ACEL = 220, FRENO = 330, ROCE = 120, GIRO_FURGO = 2.8;
  // Huella de carbono por píxel recorrido, sin y con hidrógeno; lo que baja por segundo en bici.
  const HUELLA_GASOIL = 0.007, HUELLA_H2 = 0.0008, BICI_LIMPIA = 1.5, HUELLA_POR_CONEJO = 6;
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
      if (e.target && e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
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
      soltarTodo() { for (const k in teclado) teclado[k] = false; for (const k in tactil) tactil[k] = false; ahora = {}; antes = {}; },
      dir() {
        if (ultima && ahora[ultima]) return ultima;
        return ['arriba', 'abajo', 'izquierda', 'derecha'].find((n) => ahora[n]) || null;
      },
    };
  })();

  // ------------------------------------------------------------------ estado

  let ctx, mapa, mapaId, jugador, furgo, npcs = [], humo = [], ceniza = [], cambios = {}, conejos = [];
  let modo = 'pie', enBici = false, dialogo = null, transicion = null, escena = null, reloj = 0, nombre, corto, huella = 0;
  let carga = null, proyectil = null, contaminado = 0;   // contaminado: huella de gasoil que aún no ha matado conejos
  const cam = { x: 0, y: 0 };
  const flags = new Set();
  const pisado = {};          // mapa → { "x,y": tile }: césped muerto, charcos limpios
  const sueltos = {};         // mapa → [{x, y}]: lo que has lanzado y sigue en el suelo
  const conejosVivos = {};    // mapa → cuántos conejos mutantes quedan
  const inventario = { lanzables: 0 };
  let spriteFurgo;

  function arrancar() {
    if (ctx) return;
    const lienzo = $('lienzo');
    ctx = lienzo.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    spriteFurgo = crearSpriteFurgo();
    ajustar();
    window.addEventListener('resize', ajustar);
    window.addEventListener('orientationchange', () => setTimeout(ajustar, 200));
    lienzo.addEventListener('pointerdown', (e) => {
      if (!escena || !escena.clic) return;
      const r = lienzo.getBoundingClientRect();
      escena.clic((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height);
    });

    const partida = leerPartida();
    nombre = partida ? partida.nombre : D.nombres[Math.floor(Math.random() * D.nombres.length)];
    corto = nombre.split(' ')[0];

    furgo = { ...D.furgoInicio, v: 0 };
    jugador = { x: 0, y: 0, px: 0, py: 0, dir: 'abajo', paso: null, pie: 0, quieto: true, espera: 0 };
    if (partida) {
      restaurar(partida);
      rotulo(`Partida recuperada: ${nombre}`, 2600);
    } else {
      cargar(D.inicio.mapa, { x: D.inicio.x, y: D.inicio.y, dir: D.inicio.dir });
      rotulo(`Hoy eres: ${nombre}`, 2600);
    }
    setTimeout(() => rotulo(mapa.nombre), 2800);
    actualizarHud();
    pedirPersistencia();
    setInterval(guardarPartida, 2000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) guardarPartida(); });
    window.addEventListener('pagehide', guardarPartida);
    const botonMusica = $('musica-boton');
    const pintarMusica = () => {
      const on = !window.CaravanMusica || window.CaravanMusica.activa;
      botonMusica.textContent = on ? '♪ Música' : '♪ Sin música';
      botonMusica.setAttribute('aria-pressed', String(on));
    };
    pintarMusica();
    botonMusica.addEventListener('click', () => { if (window.CaravanMusica) { window.CaravanMusica.alternar(); pintarMusica(); } botonMusica.blur(); });
    ['keydown', 'pointerdown', 'touchend'].forEach((ev) => window.addEventListener(ev, () => window.CaravanMusica && window.CaravanMusica.desbloquear(), { passive: true }));
    $('reiniciar').addEventListener('click', () => {
      if (!confirm('¿Borrar la partida guardada y empezar de cero?')) return;
      borrando = true;
      try { localStorage.removeItem(PARTIDA); } catch (e) { /* nada */ }
      location.reload();
    });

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
    sueltos[id] = sueltos[id] || [];
    recalcularCambios();
    if (destino.furgo) {
      Object.assign(furgo, destino.furgo, { mapa: id });
    } else {
      Object.assign(jugador, { x: destino.x, y: destino.y, px: destino.x * T, py: destino.y * T, dir: destino.dir, paso: null });
    }
    if (!mapa.exterior) enBici = false;
    npcs = (mapa.npcs || []).map((n) => ({
      ...n, x0: n.x, y0: n.y, px: n.x * T, py: n.y * T, paso: null, pie: 0, espera: 1 + Math.random() * 2,
      estado: 'patrulla', idx: 1, sospecha: 0, icono: null, iconoT: 0,
    }));
    humo = []; ceniza = []; carga = null; proyectil = null;
    soltarConejos();
    moverCamara(0, true);
    actualizarHud();
  }

  const ancho = () => mapa.filas[0].length;
  const alto = () => mapa.filas.length;
  function tile(x, y) {
    if (y < 0 || y >= alto() || x < 0 || x >= ancho()) return ' ';
    const k = `${x},${y}`;
    return pisado[mapaId][k] || cambios[k] || mapa.filas[y][x];
  }
  const furgoAqui = () => furgo.mapa === mapaId;
  const opaco = (x, y) => { const ch = tile(x, y); return ch === ' ' || D.opaco.includes(ch); };

  function cumple(cond) {
    if (!cond) return true;
    return cond.split(',').every((c) => (c.startsWith('!') ? !flags.has(c.slice(1)) : flags.has(c)));
  }

  function recalcularCambios() {
    cambios = {};
    for (const c of mapa.cambios || []) if (cumple(c.si)) cambios[`${c.x},${c.y}`] = c.ch;
  }

  const AVISOS = {
    llaves: 'Tienes las llaves de la furgo',
    oferta: 'Apuntado: oferta de trabajo en InventRolla',
    curso: 'Conseguido: certificado del curso de prevención',
    tarjeta: 'Conseguido: la tarjeta de fichar de Fermín',
    recomendacion: 'Conseguido: recomendación de Fermín',
    contrato: '¡Contrato con InventRolla! La barrera se abrirá',
    sismico: 'Has hablado con Sísmico',
    tarea1_hecha: 'Tarea hecha: el pasillo B está limpio',
    cafe: 'Tienes el café del encargado',
    llave_lab: 'Tienes la llave del laboratorio H₂',
    modulo_h2: '¡Tienes el módulo de hidrógeno! Ahora sal sin que te vean',
    bici: '¡Tienes bici! Fuera, pulsa B para montarte',
    hidrogeno: '¡La furgo ya va con hidrógeno!',
    goma: 'Tienes una goma elástica',
    horquilla: 'Tienes una horquilla de madera',
    foto_guardia: 'Tienes una foto comprometida del guardia',
  };

  function ganar(lista) {
    const nuevos = [];
    for (const f of (lista || '').split(',').filter(Boolean)) {
      if (flags.has(f)) continue;
      flags.add(f); nuevos.push(f);
      if (AVISOS[f]) setTimeout(() => rotulo(AVISOS[f], 2400), 60);
    }
    if (flags.has('goma') && flags.has('horquilla') && !flags.has('tirachinas')) {
      flags.add('tirachinas');
      setTimeout(() => rotulo('Fabricas un tirachinas con la goma y la horquilla', 2800), 2500);
    }
    if (nuevos.includes('fuga')) setTimeout(escapar, 50);
    recalcularCambios();
    actualizarHud();
  }

  function perder(lista) {
    for (const f of (lista || '').split(',').filter(Boolean)) flags.delete(f);
    recalcularCambios();
    actualizarHud();
  }

  function actualizarHud() {
    if (!mapa) return;
    const obj = D.objetivos.find((o) => cumple(o.si));
    $('objetivo').textContent = obj ? obj.texto : '';
    $('huella').hidden = huella <= 0 && modo !== 'furgo';
    $('huella-barra').style.width = `${Math.min(100, huella / D.limiteHuella * 100)}%`;
    $('huella').classList.toggle('peligro', huella > D.limiteHuella * 0.75);
    const inv = [];
    if (inventario.lanzables) inv.push(`🔩 ${inventario.lanzables}`);
    if (flags.has('bici')) inv.push(enBici ? '🚲 en bici' : '🚲');
    if (mapa.conejos) inv.push(`🐇 ${conejosVivos[mapaId] ?? mapa.conejos}`);
    $('inventario').textContent = inv.join('  ');
    $('inventario').hidden = !inv.length;
  }

  // ------------------------------------------------------------------ partida guardada
  // Se guarda sola en localStorage cada pocos segundos (solo en momentos tranquilos: sin diálogos, escenas ni
  // transiciones) y al cerrar o cambiar de pestaña. Dura hasta que se borren los datos del sitio; además se pide
  // al navegador almacenamiento persistente para que no lo limpie él solo cuando le falte espacio.

  const PARTIDA = 'caravan-partida-v1';
  let ultimaGuardada = null, borrando = false;

  function leerPartida() {
    try {
      const p = JSON.parse(guardado.get(PARTIDA) || 'null');
      if (!p || p.v !== 1 || !D.mapas[p.mapa] || !D.mapas[p.furgo.mapa]) return null;
      return p;
    } catch (e) { return null; }
  }

  function guardarPartida() {
    if (!mapa || borrando || escena || dialogo || transicion || jugador.paso || enTerminal()) return;
    const p = {
      v: 1, nombre, mapa: mapaId, modo, bici: enBici,
      jugador: { x: jugador.x, y: jugador.y, dir: jugador.dir },
      furgo: { mapa: furgo.mapa, x: Math.round(furgo.x), y: Math.round(furgo.y), ang: +furgo.ang.toFixed(3) },
      flags: [...flags], huella: +huella.toFixed(2), contaminado: +contaminado.toFixed(2),
      lanzables: inventario.lanzables, pisado, sueltos, conejos: conejosVivos,
    };
    const txt = JSON.stringify(p);
    if (txt === ultimaGuardada) return;
    guardado.set(PARTIDA, txt);
    ultimaGuardada = txt;
  }

  function restaurar(p) {
    p.flags.forEach((f) => flags.add(f));
    huella = p.huella || 0; contaminado = p.contaminado || 0;
    inventario.lanzables = p.lanzables || 0;
    Object.assign(pisado, p.pisado); Object.assign(sueltos, p.sueltos); Object.assign(conejosVivos, p.conejos);
    Object.assign(furgo, p.furgo, { v: 0 });
    if (p.modo === 'furgo' && p.furgo.mapa === p.mapa) {
      modo = 'furgo';
      Object.assign(jugador, { x: p.jugador.x, y: p.jugador.y, px: p.jugador.x * T, py: p.jugador.y * T, dir: p.jugador.dir });
      cargar(p.mapa, { furgo: { x: furgo.x, y: furgo.y, ang: furgo.ang, v: 0 } });
    } else {
      cargar(p.mapa, { x: p.jugador.x, y: p.jugador.y, dir: p.jugador.dir });
      enBici = !!p.bici && !!mapa.exterior && flags.has('bici');
    }
  }

  async function pedirPersistencia() {
    try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); }
    catch (e) { /* el navegador decide */ }
  }

  // ------------------------------------------------------------------ escenas

  const API = {
    D, W, H, T, Entrada, cumple, ganar, perder, rotulo,
    tiene: (f) => flags.has(f),
    nombre: () => nombre,
    prota: () => D.prota,
    ui: () => $('escena-ui'),
    r: (c, x, y, w, h, color) => r(c, x, y, w, h, color),
    persona: (c, a, x, y, dir, fase) => dibujarPersona(c, a, x, y, dir, fase, false),
  };

  function abrirEscena(tipo, op, alTerminar) {
    const crear = window.CaravanEscenas && window.CaravanEscenas[tipo];
    if (!crear) { rotulo(`Falta la escena «${tipo}»`); return; }
    Entrada.soltarTodo();
    carga = null;
    const ui = $('escena-ui');
    ui.innerHTML = ''; ui.hidden = false; ui.className = 'escena-ui';
    document.body.classList.add('en-escena');
    escena = crear(API, op || {}, (res) => {
      escena = null; ui.hidden = true; ui.innerHTML = '';
      document.body.classList.remove('en-escena');
      Entrada.soltarTodo();
      actualizarHud();
      if (alTerminar) alTerminar(res);
    });
    escena.tipo = tipo; escena.id = op && op.id;
  }

  function abrirAventura(id) {
    abrirEscena('aventura', { id }, (res) => {
      if (res && res.escena) {
        abrirEscena(res.escena, res.op, (r2) => {
          if (r2 === 'gana') { if (res.alGanar) abrirDialogo(res.alGanar); ganar(res.gana); }
          else if (res.alPerder) abrirDialogo(res.alPerder);
        });
      }
    });
  }

  // ------------------------------------------------------------------ ocupación

  function bajoFurgo(px, py, margen = 3) {
    if (!furgoAqui()) return false;
    const dx = px - furgo.x, dy = py - furgo.y, c = Math.cos(furgo.ang), s = Math.sin(furgo.ang);
    return Math.abs(dx * c + dy * s) <= LARGO / 2 + margen && Math.abs(-dx * s + dy * c) <= ANCHO / 2 + margen;
  }

  const visibleObjeto = (o) => !flags.has(o.hace || `cogido:${o.id}`);
  const objetoEn = (x, y) => (mapa.objetos || []).find((o) => o.x === x && o.y === y && visibleObjeto(o));
  const vivos = () => npcs.filter((n) => !n.ko);

  function ocupado(x, y, quien) {
    if (quien !== jugador && modo === 'pie' && jugador.x === x && jugador.y === y) return true;
    if (bajoFurgo(x * T + 8, y * T + 8)) return true;
    if (objetoEn(x, y)) return true;
    return vivos().some((n) => n !== quien && n.x === x && n.y === y);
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
    if (window.CaravanMusica) window.CaravanMusica.tocar(temaActual());

    if (escena) { escena.actualizar(dt); return; }

    if (transicion) {
      transicion.t += dt;
      if (transicion.fase === 'sale' && transicion.t >= 0.18) {
        cargar(transicion.a, transicion.destino);
        transicion = { fase: 'entra', t: 0, alLlegar: transicion.alLlegar };
        rotulo(mapa.nombre);
      } else if (transicion.fase === 'entra' && transicion.t >= 0.18) {
        const fin = transicion.alLlegar;
        transicion = null;
        if (fin) fin();
      }
      return;
    }

    for (const h of humo) { h.t += dt; h.y -= dt * 7; h.x += h.vx * dt; }
    humo = humo.filter((h) => h.t < h.vida);
    for (const c of ceniza) { c.t += dt; c.y += dt * 4; }
    ceniza = ceniza.filter((c) => c.t < 1.2);
    for (const n of npcs) if (n.iconoT > 0) n.iconoT -= dt;

    if (enTerminal()) { moverCamara(dt); return; }
    if (dialogo) { actualizarDialogo(dt); moverCamara(dt); return; }

    for (const n of npcs) (n.vigila ? moverVigilante : moverNpc)(n, dt);
    moverConejos(dt);
    if (proyectil) avanzarProyectil(dt);

    if (modo === 'furgo') conducir(dt);
    else andarJugador(dt);
    vigilar(dt);
    moverCamara(dt);
    comprobarHuella();
  }

  function temaActual() {
    const M = D.musica;
    if (!M || !mapa) return null;
    if (escena) {
      if (escena.tipo === 'pelea') return M.pelea;
      if (escena.tipo === 'aventura' && M.escenas[escena.id]) return M.escenas[escena.id];
    }
    if (modo === 'furgo' && !transicion) return M.furgo;
    if (enBici) return M.bici;
    return M.mapas[mapaId] || M.interior;
  }

  // ------------------------------------------------------------------ a pie (y en bici)

  function andarJugador(dt) {
    if (jugador.paso) {
      avanzarPaso(jugador, dt);
      if (jugador.paso) return;
      recogerSuelto();
    }
    if (enBici && jugador.paso === null && Entrada.dir()) huella = Math.max(0, huella - BICI_LIMPIA * dt);

    if (carga) {                                  // apuntando: la fuerza sube y baja sola
      if (Entrada.mantiene('a')) { carga.t += dt; return; }
      lanzar(fuerza(carga.t)); carga = null; return;
    }
    if (Entrada.pulsa('a')) {
      if (!interactuar() && inventario.lanzables > 0) carga = { t: 0 };
      return;
    }
    if (Entrada.pulsa('b')) { alternarBici(); return; }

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

  function alternarBici() {
    if (!flags.has('bici')) return;
    if (!mapa.exterior) { rotulo('Aquí dentro no se puede ir en bici'); return; }
    enBici = !enBici;
    rotulo(enBici ? 'En bici: sin humo, y la huella baja mientras pedaleas' : 'Te bajas de la bici');
    actualizarHud();
  }

  const fuerza = (t) => (1 - Math.cos(t * 3.4)) / 2;

  function buscarPuerta(x, y) {
    return (mapa.puertas || []).filter((p) => p.x === x && p.y === y).find((p) => cumple(p.si));
  }

  function usarPuerta(p) {
    if (p.a) {
      enBici = false;
      transicion = { fase: 'sale', t: 0, a: p.a, destino: { x: p.ax, y: p.ay, dir: p.dir } };
    } else if (p.escena) abrirAventura(p.escena);
    else if (p.texto) abrirDialogo([p.texto]);
  }

  function intentarPaso(dir) {
    const [dx, dy] = DIRS[dir];
    const nx = jugador.x + dx, ny = jugador.y + dy;
    jugador.dir = dir;
    const puerta = buscarPuerta(nx, ny);
    if (puerta) { usarPuerta(puerta); jugador.espera = 0.3; return; }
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
    if (libre(nx, ny, jugador)) andar(jugador, dir, enBici ? PASO_BICI : PASO_PIE);
    else jugador.espera = 0.12;                           // chocar no repite el intento en cada fotograma
  }

  const buscarSalida = (lado, pos) => (mapa.salidas || []).find((s) => s.lado === lado && pos >= s.desde && pos <= s.hasta);

  function moverNpc(n, dt) {
    if (avanzarPaso(n, dt) || n.paso || !n.vaga) return;
    n.espera -= dt;
    if (n.espera > 0) return;
    n.espera = 0.6 + Math.random() * 1.8;
    const dir = Object.keys(DIRS)[Math.floor(Math.random() * 4)];
    const [dx, dy] = DIRS[dir];
    const nx = n.x + dx, ny = n.y + dy;
    n.dir = dir;
    if (Math.abs(nx - n.x0) <= n.vaga && Math.abs(ny - n.y0) <= n.vaga && libre(nx, ny, n)) andar(n, dir, 0.22);
  }

  function buscarCartel(x, y) {
    return (mapa.carteles || []).filter((c) => c.x === x && c.y === y).find((c) => cumple(c.si));
  }

  // Devuelve true si había algo con lo que interactuar.
  function interactuar() {
    const [dx, dy] = DIRS[jugador.dir];
    const x = jugador.x + dx, y = jugador.y + dy;

    let npc = vivos().find((n) => n.x === x && n.y === y);
    if (!npc && 'KB'.includes(tile(x, y))) npc = vivos().find((n) => n.x === x + dx && n.y === y + dy);   // por encima del mostrador o entre barrotes
    if (npc) { hablar(npc); return true; }

    if (bajoFurgo(x * T + 8, y * T + 8)) {
      if (!flags.has('llaves')) abrirDialogo(['La furgo del tío Pedro. Está cerrada con llave.']);
      else subir();
      return true;
    }
    const obj = objetoEn(x, y);
    if (obj) { coger(obj); return true; }

    if (tile(x, y) === 'r' && mapa.charcos) { limpiar(x, y); return true; }

    const cartel = buscarCartel(x, y);
    if (cartel && !D.pasable.includes(tile(x, y))) {
      if (cartel.terminal && window.CaravanTerminal) {
        Entrada.soltarTodo();
        window.CaravanTerminal.abrir(cartel.terminal, { nombre, ganar, tiene: (f) => flags.has(f) });
      } else abrirDialogo(cartel.texto.split('\n\n'), null, () => ganar(cartel.hace));
      return true;
    }
    const puerta = buscarPuerta(x, y);
    if (puerta) { usarPuerta(puerta); return true; }
    const texto = D.textoTile[tile(x, y)];
    if (texto) { abrirDialogo([texto]); return true; }
    return false;
  }

  function hablar(npc) {
    if (!npc.paso) npc.dir = OPUESTA[jugador.dir];
    if (npc.escena) { abrirAventura(npc.escena); return; }
    const d = npc.dialogos.find((o) => cumple(o.si)) || npc.dialogos[npc.dialogos.length - 1];
    abrirDialogo(d.lineas, npc, () => {
      ganar(d.hace);
      if (!d.escena) return;
      abrirEscena(d.escena, d.op, (res) => {
        if (res === 'gana') { ganar(d.gana); if (d.alGanar) abrirDialogo(d.alGanar, npc); }
        else if (d.alPerder) abrirDialogo(d.alPerder, npc);
      });
    });
  }

  function coger(obj) {
    abrirDialogo(obj.texto.split('\n\n'), null, () => {
      if (obj.lanzable) { inventario.lanzables += obj.lanzable; flags.add(`cogido:${obj.id}`); actualizarHud(); }
      else ganar(obj.hace);
    });
  }

  function limpiar(x, y) {
    const ch = mapa.charcos;
    if (!flags.has(ch.tarea)) { abrirDialogo(['Un charco de residuos de colores raros.', 'Lección 1 de Profe Lola: no pisarlo.']); return; }
    pisado[mapaId][`${x},${y}`] = ch.suelo;
    inventario.lanzables += 1;
    const quedan = mapa.filas.reduce((n, fila, fy) => n + [...fila].filter((c, fx) => c === 'r' && tile(fx, fy) === 'r').length, 0);
    abrirDialogo([`Limpias el charco con la fregona. Entre el lodo aparece un tornillo: a la mochila.${quedan ? ` Quedan ${quedan}.` : ''}`], null, () => {
      if (!quedan) { ganar(ch.hace); perder(ch.quita); if (ch.quita) rotulo('Multa pagada: ya puedes volver a entrar', 2400); }
      actualizarHud();
    });
  }

  function recogerSuelto() {
    const lista = sueltos[mapaId], i = lista.findIndex((s) => s.x === jugador.x && s.y === jugador.y);
    if (i < 0) return;
    lista.splice(i, 1);
    inventario.lanzables += 1;
    rotulo('Recuperas el tornillo');
    actualizarHud();
  }

  // ------------------------------------------------------------------ lanzar para distraer

  function lanzar(f) {
    const [dx, dy] = DIRS[jugador.dir];
    const alcance = 1 + Math.round(f * 6);
    let x = jugador.x, y = jugador.y, cae = null;
    for (let i = 1; i <= alcance; i++) {
      const tx = jugador.x + dx * i, ty = jugador.y + dy * i;
      if (opaco(tx, ty)) break;                       // choca con paredes y cajas
      x = tx; y = ty;
      if (D.pasable.includes(tile(tx, ty))) cae = [tx, ty];
    }
    if (!cae) { rotulo('No hay sitio para lanzarlo ahí'); return; }
    inventario.lanzables -= 1;
    proyectil = { x0: jugador.px + 8, y0: jugador.py + 4, x1: cae[0] * T + 8, y1: cae[1] * T + 8, t: 0, dur: 0.25 + 0.06 * alcance, cae };
    actualizarHud();
  }

  function avanzarProyectil(dt) {
    proyectil.t += dt;
    if (proyectil.t < proyectil.dur) return;
    const [x, y] = proyectil.cae;
    sueltos[mapaId].push({ x, y });
    ruido(x, y, 6);
    proyectil = null;
  }

  function ruido(x, y, radio) {
    for (const g of vivos()) {
      if (!g.vigila || Math.hypot(g.x - x, g.y - y) > radio) continue;
      g.estado = 'investigar'; g.destino = [x, y]; g.espera = 0.25; g.icono = '?'; g.iconoT = 1.6;
    }
  }

  // ------------------------------------------------------------------ vigilantes (sigilo)

  function paso(g, destino) {   // primer paso del camino más corto (BFS) hacia destino, o null
    const [tx, ty] = destino, w = ancho(), h = alto();
    if (g.x === tx && g.y === ty) return null;
    const previo = new Map([[`${g.x},${g.y}`, null]]), cola = [[g.x, g.y]];
    while (cola.length) {
      const [x, y] = cola.shift();
      if (x === tx && y === ty) break;
      for (const [dir, [dx, dy]] of Object.entries(DIRS)) {
        const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || previo.has(k)) continue;
        if (!D.pasable.includes(tile(nx, ny))) continue;
        if (vivos().some((n) => n !== g && n.x === nx && n.y === ny)) continue;
        previo.set(k, [x, y, dir]);
        cola.push([nx, ny]);
      }
    }
    let k = `${tx},${ty}`;
    if (!previo.has(k)) return null;
    let dir = null;
    while (previo.get(k)) { const [px, py, d] = previo.get(k); dir = d; k = `${px},${py}`; }
    return dir;
  }

  function moverVigilante(g, dt) {
    if (g.ko) return;
    if (g.paso) { avanzarPaso(g, dt); return; }
    g.espera -= dt;
    if (g.estado === 'mirar') {                    // mira a su alrededor donde oyó el ruido
      if (g.espera <= 0) { g.estado = 'patrulla'; return; }
      g.giro = (g.giro || 0) - dt;
      if (g.giro <= 0) { g.giro = 0.5; g.dir = Object.keys(DIRS)[Math.floor(Math.random() * 4)]; }
      return;
    }
    if (g.espera > 0) return;
    const destino = g.estado === 'investigar' ? g.destino : g.vigila.ruta[g.idx];
    if (g.x === destino[0] && g.y === destino[1]) {
      if (g.estado === 'investigar') { g.estado = 'mirar'; g.espera = 2.2; return; }
      g.idx = (g.idx + 1) % g.vigila.ruta.length; g.espera = 0.8;
      return;
    }
    const dir = paso(g, destino);
    if (!dir) { g.espera = 0.3; if (g.estado === 'investigar') g.estado = 'patrulla'; return; }
    const [dx, dy] = DIRS[dir];
    if (modo === 'pie' && jugador.x === g.x + dx && jugador.y === g.y + dy) { g.dir = dir; g.espera = 0.3; return; }
    andar(g, dir, g.estado === 'investigar' ? 0.24 : 0.36);
  }

  // Casillas que ve un vigilante: un cono que se abre con la distancia y que tapan paredes y cajas.
  function cono(g) {
    const clave = `${g.x},${g.y},${g.dir}`;
    if (g.conoClave === clave) return g.conoCache;
    const [dx, dy] = DIRS[g.dir], px = -dy, py = dx, L = g.vigila.vision, out = [];
    for (let d = 1; d <= L; d++) {
      const ancho2 = d === 1 ? 0 : d <= 3 ? 1 : 2;
      for (let o = -ancho2; o <= ancho2; o++) {
        const tx = g.x + dx * d + px * o, ty = g.y + dy * d + py * o;
        if (tx < 0 || ty < 0 || tx >= ancho() || ty >= alto() || opaco(tx, ty)) continue;
        if (lineaLibre(g.x, g.y, tx, ty)) out.push([tx, ty, d]);
      }
    }
    g.conoClave = clave; g.conoCache = out;
    return out;
  }

  function lineaLibre(x0, y0, x1, y1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 1; i < n; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
      if (opaco(x, y)) return false;
    }
    return true;
  }

  const sospechoso = () => flags.has('modulo_h2') || tile(jugador.x, jugador.y) === 'z' || !flags.has('uniforme');

  function vigilar(dt) {
    let visto = false;
    for (const g of vivos()) {
      if (!g.vigila) continue;
      const celda = modo === 'pie' && cono(g).find(([x, y]) => x === jugador.x && y === jugador.y);
      if (celda && sospechoso()) {
        visto = true;
        g.sospecha += dt * (1.3 + (g.vigila.vision - celda[2]) * 0.35);
        if (g.sospecha >= 1) { pillado(g); return; }
      } else g.sospecha = Math.max(0, g.sospecha - dt * 0.4);
    }
    $('alerta').hidden = !visto;
  }

  function pillado(g) {
    $('alerta').hidden = true;
    for (const n of npcs) n.sospecha = 0;
    abrirDialogo([`${g.nombre}: ¡Eh, tú! ¿Qué haces aquí?`], g, () => {
      abrirEscena('pelea', { rival: g.nombre, aspecto: g.aspecto, nivel: 1 }, (res) => {
        if (res === 'gana') { g.ko = true; rotulo(`${g.nombre} K.O. ¡Corre!`, 2200); return; }
        multar();
      });
    });
  }

  function multar() {
    const confiscado = flags.has('modulo_h2');
    perder('modulo_h2');
    ganar('multa');
    const ext = D.mapas.inventrolla;
    pisado.inventrolla = Object.fromEntries(Object.entries(pisado.inventrolla || {})
      .filter(([k]) => { const [x, y] = k.split(',').map(Number); return ext.filas[y][x] !== 'r'; }));
    transicion = { fase: 'sale', t: 0, a: 'inventrolla', destino: { x: 20, y: 15, dir: 'derecha' },
      alLlegar: () => abrirDialogo([
        'Te echan de la nave a empujones.',
        confiscado ? 'Te quitan el módulo de hidrógeno: vuelve al laboratorio.' : 'Por lo menos no llevabas nada robado.',
        'Multa: limpiar los tres charcos del patio. Ponte delante de cada uno y pulsa A.',
      ]) };
  }

  // ------------------------------------------------------------------ conejos mutantes

  function soltarConejos() {
    conejos = [];
    if (!mapa.conejos) return;
    if (conejosVivos[mapaId] === undefined) conejosVivos[mapaId] = mapa.conejos;
    const hierba = [];
    mapa.filas.forEach((fila, y) => [...fila].forEach((c, x) => { if ('.F'.includes(tile(x, y))) hierba.push([x, y]); }));
    for (let i = 0; i < conejosVivos[mapaId] && hierba.length; i++) {
      const [x, y] = hierba.splice(Math.floor(Math.random() * hierba.length), 1)[0];
      conejos.push({ x, y, px: x * T, py: y * T, dir: 'izquierda', paso: null, pie: 0, espera: Math.random() * 2 });
    }
  }

  function moverConejos(dt) {
    const huye = modo === 'furgo' && furgoAqui() && Math.abs(furgo.v) > 10;
    for (const c of conejos) {
      if (avanzarPaso(c, dt) || c.paso) continue;
      c.espera -= dt;
      const cerca = huye && Math.hypot(c.px + 8 - furgo.x, c.py + 8 - furgo.y) < 56;
      if (c.espera > 0 && !cerca) continue;
      c.espera = 0.8 + Math.random() * 2;
      let dirs = Object.keys(DIRS).sort(() => Math.random() - 0.5);
      if (cerca) dirs = dirs.sort((a, b) => lejania(c, b) - lejania(c, a));
      for (const dir of dirs) {
        const [dx, dy] = DIRS[dir];
        if ('.Fm'.includes(tile(c.x + dx, c.y + dy)) && !ocupado(c.x + dx, c.y + dy, c)) { andar(c, dir, cerca ? 0.14 : 0.2); break; }
      }
    }
    if (modo !== 'furgo' || !furgoAqui() || flags.has('hidrogeno') || Math.abs(furgo.v) < 10) return;
    // El humo del gasoil mata a los que lo respiran… y lo que contamina la furgo acaba con uno cada pocos puntos de huella.
    let victima = conejos.findIndex((c) => humo.some((h) => !h.vapor && Math.abs(h.x - c.px - 8) < 10 + h.tam && Math.abs(h.y - c.py - 8) < 10 + h.tam));
    if (victima >= 0 && Math.random() > dt * 4) victima = -1;
    if (victima < 0 && contaminado >= HUELLA_POR_CONEJO && conejos.length) {
      contaminado -= HUELLA_POR_CONEJO;
      victima = conejos.reduce((m, c, i) => (lejosDeFurgo(c) < lejosDeFurgo(conejos[m]) ? i : m), 0);
    }
    if (victima < 0) return;
    const c = conejos.splice(victima, 1)[0];
    conejosVivos[mapaId] -= 1;
    for (let k = 0; k < 10; k++) ceniza.push({ x: c.px + 3 + Math.random() * 10, y: c.py + 5 + Math.random() * 8, t: Math.random() * 0.3 });
    if (!flags.has('aviso-conejo')) { flags.add('aviso-conejo'); rotulo('Un conejo mutante no aguanta el humo de la furgo…', 2600); }
    else if (!conejosVivos[mapaId]) rotulo('Ya no queda ni un conejo aquí. Ni mutante.', 2600);
    actualizarHud();
  }

  const lejosDeFurgo = (c) => Math.hypot(c.px + 8 - furgo.x, c.py + 8 - furgo.y);

  function lejania(c, dir) {
    const [dx, dy] = DIRS[dir];
    return Math.hypot((c.x + dx) * T + 8 - furgo.x, (c.y + dy) * T + 8 - furgo.y);
  }

  // ------------------------------------------------------------------ furgo

  function subir() {
    modo = 'furgo'; furgo.v = 0; enBici = false;
    rotulo(flags.has('conducido') ? 'Al volante' : '↑ acelera · ↓ frena · ← → gira · B: bajar', 3200);
    ganar('conducido');
    if (flags.has('modulo_h2') && !flags.has('hidrogeno')) {
      abrirDialogo(['Tienes el módulo de hidrógeno. Hora de abrir la furgo y montarlo en su sitio.'], null, () => {
        abrirEscena('despiece', {}, (res) => { if (res === 'ok') ganar('hidrogeno'); });
      });
    }
  }

  function bajar() {
    if (Math.abs(furgo.v) > 12) { rotulo('Para la furgo antes de bajar'); return; }
    const cx = Math.floor(furgo.x / T), cy = Math.floor(furgo.y / T);
    const sitios = [];
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        if (bajoFurgo(x * T + 8, y * T + 8, 1) || !D.pasable.includes(tile(x, y))) continue;
        if (vivos().some((n) => n.x === x && n.y === y) || objetoEn(x, y)) continue;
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
      if (vivos().some((n) => n.x === tx && n.y === ty) || objetoEn(tx, ty)) return true;
    }
    return false;
  }

  function echarHumo(rapidez, dt) {
    const c = Math.cos(furgo.ang), s = Math.sin(furgo.ang);
    const h2 = flags.has('hidrogeno');
    const ritmo = h2 ? 2 + rapidez / 40 : 9 + rapidez / 5;          // sin mejorar, humea muchísimo
    let n = ritmo * dt;
    while (n > 0) {
      if (Math.random() < n) {
        humo.push({ x: furgo.x - c * 16 + (Math.random() - 0.5) * 4, y: furgo.y - s * 16 + (Math.random() - 0.5) * 4,
          vx: -c * 10 + (Math.random() - 0.5) * 8, t: 0, vapor: h2, vida: h2 ? 0.6 : 1.6, tam: h2 ? 2 : 3 + Math.random() * 3 });
      }
      n -= 1;
    }
  }

  function conducir(dt) {
    if (Entrada.pulsa('b')) { bajar(); return; }
    if (Entrada.pulsa('a')) {
      const c = Math.cos(furgo.ang), s = Math.sin(furgo.ang);
      const tx = Math.floor((furgo.x + c * 24) / T), ty = Math.floor((furgo.y + s * 24) / T);
      const cartel = buscarCartel(tx, ty);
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

    const fuerzaGiro = Math.max(-1, Math.min(1, furgo.v / 60));  // gira más cuanto más rápido, y al revés marcha atrás
    const angNuevo = furgo.ang + giro * GIRO_FURGO * dt * fuerzaGiro;
    if (!choca(furgo.x, furgo.y, angNuevo)) furgo.ang = angNuevo;

    const nx = furgo.x + Math.cos(furgo.ang) * furgo.v * dt, ny = furgo.y + Math.sin(furgo.ang) * furgo.v * dt;
    if (salirPorBorde(nx, ny)) return;
    if (!choca(nx, ny, furgo.ang)) { furgo.x = nx; furgo.y = ny; }
    else if (!choca(nx, furgo.y, furgo.ang)) { furgo.x = nx; furgo.v *= 0.85; }
    else if (!choca(furgo.x, ny, furgo.ang)) { furgo.y = ny; furgo.v *= 0.85; }
    else furgo.v = -furgo.v * 0.25;

    const rapidez = Math.abs(furgo.v);
    echarHumo(rapidez, dt);
    if (rapidez > 5) {
      const sube = rapidez * dt * (flags.has('hidrogeno') ? HUELLA_H2 : HUELLA_GASOIL);
      huella += sube;
      if (!flags.has('hidrogeno')) contaminado += sube;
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
      huella += 1.5; contaminado += 1.5;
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

  // ------------------------------------------------------------------ huella, policía y cárcel

  function comprobarHuella() {
    const limite = D.limiteHuella;
    if (huella > limite * 0.75 && !flags.has('aviso-huella')) {
      flags.add('aviso-huella');
      rotulo('Ojo: la huella de carbono está muy alta. La policía ambiental vigila.', 3000);
    }
    if (huella < limite * 0.5) flags.delete('aviso-huella');
    if (huella < limite || flags.has('detenido') || dialogo || escena || transicion) return;
    furgo.v = 0;
    abrirDialogo([
      '¡Sirenas! Una patrulla de la policía ambiental te corta el paso.',
      'Su huella de carbono supera el límite permitido. Queda detenido.',
    ], D.policia, () => {
      ganar('detenido');
      modo = 'pie'; enBici = false;
      transicion = { fase: 'sale', t: 0, a: 'carcel', destino: { x: 3, y: 3, dir: 'derecha' },
        alLlegar: () => abrirDialogo(['Te encierran en una celda de la Comisaría Ambiental.', 'Habla con el guardia a través de los barrotes… o busca algo útil en la celda.']) };
    });
  }

  function escapar() {
    perder('detenido,fuga');
    huella = D.limiteHuella * 0.45;
    Object.assign(furgo, D.furgoInicio, { v: 0 });
    transicion = { fase: 'sale', t: 0, a: 'centro', destino: { x: 30, y: 19, dir: 'abajo' },
      alLlegar: () => abrirDialogo(['¡Libre! Sales de la comisaría por la puerta de atrás.', 'La grúa se ha llevado tu furgo al barrio. Y tu huella ya no es tan escandalosa… por ahora.']) };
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
    if (escena) { escena.dibujar(ctx); return; }
    const cx = Math.round(cam.x), cy = Math.round(cam.y);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const x0 = Math.floor(cx / T), y0 = Math.floor(cy / T);
    for (let y = y0; y <= y0 + VH + 1; y++) {
      for (let x = x0; x <= x0 + VW + 1; x++) dibujarTile(tile(x, y), x, y, x * T - cx, y * T - cy);
    }

    for (const g of vivos()) {                     // conos de visión de los vigilantes
      if (!g.vigila) continue;
      ctx.fillStyle = g.sospecha > 0.5 ? 'rgba(255,70,50,0.28)' : 'rgba(255,230,90,0.18)';
      for (const [x, y] of cono(g)) ctx.fillRect(x * T - cx, y * T - cy, T, T);
    }

    for (const o of mapa.objetos || []) if (visibleObjeto(o)) dibujarObjeto(o.sprite || 'tarjeta', o.x * T - cx, o.y * T - cy);
    for (const s of sueltos[mapaId]) dibujarObjeto('tornillo', s.x * T - cx, s.y * T - cy);

    const ents = npcs.map((n) => ({ y: n.py + 16, f: () => {
      if (n.ko) { dibujarKo(n, n.px - cx, n.py - cy); return; }
      if (n.conejo) dibujarConejo(ctx, n.px - cx, n.py - cy, n.dir, n.paso ? n.pie + 1 : 0, true);
      else dibujarPersona(ctx, n.aspecto, n.px - cx, n.py - cy - 2, n.dir, n.paso ? n.pie + 1 : 0, true);
      dibujarIcono(n, n.px - cx, n.py - cy);
    } }));
    for (const c of conejos) ents.push({ y: c.py + 16, f: () => dibujarConejo(ctx, c.px - cx, c.py - cy, c.dir, c.paso ? c.pie + 1 : 0, true, true) });
    if (furgoAqui()) ents.push({ y: furgo.y + 6, f: () => dibujarFurgo(furgo.x - cx, furgo.y - cy, furgo.ang) });
    if (modo === 'pie') {
      ents.push({ y: jugador.py + 16, f: () => {
        if (enBici) dibujarBici(jugador.px - cx, jugador.py - cy, jugador.dir);
        dibujarPersona(ctx, D.prota, jugador.px - cx, jugador.py - cy - (enBici ? 5 : 2), jugador.dir, jugador.paso && !enBici ? jugador.pie + 1 : 0, !enBici);
      } });
    }
    ents.sort((a, b) => a.y - b.y).forEach((e) => e.f());

    if (proyectil) {
      const k = Math.min(1, proyectil.t / proyectil.dur);
      const x = proyectil.x0 + (proyectil.x1 - proyectil.x0) * k, y = proyectil.y0 + (proyectil.y1 - proyectil.y0) * k - Math.sin(Math.PI * k) * 18;
      r(ctx, Math.round(x - cx) - 1, Math.round(y - cy) - 1, 3, 3, '#c8c8d0');
    }
    if (carga) {                                   // barra de fuerza encima del personaje
      const f = fuerza(carga.t), bx = Math.round(jugador.px - cx) - 2, by = Math.round(jugador.py - cy) - 10;
      r(ctx, bx, by, 20, 5, '#14121a'); r(ctx, bx + 1, by + 1, Math.round(18 * f), 3, f > 0.8 ? '#e53935' : f > 0.45 ? '#ffb300' : '#9ccc65');
    }

    for (const h of humo) {
      const a = 1 - h.t / h.vida;
      ctx.fillStyle = h.vapor ? `rgba(235,245,255,${0.55 * a})` : `rgba(60,58,62,${0.75 * a})`;
      const s = Math.round(h.tam + h.t * (h.vapor ? 2 : 5));
      ctx.fillRect(Math.round(h.x - cx - s / 2), Math.round(h.y - cy - s / 2), s, s);
    }
    for (const c of ceniza) {
      ctx.fillStyle = `rgba(70,70,70,${0.8 * (1 - c.t / 1.2)})`;
      ctx.fillRect(Math.round(c.x - cx), Math.round(c.y - cy), 1, 1);
    }
    for (let i = 0; i < 3 && mapa.exterior; i++) {  // humo de las chimeneas de InventRolla
      for (let y = y0; y <= y0 + VH; y++) for (let x = x0; x <= x0 + VW; x++) {
        if (tile(x, y) !== 'Q') continue;
        const t = (reloj * 0.6 + i / 3 + x * 0.13) % 1;
        ctx.fillStyle = `rgba(150,200,90,${0.5 * (1 - t)})`;
        const s = 4 + t * 10;
        ctx.fillRect(Math.round(x * T - cx + 8 - s / 2 + Math.sin(t * 6 + x) * 4), Math.round(y * T - cy - t * 30), s, s);
      }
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

  function dibujarIcono(n, sx, sy) {
    let icono = n.iconoT > 0 ? n.icono : null;
    if (n.vigila && n.sospecha > 0.6) icono = '!';
    else if (n.vigila && n.sospecha > 0.12) icono = '?';
    if (!icono) return;
    sx = Math.round(sx); sy = Math.round(sy);
    r(ctx, sx + 5, sy - 12, 7, 9, icono === '!' ? '#e53935' : '#ffd54a');
    ctx.fillStyle = '#14121a'; ctx.font = 'bold 8px monospace'; ctx.textAlign = 'center';
    ctx.fillText(icono, sx + 8.5, sy - 5);
    ctx.textAlign = 'start';
  }

  function dibujarKo(n, sx, sy) {
    sx = Math.round(sx); sy = Math.round(sy);
    r(ctx, sx + 2, sy + 10, 12, 4, n.aspecto.camisa); r(ctx, sx + 1, sy + 9, 4, 4, n.aspecto.piel);
    r(ctx, sx + 13, sy + 11, 3, 2, n.aspecto.pantalon);
    const t = Math.floor(reloj * 4) % 3;
    r(ctx, sx + 2 + t * 3, sy + 4, 2, 2, '#ffd54a');
  }

  function dibujarObjeto(sprite, sx, sy) {
    sx = Math.round(sx); sy = Math.round(sy);
    const brillo = Math.floor(reloj * 3) % 2;
    if (sprite === 'tornillo') {
      r(ctx, sx + 6, sy + 7, 4, 2, '#9aa0aa'); r(ctx, sx + 7, sy + 9, 2, 4, '#c8c8d0');
    } else if (sprite === 'modulo') {
      r(ctx, sx + 2, sy + 4, 12, 10, '#e8e8ef'); r(ctx, sx + 3, sy + 5, 5, 8, '#e05a7a');
      r(ctx, sx + 9, sy + 5, 4, 8, '#5fd0f0'); r(ctx, sx + 6, sy + 2, 4, 2, '#888');
    } else {
      r(ctx, sx + 4, sy + 6, 8, 6, '#f2f2f2'); r(ctx, sx + 4, sy + 6, 8, 2, '#d8312a');
    }
    if (brillo) r(ctx, sx + 12, sy + 3, 2, 2, '#fff6a0');
  }

  function dibujarBici(x, y, dir) {
    x = Math.round(x); y = Math.round(y);
    const rueda = (cx, cy) => { r(ctx, cx - 2, cy - 2, 5, 5, '#1d1b24'); r(ctx, cx - 1, cy - 1, 3, 3, '#9aa0aa'); };
    if (dir === 'izquierda' || dir === 'derecha') {
      rueda(x + 3, y + 13); rueda(x + 13, y + 13);
      r(ctx, x + 4, y + 11, 9, 1, '#2fb6e6'); r(ctx, x + 8, y + 9, 1, 4, '#2fb6e6');
    } else {
      rueda(x + 8, y + 6); rueda(x + 8, y + 15);
      r(ctx, x + 8, y + 7, 1, 8, '#2fb6e6'); r(ctx, x + 5, y + (dir === 'arriba' ? 6 : 14), 7, 1, '#2fb6e6');
    }
  }

  function suelo(x, y, sx, sy, ch) {
    if (ch === '-') {
      r(ctx, sx, sy, 16, 16, '#b9ad94'); r(ctx, sx, sy, 16, 1, '#a89c82'); r(ctx, sx, sy, 1, 16, '#a89c82');
    } else if (esCarretera(ch)) {
      r(ctx, sx, sy, 16, 16, ASFALTO);
    } else if (ch === '_') {
      r(ctx, sx, sy, 16, 16, '#c08a50'); r(ctx, sx, sy + 7, 16, 1, '#a87440'); r(ctx, sx + (y % 2 ? 4 : 11), sy, 1, 7, '#a87440');
    } else if (ch === 'z') {
      r(ctx, sx, sy, 16, 16, '#8a3a3a'); r(ctx, sx, sy, 16, 1, '#a04848'); r(ctx, sx, sy, 1, 16, '#a04848');
      if ((x + y) % 4 === 0) { r(ctx, sx + 6, sy + 6, 4, 4, '#ffd54a'); r(ctx, sx + 7, sy + 7, 2, 2, '#8a3a3a'); }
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

  function sueloVecino(x, y) {   // para dibujar debajo de cosas sueltas el suelo que las rodea
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const v = tile(x + dx, y + dy);
      if ('._-z'.includes(v) && v !== ' ') return v;
    }
    return '.';
  }

  function dibujarTile(ch, x, y, sx, sy) {
    switch (ch) {
      case '.': case '-': case '_': case 'm': case 'z': suelo(x, y, sx, sy, ch); break;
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
        if (!'#LDQ'.includes(tile(x, y + 1))) r(ctx, sx, sy + 14, 16, 2, ladrillo ? '#6a3a28' : '#6c6f78');
        break;
      }
      case 'Q':
        r(ctx, sx, sy, 16, 16, '#8a8d96');
        r(ctx, sx + 4, sy, 8, 16, '#5a5a62'); r(ctx, sx + 4, sy + 2, 8, 2, '#d8312a'); r(ctx, sx + 4, sy + 8, 8, 2, '#f2f2f2');
        break;
      case 'R':
        for (let i = 0; i < 16; i++) r(ctx, sx + i, sy, 1, 16, ARCOIRIS[Math.floor((x * 16 + i) / 12) % 7]);
        break;
      case 'D': {
        const vecino = tile(x - 1, y);
        if ('RL#W'.includes(vecino)) dibujarTile(vecino, x, y, sx, sy); else r(ctx, sx, sy, 16, 16, '#8a8d96');
        r(ctx, sx + 3, sy + 2, 10, 14, '#5a3a1c'); r(ctx, sx + 10, sy + 9, 1, 1, '#f3c53b');
        break;
      }
      case 'Y':
        dibujarTile('W', x, y, sx, sy);
        r(ctx, sx + 2, sy + 1, 12, 15, '#5a6a7a'); r(ctx, sx + 3, sy + 3, 10, 3, '#ffd54a');
        r(ctx, sx + 6, sy + 9, 4, 4, '#222'); r(ctx, sx + 7, sy + 10, 2, 2, '#ffd54a');
        break;
      case 'S': {
        suelo(x, y, sx, sy, sueloVecino(x, y));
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
      case 'l':
        dibujarTile('W', x, y, sx, sy); r(ctx, sx + 5, sy + 5, 6, 4, '#9a7a5a'); r(ctx, sx + 5, sy + 5, 6, 1, '#6b4a24');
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
      case 'C':
        suelo(x, y, sx, sy, sueloVecino(x, y));
        r(ctx, sx + 1, sy + 1, 14, 14, '#a8743a'); r(ctx, sx + 1, sy + 1, 14, 2, '#c98e4a');
        r(ctx, sx + 1, sy + 7, 14, 1, '#7a5228'); r(ctx, sx + 7, sy + 1, 1, 14, '#7a5228');
        break;
      case 'r': {
        suelo(x, y, sx, sy, sueloVecino(x, y));
        const t = Math.floor(reloj * 2 + x) % 3;
        r(ctx, sx + 2, sy + 4, 12, 9, '#6a2a8a'); r(ctx, sx + 4, sy + 6, 7, 5, '#3cdc5a');
        r(ctx, sx + 4 + t * 2, sy + 7, 2, 1, '#e8ff6a');
        break;
      }
      case 'V':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 2, sy, 12, 15, '#3a3a44'); r(ctx, sx + 4, sy + 2, 8, 5, '#2fb6e6'); r(ctx, sx + 6, sy + 10, 4, 3, '#f2f2f2');
        break;
      case 'G':
        suelo(x, y, sx, sy, sueloVecino(x, y));
        r(ctx, sx + 2, sy + 1, 12, 14, '#c9c94a'); r(ctx, sx + 2, sy + 1, 12, 2, '#e8e86a');
        r(ctx, sx + 6, sy + 6, 4, 4, '#222'); r(ctx, sx + 7, sy + 7, 1, 1, '#c9c94a'); r(ctx, sx + 8, sy + 7, 1, 1, '#c9c94a');
        break;
      case 'k':
        suelo(x, y, sx, sy, '.');
        r(ctx, sx, sy + 3, 16, 1, '#9aa0aa'); r(ctx, sx, sy + 8, 16, 1, '#9aa0aa'); r(ctx, sx, sy + 13, 16, 1, '#9aa0aa');
        r(ctx, sx + 7, sy + 1, 2, 15, '#6c6f78');
        break;
      case 'B':
        suelo(x, y, sx, sy, '_');
        for (let i = 0; i < 4; i++) r(ctx, sx + 1 + i * 4, sy, 2, 16, '#6c6f78');
        break;
      case 'J':
        suelo(x, y, sx, sy, '_');
        for (let i = 0; i < 4; i++) r(ctx, sx + 1 + i * 4, sy, 2, 16, '#4a4e58');
        r(ctx, sx, sy + 7, 16, 2, '#4a4e58'); r(ctx, sx + 11, sy + 8, 3, 3, '#ffd54a');
        break;
      case 'c':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 1, sy + 1, 14, 14, '#7a7a80'); r(ctx, sx + 2, sy + 2, 12, 12, '#b9b9a0');
        break;
      case 't':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 4, sy + 4, 8, 3, '#8a5a30'); r(ctx, sx + 5, sy + 7, 2, 6, '#8a5a30'); r(ctx, sx + 10, sy + 9, 2, 4, '#8a5a30');
        break;
      default:
        r(ctx, sx, sy, 16, 16, '#000');
    }
  }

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

  function dibujarConejo(c, x, y, dir, fase, sombra, mutante = false) {
    x = Math.round(x); y = Math.round(y) - (fase ? 1 : 0);
    const izq = dir === 'izquierda';
    const f = (dx, w) => (izq ? 16 - dx - w : dx);
    if (sombra) r(c, x + 3, y + 14 + (fase ? 1 : 0), 10, 2, 'rgba(0,0,0,.25)');
    const pelo = mutante ? '#e8ecd8' : '#f4f4f4';
    r(c, x + f(3, 8), y + 9, 8, 5, pelo);
    r(c, x + f(9, 5), y + 6, 5, 5, pelo);
    r(c, x + f(10, 1), y + 2, 1, 4, pelo); r(c, x + f(12, 1), y + 3, 1, 3, pelo);
    r(c, x + f(12, 1), y + 8, 1, 1, mutante ? '#39ff14' : '#e05a7a');
    if (mutante) r(c, x + f(5, 3), y + 10, 3, 2, '#b8d88a');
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
    if (flags.has('hidrogeno')) { ctx.fillStyle = '#5fd0f0'; ctx.fillRect(-12, -2, 4, 4); }   // pegatina H₂
    ctx.restore();
  }

  // Solo en local: estado y atajos para las pruebas automáticas. En la web publicada no existe.
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    window.__caravan = {
      estado: () => ({ mapa: mapaId, modo, bici: enBici, dialogo: !!dialogo, escena: escena && escena.tipo,
        jugador: { x: jugador.x, y: jugador.y, dir: jugador.dir },
        furgo: { mapa: furgo.mapa, x: Math.round(furgo.x), y: Math.round(furgo.y), ang: +furgo.ang.toFixed(2), v: Math.round(furgo.v) },
        flags: [...flags], huella: Math.round(huella), lanzables: inventario.lanzables, conejos: conejosVivos[mapaId],
        vigilantes: npcs.filter((n) => n.vigila).map((n) => ({ id: n.id, x: n.x, y: n.y, estado: n.estado, ko: !!n.ko, sospecha: +n.sospecha.toFixed(2) })) }),
      ir: (id, x, y, dir = 'abajo') => { modo = 'pie'; cargar(id, { x, y, dir }); },
      furgoA: (id, x, y, ang = 0) => { Object.assign(furgo, { mapa: id, x, y, ang, v: 0 }); },
      flags: (lista) => ganar(lista),
      quitar: (lista) => perder(lista),
      huella: (n) => { huella = n; actualizarHud(); },
      lanzables: (n) => { inventario.lanzables = n; actualizarHud(); },
      escena: (tipo, op) => abrirEscena(tipo, op, (res) => { window.__caravan.ultimo = res; }),
      conducir: () => { if (furgoAqui()) { modo = 'furgo'; } },
      guardar: () => guardarPartida(),
      musica: () => window.CaravanMusica && window.CaravanMusica.sonando,
      dirDe: (id) => (npcs.find((n) => n.id === id) || {}).dir,
    };
  }

  // ------------------------------------------------------------------ puerta: al final, cuando todo está declarado

  function abrir() {
    if (window.CaravanMusica) window.CaravanMusica.desbloquear();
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
