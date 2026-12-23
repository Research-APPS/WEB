// CAR(A)VAN · escenas de aventura gráfica (point & click con palabras clave) y despiece de la furgo.
// Cada escena recibe (api, op, fin) del motor y devuelve { actualizar(dt), dibujar(ctx), clic(x, y) }.
(() => {
  'use strict';
  const E = (window.CaravanEscenas = window.CaravanEscenas || {});

  // Panel HTML de abajo: una línea de texto y una fila de botones que se eligen con flechas + A o tocándolos.
  function panel(api) {
    const ui = api.ui();
    ui.innerHTML = '<div class="e-texto"><b class="e-quien"></b><span class="e-linea"></span></div><div class="e-botones"></div>';
    const quienEl = ui.querySelector('.e-quien'), lineaEl = ui.querySelector('.e-linea'), caja = ui.querySelector('.e-botones');
    let cola = [], alAcabar = null, botones = [], sel = 0;

    function pintarSel() { botones.forEach((b, i) => b.classList.toggle('sel', i === sel)); }

    const p = {
      get hablando() { return cola.length > 0; },
      get seleccion() { return botones[sel] && botones[sel].dato; },
      decir(lineas, quien, despues) {
        const nombre = api.nombre(), corto = nombre.split(' ')[0];
        cola = (lineas || []).map((l) => l.replaceAll('{nombre}', nombre).replaceAll('{corto}', corto));
        alAcabar = despues || null;
        quienEl.textContent = quien ? `${quien}: ` : '';
        caja.hidden = cola.length > 0;
        if (cola.length) { lineaEl.textContent = cola[0]; ui.classList.add('hablando'); }
        else { ui.classList.remove('hablando'); if (alAcabar) { const f = alAcabar; alAcabar = null; f(); } }
      },
      avanzar() {
        if (!cola.length) return;
        cola.shift();
        if (cola.length) { lineaEl.textContent = cola[0]; return; }
        ui.classList.remove('hablando');
        caja.hidden = false;
        const f = alAcabar; alAcabar = null;
        if (f) f();
      },
      texto(t, quien = '') { quienEl.textContent = quien ? `${quien}: ` : ''; lineaEl.textContent = t; },
      // lista: [{ etiqueta, clase, dato }]; elegir(dato)
      botones(lista, elegir) {
        caja.innerHTML = '';
        botones = lista.map((o) => {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = o.etiqueta; b.className = o.clase || ''; b.dato = o.dato;
          b.addEventListener('click', (e) => { e.preventDefault(); if (!cola.length) elegir(o.dato); });
          caja.appendChild(b);
          return b;
        });
        sel = Math.min(sel, Math.max(0, botones.length - 1));
        pintarSel();
        p.elegir = elegir;
      },
      // Teclado y mando: flechas mueven la selección, A elige o avanza el texto.
      teclas() {
        const I = api.Entrada;
        if (cola.length) { if (I.pulsa('a') || I.pulsa('b')) p.avanzar(); return; }
        if (!botones.length) return;
        if (I.pulsa('izquierda') || I.pulsa('arriba')) { sel = (sel - 1 + botones.length) % botones.length; pintarSel(); }
        if (I.pulsa('derecha') || I.pulsa('abajo')) { sel = (sel + 1) % botones.length; pintarSel(); }
        if (I.pulsa('a') && p.elegir) p.elegir(botones[sel].dato);
      },
    };
    return p;
  }

  // Personaje grande: se pinta a 16 px y se escala sin suavizar.
  function retratoGrande(api, aspecto) {
    const cv = document.createElement('canvas');
    cv.width = 16; cv.height = 21;                 // 3 px de más arriba: el gorro de bufón de los arlequines
    api.persona(cv.getContext('2d'), aspecto, 0, 4, 'abajo', 0);
    return cv;
  }

  const dentro = (x, y, [rx, ry, rw, rh]) => x >= rx && y >= ry && x < rx + rw && y < ry + rh;

  // ------------------------------------------------------------------ fondos

  const FONDOS = {
    oficina(c, api, reloj) {
      const r = (x, y, w, h, col) => api.r(c, x, y, w, h, col);
      r(0, 0, 240, 176, '#d9c9a3');                       // pared
      r(0, 112, 240, 64, '#8a6a4a');                      // suelo
      for (let x = 0; x < 240; x += 20) r(x, 112, 1, 64, '#7a5a3a');
      r(70, 8, 60, 34, '#6c6f78'); r(72, 10, 56, 30, '#9fc3d6');            // ventana a la nave
      r(72, 30, 56, 10, '#8a8d96'); r(110, 14, 14, 16, '#8a3a3a');
      r(99, 10, 2, 30, '#6c6f78');
      r(20, 24, 24, 20, '#6b4a24'); r(22, 26, 20, 16, '#cfe3ee');           // foto
      r(26, 34, 4, 8, '#2e2e36'); r(34, 34, 4, 8, '#2e2e36'); r(36, 27, 4, 7, '#6c6f78');
      r(160, 10, 40, 22, '#f2f2f2'); r(162, 12, 36, 2, '#d8312a');          // calendario
      for (let i = 0; i < 12; i++) r(163 + (i % 6) * 6, 17 + Math.floor(i / 6) * 6, 4, 4, '#c8c8d0');
      r(2, 30, 18, 82, '#5a3a1c'); r(16, 70, 2, 3, '#f3c53b');              // puerta
      r(200, 62, 22, 26, '#3a3a44'); r(203, 65, 16, 8, '#2fb6e6');           // cafetera
      r(206, 78, 10, 8, '#222'); r(196, 88, 30, 24, '#6b4a24');
    },
    mesa(c, api) {                                         // la mesa va delante del encargado
      const r = (x, y, w, h, col) => api.r(c, x, y, w, h, col);
      r(50, 84, 130, 6, '#9a7040'); r(52, 90, 126, 22, '#6b4a24');
      r(86, 92, 42, 12, '#7a5230'); r(102, 97, 10, 2, '#f3c53b');           // cajón
      r(60, 60, 30, 22, '#222'); r(62, 62, 26, 16, '#3fa9f5'); r(72, 82, 6, 2, '#222');   // ordenador
      r(64, 66, 14, 2, '#f2f2f2'); r(64, 70, 18, 2, '#f2f2f2');
      r(140, 78, 24, 6, '#f2f2f2'); r(150, 74, 8, 4, '#c8c8d0');            // papeles
    },
    celda(c, api) {
      const r = (x, y, w, h, col) => api.r(c, x, y, w, h, col);
      r(0, 0, 240, 176, '#8a8d96'); r(0, 112, 240, 64, '#5a5a62');
      for (let y = 0; y < 112; y += 12) r(0, y, 240, 1, '#7a7d86');
      r(150, 20, 60, 16, '#2a5b3c'); r(156, 24, 48, 8, '#f2f2f2');          // cartel
      r(20, 70, 50, 10, '#6c6f78'); r(24, 80, 4, 32, '#6c6f78'); r(62, 80, 4, 32, '#6c6f78');   // catre
    },
    barrotes(c, api) {
      for (let x = 96; x < 240; x += 28) { api.r(c, x, 0, 4, 176, '#3a3e48'); api.r(c, x, 0, 1, 176, '#6c707a'); }
      api.r(c, 96, 60, 144, 4, '#3a3e48');
    },
  };

  // Un fondo dibujado a mano (nucleo/sprites.js) sustituye al de rectángulos. La mesa y los barrotes van delante del
  // personaje: en la rejilla son capas con transparencia.
  function fondo(nombre, c, api, reloj) {
    if (window.CaravanSprites && window.CaravanSprites.pinta(c, `fondo/${nombre}`, 0, 0)) return;
    if (FONDOS[nombre]) FONDOS[nombre](c, api, reloj);
  }
  if (window.CaravanSprites) {
    const api = { r: (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); } };
    window.CaravanSprites.catalogar('fondos', Object.keys(FONDOS).map((n) => ({
      id: `fondo-${n}`, nombre: `Fondo de aventura: ${n}${n === 'mesa' || n === 'barrotes' ? ' (va delante del personaje)' : ''}`,
      marcos: [{ clave: `fondo/${n}`, etiqueta: '240 × 176', w: 240, h: 176, ox: 0, oy: 0, pintar: (c) => FONDOS[n](c, api, 0) }],
    })));
  }

  // ------------------------------------------------------------------ aventura

  E.aventura = (api, op, fin) => {
    const def = api.D.escenas[op.id];
    const pj = def.personaje;
    const sprite = pj ? retratoGrande(api, pj.aspecto) : null;
    const p = panel(api);
    let reloj = 0, foco = null;

    const presente = () => pj && !api.cumple(pj.ausenteSi || '__nunca__');
    const primera = (lista) => (lista || []).find((o) => api.cumple(o.si));

    function aplicar(o) {
      api.ganar(o.hace);
      api.perder(o.quita);
      if (o.aprende) api.ganar(o.aprende.split(',').map((t) => `tema:${t}`).join(','));
    }

    function menu() {
      const temas = Object.entries(def.temas || {})
        .filter(([id, t]) => ((def.inicial || []).includes(id) || api.tiene(`tema:${id}`)) && api.cumple(t.si));
      const lista = temas.map(([id, t]) => ({ etiqueta: `💬 ${t.etiqueta}`, dato: { tema: id } }));
      for (const h of def.hotspots || []) if (!h.salir) lista.push({ etiqueta: `👁 ${h.nombre}`, clase: 'mirar', dato: { hotspot: h } });
      lista.push({ etiqueta: '🚪 Salir', clase: 'salir', dato: { salir: true } });
      p.botones(lista, elegir);
      p.texto(presente() ? `${pj.nombre} te mira. Elige de qué hablar, o toca algo de la escena.` : 'Elige qué mirar o toca algo de la escena.');
    }

    function elegir(dato) {
      if (dato.salir) { salir(); return; }
      if (dato.hotspot) { mirar(dato.hotspot); return; }
      const t = def.temas[dato.tema], resp = primera(t.respuestas);
      if (!resp) return;
      const quien = presente() ? pj.nombre : '';
      p.decir(resp.lineas, quien, () => {
        aplicar(resp);
        if (resp.escena) { fin({ escena: resp.escena, op: resp.op, gana: resp.gana, alGanar: resp.alGanar, alPerder: resp.alPerder }); return; }
        if (resp.sale) { fin(null); return; }
        menu();
      });
    }

    function mirar(h) {
      if (h.salir) { salir(); return; }
      const acc = primera(h.acciones);
      if (!acc) return;
      p.decir(acc.lineas, '', () => { aplicar(acc); menu(); });
    }

    function salir() {
      const s = primera(def.alSalir);
      if (!s) { fin(null); return; }
      p.decir(s.lineas, '', () => { aplicar(s); fin(null); });
    }

    const entrada = primera(def.alEntrar);
    menu();
    if (entrada) p.decir(entrada.lineas, presente() && !/^\(/.test(entrada.lineas[0]) ? pj.nombre : '', () => { aplicar(entrada); menu(); });

    return {
      actualizar(dt) { reloj += dt; p.teclas(); },
      clic(x, y) {
        if (p.hablando) { p.avanzar(); return; }
        const h = (def.hotspots || []).find((o) => dentro(x, y, o.rect));
        if (h) mirar(h);
      },
      dibujar(c) {
        fondo(def.fondo, c, api, reloj);
        if (presente()) {
          const respira = Math.floor(reloj * 1.5) % 2;
          c.imageSmoothingEnabled = false;
          c.drawImage(sprite, pj.x - 24, pj.y - 9 + respira, 48, 63);
        }
        fondo(def.fondo === 'oficina' ? 'mesa' : 'barrotes', c, api, reloj);
        const sel = p.seleccion;
        foco = sel && sel.hotspot ? sel.hotspot : null;
        if (foco && !p.hablando && Math.floor(reloj * 3) % 2) {
          const [x, y, w, h] = foco.rect;
          c.strokeStyle = '#ffd54a'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        }
      },
    };
  };

  // ------------------------------------------------------------------ despiece de la furgo

  // Huecos de la furgo vista de lado (morro a la derecha), en píxeles del lienzo.
  const HUECOS = {
    techo: { nombre: 'Techo', rect: [60, 30, 110, 16] },
    motor: { nombre: 'Motor (delante)', rect: [178, 72, 40, 28] },
    asientos: { nombre: 'Bajo los asientos', rect: [130, 72, 38, 28] },
    maletero: { nombre: 'Maletero', rect: [30, 60, 40, 40] },
    suelo: { nombre: 'Bajo el suelo', rect: [70, 108, 100, 12] },
  };

  E.despiece = (api, op, fin) => {
    // op.kit: otro módulo (p. ej. el LiDAR) con sus piezas; sin kit, el de hidrógeno de siempre
    const def = (op && op.kit && api.D.despiece.kits && api.D.despiece.kits[op.kit]) || api.D.despiece;
    const p = panel(api);
    const puestas = {};
    let pieza = null, reloj = 0, aviso = null, acabado = false;

    function menu() {
      const faltan = def.piezas.filter((x) => !puestas[x.id]);
      if (!faltan.length) {
        acabado = true;
        p.decir([def.final], '', () => fin('ok'));
        return;
      }
      if (!pieza) {
        p.texto('Despiece de la furgo. Elige una pieza del módulo y luego dónde montarla.');
        p.botones([
          ...faltan.map((x) => ({ etiqueta: `🔧 ${x.nombre}`, dato: { pieza: x } })),
          { etiqueta: '✖ Luego', clase: 'salir', dato: { salir: true } },
        ], elegir);
      } else {
        p.texto(`${pieza.nombre}: ¿dónde va? Toca un hueco de la furgo o elígelo abajo.`);
        p.botones([
          ...Object.entries(HUECOS).map(([id, h]) => ({ etiqueta: h.nombre, dato: { hueco: id } })),
          { etiqueta: '↩ Otra pieza', clase: 'salir', dato: { volver: true } },
        ], elegir);
      }
    }

    function elegir(d) {
      if (d.salir) { fin(null); return; }
      if (d.volver) { pieza = null; menu(); return; }
      if (d.pieza) { pieza = d.pieza; menu(); return; }
      if (d.hueco) montar(d.hueco);
    }

    function montar(hueco) {
      if (!pieza) return;
      if (hueco === pieza.correcta) {
        puestas[pieza.id] = hueco;
        const txt = pieza.bien; pieza = null;
        p.decir([txt], '', menu);
      } else {
        aviso = { hueco, t: 0.6 };
        p.decir([pieza.mal[hueco] || 'Ahí no encaja.'], '', menu);
      }
    }

    menu();

    return {
      actualizar(dt) { reloj += dt; if (aviso && (aviso.t -= dt) <= 0) aviso = null; p.teclas(); },
      clic(x, y) {
        if (p.hablando) { p.avanzar(); return; }
        if (!pieza || acabado) return;
        const id = Object.keys(HUECOS).find((k) => dentro(x, y, HUECOS[k].rect));
        if (id) montar(id);
      },
      dibujar(c) {
        const r = (x, y, w, h, col) => api.r(c, x, y, w, h, col);
        r(0, 0, 240, 176, '#1d2a3a');
        for (let x = 0; x < 240; x += 12) r(x, 0, 1, 176, '#24344a');
        for (let y = 0; y < 176; y += 12) r(0, y, 240, 1, '#24344a');
        // carrocería en vista lateral, con las piezas "explotadas" un poco hacia fuera
        r(26, 50, 196, 56, '#d8312a'); r(26, 50, 196, 4, '#e8483a');
        r(178, 56, 40, 18, '#2fb6e6'); r(130, 58, 40, 12, '#9fe3f7');
        ['#e43b3b', '#f08a24', '#f3d03b', '#4cb84a', '#2f8fd8', '#4b3cc0', '#a43cc0'].forEach((col, i) => r(60 + i * 14, 46, 14, 4, col));
        r(26, 56, 6, 44, '#a7adb5');
        for (const x of [52, 176]) { r(x, 100, 24, 24, '#1d1b24'); r(x + 8, 108, 8, 8, '#9aa0aa'); }
        const sel = p.seleccion;
        for (const [id, h] of Object.entries(HUECOS)) {
          const [x, y, w, hh] = h.rect;
          const lleno = Object.values(puestas).includes(id);
          const resaltado = pieza && ((sel && sel.hueco === id) || Math.floor(reloj * 2) % 2);
          c.fillStyle = lleno ? 'rgba(95,208,240,0.75)' : aviso && aviso.hueco === id ? 'rgba(229,57,53,0.7)' : resaltado ? 'rgba(255,213,74,0.35)' : 'rgba(20,18,26,0.45)';
          c.fillRect(x, y, w, hh);
          c.strokeStyle = sel && sel.hueco === id ? '#ffd54a' : '#f2ead8'; c.lineWidth = 1;
          c.setLineDash([2, 2]); c.strokeRect(x + 0.5, y + 0.5, w - 1, hh - 1); c.setLineDash([]);
          if (lleno) { r(x + 4, y + 4, w - 8, hh - 8, '#e8e8ef'); r(x + 6, y + 6, 6, Math.max(2, hh - 12), '#5fd0f0'); }
        }
        c.fillStyle = '#f2ead8'; c.font = '8px monospace';
        c.fillText(def.titulo || 'DESPIECE · FURGO', 6, 12);
        if (pieza) c.fillText(`Pieza: ${pieza.nombre}`, 6, 24);
      },
    };
  };
})();
