// CAR(A)VAN · competencias: experiencia por acciones, reglas de desbloqueo y el mapa de constelaciones.
// Los datos los exporta AIRAM (manage.py competencias exportar): competencias/competencias.json, el mismo contrato
// que publica radiomicelio.es en /tecnologia/competencias/. Aquí no se inventa ninguna competencia: solo se leen.
//
// Cada competencia está bloqueada (le faltan requisitos), disponible (requisitos cumplidos, falta hacer algo) o
// adquirida (para siempre: el conocimiento no se pierde). Las reglas son explícitas: {"y": […]}, {"o": […]},
// {"nodo": id}, {"flag": f}, {"xp": {rama: n}}. Al adquirir una sale un aviso con el enlace a su ficha y formación.
//
// Menú: ← → entre competencias del mismo nivel (y, al pasar del borde, a la familia de al lado); ↑ ↓ de nivel;
// Q / E o los botones ◀ ▶ saltan de familia; + − o rueda o pellizco para el zoom; arrastrar para moverse;
// A / Enter abre la ficha en la web; B / Esc / C cierra.
window.CaravanCompetencias = (() => {
  'use strict';
  const FICHA = '/tecnologia/competencias/';
  const ROMANOS = ['I', 'II', 'III', 'IV', 'V'];
  const RW = 560;                       // ancho de cada familia en el cielo (unidades del mundo del menú)
  const NY = (nivel) => (5 - nivel) * 135 + 60;

  let C = null;                         // datos
  const xp = {};                        // rama → puntos
  const tiene = new Set();              // competencias adquiridas
  const cuenta = {};                    // acción → veces (para las que solo cuentan una vez por objeto)
  let flags = () => new Set();
  let pendientes = [];                  // avisos que esperan su turno
  let ui = null, abierto = false, sel = null, ramaIdx = 0;
  const cam = { x: 0, y: 0, z: 1, libre: false };

  // ------------------------------------------------------------------ datos y reglas

  async function preparar(url, leerFlags) {
    if (leerFlags) flags = leerFlags;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      C = await r.json();
      C.porId = Object.fromEntries(C.nodos.map((n) => [n.id, n]));
      for (const rama of C.ramas) xp[rama.id] = xp[rama.id] || 0;
      colocar();
    } catch (e) { C = null; }
    return !!C;
  }

  function cumple(r) {
    if (!r) return true;
    if (r.nodo) return tiene.has(r.nodo);
    if (r.flag) return flags().has(r.flag);
    if (r.xp) return Object.entries(r.xp).every(([rama, n]) => (xp[rama] || 0) >= n);
    if (r.y) return r.y.every(cumple);
    if (r.o) return r.o.some(cumple);
    return false;
  }

  function estado(n) {
    if (tiene.has(n.id)) return 'adquirida';
    return cumple(n.requiere) ? 'disponible' : 'bloqueada';
  }

  // Revisa todo hasta que no cambie nada (una competencia puede abrir la siguiente).
  function revisar() {
    if (!C) return [];
    const nuevas = [];
    let otra = true;
    while (otra) {
      otra = false;
      for (const n of C.nodos) {
        if (tiene.has(n.id) || !cumple(n.requiere) || !n.logro || !cumple(n.logro)) continue;
        tiene.add(n.id); nuevas.push(n); otra = true;
      }
    }
    for (const n of nuevas) avisar(n);
    return nuevas;
  }

  // Una acción del juego da experiencia según la tabla de AIRAM (experiencia → acción → {rama: puntos}).
  // `una`: clave para que la misma cosa (un tema de radio, un espacio natural) solo cuente la primera vez.
  // Devuelve false si esa misma cosa ya había contado (así los encargos de los sueños no se cuentan dos veces).
  function accion(id, una) {
    if (!C || !C.experiencia || !C.experiencia[id]) return undefined;
    if (una) { const k = `${id}:${una}`; if (cuenta[k]) return false; cuenta[k] = 1; }
    for (const [rama, n] of Object.entries(C.experiencia[id])) {
      if (typeof n === 'number' && rama in xp) xp[rama] += n;
    }
    revisar();
    return true;
  }

  // Experiencia extra en una rama: la que dan los personajes de los sueños al cumplir sus encargos (recados.js).
  function bonus(rama, n) {
    if (!C || !(rama in xp)) return false;
    xp[rama] += n;
    revisar();
    return true;
  }
  const nombreRama = (id) => ((C && C.ramas.find((r) => r.id === id)) || {}).nombre || id;

  const guardar = () => ({ xp: { ...xp }, tiene: [...tiene], cuenta: { ...cuenta } });
  function cargar(p) {
    if (!p) return;
    Object.assign(xp, p.xp || {});
    (p.tiene || []).forEach((id) => tiene.add(id));
    Object.assign(cuenta, p.cuenta || {});
  }

  // ------------------------------------------------------------------ aviso al conseguir una

  function avisar(n) {
    pendientes.push(n);
    if (pendientes.length === 1) siguienteAviso();
  }

  function siguienteAviso() {
    const n = pendientes[0];
    if (!n) return;
    const rama = C.ramas.find((r) => r.id === n.rama) || {};
    let caja = document.getElementById('logro');
    if (!caja) {
      caja = document.createElement('div');
      caja.id = 'logro'; caja.className = 'logro'; caja.setAttribute('role', 'status');
      (document.getElementById('pantalla') || document.body).appendChild(caja);
    }
    const formacion = n.formaciones && n.formaciones.length
      ? (n.formaciones.length > 1 ? `${n.formaciones.length} formaciones oficiales` : 'su formación oficial') : 'su ficha técnica';
    caja.style.setProperty('--c', rama.color || '#ffd54a');
    caja.innerHTML = `<span class="logro-estrella">✦</span><span class="logro-texto"><small>Competencia · ${esc(rama.letra || '')} ${ROMANOS[n.nivel - 1]}</small>`
      + `<b>${esc(n.etiqueta)}</b><a href="${FICHA}#${encodeURIComponent(n.id)}" target="_blank" rel="noopener">Ver ${formacion} ↗</a></span>`;
    caja.classList.remove('visible'); void caja.offsetWidth; caja.classList.add('visible');
    clearTimeout(siguienteAviso.t);
    siguienteAviso.t = setTimeout(() => { caja.classList.remove('visible'); pendientes.shift(); setTimeout(siguienteAviso, 400); }, 6500);
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ------------------------------------------------------------------ el cielo: posiciones fijas

  function colocar() {
    C.ramas.forEach((rama, i) => {
      for (let nivel = 1; nivel <= 5; nivel++) {
        const fila = C.nodos.filter((n) => n.rama === rama.id && n.nivel === nivel);
        const paso = Math.min(130, (RW - 90) / Math.max(1, fila.length));
        fila.forEach((n, j) => {
          // en zigzag, para que las etiquetas de dos estrellas vecinas no se pisen
          const h = semilla(n.id);
          n.cx = i * RW + RW / 2 + (j - (fila.length - 1) / 2) * paso + ((h % 9) - 4);
          n.cy = NY(nivel) + (fila.length > 2 ? (j % 2 ? 24 : -16) : 0) + (((h >> 5) % 9) - 4);
          n.lineas = partir(n.etiqueta);
        });
      }
    });
    C.estrellas = Array.from({ length: 420 }, (_, i) => {
      const h = semilla(`e${i}`);
      return { x: (h % 10000) / 10000 * C.ramas.length * RW, y: ((h >> 8) % 10000) / 10000 * 720 - 30, r: (h % 3) * 0.4 + 0.3, f: (h % 97) / 97 };
    });
  }

  // Etiqueta en una o dos líneas (corta por el espacio más cercano al centro).
  function partir(t) {
    if (t.length <= 14) return [t];
    const medio = t.length / 2;
    let mejor = -1;
    for (let i = 0; i < t.length; i++) if (t[i] === ' ' && (mejor < 0 || Math.abs(i - medio) < Math.abs(mejor - medio))) mejor = i;
    return mejor < 0 ? [t] : [t.slice(0, mejor), t.slice(mejor + 1)];
  }

  function semilla(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ------------------------------------------------------------------ menú

  function crearUI() {
    ui = document.createElement('div');
    ui.id = 'constelaciones'; ui.className = 'constelaciones'; ui.hidden = true;
    ui.innerHTML = `
      <div class="cons-cabecera">
        <button type="button" class="cons-flecha" data-ir="-1" aria-label="Familia anterior">◀</button>
        <div class="cons-titulo"><span id="cons-rama"></span><span class="cons-xp"><span id="cons-xp-barra"></span></span><small id="cons-xp"></small></div>
        <button type="button" class="cons-flecha" data-ir="1" aria-label="Familia siguiente">▶</button>
        <button type="button" class="cons-cerrar" aria-label="Cerrar">✕</button>
      </div>
      <canvas id="cons-cielo" class="cons-cielo"></canvas>
      <div class="cons-zoom"><button type="button" data-zoom="1.25" aria-label="Acercar">+</button><button type="button" data-zoom="0.8" aria-label="Alejar">−</button></div>
      <div id="cons-ficha" class="cons-ficha" aria-live="polite"></div>
      <p class="cons-ayuda">← → competencias · ↑ ↓ nivel · Q E familia · A ficha · B cerrar</p>`;
    document.body.appendChild(ui);
    ui.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => { irRama(ramaIdx + Number(b.dataset.ir)); b.blur(); }));
    ui.querySelector('.cons-cerrar').addEventListener('click', cerrar);
    ui.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => { zoom(Number(b.dataset.zoom)); b.blur(); }));
    const cielo = ui.querySelector('#cons-cielo');
    // ratón y dedos: arrastrar mueve, rueda o pellizco hace zoom (sin que el navegador haga zoom de la página)
    const dedos = new Map();
    let arrastre = null, pellizco = null;
    cielo.addEventListener('pointerdown', (e) => {
      cielo.setPointerCapture?.(e.pointerId);
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 1) arrastre = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, movido: false };
      if (dedos.size === 2) { const [a, b] = [...dedos.values()]; pellizco = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z }; arrastre = null; }
    });
    cielo.addEventListener('pointermove', (e) => {
      if (!dedos.has(e.pointerId)) return;
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pellizco && dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        cam.z = limitarZ(pellizco.z * Math.hypot(a.x - b.x, a.y - b.y) / (pellizco.d || 1)); cam.libre = true;
      } else if (arrastre) {
        const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
        if (Math.hypot(dx, dy) > 6) arrastre.movido = true;
        if (arrastre.movido) { cam.x = arrastre.cx - dx / escala(); cam.y = arrastre.cy - dy / escala(); cam.libre = true; }
      }
    });
    const soltar = (e) => {
      if (arrastre && !arrastre.movido && dedos.size === 1) tocar(e);
      dedos.delete(e.pointerId);
      if (dedos.size < 2) pellizco = null;
      if (!dedos.size) arrastre = null;
    };
    ['pointerup', 'pointercancel'].forEach((ev) => cielo.addEventListener(ev, soltar));
    cielo.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 0.89); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!abierto) return;
      if (['+', '='].includes(e.key)) { e.preventDefault(); zoom(1.25); }
      if (['-', '_'].includes(e.key)) { e.preventDefault(); zoom(0.8); }
      if (e.key === 'q' || e.key === 'Q' || e.key === 'PageUp') { e.preventDefault(); irRama(ramaIdx - 1); }
      if (e.key === 'e' || e.key === 'E' || e.key === 'PageDown') { e.preventDefault(); irRama(ramaIdx + 1); }
    });
  }

  const limitarZ = (z) => Math.max(0.35, Math.min(3, z));
  function zoom(f) { cam.z = limitarZ(cam.z * f); }
  function escala() { const cv = ui.querySelector('#cons-cielo'); return (cv.clientHeight / 720) * cam.z; }

  function tocar(e) {
    const cv = ui.querySelector('#cons-cielo'), r = cv.getBoundingClientRect(), s = escala();
    const wx = cam.x + (e.clientX - r.left - r.width / 2) / s, wy = cam.y + (e.clientY - r.top - r.height / 2) / s;
    let mejor = null;
    for (const n of C.nodos) { const d = Math.hypot(n.cx - wx, n.cy - wy); if (d < 34 / Math.min(1, s) && (!mejor || d < mejor.d)) mejor = { d, n }; }
    if (mejor) { if (sel === mejor.n) abrirFicha(); else elegir(mejor.n, false); }
  }

  function abrir() {
    if (!C) return false;
    if (!ui) crearUI();
    abierto = true; ui.hidden = false; document.body.classList.add('en-constelaciones');
    if (!sel) sel = C.nodos.find((n) => n.rama === C.ramas[ramaIdx].id && n.nivel === 1) || C.nodos[0];
    ramaIdx = C.ramas.findIndex((r) => r.id === sel.rama);
    cam.libre = false; cam.z = window.innerWidth < 700 ? 0.8 : 1;
    centrar(true); pintarFicha();
    requestAnimationFrame(dibujar);
    return true;
  }

  function cerrar() {
    if (!abierto) return;
    abierto = false; ui.hidden = true; document.body.classList.remove('en-constelaciones');
  }

  function centrar(ya) {
    const rx = ramaIdx * RW + RW / 2;
    const tx = cam.libre ? cam.x : rx + (sel && sel.rama === C.ramas[ramaIdx].id ? (sel.cx - rx) * 0.35 : 0);
    const ty = cam.libre ? cam.y : 330;
    if (ya) { cam.x = tx; cam.y = ty; }
    return { tx, ty };
  }

  function irRama(i) {
    ramaIdx = (i + C.ramas.length) % C.ramas.length;
    const rama = C.ramas[ramaIdx].id, nivel = sel ? sel.nivel : 1;
    const candidatas = C.nodos.filter((n) => n.rama === rama);
    sel = candidatas.filter((n) => n.nivel === nivel).sort((a, b) => a.cx - b.cx)[0]
      || candidatas.sort((a, b) => Math.abs(a.nivel - nivel) - Math.abs(b.nivel - nivel))[0];
    cam.libre = false; pintarFicha();
  }

  function elegir(n, recentrar = true) {
    sel = n; ramaIdx = C.ramas.findIndex((r) => r.id === n.rama);
    if (recentrar) cam.libre = false;
    pintarFicha();
  }

  // Cruceta del juego (teclado, mando o joystick táctil) con el menú abierto.
  function tecla(n) {
    if (!abierto || !sel) return;
    const mismaFila = C.nodos.filter((x) => x.rama === sel.rama && x.nivel === sel.nivel).sort((a, b) => a.cx - b.cx);
    const i = mismaFila.indexOf(sel);
    if (n === 'izquierda') { if (i > 0) elegir(mismaFila[i - 1]); else irRama(ramaIdx - 1); }
    if (n === 'derecha') { if (i < mismaFila.length - 1) elegir(mismaFila[i + 1]); else irRama(ramaIdx + 1); }
    if (n === 'arriba' || n === 'abajo') {
      const delta = n === 'arriba' ? 1 : -1;
      for (let nivel = sel.nivel + delta; nivel >= 1 && nivel <= 5; nivel += delta) {
        const fila = C.nodos.filter((x) => x.rama === sel.rama && x.nivel === nivel);
        if (fila.length) { elegir(fila.sort((a, b) => Math.abs(a.cx - sel.cx) - Math.abs(b.cx - sel.cx))[0]); break; }
      }
    }
    if (n === 'a') abrirFicha();
    if (n === 'b' || n === 'menu') cerrar();
  }

  function abrirFicha() { if (sel) window.open(`${FICHA}#${encodeURIComponent(sel.id)}`, '_blank', 'noopener'); }

  function reglaTexto(r) {
    if (!r) return '';
    if (r.nodo) { const n = C.porId[r.nodo]; return `<span class="${tiene.has(r.nodo) ? 'ok' : ''}">${esc(n ? n.etiqueta : r.nodo)}</span>`; }
    if (r.flag) return `<span class="${flags().has(r.flag) ? 'ok' : ''}">algo que pasa en la historia</span>`;
    if (r.xp) return Object.entries(r.xp).map(([rama, v]) => { const nombre = (C.ramas.find((x) => x.id === rama) || {}).nombre || rama; return `<span class="${(xp[rama] || 0) >= v ? 'ok' : ''}">${v} XP de ${esc(nombre.toLowerCase())}</span>`; }).join(' y ');
    const lista = (r.y || r.o).map(reglaTexto);
    return lista.length > 1 ? `(${lista.join(r.y ? ' y ' : ' o ')})` : lista.join('');
  }

  function pintarFicha() {
    const rama = C.ramas[ramaIdx];
    ui.querySelector('#cons-rama').textContent = `${rama.letra} · ${rama.nombre}`;
    ui.querySelector('#cons-rama').style.color = rama.color;
    const deRama = C.nodos.filter((n) => n.rama === rama.id), hechas = deRama.filter((n) => tiene.has(n.id)).length;
    ui.querySelector('#cons-xp').textContent = `${xp[rama.id] || 0} XP · ${hechas}/${deRama.length}`;
    const barra = ui.querySelector('#cons-xp-barra');
    barra.style.width = `${Math.round(hechas / Math.max(1, deRama.length) * 100)}%`;
    barra.style.background = rama.color;
    const n = sel, est = estado(n);
    const formacion = n.formaciones.length
      ? `${n.formaciones.length} estándar${n.formaciones.length > 1 ? 'es' : ''} de INCUAL: ${n.formaciones.map((f) => esc(f.codigo)).join(', ')}`
      : 'Sin formación oficial que la nombre todavía';
    const req = n.requiere ? `<p><b>Pide:</b> ${reglaTexto(n.requiere)}</p>` : '';
    const como = est === 'adquirida' ? '<p class="ok">✦ Adquirida</p>'
      : `<p><b>Cómo:</b> ${esc(n.pista || '')}${n.logro && n.logro.xp ? ` (${reglaTexto(n.logro)})` : ''}</p>`;
    const juego = n.aplicacion && n.aplicacion.juego && n.aplicacion.juego !== '—' ? `<p><b>En el juego:</b> ${esc(n.aplicacion.juego)}</p>` : '';
    ui.querySelector('#cons-ficha').innerHTML = `
      <h3>${esc(n.etiqueta)} <small>Nivel ${ROMANOS[n.nivel - 1]} · ${esc(C.niveles[n.nivel - 1])}</small> <span class="cons-estado ${est}">${est}</span></h3>
      <p>${esc(n.definicion)}</p>
      ${n.aplicacion && n.aplicacion.real ? `<p><b>Se usa en:</b> ${esc(n.aplicacion.real)}</p>` : ''}${juego}${req}${como}
      <p class="cons-form">${formacion} · <a href="${FICHA}#${encodeURIComponent(n.id)}" target="_blank" rel="noopener">ficha y formación ↗</a>${n.estado === 'candidato' ? ' · <i>pendiente de validación</i>' : ''}</p>`;
  }

  function dibujar(ms) {
    if (!abierto) return;
    const cv = ui.querySelector('#cons-cielo'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'), t = (ms || 0) / 1000;
    const { tx, ty } = centrar(false);
    cam.x += (tx - cam.x) * 0.18; cam.y += (ty - cam.y) * 0.18;
    const s = escala();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H / 2); c.scale(s, s); c.translate(-cam.x, -cam.y);
    // fondo: estrellas lejanas y el nombre de cada familia
    for (const e of C.estrellas) {
      c.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 0.7 + e.f * 9));
      c.fillStyle = '#dfe7ff'; c.beginPath(); c.arc(e.x, e.y, e.r / Math.min(1, s), 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    C.ramas.forEach((rama, i) => {
      c.fillStyle = rama.color; c.globalAlpha = i === ramaIdx ? 0.16 : 0.07;
      c.font = 'bold 150px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(rama.letra, i * RW + RW / 2, 330);
      c.globalAlpha = 1;
    });
    // niveles (marcas a la izquierda de la familia actual)
    c.font = '13px monospace'; c.textAlign = 'right'; c.fillStyle = 'rgba(223,231,255,.45)';
    for (let nivel = 1; nivel <= 5; nivel++) c.fillText(ROMANOS[nivel - 1], ramaIdx * RW + 26, NY(nivel));
    // relaciones científicas (discontinuas) y requisitos del juego (continuas)
    c.lineWidth = 1.2 / Math.min(1, s);
    const ramaSel = C.ramas[ramaIdx].id;
    for (const n of C.nodos) {
      for (const otro of nodosDe(n.requiere)) {
        const b = C.porId[otro];
        if (!b) continue;
        const hecho = tiene.has(n.id) && tiene.has(otro), del = n === sel || b === sel;
        const rama = C.ramas.find((r) => r.id === n.rama);
        const cerca = n.rama === ramaSel || b.rama === ramaSel;
        c.strokeStyle = hecho ? rama.color : del ? 'rgba(255,255,255,.75)' : `rgba(223,231,255,${cerca ? 0.2 : 0.08})`;
        c.lineWidth = (hecho || del ? 2.2 : 1) / Math.min(1, s);
        c.beginPath(); c.moveTo(b.cx, b.cy); c.lineTo(n.cx, n.cy); c.stroke();
      }
    }
    // relaciones científicas de la estrella elegida: discontinuas, en azul, con su nombre
    c.setLineDash([5, 6]); c.lineWidth = 1.6 / Math.min(1, s);
    for (const r of C.relaciones) {
      if (!sel || (r.de !== sel.id && r.a !== sel.id)) continue;
      const a = C.porId[r.de], b = C.porId[r.a];
      if (!a || !b) continue;
      c.strokeStyle = 'rgba(140,200,255,.8)';
      c.beginPath(); c.moveTo(a.cx, a.cy); c.lineTo(b.cx, b.cy); c.stroke();
      c.fillStyle = 'rgba(140,200,255,.9)'; c.font = `${Math.round(10 / Math.min(1, s))}px monospace`; c.textAlign = 'center';
      c.fillText(r.tipo.replace(/_/g, ' '), (a.cx + b.cx) / 2, (a.cy + b.cy) / 2 - 4);
    }
    c.setLineDash([]);
    // estrellas: adquiridas con brillo, disponibles con un anillo que late, bloqueadas apagadas
    for (const n of C.nodos) {
      const est = estado(n), rama = C.ramas.find((r) => r.id === n.rama);
      const k = 1 / Math.min(1, s);
      if (est === 'adquirida') {
        const g = c.createRadialGradient(n.cx, n.cy, 0, n.cx, n.cy, 26 * k);
        g.addColorStop(0, rama.color); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(n.cx, n.cy, 26 * k, 0, Math.PI * 2); c.fill();
        estrella(c, n.cx, n.cy, 9 * k, '#fffbe8');
      } else if (est === 'disponible') {
        c.strokeStyle = rama.color; c.lineWidth = 2 * k; c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3);
        c.beginPath(); c.arc(n.cx, n.cy, (10 + 2 * Math.sin(t * 3)) * k, 0, Math.PI * 2); c.stroke();
        c.globalAlpha = 1; estrella(c, n.cx, n.cy, 5.5 * k, rama.color);
      } else {
        c.fillStyle = 'rgba(223,231,255,.35)'; c.beginPath(); c.arc(n.cx, n.cy, 3.2 * k, 0, Math.PI * 2); c.fill();
      }
      if (n === sel) {
        c.strokeStyle = '#ffffff'; c.lineWidth = 2 * k;
        const r = 16 * k + Math.sin(t * 4) * 1.5 * k;
        c.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + t * 0.6; c.moveTo(n.cx + Math.cos(a) * r, n.cy + Math.sin(a) * r); c.lineTo(n.cx + Math.cos(a) * (r + 7 * k), n.cy + Math.sin(a) * (r + 7 * k)); } c.stroke();
      }
      // nombres: siempre el elegido y los de tu familia; los demás, solo de cerca
      if (n === sel || (s > 0.5 && n.rama === ramaSel) || s > 1.3) {
        c.font = `${(n === sel ? 'bold ' : '')}${Math.round(11 * k)}px monospace`; c.textAlign = 'center'; c.textBaseline = 'top';
        c.lineWidth = 3 * k; c.strokeStyle = 'rgba(8,8,20,.85)';
        c.fillStyle = est === 'bloqueada' ? 'rgba(223,231,255,.5)' : '#f2ead8';
        n.lineas.forEach((l, i) => { const y = n.cy + (12 + i * 12) * k; c.strokeText(l, n.cx, y); c.fillText(l, n.cx, y); });
      }
    }
    c.restore();
    requestAnimationFrame(dibujar);
  }

  function nodosDe(r) {
    if (!r) return [];
    if (r.nodo) return [r.nodo];
    return [...(r.y || []), ...(r.o || [])].flatMap(nodosDe);
  }

  function estrella(c, x, y, r, color) {
    c.fillStyle = color; c.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
  }

  return {
    preparar, revisar, accion, bonus, nombreRama, guardar, cargar, abrir, cerrar, tecla, estado,
    get abierto() { return abierto; },
    get listo() { return !!C; },
    get datos() { return C; },
    get xp() { return { ...xp }; },
    tiene: (id) => tiene.has(id),
  };
})();
