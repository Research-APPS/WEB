// CAR(A)VAN · panel de hitos y registro de pruebas. Solo en local, servido por probar_juego.py (nunca va a docs/).
// Un hito carga una partida preparada (la tuya se guarda aparte y puedes volver a ella). Cada comprobación se marca
// como ✓ va, ✗ falla o · sin probar, con una nota; el registro se guarda en juego_src/caravan/pruebas/registro.json.
(() => {
  'use strict';
  const J = window.__caravan;
  if (!J || document.querySelector('.pruebas')) return;

  const REAL = 'caravan-partida-real';        // tu partida de verdad mientras juegas hitos
  const ACTIVO = 'caravan-hito-activo';       // qué hito está cargado (y si toca abrir su escena)
  const D = window.CARAVAN;
  let registro = { comprobaciones: {}, historial: [] }, abierto = null;

  const css = document.createElement('style');
  css.textContent = `
.pruebas-boton { position: fixed; right: max(6px, env(safe-area-inset-right)); top: max(6px, env(safe-area-inset-top));
  z-index: 30; font: 12px ui-monospace, Menlo, monospace; padding: 3px 9px; color: #14121a; background: #9be37d;
  border: 0; border-radius: 4px; cursor: pointer; opacity: .85; }
.pruebas { position: fixed; inset: 0 0 0 auto; width: min(430px, 100vw); z-index: 31; overflow-y: auto;
  background: #14121af5; color: #f2ead8; font: 13px/1.4 ui-monospace, Menlo, monospace; padding: 10px 12px 40px;
  border-left: 2px solid #9be37d; -webkit-user-select: text; user-select: text; touch-action: pan-y; }
.pruebas h2 { margin: 0 0 6px; font-size: 15px; color: #9be37d; display: flex; justify-content: space-between; gap: 8px; }
.pruebas button { font: inherit; cursor: pointer; border-radius: 4px; border: 1px solid #f2ead855; background: #2c2836; color: #f2ead8; padding: 2px 8px; }
.pruebas .barra { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 10px; }
.pruebas .hito { border: 1px solid #3a3a4a; border-radius: 6px; margin: 6px 0; }
.pruebas .hito.activo { border-color: #ffd54a; }
.pruebas .cab { display: flex; align-items: center; gap: 8px; padding: 6px 8px; cursor: pointer; }
.pruebas .cab b { flex: 1; font-weight: 600; }
.pruebas .cuenta { font-size: 11px; white-space: nowrap; }
.pruebas .ok { color: #9be37d; } .pruebas .ko { color: #ff7a6b; } .pruebas .pend { color: #8a8698; }
.pruebas .cuerpo { padding: 0 8px 8px; }
.pruebas .parte { opacity: .65; font-size: 11px; margin-bottom: 6px; }
.pruebas .cargar { background: #ffd54a; color: #14121a; border-color: #ffd54a; font-weight: 700; margin-bottom: 6px; }
.pruebas .item { display: grid; grid-template-columns: auto 1fr; gap: 2px 8px; padding: 5px 0; border-top: 1px dashed #3a3a4a; }
.pruebas .marcas { display: flex; gap: 3px; }
.pruebas .marcas button { padding: 0 6px; opacity: .45; }
.pruebas .marcas button.sel { opacity: 1; border-color: #ffd54a; }
.pruebas .nota { grid-column: 2; font: inherit; font-size: 12px; background: #221f2b; color: #f2ead8; border: 1px solid #3a3a4a;
  border-radius: 4px; padding: 2px 6px; width: 100%; }
.pruebas .cuando { grid-column: 2; font-size: 10px; opacity: .55; }
.pruebas .aviso { color: #ff7a6b; margin: 6px 0; }`;
  document.head.appendChild(css);

  const boton = document.createElement('button');
  boton.className = 'pruebas-boton';
  boton.textContent = '🧪 Hitos';
  document.body.appendChild(boton);
  const panel = document.createElement('aside');
  panel.className = 'pruebas';
  panel.hidden = true;
  document.body.appendChild(panel);

  // Que escribir una nota no mueva al personaje ni dispare botones del juego.
  ['keydown', 'keyup'].forEach((ev) => panel.addEventListener(ev, (e) => e.stopPropagation()));
  boton.addEventListener('click', () => { panel.hidden = !panel.hidden; boton.blur(); if (!panel.hidden) pintar(); });

  const activo = () => { try { return JSON.parse(localStorage.getItem(ACTIVO) || 'null'); } catch (e) { return null; } };
  const clave = (h, c) => `${h}/${c}`;
  const fecha = (iso) => new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const el = (tag, props = {}, ...hijos) => { const n = Object.assign(document.createElement(tag), props); n.append(...hijos); return n; };

  async function leerRegistro() {
    try { const r = await fetch('/__pruebas/registro', { cache: 'no-store' }); if (r.ok) registro = await r.json(); }
    catch (e) { /* sin servidor de pruebas */ }
  }

  async function marcar(hito, c, estado, nota) {
    const cuerpo = { hito: hito.id, comprobacion: c[0], texto: c[1], titulo: hito.titulo, estado, nota };
    try {
      const r = await fetch('/__pruebas/registro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
      if (r.ok) registro = await r.json();
      else throw new Error(r.status);
    } catch (e) { alert('No se ha podido guardar en el registro. ¿Está en marcha probar_juego.py?'); }
    pintar();
  }

  const todos = () => [...window.CaravanHitos, ...(window.CaravanHitosDinamicos ? window.CaravanHitosDinamicos() : [])];

  // Completa una partida a medias con lo que tendría una partida nueva.
  function partidaDe(h) {
    if (!h.partida) return null;
    const p = h.partida, actual = J.partida();
    return {
      v: 1, nombre: (actual && actual.nombre) || D.nombres[0], mapa: p.mapa, modo: p.modo || 'pie', bici: !!p.bici,
      jugador: { dir: 'abajo', ...p.jugador }, furgo: { ...D.furgoInicio, ...(p.furgo || {}) },
      flags: (p.flags || '').split(',').filter(Boolean), huella: p.huella || 0, contaminado: 0,
      lanzables: p.lanzables || 0, pisado: {}, sueltos: {}, conejos: {}, radio: 0, competencias: p.competencias,
      reloj: p.reloj, movil: p.movil, dinero: p.dinero, viaje: p.viaje, recados: p.recados, danio: p.danio, bolsas: p.bolsas,
    };
  }

  function cargarHito(h) {
    if (!localStorage.getItem(REAL) && !activo()) {         // guarda tu partida antes del primer hito
      const tuya = J.partida();
      localStorage.setItem(REAL, JSON.stringify(tuya || 'nueva'));
    }
    localStorage.setItem(ACTIVO, JSON.stringify({ id: h.id, escena: !!h.escena }));
    sessionStorage.setItem(ACTIVO, JSON.stringify({ id: h.id, escena: !!h.escena }));
    J.cargarPartida(partidaDe(h));
  }

  function volver() {
    const real = JSON.parse(localStorage.getItem(REAL) || 'null');
    localStorage.removeItem(REAL); localStorage.removeItem(ACTIVO); sessionStorage.removeItem(ACTIVO);
    J.cargarPartida(real && real !== 'nueva' ? real : null);
  }

  function cuenta(h) {
    const n = { ok: 0, falla: 0, pend: 0 };
    for (const c of h.comprobar) {
      const r = registro.comprobaciones[clave(h.id, c[0])];
      n[r && r.estado !== 'pendiente' ? r.estado : 'pend'] += 1;
    }
    return n;
  }

  function pintar() {
    const act = activo();
    const total = todos().reduce((t, h) => { const n = cuenta(h); return { ok: t.ok + n.ok, falla: t.falla + n.falla, pend: t.pend + n.pend }; }, { ok: 0, falla: 0, pend: 0 });
    panel.replaceChildren(
      el('h2', {}, 'Hitos de prueba', el('button', { textContent: '✕', onclick: () => { panel.hidden = true; } })),
      el('div', { className: 'cuenta' },
        el('span', { className: 'ok', textContent: `✓ ${total.ok} van  ` }), el('span', { className: 'ko', textContent: `✗ ${total.falla} fallan  ` }),
        el('span', { className: 'pend', textContent: `· ${total.pend} sin probar` })),
      el('div', { className: 'barra' },
        localStorage.getItem(REAL) ? el('button', { textContent: '↩ Volver a mi partida', onclick: volver }) : '',
        el('button', { textContent: abierto === '*' ? 'Plegar todo' : 'Desplegar todo', onclick: () => { abierto = abierto === '*' ? null : '*'; pintar(); } })),
      registro.error ? el('p', { className: 'aviso', textContent: registro.error }) : '',
      ...todos().map((h) => {
        const n = cuenta(h), visible = abierto === '*' || abierto === h.id;
        const caja = el('div', { className: `hito${act && act.id === h.id ? ' activo' : ''}` },
          el('div', { className: 'cab', onclick: () => { abierto = abierto === h.id ? null : h.id; pintar(); } },
            el('b', { textContent: h.titulo }),
            el('span', { className: 'cuenta' }, el('span', { className: 'ok', textContent: n.ok ? `✓${n.ok} ` : '' }),
              el('span', { className: 'ko', textContent: n.falla ? `✗${n.falla} ` : '' }), el('span', { className: 'pend', textContent: n.pend ? `·${n.pend}` : '' }))));
        if (!visible) return caja;
        const cuerpo = el('div', { className: 'cuerpo' },
          el('div', { className: 'parte', textContent: h.parte }),
          el('button', { className: 'cargar', textContent: act && act.id === h.id ? '⟳ Recargar este hito' : '▶ Ir a este hito', onclick: () => cargarHito(h) }));
        for (const c of h.comprobar) {
          const r = registro.comprobaciones[clave(h.id, c[0])] || {};
          const nota = el('input', { className: 'nota', placeholder: 'nota (qué pasó, en qué móvil…)', value: r.nota || '' });
          const boton = (estado, txt) => el('button', { textContent: txt, className: (r.estado || 'pendiente') === estado ? 'sel' : '',
            title: { ok: 'Va bien', falla: 'Falla', pendiente: 'Sin probar' }[estado], onclick: () => marcar(h, c, estado, nota.value) });
          nota.addEventListener('change', () => { if (r.estado) marcar(h, c, r.estado, nota.value); });
          cuerpo.append(el('div', { className: 'item' },
            el('div', { className: 'marcas' }, boton('ok', '✓'), boton('falla', '✗'), boton('pendiente', '·')),
            el('span', { textContent: c[1] }), nota,
            r.fecha ? el('span', { className: 'cuando', textContent: `${fecha(r.fecha)}${r.version ? ` · ${r.version}` : ''}` }) : ''));
        }
        caja.append(cuerpo);
        return caja;
      }));
  }

  // Recién cargado un hito (lo dice sessionStorage): despliega su lista y abre su escena si la tiene.
  function alLlegar() {
    let recien = null;
    try { recien = JSON.parse(sessionStorage.getItem(ACTIVO) || 'null'); } catch (e) { /* nada */ }
    sessionStorage.removeItem(ACTIVO);
    if (!recien) return;
    abierto = recien.id;
    const h = todos().find((x) => x.id === recien.id);
    if (!h || !h.escena) return;
    const abrir = () => { if (document.getElementById('juego').hidden) { setTimeout(abrir, 300); return; } J.escena(h.escena.tipo, h.escena.op); };
    setTimeout(abrir, 600);
  }

  const script = document.createElement('script');
  script.src = `/__pruebas/hitos.js?t=${Date.now()}`;
  script.onload = () => { alLlegar(); leerRegistro().then(pintar); };
  document.head.appendChild(script);
})();
