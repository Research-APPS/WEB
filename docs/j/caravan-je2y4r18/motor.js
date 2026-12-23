// CAR(A)VAN · motor de la fase beta: a pie por casillas, en furgo libre (vista cenital), sigilo, escenas.
// Sin imágenes: todo se dibuja con rectángulos para que la página pese pocos KB.
// Las escenas (aventura gráfica, pelea, ajedrez, despiece) viven en sus propios archivos y se registran en
// window.CaravanEscenas; el motor les presta el lienzo, la entrada y los flags.
(() => {
  'use strict';

  const D = window.CARAVAN;
  // Niveles diseñados en Comic Stage (🎮 Niveles): los publicados (niveles.js, lo genera build_site.py) y, cuando se
  // prueba uno desde allí, ese (window.CaravanNivelPrueba). Con un nivel de prueba no se lee ni se guarda la partida.
  const PRUEBA = window.CaravanNivelPrueba || null;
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

  // Teclas pulsadas, discretas en una esquina (feedback de pruebas): teclado, botones táctiles y mando. Una pastilla por
  // tecla, encendida mientras se mantiene y que se apaga sola al soltarla. Las teclas sin uso salen tenues. K la oculta.
  const Teclas = (() => {
    const caja = $('teclas');
    const NOMBRE = { a: 'A', b: 'B', radio: 'radio', menu: 'menú', mapa: 'mapa', movil: 'móvil', cielo: 'cielo', bici: 'bici',
      pausa: 'pausa', palanca: 'palanca', dormir: 'dormir' };
    const TXT = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ' ': 'Espacio', Enter: 'Intro', Escape: 'Esc',
      Backspace: '⌫', Tab: 'Tab', Shift: '⇧', Control: 'Ctrl', Alt: 'Alt', Meta: '⌘' };
    const MANDO = { a: '✕', b: '○', bici: '□', palanca: '△', radio: 'L1/R1', menu: 'Select', pausa: 'Start', dormir: 'L3',
      arriba: '↑', abajo: '↓', izquierda: '←', derecha: '→' };
    const vivas = new Map();   // etiqueta → { el, timer }
    let visible = guardado.get('caravan-teclas') !== '0';
    if (caja) caja.hidden = !visible;
    function on(etiqueta, accion, origen = '') {
      if (!caja || !visible) return;
      let v = vivas.get(etiqueta);
      if (!v) {
        const el = document.createElement('span');
        el.className = 'tecla' + (accion ? '' : ' libre');
        el.innerHTML = `${origen}<b></b>${accion && NOMBRE[accion] ? ' <i></i>' : ''}`;
        el.querySelector('b').textContent = etiqueta;
        if (el.querySelector('i')) el.querySelector('i').textContent = NOMBRE[accion];
        caja.appendChild(el);
        v = { el, timer: null };
        vivas.set(etiqueta, v);
        while (caja.children.length > 6) { const viejo = caja.firstChild; vivas.forEach((x, k) => { if (x.el === viejo) vivas.delete(k); }); viejo.remove(); }
      }
      clearTimeout(v.timer);
      v.el.classList.add('on');
    }
    function off(etiqueta) {
      const v = vivas.get(etiqueta);
      if (!v) return;
      v.el.classList.remove('on');
      clearTimeout(v.timer);
      v.timer = setTimeout(() => { v.el.remove(); vivas.delete(etiqueta); }, 900);
    }
    const teclaTxt = (k) => TXT[k] || (k.length === 1 ? k.toUpperCase() : k);
    return {
      teclado: (e, accion, abajo) => (abajo ? on : off)(teclaTxt(e.key), accion),
      tactil: (btn, accion, abajo) => (abajo ? on : off)(btn.textContent.trim() || accion, accion),
      mando: (accion, abajo) => MANDO[accion] && (abajo ? on : off)('🎮' + MANDO[accion], accion),
      alternar() {
        visible = !visible;
        guardado.set('caravan-teclas', visible ? '1' : '0');
        if (caja) { caja.hidden = !visible; if (!visible) { caja.textContent = ''; vivas.clear(); } }
        rotulo(visible ? '⌨ Teclas pulsadas: visibles (K para ocultarlas)' : '⌨ Teclas pulsadas: ocultas (K para verlas)', 1600);
      },
    };
  })();

  const Entrada = (() => {
    const TECLAS = {
      ArrowUp: 'arriba', w: 'arriba', W: 'arriba', ArrowDown: 'abajo', s: 'abajo', S: 'abajo',
      ArrowLeft: 'izquierda', a: 'izquierda', A: 'izquierda', ArrowRight: 'derecha', d: 'derecha', D: 'derecha',
      z: 'a', Z: 'a', ' ': 'a', Enter: 'a', x: 'b', X: 'b', Escape: 'b', Backspace: 'b', r: 'radio', R: 'radio',
      c: 'menu', C: 'menu', Tab: 'menu', m: 'mapa', M: 'mapa', t: 'movil', T: 'movil', v: 'cielo', V: 'cielo',
      b: 'bici', B: 'bici', p: 'pausa', P: 'pausa', q: 'palanca', Q: 'palanca', n: 'dormir', N: 'dormir',
    };
    const BOTONES = ['arriba', 'abajo', 'izquierda', 'derecha', 'a', 'b', 'radio', 'menu', 'mapa', 'movil', 'cielo', 'bici', 'pausa', 'palanca', 'dormir'];
    const teclado = {}, tactil = {}, retenido = {};   // retenido: toques más cortos que un fotograma
    let ahora = {}, antes = {}, ultima = null, joy = null, palanca = null, gatillos = { gas: 0, freno: 0 }, mandoAntes = {};

    // Con qué juegas (lo último que has tocado): así los textos dicen «Z» en el teclado, «✕» en el mando y «A» en la
    // pantalla. En el teclado, la A del juego es Z (o Espacio / Intro) y la B es X (o Esc): la tecla A mueve a la izquierda.
    let disp = window.matchMedia && matchMedia('(pointer: coarse)').matches ? 'tactil' : 'teclado', padXbox = false;
    const ETIQUETAS = {
      teclado: { a: 'Z', b: 'X', bici: 'B', palanca: 'Q', dormir: 'N', menu: 'C', mapa: 'M', pausa: 'P', radio: 'R', movil: 'T' },
      mando: { a: '✕', b: '○', bici: '□', palanca: '△', dormir: 'L3', menu: 'Select', mapa: 'Select', pausa: 'Start', radio: 'L1' },
      tactil: { a: 'A', b: 'B', palanca: '🔧', dormir: 'D' },
    };
    const pulsar = (origen, n, v) => { origen[n] = v; if (v) { retenido[n] = true; if (DIRS[n]) ultima = n; disp = origen === tactil ? 'tactil' : 'teclado'; } };
    window.addEventListener('keydown', (e) => {
      const escribiendo = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (!$('juego').hidden && !enTerminal() && !escribiendo && !e.repeat && !e.metaKey && !e.ctrlKey) {
        if (e.key === 'k' || e.key === 'K') { Teclas.alternar(); return; }
        Teclas.teclado(e, TECLAS[e.key], true);
      }
      const n = TECLAS[e.key]; if (!n || $('juego').hidden || enTerminal()) return;
      if (e.target && e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
      e.preventDefault(); if (!e.repeat) pulsar(teclado, n, true);
    });
    window.addEventListener('keyup', (e) => { Teclas.teclado(e, TECLAS[e.key], false); const n = TECLAS[e.key]; if (n) teclado[n] = false; });
    window.addEventListener('blur', () => { for (const k in teclado) teclado[k] = false; });

    document.querySelectorAll('.tactil button, #quitar').forEach((btn) => {
      const n = btn.dataset.tecla;
      const on = (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); btn.classList.add('pulsado'); pulsar(tactil, n, true); Teclas.tactil(btn, n, true); };
      const off = () => { btn.classList.remove('pulsado'); tactil[n] = false; Teclas.tactil(btn, n, false); };
      btn.addEventListener('pointerdown', on);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btn.addEventListener(ev, off));
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    // Joystick táctil: el pomo sigue al dedo dentro de la base; da un vector de -1 a 1 en cada eje.
    const zona = document.querySelector('.joystick');
    if (zona) {
      const base = zona.querySelector('.joy-base'), pomo = zona.querySelector('.joy-pomo');
      let dedo = null;
      const mover = (e) => {
        const r = base.getBoundingClientRect(), radio = r.width / 2;
        let x = (e.clientX - r.left - radio) / radio, y = (e.clientY - r.top - radio) / radio;
        const m = Math.hypot(x, y);
        if (m > 1) { x /= m; y /= m; }
        joy = { x, y };
        pomo.style.transform = `translate(${x * radio * 0.6}px, ${y * radio * 0.6}px)`;
      };
      zona.addEventListener('pointerdown', (e) => { e.preventDefault(); dedo = e.pointerId; zona.setPointerCapture?.(e.pointerId); zona.classList.add('activo'); mover(e); });
      zona.addEventListener('pointermove', (e) => { if (e.pointerId === dedo) mover(e); });
      const soltar = (e) => { if (e.pointerId !== dedo) return; dedo = null; joy = null; pomo.style.transform = ''; zona.classList.remove('activo'); };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => zona.addEventListener(ev, soltar));
      zona.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    // Mando: con el mapa «standard» del navegador (la mayoría, también el de PS3 en Chrome) o, si el navegador no
    // lo reconoce, con el orden de botones del DualShock 3 tal cual.
    const DS3 = { a: 14, b: 13, cuadrado: 15, triangulo: 12, l1: 10, r1: 11, l2: 8, r2: 9, arriba: 4, abajo: 6, izquierda: 7, derecha: 5, select: 0, start: 3, l3: 1 };
    const STD = { a: 0, b: 1, cuadrado: 2, triangulo: 3, l1: 4, r1: 5, l2: 6, r2: 7, arriba: 12, abajo: 13, izquierda: 14, derecha: 15, select: 8, start: 9, l3: 10 };
    let avisado = null;
    function mando() {
      const out = {};
      palanca = null; gatillos = { gas: 0, freno: 0 };
      const ps3 = window.CaravanPS3 && window.CaravanPS3.estado();   // DualShock 3 por WebHID (mando_ps3.js)
      if (ps3) {
        if (Math.hypot(ps3.lx, ps3.ly) > 0.25) palanca = { x: ps3.lx, y: ps3.ly };
        gatillos = { gas: ps3.gas, freno: ps3.freno };
        out.arriba = ps3.arriba; out.abajo = ps3.abajo; out.izquierda = ps3.izquierda; out.derecha = ps3.derecha;
        out.a = ps3.x; out.b = ps3.circulo; out.bici = ps3.cuadrado; out.radio = ps3.l1 || ps3.r1; out.palanca = ps3.triangulo; out.menu = ps3.select;
        out.pausa = ps3.start; out.dormir = ps3.l3;
        return out;
      }
      const lista = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const g of lista) {
        if (!g || !g.connected) continue;
        const ps3 = g.mapping !== 'standard' && /054c|playstation|sixaxis|dualshock|sony/i.test(g.id) && g.buttons.length >= 16;
        padXbox = /xbox|xinput|microsoft/i.test(g.id);
        const M = ps3 ? DS3 : STD;
        if (avisado !== g.id) { avisado = g.id; window.dispatchEvent(new CustomEvent('caravan-mando', { detail: { id: g.id, ps3, mapa: g.mapping } })); }
        const b = (k) => !!(g.buttons[M[k]] && g.buttons[M[k]].pressed);
        const v = (k) => (g.buttons[M[k]] ? g.buttons[M[k]].value || (g.buttons[M[k]].pressed ? 1 : 0) : 0);
        const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
        if (Math.hypot(ax, ay) > 0.25) palanca = { x: ax, y: ay };
        gatillos = { gas: v('r2'), freno: v('l2') };
        out.arriba = b('arriba'); out.abajo = b('abajo'); out.izquierda = b('izquierda'); out.derecha = b('derecha');
        out.a = b('a'); out.b = b('b'); out.bici = b('cuadrado'); out.radio = b('l1') || b('r1'); out.palanca = b('triangulo'); out.menu = b('select');
        out.pausa = b('start'); out.dormir = b('l3');
        break;
      }
      return out;
    }

    // El joystick o la palanca también cuentan como cruceta (eje dominante) para andar y moverse por los menús.
    function digital(v, out) {
      if (!v || Math.hypot(v.x, v.y) < 0.45) return;
      if (Math.abs(v.x) > Math.abs(v.y)) out[v.x > 0 ? 'derecha' : 'izquierda'] = true;
      else out[v.y > 0 ? 'abajo' : 'arriba'] = true;
    }

    return {
      actualizar() {
        antes = ahora;
        const m = mando();
        for (const n of BOTONES) if (!!m[n] !== !!mandoAntes[n]) { Teclas.mando(n, !!m[n]); if (m[n]) disp = 'mando'; }   // solo botones del mando
        mandoAntes = { ...m };
        digital(joy, m); digital(palanca, m);
        ahora = {};
        for (const n of BOTONES) {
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
      // Dirección analógica (joystick táctil o palanca izquierda del mando), o null si no se usa.
      vector() {
        if (joy && Math.hypot(joy.x, joy.y) > 0.2) return joy;
        return palanca;
      },
      gatillos: () => gatillos,
      // Cómo se llama el botón `n` en lo que estás usando («Z», «✕», «A»…).
      nombre(n) {
        if (disp === 'mando' && padXbox && (n === 'a' || n === 'b')) return n.toUpperCase();
        return (ETIQUETAS[disp] && ETIQUETAS[disp][n]) || ETIQUETAS.teclado[n] || n.toUpperCase();
      },
      get dispositivo() { return disp; },
    };
  })();
  // {A}, {B}, {bici}… en un texto → el nombre del botón en el dispositivo que estás usando
  const conTeclas = (t) => t.replace(/\{(A|B|bici|palanca|dormir)\}/g, (_, k) => Entrada.nombre(k.length === 1 ? k.toLowerCase() : k));

  // ------------------------------------------------------------------ sin zoom
  // El viewport ya lo pide (user-scalable=no), pero Safari lo ignora: se cortan pellizcos y Ctrl+rueda. El doble toque
  // lo quita touch-action: manipulation (CSS).
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault()));
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault());
  window.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault();
  });

  // ------------------------------------------------------------------ estado

  let ctx, mapa, mapaId, jugador, furgo, npcs = [], humo = [], ceniza = [], cambios = {}, conejos = [];
  let modo = 'pie', enBici = false, dialogo = null, transicion = null, escena = null, reloj = 0, nombre, corto, huella = 0;
  let carga = null, proyectil = null, contaminado = 0, golpes = 0, inaba = null;
  // Atropellos: dinero para el médico privado, la emergencia en curso y lo que dura el pinchazo psicodélico.
  let enBrazos = null, ecoT = 0;                              // animal desmayado que llevas en brazos (rescate)
  let detencion = null, agentesN = 0;              // la paliza del INABA en curso; agentes que han salido
  let dinero = 0, emergencia = null, psico = 0, psicoT = 0, globos = [], bajadoT = -99;
  const PRECIO_MEDICO = D.atropello.precio, DINERO_INICIAL = 100;
  // Palanca del maletero: la vuelta corriendo alrededor de la furgo, el polvo y lo que sale volando.
  let palanca = null, palancaEspera = 0, polvo = [], volando = [];
  // Limpiabajos (el plus del tío Pedro al conseguir el contrato): mientras mantienes Q junto a la furgo, petardazos de
  // aire por debajo del chasis que empujan a los coches de alrededor. Y el perro del tío Pedro cuando te sigue.
  let soplo = null, ondas = [], perro = null, psicoSueno = false, quitarVisto = null;
  // Golpes de la furgo (0–100 %); el robo de un coche en curso y el coche robado que conduces (tu furgo se queda
  // aparcada); textos grandes y puntos de las peleas a pie; conductores tumbados; N mantenida para dormir.
  let danio = 0, robo = null, robado = null, gritos = [], tirados = [], sueno = 0, wtfVisto = null;
  const comboPie = { mult: 1, t: 0, total: 0 };
  // Micelio en los pies (mordisco de un conejo mutante): segundos que quedan, el rastro de este mapa (verde → negro),
  // cuándo empezaste a hundirte y dónde te tragó la tierra (para volver ahí si sales del subsuelo).
  let micelioPies = 0, rastro = [], negros = 0, avisoNegro = false, hundiendo = 0, vuelta = null, sombra = null;
  const bolsasSuelo = {};     // mapa → [{x, y, t}] en píxeles: bolsas de basura tiradas en la calzada
  let coches = [], drones = [], cruce = null, temblor = 0, chispas = [], radioIdx = 0, pitido = 0, escaneado = false;
  const marcas = {};          // mapa → derrapes en el asfalto   // contaminado: huella de gasoil que aún no ha matado conejos
  const cam = { x: 0, y: 0 };
  const flags = new Set();
  const pisado = {};          // mapa → { "x,y": tile }: césped muerto, charcos limpios
  const sueltos = {};         // mapa → [{x, y}]: lo que has lanzado y sigue en el suelo
  const conejosVivos = {};    // mapa → cuántos conejos mutantes quedan
  const inventario = { lanzables: 0, bolsas: 0 };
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

    if (window.CaravanPantallas) window.CaravanPantallas.conectar(pantallasAPI);
    const partida = PRUEBA ? null : leerPartida();
    nombre = partida ? partida.nombre : D.nombres[Math.floor(Math.random() * D.nombres.length)];
    corto = nombre.split(' ')[0];

    furgo = { ...D.furgoInicio, v: 0 };
    jugador = { x: 0, y: 0, px: 0, py: 0, dir: 'abajo', paso: null, pie: 0, quieto: true, espera: 0 };
    if (partida) {
      restaurar(partida);
      rotulo(`Partida recuperada: ${nombre}`, 2600);
    } else {
      cargar(D.inicio.mapa, { x: D.inicio.x, y: D.inicio.y, dir: D.inicio.dir });
      if (window.CaravanCielo) window.CaravanCielo.cargar(null);
      if (window.CaravanViaje && window.CaravanViaje.cargar) window.CaravanViaje.cargar(null);
      if (window.CaravanEco) window.CaravanEco.cargar(null);
      dinero = DINERO_INICIAL;
      rotulo(`Hoy eres: ${nombre}`, 2600);
    }
    if (PRUEBA) {
      (PRUEBA.flags || []).forEach((f) => flags.add(f));
      empezarNivel(PRUEBA.id);
      rotulo(`Prueba de nivel: ${PRUEBA.nombre}`, 2600);
    }
    setTimeout(() => rotulo(mapa.nombre), 2800);
    actualizarHud();
    pedirPersistencia();
    // Competencias: las que ya te corresponden (también al recuperar una partida v1) y el botón ✦ de la esquina.
    if (window.CaravanCompetencias) setTimeout(() => window.CaravanCompetencias.revisar(), 3200);
    $('menu-boton').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const P = window.CaravanPantallas;
      if (!P || escena || dialogo) return;
      if (P.abierta) P.cerrar(); else P.abrir('menu');
    });
    // 🧪 3D: se guarda la partida antes de irse, para que la vista 3D empiece donde está la furgo
    $('demo3d').addEventListener('click', () => { if (window.CaravanPartida) window.CaravanPartida.ponerCarretera('3d'); guardarPartida(); if (window.CaravanPortada) window.CaravanPortada.mostrar(); });
    // 🗺: el mapa (el botón de la esquina y el del minimapa), igual que M
    for (const id of ['mapa-boton', 'minimapa-abrir']) $(id).addEventListener('click', (e) => {
      e.currentTarget.blur();
      const P = window.CaravanPantallas;
      if (!P || escena || dialogo) return;
      if (P.abierta === 'mapa') P.cerrar(); else P.abrir('mapa');
    });
    $('competencias-boton').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const Cons = window.CaravanCompetencias;
      if (!Cons || escena || dialogo) return;
      if (Cons.abierto) Cons.cerrar(); else if (!Cons.abrir()) rotulo('Las competencias aún no han cargado');
    });
    window.addEventListener('caravan-mando', (e) => {
      if (e.detail.aviso) { rotulo(`🎮 ${e.detail.aviso}`, 3500); return; }
      rotulo(`🎮 Mando conectado${e.detail.ps3 ? ' (PS3)' : ''}`, 2400);
      if (e.detail.ps3) $('ps3-boton').textContent = '🎮 PS3 ✓';
    });
    const botonPs3 = $('ps3-boton');
    botonPs3.hidden = !(window.CaravanPS3 && window.CaravanPS3.disponible);
    botonPs3.addEventListener('click', async () => {
      botonPs3.blur();
      if (window.CaravanPS3.conectado) { rotulo('El mando de PS3 ya está conectado'); return; }
      const ok = await window.CaravanPS3.conectar();
      if (!ok) rotulo('No se ha conectado. ¿Está enchufado por USB? Elígelo en la lista que sale. Detalles: añade ?mando a la dirección.', 4000);
    });
    if (/[?&]mando\b/.test(location.search)) probarMando();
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
      const dt = Math.max(0, Math.min(0.05, (ms - previo) / 1000)); previo = ms;   // el primer fotograma puede venir con hora anterior
      actualizar(dt); percibir(dt); dibujar();
      requestAnimationFrame(bucle);
    };
    requestAnimationFrame(bucle);
    // venías del 3D (o de cargar): fuera la portada en cuanto se dibuja; si vas a la carretera 3D, se queda
    if (window.CaravanPortada && !irA3D) window.CaravanPortada.quitar();
    if (window.CaravanPortada) window.CaravanPortada.precargar();
  }

  // En horizontal con pantalla táctil, el lienzo ocupa todo el alto y los controles van encima, translúcidos.
  // En móvil los controles nunca tapan la pantalla: en vertical van debajo (y los botones de arriba, encima); en
  // horizontal, el joystick y los botones en columnas a los lados y la pantalla en el hueco que dejan, medido de verdad.
  function ajustar() {
    const tactil = matchMedia('(pointer: coarse)').matches;
    const horizontal = window.innerWidth > window.innerHeight;
    document.body.classList.toggle('apaisado', tactil && horizontal);
    document.body.classList.toggle('vertical', tactil && !horizontal);
    const pantalla = $('pantalla');
    let ancho = window.innerWidth - 16, alto = window.innerHeight - 70, desvio = 0;
    if (tactil && horizontal) {
      const joy = document.querySelector('.joystick').getBoundingClientRect();
      const botones = document.querySelector('.botones').getBoundingClientRect();
      const esquina = document.querySelector('.esquina').getBoundingClientRect();
      const izq = Math.max(joy.right, esquina.right) + 8, der = botones.left - 8;
      ancho = der - izq; alto = window.innerHeight - 8;
      desvio = (izq + der) / 2 - window.innerWidth / 2;          // centrada en el hueco, no en la pantalla
    } else if (tactil) {
      const estilo = getComputedStyle($('juego'));
      alto = window.innerHeight - parseFloat(estilo.paddingTop) - parseFloat(estilo.paddingBottom)
        - document.querySelector('.tactil').offsetHeight - 12 - 62;   // 62: la fila de 📻, Q y D, encima de B y A
    }
    let s = Math.min(ancho / W, alto / H);
    s = s >= 2 && !tactil ? Math.floor(s) : Math.max(1, s);
    $('lienzo').style.width = `${Math.floor(W * s)}px`;
    $('lienzo').style.height = `${Math.floor(H * s)}px`;
    pantalla.style.transform = desvio ? `translateX(${Math.round(desvio)}px)` : '';
  }

  // destino: { x, y, dir } a pie, o { furgo: { x, y } } si se llega conduciendo.
  // ------------------------------------------------------------------ niveles de Comic Stage

  let nivelEnCurso = null;          // { id, t, vistos, ko, lanzables }: lo que se cuenta al llegar a la salida

  function montarNiveles() {
    for (const lv of [...(window.CaravanNiveles || []), ...(PRUEBA ? [PRUEBA] : [])]) D.mapas[lv.id] = mapaDeNivel(lv);
  }

  // Del contrato del nivel (comic-stage: stage/levels.py) a un mapa del juego. Las salidas (E) son la meta.
  function mapaDeNivel(lv) {
    const puertas = [];
    lv.filas.forEach((fila, y) => [...fila].forEach((ch, x) => { if (ch === 'E') puertas.push({ x, y, meta: true }); }));
    return {
      nombre: lv.nombre, filas: lv.filas, nivel: lv, puertas, carteles: [],
      objetos: (lv.objetos || []).map((o) => ({ ...o, id: `${lv.id}-${o.id}` })),
      npcs: (lv.npcs || []).map((n, i) => {
        const tipo = D.enemigos[n.tipo] || D.enemigos.operario;
        const ruta = n.ruta && n.ruta.length > 1 ? n.ruta : [[n.x, n.y], [n.x, n.y]];
        return { id: `${lv.id}-${n.id || i}`, nombre: tipo.nombre, x: n.x, y: n.y, dir: n.dir || 'abajo', aspecto: tipo.aspecto,
          vigila: { ruta, vision: n.vision || tipo.vision }, dialogos: [{ lineas: [tipo.frase] }] };
      }),
    };
  }

  // Empezar (o repetir) un nivel: todo como al principio, también lo que se cogió dentro.
  function empezarNivel(id) {
    const lv = D.mapas[id].nivel;
    for (const f of [...flags]) if (f.startsWith(`cogido:${id}-`)) flags.delete(f);
    if (nivelEnCurso && nivelEnCurso.id === id) inventario.lanzables = nivelEnCurso.lanzables;
    pisado[id] = {}; sueltos[id] = [];
    nivelEnCurso = { id, t: 0, vistos: 0, ko: 0, lanzables: inventario.lanzables };
    modo = 'pie'; enBici = false;
    cargar(id, { x: lv.inicio.x, y: lv.inicio.y, dir: lv.inicio.dir || 'abajo' });
  }

  function nivelSuperado() {
    const n = nivelEnCurso || { t: 0, vistos: 0, ko: 0 }, lv = mapa.nivel;
    const mmss = `${Math.floor(n.t / 60)}:${String(Math.floor(n.t % 60)).padStart(2, '0')}`;
    const limpio = !n.vistos && !n.ko ? ' Nadie te ha visto: sigilo perfecto.' : '';
    abrirDialogo([`¡Nivel superado! ${lv.nombre}`, `Tiempo: ${mmss} · Te han visto ${n.vistos} ${n.vistos === 1 ? 'vez' : 'veces'} · K.O.: ${n.ko}.${limpio}`,
      'Vuelves a empezar el nivel.'], null, () => empezarNivel(mapaId));
  }

  // La carretera se juega en la vista 3D (nucleo/partida.js → carretera; «2D» en el 3D la devuelve aquí): al llegar al
  // mapa abierto, en cuanto no haya nada a medias, se guarda y se pasa a 3d/. Las ciudades siguen aquí, en 2D.
  let irA3D = false;
  // dónde volver a la carretera 3D al salir de un campamento de WTF (lo pone y lo quita la vista 3D)
  let retorno3d = null;
  // (con un hito del panel de pruebas cargado, no: los hitos prueban la carretera 2D)
  // Decisión del usuario (2026-12-16): de momento el 3D es una prueba y el 2D no salta solo; se entra con «🧪 3D».
  const SALTO_AUTOMATICO_3D = false;
  const carretera3D = () => SALTO_AUTOMATICO_3D && !PRUEBA && !guardado.get('caravan-hito-activo') && window.CaravanPartida && window.CaravanPartida.carretera === '3d';
  function pasarA3D() {
    if (!irA3D || !mapa || !mapa.mundo || robado || detencion || flags.has('detenido')) {
      irA3D = false;
      if (window.CaravanPortada) window.CaravanPortada.quitar(0);
      return false;
    }
    if (transicion || dialogo || escena) return false;
    if (!guardarPartida()) return false;
    irA3D = false;
    location.href = '3d/#seguir';
    return true;
  }

  function cargar(id, destino) {
    mapaId = id; mapa = D.mapas[id];
    irA3D = !!(mapa && mapa.mundo && carretera3D());
    // la carretera va en 3D: la portada tapa el mapa abierto del 2D mientras se pasa (nucleo/portada.js)
    if (irA3D && window.CaravanPortada) window.CaravanPortada.mostrar();
    pisado[id] = pisado[id] || {};
    sueltos[id] = sueltos[id] || [];
    recalcularCambios();
    if (destino.furgo) {
      Object.assign(furgo, destino.furgo, { mapa: id });
    } else {
      Object.assign(jugador, { x: destino.x, y: destino.y, px: destino.x * T, py: destino.y * T, dir: destino.dir, paso: null });
    }
    if (!mapa.exterior) enBici = false;
    npcs = (mapa.npcs || []).filter((n) => !(n.perro && perroFuera())).map(copiaNpc);
    if (perroFuera() && !destino.furgo) colocarPerro();
    humo = []; ceniza = []; carga = null; proyectil = null; rastro = []; negros = 0;
    soltarConejos();
    moverCamara(0, true);
    iniciarTrafico();
    actualizarHud();
  }

  const copiaNpc = (n) => ({
    ...n, x0: n.x, y0: n.y, px: n.x * T, py: n.y * T, paso: null, pie: 0, espera: 1 + Math.random() * 2,
    estado: 'patrulla', idx: 1, sospecha: 0, icono: null, iconoT: 0,
  });
  const perroFuera = () => !!(window.CaravanRecados && window.CaravanRecados.perroFuera);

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
    limpiabajos: '💥 Limpiabajos: mantén Q (o el botón «Q quitar») junto a la furgo',
    quiero_irme: '😤 Camperiza la furgo en el taller de Bill el Púas (Mérida)',
    camper: '🚐 Furgo camperizada: ya se puede dormir en ella',
    independiente: '🚐 Ahora vives en la furgo. Para dormir: menú (C) → 🛏 Dormir',
    sismico: 'Has hablado con Sísmico',
    tarea1_hecha: 'Tarea hecha: el pasillo B está limpio',
    cafe: 'Tienes el café del encargado',
    llave_lab: 'Tienes la llave del laboratorio H₂',
    modulo_h2: '¡Tienes el módulo de hidrógeno! Ahora sal sin que te vean',
    modulo_lidar: 'Tienes un LiDAR. Súbete a la furgo para montarlo',
    lidar: 'LiDAR montado: verás venir los choques',
    bici: '¡Tienes bici! Fuera, pulsa {bici} para montarte',
    hidrogeno: '¡La furgo ya va con hidrógeno!',
    goma: 'Tienes una goma elástica',
    horquilla: 'Tienes una horquilla de madera',
    foto_guardia: 'Tienes una foto comprometida del guardia',
    vaquero_atomico: 'Has encontrado la transmisión del Vaquero Atómico',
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
    for (const f of nuevos) if (f.startsWith('wtf-charla-')) experiencia('wtf_charla', f);
    for (const f of nuevos) if (['tarea1', 'tarea2', 'tarea3'].includes(f) && window.CaravanRecados) window.CaravanRecados.harto(recadosAPI, 'inventrolla', f);
    // las tareas para InventRolla en Badajoz también cuentan para el mundo (ecosim.js): más industria en la zona
    const V = window.CaravanViaje, Eco = window.CaravanEco;
    for (const f of nuevos) if (['tarea1_hecha', 'tarea2_hecha'].includes(f) && V && V.datos && Eco) Eco.turnoInventRolla(...V.sitioDe({}));
    recalcularCambios();
    actualizarHud();
    if (window.CaravanCompetencias) window.CaravanCompetencias.revisar();
  }

  // Experiencia por acciones (competencias.js; la tabla viene de AIRAM). `una`: solo cuenta la primera vez.
  // Si cuenta, también avanza los encargos que te dan en sueños (recados.js).
  function experiencia(accion, una) {
    const r = window.CaravanCompetencias ? window.CaravanCompetencias.accion(accion, una) : undefined;
    if (r !== false && window.CaravanRecados) window.CaravanRecados.accion(accion, recadosAPI);
  }

  function perder(lista) {
    for (const f of (lista || '').split(',').filter(Boolean)) flags.delete(f);
    recalcularCambios();
    actualizarHud();
  }

  function actualizarHud() {
    if (!mapa) return;
    document.body.classList.toggle('conduciendo', modo === 'furgo');
    const obj = mapa.nivel ? { texto: 'Llega a la salida (E) sin que te pillen' } : D.objetivos.find((o) => cumple(o.si));
    $('objetivo').textContent = obj ? obj.texto : '';
    const enc = !mapa.nivel && window.CaravanRecados ? window.CaravanRecados.objetivo(recadosAPI) : '';
    $('encargo').textContent = enc; $('encargo').hidden = !enc;
    $('huella').hidden = huella <= 0 && modo !== 'furgo';
    $('huella-barra').style.width = `${Math.min(100, huella / D.limiteHuella * 100)}%`;
    $('huella').classList.toggle('peligro', huella > D.limiteHuella * 0.75);
    const inv = [];
    if (inventario.lanzables) inv.push(`🔩 ${inventario.lanzables}`);
    if (inventario.bolsas) inv.push(`🛍 ${inventario.bolsas}`);
    if (robado) inv.push('🚗 robado');
    if (micelioPies > 0) inv.push(`🦶🍄 ${Math.ceil(micelioPies)} s`);
    if (negros > 0) inv.push(`${negros >= D.micelio.limite * D.micelio.aviso ? '⚠' : ''}⚫ ${negros}/${D.micelio.limite}`);
    const d = Math.round(danioDe());
    if (d > 0) inv.push(`${d >= 80 ? '🔥' : '🔧'} ${d} %`);
    if (flags.has('bici')) inv.push(enBici ? '🚲 en bici' : '🚲');
    inv.push(`💶 ${dinero} €`);
    // lo que lleva la furgo: basura para reciclar y animales en el transportín (ecosim.js); y lo que llevas en brazos
    const Eco = window.CaravanEco;
    if (Eco) {
      const n = Eco.totalResiduos(), an = Eco.estado.carga.animales.length;
      if (n) inv.push(`🗑 ${n}/${Eco.CAPACIDAD_RESIDUOS}`);
      if (an || enBrazos) inv.push(`🐾 ${an}/${Eco.capacidadAnimales()}${enBrazos ? ' +1 en brazos' : ''}`);
    }
    if (mapa.conejos) inv.push(`🐇 ${conejosVivos[mapaId] ?? mapa.conejos}`);
    $('inventario').textContent = inv.join('  ');
    $('inventario').hidden = !inv.length;
  }

  // ------------------------------------------------------------------ partida guardada
  // Se guarda sola en localStorage cada pocos segundos (solo en momentos tranquilos: sin diálogos, escenas ni
  // transiciones) y al cerrar o cambiar de pestaña. Dura hasta que se borren los datos del sitio; además se pide
  // al navegador almacenamiento persistente para que no lo limpie él solo cuando le falte espacio.

  const PARTIDA = window.CaravanPartida ? window.CaravanPartida.CLAVE : 'caravan-partida-v1';   // nucleo/partida.js
  let ultimaGuardada = null, borrando = false;

  function leerPartida() {
    try {
      const p = JSON.parse(guardado.get(PARTIDA) || 'null');
      const mundo = D.mundo && D.mundo.id, ent = D.mundo && D.mundo.entradas[0];
      const delMundo = (id) => id === mundo || /^(wtf|inv)-/.test(String(id));   // el mapa abierto, campamentos y sucursales
      if (p && mundo && !D.mapas[mundo] && (delMundo(p.mapa) || (p.furgo && delMundo(p.furgo.mapa)))) {
        p.mapa = ent.a; p.modo = 'furgo'; p.furgo = { mapa: ent.a, ...ent.furgo };
      }
      if (!p || (p.v !== 1 && p.v !== 2) || !D.mapas[p.mapa] || !D.mapas[p.furgo.mapa]) return null;
      return p;
    } catch (e) { return null; }
  }

  function guardarPartida() {
    if (PRUEBA || !mapa || borrando || escena || dialogo || transicion || jugador.paso || robo || hundiendo > 0 || enTerminal()) return false;
    // con un coche robado se guarda a pie donde está el coche, y tu furgo donde la dejaste
    const F = robado ? robado.furgo : furgo;
    const p = {
      v: 2, nombre, mapa: mapaId, modo: robado ? 'pie' : modo, bici: enBici,
      jugador: robado ? { x: Math.floor(furgo.x / T), y: Math.floor(furgo.y / T), dir: jugador.dir } : { x: jugador.x, y: jugador.y, dir: jugador.dir },
      furgo: { mapa: F.mapa, x: Math.round(F.x), y: Math.round(F.y), ang: +F.ang.toFixed(3) },
      danio: Math.round(danio), bolsas: inventario.bolsas,
      micelio: micelioPies > 0 ? Math.ceil(micelioPies) : undefined, vuelta: vuelta || undefined,
      flags: [...flags], huella: +huella.toFixed(2), contaminado: +contaminado.toFixed(2),
      lanzables: inventario.lanzables, pisado, sueltos, conejos: conejosVivos, radio: radioIdx,
      // v2: experiencia y competencias (las partidas v1 se leen igual, empezando de cero)
      competencias: window.CaravanCompetencias ? window.CaravanCompetencias.guardar() : undefined,
      reloj: window.CaravanCielo ? window.CaravanCielo.guardar() : undefined,
      movil: window.CaravanPantallas ? window.CaravanPantallas.guardar() : undefined,
      dinero, psico: Math.round(psico), agentes: agentesN, brazos: enBrazos || undefined,
      eco: window.CaravanEco ? window.CaravanEco.guardar() : undefined,
      viaje: window.CaravanViaje && window.CaravanViaje.guardar ? window.CaravanViaje.guardar() : undefined,
      recados: window.CaravanRecados ? window.CaravanRecados.guardar() : undefined,
      retorno3d: retorno3d || undefined,
    };
    const txt = JSON.stringify(p);
    if (txt === ultimaGuardada) return true;
    guardado.set(PARTIDA, txt);
    ultimaGuardada = txt;
    return true;
  }

  function restaurar(p) {
    // guardada dentro de un nivel que ya no está publicado: se vuelve al principio de ese sitio del juego
    if (!D.mapas[p.mapa]) Object.assign(p, { mapa: D.inicio.mapa, modo: 'pie', jugador: { x: D.inicio.x, y: D.inicio.y, dir: D.inicio.dir } });
    p.flags.forEach((f) => flags.add(f));
    huella = p.huella || 0; contaminado = p.contaminado || 0; retorno3d = p.retorno3d || null;
    inventario.lanzables = p.lanzables || 0; inventario.bolsas = p.bolsas || 0; danio = p.danio || 0;
    micelioPies = p.micelio || 0; vuelta = p.vuelta || null;
    if (D.mapas[p.mapa] && D.mapas[p.mapa].subsuelo && !vuelta) vuelta = { mapa: D.inicio.mapa, x: D.inicio.x, y: D.inicio.y, dir: D.inicio.dir };
    radioIdx = p.radio || 0;
    if (window.CaravanCompetencias) window.CaravanCompetencias.cargar(p.competencias);
    if (window.CaravanCielo) window.CaravanCielo.cargar(p.reloj);
    if (window.CaravanPantallas) window.CaravanPantallas.cargar(p.movil);
    if (window.CaravanViaje && window.CaravanViaje.cargar) window.CaravanViaje.cargar(p.viaje);
    dinero = p.dinero ?? DINERO_INICIAL; psico = p.psico || 0; agentesN = p.agentes || 0; enBrazos = p.brazos || null;
    if (window.CaravanEco) window.CaravanEco.cargar(p.eco);
    if (window.CaravanRecados) window.CaravanRecados.cargar(p.recados);
    Object.assign(pisado, p.pisado); Object.assign(sueltos, p.sueltos); Object.assign(conejosVivos, p.conejos);
    if (p.furgo.lugar && D.mapas[p.furgo.mapa].mundo) Object.assign(p.furgo, window.CaravanViaje.salidaDe(p.furgo.lugar) || {});
    Object.assign(furgo, p.furgo, { v: 0 });
    if (p.modo === 'furgo' && p.furgo.mapa === p.mapa) {
      modo = 'furgo';
      Object.assign(jugador, { x: p.jugador.x, y: p.jugador.y, px: p.jugador.x * T, py: p.jugador.y * T, dir: p.jugador.dir });
      cargar(p.mapa, { furgo: { x: furgo.x, y: furgo.y, ang: furgo.ang, v: 0 } });
    } else {
      cargar(p.mapa, { x: p.jugador.x, y: p.jugador.y, dir: p.jugador.dir });
      enBici = !!p.bici && !!mapa.exterior && flags.has('bici');
    }
    // lo que dejó a medias la vista 3D: si allí te pilló el INABA, aquí acabas en el calabozo
    if (p.pendiente && p.pendiente.tipo === 'carcel' && D.mapas.carcel) {
      irA3D = false;
      alCalabozo(agenteINABA(p.pendiente.agente || 0));
    }
  }

  // Con ?mando en la dirección: un panel con los botones y ejes que ve el navegador, para ajustar mandos raros.
  function probarMando() {
    const panel = document.createElement('pre');
    panel.className = 'prueba-mando';
    document.body.appendChild(panel);
    setInterval(() => {
      const ps3 = window.CaravanPS3;
      const pasos = ps3 ? `\n— PS3 (WebHID) —\n${ps3.registro().join('\n') || '(nada aún)'}` : '';
      if (ps3 && ps3.conectado && ps3.informes()) {
        const e = ps3.estado() || {};
        panel.textContent = `PS3 por WebHID · ${ps3.informes()} datos\npulsados: ${Object.keys(e).filter((k) => e[k] === true).join(' ') || '—'}\n`
          + `palanca: ${(e.lx || 0).toFixed(2)} ${(e.ly || 0).toFixed(2)} · gas ${(e.gas || 0).toFixed(2)} · freno ${(e.freno || 0).toFixed(2)}\n`
          + `bytes: ${(ps3.crudo() || []).join(' ')}${pasos}`;
        return;
      }
      const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean);
      if (!g) { panel.textContent = `Ningún mando por la API de mandos. Pulsa un botón (el PS del centro en el de PS3) para que el navegador lo vea, o el botón «🎮 Mando PS3».${pasos}`; return; }
      const pulsados = g.buttons.map((b, i) => (b.pressed ? `${i}${b.value && b.value < 1 ? `(${b.value.toFixed(2)})` : ''}` : null)).filter(Boolean);
      panel.textContent = `${g.id}\nmapa: ${g.mapping || '(ninguno)'} · ${g.buttons.length} botones · ${g.axes.length} ejes\n`
        + `pulsados: ${pulsados.join(' ') || '—'}\nejes: ${g.axes.map((a) => a.toFixed(2)).join('  ')}${pasos}`;
    }, 100);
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
      if (tipo === 'pelea' && res === 'gana') experiencia('pelea_ganada');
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
    if (quien === jugador && cocheEn(x * T + 8, y * T + 8, 2)) return true;
    if (conejos.some((c) => c !== quien && c.x === x && c.y === y)) return true;
    if (quien === jugador && mapa.mundo && window.CaravanViaje && window.CaravanViaje.animalEn(x * T + 8, y * T + 8, 3)) return true;
    return vivos().some((n) => n !== quien && n.x === x && n.y === y);
  }

  // En el mapa abierto se anda por el campo, las carreteras, las calles y los vados; en bici, también por los ríos.
  const pasa = (ch, quien) => D.pasable.includes(ch) || (mapa.mundo && (D.mundo.pasable.includes(ch) || (quien === jugador && enBici && ch === 'w')));
  const libre = (x, y, quien) => pasa(tile(x, y), quien) && !ocupado(x, y, quien);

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
    if (irA3D && pasarA3D()) return;
    if (nivelEnCurso && mapaId === nivelEnCurso.id && !dialogo && !escena) nivelEnCurso.t += dt;
    Entrada.actualizar();
    if (window.CaravanMusica) window.CaravanMusica.tocar(temaActual());

    if (escena) { escena.actualizar(dt); return; }

    const Cons = window.CaravanCompetencias, Pant = window.CaravanPantallas;
    if (Cons && Cons.abierto) {
      for (const n of ['arriba', 'abajo', 'izquierda', 'derecha', 'a', 'b', 'menu']) if (Entrada.pulsa(n)) Cons.tecla(n);
      return;
    }
    if (Pant && Pant.abierta) {
      for (const n of ['arriba', 'abajo', 'izquierda', 'derecha', 'a', 'b', 'menu', 'radio', 'mapa', 'movil', 'cielo', 'pausa']) if (Entrada.pulsa(n)) Pant.tecla(n);
      Pant.actualizar(dt);
      return;
    }
    if (Pant && !dialogo && !transicion && !enTerminal()) {
      const cual = ['menu', 'mapa', 'movil', 'cielo', 'pausa'].find((n) => Entrada.pulsa(n));
      if (cual) { Pant.abrir(cual === 'pausa' ? 'pausa' : cual); return; }
    }
    if (window.CaravanCielo) window.CaravanCielo.avanzar(dt);
    efectoPsico(dt);

    if (transicion) {
      transicion.t += dt;
      if (transicion.fase === 'espera') {          // el reloj corre a toda prisa mientras esperas
        const paso = Math.min(dt, Math.max(0, transicion.dur - (transicion.t - dt)));
        if (window.CaravanCielo) window.CaravanCielo.pasar(transicion.minutos * paso / transicion.dur);
        if (transicion.t >= transicion.dur) {
          const fin = transicion.alLlegar;
          transicion = { fase: 'entra', t: 0, alLlegar: fin };
        }
        return;
      }
      const td = transicion.lento || 0.18;          // fundido: rápido al cambiar de mapa, lento al acabar en el calabozo
      if (transicion.fase === 'sale' && transicion.t >= td) {
        cargar(transicion.a, transicion.destino);
        transicion = { fase: 'entra', t: 0, alLlegar: transicion.alLlegar, lento: transicion.lento && 0.8 };
        rotulo(mapa.nombre);
      } else if (transicion.fase === 'entra' && transicion.t >= td) {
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
    for (const g of globos) g.t += dt;
    globos = globos.filter((g) => g.t < g.dura);
    if (dialogo) { actualizarDialogo(dt); moverCamara(dt); return; }

    for (const n of npcs) (n.vigila ? moverVigilante : moverNpc)(n, dt);
    moverConejos(dt);
    moverTrafico(dt);
    moverDrones(dt);
    moverBolsas(dt);
    for (const g of gritos) g.t += dt;
    gritos = gritos.filter((g) => g.t < g.vida);
    comboPie.t = Math.max(0, comboPie.t - dt);
    for (const t of tirados) t.t -= dt;
    tirados = tirados.filter((t) => t.t > 0);
    if (proyectil) avanzarProyectil(dt);

    const aPie = modo !== 'furgo';                 // si te bajas en este fotograma, la B ya está gastada
    if (modo === 'furgo' && !detencion && Entrada.pulsa('bici')) bajarEnBici();
    palancaEspera = Math.max(0, palancaEspera - dt);
    if (robado) {
      if (Entrada.pulsa('palanca')) rotulo('Esto no es tu furgo: aquí no hay ni palanca ni limpiabajos.', 1800);
    } else if (flags.has('limpiabajos')) {
      if (!detencion && !emergencia && Entrada.mantiene('palanca') && junto()) actualizarSoplo(dt);
      else {
        if (soplo && !Entrada.mantiene('palanca')) soplo = null;
        if (Entrada.pulsa('palanca') && !junto()) rotulo(furgoAqui() ? '💥 El limpiabajos va en la furgo: acércate a ella.' : '💥 La furgo no está aquí.', 2000);
      }
    } else if (modo === 'furgo' && !palanca && !detencion && Entrada.pulsa('palanca')) sacarPalanca();
    else if (aPie && !palanca && Entrada.pulsa('palanca')) rotulo('🔧 La palanca está en el maletero: súbete a la furgo y pulsa Q cuando te encajonen.', 2200);
    for (const o of ondas) o.t += dt;
    ondas = ondas.filter((o) => o.t < 0.5);
    if (palanca) actualizarPalanca(dt);
    else if (modo === 'furgo') conducir(dt);
    moverVolando(dt);
    for (const q of polvo) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92; }
    polvo = polvo.filter((q) => q.t < q.vida);
    if (robo) actualizarRobo(dt);
    const quieto = !!(emergencia || detencion || (robo && robo.fase === 'paliza') || hundiendo > 0);   // atropellado, detenido, tumbado o hundiéndote
    if (emergencia) actualizarEmergencia(dt);
    if (detencion) actualizarDetencion(dt);
    ecoT -= dt;
    if (ecoT <= 0 && window.CaravanEco && window.CaravanCielo && window.CaravanCielo.t !== null) {
      ecoT = 1;
      if (window.CaravanEco.avanzar(window.CaravanCielo.t / 60000)) {
        for (const av of window.CaravanEco.rehabilitar()) window.CaravanPantallas && window.CaravanPantallas.sms('WTF', av.texto);
      }
    }
    if (mapa.mundo && !transicion) {
      window.CaravanViaje.actualizar(dt, viajeAPI);
      if (aPie && !quieto && modo !== 'furgo' && !transicion && !dialogo) andarJugador(dt);
    } else if (!quieto && aPie && modo !== 'furgo') andarJugador(dt);
    moverINABA(dt);
    vigilar(dt);
    moverPerro(dt);
    if (window.CaravanRecados) window.CaravanRecados.actualizar(dt, recadosAPI);
    huellaWtf(dt);
    actualizarMicelio(dt);
    mantenerDormir(dt);
    moverCamara(dt);
    comprobarHuella();
  }

  function temaActual() {
    const M = D.musica;
    if (!M || !mapa) return null;
    if (enTerminal() && window.CaravanTerminal.musica) return window.CaravanTerminal.musica;
    if (escena) {
      if (escena.tipo === 'pelea') return M.pelea;
      if (escena.tipo === 'aventura' && M.escenas[escena.id]) return M.escenas[escena.id];
    }
    if (modo === 'furgo' && !transicion) return (M.radio[radioIdx] || M.radio[0]).id;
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
      lanzar(fuerza(carga.t), carga.bolsa); carga = null; return;
    }
    if (Entrada.pulsa('a')) {
      if (robo || interactuar() || intentarRobo() || bolsasDeLaFurgo()) return;
      // en la calle, primero las bolsas de basura; los tornillos, para distraer a los vigilantes
      const bolsa = inventario.bolsas > 0 && !!mapa.exterior;
      if (bolsa || inventario.lanzables > 0) carga = { t: 0, bolsa };
      return;
    }
    if (Entrada.pulsa('b') || Entrada.pulsa('bici')) { alternarBici(); return; }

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
    if (enBrazos && !enBici) { rotulo('🐾 Con un animal en brazos, mejor a pie.', 2000); return; }
    if (!flags.has('bici')) { rotulo('Aún no tienes bici. Paco, el del ajedrez del Centro, se la juega contigo.', 2600); return; }
    if (!mapa.exterior) { rotulo('Aquí dentro no se puede ir en bici'); return; }
    enBici = !enBici;
    rotulo(enBici ? 'En bici: sin humo, y la huella baja mientras pedaleas' : 'Te bajas de la bici');
    actualizarHud();
  }

  // B (o ▢ en el mando) desde la furgo: te bajas y sacas la bici del portabicis.
  function bajarEnBici() {
    if (dialogo || transicion || Math.abs(furgo.v) > 12) { if (Math.abs(furgo.v) > 12) rotulo('Para la furgo antes de bajar'); return; }
    bajar();
    if (modo !== 'pie') return;
    if (!flags.has('bici')) { rotulo('Aún no tienes bici. Paco, el del ajedrez del Centro, se la juega contigo.', 2600); return; }
    if (!mapa.exterior) return;
    if (!enBici) { enBici = true; rotulo('🚲 En bici: sin humo, y la huella baja mientras pedaleas'); }
    actualizarHud();
  }

  // ------------------------------------------------------------------ palanca: apartar coches que te encajonan

  // Lo que puede salir volando: en la ciudad, los coches del mapa; en carretera, los de viaje.js y las patrullas.
  function apartables() {
    if (mapa.mundo) { const M = window.CaravanViaje.datos; return M ? [...M.coches, ...M.inaba.patrullas] : []; }
    return coches.filter((c) => !c.oculto);
  }

  function sacarPalanca() {
    if (dialogo || transicion) return;
    if (!furgoAqui()) { rotulo('🔧 La furgo no está aquí.', 1600); return; }
    if (Math.abs(furgo.v) > 30) { rotulo('Para la furgo para sacar la palanca'); return; }
    if (palancaEspera > 0) return;
    const cerca = apartables().filter((o) => !o.vuelo && Math.hypot(o.x - furgo.x, o.y - furgo.y) < 62);
    if (!cerca.length) { rotulo('🔧 No hay ningún coche encima que apartar.', 1600); return; }
    furgo.v = 0;
    // ángulo de cada coche alrededor de la furgo (en sus ejes), para darle cuando pases por delante
    const c = Math.cos(furgo.ang), sn = Math.sin(furgo.ang);
    const objetivos = cerca.map((o) => {
      const dx = o.x - furgo.x, dy = o.y - furgo.y, lx = dx * c + dy * sn, ly = -dx * sn + dy * c;
      let a = Math.atan2(ly / 18, lx / 26) - Math.PI;                  // desde atrás, en el sentido de la vuelta
      while (a < 0) a += Math.PI * 2;
      return { o, a, hecho: false };
    });
    palanca = { t: 0, objetivos, rastro: [] };
    if (!flags.has('palanca')) { flags.add('palanca'); rotulo('🔧 Sacas la palanca del maletero del tío Pedro. ¡Apartaos!', 2400); }
  }

  const PALANCA = { sale: 0.22, vuelta: 0.95, entra: 0.25 };
  // Dónde va Tocarlos en la vuelta: una elipse alrededor de la furgo, empezando por detrás.
  function posPalanca(a) {
    const lx = Math.cos(a + Math.PI) * 26, ly = Math.sin(a + Math.PI) * 18, c = Math.cos(furgo.ang), sn = Math.sin(furgo.ang);
    return { x: furgo.x + lx * c - ly * sn, y: furgo.y + lx * sn + ly * c };
  }

  function actualizarPalanca(dt) {
    const P = palanca;
    P.t += dt; furgo.v = 0;
    const { sale, vuelta, entra } = PALANCA;
    const k = lim01((P.t - sale) / vuelta), a = k * Math.PI * 2;
    const pos = P.t < sale ? posPalanca(0) : posPalanca(a);
    // de la puerta trasera hasta la elipse al salir, y de vuelta al entrar
    const atras = { x: furgo.x - Math.cos(furgo.ang) * 13, y: furgo.y - Math.sin(furgo.ang) * 13 };
    if (P.t < sale) { const f = P.t / sale; pos.x = atras.x + (pos.x - atras.x) * f; pos.y = atras.y + (pos.y - atras.y) * f; }
    if (P.t > sale + vuelta) { const f = lim01((P.t - sale - vuelta) / entra); pos.x += (atras.x - pos.x) * f; pos.y += (atras.y - pos.y) * f; }
    if (P.pos) P.dir = Math.atan2(pos.y - P.pos.y, pos.x - P.pos.x);
    P.pos = pos;
    P.rastro.unshift({ x: pos.x, y: pos.y }); P.rastro.length = Math.min(P.rastro.length, 6);
    // polvo: una nube que levanta al correr
    for (let i = 0; i < 3; i++) polvo.push({ x: pos.x + (Math.random() - 0.5) * 8, y: pos.y + 4 + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 30 - 8, t: 0, vida: 0.6 + Math.random() * 0.7, tam: 3 + Math.random() * 4 });
    // ¡clonk! a cada coche cuando pasas por delante
    for (const ob of P.objetivos) {
      if (ob.hecho || a < ob.a) continue;
      ob.hecho = true;
      const o = ob.o, dx = o.x - furgo.x, dy = o.y - furgo.y, d = Math.hypot(dx, dy) || 1;
      const tx = -Math.sin(furgo.ang + a), ty = Math.cos(furgo.ang + a);   // un poco en el sentido de la carrera
      lanzar_(o, (dx / d + tx * 0.35) * (300 + Math.random() * 90), (dy / d + ty * 0.35) * (300 + Math.random() * 90));
      golpeSeco(o.x, o.y, '¡CLONK!');
    }
    if (P.t >= sale + vuelta + entra) { palanca = null; palancaEspera = 1.5; }
  }
  const lim01 = (v) => Math.max(0, Math.min(1, v));

  // ------------------------------------------------------------------ limpiabajos: mantén Q junto a la furgo

  // ¿Estás junto a la furgo? Dentro de ella, o a pie (o en bici) a menos de 3 casillas y media.
  function junto() {
    if (!furgoAqui() || dialogo || escena || transicion) return false;
    if (modo === 'furgo') return true;
    return Math.hypot(jugador.px + 8 - furgo.x, jugador.py + 8 - furgo.y) < T * 3.5;
  }

  const SOPLO = { cada: 0.32, radio: 84, fuerza: 300, extra: 330 };
  function actualizarSoplo(dt) {
    if (!soplo) {
      soplo = { t: 0, siguiente: 0 };
      if (!flags.has('soplo_usado')) { flags.add('soplo_usado'); rotulo('💥 ¡Limpiabajos del tío Pedro! Mientras mantengas Q, ¡fuera coches!', 2600); }
    }
    soplo.t += dt;
    if (modo === 'furgo') { furgo.v *= Math.exp(-6 * dt); }
    // humo blanco y chispas por debajo del chasis mientras dura
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      polvo.push({ x: furgo.x + Math.cos(a) * 10, y: furgo.y + Math.sin(a) * 6 + 3, vx: Math.cos(a) * 70, vy: Math.sin(a) * 50,
        t: 0, vida: 0.5 + Math.random() * 0.4, tam: 3 + Math.random() * 4 });
    }
    if (soplo.t < soplo.siguiente) return;
    soplo.siguiente = soplo.t + SOPLO.cada;
    ondas.push({ x: furgo.x, y: furgo.y, t: 0 });
    temblor = Math.max(temblor, 2.2); vibrar(0.5, 90);
    if (window.CaravanMusica && window.CaravanMusica.efecto) window.CaravanMusica.efecto('golpe');
    for (let i = 0; i < 6; i++) chispas.push({ x: furgo.x, y: furgo.y + 2, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 140, t: 0 });
    let dados = 0;
    for (const o of apartables()) {
      const dx = o.x - furgo.x, dy = o.y - furgo.y, d = Math.hypot(dx, dy);
      if (d > SOPLO.radio || d < 0.01) continue;
      const f = SOPLO.fuerza + SOPLO.extra * (1 - d / SOPLO.radio);
      if (o.vuelo) { o.vuelo.vx += dx / d * f * 0.5; o.vuelo.vy += dy / d * f * 0.5; }
      else lanzar_(o, dx / d * f, dy / d * f);
      dados += 1;
    }
    if (dados) golpeSeco(furgo.x, furgo.y - 6, dados > 1 ? '¡BUUUM!' : '¡FSSSH!');
  }

  // El botón «Q quitar» aparece en pantalla junto a la furgo (en el móvil, el 🔧 de los botones cambia a «Q»).
  function botonQuitar() {
    const visto = flags.has('limpiabajos') && !robado && junto() && !detencion && !emergencia;
    if (visto === quitarVisto) return;
    quitarVisto = visto;
    $('quitar').hidden = !visto;
    const b = document.querySelector('.b-palanca');
    if (b) { b.innerHTML = flags.has('limpiabajos') ? 'Q<small>quitar</small>' : '🔧'; b.classList.toggle('listo', visto); }
  }

  // ------------------------------------------------------------------ el perro del tío Pedro (recado del veterinario)

  // Aparece a tu lado (o detrás de ti) al empezar el recado, al cambiar de mapa y al bajar de la furgo.
  function colocarPerro() {
    const [dx, dy] = DIRS[jugador.dir] || [0, 1];
    const sitios = [[-dx, -dy], [1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]];
    for (const [ox, oy] of sitios) {
      const x = jugador.x + ox, y = jugador.y + oy;
      if ((ox || oy) && !(pasa(tile(x, y), null) && !vivos().some((n) => n.x === x && n.y === y) && !bajoFurgo(x * T + 8, y * T + 8))) continue;
      perro = { x, y, px: x * T, py: y * T, dir: jugador.dir, paso: null, pie: 0, meta: null };
      return;
    }
  }

  // Sigue tus pasos: va a la casilla de la que sales. Si se queda lejos (puertas, la furgo), aparece a tu lado.
  function moverPerro(dt) {
    if (!perroFuera()) { perro = null; return; }
    if (modo === 'furgo') return;                        // va en el asiento de al lado
    if (!perro) colocarPerro();
    if (!perro) return;
    if (jugador.paso) perro.meta = { x: jugador.paso.ox, y: jugador.paso.oy };
    if (avanzarPaso(perro, dt) || perro.paso) return;
    const lejos = Math.abs(perro.x - jugador.x) + Math.abs(perro.y - jugador.y);
    if (lejos > 3) { colocarPerro(); return; }
    const m = perro.meta;
    if (!m || (m.x === perro.x && m.y === perro.y) || (m.x === jugador.x && m.y === jugador.y)) return;
    const dir = Object.keys(DIRS).find((k) => perro.x + DIRS[k][0] === m.x && perro.y + DIRS[k][1] === m.y);
    if (dir) andar(perro, dir, (enBici ? PASO_BICI : PASO_PIE) * 0.95);
    else { perro.x = m.x; perro.y = m.y; perro.px = m.x * T; perro.py = m.y * T; }
  }

  const perroCerca = () => !!(perro && modo !== 'furgo' && Math.abs(perro.x - jugador.x) + Math.abs(perro.y - jugador.y) <= 3);

  // Al entregarlo, vuelve a su sitio junto al tío Pedro.
  function soltarPerro() {
    perro = null;
    const n = (mapa.npcs || []).find((q) => q.perro);
    if (n && !npcs.some((q) => q.perro) && !(jugador.x === n.x && jugador.y === n.y)) npcs.push(copiaNpc(n));
  }
  function llevarPerro() {
    npcs = npcs.filter((n) => !n.perro);
    colocarPerro();
    rotulo('🐕 El perro te sigue. A la clínica veterinaria, al lado de la tienda.', 2600);
  }

  // ¿Está la furgo junto a la casa del tío Pedro? ¿Y en la explanada del taller de Bill?
  function furgoEnCasa() {
    const R = window.CaravanRecados;
    if (!R) return false;
    const c = R.casa(), F = robado ? robado.furgo : furgo;
    return F.mapa === c.mapa && Math.hypot(F.x - (c.x * T + 8), F.y - (c.y * T + 8)) < c.radio * T;
  }
  function furgoEnTaller() {
    const V = window.CaravanViaje, M = V && V.datos;
    const F = robado ? robado.furgo : furgo;
    if (!M || !D.mundo || F.mapa !== D.mundo.id) return false;
    const r = M.recintos.find((q) => q.tipo === 'taller');
    return !!r && Math.hypot(F.x - r.x, F.y - r.y) < r.r + T * 16;   // la explanada, hasta la salida a la carretera
  }

  // 🛏 Dormir (N mantenida, botón D en el móvil, L3 en el mando, o desde el menú): donde estés, parado y fuera de líos.
  // De noche, hasta las 8; de día, primero esperas a que anochezca. En la furgo camperizada se descansa de verdad; en
  // cualquier otro sitio, a medias. Luego, el sueño (recados.js): a veces te visita alguien de Radio Micelio.
  function esNoche() {
    const C = window.CaravanCielo;
    if (!C || C.t === null) return true;
    const h = C.local().h;
    return h >= 21 || h < 7;
  }
  function puedeDormir() {
    if (dialogo || escena || transicion || robo) return false;
    if (mapa.nivel) { rotulo('🛏 Aquí no se duerme: estás en plena misión.', 2000); return false; }
    if (mapa.subsuelo) { rotulo('🛏 Aquí abajo no se puede dormir. Las teles no se apagan.', 2200); return false; }
    if (modo === 'furgo' && Math.abs(furgo.v) > 5) { rotulo('🛏 Para antes de dormir.', 1800); return false; }
    if (detencion || emergencia || (inaba && inaba.persigue)) { rotulo('🛏 Ahora no se puede dormir.', 2000); return false; }
    return true;
  }
  function dormir() {
    if (!puedeDormir()) return;
    const C = window.CaravanCielo, enCamper = flags.has('camper') && !robado && junto();
    if (modo === 'furgo') furgo.v = 0;
    carga = null;
    const aDormir = () => {
      let minutos = 480;
      if (C && C.t !== null) { const l = C.local(), m = l.h * 60 + l.min; minutos = (8 * 60 - m + 1440) % 1440 || 1440; }
      transicion = { fase: 'espera', t: 0, dur: 2.2, minutos, texto: enCamper ? 'Zzz… (en la furgo)' : 'Zzz…',
        alLlegar: () => window.CaravanRecados.dormir(recadosAPI, enCamper) };
    };
    if (esNoche()) { aDormir(); return; }
    const l = C.local(), m = l.h * 60 + l.min;
    transicion = { fase: 'espera', t: 0, dur: 1.6, minutos: (21 * 60 - m + 1440) % 1440, texto: 'Esperas a que se haga de noche…', alLlegar: aDormir };
  }
  // Mantener N (o el botón D) un poco más de medio segundo; hasta soltarla no vuelve a contar.
  const DORMIR_TRAS = 0.8;
  function mantenerDormir(dt) {
    if (!Entrada.mantiene('dormir') || dialogo || escena || transicion) { sueno = 0; return; }
    if (sueno < 0) return;
    sueno += dt;
    if (sueno >= DORMIR_TRAS) { sueno = -1; dormir(); }
  }

  // En un campamento de WTF la huella baja sola, despacio (unos cuatro minutos de juego para vaciarla entera).
  function huellaWtf(dt) {
    if (!mapa.espacio) { wtfVisto = null; return; }
    if (wtfVisto !== mapaId) { wtfVisto = mapaId; if (huella > 0) rotulo('🌱 Campamento WTF: aquí tu huella de carbono baja poco a poco.', 2800); }
    if (huella <= 0) return;
    huella = Math.max(0, huella - D.limiteHuella * 0.004 * dt);
    if (Math.random() < dt) actualizarHud();
  }

  // ------------------------------------------------------------------ golpes: la furgo (o el coche robado) se rompe

  const danioDe = () => (robado ? robado.danio : danio);
  const AVISO_DANIO = {
    furgo: { 50: '🔧 La furgo empieza a sonar a chatarra. Bill el Púas la arregla (Mérida).', 80: '🔥 ¡Sale humo del motor! A Bill el Púas, ya.',
      100: '💀 La furgo está destrozada: apenas anda. Llévala a Bill, o llama a su grúa desde una gasolinera.' },
    robado: { 50: '🚗 Este coche ya hace ruidos raros.', 80: '🚗 Le sale humo del capó.', 100: '🚗 Está para el desguace.' },
  };
  function romper(v) {
    const antes = danioDe(), n = Math.min(100, antes + (v - 40) * 0.22 * (robado ? 1.5 : 1));
    if (robado) robado.danio = n; else danio = n;
    for (const u of [100, 80, 50]) if (antes < u && n >= u) { rotulo(AVISO_DANIO[robado ? 'robado' : 'furgo'][u], 3200); break; }
    actualizarHud();
  }

  // ------------------------------------------------------------------ bolsas de basura: delante de un coche, frena

  const MAX_BOLSAS = 6, VIDA_BOLSA = 25;
  function cogerBolsa() {
    if (inventario.bolsas >= MAX_BOLSAS) { rotulo(`🛍 Ya llevas ${MAX_BOLSAS} bolsas. No te caben más.`, 1800); return; }
    inventario.bolsas += 1;
    rotulo(flags.has('bolsa_vista') ? `🛍 Bolsa de basura (${inventario.bolsas}/${MAX_BOLSAS})`
      : '🛍 Una bolsa de basura. Mantén {A} y suelta para tirarla a la calzada: el coche que venga frenará en seco.', 3200);
    flags.add('bolsa_vista');
    actualizarHud();
  }
  // En el mapa abierto no hay contenedores: las bolsas salen de la basura que llevas en la furgo para reciclar.
  function bolsasDeLaFurgo() {
    const Eco = window.CaravanEco;
    if (!mapa.mundo || !Eco || inventario.bolsas > 0 || modo === 'furgo' || !junto()) return false;
    const lote = Eco.estado.carga.residuos;
    let n = 0;
    for (const k of Object.keys(lote)) while (lote[k] > 0 && n < 3) { lote[k] -= 1; n += 1; }
    if (!n) return false;
    inventario.bolsas += n;
    rotulo(`🛍 Sacas ${n} bolsa${n > 1 ? 's' : ''} de la basura que llevabas para reciclar.`, 2400);
    actualizarHud();
    return true;
  }
  function moverBolsas(dt) {
    const lista = bolsasSuelo[mapaId];
    if (!lista || !lista.length) return;
    for (const b of lista) b.t -= dt;
    bolsasSuelo[mapaId] = lista.filter((b) => b.t > 0);
  }

  // ------------------------------------------------------------------ robar un coche
  // A lo bestia, a la manera de los juegos de acción vistos desde arriba: un golpe tumba al conductor, un golpe suyo
  // te tumba a ti, y entonces A para volver a intentarlo al momento (o B para aceptar la paliza y lo que cuesta).
  // Solo se puede con un coche que has parado tirándole una bolsa de basura delante.

  const ROBO = { cerca: 24, huye: 0.35, corre: 78, alcance: 15, carga: 0.45, golpe: 23, rinde: 14 };
  const CONDUCTORES = [
    { pelo: '#2a1d14', piel: '#e0b08a', camisa: '#3a6ea5', pantalon: '#2e2e36' },
    { pelo: '#c9c9c9', piel: '#f1c79a', camisa: '#8a8d96', pantalon: '#1d1b24' },
    { pelo: '#14121a', piel: '#8d5a3b', camisa: '#d8312a', pantalon: '#3b2a20' },
    { pelo: '#e8c547', piel: '#f5d2b0', camisa: '#4cb84a', pantalon: '#2f3f8a' },
  ];
  const dirHacia = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'derecha' : 'izquierda') : (dy > 0 ? 'abajo' : 'arriba'));

  function cochesRobables() {
    if (mapa.mundo) { const M = window.CaravanViaje.datos; return M ? M.coches.filter((c) => !c.vuelo && !c.siniestro) : []; }
    return coches.filter((c) => !c.oculto && !c.vuelo && !c.siniestro && !c.persigue);
  }

  function intentarRobo() {
    if (modo !== 'pie' || robo || robado || !mapa.exterior || emergencia || detencion) return false;
    const yo = { x: jugador.px + 8, y: jugador.py + 8 };
    const c = cochesRobables().find((o) => o.tipo !== 'patrulla' && Math.abs(o.v) < 10 && Math.hypot(o.x - yo.x, o.y - yo.y) < ROBO.cerca);
    if (!c) return false;
    if (!c.porBolsa) {
      if (flags.has('pista-robo')) return false;
      flags.add('pista-robo');
      rotulo('🛍 Así no se para. Tírale antes una bolsa de basura delante (los contenedores tienen).', 2800);
      return true;
    }
    enBici = false;
    c.robando = true;
    if (mapa.mundo) c.parado = 1e9;
    const ang = c.ang !== undefined ? c.ang : angCoche(c), lx = -Math.sin(ang), ly = Math.cos(ang);
    const lado = (yo.x - c.x) * lx + (yo.y - c.y) * ly > 0 ? 1 : -1;
    robo = { coche: c, puerta: { x: c.x + lx * lado * 11, y: c.y + ly * lado * 11 }, huye: Math.random() < ROBO.huye,
      aspecto: CONDUCTORES[Math.floor(Math.random() * CONDUCTORES.length)], foto: { x: jugador.x, y: jugador.y, dir: jugador.dir }, intentos: 0 };
    salirConductor();
    if (robo.huye) gritar('¡SOCORRO!', '#2fe6ff', 0.9); else gritar('¡EH, TÚ!', '#ff3df0', 0.9);
    vibrar(0.4, 80);
    return true;
  }

  function salirConductor() {
    Object.assign(robo, { fase: 'pelea', t: 0, x: robo.puerta.x, y: robo.puerta.y, carga: 0, dir: 'abajo', pie: 0 });
  }

  function actualizarRobo(dt) {
    const R = robo;
    R.t += dt;
    if (R.fase === 'paliza') {
      if (R.t < 0.35) return;
      if (Entrada.pulsa('a')) reintentarRobo();
      else if (Entrada.pulsa('b')) rendirse();
      return;
    }
    if (R.fase === 'ko' || R.fase === 'huido') { if (R.t > 0.7) entrarRobado(); return; }
    const yo = { x: jugador.px + 8, y: jugador.py + 8 }, dx = yo.x - R.x, dy = yo.y - R.y, d = Math.hypot(dx, dy) || 1;
    R.pie = (R.pie + dt * 8) % 2;
    if (R.huye) {
      R.x -= dx / d * ROBO.corre * 1.15 * dt; R.y -= dy / d * ROBO.corre * 1.15 * dt; R.dir = dirHacia(-dx, -dy);
      if (R.t > 1.1) { R.fase = 'huido'; R.t = 0; gritar('¡LIBRE!', '#7bd66b'); puntosPie(150, R.x, R.y); }
      return;
    }
    if (Entrada.pulsa('a')) {
      if (d < ROBO.golpe) { tumbarConductor(); return; }
      gritos.push({ texto: 'fallo', x: R.x, y: R.y - 14, t: 0, vida: 0.6, color: '#9aa0aa' });
    }
    if (R.carga > 0) {                               // coge carrerilla: si sigues a tiro cuando acaba, te tumba
      R.carga += dt;
      if (R.carga >= ROBO.carga) { if (d < ROBO.alcance + 7) paliza(); else R.carga = 0; }
      return;
    }
    if (d < ROBO.alcance) { R.carga = 0.001; return; }
    R.x += dx / d * ROBO.corre * dt; R.y += dy / d * ROBO.corre * dt; R.dir = dirHacia(dx, dy);
    if (R.t > ROBO.rinde) { soltarCoche(); rotulo('El conductor se vuelve a su coche, echa el seguro y arranca.', 2400); }
  }

  function tumbarConductor() {
    const R = robo;
    R.fase = 'ko'; R.t = 0;
    temblor = Math.max(temblor, 3); vibrar(0.8, 160);
    if (window.CaravanMusica && window.CaravanMusica.efecto) window.CaravanMusica.efecto('golpe');
    for (let i = 0; i < 12; i++) chispas.push({ x: R.x, y: R.y - 4, vx: (Math.random() - 0.5) * 140, vy: (Math.random() - 0.5) * 140, t: 0 });
    tirados.push({ mapa: mapaId, x: R.x, y: R.y, aspecto: R.aspecto, t: 20 });
    gritar(R.intentos ? '¡AHORA SÍ!' : '¡KO!', '#ff3df0');
    puntosPie(R.intentos ? 250 : 400, R.x, R.y);
    experiencia('pelea_ganada');
  }

  function paliza() {
    const R = robo;
    R.fase = 'paliza'; R.t = 0; R.intentos += 1;
    temblor = Math.max(temblor, 5); vibrar(1, 320);
    if (window.CaravanMusica && window.CaravanMusica.efecto) window.CaravanMusica.efecto('golpe');
    for (let i = 0; i < 16; i++) chispas.push({ x: jugador.px + 8, y: jugador.py + 4, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, t: 0 });
    comboPie.mult = 1; comboPie.t = 0;
    carga = null;
  }

  // A tras la paliza: vuelves a donde empezaste y el conductor, a su puerta. Sin fundidos ni esperas.
  function reintentarRobo() {
    const f = robo.foto;
    Object.assign(jugador, { x: f.x, y: f.y, px: f.x * T, py: f.y * T, dir: f.dir, paso: null, quieto: true });
    robo.huye = false;
    salirConductor();
    gritar('OTRA VEZ', '#2fe6ff', 0.7);
  }

  // B tras la paliza: te quedas en la acera y te falta dinero.
  function rendirse() {
    const quita = Math.floor(dinero * 0.3);
    soltarCoche();
    dinero -= quita;
    transicion = { fase: 'espera', t: 0, dur: 2, minutos: 45, texto: 'Te quedas tirado en la acera…',
      alLlegar: () => { rotulo(quita ? `🤕 Te levantas como puedes. Te faltan ${quita} € de la cartera.` : '🤕 Te levantas como puedes.', 3200); actualizarHud(); } };
  }

  function soltarCoche() {
    const c = robo && robo.coche;
    if (c) { c.robando = false; c.porBolsa = false; if (mapa.mundo) c.parado = 1.5; }
    robo = null;
  }

  // El coche es tuyo: sale del tráfico y lo conduces tú. Tu furgo se queda donde estaba.
  function entrarRobado() {
    const c = robo.coche, lista = mapa.mundo ? window.CaravanViaje.datos.coches : coches;
    const i = lista.indexOf(c);
    if (i >= 0) lista.splice(i, 1);
    const ang = c.ang !== undefined ? c.ang : angCoche(c);
    robado = { tipo: c.tipo, danio: 0, furgo: { ...furgo, v: 0 } };
    robo = null;
    Object.assign(furgo, { mapa: mapaId, x: c.x, y: c.y, ang, rumbo: ang, v: 0 });
    modo = 'furgo'; enBici = false; carga = null;
    gritar('¡ES TUYO!', '#7bd66b', 1.2);
    rotulo('🚗 Coche robado: corre más que la furgo y contamina más. {B} parado: bajarte (lo dejas tirado).', 3400);
    actualizarHud();
  }

  // Al bajarte, el coche se queda tirado un rato y vuelves a tener tu furgo donde la dejaste.
  function abandonarRobado() {
    const tirado = { tipo: robado.tipo, x: furgo.x, y: furgo.y, ang: furgo.ang, v: 0, siniestro: 20, bocina: 0 };
    if (mapa.mundo) window.CaravanViaje.datos.coches.push(Object.assign(tirado, { c: -1, s: 0, sentido: 1, k: 0, lat: 0, parado: 0, cambioT: 9 }));
    else if (mapa.carriles && mapa.carriles.length) coches.push(Object.assign(tirado, { carril: mapa.carriles[0], vmax: 42 + Math.random() * 30, oculto: false, decidido: null, espera: 0 }));
    Object.assign(furgo, robado.furgo, { v: 0 });
    robado = null;
    rotulo('🚗 Dejas el coche robado tirado. Tu furgo sigue donde la dejaste.', 2800);
  }

  function bajoAparcada(px, py) {           // tu furgo aparcada mientras conduces el robado
    if (!robado || robado.furgo.mapa !== mapaId) return false;
    const f = robado.furgo, dx = px - f.x, dy = py - f.y, c = Math.cos(f.ang), s = Math.sin(f.ang);
    return Math.abs(dx * c + dy * s) <= LARGO / 2 && Math.abs(-dx * s + dy * c) <= ANCHO / 2;
  }

  // Puntos de las peleas a pie: encadenadas en pocos segundos, multiplican.
  function puntosPie(n, x, y) {
    comboPie.mult = comboPie.t > 0 ? Math.min(8, comboPie.mult + 1) : 1;
    comboPie.t = 8;
    const p = n * comboPie.mult;
    comboPie.total += p;
    gritos.push({ texto: `+${p}${comboPie.mult > 1 ? ` x${comboPie.mult}` : ''}`, x, y: y - 14, t: 0, vida: 1.3, color: '#ffd54a' });
  }
  function gritar(texto, color = '#ff3df0', vida = 1.1) { gritos.push({ texto, grande: true, t: 0, vida, color }); }

  // ------------------------------------------------------------------ micelio: conejos mutantes, rastro y subsuelo

  const MOLESTO = ['El conejo te mira. De las patas le salen hilillos blancos: micelio.',
    'Se le eriza el pelo. Los hilos de las patas se estiran hacia ti.', 'Enseña los dientes. Las patas le brillan.'];
  function molestarConejo(c) {
    c.molestia = (c.molestia || 0) + 1;
    c.dir = jugador.x < c.x ? 'izquierda' : 'derecha';
    if (c.molestia < D.micelio.molestias) { rotulo(`🐇 ${MOLESTO[Math.min(MOLESTO.length - 1, Math.floor(c.molestia) - 1)]}`, 2000); return; }
    c.molestia = 0; c.escapa = 2.5;
    micelioPies += D.micelio.dura;
    temblor = Math.max(temblor, 2); vibrar(0.6, 140);
    gritar('¡ÑAM!', '#7bd66b', 0.9);
    rotulo(flags.has('mordisco') ? `🍄 ¡Otro mordisco! Más micelio en los pies (${Math.ceil(micelioPies)} s).`
      : '🍄 ¡Te muerde! Te sale micelio de los pies: vas más lento y dejas un rastro que se vuelve negro. Si se acumula mucho negro… cuidado.', 4200);
    flags.add('mordisco');
    actualizarHud();
  }

  function dejarRastro(x, y) {
    if (mapa.subsuelo || rastro.some((q) => q.x === x && q.y === y && q.t < D.micelio.verde)) return;
    rastro.push({ x, y, t: 0, h: hash(x, y) });
  }

  // El micelio de los pies se seca con el tiempo; el rastro pasa de verde a negro y luego se deshace. Si hay demasiado
  // negro a la vez, la tierra se abre.
  function actualizarMicelio(dt) {
    const M = D.micelio;
    if (micelioPies > 0) { micelioPies = Math.max(0, micelioPies - dt); if (!micelioPies) { rotulo('🦶 Se te seca el micelio de los pies.', 2000); actualizarHud(); } }
    if (hundiendo > 0) {
      hundiendo -= dt;
      if (hundiendo <= 0) {
        const S = D.subsuelo;
        transicion = { fase: 'sale', t: 0, a: S.mapa, destino: { x: S.x, y: S.y, dir: S.dir }, lento: 0.9,
          alLlegar: () => rotulo('Pasillos a oscuras. Teles encendidas que solo dan desgracias. Al fondo, un hueco para sentarse a meditar.', 4200) };
      }
      return;
    }
    if (!rastro.length) { if (negros) { negros = 0; actualizarHud(); } return; }
    let n = 0;
    for (const q of rastro) { q.t += dt; if (q.t >= M.verde) n += 1; }
    rastro = rastro.filter((q) => q.t < M.verde + M.negro);
    if (n !== negros) { negros = n; actualizarHud(); }
    if (negros >= M.limite * M.aviso && !avisoNegro) { avisoNegro = true; rotulo('⚫ ¡Demasiado micelio negro! Para quieto o súbete a la furgo, que la tierra se abre.', 3600); }
    if (negros < M.limite * 0.5) avisoNegro = false;
    if (negros >= M.limite && modo === 'pie' && !transicion && !dialogo && !escena && !mapa.subsuelo) tragar();
  }

  function tragar() {
    vuelta = { mapa: mapaId, x: jugador.x, y: jugador.y, dir: jugador.dir };
    micelioPies = 0; rastro = []; negros = 0; avisoNegro = false; enBici = false; carga = null;
    jugador.paso = null; jugador.px = jugador.x * T; jugador.py = jugador.y * T;
    hundiendo = 1.4;
    temblor = Math.max(temblor, 4); vibrar(1, 600);
    gritar('TE TRAGA LA TIERRA', '#7bd66b', 1.4);
    actualizarHud();
  }

  // Al fondo del subsuelo: meditar (subsuelo.js). Si sale bien, vuelves arriba donde te tragó; si no, se acabó.
  function meditar() {
    abrirEscena('meditar', D.subsuelo, (res) => {
      if (res === 'ok') {
        const v = vuelta || { mapa: D.inicio.mapa, x: D.inicio.x, y: D.inicio.y, dir: D.inicio.dir };
        vuelta = null;
        transicion = { fase: 'sale', t: 0, a: v.mapa, destino: { x: v.x, y: v.y, dir: v.dir }, lento: 0.8,
          alLlegar: () => rotulo('🌱 Respiras. Estás arriba otra vez, donde te tragó la tierra.', 3200) };
      } else abrirEscena('muerte', {}, () => volverAEmpezar());
    });
  }

  // Game over: se borra la partida y el juego empieza de cero.
  function volverAEmpezar() {
    borrando = true;
    try { localStorage.removeItem(PARTIDA); } catch (e) { /* nada */ }
    location.reload();
  }

  function dibujarRastro(cx, cy) {
    const M = D.micelio;
    for (const q of rastro) {
      const k = Math.min(1, q.t / M.verde), fin = Math.max(0, (q.t - M.verde - M.negro + 4) / 4);
      const mezcla = (a, b) => Math.round(a + (b - a) * k);
      const color = `rgb(${mezcla(95, 14)},${mezcla(220, 12)},${mezcla(90, 16)})`;
      ctx.globalAlpha = 0.85 * (1 - fin);
      const x = q.x * T - cx, y = q.y * T - cy;
      r(ctx, x + 4, y + 9, 8, 4, color); r(ctx, x + 6, y + 8, 4, 6, color);
      r(ctx, x + 2 + (q.h % 3), y + 12, 1, 3, color); r(ctx, x + 12 - (q.h % 2), y + 7, 3, 1, color); r(ctx, x + 9, y + 13, 1, 2, color);
    }
    ctx.globalAlpha = 1;
  }

  // Hilos de micelio que salen de unas patas o de unos pies (x, y: la casilla dibujada).
  function hilos(c, x, y, fase, color = '#e8e4d0') {
    const m = Math.floor(reloj * 3 + fase) % 2;
    r(c, x + 4, y + 14, 1, 2 + m, color); r(c, x + 3, y + 15 + m, 1, 1, '#b8ffb0');
    r(c, x + 11, y + 14, 1, 2 + (1 - m), color); r(c, x + 12, y + 15 + (1 - m), 1, 1, '#b8ffb0');
    r(c, x + 7, y + 15, 2, 1, color);
  }

  // A oscuras: solo se ve alrededor tuyo y donde alumbran las teles.
  let capaOscura = null;
  function dibujarOscuridad(cx, cy) {
    if (!capaOscura) { capaOscura = document.createElement('canvas'); capaOscura.width = W; capaOscura.height = H; }
    const o = capaOscura.getContext('2d');
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, W, H);
    o.fillStyle = 'rgba(4,2,8,0.94)'; o.fillRect(0, 0, W, H);
    o.globalCompositeOperation = 'destination-out';
    const luz = (x, y, rad, fuerza) => {
      const g = o.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(0,0,0,${fuerza})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = g; o.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    };
    luz(jugador.px + 8 - cx, jugador.py + 8 - cy, 40, 1);
    const x0 = Math.floor(cx / T), y0 = Math.floor(cy / T);
    for (let y = y0 - 2; y <= y0 + VH + 2; y++) for (let x = x0 - 2; x <= x0 + VW + 2; x++) {
      if (tile(x, y) === '4') luz(x * T + 8 - cx, y * T + 8 - cy, 30, 0.55 + 0.3 * Math.abs(Math.sin(reloj * 7 + hash(x, y))));
      if (tile(x, y) === '5') luz(x * T + 8 - cx, y * T + 8 - cy, 26, 0.5 + 0.2 * Math.sin(reloj * 2));
    }
    ctx.drawImage(capaOscura, 0, 0);
  }

  // Una tele en la roca: guerra, inundaciones, humo, última hora… sin pararse nunca.
  function dibujarTele(x, y, sx, sy) {
    r(ctx, sx, sy, 16, 16, '#141016');
    r(ctx, sx + 1, sy + 3, 14, 11, '#2a2a30'); r(ctx, sx + 6, sy + 1, 1, 2, '#2a2a30'); r(ctx, sx + 9, sy, 1, 3, '#2a2a30');
    const X = sx + 2, Y = sy + 4, w = 12, h = 8, f = Math.floor(reloj * 0.6 + (hash(x, y) % 5)) % 5, t = reloj;
    if (f === 0) {                              // ciudad en llamas
      r(ctx, X, Y, w, h, '#3a0c08');
      [[0, 4], [3, 2], [6, 5], [9, 3]].forEach(([dx, hh]) => r(ctx, X + dx, Y + h - hh, 3, hh, '#0c0a0c'));
      for (let i = 0; i < 4; i++) r(ctx, X + ((i * 5 + Math.floor(t * 9)) % w), Y + 1 + ((i * 3 + Math.floor(t * 7)) % 4), 1, 1, i % 2 ? '#ffb300' : '#ff5a1a');
    } else if (f === 1) {                       // inundación
      r(ctx, X, Y, w, h, '#3a4a5a');
      for (let i = 0; i < w; i++) r(ctx, X + i, Y + 4 + Math.round(Math.sin(i * 0.9 + t * 4)), 1, 4, '#2f6f9f');
      r(ctx, X + 4, Y + 2, 3, 3, '#1d1b24');
    } else if (f === 2) {                       // humo negro
      r(ctx, X, Y, w, h, '#8a8d96'); r(ctx, X, Y + h - 2, w, 2, '#5d5540');
      for (let i = 0; i < 4; i++) r(ctx, X + 4 + Math.round(Math.sin(t * 2 + i)), Y + h - 3 - i * 2, 4 - (i > 2 ? 1 : 0), 2, '#1d1b24');
    } else if (f === 3) {                       // última hora
      r(ctx, X, Y, w, h, '#20304a'); r(ctx, X, Y + h - 3, w, 3, '#c0392b');
      r(ctx, X + ((Math.floor(t * 10)) % w), Y + h - 2, 3, 1, '#ffffff'); r(ctx, X + 3, Y + 1, 5, 3, '#d9a37a');
    } else {                                    // columnas de blindados
      r(ctx, X, Y, w, h, '#4a4a3a'); r(ctx, X, Y + h - 3, w, 3, '#3b3324');
      for (let i = 0; i < 2; i++) { const dx = (Math.floor(t * 5) + i * 6) % (w + 4) - 2; r(ctx, X + dx, Y + h - 4, 4, 2, '#1d1b24'); r(ctx, X + dx + 2, Y + h - 5, 3, 1, '#1d1b24'); }
    }
    if (Math.random() < 0.08) r(ctx, X, Y + Math.floor(Math.random() * h), w, 1, 'rgba(255,255,255,.35)');   // interferencias
  }

  function lanzar_(o, vx, vy, cadena = 0) {
    if (o.ang === undefined) o.ang = angCoche(o);
    o.vuelo = { vx, vy, w: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6), t: 0, cadena };
    o.v = 0; o.volviendo = false;
    if (!volando.includes(o)) volando.push(o);
  }

  function golpeSeco(x, y, texto) {
    temblor = Math.max(temblor, 3.5); vibrar(0.8, 140);
    for (let i = 0; i < 8; i++) chispas.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, t: 0 });
    for (let i = 0; i < 6; i++) polvo.push({ x, y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90, t: 0, vida: 0.8, tam: 4 + Math.random() * 4 });
    if (texto) globo({ x, y: y + 22 }, texto, 0.9);
  }

  // ¿Choca aquí un coche que vuela? Edificios, ríos, vallas y el borde del mapa (donde no pasaría la furgo).
  const solidoVuelo = (x, y) => {
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    return tx < 0 || ty < 0 || tx >= ancho() || ty >= alto() || D.furgo[tile(tx, ty)] === undefined;
  };

  // Física de rebote: rozamiento, giro y choques contra paredes, la furgo y otros coches (que también salen).
  function moverVolando(dt) {
    if (!volando.length) return;
    const otros = apartables();
    for (const o of volando) {
      const v = o.vuelo;
      if (!v) continue;
      v.t += dt;
      const nx = o.x + v.vx * dt, ny = o.y + v.vy * dt;
      if (solidoVuelo(nx + Math.sign(v.vx) * 8, o.y)) { v.vx = -v.vx * 0.55; v.w = -v.w * 0.7; if (Math.abs(v.vx) > 40) golpeSeco(o.x + Math.sign(-v.vx) * 9, o.y); } else o.x = nx;
      if (solidoVuelo(o.x, ny + Math.sign(v.vy) * 6)) { v.vy = -v.vy * 0.55; v.w = -v.w * 0.7; if (Math.abs(v.vy) > 40) golpeSeco(o.x, o.y + Math.sign(-v.vy) * 7); } else o.y = ny;
      o.ang += v.w * dt;
      const f = Math.exp(-2.3 * dt);
      v.vx *= f; v.vy *= f; v.w *= Math.exp(-1.6 * dt);
      const rapidez = Math.hypot(v.vx, v.vy);
      if (rapidez > 60 && Math.random() < dt * 25) polvo.push({ x: o.x, y: o.y + 4, vx: -v.vx * 0.1, vy: -v.vy * 0.1, t: 0, vida: 0.7, tam: 3 + Math.random() * 3 });
      // contra la furgo: fuera
      const fx = o.x - furgo.x, fy = o.y - furgo.y, fd = Math.hypot(fx, fy);
      if (furgoAqui() && fd < 20 && fd > 0 && v.t > 0.05) {
        o.x = furgo.x + fx / fd * 20; o.y = furgo.y + fy / fd * 20;
        const vn = v.vx * fx / fd + v.vy * fy / fd;
        if (vn < 0) { v.vx -= 1.6 * vn * fx / fd; v.vy -= 1.6 * vn * fy / fd; }
      }
      // contra otro coche: se lo lleva por delante (en cadena, hasta dos veces)
      for (const q of otros) {
        if (q === o || q.vuelo) continue;
        const dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy);
        if (d > 16 || d === 0) continue;
        if (rapidez > 80 && v.cadena < 2) {
          lanzar_(q, v.vx * 0.6 + dx / d * 60, v.vy * 0.6 + dy / d * 60, v.cadena + 1);
          golpeSeco((o.x + q.x) / 2, (o.y + q.y) / 2, '¡CATAPUM!');
        }
        const vn = v.vx * dx / d + v.vy * dy / d;
        if (vn > 0) { v.vx -= 1.5 * vn * dx / d; v.vy -= 1.5 * vn * dy / d; }
        o.x -= dx / d * (16 - d) / 2; o.y -= dy / d * (16 - d) / 2;
      }
      if (rapidez < 14 && v.t > 0.35) aterrizar(o);
    }
    volando = volando.filter((o) => o.vuelo);
  }

  // Ya quieto: en la ciudad vuelve a su carril si ha caído en la calzada (si no, se queda tirado un rato); en
  // carretera se lo queda viaje.js (vuelve a su carril o se queda en la cuneta).
  function aterrizar(o) {
    o.vuelo = null;
    if (mapa.mundo) { o.recolocar = true; return; }
    if (o.persigue) return;
    const tx = Math.floor(o.x / T), ty = Math.floor(o.y / T), carril = o.carril;
    const lejos = carril ? Math.abs((carril.h ? o.y : o.x) - (carril.fijo * T + 8)) : 99;
    if (carril && esVia(tx, ty) && lejos < 22) o.volviendo = true;
    else o.siniestro = 6;
    o.bocina = 2;
  }

  // ------------------------------------------------------------------ atropellos: dron ambulancia o ambulancia chunga

  // personajes y textos en datos.js (atropello), compartidos con la carretera 3D
  const SANITARIO = D.atropello.sanitario, SEGURO = D.atropello.seguro;

  function atropellar(v) {
    if (emergencia || detencion || modo === 'furgo' || dialogo || escena || transicion || flags.has('detenido')) return;
    emergencia = { fase: 'suelo', t: 0, x: jugador.px + 8, y: jugador.py + 8, bici: enBici };
    enBici = false; carga = null; jugador.paso = null;
    jugador.px = jugador.x * T; jugador.py = jugador.y * T;
    temblor = Math.max(temblor, 5); vibrar(1, 400);
    for (let i = 0; i < 10; i++) chispas.push({ x: emergencia.x, y: emergencia.y, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, t: 0 });
    rotulo(Math.round(v) > 120 ? '💥 ¡Te ha atropellado un coche! Ves estrellitas.' : '💥 ¡Un coche te ha arrollado!', 2400);
    actualizarHud();
  }

  function actualizarEmergencia(dt) {
    const e = emergencia;
    if (dialogo) return;
    e.t += dt;
    const yo = { x: jugador.px + 8, y: jugador.py + 8 };
    if (e.fase === 'suelo' && e.t > 1.6) {
      if (dinero >= PRECIO_MEDICO) {
        abrirDialogo(D.atropello.llamada(PRECIO_MEDICO),
        SEGURO, () => Object.assign(e, { fase: 'dron', t: 0, vx: yo.x + 140, vy: yo.y - 160 }));
      } else {
        abrirDialogo(D.atropello.sinDinero(dinero, PRECIO_MEDICO),
        null, () => Object.assign(e, { fase: 'ambulancia', t: 0, ax: yo.x - 220, ay: yo.y + 6 }));
      }
      return;
    }
    if (e.fase === 'dron') {                       // baja en picado, te escanea y te cura con lucecitas verdes
      const k = Math.min(1, e.t / 2.4);
      e.dx = e.vx + (yo.x - e.vx) * k; e.dy = e.vy + (yo.y - e.vy) * k;
      if (e.t > 2.4 && e.t < 4.2 && Math.random() < dt * 14) chispas.push({ x: yo.x + (Math.random() - 0.5) * 16, y: yo.y - Math.random() * 14, vx: 0, vy: -30, t: 0, cura: true });
      if (e.t > 4.4) {
        dinero -= PRECIO_MEDICO; emergencia = null;
        abrirDialogo(D.atropello.curado(dinero), SEGURO);
        actualizarHud();
      }
      return;
    }
    if (e.fase === 'ambulancia') {                  // llega dando tumbos, echando humo
      const k = Math.min(1, e.t / 3.2), ease = 1 - (1 - k) * (1 - k);
      e.cx = e.ax + (yo.x - 26 - e.ax) * ease; e.cy = e.ay;
      if (Math.random() < dt * 6) humo.push({ x: e.cx - 14, y: e.cy + 2, vx: -8, t: 0, vida: 1.4, tam: 3, ajeno: true });
      if (e.t > 3.4) {
        e.fase = 'pinchazo'; e.t = 0;
        abrirDialogo(D.atropello.pinchazo, SANITARIO, () => {
          emergencia = null; psico = 75; psicoT = 0;
          rotulo('🌈 Todo brilla un poquito demasiado…', 3000);
        });
      }
    }
  }

  // El pinchazo de la ambulancia chunga: colores que bailan y la pantalla que respira un rato.
  const DELIRIOS = D.atropello.delirios;
  function efectoPsico(dt) {
    const lienzo = $('lienzo');
    if (psico <= 0) { if (lienzo.style.filter) { lienzo.style.filter = ''; lienzo.style.transform = ''; } return; }
    if (!dialogo && !escena) psico -= dt;
    psicoT += dt;
    const fuerza_ = Math.min(1, psico / 10);
    lienzo.style.filter = `hue-rotate(${Math.round((psicoT * 70) % 360)}deg) saturate(${(1 + 1.2 * fuerza_).toFixed(2)}) contrast(${(1 + 0.15 * fuerza_).toFixed(2)})`;
    lienzo.style.transform = `rotate(${(Math.sin(psicoT * 1.3) * 0.9 * fuerza_).toFixed(2)}deg) scale(${(1 + 0.02 * fuerza_ * (1 + Math.sin(psicoT * 2.1))).toFixed(3)})`;
    if (!psicoSueno && Math.floor(psicoT / 12) !== Math.floor((psicoT - dt) / 12) && psico > 5) rotulo(`🌈 ${DELIRIOS[Math.floor(psicoT / 12) % DELIRIOS.length]}`, 2600);
    if (psico <= 0) { lienzo.style.filter = ''; lienzo.style.transform = ''; rotulo(psicoSueno ? 'Se te pasa el sueño. Los colores vuelven a su sitio.' : 'Se te pasa el colocón de la vitamina especial. Uf.', 2600); psicoSueno = false; }
  }

  // Analizar el bosque en un campamento de WTF: árboles, agua o aves. Lo que ves se apunta en la libreta.
  function analizar(tipo) {
    const V = window.CaravanViaje, Pant = window.CaravanPantallas;
    const r = V.analizar(mapa.espacio, tipo);
    if (!r) return;
    abrirDialogo(r.lineas, null, () => {
      if (window.CaravanCielo && r.minutos) window.CaravanCielo.pasar(r.minutos);
      if (Pant && r.nota) Pant.apuntar(r.nota);
      experiencia('analisis_campo', `${mapa.espacio}-${tipo}`);
      rotulo('✎ Apuntado en la libreta (C → Libreta)', 2400);
    });
  }

  // Bocadillos pequeños encima de algo (los drones avisan así, sin parar el juego).
  function globo(obj, texto, dura = 3.2) {
    globos = globos.filter((g) => g.obj !== obj);
    globos.push({ obj, texto, t: 0, dura });
  }

  const fuerza = (t) => (1 - Math.cos(t * 3.4)) / 2;

  function buscarPuerta(x, y) {
    return (mapa.puertas || []).filter((p) => p.x === x && p.y === y).find((p) => cumple(p.si));
  }

  function usarPuerta(p) {
    if (p.meta) { nivelSuperado(); return; }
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
      if (salida && salida.a && D.mundo && salida.a === D.mundo.id) abrirDialogo([D.mapas[salida.a] ? D.mundo.aPie : D.mundo.borde]);
      else if (salida && salida.a) {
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
    if (libre(nx, ny, jugador)) {
      const lento = (mapa.mundo ? (tile(nx, ny) === 'w' || tile(nx, ny) === 'y' ? 3.2 : 1.8) : 1) * (micelioPies > 0 ? D.micelio.lento : 1);
      if (micelioPies > 0) dejarRastro(jugador.x, jugador.y);
      andar(jugador, dir, (enBici ? PASO_BICI : PASO_PIE) * lento);
    } else if (mapa.mundo && tile(nx, ny) === 'w' && !jugador.avisoRio) {
      jugador.avisoRio = true;
      rotulo(flags.has('bici') ? 'Monta en la bici ({bici}): en bici sí cruzas el río.' : 'A pie no cruzas este río. Con la bici de Paco, sí (la del ajedrez).', 3200);
      jugador.espera = 0.12;
    }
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
    if (mapa.mundo && window.CaravanViaje.interactuar(viajeAPI)) return true;
    const [dx, dy] = DIRS[jugador.dir];
    const x = jugador.x + dx, y = jugador.y + dy;

    let npc = vivos().find((n) => n.x === x && n.y === y);
    if (!npc && 'KB'.includes(tile(x, y))) npc = vivos().find((n) => n.x === x + dx && n.y === y + dy);   // por encima del mostrador o entre barrotes
    if (npc) { hablar(npc); return true; }
    const conejo = conejos.find((c) => c.x === x && c.y === y);
    if (conejo) { molestarConejo(conejo); return true; }

    if (bajoFurgo(x * T + 8, y * T + 8)) {
      if (!flags.has('llaves')) abrirDialogo(['La furgo del tío Pedro. Está cerrada con llave.']);
      else subir();
      return true;
    }
    const obj = objetoEn(x, y);
    if (obj) { coger(obj); return true; }
    const suelto = sueltos[mapaId].findIndex((o) => o.x === x && o.y === y);
    if (suelto >= 0) {                              // lo que lanzaste se recoge igual que lo que no
      sueltos[mapaId].splice(suelto, 1);
      abrirDialogo(['Recoges el tornillo que lanzaste. A la mochila.'], null, () => { inventario.lanzables += 1; actualizarHud(); });
      return true;
    }

    if (tile(x, y) === 'r' && mapa.charcos) { limpiar(x, y); return true; }

    const cartel = buscarCartel(x, y);
    if (cartel && !D.pasable.includes(tile(x, y))) {
      if (cartel.bolsa) cogerBolsa();
      else if (cartel.meditar) meditar();
      else if ((cartel.wtf || cartel.turno) && window.CaravanViaje && window.CaravanViaje.centro(cartel, mapa, viajeAPI)) {
        /* hospital de fauna, reciclaje, recepción, taller o turno en la nave */
      } else if (cartel.analisis && window.CaravanViaje && window.CaravanViaje.analizar) {
        analizar(cartel.analisis);
      } else if (cartel.terminal && window.CaravanTerminal) {
        Entrada.soltarTodo();
        window.CaravanTerminal.abrir(cartel.terminal, { nombre, ganar, tiene: (f) => flags.has(f) });
        experiencia('terminal', cartel.terminal);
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
    if (window.CaravanRecados && window.CaravanRecados.hablar(npc, recadosAPI)) return;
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
    experiencia('charco_limpio', `${mapaId}:${x},${y}`);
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

  // `bolsa`: una bolsa de basura (cae en cualquier sitio por donde se pueda andar, también la carretera del mapa abierto).
  function lanzar(f, bolsa = false) {
    const [dx, dy] = DIRS[jugador.dir];
    const alcance = 1 + Math.round(f * 6);
    let x = jugador.x, y = jugador.y, cae = null;
    for (let i = 1; i <= alcance; i++) {
      const tx = jugador.x + dx * i, ty = jugador.y + dy * i;
      if (bolsa ? !pasa(tile(tx, ty), null) : opaco(tx, ty)) break;   // choca con paredes y cajas
      x = tx; y = ty;
      if (bolsa || D.pasable.includes(tile(tx, ty))) cae = [tx, ty];
    }
    if (!cae) { rotulo('No hay sitio para lanzarlo ahí'); return; }
    if (bolsa) inventario.bolsas -= 1; else inventario.lanzables -= 1;
    proyectil = { x0: jugador.px + 8, y0: jugador.py + 4, x1: cae[0] * T + 8, y1: cae[1] * T + 8, t: 0, dur: 0.25 + 0.06 * alcance, cae, bolsa };
    actualizarHud();
  }

  function avanzarProyectil(dt) {
    proyectil.t += dt;
    if (proyectil.t < proyectil.dur) return;
    const [x, y] = proyectil.cae;
    if (proyectil.bolsa) {                           // tirar basura a la calle también deja huella
      (bolsasSuelo[mapaId] = bolsasSuelo[mapaId] || []).push({ x: x * T + 8, y: y * T + 8, t: VIDA_BOLSA });
      huella += 0.5;
      proyectil = null;
      actualizarHud();
      return;
    }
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
    if (visto && $('alerta').hidden && nivelEnCurso) nivelEnCurso.vistos++;
    $('alerta').hidden = !visto;
  }

  function pillado(g) {
    $('alerta').hidden = true;
    for (const n of npcs) n.sospecha = 0;
    abrirDialogo([`${g.nombre}: ¡Eh, tú! ¿Qué haces aquí?`], g, () => {
      abrirEscena('pelea', { rival: g.nombre, aspecto: g.aspecto, nivel: 1 }, (res) => {
        if (res === 'gana') { g.ko = true; if (nivelEnCurso) nivelEnCurso.ko++; rotulo(`${g.nombre} K.O. ¡Corre!`, 2200); return; }
        if (mapa.nivel) { abrirDialogo(['Te reducen y te sacan a rastras. Vuelves al principio del nivel.'], null, () => empezarNivel(mapaId)); return; }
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
        'Multa: limpiar los tres charcos del patio. Ponte delante de cada uno y pulsa {A}.',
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
      c.molestia = Math.max(0, (c.molestia || 0) - dt * 0.05);      // se le pasa el enfado, despacio
      if (c.escapa > 0) c.escapa -= dt;
      const escapa = c.escapa > 0;
      if (c.espera > 0 && !cerca && !escapa) continue;
      c.espera = escapa ? 0 : 0.8 + Math.random() * 2;
      let dirs = Object.keys(DIRS).sort(() => Math.random() - 0.5);
      if (cerca) dirs = dirs.sort((a, b) => lejania(c, b) - lejania(c, a));
      else if (escapa) dirs = dirs.sort((a, b) => lejosDeTi(c, b) - lejosDeTi(c, a));
      for (const dir of dirs) {
        const [dx, dy] = DIRS[dir];
        if ('.Fm'.includes(tile(c.x + dx, c.y + dy)) && !ocupado(c.x + dx, c.y + dy, c)) { andar(c, dir, cerca ? 0.14 : 0.2); break; }
      }
    }
    if (modo !== 'furgo' || !furgoAqui() || flags.has('hidrogeno') || Math.abs(furgo.v) < 10) return;
    // El humo del gasoil mata a los que lo respiran… y lo que contamina la furgo acaba con uno cada pocos puntos de huella.
    let victima = conejos.findIndex((c) => humo.some((h) => !h.vapor && !h.ajeno && Math.abs(h.x - c.px - 8) < 10 + h.tam && Math.abs(h.y - c.py - 8) < 10 + h.tam));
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

  const lejosDeTi = (c, dir) => Math.hypot(c.x + DIRS[dir][0] - jugador.x, c.y + DIRS[dir][1] - jugador.y);
  const lejosDeFurgo = (c) => Math.hypot(c.px + 8 - furgo.x, c.py + 8 - furgo.y);

  function lejania(c, dir) {
    const [dx, dy] = DIRS[dir];
    return Math.hypot((c.x + dx) * T + 8 - furgo.x, (c.y + dy) * T + 8 - furgo.y);
  }

  // ------------------------------------------------------------------ furgo

  // Lo que oye y ve la furgo (sensores.js): motores de alrededor y, con el LiDAR, el riesgo de choque.
  function percibir(dt) {
    const S = window.CaravanSensores;
    if (!S || !mapa) return;
    const pausa = !!(escena || dialogo || transicion || enTerminal() || (window.CaravanCompetencias && window.CaravanCompetencias.abierto));
    const conduciendo = !pausa && modo === 'furgo' && furgoAqui();
    const vehiculos = [];
    if (!pausa && mapa.mundo && window.CaravanViaje.datos) {
      for (const c of window.CaravanViaje.datos.coches) {
        if (c.x !== undefined) vehiculos.push({ ref: c, x: c.x, y: c.y, vx: Math.cos(c.ang) * c.v, vy: Math.sin(c.ang) * c.v });
      }
    } else if (!pausa) {
      for (const c of coches) {
        if (c.oculto) continue;
        const [dx, dy] = ejeCoche(c);
        vehiculos.push({ ref: c, x: c.x, y: c.y, vx: dx * c.v, vy: dy * c.v });
      }
    }
    const oyente = modo === 'furgo' && furgoAqui() ? furgo : { x: jugador.px + 8, y: jugador.py + 8 };
    S.actualizar(dt, { furgo, oyente, conduciendo, lidar: flags.has('lidar'), vehiculos, choca: chocaFijo });
    // Un aviso fuerte del LiDAR que acaba sin choque es un choque esquivado: experiencia de percepción.
    if (conduciendo && flags.has('lidar')) {
      const peor = S.riesgos.reduce((m, r) => Math.max(m, r.risk), 0);
      if (peor > 0.55) sinAviso = 2.5;
      else if (sinAviso > 0) { sinAviso -= dt; if (peor < 0.05 && sinAviso < 2) { sinAviso = 0; experiencia('lidar_aviso'); } }
    }
    if (conduciendo && mapa.mundo) {
      recorrido += Math.abs(furgo.v) * dt * D.mundo.metrosPorCasilla / T;
      if (recorrido >= 5000) { recorrido -= 5000; experiencia('km_mundo'); }
    }
  }
  let sinAviso = 0, recorrido = 0;

  // Como choca(), pero solo con lo que no se mueve y sin avisar a nadie (para que el LiDAR explore por delante).
  function chocaFijo(x, y, ang) {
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

  // Lo que viaje.js necesita del motor mientras vas por carretera.
  const viajeAPI = {
    get furgo() { return furgo; },
    get modo() { return modo; },
    get pos() { return posicion(); },
    get furgoEnMundo() { return furgoAqui(); },
    get huella() { return huella; },
    get limite() { return D.limiteHuella; },
    get golpes() { return golpes; },
    get detenido() { return flags.has('detenido'); },
    get ocupado() { return !!(dialogo || escena || transicion || detencion); },
    get minutosPorSegundo() { return window.CaravanCielo ? window.CaravanCielo.ritmo : 1; },
    rotulo: (t, ms) => rotulo(t, ms),
    golpe(v) { impacto(v); furgo.v *= 0.45; furgo.rumbo = furgo.ang; },
    empujar(dx, dy) { if (!choca(furgo.x + dx, furgo.y + dy, furgo.ang)) { furgo.x += dx; furgo.y += dy; } },
    entrar(a, destino) { transicion = { fase: 'sale', t: 0, a, destino }; },
    experiencia: (a, una) => experiencia(a, una),
    tiene: (f) => flags.has(f),
    ganar: (f) => ganar(f),
    dialogo: (lineas, quien, fin) => abrirDialogo(lineas, quien, fin),
    sms: (de, texto) => window.CaravanPantallas && window.CaravanPantallas.sms(de, texto),
    detener: (desde, agente) => detenerINABA(desde, agente),
    nuevoAgente: () => nuevoAgente(),
    // Fundido a negro mientras pasa el tiempo (Bill el Púas tarda lo que tarda).
    fundido(minutos, fin, texto) {
      transicion = { fase: 'espera', t: 0, dur: 2.2, minutos, alLlegar: fin, texto };
    },
    // La furgo aparece donde la deja la grúa (en el mapa abierto).
    traerFurgo(x, y, ang) {
      Object.assign(furgo, { mapa: D.mundo.id, x, y, ang, v: 0, rumbo: ang });
      actualizarHud();
    },
    get emergencia() { return !!emergencia; },
    // recién bajado de la furgo: los coches ya te han visto (iban frenando por la furgo)
    get recienBajado() { return reloj - bajadoT < 2; },
    atropello: (v) => atropellar(v),
    // Recoger basura: baja la huella y se lleva el dron del INABA que tengas encima.
    limpiar(n) { huella = Math.max(0, huella - n); actualizarHud(); },
    hud: () => actualizarHud(),
    efecto: (id) => window.CaravanMusica && window.CaravanMusica.efecto && window.CaravanMusica.efecto(id),
    get minutos() { return window.CaravanCielo && window.CaravanCielo.t !== null ? window.CaravanCielo.t / 60000 : 0; },
    get dinero() { return dinero; },
    cobrar(n) { dinero += n; actualizarHud(); },
    sacarAnimal: (a) => sacarAnimalEnBrazos(a),
    harto: (q, n) => window.CaravanRecados && window.CaravanRecados.harto(recadosAPI, q, n),
    harta: (q) => !!(window.CaravanRecados && window.CaravanRecados.harta(recadosAPI, q)),
    humoEn: (x, y, r) => humoEn(x, y, r),
    get enBrazos() { return enBrazos; },
    get bolsas() { return bolsasSuelo[mapaId] || []; },
  };

  // Lo que recados.js necesita del juego (recados del tío Pedro, hartómetro, taller de Bill, dormir).
  const recadosAPI = {
    get corto() { return corto; },
    get nombre() { return nombre; },
    get minutos() { return window.CaravanCielo && window.CaravanCielo.t !== null ? window.CaravanCielo.t / 60000 : reloj; },
    get dinero() { return dinero; },
    cobrar(n) { dinero += n; actualizarHud(); },
    tiene: (f) => flags.has(f),
    cumple: (c) => cumple(c),
    ganar: (f) => ganar(f),
    dialogo: (lineas, quien, fin) => abrirDialogo(lineas, quien, fin),
    pregunta: (lineas, quien, pregunta, si, no) => abrirPregunta(lineas, quien, pregunta, si, no),
    rotulo: (t, ms) => rotulo(t, ms),
    sms: (de, texto) => window.CaravanPantallas && window.CaravanPantallas.sms(de, texto),
    hud: () => actualizarHud(),
    fundido(minutos, fin, texto) { transicion = { fase: 'espera', t: 0, dur: 2.2, minutos, alLlegar: fin, texto }; },
    escena: (tipo, op, fin) => abrirEscena(tipo, op, fin),
    psico(n) { psico = Math.max(psico, n); psicoSueno = true; },
    furgoEnCasa: () => furgoEnCasa(),
    furgoEnTaller: () => furgoEnTaller(),
    perroCerca: () => perroCerca(),
    llevarPerro: () => llevarPerro(),
    soltarPerro: () => soltarPerro(),
    get danio() { return danio; },               // los golpes de tu furgo (no los del coche robado)
    reparar() { danio = 0; actualizarHud(); },
  };

  // Lo que el menú, el mapa, el móvil y el cielo necesitan saber del juego.
  const pantallasAPI = {
    dormir: () => dormir(),
    hartos: () => (window.CaravanRecados ? window.CaravanRecados.todos() : []),
    get pos() { return posicion(); },
    get mapa() { return mapa; },
    get huella() { return huella; },
    get limite() { return D.limiteHuella; },
    get enMundo() { return !!mapa.mundo; },
    get furgoEnMundo() { return !!(D.mapas[furgo.mapa] && D.mapas[furgo.mapa].mundo); },
    get modo() { return modo; },
    get furgo() { return furgo; },
    get alAireLibre() { return !!mapa.exterior; },
    tiene: (f) => flags.has(f),
    rotulo: (t, ms) => rotulo(t, ms),
    geo: () => geoAqui(),
  };

  // Latitud y longitud de donde estás, para el sol y la luna: en el mapa abierto, la de verdad; en Badajoz y los
  // campamentos, la del pueblo o el aparcamiento del espacio.
  function geoAqui() {
    const V = window.CaravanViaje;
    if (!V || !V.datos) return null;
    if (mapa.mundo) { const p = posicion(); return V.geo(p.x, p.y); }
    if (mapa.espacio) { const e = V.datos.espacios.find((x) => x.id === mapa.espacio); return e && V.geo(e.px, e.py); }
    const casa = V.datos.pueblos.find((p) => p.nombre === (D.mundo.casa || 'Badajoz'));
    return casa && V.geo(casa.x, casa.y);
  }

  // Dónde estás tú (en furgo, el centro de la furgo; a pie, el de tu casilla), con hacia dónde miras.
  const ANG_DIR = { derecha: 0, abajo: Math.PI / 2, izquierda: Math.PI, arriba: -Math.PI / 2 };
  function posicion() {
    if (modo === 'furgo' && furgoAqui()) return { x: furgo.x, y: furgo.y, ang: furgo.ang };
    return { x: jugador.px + 8, y: jugador.py + 8, ang: ANG_DIR[jugador.dir] || 0 };
  }

  function subir() {
    if (enBrazos && window.CaravanEco) {                  // con un animal en brazos: primero al transportín
      if (!window.CaravanEco.cargarAnimal(enBrazos)) { rotulo('🐾 El transportín va lleno. Primero al hospital de fauna de WTF.', 3000); return; }
      rotulo('🐾 Lo acomodas en el transportín antes de arrancar.', 2400); enBrazos = null;
    }
    modo = 'furgo'; furgo.v = 0; furgo.rumbo = furgo.ang; enBici = false;
    const tactilMovil = matchMedia('(pointer: coarse)').matches;
    rotulo(flags.has('conducido')
      ? `📻 27 FM · ${(D.musica.radio[radioIdx] || D.musica.radio[0]).nombre}`
      : tactilMovil ? 'Joystick: la furgo va hacia donde apuntes · B en marcha: derrape · B parado: bajar · 📻 radio'
        : '↑ acelera · ↓ frena · ← → gira · X en marcha: derrape · X parado: bajar · R: radio', 3600);
    ganar('conducido');
    // ¿Llevas un módulo sin montar (hidrógeno, LiDAR…)? Al despiece.
    const kits = [[null, D.despiece], ...Object.entries(D.despiece.kits || {})];
    const pendiente = kits.find(([, k]) => flags.has(k.modulo) && !flags.has(k.da));
    if (pendiente) {
      const [kit, k] = pendiente;
      abrirDialogo([k.aviso], null, () => {
        abrirEscena('despiece', kit ? { kit } : {}, (res) => { if (res === 'ok') { experiencia('despiece', k.da); ganar(k.da); } });
      });
    }
  }

  function bajar() {
    if (Math.abs(furgo.v) > 12) { rotulo('Para la furgo antes de bajar'); return; }
    const cx = Math.floor(furgo.x / T), cy = Math.floor(furgo.y / T);
    const sitios = [];
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        if (bajoFurgo(x * T + 8, y * T + 8, 1) || !pasa(tile(x, y), null)) continue;
        if (vivos().some((n) => n.x === x && n.y === y) || objetoEn(x, y)) continue;
        sitios.push({ x, y, d: Math.hypot(x * T + 8 - furgo.x, y * T + 8 - furgo.y) });
      }
    }
    if (!sitios.length) { rotulo('No hay sitio para bajar aquí'); return; }
    const s = sitios.sort((a, b) => a.d - b.d)[0];
    modo = 'pie'; furgo.v = 0; bajadoT = reloj;
    const horiz = Math.abs(s.x * T + 8 - furgo.x) > Math.abs(s.y * T + 8 - furgo.y);
    const dir = horiz ? (s.x * T + 8 > furgo.x ? 'derecha' : 'izquierda') : (s.y * T + 8 > furgo.y ? 'abajo' : 'arriba');
    Object.assign(jugador, { x: s.x, y: s.y, px: s.x * T, py: s.y * T, dir, paso: null, quieto: true, avisoRio: false });
    if (perroFuera()) colocarPerro();
    if (robado) { abandonarRobado(); actualizarHud(); return; }
    if (mapa.mundo) {
      enBici = flags.has('bici');
      rotulo(enBici ? '🚲 Bajas la bici del portabicis. En bici cruzas los ríos; la furgo se queda aquí (o llama a Bill desde una gasolinera).'
        : 'A pie por el campo. La furgo se queda aquí (F en el minimapa).', 3800);
    }
    actualizarHud();
  }

  // Puntos del contorno de la furgo, en el mundo.
  function contorno(x, y, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), pts = [];
    for (const lx of [-14, -5, 5, 14]) for (const ly of [-8, 8]) pts.push([x + lx * c - ly * s, y + lx * s + ly * c]);
    pts.push([x + 15 * c, y + 15 * s], [x - 15 * c, y - 15 * s]);
    return pts;
  }

  // ¿El conejo ya está dentro de la caja de la furgo tal como está ahora? (entonces no la bloquea: que salga él)
  const conejoBajoFurgo = (c) => contorno(furgo.x, furgo.y, furgo.ang).some(([px, py]) => Math.abs(c.px + 8 - px) < 6 && Math.abs(c.py + 9 - py) < 5);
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
      if (bajoAparcada(px, py)) return true;
      const coche = cocheEn(px, py);
      if (coche) { coche.bocina = Math.max(coche.bocina, 0.8); return true; }
      if (conejos.some((c) => Math.abs(c.px + 8 - px) < 6 && Math.abs(c.py + 9 - py) < 5 && !conejoBajoFurgo(c))) return true;
    }
    // animales de la carretera: sólidos; si ya estaba debajo (saltó encima, o estaba desmayado), no te deja atascado
    const V = window.CaravanViaje, an = mapa.mundo && V && V.animalBajoFurgo ? V.animalBajoFurgo(x, y, ang) : null;
    if (an) { V.asustar(an, x, y); if (V.animalBajoFurgo(furgo.x, furgo.y, furgo.ang) !== an) return true; }
    return false;
  }

  function echarHumo(rapidez, dt) {
    const c = Math.cos(furgo.ang), s = Math.sin(furgo.ang);
    const h2 = flags.has('hidrogeno') && !robado;
    const d = danioDe();                             // con golpes, humo negro del motor; muy roto, chispas
    if (d > 40 && Math.random() < dt * (d - 40) / 10) {
      humo.push({ x: furgo.x + c * 12 + (Math.random() - 0.5) * 4, y: furgo.y + s * 12 - 3, vx: (Math.random() - 0.5) * 6, t: 0, vida: 1.4, tam: 3 + Math.random() * 3 });
    }
    if (d > 75 && Math.random() < dt * 6) chispas.push({ x: furgo.x + c * 13, y: furgo.y + s * 13 - 2, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, t: 0 });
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

  const difAng = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

  // Tres maneras de conducir: cruceta/teclado (↑ acelera, ← → gira), gatillos del mando (R2/L2 y palanca para girar)
  // o «absoluta» con el joystick táctil o la palanca: la furgo va hacia donde apuntas, como en los GTA de móvil.
  function mandos(dt) {
    const vec = Entrada.vector(), gat = Entrada.gatillos();
    if (gat.gas > 0.05 || gat.freno > 0.05) {
      const dpad = (Entrada.mantiene('derecha') ? 1 : 0) - (Entrada.mantiene('izquierda') ? 1 : 0);
      return { acel: gat.gas, freno: gat.freno, giro: vec ? Math.max(-1, Math.min(1, vec.x * 1.4)) : dpad };
    }
    if (vec) {
      const mag = Math.min(1, Math.hypot(vec.x, vec.y)), objetivo = Math.atan2(vec.y, vec.x);
      const d = difAng(objetivo, furgo.ang);
      // Atascada contra algo: maniobra sola, marcha atrás girando para que el morro acabe mirando a donde apuntas.
      if (furgo.maniobra > 0) {
        furgo.maniobra -= dt;
        return { acel: 0, freno: 1, giro: -Math.sign(d || 1) };
      }
      furgo.atasco = Math.abs(furgo.v) < 8 ? (furgo.atasco || 0) + dt : 0;
      if (furgo.atasco > 0.45 && Math.abs(d) > 0.4) { furgo.atasco = 0; furgo.maniobra = 0.7; }
      if (Math.abs(d) > 2.5 && furgo.v < 30) {          // apuntas hacia atrás: marcha atrás, el culo hacia allí
        return { acel: 0, freno: mag, giro: -Math.max(-1, Math.min(1, difAng(objetivo, furgo.ang + Math.PI) * 2)) };
      }
      return { acel: mag * (Math.abs(d) < 1.3 ? 1 : 0.35), freno: Math.abs(d) > 1.8 && furgo.v > 70 ? 0.6 : 0,
        giro: Math.max(-1, Math.min(1, d * 2.2)) };
    }
    return { acel: Entrada.mantiene('arriba') ? 1 : 0, freno: Entrada.mantiene('abajo') ? 1 : 0,
      giro: (Entrada.mantiene('derecha') ? 1 : 0) - (Entrada.mantiene('izquierda') ? 1 : 0) };
  }

  function conducir(dt) {
    const rapidezAntes = Math.abs(furgo.v);
    if (Entrada.pulsa('b') && rapidezAntes <= 12) { bajar(); return; }
    if (Entrada.pulsa('radio')) cambiarEmisora();
    if (Entrada.pulsa('a') && mapa.mundo && window.CaravanViaje.recogerDesdeFurgo(viajeAPI)) { /* basura a la furgo */ }
    else if (Entrada.pulsa('a')) {
      const c = Math.cos(furgo.ang), s = Math.sin(furgo.ang);
      const tx = Math.floor((furgo.x + c * 24) / T), ty = Math.floor((furgo.y + s * 24) / T);
      const cartel = buscarCartel(tx, ty);
      if (cartel && !cartel.terminal && !D.pasable.includes(tile(tx, ty))) { abrirDialogo(cartel.texto.split('\n\n')); return; }
      rotulo('¡Mec-meeec!');
    }

    const suelo = D.furgo[tile(Math.floor(furgo.x / T), Math.floor(furgo.y / T))] ?? 0.5;
    const d = danioDe();
    let vmax = V_MAX * suelo * (robado ? 1.25 : 1) * (1 - 0.5 * d / 100);
    if (d >= 100) {                                  // destrozada: va a trompicones y se cala
      vmax *= 0.6;
      if (rapidezAntes > 20 && Math.random() < dt * 0.35) { furgo.v *= 0.3; rotulo('¡Pof! El motor tose y se cala.', 1200); }
    }
    const { acel, freno, giro } = mandos(dt);
    const manoFreno = Entrada.mantiene('b') && rapidezAntes > 12;   // B en marcha: freno de mano para derrapar
    if (acel) furgo.v += ACEL * dt * acel;
    if (freno) furgo.v -= (furgo.v > 0 ? FRENO : ACEL * 0.6) * dt * freno;
    if (!acel && !freno) furgo.v -= Math.sign(furgo.v) * Math.min(Math.abs(furgo.v), ROCE * dt);
    if (manoFreno) furgo.v -= Math.sign(furgo.v) * Math.min(Math.abs(furgo.v), 80 * dt);
    if (furgo.v > vmax) furgo.v = Math.max(vmax, furgo.v - 300 * dt);
    if (furgo.v < V_ATRAS) furgo.v = V_ATRAS;

    const fuerzaGiro = Math.max(-1, Math.min(1, furgo.v / 60));  // gira más cuanto más rápido, y al revés marcha atrás
    const angNuevo = furgo.ang + giro * GIRO_FURGO * dt * fuerzaGiro * (manoFreno ? 1.8 : 1);
    if (!choca(furgo.x, furgo.y, angNuevo)) furgo.ang = angNuevo;

    // Derrape: la furgo apunta a un sitio y se mueve hacia otro (rumbo) hasta que las ruedas agarran.
    if (furgo.rumbo === undefined) furgo.rumbo = furgo.ang;
    const agarre = manoFreno ? 1.3 : suelo < 0.6 ? 4.5 : 9;
    const desliz = difAng(furgo.ang, furgo.rumbo);
    furgo.rumbo += desliz * Math.min(1, agarre * dt);

    const nx = furgo.x + Math.cos(furgo.rumbo) * furgo.v * dt, ny = furgo.y + Math.sin(furgo.rumbo) * furgo.v * dt;
    if (salirPorBorde(nx, ny)) return;
    if (!choca(nx, ny, furgo.ang)) { furgo.x = nx; furgo.y = ny; }
    else if (!choca(nx, furgo.y, furgo.ang)) { furgo.x = nx; furgo.v *= 0.85; furgo.rumbo = furgo.ang; impacto(rapidezAntes * 0.4); }
    else if (!choca(furgo.x, ny, furgo.ang)) { furgo.y = ny; furgo.v *= 0.85; furgo.rumbo = furgo.ang; impacto(rapidezAntes * 0.4); }
    else { furgo.v = -furgo.v * 0.25; furgo.rumbo = furgo.ang; impacto(rapidezAntes); }

    const rapidez = Math.abs(furgo.v);
    if (Math.abs(desliz) > 0.22 && rapidez > 35) {      // marcas de las ruedas traseras
      const c = Math.cos(furgo.ang), s = Math.sin(furgo.ang), lista = marcas[mapaId] = marcas[mapaId] || [];
      for (const ly of [-7, 7]) lista.push([Math.round(furgo.x - 11 * c - ly * s), Math.round(furgo.y - 11 * s + ly * c)]);
      if (lista.length > 900) lista.splice(0, lista.length - 900);
    }
    echarHumo(rapidez, dt);
    if (rapidez > 5) {
      const h2 = flags.has('hidrogeno') && !robado;
      const sube = rapidez * dt * (h2 ? HUELLA_H2 : HUELLA_GASOIL) * (mapa.mundo ? D.mundo.huella : 1) * (robado ? 1.5 : 1);
      huella += sube;
      if (!h2) contaminado += sube;
      pisarHierba();
    }
    if (Math.random() < dt * 3) actualizarHud();
  }

  // Golpe: tiembla la pantalla y saltan chispas, más cuanto más rápido ibas.
  function impacto(v) {
    if (v < 45) return;
    romper(v);
    if (v > 60 && !flags.has('lidar') && !flags.has('pista-lidar')) {   // una vez: dónde ver venir los choques
      flags.add('pista-lidar');
      setTimeout(() => rotulo('Con un LiDAR lo habrías visto venir. En el almacén de InventRolla hay un robot desguazado que tiene uno…', 4200), 1100);
    }
    sinAviso = 0;                                   // con choque no cuenta como esquivado
    golpes += 1;
    if (v > 90) experiencia('golpe_fuerte', Math.floor(reloj / 60));
    temblor = Math.max(temblor, Math.min(5, v / 28));
    vibrar(Math.min(1, v / 140), 120 + v);
    const c = Math.cos(furgo.ang), s = Math.sin(furgo.ang), sentido = furgo.v >= 0 ? 1 : -1;
    for (let i = 0; i < 8; i++) {
      chispas.push({ x: furgo.x + c * 15 * sentido, y: furgo.y + s * 15 * sentido, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90, t: 0 });
    }
    if (v > 90 && Math.random() < 0.5) rotulo(['¡CRAAASH!', '¡Ese parachoques!', '¡Ay, la furgo del tío Pedro!'][Math.floor(Math.random() * 3)], 900);
  }

  // El mando vibra en los golpes: el de PS3 por WebHID y los demás con la API de mandos, si la tienen.
  function vibrar(fuerza, ms) {
    if (window.CaravanPS3 && window.CaravanPS3.conectado) { window.CaravanPS3.vibrar(fuerza, ms); return; }
    const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean);
    if (g && g.vibrationActuator && g.vibrationActuator.playEffect) {
      g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: fuerza, weakMagnitude: fuerza / 2 }).catch(() => {});
    }
  }

  function cambiarEmisora() {
    const lista = D.musica.radio;
    radioIdx = (radioIdx + 1) % lista.length;
    experiencia('radio_tema', lista[radioIdx].id);
    rotulo(`📻 Radio Micelio 27 FM · ${lista[radioIdx].nombre}`, 2200);
  }

  // ------------------------------------------------------------------ tráfico y drones (la ciudad no duerme)
  // Los carriles salen solos de los mapas: en cada avenida de «=» el carril de arriba va hacia el oeste y el de abajo
  // hacia el este; en las de «|», el de la izquierda baja y el de la derecha sube (se circula por la derecha).

  const esVia = (x, y) => '=|+'.includes(tile(x, y));
  const TIPOS_COCHE = ['gris', 'gris', 'imt', 'reparto', 'patrulla', 'gris', 'imt'];
  let spritesCoche = null;

  function carriles() {
    const out = [], w = ancho(), h = alto();
    const cuenta = (ch, fijo, horizontal) => {
      let n = 0;
      for (let i = 0; i < (horizontal ? w : h); i++) if (tile(horizontal ? i : fijo, horizontal ? fijo : i) === ch) n += 1;
      return n >= 4;
    };
    for (const horizontal of [true, false]) {
      let banda = [];
      const total = horizontal ? h : w;
      for (let i = 0; i <= total; i++) {
        if (i < total && cuenta(horizontal ? '=' : '|', i, horizontal)) { banda.push(i); continue; }
        if (banda.length >= 2) {
          const [primero, ultimo] = [banda[0], banda[banda.length - 1]];
          out.push({ h: horizontal, fijo: primero, dir: horizontal ? -1 : 1, banda });
          out.push({ h: horizontal, fijo: ultimo, dir: horizontal ? 1 : -1, banda });
        }
        banda = [];
      }
    }
    return out;
  }

  const ejeCoche = (c) => (c.carril.h ? [c.carril.dir, 0] : [0, c.carril.dir]);
  const angCoche = (c) => (c.ang !== undefined ? c.ang : Math.atan2(ejeCoche(c)[1], ejeCoche(c)[0]));
  const visible = (x, y, m = 24) => x > cam.x - m && x < cam.x + W + m && y > cam.y - m && y < cam.y + H + m;

  function sitioLibre(x, y) {
    if (furgoAqui() && Math.hypot(furgo.x - x, furgo.y - y) < 40) return false;
    if (Math.hypot(jugador.px + 8 - x, jugador.py + 8 - y) < 30) return false;
    return !coches.some((o) => Math.hypot(o.x - x, o.y - y) < 30);
  }

  function colocar(c, enMedio) {
    const carriles_ = mapa.carriles;
    for (let intento = 0; intento < 12; intento++) {
      const carril = carriles_[Math.floor(Math.random() * carriles_.length)];
      const largo = carril.h ? ancho() : alto(), celdas = [];
      for (let i = 0; i < largo; i++) {
        const [x, y] = carril.h ? [i, carril.fijo] : [carril.fijo, i];
        if (esVia(x, y) && tile(x, y) !== '+') celdas.push([x, y]);
      }
      if (!celdas.length) continue;
      const ordenadas = carril.dir > 0 ? celdas : celdas.slice().reverse();
      const [x, y] = enMedio ? celdas[Math.floor(Math.random() * celdas.length)] : ordenadas[0];
      const px = x * T + 8, py = y * T + 8;
      if (!sitioLibre(px, py) || (!enMedio && visible(px, py))) continue;
      Object.assign(c, { carril, x: px, y: py, v: 0, oculto: false, decidido: null, espera: 0 });
      return;
    }
    c.oculto = true;
  }

  function iniciarTrafico() {
    coches = []; drones = []; cruce = null; escaneado = false; inaba = null;
    if (window.CaravanViaje) window.CaravanViaje.salir();
    if (!spritesCoche) spritesCoche = Object.fromEntries([...new Set(TIPOS_COCHE)].map((t) => [t, crearSpriteCoche(t)]));
    if (!mapa.exterior || mapa.mundo || mapa.sinTrafico) return;
    if (!mapa.carriles) mapa.carriles = carriles();
    const n = Math.min(8, Math.round(mapa.carriles.length * 1.5));
    for (let i = 0; i < n; i++) {
      const c = { tipo: TIPOS_COCHE[i % TIPOS_COCHE.length], vmax: 42 + Math.random() * 30, bocina: 0 };
      colocar(c, true);
      coches.push(c);
    }
    for (let i = 0; i < 2; i++) drones.push(nuevoDron(true));
  }

  function moverTrafico(dt) {
    const bolsas = bolsasSuelo[mapaId] || [];
    for (const c of coches) {
      if (c.persigue || c.vuelo || c.robando) continue;
      if (c.oculto) { if (Math.random() < dt) colocar(c, false); continue; }
      if (c.siniestro) {                          // tirado tras la palanca: humea, y luego se lo lleva la grúa
        c.siniestro -= dt;
        if (Math.random() < dt * 3) humo.push({ x: c.x, y: c.y - 4, vx: 0, t: 0, vida: 1.2, tam: 2, ajeno: true });
        if (c.siniestro <= 0) { c.siniestro = 0; delete c.ang; colocar(c, false); }
        continue;
      }
      if (c.volviendo) {                          // de vuelta a su carril, despacito
        const fijo = c.carril.fijo * T + 8, k = c.carril.h ? 'y' : 'x', d = fijo - c[k];
        c[k] += Math.sign(d) * Math.min(Math.abs(d), 30 * dt);
        const recto = Math.atan2(ejeCoche(c)[1], ejeCoche(c)[0]);
        c.ang += difAng(recto, c.ang) * Math.min(1, dt * 4);
        if (Math.abs(d) < 0.5 && Math.abs(difAng(recto, c.ang)) < 0.05) { c.volviendo = false; delete c.ang; c.v = 0; }
        continue;
      }
      const [dx, dy] = ejeCoche(c);
      if (c.bocina > 0) c.bocina -= dt;
      // ¿Algo delante? Furgo, persona, otro coche.
      let bloqueado = false, porTi = false, teVe = false, porBolsa = false;
      for (let k = 14; k <= 34; k += 5) {
        const px = c.x + dx * k, py = c.y + dy * k;
        for (const b of bolsas) if (Math.abs(b.x - px) < 8 && Math.abs(b.y - py) < 8) { bloqueado = true; porBolsa = true; }
        if (furgoAqui() && bajoFurgo(px, py, 2)) { bloqueado = true; porTi = modo === 'furgo'; }
        // a pie: el conductor tarda un poco en reaccionar (si te cruzas sin mirar, te pilla)
        if (modo === 'pie' && Math.abs(jugador.px + 8 - px) < 9 && Math.abs(jugador.py + 8 - py) < 9) {
          teVe = true;
          if ((c.reaccion || 0) > 0.35 || emergencia || reloj - bajadoT < 2) { bloqueado = true; porTi = true; }
        }
        for (const o of coches) {
          if (o === c || o.oculto) continue;
          const [ox, oy] = ejeCoche(o);
          if (Math.abs(o.x - px) < (ox ? 12 : 7) && Math.abs(o.y - py) < (oy ? 12 : 7)) bloqueado = true;
        }
      }
      // Cruces: solo uno a la vez.
      const tAqui = tile(Math.floor(c.x / T), Math.floor(c.y / T));
      const dentro = tAqui === '+' || tile(Math.floor((c.x - dx * 11) / T), Math.floor((c.y - dy * 11) / T)) === '+';
      if (dentro) cruce = c; else if (cruce === c) cruce = null;
      const delante = tile(Math.floor((c.x + dx * 20) / T), Math.floor((c.y + dy * 20) / T));
      if (!dentro && delante === '+' && cruce && cruce !== c && coches.includes(cruce)) bloqueado = true;
      // En el centro de un cruce, a veces gira; al final de la vía, gira o cambia de sentido.
      const tx = Math.floor(c.x / T), ty = Math.floor(c.y / T), centro = Math.abs(c.x - tx * T - 8) + Math.abs(c.y - ty * T - 8) < 2.5;
      const sigue = esVia(Math.floor((c.x + dx * 10) / T), Math.floor((c.y + dy * 10) / T));
      if (centro && c.decidido !== `${tx},${ty}`) {
        c.decidido = `${tx},${ty}`;
        if (tAqui === '+' && (Math.random() < 0.3 || !sigue)) girar(c, tx, ty);
        else if (!sigue && !dentroDelMapa(c.x + dx * 16, c.y + dy * 16)) { /* sale del mapa: sigue y desaparece */ }
        else if (!sigue) cambiarSentido(c);
      }
      if (porTi && bloqueado) {
        c.espera += dt;
        if (c.espera > 1.4 && c.bocina <= 0) {
          c.bocina = 2.5; c.espera = 0;
          if (pitido <= 0) { rotulo(['¡PIIIII!', '¡Muévete, que llego tarde a la Torre!', '¡PIII-PIII!'][Math.floor(Math.random() * 3)], 1100); pitido = 5; }
        }
      } else c.espera = 0;
      c.reaccion = teVe ? (c.reaccion || 0) + dt : 0;
      c.porBolsa = porBolsa;
      const objetivo = bloqueado ? 0 : c.vmax * (dentro ? 0.75 : 1);
      c.v += Math.max(-220 * dt, Math.min(90 * dt, objetivo - c.v));
      c.x += dx * c.v * dt; c.y += dy * c.v * dt;
      if (modo === 'pie' && !emergencia && c.v > 25) {   // ¿te ha alcanzado?
        const rx = jugador.px + 8 - c.x, ry = jugador.py + 8 - c.y;
        const largo = rx * dx + ry * dy, lado = -rx * dy + ry * dx;
        if (Math.abs(largo) < 13 && Math.abs(lado) < 10) { atropellar(c.v); c.v = 0; c.bocina = 2; }
      }
      if (!dentroDelMapa(c.x, c.y, 20)) colocar(c, false);
      if (c.v > 10 && Math.random() < dt * 1.2) {                // el tubo de escape de todo el mundo
        humo.push({ x: c.x - dx * 11, y: c.y - dy * 11, vx: -dx * 6, t: 0, vida: 1.1, tam: 2 + Math.random() * 2, ajeno: true });
      }
    }
    if (pitido > 0) pitido -= dt;
  }

  const dentroDelMapa = (x, y, m = 0) => x > -m && y > -m && x < ancho() * T + m && y < alto() * T + m;

  function girar(c, tx, ty) {
    const opciones = mapa.carriles.filter((l) => l.h !== c.carril.h && l.fijo === (l.h ? ty : tx))
      .filter((l) => esVia(tx + (l.h ? l.dir : 0), ty + (l.h ? 0 : l.dir)));
    if (!opciones.length) { if (!esVia(tx + ejeCoche(c)[0], ty + ejeCoche(c)[1])) cambiarSentido(c); return; }
    c.carril = opciones[Math.floor(Math.random() * opciones.length)];
    c.x = tx * T + 8; c.y = ty * T + 8; c.v *= 0.5;
  }

  function cambiarSentido(c) {
    const otro = mapa.carriles.find((l) => l.h === c.carril.h && l.banda === c.carril.banda && l.dir !== c.carril.dir);
    if (!otro) { colocar(c, false); return; }
    c.carril = otro; c.v = 0;
    if (otro.h) c.y = otro.fijo * T + 8; else c.x = otro.fijo * T + 8;
  }

  function cocheEn(px, py, margen = 0) {
    return coches.find((c) => {
      if (c.oculto || c.persigue) return false;
      const [dx] = ejeCoche(c);
      return Math.abs(c.x - px) < (dx ? 11 : 6) + margen && Math.abs(c.y - py) < (dx ? 6 : 11) + margen;
    });
  }

  // Drones de vigilancia: cruzan el mapa con un foco. Los sensores de los que habla Quique.
  function nuevoDron(enMedio) {
    const w = ancho() * T, h = alto() * T, horizontal = Math.random() < 0.5, ida = Math.random() < 0.5;
    const v = 22 + Math.random() * 14;
    const d = { t: Math.random() * 5, vx: horizontal ? (ida ? v : -v) : (Math.random() - 0.5) * 8, vy: horizontal ? (Math.random() - 0.5) * 8 : (ida ? v : -v) };
    d.x = horizontal ? (ida ? -30 : w + 30) : 40 + Math.random() * (w - 80);
    d.y = horizontal ? 40 + Math.random() * (h - 80) : (ida ? -30 : h + 30);
    if (enMedio) { d.x = 40 + Math.random() * (w - 80); d.y = 40 + Math.random() * (h - 80); }
    return d;
  }

  function moverDrones(dt) {
    drones.forEach((d, i) => {
      d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt;
      if (!dentroDelMapa(d.x, d.y, 40)) drones[i] = nuevoDron(false);
      const blanco = modo === 'furgo' && furgoAqui() ? [furgo.x, furgo.y] : [jugador.px + 8, jugador.py + 8];
      if (!escaneado && Math.hypot(d.x - blanco[0], d.y - blanco[1]) < 14) {
        escaneado = true;
        globo(d, huella > D.limiteHuella * 0.55 ? `HUELLA ${Math.round(huella / D.limiteHuella * 100)}%` : ['SONRIA', 'ESCANEADO', 'GRACIAS'][Math.floor(Math.random() * 3)]);
      }
    });
    for (const c of chispas) { c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; }
    chispas = chispas.filter((c) => c.t < 0.35);
    temblor = Math.max(0, temblor - dt * 14);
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
    if (salida && salida.a && D.mapas[salida.a]) {
      const otro = D.mapas[salida.a], ow = otro.filas[0].length * T, oh = otro.filas.length * T;
      const pos = { x: nx, y: ny, ang: furgo.ang, v: furgo.v };
      if (otro.mundo) Object.assign(pos, window.CaravanViaje.salidaDe(salida.lugar) || {}, { v: Math.max(40, furgo.v) });
      else {
        if (lado === 'abajo') pos.y = 18;
        if (lado === 'arriba') pos.y = oh - 18;
        if (lado === 'derecha') pos.x = 18;
        if (lado === 'izquierda') pos.x = ow - 18;
      }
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
      rotulo('Ojo: la huella de carbono está muy alta. El INABA vigila (y sus arlequines no tienen sentido del humor).', 3400);
    }
    if (huella < limite * 0.5) flags.delete('aviso-huella');
    if (huella < limite || flags.has('detenido') || dialogo || escena || transicion) return;
    if (mapa.mundo) return;                       // en carretera: drones y patrullas (viaje.js)
    if (!mapa.exterior || mapa.sinTrafico) return;  // dentro o en el monte: te esperan fuera
    if (mapa.carriles && mapa.carriles.length) return;   // en la ciudad: el coche del INABA viene a por ti (moverINABA)
    detenerINABA();
  }

  // Rescate: el animal que llevas en brazos (null = lo dejas en el transportín de la furgo).
  function sacarAnimalEnBrazos(a) {
    enBrazos = a;
    if (a) enBrazos.t = 0;
    if (a && enBici) enBici = false;                // con un animal en brazos, a pie
    actualizarHud();
  }
  // Partículas de humo (no de vapor) a menos de r píxeles: lo que marea a los animales.
  function humoEn(x, y, r) {
    let n = 0;
    for (const h of humo) if (!h.vapor && !h.ajeno && Math.abs(h.x - x) < r && Math.abs(h.y - y) < r) n++;
    return n;
  }

  // Agentes del INABA: cada uno con su paleta fija (datos.js → agentesINABA). Las patrullas los van sacando por
  // turno (agentesN se guarda en la partida), así que el mismo agente tiene siempre los mismos colores.
  const agenteINABA = (i) => window.CaravanPersonas.agente(D, i);      // nucleo/personas.js
  const nuevoAgente = () => agentesN++;

  // Te pilla el INABA: dos arlequines te sacan de la furgo, paliza (breve y de dibujos), fundido a negro y al
  // calabozo. La furgo se queda donde estaba, con lo que llevara dentro; el mundo sigue igual.
  // `desde`: dónde está la patrulla que te ha pillado; `agente`: su número (si no, el siguiente del turno).
  function detenerINABA(desde = null, agente = null) {
    if (detencion || flags.has('detenido') || dialogo || escena || transicion) return;   // una sola detención a la vez
    if (emergencia) emergencia = null;
    const yo0 = posicion();
    if (modo === 'furgo') {                       // te sacan a rastras por la puerta del conductor
      furgo.v = 0;
      const lx = furgo.x - Math.sin(furgo.ang) * 20, ly = furgo.y + Math.cos(furgo.ang) * 20;   // por el costado
      const sx = Math.floor(lx / T), sy = Math.floor(ly / T);
      Object.assign(jugador, { x: sx, y: sy, px: sx * T, py: sy * T, dir: 'abajo', paso: null, quieto: true });
      modo = 'pie'; bajadoT = reloj;
    }
    enBici = false; carga = null; jugador.paso = null; jugador.px = jugador.x * T; jugador.py = jugador.y * T;
    if (inaba) { inaba.persigue = false; inaba.v = 0; }
    const n = agente ?? nuevoAgente(), yo = { x: jugador.px + 8, y: jugador.py + 8 };
    const de = desde || { x: yo0.x - 70, y: yo0.y };
    detencion = { t: 0, x: yo.x, y: yo.y, de, golpe: 0, n,
      agentes: [agenteINABA(n), agenteINABA(n + 1)].map((a, i) => ({ ...a, x: de.x + (i ? 8 : -8), y: de.y, dir: 'derecha', fase: 0 })) };
    globo(detencion.agentes[0], '¡QUEDA DETENIDO! ¡JIJIJI!', 1.6);
    actualizarHud();
  }

  const PALIZA = { llegan: 0.7, pegan: 2.6, ko: 3.4 };
  const GOLPES = ['¡PAF!', '¡ZAS!', '¡TOMA!', '¡PLOF!', '¡JIJI!', '¡ZASCA!'];
  function actualizarDetencion(dt) {
    const d = detencion;
    d.t += dt;
    d.agentes.forEach((a, i) => {
      let tx, ty;
      if (d.t < PALIZA.llegan) {                  // corren dando saltitos desde la patrulla
        const k = d.t / PALIZA.llegan;
        tx = d.de.x + (d.x - d.de.x) * k + (i ? 10 : -10) * k; ty = d.de.y + (d.y - d.de.y) * k;
      } else {                                    // te rodean y te sacuden (cada uno por un lado)
        const ang = (d.t - PALIZA.llegan) * 7 + i * Math.PI;
        const rr = d.t < PALIZA.pegan ? 11 : 16;
        tx = d.x + Math.cos(ang) * rr; ty = d.y + Math.sin(ang) * rr * 0.6;
      }
      a.dir = Math.abs(tx - a.x) > Math.abs(ty - a.y) ? (tx > a.x ? 'derecha' : 'izquierda') : (ty > a.y ? 'abajo' : 'arriba');
      if (d.t >= PALIZA.llegan) a.dir = Math.abs(d.x - tx) > Math.abs(d.y - ty) ? (d.x > tx ? 'derecha' : 'izquierda') : (d.y > ty ? 'abajo' : 'arriba');
      a.x = tx; a.y = ty; a.fase = Math.floor(d.t * 8) % 2 + 1;
    });
    if (d.t > PALIZA.llegan && d.t < PALIZA.pegan) {
      d.golpe -= dt;
      if (d.golpe <= 0) {
        d.golpe = 0.26;
        const a = d.agentes[Math.floor(d.t * 4) % 2];
        globo({ x: (a.x + d.x) / 2, y: (a.y + d.y) / 2 - 6 }, GOLPES[Math.floor(Math.random() * GOLPES.length)], 0.5);
        for (let i = 0; i < 5; i++) chispas.push({ x: d.x + (Math.random() - 0.5) * 10, y: d.y - 4 - Math.random() * 8, vx: (Math.random() - 0.5) * 110, vy: (Math.random() - 0.5) * 110, t: 0 });
        temblor = Math.max(temblor, 2.5); vibrar(0.6, 90);
      }
    }
    if (d.t >= PALIZA.ko && !transicion) {
      detencion = null;
      alCalabozo(d.agentes[0]);
    }
  }
  // KO: fundido a negro y a la celda. La furgo se queda donde estaba. (También al volver del 3D, si allí te pillaron.)
  function alCalabozo(quien) {
    ganar('detenido');
    transicion = { fase: 'sale', t: 0, lento: 1.4, a: 'carcel', destino: { x: 3, y: 3, dir: 'derecha' },
      alLlegar: () => abrirDialogo([
        'Todo negro. Te despiertas en una celda de la comisaría del INABA, con un chichón y la ropa llena de confeti.',
        `«¡Jijiji! Ha sido un placer», dice ${quien.nombre} desde el pasillo. «Su furgo se queda donde estaba. Nadie le ha tocado nada… casi.»`,
        'Habla con el guardia a través de los barrotes… o busca algo útil en la celda.',
      ], quien) };
  }

  function dibujarDetencion(cx, cy) {
    const d = detencion;
    if (d.t >= PALIZA.pegan) dibujarKo({ aspecto: D.prota.camisa === 'arcoiris' ? { ...D.prota, camisa: '#e43b3b' } : D.prota }, d.x - 8 - cx, d.y - 8 - cy);
    else dibujarPersona(ctx, D.prota, d.x - 8 - cx + (d.t > PALIZA.llegan ? Math.round(Math.sin(d.t * 40)) : 0), d.y - 10 - cy, 'abajo', 0, true);
    for (const a of d.agentes) dibujarPersona(ctx, a.aspecto, a.x - 8 - cx, a.y - 10 - cy - (a.fase === 1 ? 2 : 0), a.dir, a.fase, true);
  }

  // En la ciudad, con la huella al límite, un coche del INABA sale a por ti por las calles (camino más corto por
  // donde pasa un coche). Se va si la huella baja (en bici baja sola) o si sales del mapa.
  function moverINABA(dt) {
    if (mapa.mundo || !mapa.exterior || mapa.sinTrafico || !mapa.carriles || !mapa.carriles.length) { inaba = null; return; }
    if (!inaba) {
      if (huella < D.limiteHuella || flags.has('detenido') || dialogo || escena || transicion) return;
      const c = { tipo: 'patrulla', vmax: 95, bocina: 0, persigue: true, pillado: 0, rutaT: 0, agente: nuevoAgente() };
      colocar(c, false);
      if (c.oculto) return;
      c.ang = angCoche(c);
      inaba = c; coches.push(c);
      rotulo('🚨 ¡Un coche del INABA viene a por ti! Escapa… o baja la huella en bici.', 3600);
      return;
    }
    if (!coches.includes(inaba)) { inaba = null; return; }
    if (huella < D.limiteHuella * 0.8) {
      inaba.persigue = false; coches.splice(coches.indexOf(inaba), 1); inaba = null;
      rotulo('El coche del INABA se va: tu huella ya no da para multa.', 2800);
      return;
    }
    if (dialogo || escena || transicion || inaba.vuelo) return;
    const c = inaba, blanco = posicion();
    c.rutaT -= dt;
    if (c.rutaT <= 0) { c.rutaT = 0.3; c.sig = pasoCoche(c, blanco); }
    const obj = c.sig ? { x: c.sig[0] * T + 8, y: c.sig[1] * T + 8 } : blanco;
    const quiere = Math.atan2(obj.y - c.y, obj.x - c.x);
    c.ang += Math.max(-6 * dt, Math.min(6 * dt, difAng(quiere, c.ang)));
    c.v = Math.min(c.vmax, (c.v || 0) + 140 * dt) * (Math.abs(difAng(quiere, c.ang)) > 1 ? 0.6 : 1);
    const nx = c.x + Math.cos(c.ang) * c.v * dt, ny = c.y + Math.sin(c.ang) * c.v * dt;
    if (D.furgo[tile(Math.floor(nx / T), Math.floor(ny / T))] !== undefined) { c.x = nx; c.y = ny; } else c.v = 0;
    c.bocina = 1.7;
    const d = Math.hypot(blanco.x - c.x, blanco.y - c.y);
    if (d < 20) c.pillado += dt * (modo === 'furgo' && Math.abs(furgo.v) > 50 ? 0.5 : 2.5);
    else c.pillado = Math.max(0, c.pillado - dt);
    if (c.pillado > 1) detenerINABA({ x: c.x, y: c.y }, c.agente);
  }

  // Primera casilla del camino más corto (BFS por donde pasa la furgo) desde el coche hasta el blanco.
  function pasoCoche(c, blanco) {
    const w = ancho(), h = alto(), x0 = Math.floor(c.x / T), y0 = Math.floor(c.y / T);
    const x1 = Math.floor(blanco.x / T), y1 = Math.floor(blanco.y / T);
    if (x0 === x1 && y0 === y1) return null;
    const previo = new Int32Array(w * h).fill(-1), cola = [y0 * w + x0];
    previo[y0 * w + x0] = y0 * w + x0;
    for (let i = 0; i < cola.length; i++) {
      const k = cola[i], x = k % w, y = (k - x) / w;
      if (x === x1 && y === y1) {
        let cur = k;
        while (previo[cur] !== y0 * w + x0) cur = previo[cur];
        return [cur % w, Math.floor(cur / w)];
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, nk = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || previo[nk] >= 0) continue;
        if (D.furgo[tile(nx, ny)] === undefined && !(nx === x1 && ny === y1)) continue;
        previo[nk] = k; cola.push(nk);
      }
    }
    return null;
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

  function abrirDialogo(lineas, quien = null, alTerminar = null, pregunta = null) {
    const txt = lineas.map((l) => conTeclas(l.replaceAll('{nombre}', nombre).replaceAll('{corto}', corto)));
    dialogo = { lineas: txt, i: 0, chars: 0, quien, alTerminar, pintado: -1, pregunta };
    // el hartómetro de quien te manda cosas, debajo de su nombre
    const hb = quien && window.CaravanRecados ? window.CaravanRecados.barra(quien) : null;
    $('dialogo-harto').hidden = !hb;
    if (hb) { $('harto-barra').style.width = `${Math.round(hb.valor)}%`; $('dialogo-harto').title = `Hartómetro · ${hb.nombre}: ${Math.round(hb.valor)} %`; $('dialogo-harto').classList.toggle('lleno', hb.valor >= 100); }
    $('dialogo').hidden = false;
    const retrato = $('retrato').parentElement;
    retrato.hidden = !quien;
    if (quien) {
      $('dialogo-nombre').textContent = quien.nombre;
      const rc = $('retrato').getContext('2d');
      rc.clearRect(0, 0, 20, 20);
      if (quien.animal && window.CaravanViaje) window.CaravanViaje.dibujarAnimal(rc, { tipo: quien.animal, dir: 'derecha', estado: 'sano' }, 2, 2);
      else if (quien.conejo) dibujarConejo(rc, 2, 3, 'abajo', 0, false);
      else if (quien.perro) dibujarPerro(rc, 2, 3, 'derecha', 0, false);
      else dibujarPersona(rc, quien.aspecto, 2, 4, 'abajo', 0, false);   // con sitio para el gorro de bufón
    }
  }

  // Una pregunta de sí o no al final de unas líneas: A (Z) dice que sí, B (X) que no.
  function abrirPregunta(lineas, quien, pregunta, si, no) {
    abrirDialogo([...lineas, `${pregunta}\n\nA (Z): sí · B (X): no`], quien, null, { si, no });
  }

  function actualizarDialogo(dt) {
    const d = dialogo, linea = d.lineas[d.i];
    if (d.pregunta && d.i === d.lineas.length - 1 && d.chars >= linea.length && (Entrada.pulsa('a') || Entrada.pulsa('b'))) {
      const si = Entrada.pulsa('a');
      dialogo = null; $('dialogo').hidden = true;
      (si ? d.pregunta.si : d.pregunta.no)();
      return;
    }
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
    el.textContent = conTeclas(texto); el.classList.add('visible');
    clearTimeout(rotuloTimer);
    rotuloTimer = setTimeout(() => el.classList.remove('visible'), ms);
  }

  // ------------------------------------------------------------------ dibujo

  function dibujar() {
    botonQuitar();
    if (window.CaravanViaje) {
      const enMundo = !!(mapa && mapa.mundo);
      document.body.classList.toggle('en-mundo', enMundo);
      window.CaravanViaje.minimapa(enMundo && !escena && !dialogo && !transicion && !enTerminal(), posicion(), reloj);
    }
    if (escena) { escena.dibujar(ctx); return; }
    const cx = Math.round(cam.x + (Math.random() - 0.5) * temblor * 2), cy = Math.round(cam.y + (Math.random() - 0.5) * temblor * 2);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const x0 = Math.floor(cx / T), y0 = Math.floor(cy / T);
    if (mapa.mundo) window.CaravanViaje.dibujarSuelo(ctx, cx, cy, W, H, reloj);
    else {
      for (let y = y0; y <= y0 + VH + 1; y++) {
        for (let x = x0; x <= x0 + VW + 1; x++) dibujarTile(tile(x, y), x, y, x * T - cx, y * T - cy);
      }
    }
    ctx.fillStyle = 'rgba(25,22,28,0.42)';         // derrapes
    for (const [x, y] of marcas[mapaId] || []) if (x > cx - 4 && x < cx + W + 4 && y > cy - 4 && y < cy + H + 4) ctx.fillRect(x - cx - 1, y - cy - 1, 2, 2);

    for (const g of vivos()) {                     // conos de visión de los vigilantes
      if (!g.vigila) continue;
      ctx.fillStyle = g.sospecha > 0.5 ? 'rgba(255,70,50,0.28)' : 'rgba(255,230,90,0.18)';
      for (const [x, y] of cono(g)) ctx.fillRect(x * T - cx, y * T - cy, T, T);
    }

    for (const o of mapa.objetos || []) if (visibleObjeto(o)) dibujarObjeto(o.sprite || 'tarjeta', o.x * T - cx, o.y * T - cy);
    for (const s of sueltos[mapaId]) dibujarObjeto('tornillo', s.x * T - cx, s.y * T - cy);
    for (const b of bolsasSuelo[mapaId] || []) dibujarBolsa(b.x - cx, b.y - cy, b.t);
    if (rastro.length) dibujarRastro(cx, cy);

    const ents = npcs.map((n) => ({ y: n.py + 16, f: () => {
      if (n.ko) { dibujarKo(n, n.px - cx, n.py - cy); return; }
      if (n.conejo) dibujarConejo(ctx, n.px - cx, n.py - cy, n.dir, n.paso ? n.pie + 1 : 0, true);
      else if (n.perro) dibujarPerro(ctx, n.px - cx, n.py - cy, n.dir, n.paso ? n.pie + 1 : 0, true);
      else dibujarPersona(ctx, n.aspecto, n.px - cx, n.py - cy - 2, n.dir, n.paso ? n.pie + 1 : 0, true);
      dibujarIcono(n, n.px - cx, n.py - cy);
    } }));
    for (const c of conejos) ents.push({ y: c.py + 16, f: () => dibujarConejo(ctx, c.px - cx, c.py - cy, c.dir, c.paso ? c.pie + 1 : 0, true, true) });
    if (furgoAqui()) ents.push({ y: furgo.y + 6, f: () => dibujarFurgo(furgo.x - cx, furgo.y - cy, furgo.ang) });
    if (robado && robado.furgo.mapa === mapaId) {
      const F = robado.furgo;
      ents.push({ y: F.y + 6, f: () => dibujarFurgo(F.x - cx, F.y - cy, F.ang, true) });
    }
    for (const t of tirados) if (t.mapa === mapaId) ents.push({ y: t.y + 6, f: () => dibujarKo({ aspecto: t.aspecto }, t.x - 8 - cx, t.y - 10 - cy) });
    if (robo && robo.fase !== 'ko') ents.push({ y: robo.y + 8, f: () => dibujarConductor(cx, cy) });
    if (perro && modo !== 'furgo') ents.push({ y: perro.py + 16, f: () => dibujarPerro(ctx, perro.px - cx, perro.py - cy, perro.dir, perro.paso ? perro.pie + 1 : 0, true) });
    for (const c of coches) if (!c.oculto && visible(c.x, c.y)) ents.push({ y: c.y + 4, f: () => dibujarCoche(c, c.x - cx, c.y - cy) });
    // atropellado: en el suelo (en carretera, por encima del tráfico, que se dibuja aparte)
    const dibujarAtropello = () => {
      dibujarKo({ aspecto: D.prota.camisa === 'arcoiris' ? { ...D.prota, camisa: '#e43b3b' } : D.prota }, jugador.px - cx, jugador.py - cy);
      if (emergencia.fase === 'ambulancia' || emergencia.fase === 'pinchazo') dibujarAmbulancia(emergencia.cx - cx, emergencia.cy - cy);
    };
    if (modo === 'pie' && emergencia) {
      if (!mapa.mundo) ents.push({ y: jugador.py + 16, f: dibujarAtropello });
    } else if (modo === 'pie' && robo && robo.fase === 'paliza') {
      ents.push({ y: jugador.py + 16, f: () => dibujarKo({ aspecto: D.prota.camisa === 'arcoiris' ? { ...D.prota, camisa: '#e43b3b' } : D.prota }, jugador.px - cx, jugador.py - cy) });
    } else if (modo === 'pie' && hundiendo > 0) {     // la tierra se abre: un agujero negro y te hundes en él
      ents.push({ y: jugador.py + 16, f: () => {
        const k = 1 - hundiendo / 1.4, sx = Math.round(jugador.px - cx), sy = Math.round(jugador.py - cy);
        ctx.fillStyle = '#0c0a0c'; ctx.beginPath(); ctx.ellipse(sx + 8, sy + 14, 4 + k * 8, 2 + k * 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.rect(sx - 4, sy - 20, 24, 34); ctx.clip();
        dibujarPersona(ctx, D.prota, sx, sy - 2 + k * 18, jugador.dir, 0, false);
        ctx.restore();
        for (let i = 0; i < 5; i++) r(ctx, sx + 2 + ((i * 5 + Math.floor(reloj * 20)) % 13), sy + 12 + (i % 3), 1, 2, '#7bd66b');
      } });
    } else if (modo === 'pie' && !detencion) {
      ents.push({ y: jugador.py + 16, f: () => {
        if (enBici) dibujarBici(jugador.px - cx, jugador.py - cy, jugador.dir);
        dibujarPersona(ctx, D.prota, jugador.px - cx, jugador.py - cy - (enBici ? 5 : 2), jugador.dir, jugador.paso && !enBici ? jugador.pie + 1 : 0, !enBici);
        if (micelioPies > 0 && !enBici) hilos(ctx, Math.round(jugador.px - cx), Math.round(jugador.py - cy), 0, '#cfe8c0');
        if (enBrazos && window.CaravanViaje) window.CaravanViaje.dibujarAnimal(ctx, { ...enBrazos, estado: 'brazos', dir: jugador.dir === 'izquierda' ? 'izquierda' : 'derecha', zzz: reloj }, jugador.px - cx, jugador.py - cy - 5);
      } });
    }
    for (const l of mapa.logos || []) {             // paneles con logo (2×2 casillas)
      const img = window.CaravanViaje && window.CaravanViaje.logo(l.id);
      if (img) ents.push({ y: (l.y + 2) * T, f: () => ctx.drawImage(img, Math.round(l.x * T - cx), Math.round(l.y * T - cy)) });
    }
    ents.sort((a, b) => a.y - b.y).forEach((e) => e.f());
    if (mapa.mundo) window.CaravanViaje.dibujarEncima(ctx, cx, cy, W, H, dibujarCoche, dibujarDron);
    if (mapa.mundo && modo === 'pie' && emergencia) dibujarAtropello();
    if (detencion) dibujarDetencion(cx, cy);
    if (window.CaravanSensores) window.CaravanSensores.dibujar(ctx, cx, cy, W, H);

    if (proyectil) {
      const k = Math.min(1, proyectil.t / proyectil.dur);
      const x = proyectil.x0 + (proyectil.x1 - proyectil.x0) * k, y = proyectil.y0 + (proyectil.y1 - proyectil.y0) * k - Math.sin(Math.PI * k) * 18;
      if (proyectil.bolsa) r(ctx, Math.round(x - cx) - 3, Math.round(y - cy) - 3, 6, 6, '#1d1b24');
      else r(ctx, Math.round(x - cx) - 1, Math.round(y - cy) - 1, 3, 3, '#c8c8d0');
    }
    if (sueno > 0.1) {                              // N mantenida: la barra se llena y a dormir
      const bx = Math.round(jugador.px - cx) - 2, by = Math.round(jugador.py - cy) - 12, k = Math.min(1, sueno / DORMIR_TRAS);
      const [sx, sy] = modo === 'furgo' ? [Math.round(furgo.x - cx) - 10, Math.round(furgo.y - cy) - 18] : [bx, by];
      r(ctx, sx, sy, 20, 5, '#14121a'); r(ctx, sx + 1, sy + 1, Math.round(18 * k), 3, '#b48cff');
      ctx.fillStyle = '#e8dcff'; ctx.font = 'bold 7px monospace'; ctx.fillText('Zz', sx + 22, sy + 5);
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
    for (const c of chispas) r(ctx, Math.round(c.x - cx), Math.round(c.y - cy), c.cura ? 2 : 1, c.cura ? 2 : 1, c.cura ? '#6dff8a' : c.t < 0.15 ? '#fff6a0' : '#ffb300');
    for (const q of polvo) {                        // polvareda (palanca y coches que vuelan)
      const a = 1 - q.t / q.vida, s = Math.round(q.tam + q.t * 9);
      ctx.fillStyle = `rgba(196,172,128,${0.55 * a})`;
      ctx.fillRect(Math.round(q.x - cx - s / 2), Math.round(q.y - cy - s / 2), s, s);
    }
    if (palanca && palanca.pos) dibujarPalanca(cx, cy);
    for (const o of ondas) {                         // las ondas del limpiabajos
      const k = o.t / 0.5;
      ctx.strokeStyle = `rgba(255,236,170,${0.8 * (1 - k)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(Math.round(o.x - cx), Math.round(o.y - cy), 6 + k * SOPLO.radio, 4 + k * SOPLO.radio * 0.7, 0, 0, Math.PI * 2); ctx.stroke();
    }
    for (const d of drones) dibujarDron(d, d.x - cx, d.y - cy);
    if (emergencia && emergencia.fase === 'dron' && emergencia.dx !== undefined) dibujarDronSalud(emergencia.dx - cx, emergencia.dy - cy, reloj);
    for (const g of globos) dibujarGlobo(g, cx, cy);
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
    if (mapa.oscuro) dibujarOscuridad(cx, cy);
    dibujarGritos(cx, cy);
    if (mapa.exterior && window.CaravanCielo) {    // día y noche: el sol de verdad para donde estás
      const yo = posicion(), luces = [{ x: yo.x - cx, y: yo.y - cy, r: modo === 'furgo' ? 34 : 26 }];
      if (furgoAqui() && modo === 'furgo') luces.push({ x: furgo.x - cx, y: furgo.y - cy, ang: furgo.ang, faros: true });
      for (const c of coches) if (!c.oculto) luces.push({ x: c.x - cx, y: c.y - cy, ang: angCoche(c), faros: true, corto: true });
      if (mapa.mundo) for (const c of window.CaravanViaje.datos.coches) luces.push({ x: c.x - cx, y: c.y - cy, ang: c.ang, faros: true, corto: true });
      window.CaravanCielo.noche(ctx, W, H, luces, geoAqui());
    }
    if (transicion) {
      const k = Math.min(1, transicion.t / (transicion.lento || 0.18));
      ctx.fillStyle = `rgba(0,0,0,${transicion.fase === 'sale' ? k : transicion.fase === 'espera' ? Math.min(1, transicion.t / 0.4) : 1 - k})`;
      ctx.fillRect(0, 0, W, H);
      if (transicion.fase === 'espera' && window.CaravanCielo) {
        ctx.fillStyle = '#f2ead8'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
        ctx.fillText(window.CaravanCielo.hora(), W / 2, H / 2 - 4);
        ctx.font = '7px monospace'; ctx.fillStyle = '#9aa0aa'; ctx.fillText(transicion.texto || 'Esperando a Bill el Púas…', W / 2, H / 2 + 10);
        ctx.textAlign = 'start';
      }
    }
  }

  const r = (c, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  // Sprites dibujados a mano (nucleo/sprites.js): si hay fotograma propio, se pinta ese y no el de rectángulos.
  // Al exportar la rejilla no se pintan brillos, sirenas ni aspas (lo que se mueve sigue siendo del juego).
  const SP = window.CaravanSprites || { pinta: () => false, lienzo: () => null, exportando: false };
  const propio = (c, clave, x, y) => SP.pinta(c, clave, x, y);
  const quieto = () => SP.exportando;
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

  function cuerpoKo(c, a, sx, sy) {
    r(c, sx + 2, sy + 10, 12, 4, a.camisa); r(c, sx + 1, sy + 9, 4, 4, a.piel);
    r(c, sx + 13, sy + 11, 3, 2, a.pantalon);
  }
  function dibujarKo(n, sx, sy) {
    sx = Math.round(sx); sy = Math.round(sy);
    const id = SP.idDe ? SP.idDe(n.aspecto) : null;
    if (!(id && propio(ctx, `persona/${id}/ko`, sx, sy))) cuerpoKo(ctx, n.aspecto, sx, sy);
    const t = Math.floor(reloj * 4) % 3;
    r(ctx, sx + 2 + t * 3, sy + 4, 2, 2, '#ffd54a');
  }

  function dibujarObjeto(sprite, sx, sy, c = ctx) {
    sx = Math.round(sx); sy = Math.round(sy);
    const brillo = !quieto() && Math.floor(reloj * 3) % 2;
    const faseLidar = Math.floor(reloj * 8) % 4;
    if (propio(c, sprite === 'lidar' ? `objeto/lidar/${faseLidar}` : `objeto/${OBJETOS_SPRITE.includes(sprite) ? sprite : 'tarjeta'}`, sx, sy)) {
      if (brillo) r(c, sx + 12, sy + 3, 2, 2, '#fff6a0');
      return;
    }
    const ctxAntes = ctx; ctx = c;
    try { pintarObjeto(sprite, sx, sy, brillo, faseLidar); } finally { ctx = ctxAntes; }
  }
  const OBJETOS_SPRITE = ['tornillo', 'lidar', 'modulo', 'tarjeta'];
  function pintarObjeto(sprite, sx, sy, brillo, faseLidar) {
    if (sprite === 'tornillo') {
      r(ctx, sx + 6, sy + 7, 4, 2, '#9aa0aa'); r(ctx, sx + 7, sy + 9, 2, 4, '#c8c8d0');
    } else if (sprite === 'lidar') {                 // cabezal giratorio sobre su base
      r(ctx, sx + 3, sy + 10, 10, 4, '#3a3a44'); r(ctx, sx + 5, sy + 4, 6, 7, '#22222a');
      r(ctx, sx + 5 + [0, 2, 4, 2][faseLidar], sy + 6, 2, 2, '#5fd0f0');
      if (brillo) r(ctx, sx + 6, sy + 3, 4, 1, '#e53935');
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
    if (propio(ctx, `bici/${dir}`, x, y)) return;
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
    if (propio(ctx, `casilla/${ch}`, sx, sy)) return;
    switch (ch) {
      case '2': {                     // tierra del subsuelo, con hilos de micelio viejo
        r(ctx, sx, sy, 16, 16, '#2a2018');
        const h = hash(x, y);
        r(ctx, sx + (h & 15), sy + ((h >>> 4) & 15), 1, 1, '#3a2c20'); r(ctx, sx + ((h >>> 8) & 15), sy + ((h >>> 12) & 15), 2, 1, '#3a2c20');
        if (h % 5 === 0) r(ctx, sx + ((h >>> 16) & 11), sy + ((h >>> 20) & 13), 4, 1, '#4a463a');
        break;
      }
      case '3': {
        r(ctx, sx, sy, 16, 16, '#141016');
        const h = hash(x, y);
        r(ctx, sx + (h & 7), sy + ((h >>> 3) & 7), 6, 5, '#1f1a22');
        break;
      }
      case '4': dibujarTele(x, y, sx, sy); break;
      case '5':                       // el hueco para meditar, con un cojín
        r(ctx, sx, sy, 16, 16, '#141016'); r(ctx, sx + 1, sy + 2, 14, 13, '#2a2018');
        r(ctx, sx + 3, sy + 8, 10, 5, '#6a3fa0'); r(ctx, sx + 4, sy + 7, 8, 1, '#8a5fc0'); r(ctx, sx + 7, sy + 10, 2, 1, '#b48cff');
        break;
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
      case 'v': {                     // tele: siempre encendida, siempre la IMT
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 1, sy + 2, 14, 11, '#1d1b24'); r(ctx, sx + 6, sy + 13, 4, 2, '#1d1b24');
        const canal = Math.floor(reloj * 1.5 + x) % 3;
        r(ctx, sx + 2, sy + 3, 12, 8, ['#5fd0f0', '#e05a7a', '#f3d03b'][canal]);
        r(ctx, sx + 3, sy + 8, 10, 2, '#d8312a'); r(ctx, sx + 4, sy + 4, 3, 3, '#f2f2f2');
        break;
      }
      case 'h':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx, sy + 3, 16, 5, '#8a4a6a'); r(ctx, sx, sy + 7, 16, 7, '#7a3a5a');
        r(ctx, sx + 2, sy + 8, 12, 1, '#9a5a7a');
        break;
      case 'c':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 1, sy + 1, 14, 14, '#7a7a80'); r(ctx, sx + 2, sy + 2, 12, 12, '#b9b9a0');
        break;
      case 't':
        suelo(x, y, sx, sy, '_');
        r(ctx, sx + 4, sy + 4, 8, 3, '#8a5a30'); r(ctx, sx + 5, sy + 7, 2, 6, '#8a5a30'); r(ctx, sx + 10, sy + 9, 2, 4, '#8a5a30');
        break;
      // campamentos de WTF: sendero, hojarasca, tiendas, cantera y el poste del panel
      case 'e': {
        r(ctx, sx, sy, 16, 16, '#a88b5c');
        const h = hash(x, y);
        for (let k = 0; k < 4; k++) r(ctx, sx + ((h >>> (k * 4)) & 15), sy + ((h >>> (k * 4 + 12)) & 15), 2, 1, '#8c7148');
        break;
      }
      case 'f': {
        r(ctx, sx, sy, 16, 16, '#5b6b34');
        const h = hash(x, y);
        ['#8a6a2c', '#a5772f', '#6f7f3a', '#c08a3a'].forEach((c, k) => r(ctx, sx + ((h >>> (k * 5)) % 14), sy + ((h >>> (k * 5 + 2)) % 14), 2, 2, c));
        break;
      }
      case 'j':
        r(ctx, sx, sy, 16, 16, '#5b6b34');
        r(ctx, sx + 1, sy + 13, 14, 2, 'rgba(0,0,0,.25)');
        for (let i = 0; i < 7; i++) r(ctx, sx + 7 - i, sy + 4 + i, 2 + i * 2, 1, i % 3 === 0 ? '#2e7d32' : '#4caf3a');
        r(ctx, sx + 7, sy + 8, 2, 4, '#1b3a1d');
        break;
      case 'q': {
        r(ctx, sx, sy, 16, 16, '#9c9384');
        const h = hash(x, y);
        r(ctx, sx, sy + (h & 7), 16, 1, '#857d70');
        for (let k = 0; k < 3; k++) r(ctx, sx + ((h >>> (k * 4)) & 13), sy + ((h >>> (k * 4 + 12)) & 13), 3, 2, '#b5ad9c');
        break;
      }
      case 'p':
        suelo(x, y, sx, sy, '.');
        if (tile(x, y + 1) !== 'p') r(ctx, sx + 7, sy + 8, 2, 8, '#5d3a1a');
        break;
      // puestos de análisis de campo (WTF)
      case 'i': {                     // árbol con cinta de inventario
        r(ctx, sx, sy, 16, 16, '#5b6b34');
        r(ctx, sx + 6, sy + 8, 4, 7, '#6a4a2a');
        r(ctx, sx + 6, sy + 10, 4, 2, '#ff6b2e'); r(ctx, sx + 9, sy + 11, 3, 1, '#ff6b2e');
        r(ctx, sx + 1, sy, 14, 10, '#2f5a2a'); r(ctx, sx + 3, sy + 1, 6, 4, '#4a7a3a');
        break;
      }
      case 's':                       // observatorio de aves: caseta de madera con ventanuco
        r(ctx, sx, sy, 16, 16, '#5b6b34');
        r(ctx, sx + 1, sy + 3, 14, 12, '#8a5a30'); r(ctx, sx + 1, sy + 2, 14, 2, '#6a4020');
        for (let i = 0; i < 3; i++) r(ctx, sx + 1, sy + 6 + i * 3, 14, 1, '#734a26');
        r(ctx, sx + 4, sy + 6, 8, 2, '#1d1b24');
        break;
      case 'U':                       // hospital de fauna de WTF: casita blanca con la cruz verde y una huella
        r(ctx, sx, sy, 16, 16, '#5b6b34');
        r(ctx, sx + 1, sy + 4, 14, 11, '#eef0e6'); r(ctx, sx, sy + 2, 16, 3, '#2e7d32');
        r(ctx, sx + 6, sy + 6, 4, 8, '#2e7d32'); r(ctx, sx + 4, sy + 8, 8, 4, '#2e7d32');
        r(ctx, sx + 7, sy + 9, 2, 2, '#eef0e6');
        break;
      case 'x': {                     // contenedores: amarillo, azul, verde (iglú) y gris del punto limpio
        r(ctx, sx, sy, 16, 16, '#5b6b34');
        [['#f3c53b', 0], ['#2f6fd8', 4], ['#2e8b57', 8], ['#7a7a86', 12]].forEach(([col, dx]) => { r(ctx, sx + dx, sy + 5, 4, 10, '#14121a'); r(ctx, sx + dx + 1, sy + 6, 2, 8, col); });
        break;
      }
      case 'b':                       // recepción de WTF: caseta de madera con el panda
        r(ctx, sx, sy, 16, 16, '#5b6b34');
        r(ctx, sx + 1, sy + 4, 14, 11, '#a8743a'); r(ctx, sx, sy + 2, 16, 3, '#4caf3a');
        r(ctx, sx + 5, sy + 7, 6, 5, '#f2f2f2'); r(ctx, sx + 5, sy + 7, 2, 2, '#14121a'); r(ctx, sx + 9, sy + 7, 2, 2, '#14121a');
        r(ctx, sx + 7, sy + 10, 2, 1, '#14121a');
        break;
      case '1':                       // taller de WTF: persiana metálica y una llave inglesa
        r(ctx, sx, sy, 16, 16, '#5b6b34');
        r(ctx, sx + 1, sy + 3, 14, 12, '#8a8d96');
        for (let i = 0; i < 5; i++) r(ctx, sx + 2, sy + 5 + i * 2, 12, 1, '#6a6d76');
        r(ctx, sx + 5, sy + 1, 6, 2, '#e8c547');
        break;
      case 'd': {                     // pasarela sobre el arroyo
        const t = Math.floor(reloj * 2 + x) % 4;
        r(ctx, sx, sy, 16, 16, '#3d78b8'); r(ctx, sx + t * 4, sy + 12, 3, 1, '#8fc0ee');
        r(ctx, sx + 3, sy, 10, 13, '#a8743a');
        for (let i = 0; i < 4; i++) r(ctx, sx + 3, sy + 2 + i * 3, 10, 1, '#7a5228');
        break;
      }
      case 'g': {                     // grupo electrógeno: carcasa grande que vibra
        suelo(x, y, sx, sy, '_');
        const vib = Math.floor(reloj * 30) % 2;
        const izq = tile(x - 1, y) !== 'g', der = tile(x + 1, y) !== 'g', arr = tile(x, y - 1) !== 'g', aba = tile(x, y + 1) !== 'g';
        const x0 = sx + (izq ? 1 : 0), y0 = sy + (arr ? 1 : 0) + vib, w = 16 - (izq ? 1 : 0) - (der ? 1 : 0), h = 16 - (arr ? 1 : 0) - (aba ? 2 : 0);
        r(ctx, x0, y0, w, h, '#3d5a3a');
        if (arr) r(ctx, x0, y0, w, 2, '#557a50');
        if (aba) r(ctx, x0, y0 + h - 2, w, 2, '#ffcc00');
        for (let i = 3; i < h - 3; i += 3) r(ctx, x0 + 2, y0 + i, w - 4, 1, '#2a3f28');
        if (arr && izq) { r(ctx, sx + 3, sy - 2 + vib, 4, 5, '#6a6860'); if (Math.floor(reloj * 3) % 2) r(ctx, sx + 4, sy - 5, 3, 3, 'rgba(60,58,62,.6)'); }
        if (arr && der) { r(ctx, sx + 8, sy + 5 + vib, 5, 3, '#14121a'); r(ctx, sx + 9, sy + 6 + vib, 1, 1, Math.floor(reloj * 2) % 2 ? '#7bd66b' : '#2e6b2e'); }
        break;
      }
      default:
        r(ctx, sx, sy, 16, 16, '#000');
    }
  }

  // nucleo/personas.js: el mismo dibujo en la vista 2D y en la 3D
  function dibujarPersona(c, a, x, y, dir, fase, sombra) { window.CaravanPersonas.dibujar(c, a, x, y, dir, fase, sombra, reloj); }

  function dibujarConejo(c, x, y, dir, fase, sombra, mutante = false) {
    x = Math.round(x); y = Math.round(y) - (fase ? 1 : 0);
    const izq = dir === 'izquierda';
    const f = (dx, w) => (izq ? 16 - dx - w : dx);
    if (sombra) r(c, x + 3, y + 14 + (fase ? 1 : 0), 10, 2, 'rgba(0,0,0,.25)');
    if (propio(c, `conejo${mutante ? '-mutante' : ''}/${izq ? 'izquierda' : 'derecha'}/${fase ? 1 : 0}`, x, y)) {
      if (mutante) hilos(c, x, y - 1, x + y);
      return;
    }
    const pelo = mutante ? '#e8ecd8' : '#f4f4f4';
    r(c, x + f(3, 8), y + 9, 8, 5, pelo);
    r(c, x + f(9, 5), y + 6, 5, 5, pelo);
    r(c, x + f(10, 1), y + 2, 1, 4, pelo); r(c, x + f(12, 1), y + 3, 1, 3, pelo);
    r(c, x + f(12, 1), y + 8, 1, 1, mutante ? '#39ff14' : '#e05a7a');
    if (mutante) { r(c, x + f(5, 3), y + 10, 3, 2, '#b8d88a'); if (!quieto()) hilos(c, x, y - 1, x + y); }   // micelio en las patas
    r(c, x + f(2, 2), y + 10, 2, 2, '#ffffff');
  }

  // El perro del tío Pedro: canela, orejas caídas y rabo que se mueve.
  function dibujarPerro(c, x, y, dir, fase, sombra) {
    x = Math.round(x); y = Math.round(y) - (fase ? 1 : 0);
    const izq = dir === 'izquierda';
    const f = (dx, w) => (izq ? 16 - dx - w : dx);
    if (sombra) r(c, x + 2, y + 14 + (fase ? 1 : 0), 12, 2, 'rgba(0,0,0,.25)');
    const pelo = '#c8843a', oscuro = '#8a5426';
    const rabo = () => r(c, x + f(1, 2), y + 6 + ((performance.now() / 120) | 0) % 2, 2, 2, pelo);
    if (propio(c, `perro/${izq ? 'izquierda' : 'derecha'}/${fase || 0}`, x, y)) { rabo(); return; }
    r(c, x + f(3, 9), y + 8, 9, 4, pelo);                                   // cuerpo
    r(c, x + f(3, 1), y + 12, 1, 2, oscuro); r(c, x + f(6, 1), y + 12 - (fase === 1 ? 1 : 0), 1, 2, oscuro);
    r(c, x + f(9, 1), y + 12 - (fase === 2 ? 1 : 0), 1, 2, oscuro); r(c, x + f(11, 1), y + 12, 1, 2, oscuro);
    r(c, x + f(10, 5), y + 4, 5, 5, pelo);                                  // cabeza
    r(c, x + f(10, 1), y + 4, 1, 4, oscuro);                                // oreja caída
    r(c, x + f(14, 1), y + 6, 1, 1, '#1d1b24');                             // hocico
    r(c, x + f(12, 1), y + 5, 1, 1, '#1d1b24');                             // ojo
    if (!quieto()) rabo();
  }

  // Coches del tráfico, vistos desde arriba (morro a la derecha): grises, negros de la IMT, reparto y patrulla.
  function crearSpriteCoche(tipo) {
    const propioCoche = SP.lienzo(`coche/${tipo}`);
    if (propioCoche) return propioCoche;
    const cv = document.createElement('canvas');
    cv.width = 24; cv.height = 14;
    const c = cv.getContext('2d');
    const color = { gris: '#8a8d96', imt: '#1d1b24', reparto: '#e8e8ef', patrulla: '#f2ead8' }[tipo];
    [[4, 0], [16, 0], [4, 12], [16, 12]].forEach(([x, y]) => r(c, x, y, 4, 2, '#111'));
    r(c, 1, 1, 22, 12, color);
    if (tipo === 'reparto') { r(c, 1, 1, 15, 12, '#f2f2f2'); r(c, 3, 6, 11, 2, '#f08a24'); r(c, 17, 2, 4, 10, '#2fb6e6'); }
    else { r(c, 15, 2, 5, 10, '#2fb6e6'); r(c, 3, 2, 3, 10, '#4a5a6a'); r(c, 7, 3, 7, 8, tipo === 'imt' ? '#2e2e36' : '#9a9da6'); }
    if (tipo === 'imt') { r(c, 7, 6, 7, 2, '#d8312a'); }
    if (tipo === 'patrulla') {                     // INABA: rombos de arlequín en el capó y en la puerta
      for (let i = 0; i < 4; i++) { r(c, 2 + i * 3, i % 2 ? 1 : 11, 2, 2, '#7b3fbf'); r(c, 2 + i * 3, i % 2 ? 11 : 1, 2, 2, '#ffcc00'); }
      r(c, 16, 6, 4, 2, '#7b3fbf');
    }
    r(c, 23, 2, 1, 3, '#fff6a0'); r(c, 23, 9, 1, 3, '#fff6a0');
    return cv;
  }

  function dibujarCoche(c, x, y) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y) + 2); ctx.rotate(angCoche(c));
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-11, -6, 22, 12);
    ctx.restore();
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(angCoche(c));
    ctx.drawImage(spritesCoche[c.tipo], -12, -7);
    if (c.tipo === 'patrulla') {                     // sirena: rojo y azul
      const t = Math.floor(reloj * 6) % 2;
      ctx.fillStyle = t ? '#e53935' : '#2f8fd8'; ctx.fillRect(-1, -5, 3, 5);
      ctx.fillStyle = t ? '#2f8fd8' : '#e53935'; ctx.fillRect(-1, 0, 3, 5);
    }
    ctx.restore();
    if (c.bocina > 1.6) {
      r(ctx, Math.round(x) - 3, Math.round(y) - 16, 7, 8, '#ffd54a');
      ctx.fillStyle = '#14121a'; ctx.font = 'bold 7px monospace'; ctx.textAlign = 'center';
      ctx.fillText('!', Math.round(x) + 0.5, Math.round(y) - 10); ctx.textAlign = 'start';
    }
  }

  // Tocarlos dando la vuelta a la furgo con la palanca: estela, carrera y la barra girando.
  function dibujarPalanca(cx, cy) {
    const P = palanca, dir = P.dir ?? 0;
    const d4 = Math.abs(Math.cos(dir)) > Math.abs(Math.sin(dir)) ? (Math.cos(dir) > 0 ? 'derecha' : 'izquierda') : (Math.sin(dir) > 0 ? 'abajo' : 'arriba');
    P.rastro.slice(1).forEach((q, i) => {
      ctx.globalAlpha = 0.28 - i * 0.05;
      dibujarPersona(ctx, D.prota, q.x - 8 - cx, q.y - 12 - cy, d4, 1 + (i % 2), false);
    });
    ctx.globalAlpha = 1;
    dibujarPersona(ctx, D.prota, P.pos.x - 8 - cx, P.pos.y - 12 - cy, d4, 1 + (Math.floor(reloj * 18) % 2), true);
    ctx.save();                                     // la palanca: barra gris con la uña roja, girando
    ctx.translate(Math.round(P.pos.x - cx + 4), Math.round(P.pos.y - cy - 2)); ctx.rotate(reloj * 22);
    ctx.fillStyle = '#9aa0aa'; ctx.fillRect(-1, -1, 11, 2);
    ctx.fillStyle = '#c62828'; ctx.fillRect(9, -2, 3, 2); ctx.fillRect(-2, 0, 2, 2);
    ctx.restore();
  }

  // Ambulancia chunga: furgoneta blanca con óxido, la raya roja desteñida y una sirena que no gira.
  function dibujarAmbulancia(x, y) {
    x = Math.round(x); y = Math.round(y);
    const sirena = () => r(ctx, x - 1, y - 10, 4, 2, Math.floor(reloj * 2) % 2 ? '#3a6ad8' : '#6a6a7a');
    if (propio(ctx, 'ambulancia', x, y)) { sirena(); return; }
    r(ctx, x - 15, y + 6, 30, 3, 'rgba(0,0,0,.25)');
    r(ctx, x - 15, y - 8, 30, 15, '#d9d6cc'); r(ctx, x + 8, y - 6, 7, 11, '#a9c8d8');
    r(ctx, x - 15, y - 1, 23, 3, '#b8574e'); r(ctx, x - 6, y - 7, 2, 5, '#c43a3a'); r(ctx, x - 8, y - 5, 6, 2, '#c43a3a');
    r(ctx, x - 13, y + 3, 4, 2, '#8a5a30'); r(ctx, x + 2, y - 8, 3, 2, '#8a5a30'); r(ctx, x - 2, y + 4, 2, 1, '#8a5a30');
    r(ctx, x - 11, y + 7, 5, 3, '#1d1b24'); r(ctx, x + 6, y + 7, 5, 3, '#1d1b24');
    if (!quieto()) sirena();
  }

  // Dron de la sanidad privada: blanco, con cruz verde y foco.
  function cuerpoDronSalud(c, x, hy) {
    r(c, x - 7, hy, 14, 6, '#f2f4f6'); r(c, x - 1, hy + 1, 2, 4, '#2fbf5a'); r(c, x - 2, hy + 2, 4, 2, '#2fbf5a');
  }
  function dibujarDronSalud(x, y, t) {
    x = Math.round(x); y = Math.round(y);
    ctx.fillStyle = 'rgba(120,255,160,0.18)';
    ctx.beginPath(); ctx.ellipse(x, y, 14, 9, 0, 0, Math.PI * 2); ctx.fill();
    const hy = y - 24;
    r(ctx, x - 4, y - 1, 8, 2, 'rgba(0,0,0,.25)');
    if (!propio(ctx, 'dron-salud', x, hy)) cuerpoDronSalud(ctx, x, hy);
    if (quieto()) return;
    const aspa = Math.floor(t * 22) % 2 ? 6 : 3;
    for (const ax of [-9, 9]) r(ctx, x + ax - Math.floor(aspa / 2), hy - 1, aspa, 1, '#c8ccd2');
  }

  // Bocadillo de texto (fuente de píxeles del móvil) encima de un dron, un coche o lo que sea.
  function dibujarGlobo(g, cx, cy) {
    const P = window.CaravanPantallas;
    if (!P || !P.escribir) return;
    const o = g.obj, x = Math.round(o.x - cx), y = Math.round((o.y ?? 0) - cy) - 46;
    const w = g.texto.length * 4 + 5, a = Math.min(1, (g.dura - g.t) * 3, g.t * 6);
    ctx.globalAlpha = a;
    r(ctx, x - Math.round(w / 2), y, w, 9, '#f2ead8'); r(ctx, x - 1, y + 9, 3, 2, '#f2ead8');
    ctx.strokeStyle = '#1d1b24'; ctx.lineWidth = 1; ctx.strokeRect(x - Math.round(w / 2) + 0.5, y + 0.5, w - 1, 8);
    P.escribir(ctx, g.texto, x - Math.round(w / 2) + 3, y + 2, '#7b3fbf', 1);
    ctx.globalAlpha = 1;
  }

  function dibujarDron(d, x, y, delInaba = false) {
    x = Math.round(x); y = Math.round(y);
    const pulso = 0.12 + 0.05 * Math.sin(d.t * 5), luz = delInaba ? '255,120,210' : '255,240,170';
    ctx.fillStyle = `rgba(${luz},${pulso})`;
    ctx.beginPath(); ctx.ellipse(x, y, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${luz},${pulso + 0.08})`;
    ctx.beginPath(); ctx.ellipse(x, y, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
    const hy = y - 26;                                // en el aire, con su sombra en el suelo
    r(ctx, x - 4, y - 1, 8, 2, 'rgba(0,0,0,.25)');
    if (!propio(ctx, delInaba ? 'dron-inaba' : 'dron', x, hy)) cuerpoDron(ctx, x, hy, delInaba);
    if (quieto()) return;
    const aspa = Math.floor(d.t * 20) % 2 ? 5 : 3;
    for (const [ax, ay] of [[-7, -1], [7, -1]]) r(ctx, x + ax - Math.floor(aspa / 2), hy + ay, aspa, 1, '#9aa0aa');
    if (Math.floor(d.t * 3) % 2) r(ctx, x - 1, hy + 1, 2, 2, '#e53935');
  }
  function cuerpoDron(c, x, hy, delInaba) {
    r(c, x - 5, hy, 10, 4, '#2e2e36'); r(c, x - 2, hy + 4, 4, 2, '#1d1b24');
    if (delInaba) { r(c, x - 5, hy + 2, 2, 2, '#7b3fbf'); r(c, x + 3, hy + 2, 2, 2, '#ffcc00'); }
  }

  // La furgo vista desde arriba (morro hacia la derecha), pintada una vez y girada al dibujar.
  function crearSpriteFurgo() {
    const propiaFurgo = SP.lienzo('furgo');
    if (propiaFurgo) return propiaFurgo;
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

  // `real`: tu furgo aparcada mientras conduces un coche robado (si no, lo que conduces: la furgo o el robado).
  function dibujarFurgo(x, y, ang, real = false) {
    const coche = robado && !real, d = real ? danio : danioDe();
    const [w, h] = coche ? [22, 12] : [30, 18];
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y) + 2);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(ang);
    if (coche) ctx.drawImage(spritesCoche[robado.tipo], -12, -7);
    else {
      ctx.drawImage(spriteFurgo, -16, -10);
      if (flags.has('hidrogeno')) { ctx.fillStyle = '#5fd0f0'; ctx.fillRect(-12, -2, 4, 4); }   // pegatina H₂
    }
    // abolladuras y rayones: uno más cada 10 % de golpes, siempre en el mismo sitio; muy rota, el parabrisas roto
    for (let i = 0; i < Math.floor(d / 10); i++) {
      const hx = (hash(i + 3, 7) % (w - 4)) - w / 2 + 2, hy = (hash(i + 11, 5) % (h - 4)) - h / 2 + 2;
      r(ctx, hx, hy, 2 + (i % 2), 1 + ((i >> 1) % 2), i % 3 ? 'rgba(20,18,26,.6)' : 'rgba(200,200,210,.75)');
    }
    if (d >= 80) { const px = coche ? 9 : 10; r(ctx, px, -3, 1, 2, '#f2f2f2'); r(ctx, px + 1, -1, 1, 2, '#f2f2f2'); r(ctx, px, 1, 1, 3, '#f2f2f2'); }
    ctx.restore();
  }

  function dibujarBolsa(x, y, t) {
    if (t < 3 && Math.floor(t * 6) % 2) return;     // parpadea antes de que alguien la quite
    x = Math.round(x); y = Math.round(y);
    if (propio(ctx, 'bolsa', x, y)) return;
    r(ctx, x - 4, y + 3, 9, 2, 'rgba(0,0,0,.3)');
    r(ctx, x - 4, y - 2, 8, 6, '#1d1b24'); r(ctx, x - 3, y - 4, 6, 2, '#1d1b24'); r(ctx, x - 1, y - 6, 2, 2, '#3a3844');
    r(ctx, x - 2, y - 1, 2, 1, '#4a4858');
  }

  function dibujarConductor(cx, cy) {
    const R = robo, x = R.x - 8 - cx, y = R.y - 12 - cy;
    dibujarPersona(ctx, R.aspecto, x, y, R.dir, R.fase === 'pelea' ? Math.floor(R.pie) + 1 : 0, true);
    if (R.carga > 0 && R.fase === 'pelea') {        // va a pegar: aviso rojo que parpadea
      if (Math.floor(reloj * 16) % 2) { ctx.strokeStyle = '#ff2a4a'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(x) - 1, Math.round(y) - 1, 18, 19); }
      r(ctx, Math.round(x) + 6, Math.round(y) - 9, 5, 7, '#ff2a4a');
      ctx.fillStyle = '#fff'; ctx.font = 'bold 7px monospace'; ctx.textAlign = 'center'; ctx.fillText('!', Math.round(x) + 8.5, Math.round(y) - 3); ctx.textAlign = 'start';
    }
  }

  // Textos grandes que laten (¡KO!, PALIZA…), los puntos que suben y el multiplicador de las peleas a pie.
  function textoGrande(txt, x, y, tam, color, giro = 0) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(giro);
    ctx.font = `bold ${Math.round(tam)}px monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#14121a'; ctx.fillText(txt, 2, 2);
    ctx.lineWidth = 3; ctx.strokeStyle = '#14121a'; ctx.strokeText(txt, 0, 0);
    ctx.fillStyle = color; ctx.fillText(txt, 0, 0);
    ctx.restore();
  }
  function dibujarGritos(cx, cy) {
    if (robo && robo.fase === 'paliza') {
      ctx.fillStyle = `rgba(140,0,40,${0.55 * Math.min(1, robo.t / 0.25)})`; ctx.fillRect(0, 0, W, H);
      textoGrande('PALIZA', W / 2, H / 2 - 12, 24 + Math.sin(reloj * 10) * 2, Math.floor(reloj * 8) % 2 ? '#ff3df0' : '#ffffff', Math.sin(reloj * 3) * 0.07);
      if (robo.t > 0.35) textoGrande(`${Entrada.nombre('a')}: otra vez  ·  ${Entrada.nombre('b')}: dejarlo`, W / 2, H / 2 + 14, 8, '#f2ead8');
    }
    let fila = 0;
    for (const g of gritos) {
      ctx.globalAlpha = Math.min(1, (1 - g.t / g.vida) * 3);
      if (g.grande) {
        const tam = 18 + 8 * Math.max(0, 1 - g.t * 6) + Math.sin(reloj * 14) * 1.2;
        textoGrande(g.texto, W / 2, 46 + fila * 24, tam, Math.floor(reloj * 10) % 2 ? g.color : '#ffffff', Math.sin(reloj * 5 + fila) * 0.08);
        fila += 1;
      } else textoGrande(g.texto, g.x - cx, g.y - cy - g.t * 14, 8, g.color);
    }
    ctx.globalAlpha = 1;
    if (comboPie.t > 0 && comboPie.mult > 1) textoGrande(`x${comboPie.mult}  ${comboPie.total.toLocaleString('es-ES')}`, W - 40, 14, 9, '#ffd54a');
  }

  // ------------------------------------------------------------------ catálogo de sprites (juego_sprites.py exportar)
  // Cada fotograma con su caja (w × h) y su origen (ox, oy): lo que se dibuje encima en la rejilla vuelve al mismo sitio.
  function catalogarSprites() {
    if (!SP.catalogar) return;
    SP.aspectos('conductores', CONDUCTORES.map((a, i) => [String(i), `Conductor ${i + 1}`, a]));
    SP.ko((c, a, x, y) => cuerpoKo(c, a, x, y));
    // las funciones que pintan sobre `ctx`: se les cambia el lienzo un momento
    const en = (fn) => (c, x, y) => { const antes = ctx; ctx = c; try { fn(x, y); } finally { ctx = antes; } };
    const lados = ['izquierda', 'derecha'];
    const marco = (clave, etiqueta, w, h, ox, oy, pintar) => ({ clave, etiqueta, w, h, ox, oy, pintar });
    SP.catalogar('animales', [
      { id: 'conejo', nombre: 'Conejo', marcos: lados.flatMap((d) => [0, 1].map((f) => marco(`conejo/${d}/${f}`, `${d.slice(0, 3)} ${f}`, 16, 16, 0, 0, (c, x, y) => dibujarConejo(c, x, y, d, f, false, false)))) },
      { id: 'conejo-mutante', nombre: 'Conejo mutante', marcos: lados.flatMap((d) => [0, 1].map((f) => marco(`conejo-mutante/${d}/${f}`, `${d.slice(0, 3)} ${f}`, 16, 16, 0, 0, (c, x, y) => dibujarConejo(c, x, y, d, f, false, true)))) },
      { id: 'perro', nombre: 'Perro del tío Pedro (el rabo lo mueve el juego)', marcos: lados.flatMap((d) => [0, 1, 2].map((f) => marco(`perro/${d}/${f}`, `${d.slice(0, 3)} ${f}`, 16, 16, 0, 0, (c, x, y) => dibujarPerro(c, x, y, d, f, false)))) },
    ]);
    SP.catalogar('vehiculos', [
      { id: 'furgo', nombre: 'La furgo (vista desde arriba, morro a la derecha)', marcos: [marco('furgo', 'furgo', 32, 20, 0, 0, (c) => c.drawImage(crearSpriteFurgo(), 0, 0))] },
      { id: 'coches', nombre: 'Coches (morro a la derecha)', marcos: ['gris', 'imt', 'reparto', 'patrulla'].map((t) => marco(`coche/${t}`, t, 24, 14, 0, 0, (c) => c.drawImage(crearSpriteCoche(t), 0, 0))) },
      { id: 'bici', nombre: 'Bici', marcos: ['abajo', 'izquierda', 'derecha', 'arriba'].map((d) => marco(`bici/${d}`, d, 16, 18, 0, 0, en((x, y) => dibujarBici(x, y, d)))) },
      { id: 'ambulancia', nombre: 'Ambulancia chunga (la sirena la pone el juego)', marcos: [marco('ambulancia', 'ambulancia', 30, 21, 15, 10, en((x, y) => dibujarAmbulancia(x, y)))] },
      { id: 'drones', nombre: 'Drones (solo el cuerpo: aspas y luz las pone el juego)', marcos: [
        marco('dron', 'vigilancia', 10, 6, 5, 0, (c, x, y) => cuerpoDron(c, x, y, false)),
        marco('dron-inaba', 'INABA', 10, 6, 5, 0, (c, x, y) => cuerpoDron(c, x, y, true)),
        marco('dron-salud', 'salud privada', 14, 6, 7, 0, (c, x, y) => cuerpoDronSalud(c, x, y)),
      ] },
      { id: 'bolsa', nombre: 'Bolsa de basura (en el suelo)', marcos: [marco('bolsa', 'bolsa', 10, 11, 4, 6, en((x, y) => dibujarBolsa(x, y, 10)))] },
    ]);
    SP.catalogar('objetos', [
      { id: 'objetos', nombre: 'Objetos (el destello lo pone el juego)', marcos: [
        ...['tornillo', 'modulo', 'tarjeta'].map((o) => marco(`objeto/${o}`, o, 16, 16, 0, 0, (c, x, y) => dibujarObjeto(o, x, y, c))),
        ...[0, 1, 2, 3].map((f) => marco(`objeto/lidar/${f}`, `lidar ${f}`, 16, 16, 0, 0, (c, x, y) => { const rel = reloj; reloj = f / 8 + 0.01; try { dibujarObjeto('lidar', x, y, c); } finally { reloj = rel; } })),
      ] },
    ]);
    // Casillas: todas las de la leyenda y las que salen en algún mapa. Se pintan en un mapa de 3 × 3 de la misma
    // casilla, para que las que miran a sus vecinas (carreteras, río, barandillas) salgan enteras.
    const chars = new Set([...Object.keys(D.tiles || {})]);
    for (const m of Object.values(D.mapas || {})) for (const fila of m.filas || []) for (const ch of fila) chars.add(ch);
    chars.delete(' ');
    const casilla = (ch) => (c, x, y) => {
      const antes = { ctx, mapa, mapaId, cambios };
      ctx = c; mapa = { filas: [ch.repeat(3), ch.repeat(3), ch.repeat(3)] }; mapaId = '__sprites'; cambios = {};
      pisado.__sprites = {};
      try { dibujarTile(ch, 1, 1, x, y); } finally { ({ ctx, mapa, mapaId, cambios } = antes); delete pisado.__sprites; }
    };
    // las del mapa de España las pinta viaje.js: aquí caerían en el negro por defecto y no se exportan
    const prueba = document.createElement('canvas'); prueba.width = 16; prueba.height = 21;
    const pc = prueba.getContext('2d');
    for (const ch of [...chars]) {
      pc.clearRect(0, 0, 16, 21);
      try { casilla(ch)(pc, 0, 5); } catch (e) { chars.delete(ch); continue; }
      const px = pc.getImageData(0, 5, 16, 16).data;
      let negro = true;
      for (let i = 0; i < px.length && negro; i += 4) negro = px[i] === 0 && px[i + 1] === 0 && px[i + 2] === 0 && px[i + 3] === 255;
      if (negro) chars.delete(ch);
    }
    SP.catalogar('casillas', [...chars].sort().map((ch) => ({
      id: `casilla-${ch}`, nombre: `«${ch}» ${(D.tiles || {})[ch] || ''}`.trim(),
      marcos: [marco(`casilla/${ch}`, '16 × 16 (+5 arriba)', 16, 21, 0, 5, casilla(ch))],
    })));
  }
  catalogarSprites();
  // Cuando llegan los sprites propios, la furgo y los coches (que se pintan una vez) se vuelven a crear.
  window.addEventListener('caravan-sprites', () => { spritesCoche = null; if (spriteFurgo) spriteFurgo = crearSpriteFurgo(); });

  // Solo en local: estado y atajos para las pruebas automáticas. En la web publicada no existe.
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    window.__caravan = {
      estado: () => ({ mapa: mapaId, modo, bici: enBici, dialogo: !!dialogo, escena: escena && escena.tipo, escenaInfo: escena && escena.info ? escena.info() : null,
        jugador: { x: jugador.x, y: jugador.y, dir: jugador.dir },
        furgo: { mapa: furgo.mapa, x: Math.round(furgo.x), y: Math.round(furgo.y), ang: +furgo.ang.toFixed(2), v: Math.round(furgo.v) },
        flags: [...flags], huella: Math.round(huella), lanzables: inventario.lanzables, conejos: conejosVivos[mapaId],
        coches: coches.filter((c) => !c.oculto).map((c) => ({ x: Math.round(c.x), y: Math.round(c.y), v: Math.round(c.v), tipo: c.tipo })),
        marcas: (marcas[mapaId] || []).length, temblor: +temblor.toFixed(2), radio: radioIdx, drones: drones.length,
        vigilantes: npcs.filter((n) => n.vigila).map((n) => ({ id: n.id, x: n.x, y: n.y, estado: n.estado, ko: !!n.ko, sospecha: +n.sospecha.toFixed(2) })) }),
      ir: (id, x, y, dir = 'abajo') => { modo = 'pie'; cargar(id, { x, y, dir }); },
      furgoA: (id, x, y, ang = 0) => { Object.assign(furgo, { mapa: id, x, y, ang, v: 0 }); },
      // mover al jugador dentro del mismo mapa (sin recargarlo, el tráfico sigue) y poner dinero
      poner: (x, y, dir = 'abajo') => { modo = 'pie'; Object.assign(jugador, { x, y, px: x * T, py: y * T, dir, paso: null }); },
      dinero: (n) => { dinero = n; actualizarHud(); },
      flags: (lista) => ganar(lista),
      quitar: (lista) => perder(lista),
      huella: (n) => { huella = n; actualizarHud(); },
      lanzables: (n) => { inventario.lanzables = n; actualizarHud(); },
      escena: (tipo, op) => abrirEscena(tipo, op, (res) => { window.__caravan.ultimo = res; }),
      conducir: () => { if (furgoAqui()) { modo = 'furgo'; } },
      guardar: () => guardarPartida(),
      musica: () => window.CaravanMusica && window.CaravanMusica.sonando,
      dirDe: (id) => (npcs.find((n) => n.id === id) || {}).dir,
      // recados, hartómetro, perro, botón «Q quitar» y dormir
      recados: () => ({ ...window.CaravanRecados.guardar(), perro: perro && { x: perro.x, y: perro.y }, encargo: $('encargo').textContent,
        quitar: !$('quitar').hidden, dinero, npcs: npcs.map((n) => n.id) }),
      dormir: () => dormir(),
      pasar: (min) => window.CaravanCielo && window.CaravanCielo.pasar(min),
      // golpes, bolsas, robo y coche robado
      danio: (n) => { if (n !== undefined) { if (robado) robado.danio = n; else danio = n; actualizarHud(); } return danioDe(); },
      golpe: (v) => impacto(v),
      bolsas: (n) => { inventario.bolsas = n; actualizarHud(); },
      bolsaEn: (x, y) => { (bolsasSuelo[mapaId] = bolsasSuelo[mapaId] || []).push({ x, y, t: VIDA_BOLSA }); },
      robo: () => ({ robo: robo && { fase: robo.fase, huye: robo.huye, carga: robo.carga, x: Math.round(robo.x), y: Math.round(robo.y), intentos: robo.intentos },
        robado: robado && { tipo: robado.tipo, danio: robado.danio, furgo: { mapa: robado.furgo.mapa, x: Math.round(robado.furgo.x), y: Math.round(robado.furgo.y) } },
        bolsas: inventario.bolsas, suelo: (bolsasSuelo[mapaId] || []).length, combo: { ...comboPie }, gritos: gritos.map((g) => g.texto) }),
      micelio: (seg) => { if (seg !== undefined) { micelioPies = seg; actualizarHud(); } return { pies: micelioPies, rastro: rastro.length, negros, vuelta, hundiendo, conejos: conejos.map((c) => ({ x: c.x, y: c.y, molestia: c.molestia || 0 })) }; },
      rastroNegro: (n) => { for (let i = 0; i < n; i++) rastro.push({ x: jugador.x + (i % 7) - 3, y: jugador.y + Math.floor(i / 7) - 3, t: D.micelio.verde + 1, h: i }); },
      sonarCon: (q) => window.CaravanRecados.dormir(recadosAPI, false, q),
      cochesCerca: () => cochesRobables().map((c) => ({ x: Math.round(c.x), y: Math.round(c.y), v: Math.round(c.v), porBolsa: !!c.porBolsa, tipo: c.tipo, ang: +(c.ang ?? angCoche(c)).toFixed(2), robando: !!c.robando })),
      // Hitos de prueba: la partida tal cual está guardada, y cargar otra (null = desde cero) recargando la página.
      partida: () => leerPartida(),
      // Rejilla de sprites para dibujar encima (juego_sprites.py exportar): PNG en data URL + el JSON de posiciones.
      sprites: (op) => { const r = SP.exportar(op); return { json: r.json, paginas: r.paginas.map((cv) => cv.toDataURL('image/png')) }; },
      cargarPartida: (p) => {
        borrando = true;           // que el guardado automático no la pise al salir
        try { if (p) localStorage.setItem(PARTIDA, JSON.stringify(p)); else localStorage.removeItem(PARTIDA); } catch (e) { /* nada */ }
        location.reload();
      },
    };
    // Panel de hitos y registro de pruebas: solo existe con el servidor local de pruebas (probar_juego.py), no al
    // probar un nivel desde Comic Stage.
    const kit = document.createElement('script');
    kit.src = '/__pruebas/pruebas.js';
    kit.onerror = () => kit.remove();
    if (!PRUEBA) document.head.appendChild(kit);
  }

  // ------------------------------------------------------------------ puerta: al final, cuando todo está declarado

  function abrir() {
    montarNiveles();
    if (window.CaravanMusica) window.CaravanMusica.desbloquear();
    $('puerta').hidden = true;
    $('juego').hidden = false;
    // partida guardada en la carretera y la carretera va en 3D: la portada desde ya, sin enseñar el 2D
    const p = PRUEBA ? null : leerPartida();
    if (p && D.mundo && p.mapa === D.mundo.id && carretera3D() && window.CaravanPortada) window.CaravanPortada.mostrar();
    prepararMundo().then(arrancar);
  }

  // El mapa abierto de España (viaje.js) se monta antes de arrancar, por si la partida guardada está en carretera.
  function prepararMundo() {
    const Comp = window.CaravanCompetencias;
    const comp = Comp ? Comp.preparar(`competencias/competencias.json?v=${window.CARAVAN_COMPETENCIAS_V || ''}`, () => flags) : Promise.resolve();
    return Promise.all([comp, prepararViaje()]);
  }

  function prepararViaje() {
    const V = window.CaravanViaje, cfg = D.mundo;
    if (!V || !cfg) return Promise.resolve();
    const url = `${cfg.archivo}?v=${window.CARAVAN_MUNDO_V || ''}`;
    const listo = V.preparar(cfg, url).then((m) => { D.mapas[cfg.id] = m; Object.assign(D.mapas, V.mapasExtra); }).catch(() => { /* sin mapa de España */ });
    return Promise.race([listo, new Promise((ok) => setTimeout(ok, 6000))]);
  }

  if (PRUEBA || guardado.get(LLAVE) === window.CARAVAN_CLAVE) abrir();
  else if (window.CaravanPortada) window.CaravanPortada.quitar(0);
  $('form-clave').addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = await huellaClave($('clave').value);
    if (h === window.CARAVAN_CLAVE) { guardado.set(LLAVE, h); abrir(); }
    else { $('clave-error').hidden = false; $('clave').select(); }
  });
})();
