// CAR(A)VAN · núcleo: sprites dibujados a mano que sustituyen a los que el juego pinta por código.
//
// El juego lo pinta todo con rectángulos (personas.js, motor.js, viaje.js, aventura.js). Cada módulo da de alta aquí
// sus fotogramas (`catalogar`) para poder exportarlos en una rejilla grande (juego_sprites.py exportar), dibujarlos
// encima en Procreate y volver a traerlos (juego_sprites.py importar). Lo que se importa son solo los fotogramas que
// han cambiado: sprites/propios.png + propios.json. Al dibujar, cada módulo pregunta antes `pinta(c, clave, x, y)`;
// si no hay fotograma propio, devuelve false y se pinta como siempre (con sus animaciones).
//
// Un fotograma: caja de w × h píxeles del juego y su origen (ox, oy) = el punto de la caja que cae en el (x, y) con
// el que el juego llama a la función de dibujo. Así el dibujo nuevo queda en el mismo sitio y con el mismo tamaño.
window.CaravanSprites = (() => {
  'use strict';
  const base = (document.currentScript && document.currentScript.src) || location.href;
  const version = window.CARAVAN_SPRITES_V;            // lo pone build_site.py: '' = no hay sprites propios
  let hoja = null, marcos = {};                          // clave → [x, y, w, h, ox, oy] en propios.png
  let exportando = false;                                // al exportar no se pintan brillos ni parpadeos

  // ------------------------------------------------------------------ personas: aspecto → id estable
  const extras = [];                                     // [grupo, id, nombre, aspecto] de otros módulos
  let indice = null;
  const cache = new WeakMap();

  // Todos los aspectos de datos.js, con un id sacado de dónde están (barrio/tio-pedro, encuentros/atomico…).
  function personas() {
    const D = window.CARAVAN || {}, out = [], vistos = new Set(), porAspecto = new Set();
    const meter = (grupo, id, nombre, a) => {
      const k = JSON.stringify(a);
      if (porAspecto.has(k)) return;                     // mismo aspecto, mismo sprite
      porAspecto.add(k);
      let clave = `${grupo}/${id}`;
      for (let n = 2; vistos.has(clave); n++) clave = `${grupo}/${id}-${n}`;
      vistos.add(clave);
      out.push({ id: clave, grupo, nombre, aspecto: a });
    };
    if (D.prota) meter('prota', 'prota', (D.nombres || ['Protagonista'])[0], D.prota);
    (function andar(x, camino) {
      if (Array.isArray(x)) { x.forEach((y, i) => andar(y, camino.concat(String(i)))); return; }
      if (!x || typeof x !== 'object') return;
      if (x.aspecto && typeof x.aspecto === 'object' && x.perro !== true) {
        const ultimo = camino[camino.length - 1];
        const id = x.id || (ultimo === 'personaje' ? camino[camino.length - 2] : ultimo);
        const grupo = camino.includes('npcs') ? camino[camino.indexOf('npcs') - 1] : camino[0];
        meter(grupo, id, x.nombre || id, x.aspecto);
      }
      for (const [k, v] of Object.entries(x)) if (k !== 'aspecto' && k !== 'prota') andar(v, camino.concat(k));
    })(D, []);
    if (window.CaravanPersonas && D.agentesINABA) {
      D.agentesINABA.forEach((_, i) => { const ag = window.CaravanPersonas.agente(D, i); meter('agentesINABA', String(i), ag.nombre, ag.aspecto); });
    }
    for (const [grupo, id, nombre, a] of extras) meter(grupo, id, nombre, a);
    return out;
  }
  function idDe(a) {
    if (cache.has(a)) return cache.get(a);
    if (!indice) indice = new Map(personas().map((p) => [JSON.stringify(p.aspecto), p.id]));
    const id = indice.get(JSON.stringify(a)) || null;
    cache.set(a, id);
    return id;
  }
  // Otros módulos con personas que no están en datos.js (viaje.js: Bill, la veterinaria…; motor.js: conductores).
  function aspectos(grupo, lista) {
    for (const [id, nombre, a] of lista) extras.push([grupo, id, nombre, a]);
    indice = null;
  }

  // ------------------------------------------------------------------ pintar lo propio
  function pinta(c, clave, x, y, esc = 1) {
    const m = hoja && marcos[clave];
    if (!m) return false;
    c.drawImage(hoja, m[0], m[1], m[2], m[3], Math.round(x) - m[4] * esc, Math.round(y) - m[5] * esc, m[2] * esc, m[3] * esc);
    return true;
  }
  const tiene = (clave) => !!(hoja && marcos[clave]);
  // Un fotograma propio en su propio lienzo (para los sprites que el juego pinta una vez y luego gira: furgo, coches).
  function lienzo(clave) {
    const m = hoja && marcos[clave];
    if (!m) return null;
    const cv = document.createElement('canvas');
    cv.width = m[2]; cv.height = m[3];
    cv.getContext('2d').drawImage(hoja, m[0], m[1], m[2], m[3], 0, 0, m[2], m[3]);
    return cv;
  }
  // personas.js pregunta aquí antes de pintar: la sombra sigue siendo la del juego.
  function persona(c, a, x, y, dir, fase, sombra) {
    if (!hoja) return false;
    const id = idDe(a), clave = id && `persona/${id}/${dir}/${fase || 0}`;
    if (!clave || !marcos[clave]) return false;
    if (sombra) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(Math.round(x) + 3, Math.round(y) + 15, 10, 2); }
    return pinta(c, clave, x, y);
  }

  const listo = (version === '' ? Promise.resolve() : fetch(new URL(`../sprites/propios.json?v=${version || Date.now()}`, base))
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => new Promise((ok) => {
      if (!j || !j.marcos || !Object.keys(j.marcos).length) { ok(); return; }
      const im = new Image();
      im.onload = () => { hoja = im; marcos = j.marcos; window.dispatchEvent(new CustomEvent('caravan-sprites')); ok(); };
      im.onerror = () => ok();
      im.src = new URL(`../sprites/${j.imagen || 'propios.png'}?v=${version || Date.now()}`, base).href;
    }))
    .catch(() => { /* sin sprites propios */ }));

  // ------------------------------------------------------------------ catálogo y rejilla para exportar
  const catalogo = [];                                   // fichas: {grupo, id, nombre, marcos: [{clave, etiqueta, w, h, ox, oy, pintar}]}
  function catalogar(grupo, fichas) { for (const f of fichas) catalogo.push({ grupo, ...f }); }
  const DIRS = ['abajo', 'izquierda', 'derecha', 'arriba'];
  const NOMBRE_DIR = { abajo: 'frente', izquierda: 'izq', derecha: 'der', arriba: 'espalda' };

  // Las personas las cataloga este módulo (todas las de datos.js y las de `aspectos`), con personas.js.
  function fichasPersonas(koDe) {
    const P = window.CaravanPersonas;
    return personas().map((p) => ({
      grupo: 'personas', id: p.id, nombre: `${p.nombre} · ${p.id}`,
      marcos: [
        ...[0, 1, 2].flatMap((fase) => DIRS.map((dir) => ({
          clave: `persona/${p.id}/${dir}/${fase}`, etiqueta: `${NOMBRE_DIR[dir]} ${fase}`, w: 16, h: 21, ox: 0, oy: 4,
          pintar: (c, x, y) => P.dibujar(c, p.aspecto, x, y, dir, fase, false, 0),
        }))),
        ...(koDe ? [{ clave: `persona/${p.id}/ko`, etiqueta: 'KO', w: 16, h: 16, ox: 0, oy: 0, pintar: (c, x, y) => koDe(c, p.aspecto, x, y) }] : []),
      ],
    }));
  }
  let koPersona = null;                                  // motor.js da su función del cuerpo tumbado
  const ko = (fn) => { koPersona = fn; };

  const ORDEN = ['personas', 'animales', 'fauna', 'vehiculos', 'objetos', 'basura', 'casillas', 'fondos'];
  // Rejilla en páginas de como mucho `max` px (Procreate va bien con 4096). Cada ficha lleva su nombre encima y cada
  // fotograma su etiqueta debajo; el dibujo va a `escala` píxeles por píxel del juego, sin suavizar. El fondo del
  // fotograma es transparente: es lo único que se lee al importar.
  function exportar({ escala = 8, max = 4096 } = {}) {
    const fichas = [...fichasPersonas(koPersona), ...catalogo]
      .sort((a, b) => ORDEN.indexOf(a.grupo) - ORDEN.indexOf(b.grupo));
    const M = 24, CAB = 34, PIE = 22, HUECO = 16;
    const paginas = [], json = { version: 1, escala, marcos: {}, paginas: [] };
    let pag = null, x = M, y = M, altoFila = 0, grupo = null;
    const nueva = () => { pag = { fichas: [] }; paginas.push(pag); x = M; y = M; altoFila = 0; };
    nueva();
    for (const f of fichas) {
      const ancho = Math.max(220, f.marcos.reduce((s, m) => s + m.w * escala + HUECO, -HUECO));
      const alto = CAB + Math.max(...f.marcos.map((m) => m.h * escala)) + PIE;
      if (grupo !== null && f.grupo !== grupo) { x = M; y += altoFila + 30; altoFila = 0; }   // cada grupo empieza fila
      grupo = f.grupo;
      if (x > M && x + ancho > max - M) { x = M; y += altoFila + 20; altoFila = 0; }
      if (y + alto > max - M && pag.fichas.length) nueva();
      pag.fichas.push({ f, x, y });
      x += ancho + 40; altoFila = Math.max(altoFila, alto);
    }
    exportando = true;
    try {
      paginas.forEach((pg, n) => {
        let w = 0, h = 0;
        for (const { f, x: fx, y: fy } of pg.fichas) {
          w = Math.max(w, fx + Math.max(220, f.marcos.reduce((s, m) => s + m.w * escala + HUECO, -HUECO)) + M);
          h = Math.max(h, fy + CAB + Math.max(...f.marcos.map((m) => m.h * escala)) + PIE + M);
        }
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const c = cv.getContext('2d');
        c.fillStyle = '#e9e2d4'; c.fillRect(0, 0, w, h);
        const archivo = `pagina-${String(n + 1).padStart(2, '0')}.png`;
        json.paginas.push({ archivo, w, h });
        for (const { f, x: fx, y: fy } of pg.fichas) {
          c.fillStyle = '#231a12'; c.font = 'bold 18px system-ui, sans-serif'; c.textBaseline = 'alphabetic';
          const anchoFicha = Math.max(220, f.marcos.reduce((s, m) => s + m.w * escala + HUECO, -HUECO));
          let rotulo = f.nombre;
          while (rotulo.length > 4 && c.measureText(rotulo).width > anchoFicha) rotulo = rotulo.slice(0, -2) + '…';
          c.fillText(rotulo, fx, fy + 22);
          let mx = fx;
          for (const m of f.marcos) {
            const my = fy + CAB, W = m.w * escala, H = m.h * escala;
            c.clearRect(mx, my, W, H);                   // transparente: aquí se dibuja
            c.strokeStyle = 'rgba(35,26,18,.35)'; c.lineWidth = 1; c.strokeRect(mx - 0.5, my - 0.5, W + 1, H + 1);
            // el fotograma a tamaño real y luego ampliado sin suavizar
            const peq = document.createElement('canvas');
            peq.width = m.w; peq.height = m.h;
            const pc = peq.getContext('2d');
            try { m.pintar(pc, m.ox, m.oy); } catch (e) { console.warn('sprite', m.clave, e); }
            c.imageSmoothingEnabled = false;
            c.drawImage(peq, mx, my, W, H);
            c.fillStyle = '#6a5e52'; c.font = '13px system-ui, sans-serif';
            c.fillText(m.etiqueta, mx, my + H + 16);
            json.marcos[m.clave] = { pagina: n, x: mx, y: my, w: m.w, h: m.h, ox: m.ox, oy: m.oy, ficha: f.nombre, grupo: f.grupo, etiqueta: m.etiqueta };
            mx += W + HUECO;
          }
        }
        pg.canvas = cv;
      });
    } finally { exportando = false; }
    return { json, paginas: paginas.map((p) => p.canvas) };
  }

  return {
    pinta, tiene, lienzo, persona, aspectos, catalogar, ko, exportar, listo, personas, idDe,
    get exportando() { return exportando; },
    get propios() { return Object.keys(marcos).length; },
  };
})();
