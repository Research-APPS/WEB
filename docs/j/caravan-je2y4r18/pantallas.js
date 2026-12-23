// CAR(A)VAN · pantallas encima del juego: el menú (C / Tab / Select) y la pausa (P / Start) con los comandos, el
// mapa pixelado de lo que ya has visto (M), la libreta de campo, el móvil de los de antes con SMS, llamadas, Snake y
// reloj (T) y mirar al cielo, al Sol y a la Luna (V).
// El motor les pasa las teclas mientras están abiertas (y el reloj del juego se para).
window.CaravanPantallas = (() => {
  'use strict';
  let raiz = null, abierta = null, J = null;
  const $ = (id) => document.getElementById(id);
  const V = () => window.CaravanViaje && window.CaravanViaje.datos;
  const C = () => window.CaravanCielo;

  // ------------------------------------------------------------------ letra de píxeles 3×5 (mapa y móvil)

  // Cada letra, 5 filas de 3 píxeles seguidas (# = tinta).
  const GLIFOS = {
    "A": '.#.#.#####.##.#', "B": '##.#.###.#.###.', "C": '.###..#..#...##', "D": '##.#.##.##.###.', "E": '####..##.#..###', "F": '####..##.#..#..',
    "G": '.###..#.##.#.##', "H": '#.##.#####.##.#', "I": '###.#..#..#.###', "J": '..#..#..##.#.#.', "K": '#.##.###.#.##.#', "L": '#..#..#..#..###',
    "M": '#.########.##.#', "N": '##.#.##.##.##.#', "O": '.#.#.##.##.#.#.', "P": '##.#.###.#..#..', "Q": '.#.#.##.###..##', "R": '##.#.###.#.##.#',
    "S": '.###...#...###.', "T": '###.#..#..#..#.', "U": '#.##.##.##.####', "V": '#.##.##.##.#.#.', "W": '#.##.########.#', "X": '#.##.#.#.#.##.#',
    "Y": '#.##.#.#..#..#.', "Z": '###..#.#.#..###', "0": '####.##.##.####', "1": '.#.##..#..#.###', "2": '##...#.#.#..###', "3": '##...#.#...###.',
    "4": '#.##.####..#..#', "5": '####..##...###.', "6": '.###..####.####', "7": '###..#.#..#..#.', "8": '####.#####.####', "9": '####.####..###.',
    " ": '...............', ".": '.............#.', ",": '..........#.#..', ":": '....#.....#....', "-": '......###......', "!": '.#..#..#.....#.',
    "?": '##...#.#.....#.', "/": '..#..#.#.#..#..', "%": '#.#..#.#.#..#.#', "(": '.#.#..#..#...#.', ")": '.#...#..#..#.#.', "+": '....#.###.#....',
    "=": '...###...###...', ">": '#...#...#.#.#..', "<": '..#.#.#...#...#', "'": '.#..#..........', "·": '.......#.......', "*": '#.#.#.#.#......',
    "#": '#.#####.#####.#', "_": '............###', "¡": '.#.....#..#..#.', "¿": '.#.....#.#...##',
  };
  const limpiar = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[«»“”"]/g, "'");
  // Escribe con la letra de 3×5 (cada letra ocupa 4 de ancho y 6 de alto) a escala e.
  function escribir(c, texto, x, y, color, e = 1) {
    c.fillStyle = color;
    let cx = x;
    for (const ch of limpiar(texto)) {
      const g = GLIFOS[ch] || GLIFOS['?'];
      for (let i = 0; i < 15; i++) if (g[i] === '#') c.fillRect(cx + (i % 3) * e, y + Math.floor(i / 3) * e, e, e);
      cx += 4 * e;
    }
    return cx;
  }
  const anchoTexto = (t, e = 1) => limpiar(t).length * 4 * e - e;
  // Parte un texto en líneas de n caracteres como mucho (por palabras).
  function partir(texto, n) {
    const out = [];
    for (const parrafo of limpiar(texto).split('\n')) {
      let linea = '';
      for (const p of parrafo.split(' ')) {
        if (!linea) linea = p;
        else if ((linea + ' ' + p).length <= n) linea += ' ' + p;
        else { out.push(linea); linea = p; }
        while (linea.length > n) { out.push(linea.slice(0, n)); linea = linea.slice(n); }
      }
      out.push(linea);
    }
    return out;
  }

  // ------------------------------------------------------------------ armazón común

  function crearRaiz() {
    if (raiz) return;
    raiz = document.createElement('div');
    raiz.id = 'pantallas'; raiz.className = 'pantallas'; raiz.hidden = true;
    document.body.appendChild(raiz);
    raiz.addEventListener('pointerdown', (e) => { if (e.target === raiz) cerrar(); });
  }
  function abrir(cual) {
    crearRaiz();
    if (cual === 'menu') return abrirMenu(false);
    if (cual === 'pausa') return abrirMenu(true);
    if (cual === 'comandos') return abrirComandos();
    if (cual === 'observatorio') return abrirObservatorio();
    if (cual === 'libreta') return abrirLibreta();
    if (cual === 'mapa') return abrirMapa();
    if (cual === 'movil') return abrirMovil();
    if (cual === 'cielo') return abrirCielo();
    return false;
  }
  function montar(nombre, html) {
    abierta = nombre;
    raiz.className = `pantallas pantalla-${nombre}`;
    raiz.innerHTML = html;
    raiz.hidden = false;
    document.body.classList.add('en-pantalla');
    raiz.querySelectorAll('[data-cerrar]').forEach((b) => b.addEventListener('click', () => cerrar()));
  }
  function cerrar() {
    if (!raiz) return;
    raiz.hidden = true; raiz.innerHTML = ''; abierta = null;
    document.body.classList.remove('en-pantalla');
  }
  function tecla(n) {
    if (abierta === 'menu') return teclaMenu(n);
    if (abierta === 'comandos' || abierta === 'observatorio') return (['b', 'a', 'menu', 'pausa'].includes(n) ? abrir(menuPausa ? 'pausa' : 'menu') : undefined);
    if (abierta === 'libreta') return teclaLibreta(n);
    if (abierta === 'mapa') return teclaMapa(n);
    if (abierta === 'movil') return teclaMovil(n);
    if (abierta === 'cielo') return teclaCielo(n);
    return undefined;
  }
  function actualizar(dt) {
    if (abierta === 'movil') actualizarMovil(dt);
    if (abierta === 'mapa') { mapa.t += dt; if (Math.floor(mapa.t * 3) !== mapa.pintado) pintarMapa(); }
  }

  // ------------------------------------------------------------------ menú

  const OPCIONES = [
    { id: 'volver', txt: '▶ Seguir jugando', tecla: 'B' },
    { id: 'mapa', txt: '🗺 Mapa', tecla: 'M' },
    { id: 'libreta', txt: '✎ Libreta de campo', tecla: '' },
    { id: 'observatorio', txt: '🌿 Observatorio del mundo', tecla: '' },
    { id: 'competencias', txt: '✦ Competencias', tecla: '' },
    { id: 'movil', txt: '📱 Móvil', tecla: 'T' },
    { id: 'cielo', txt: '☀ Mirar al cielo', tecla: 'V' },
    { id: 'dormir', txt: '🛏 Dormir (de día, esperas a la noche)', tecla: 'N' },
    { id: 'comandos', txt: '⌨ Comandos', tecla: '' },
  ];
  let sel = 0, menuPausa = false;
  function abrirMenu(pausa) {
    menuPausa = pausa;
    const p = window.CaravanViaje && window.CaravanViaje.puntos;
    montar('menu', `<div class="menu-caja" role="menu"><h2>${pausa ? 'PAUSA' : 'CAR(A)VAN'}</h2>
      <p class="menu-hora">${C() && C().t !== null ? `${C().fecha()} · ${C().hora()}` : ''}</p>
      ${OPCIONES.map((o, i) => `<button type="button" role="menuitem" data-op="${o.id}" class="${i === sel ? 'sel' : ''}">${o.txt}${o.tecla ? `<kbd>${o.tecla}</kbd>` : ''}</button>`).join('')}
      ${hartometro()}
      ${encargos()}
      ${p && p.record ? `<p class="menu-record">Récord de esquiva: ${p.record.toLocaleString('es-ES')}</p>` : ''}</div>`);
    raiz.querySelectorAll('[data-op]').forEach((b) => b.addEventListener('click', () => elegir(b.dataset.op)));
    return true;
  }
  // El hartómetro de quien te manda cosas (recados.js): solo los que ya te tienen harto.
  function hartometro() {
    const hs = J && J.hartos ? J.hartos().filter((h) => h.valor >= 1) : [];
    if (!hs.length) return '';
    return `<p class="menu-harto">😤 Hartómetro: ${hs.map((h) => `${h.nombre} <span class="harto-caja"><span style="width:${Math.round(h.valor)}%"></span></span> ${Math.round(h.valor)} %`).join(' · ')}</p>`;
  }
  // Lo que te han pedido en sueños Atómico, Sísmico, Tamen y Amethystos (recados.js).
  function encargos() {
    const R = window.CaravanRecados, ls = R && R.suenos ? R.suenos().filter((e) => e.tarea) : [];
    if (!ls.length) return '';
    return `<p class="menu-harto">🌙 Encargos de los sueños: ${ls.map((e) => `${e.nombre}: ${e.tarea.texto} (${Math.min(e.lleva, e.tarea.n)}/${e.tarea.n})`).join(' · ')}</p>`;
  }
  function teclaMenu(n) {
    if (n === 'b' || n === 'menu' || n === 'pausa') return cerrar();
    if (n === 'arriba' || n === 'abajo') {
      sel = (sel + (n === 'abajo' ? 1 : OPCIONES.length - 1)) % OPCIONES.length;
      raiz.querySelectorAll('[data-op]').forEach((b, i) => b.classList.toggle('sel', i === sel));
    }
    if (n === 'a') elegir(OPCIONES[sel].id);
    if (['mapa', 'movil', 'cielo'].includes(n)) elegir(n);
  }
  function elegir(id) {
    if (id === 'volver') return cerrar();
    if (id === 'dormir') { cerrar(); if (J && J.dormir) J.dormir(); return; }
    if (id === 'competencias') {
      cerrar();
      const Cons = window.CaravanCompetencias;
      if (!Cons || !Cons.abrir()) J && J.rotulo('Las competencias aún no han cargado');
      return;
    }
    abrir(id);
  }

  // ------------------------------------------------------------------ comandos

  const COMANDOS = [
    ['Andar / conducir', 'Flechas o WASD', 'Cruceta o palanca', 'Joystick'],
    ['Hablar, usar, coger (mantén: lanzar)', 'Z, Espacio o Enter', 'X (✕)', 'A'],
    ['Bajar de la furgo · derrape en marcha · atrás', 'X o Esc', '○', 'B'],
    ['Bici: montar y bajar (desde la furgo, sales en bici)', 'B', '▢', 'B a pie'],
    ['Radio de la furgo', 'R', 'L1 o R1', '📻'],
    ['Palanca: sales, das la vuelta a la furgo y apartas los coches que te encajonan', 'Q', '△', '🔧'],
    ['Limpiabajos (desde el contrato con InventRolla): mantén Q junto a la furgo y los coches salen volando', 'Q mantenida o botón «Q quitar»', '△ mantenido', 'Q quitar'],
    ['Dormir donde estés (parado): de noche, hasta las 8; de día, esperas a que anochezca. En la furgo camperizada se descansa más', 'N mantenida', 'L3 (pulsar la palanca)', 'D mantenido'],
    ['Bolsa de basura (contenedores; en carretera, de la basura que lleva la furgo): mantén A y suelta para tirarla delante de un coche', 'Z mantenida', 'X (✕) mantenido', 'A mantenido'],
    ['Conejo mutante: A a su lado lo molesta; a la tercera, te muerde (micelio en los pies)', 'Z', 'X (✕)', 'A'],
    ['Meditar bajo tierra: pulsa la letra que salga en el círculo (A o B) antes de que se cierre', 'Z / X', '✕ / ○', 'A / B'],
    ['Robar un coche parado por una bolsa: A a su lado. El conductor sale: A para tumbarlo antes de que te pegue (si te pega, A otra vez · B dejarlo)', 'Z', 'X (✕)', 'A'],
    ['Recoger basura desde la furgo (al lado y despacio: sale un recuadro con «A»)', 'Z o Espacio', 'X (✕)', 'A'],
    ['Rescatar un animal desmayado: A a su lado (en brazos) y A junto a la furgo (al transportín)', 'Z', 'X (✕)', 'A'],
    ['Menú', 'C o Tab', 'Select', '☰ Menú'],
    ['Pausa (y estos comandos)', 'P', 'Start', '☰ Menú'],
    ['Mapa grande', 'M', '—', 'Menú → Mapa'],
    ['Móvil', 'T', '—', 'Menú → Móvil'],
    ['Mirar al cielo (Sol y Luna)', 'V', '—', 'Menú → Cielo'],
    ['Pelea: puño · patada · gancho · cubrirse', 'Z · X · ↓+Z · atrás', 'X · ○ · ↓+X · atrás', 'A · B'],
    ['Terminal (en los ordenadores): ayuda, sol, luna', 'escribe y Enter', '—', 'teclado del móvil'],
  ];
  function abrirComandos() {
    montar('comandos', `<div class="comandos-caja"><h2>Comandos</h2>
      <table><thead><tr><th>Para</th><th>Teclado</th><th>Mando</th><th>Táctil</th></tr></thead>
      <tbody>${COMANDOS.map((f) => `<tr>${f.map((c, i) => (i ? `<td><kbd>${c}</kbd></td>` : `<td>${c}</td>`)).join('')}</tr>`).join('')}</tbody></table>
      <p>Basura: a pie o en bici, pasa por encima; en la furgo, arrímate despacio y pulsa A (Z o Espacio en el teclado, ✕ en el mando). Se lleva al centro de reciclaje de WTF. Animales desmayados por el humo: al hospital de fauna de WTF. Atropellos: con dinero viene el dron del seguro privado; sin dinero, la ambulancia chunga. Cada choque rompe un poco la furgo (🔧 %): Bill el Púas la arregla en Mérida. En los campamentos de WTF tu huella baja sola, despacio. Con micelio en los pies dejas un rastro que se vuelve negro: si hay demasiado negro a la vez, la tierra te traga.</p>
      <button type="button" data-volver>◀ Volver</button></div>`);
    raiz.querySelector('[data-volver]').addEventListener('click', () => abrir(menuPausa ? 'pausa' : 'menu'));
    return true;
  }

  // ------------------------------------------------------------------ observatorio del mundo (ecosim.js)
  // Los indicadores, cada uno por su lado: huella del jugador, contaminación del territorio, residuos, riqueza,
  // abundancia por especie, reputaciones y eje emprendedor–ecologista. Las competencias, en su constelación.

  const pct = (v) => `${Math.round(v * 100)} %`;
  const barra = (v, color) => `<span class="obs-barra"><span style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%;background:${color}"></span></span>`;
  function abrirObservatorio() {
    const Eco = window.CaravanEco, V = window.CaravanViaje;
    if (!Eco || !V || !V.datos) { montar('observatorio', '<div class="comandos-caja"><h2>Observatorio</h2><p>El mundo aún no ha cargado.</p><button type="button" data-volver>◀ Volver</button></div>'); }
    else {
      const [xm, ym] = J && J.enMundo ? [J.pos.x * V.metrosPorPixel, J.pos.y * V.metrosPorPixel] : V.sitioDe(J ? J.mapa : {});
      const r = Eco.resumen(xm, ym), t = Eco.totales(), E = Eco.estado;
      const zona = V.nombreZona(xm, ym);
      const h = J ? J.huella / J.limite : 0;
      const cargas = Object.entries(E.carga.residuos).filter(([, n]) => n).map(([id, n]) => `${n} ${Eco.RESIDUOS.find((q) => q.id === id).nombre.toLowerCase()}`);
      const quien = { wtf: 'WTF', inventrolla: 'InventRolla' };
      const accion = (q) => { const [a, n] = q.que.split(':'); return { turno: 'turno en la nave', voluntariado: 'voluntariado', reciclaje: `reciclaje (${n})`, rescate: `rescate (${n})`, aviso: 'aviso de fauna protegida' }[a] || q.que; };
      montar('observatorio', `<div class="comandos-caja obs-caja"><h2>Observatorio del mundo</h2>
        <p class="obs-aviso">Simulación del juego (ficción, no un modelo calibrado): las cifras no son censos reales. Los nombres científicos sí lo son.</p>
        <h3>${zona}</h3>
        <table class="obs-ind"><tbody>
          <tr><td>Contaminación del territorio</td><td>${barra(r.contaminacion, '#b0a050')}</td><td>${pct(r.contaminacion)}</td></tr>
          <tr><td>Calidad del hábitat</td><td>${barra(r.habitat, '#4caf3a')}</td><td>${pct(r.habitat)}</td></tr>
          <tr><td>Residuos acumulados</td><td>${barra(r.residuos, '#8a6a4a')}</td><td>${pct(r.residuos)}</td></tr>
          <tr><td>Riqueza de especies</td><td colspan="2">${r.riqueza} presentes de ${r.especies.length} que vivían aquí${r.extintas.length ? ` · desaparecidas: ${r.extintas.map((id) => Eco.ESP[id].nombre).join(', ')}` : ''}</td></tr>
          <tr><td>Abundancia</td><td colspan="2">${r.abundancia.toLocaleString('es-ES')} ejemplares${r.crias >= 1 ? ` · ${Math.round(r.crias)} crías en el último ciclo` : ''}</td></tr>
        </tbody></table>
        <table><thead><tr><th>Especie</th><th>Ejemplares / capacidad de carga</th><th>Natalidad</th><th>Mortalidad</th><th>Éxito reprod.</th><th>Conservación</th></tr></thead>
        <tbody>${r.especies.map((e) => `<tr><td>${e.nombre} <i>${e.cientifico}</i>${e.protegida ? ' ★' : ''}</td><td>${e.N} / ${e.K}</td>
          <td>${e.natalidad === null ? '—' : pct(e.natalidad)}</td><td>${e.mortalidad === null ? '—' : pct(e.mortalidad)}</td><td>${pct(e.exito)}</td><td>${e.estado}</td></tr>`).join('')}</tbody></table>
        <p class="obs-nota">Natalidad y mortalidad: por ciclo de ${Eco.CICLO / 60} h de juego (aún sin ciclo: —). ★ especie protegida.</p>
        <h3>Tú</h3>
        <table class="obs-ind"><tbody>
          <tr><td>Huella de carbono (la tuya)</td><td>${barra(h, '#e53935')}</td><td>${pct(h)} del límite</td></tr>
          <tr><td>Reputación con WTF</td><td>${barra(t.rep.wtf / 100, '#4caf3a')}</td><td>${Math.round(t.rep.wtf)}</td></tr>
          <tr><td>Reputación con InventRolla</td><td>${barra(t.rep.inventrolla / 100, '#ffcc00')}</td><td>${Math.round(t.rep.inventrolla)}</td></tr>
          <tr><td>Emprendedor ⟷ Ecologista</td><td><span class="obs-eje"><span style="left:${Math.round((t.eje + 100) / 2)}%"></span></span></td><td>${t.eje > 5 ? 'ecologista' : t.eje < -5 ? 'emprendedor' : 'en el medio'} (${Math.round(t.eje)})</td></tr>
          <tr><td>Actividad</td><td colspan="2">WTF ${pct(t.actividad.wtf)} · InventRolla ${pct(t.actividad.inventrolla)} · ${t.cuenta.turnos} turnos, ${t.cuenta.voluntariados} voluntariados, ${t.cuenta.rescates} rescates, ${t.cuenta.residuos} residuos</td></tr>
          <tr><td>En la furgo</td><td colspan="2">${cargas.length ? cargas.join(', ') : 'sin basura'} · ${E.carga.animales.length}/${Eco.capacidadAnimales()} animales${E.rehab.length ? ` · en el hospital de WTF: ${E.rehab.filter((a) => a.estado !== 'reintroducido').length}` : ''}</td></tr>
        </tbody></table>
        ${E.historial.length ? `<p class="obs-nota">Lo que recuerdan de ti: ${E.historial.slice(-6).reverse().map((q) => `${quien[q.quien]}: ${accion(q)}`).join(' · ')}</p>` : ''}
        <p class="obs-nota">Las competencias, en ✦ Competencias.</p>
        <button type="button" data-volver>◀ Volver</button></div>`);
    }
    raiz.querySelector('[data-volver]').addEventListener('click', () => abrir(menuPausa ? 'pausa' : 'menu'));
    return true;
  }

  // ------------------------------------------------------------------ libreta de campo (a mano)

  const libreta = { notas: [], hoja: 0 };
  function apuntar(nota) {
    if (!nota) return;
    const cie = C();
    libreta.notas.push({ ...nota, t: cie && cie.t !== null ? cie.t : Date.now() });
    if (libreta.notas.length > 120) libreta.notas.shift();
    libreta.hoja = Infinity;                                  // al abrirla, por la última
  }
  // Las notas en renglones (22 por hoja), partidas por el ancho real de la letra manuscrita.
  const RENGLONES = 22, ANCHO_RENGLON = 162;
  const LETRA_MANO = '"Bradley Hand", "Noteworthy", "Segoe Print", "Comic Sans MS", cursive';
  function partirMano(c, texto, px) {
    c.font = `${px}px ${LETRA_MANO}`;
    const out = [];
    let linea = '';
    for (const p of String(texto).split(' ')) {
      const prueba = linea ? `${linea} ${p}` : p;
      if (linea && c.measureText(prueba).width > ANCHO_RENGLON) { out.push(linea); linea = p; } else linea = prueba;
    }
    out.push(linea);
    return out;
  }
  function hojasLibreta(c) {
    const cie = C(), renglones = [];
    const linea = (texto, tinta, extra = {}) => renglones.push({ texto, tinta, ...extra });
    const parrafo = (texto, tinta, px = 10) => { for (const l of partirMano(c, texto, px)) linea(l, tinta, { px }); };
    linea('Libreta de campo', 'titulo');
    linea('', 'azul');
    if (!libreta.notas.length) parrafo('Vacía. En los campamentos de WTF: el árbol con cinta, el observatorio de aves y la pasarela del arroyo.', 'lapiz');
    for (const n of libreta.notas) {
      const f = cie ? `${cie.local(n.t).dia}/${cie.local(n.t).mes + 1} · ${cie.hora(n.t)}` : '';
      if (renglones.length % RENGLONES > RENGLONES - 6) while (renglones.length % RENGLONES) linea('', 'azul');
      parrafo(`${f} · ${n.lugar}`, 'rojo');
      linea(n.titulo, 'azul', { subraya: true });
      for (const l of n.lineas) parrafo(l, 'azul');
      if (n.fuente) parrafo(`(${n.fuente})`, 'lapiz', 8);
      linea('', 'azul');
    }
    linea('', 'azul');
    parrafo('Pendiente: el robot explorador, para medir lo que aquí solo se apunta.', 'lapiz');
    const hojas = [];
    for (let i = 0; i < renglones.length; i += RENGLONES) hojas.push(renglones.slice(i, i + RENGLONES));
    return hojas;
  }
  function abrirLibreta() {
    montar('libreta', `<div class="libreta-caja"><canvas id="libreta-cv" width="400" height="300"></canvas>
      <div class="libreta-botones"><button type="button" data-h="-1">◀</button><span id="libreta-pag"></span><button type="button" data-h="1">▶</button><button type="button" data-cerrar>✕ Cerrar</button></div></div>`);
    raiz.querySelectorAll('[data-h]').forEach((b) => b.addEventListener('click', () => { libreta.hoja += 2 * +b.dataset.h; pintarLibreta(); }));
    pintarLibreta();
    return true;
  }
  function teclaLibreta(n) {
    if (n === 'b' || n === 'menu' || n === 'pausa') return cerrar();
    if (n === 'izquierda' || n === 'arriba') { libreta.hoja -= 2; pintarLibreta(); }
    if (n === 'derecha' || n === 'abajo' || n === 'a') { libreta.hoja += 2; pintarLibreta(); }
  }
  function pintarLibreta() {
    const cv = $('libreta-cv');
    if (!cv) return;
    const c = cv.getContext('2d'), hojas = hojasLibreta(c);
    const ultima = Math.max(0, (hojas.length - 1) - ((hojas.length - 1) % 2));
    libreta.hoja = Number.isFinite(libreta.hoja) ? Math.max(0, Math.min(ultima, libreta.hoja - (libreta.hoja % 2))) : ultima;
    c.fillStyle = '#5a3a22'; c.fillRect(0, 0, 400, 300);
    const TINTAS = { azul: '#1f3f9f', rojo: '#b3261e', lapiz: '#6a6a72', titulo: '#1f3f9f' };
    c.textBaseline = 'alphabetic';
    for (let lado = 0; lado < 2; lado++) {
      const x0 = 8 + lado * 194, hoja = hojas[libreta.hoja + lado];
      c.fillStyle = '#f4ecd6'; c.fillRect(x0, 8, 190, 284);
      c.fillStyle = '#c9d6ee'; for (let i = 0; i < RENGLONES; i++) c.fillRect(x0 + 4, 26 + i * 12, 182, 1);
      c.fillStyle = '#e8a0a0'; c.fillRect(x0 + 14, 8, 1, 284);
      if (!hoja) continue;
      hoja.forEach((r, i) => {
        if (!r.texto) return;
        const y = 25 + i * 12, px = r.tinta === 'titulo' ? 15 : r.px || 10;
        c.save();
        c.translate(x0 + 18, y); c.rotate((((i * 37 + libreta.hoja * 11) % 7) - 3) * 0.002);   // renglones un poco torcidos
        c.font = `${px}px ${LETRA_MANO}`; c.fillStyle = TINTAS[r.tinta] || TINTAS.azul;
        c.fillText(r.texto, 0, -2);
        if (r.subraya) c.fillRect(0, 0, Math.min(165, c.measureText(r.texto).width + 2), 1);
        c.restore();
      });
      c.font = `8px ${LETRA_MANO}`; c.fillStyle = '#8a8a90'; c.fillText(String(libreta.hoja + lado + 1), x0 + 176, 286);
    }
    const pag = $('libreta-pag');
    if (pag) pag.textContent = `${libreta.hoja + 1}–${Math.min(hojas.length, libreta.hoja + 2)} de ${hojas.length}`;
  }

  // ------------------------------------------------------------------ mapa pixelado

  const mapa = { base: null, zoom: 1, cx: 0, cy: 0, t: 0, pintado: -1, kmPx: 1000 };
  const PALETA = ['#1e2838', '#c8b477', '#b89b6b', '#a3ad66', '#d1bd7a', '#3d78b8', '#5a92cc', '#ffb02e', '#1b1a1f',
    '#e8e2d0', '#ffd54a', '#14121a', '#8f8a7a', '#e53935', '#6d5a3a'];
  const rgb = PALETA.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);

  // El mapa base, una vez: provincias, ríos, carreteras y pueblos, a 1 km por píxel y reducido a una paleta corta
  // (sin suavizado) para que quede pixelado de verdad.
  function hacerBase() {
    const M = V();
    if (!M) return null;
    const esc = 1 / (mapa.kmPx * M.k);
    const W = Math.ceil(M.cols * 16 * esc), H = Math.ceil(M.filas * 16 * esc);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.fillStyle = PALETA[0]; c.fillRect(0, 0, W, H);
    const camino = (pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x * esc, y * esc) : c.moveTo(x * esc, y * esc))); };
    const prov = M.provincias;
    (prov || []).forEach((p, i) => { c.fillStyle = PALETA[1 + (i % 4)]; for (const a of p.anillos) { camino(a); c.closePath(); c.fill(); } });
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const r of M.rios) { c.strokeStyle = PALETA[5]; c.lineWidth = r.grande ? 2 : 1.1; camino(r.pts); c.stroke(); }
    for (const v of M.carreteras.filter((v) => !v.rapida)) { c.strokeStyle = PALETA[9]; c.lineWidth = 1.1; camino(v.pts); c.stroke(); }
    for (const v of M.carreteras.filter((v) => v.rapida)) { c.strokeStyle = PALETA[8]; c.lineWidth = 3.2; camino(v.pts); c.stroke(); }
    for (const v of M.carreteras.filter((v) => v.rapida)) { c.strokeStyle = PALETA[7]; c.lineWidth = 1.6; camino(v.pts); c.stroke(); }
    for (const p of M.pueblos) {
      const x = Math.round(p.x * esc), y = Math.round(p.y * esc), r = p.capital ? 2 : p.pob > 30000 ? 1 : 0;
      c.fillStyle = PALETA[11]; c.fillRect(x - r - 1, y - r - 1, 2 * r + 3, 2 * r + 3);
      c.fillStyle = p.capital ? PALETA[10] : PALETA[9]; c.fillRect(x - r, y - r, 2 * r + 1, 2 * r + 1);
    }
    // a la paleta, píxel a píxel
    const img = c.getImageData(0, 0, W, H), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      let mejor = 0, md = Infinity;
      for (let k = 0; k < rgb.length; k++) {
        const dr = d[i] - rgb[k][0], dg = d[i + 1] - rgb[k][1], db = d[i + 2] - rgb[k][2], q = dr * dr + dg * dg + db * db;
        if (q < md) { md = q; mejor = k; }
      }
      d[i] = rgb[mejor][0]; d[i + 1] = rgb[mejor][1]; d[i + 2] = rgb[mejor][2]; d[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    // bordes de provincia punteados
    c.fillStyle = 'rgba(20,18,26,.55)';
    for (const p of prov || []) for (const a of p.anillos) {
      for (let i = 1; i < a.length; i++) {
        const [x1, y1] = a[i - 1], [x2, y2] = a[i], n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * esc / 2);
        for (let j = 0; j < n; j += 2) c.fillRect(Math.round((x1 + (x2 - x1) * j / n) * esc), Math.round((y1 + (y2 - y1) * j / n) * esc), 1, 1);
      }
    }
    return { cv, esc, W, H };
  }

  // Niebla: una celda por cada 2 km sin ver, a doble resolución para poder hacer el borde a cuadros.
  function hacerNiebla() {
    const M = V();
    if (!M || !M.visto) return null;
    const w = M.vistoCols * 2, h = M.vistoFilas * 2, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d'), img = c.createImageData(w, h), d = img.data;
    const v = (i, j) => (i < 0 || j < 0 || i >= M.vistoCols || j >= M.vistoFilas ? 0 : M.visto[j * M.vistoCols + i]);
    for (let j = 0; j < M.vistoFilas; j++) for (let i = 0; i < M.vistoCols; i++) {
      if (v(i, j)) continue;
      const borde = v(i - 1, j) || v(i + 1, j) || v(i, j - 1) || v(i, j + 1);
      for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
        if (borde && (sx + sy) % 2) continue;
        const k = ((j * 2 + sy) * w + i * 2 + sx) * 4, x = i * 2 + sx, y = j * 2 + sy;
        const punto = (x * 7 + y * 13) % 23 === 0;                // «terra incognita»: puntitos sueltos
        d[k] = punto ? 0x2c : 0x1e; d[k + 1] = punto ? 0x38 : 0x28; d[k + 2] = punto ? 0x4c : 0x38; d[k + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    return { cv };
  }

  function lugaresDescubiertos() {
    const M = V();
    if (!M || !J) return [];
    return M.lugares.filter((l) => J.tiene(`poi-${l.id}`));
  }

  // Los puntos del mapa, por categorías: lo que sabes dónde está (las misiones, tus marcas, lo que ya has visto).
  // Cada categoría se ordena por cercanía; el destino que elijas lo sigue el minimapa por carretera.
  const CATS = [
    { id: 'misiones', nombre: 'Misiones', ic: '⭐' },
    { id: 'marcas', nombre: 'Marcas', ic: '📌' },
    { id: 'ciudades', nombre: 'Ciudades', ic: '🏙' },
    { id: 'wtf', nombre: 'WTF', ic: '🌳' },
    { id: 'inventrolla', nombre: 'InventRolla', ic: '⚙' },
    { id: 'imt', nombre: 'IMT', ic: '🅸' },
    { id: 'gasolineras', nombre: 'Gasolineras', ic: '⛽' },
    { id: 'otros', nombre: 'Otros sitios', ic: '📍' },
  ];
  function puntosMapa() {
    const M = V(), V2 = window.CaravanViaje, yo = J.enMundo ? J.pos : null;
    const visto = (x, y) => V2.vistoEn(x, y);
    const desc = lugaresDescubiertos(), ids = new Set(desc.map((l) => l.id));
    const nombreDe = (r) => r.texto.split('.')[0];
    const misiones = [];
    const casa = M.pueblos.find((p) => p.nombre === (M.cfg.casa || 'Badajoz'));
    if (casa) misiones.push({ id: 'casa', nombre: `Casa del tío Pedro (${casa.nombre})`, x: casa.x, y: casa.y, r: casa.r });
    const taller = M.recintos.find((r) => r.tipo === 'taller');
    if (taller) misiones.push({ id: taller.id, nombre: nombreDe(taller), x: taller.x, y: taller.y, texto: 'Bill el Púas camperiza y arregla la furgo (ficción).' });
    const b = V2.bill;
    if (b) misiones.push({ id: 'bill', nombre: 'Bill el Púas (en la gasolinera)', x: b.x, y: b.y });
    if (J.furgoEnMundo && J.modo !== 'furgo') misiones.push({ id: 'furgo', nombre: 'Tu furgo (aparcada)', x: J.furgo.x, y: J.furgo.y });
    if (J.tiene('contrato')) for (const r of M.recintos.filter((q) => q.tipo !== 'imt' && q.tipo !== 'taller')) misiones.push({ id: r.id, nombre: nombreDe(r), x: r.x, y: r.y, texto: 'InventRolla: tienes contrato, hay turnos (ficción).' });
    const lugar = (l) => ({ id: l.id, nombre: l.nombre, x: l.x, y: l.y, r: l.r, lugar: l, ficcion: l.ficcion });
    const listas = {
      misiones,
      marcas: V2.marcas.map((m) => ({ ...m, marca: true })),
      ciudades: M.pueblos.filter((p) => visto(p.x, p.y)).map((p) => ({ id: `pueblo-${p.nombre}`, nombre: p.nombre, x: p.x, y: p.y, r: p.r,
        texto: `${p.nombre}${p.capital ? ' · capital' : ''}${p.pob ? ` · ${p.pob.toLocaleString('es-ES')} hab.` : ''}` })),
      wtf: M.lugares.filter((l) => l.tipo === 'natura' && (ids.has(l.id) || visto(l.x, l.y))).map(lugar),
      inventrolla: M.lugares.filter((l) => l.tipo === 'inventrolla' || l.tipo === 'taller').map(lugar),
      imt: M.recintos.filter((r) => r.tipo === 'imt').map((r) => ({ id: r.id, nombre: nombreDe(r), x: r.x, y: r.y, r: r.r, texto: r.texto })),
      gasolineras: M.gasolineras.filter((g) => visto(g.x, g.y)).map((g) => ({ id: `gas-${g.osm || `${g.x},${g.y}`}`, nombre: `${g.nombre || 'Gasolinera'}${g.marca && g.marca !== g.nombre ? ` (${g.marca})` : ''}`, x: g.x, y: g.y,
        texto: `⛽ ${g.nombre || 'Gasolinera'}${g.via ? ` · ${g.via}` : ''} (OpenStreetMap)` })),
      otros: desc.filter((l) => !['natura', 'inventrolla', 'taller'].includes(l.tipo)).map(lugar),
    };
    for (const k in listas) {
      for (const p of listas[k]) p.km = yo ? Math.hypot(p.x - yo.x, p.y - yo.y) / M.k / 1000 : null;
      if (k !== 'misiones' && yo) listas[k].sort((a, c) => a.km - c.km);
    }
    return listas;
  }
  const kmTexto = (km) => km == null ? '' : km < 10 ? `${km.toFixed(1).replace('.', ',')} km` : `${Math.round(km)} km`;
  const textoPunto = (p) => p.texto || (p.lugar ? window.CaravanViaje.textoLugar(p.lugar) : p.marca ? `${p.nombre}: la pusiste tú en el mapa.` : p.nombre);

  function abrirMapa() {
    const M = V();
    if (!M) { if (J) J.rotulo('El mapa aún no ha cargado'); return false; }
    if (!mapa.base) mapa.base = hacerBase();
    mapa.niebla = hacerNiebla();
    const yo = J.pos, enMundo = J.enMundo;
    mapa.cx = enMundo ? yo.x * mapa.base.esc : mapa.base.W * 0.1; mapa.cy = enMundo ? yo.y * mapa.base.esc : mapa.base.H * 0.8;
    const vistos = lugaresDescubiertos(), total = M.lugares.length;
    const pct = Math.round(100 * M.visto.reduce((n, v) => n + v, 0) / M.visto.length);
    mapa.puntos = puntosMapa();
    // empieza en la categoría del destino, si lo hay; si no, en misiones
    const D0 = window.CaravanViaje.destino;
    mapa.cat = 0; mapa.i = -1;
    if (D0) CATS.forEach((c, ci) => { const i = mapa.puntos[c.id].findIndex((p) => p.id === D0.id || (Math.abs(p.x - D0.x) < 1 && Math.abs(p.y - D0.y) < 1)); if (i >= 0 && mapa.i < 0) { mapa.cat = ci; mapa.i = i; } });
    montar('mapa', `<div class="mapa-cabecera"><b>Mapa · ${M.cfg.nombre.replace(/^Carretera · /, '')}</b>
      <span>Visto: ${pct} % · Sitios: ${vistos.length} de ${total}</span>
      <span class="mapa-botones"><button type="button" data-zoom="1" title="Acercar (R)">＋</button><button type="button" data-zoom="-1" title="Alejar">－</button><button type="button" data-cerrar title="Cerrar (B o M)">✕</button></span></div>
      <div class="mapa-cuerpo"><canvas id="mapa-pix" width="${mapa.base.W * 2}" height="${mapa.base.H * 2}"></canvas>
      <div class="mapa-lado"><div class="mapa-cats" role="tablist">${CATS.map((c, ci) => `<button type="button" role="tab" data-cat="${ci}">${c.ic} ${c.nombre} <small>${mapa.puntos[c.id].length}</small></button>`).join('')}</div>
      <ul id="mapa-lista" class="mapa-lista"></ul></div></div>
      <div class="mapa-pie"><p id="mapa-info" class="mapa-info"></p><span class="mapa-acciones"><button type="button" id="mapa-ir">📍 Ir aquí</button><button type="button" id="mapa-borrar" hidden>🗑 Borrar marca</button></span></div>
      <p class="mapa-ayuda">← → categoría · ↑ ↓ punto · A: ir aquí (o quitar el destino) · R: zoom · B / M: cerrar · Toca el mapa para poner una marca. ${pct < 8 ? 'Tocarlos nunca ha salido de Badajoz: lo demás está por ver. ' : ''}Datos: OpenStreetMap, IGN, Wikidata. Bill, InventRolla, Basscolgado y SierraLAB son ficción (sitios provisionales).</p>`);
    raiz.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => { zoomMapa(+b.dataset.zoom); }));
    raiz.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { mapa.cat = +b.dataset.cat; mapa.i = mapa.puntos[CATS[mapa.cat].id].length ? 0 : -1; listaMapa(true); }));
    $('mapa-ir').addEventListener('click', () => alternarDestino());
    $('mapa-borrar').addEventListener('click', () => {
      const p = puntoSel();
      if (p && p.marca) { window.CaravanViaje.borrarMarca(p.id); mapa.puntos = puntosMapa(); mapa.i = Math.min(mapa.i, mapa.puntos.marcas.length - 1); listaMapa(false); }
    });
    // arrastrar para mover; un toque sin arrastrar elige el punto de al lado o pone una marca
    const cv = $('mapa-pix');
    let arr = null;
    cv.addEventListener('pointerdown', (e) => { arr = { x: e.clientX, y: e.clientY, cx: mapa.cx, cy: mapa.cy, movido: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (!arr) return;
      if (Math.hypot(e.clientX - arr.x, e.clientY - arr.y) > 6) arr.movido = true;
      if (!arr.movido) return;
      const k = escalaLienzo(cv).k / (2 * mapa.zoom);
      mapa.cx = arr.cx - (e.clientX - arr.x) * k; mapa.cy = arr.cy - (e.clientY - arr.y) * k; pintarMapa();
    });
    cv.addEventListener('pointerup', (e) => { if (arr && !arr.movido) tocarMapa(e.clientX, e.clientY); arr = null; });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomMapa(e.deltaY < 0 ? 1 : -1); }, { passive: false });
    mapa.t = 0;
    listaMapa(mapa.i >= 0);
    return true;
  }
  // El lienzo se ve escalado (y con object-fit: contain puede quedar con bandas): de px de pantalla a px del lienzo.
  function escalaLienzo(cv) {
    const r = cv.getBoundingClientRect(), s = Math.min(r.width / cv.width, r.height / cv.height);
    return { k: 1 / s, ox: r.left + (r.width - cv.width * s) / 2, oy: r.top + (r.height - cv.height * s) / 2 };
  }
  function tocarMapa(cx, cy) {
    const cv = $('mapa-pix'), v = mapa.vista;
    if (!cv || !v) return;
    const { k, ox, oy } = escalaLienzo(cv), px = (cx - ox) * k, py = (cy - oy) * k;
    const B = mapa.base, wx = (px / v.E + v.x0) / B.esc, wy = (py / v.E + v.y0) / B.esc;
    // ¿un punto a menos de 16 px del toque? entonces se elige ese
    let mejor = null, dm = 16;
    CATS.forEach((c, ci) => mapa.puntos[c.id].forEach((p, i) => {
      const d = Math.hypot((p.x * B.esc - v.x0) * v.E - px, (p.y * B.esc - v.y0) * v.E - py);
      if (d < dm) { dm = d; mejor = [ci, i]; }
    }));
    if (mejor) { [mapa.cat, mapa.i] = mejor; listaMapa(false); return; }
    const m = window.CaravanViaje.marcar(wx, wy);
    mapa.puntos = puntosMapa();
    mapa.cat = CATS.findIndex((c) => c.id === 'marcas');
    mapa.i = mapa.puntos.marcas.findIndex((p) => p.id === m.id);
    listaMapa(false);
  }
  const puntoSel = () => { const l = mapa.puntos && mapa.puntos[CATS[mapa.cat].id]; return l && mapa.i >= 0 ? l[mapa.i] : null; };
  function alternarDestino() {
    const p = puntoSel(), V2 = window.CaravanViaje, D0 = V2.destino;
    if (!p) return;
    if (D0 && (D0.id === p.id)) { V2.quitarDestino(); J.rotulo('Destino quitado', 1600); }
    else V2.ponerDestino({ x: p.x, y: p.y, r: p.r, nombre: p.nombre, id: p.id, tipo: CATS[mapa.cat].id });
    listaMapa(false);
  }
  // La lista de la categoría elegida, el texto del punto y el mapa centrado en él.
  function listaMapa(centrar = true) {
    const ul = $('mapa-lista');
    if (!ul) return;
    const cat = CATS[mapa.cat], pts = mapa.puntos[cat.id], D0 = window.CaravanViaje.destino;
    raiz.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-selected', String(+b.dataset.cat === mapa.cat)));
    const vacio = { misiones: 'Nada pendiente en carretera.', marcas: 'Toca el mapa para poner una marca (hasta 8).', ciudades: 'Aún no has visto ninguna ciudad.',
      wtf: 'Ningún campamento de WTF a la vista: están en los espacios Red Natura 2000.', gasolineras: 'Aún no has pasado junto a ninguna gasolinera.', otros: 'Aún no has descubierto otros sitios.' };
    ul.innerHTML = pts.length ? pts.map((p, i) => `<li><button type="button" data-i="${i}" class="${i === mapa.i ? 'sel' : ''}">${D0 && D0.id === p.id ? '📍 ' : ''}${p.nombre}${p.ficcion ? ' <em>ficción</em>' : ''}<small>${kmTexto(p.km)}</small></button></li>`).join('')
      : `<li class="mapa-vacio">${vacio[cat.id] || 'Nada por aquí.'}</li>`;
    ul.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
      if (mapa.i === +b.dataset.i) return alternarDestino();
      mapa.i = +b.dataset.i; listaMapa(true);
    }));
    const p = puntoSel(), sel = ul.querySelector('.sel');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
    const ir = $('mapa-ir'), borrar = $('mapa-borrar');
    ir.hidden = !p; borrar.hidden = !(p && p.marca);
    ir.textContent = p && D0 && D0.id === p.id ? '✕ Quitar destino' : '📍 Ir aquí';
    if (p) {
      const r = D0 && D0.id === p.id && J.enMundo ? window.CaravanViaje.rutaDesde(J.pos.x, J.pos.y) : null;
      $('mapa-info').textContent = `${textoPunto(p)}${p.km != null ? ` · A ${kmTexto(p.km)} en línea recta` : ''}${r ? ` · Por carretera: ${kmTexto(r.km)}${r.via ? `, por ${r.via}` : ''}` : ''}`;
      if (centrar) { mapa.cx = p.x * mapa.base.esc; mapa.cy = p.y * mapa.base.esc; mapa.zoom = Math.max(mapa.zoom, 2); }
    } else $('mapa-info').textContent = D0 ? `📍 Destino: ${D0.nombre}` : 'Elige un punto y pulsa A: el minimapa te marca el camino.';
    pintarMapa();
  }
  function zoomMapa(d) { mapa.zoom = Math.max(1, Math.min(4, d > 0 ? mapa.zoom * 2 : mapa.zoom / 2)); pintarMapa(); }
  function teclaMapa(n) {
    if (n === 'b' || n === 'menu' || n === 'mapa') return cerrar();
    const pts = mapa.puntos[CATS[mapa.cat].id];
    if (n === 'izquierda' || n === 'derecha') {
      mapa.cat = (mapa.cat + (n === 'derecha' ? 1 : CATS.length - 1)) % CATS.length;
      mapa.i = mapa.puntos[CATS[mapa.cat].id].length ? 0 : -1;
      return listaMapa(true);
    }
    if ((n === 'arriba' || n === 'abajo') && pts.length) {
      mapa.i = (Math.max(0, mapa.i) + (n === 'abajo' ? 1 : pts.length - 1) + (mapa.i < 0 && n === 'abajo' ? -1 : 0)) % pts.length;
      return listaMapa(true);
    }
    if (n === 'a') return alternarDestino();
    if (n === 'radio') { mapa.zoom = mapa.zoom >= 4 ? 1 : mapa.zoom * 2; pintarMapa(); }
    return undefined;
  }
  function pintarMapa() {
    const cv = $('mapa-pix');
    if (!cv) return;
    const M = V(), B = mapa.base, c = cv.getContext('2d'), z = mapa.zoom, E = 2 * z;   // px de pantalla por px del mapa
    mapa.pintado = Math.floor(mapa.t * 3);
    c.imageSmoothingEnabled = false;
    const vw = cv.width / E, vh = cv.height / E;
    mapa.cx = Math.max(vw / 2, Math.min(B.W - vw / 2, mapa.cx)); mapa.cy = Math.max(vh / 2, Math.min(B.H - vh / 2, mapa.cy));
    const x0 = mapa.cx - vw / 2, y0 = mapa.cy - vh / 2;
    mapa.vista = { x0, y0, E };
    c.fillStyle = PALETA[0]; c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(B.cv, x0, y0, vw, vh, 0, 0, cv.width, cv.height);
    // lo que no has visto, tapado (a cuadros en el borde, como un mapa a medio dibujar; la niebla va a 1 km por
    // píxel, igual que el mapa base)
    if (mapa.niebla) { const N = mapa.niebla, f = mapa.kmPx / 1000; c.drawImage(N.cv, x0 * f, y0 * f, vw * f, vh * f, 0, 0, cv.width, cv.height); }
    const aP = (x, y) => [Math.round((x * B.esc - x0) * E), Math.round((y * B.esc - y0) * E)];
    const visto = (x, y) => window.CaravanViaje.vistoEn(x, y);
    // nombres de las capitales (y de las ciudades grandes, de cerca), si ya las has visto
    for (const p of M.pueblos) {
      if (!p.capital && !(z >= 2 && p.pob > 40000) && !(z >= 4 && p.pob > 12000)) continue;
      if (!visto(p.x, p.y)) continue;
      const [x, y] = aP(p.x, p.y), e = z >= 4 ? 3 : 2;
      const w = anchoTexto(p.nombre, e);
      c.fillStyle = 'rgba(20,18,26,.75)'; c.fillRect(x - w / 2 - e, y - 9 * e - 1, w + 2 * e, 6 * e + 2);
      escribir(c, p.nombre, x - w / 2, y - 9 * e, p.capital ? PALETA[10] : PALETA[9], e);
    }
    // la IMT siempre; lo demás, si lo has descubierto
    for (const r of M.recintos.filter((q) => q.tipo === 'imt')) { const [x, y] = aP(r.x, r.y); c.fillStyle = PALETA[11]; c.fillRect(x - 5, y - 5, 10, 10); c.fillStyle = PALETA[13]; c.fillRect(x - 4, y - 4, 8, 8); escribir(c, 'I', x - 1, y - 2, '#fff'); }
    const V2 = window.CaravanViaje;
    for (const l of lugaresDescubiertos()) {
      const [x, y] = aP(l.x, l.y), ic = V2.icono(l.tipo);
      if (ic) c.drawImage(ic, x - 9, y - 9, 18, 18);
    }
    // el camino al destino (magenta, como en el minimapa), tus marcas, el destino y el punto elegido
    const D0 = V2.destino;
    if (D0 && J.enMundo) {
      const r = V2.rutaDesde(J.pos.x, J.pos.y);
      if (r) {
        c.lineJoin = 'round'; c.lineCap = 'round';
        for (const [ancho, color] of [[5, PALETA[11]], [3, '#ff3df0']]) {
          c.strokeStyle = color; c.lineWidth = ancho; c.setLineDash(r.recto ? [6, 5] : []);
          c.beginPath(); r.pts.forEach(([x, y], i) => { const [px, py] = aP(x, y); if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.stroke();
        }
        c.setLineDash([]);
      }
    }
    const chincheta = (x, y, color) => {
      c.fillStyle = PALETA[11]; c.fillRect(x - 5, y - 15, 11, 11); c.fillRect(x - 1, y - 5, 3, 6);
      c.fillStyle = color; c.fillRect(x - 4, y - 14, 9, 9); c.fillStyle = '#fff'; c.fillRect(x - 2, y - 12, 3, 3);
    };
    for (const m of V2.marcas) if (!D0 || D0.id !== m.id) { const [x, y] = aP(m.x, m.y); chincheta(x, y, '#b48cff'); }
    if (D0) { const [x, y] = aP(D0.x, D0.y); chincheta(x, y, '#ff3df0'); }
    const sel = mapa.puntos && mapa.i >= 0 ? mapa.puntos[CATS[mapa.cat].id][mapa.i] : null;
    if (sel && Math.floor(mapa.t * 3) % 2) { const [x, y] = aP(sel.x, sel.y); c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x - 11, y - 11, 22, 22); }
    // Bill, la furgo y tú
    const b = V2.bill;
    if (b) { const [x, y] = aP(b.x, b.y), [gx, gy] = aP(b.gs.x, b.gs.y); c.fillStyle = '#f08a24'; c.fillRect(gx - 3, gy - 3, 6, 6); c.fillRect(x - 4, y - 4, 8, 8); escribir(c, 'B', x - 1, y - 2, PALETA[11]); }
    if (J.furgoEnMundo && J.modo !== 'furgo') { const [x, y] = aP(J.furgo.x, J.furgo.y); c.fillStyle = PALETA[11]; c.fillRect(x - 5, y - 4, 10, 8); c.fillStyle = '#d8312a'; c.fillRect(x - 4, y - 3, 8, 6); }
    if (J.enMundo) {
      const yo = J.pos, [x, y] = aP(yo.x, yo.y), on = Math.floor(mapa.t * 3) % 2;
      c.fillStyle = on ? '#ffffff' : PALETA[11]; c.fillRect(x - 3, y - 3, 7, 7);
      c.fillStyle = on ? PALETA[11] : '#ffffff'; c.fillRect(x - 1, y - 1, 3, 3);
    }
    // escala
    const km = z >= 4 ? 10 : z >= 2 ? 20 : 50, w = km * 1000 / mapa.kmPx * E;
    c.fillStyle = PALETA[11]; c.fillRect(10, cv.height - 18, w + 4, 10);
    c.fillStyle = PALETA[9]; c.fillRect(12, cv.height - 14, w, 2);
    escribir(c, `${km} KM`, w + 20, cv.height - 18, PALETA[9], 2);
  }

  // ------------------------------------------------------------------ móvil (el de toda la vida)

  const movil = { sms: [], record: 0, vista: 'inicio', sel: 0, abierto: null, scroll: 0, llamada: null, snake: null };
  const CONTACTOS = [
    { id: 'pedro', nombre: 'Tio Pedro', lineas: ['¿Qué tal mi furgo? Ni un rasguño, ¿eh?', 'Si ves a Bill, dile que aún le debo la del año pasado.', 'No le metas gasoil del barato, que tose.'] },
    { id: 'bill', nombre: 'Bill el Puas', cabina: true },
    { id: 'wtf', nombre: 'WTF', si: 'wtf-conocido', lineas: ['Buzón de voz de WTF. Deje su mensaje después del cri-cri. Cri-cri.'] },
  ];
  const LCD = { w: 84, h: 48, fondo: '#a7c48f', tinta: '#1f2a1c' };

  function abrirMovil() {
    montar('movil', `<div class="movil-cuerpo"><div class="movil-marca">MICELIO</div>
      <div class="movil-lcd"><canvas id="movil-lcd" width="${LCD.w}" height="${LCD.h}"></canvas></div>
      <div class="movil-teclas">
        <button type="button" data-t="a" class="mt-ok">OK</button>
        <button type="button" data-t="b" class="mt-c">C</button>
        <button type="button" data-t="arriba" class="mt-ar">▲</button>
        <button type="button" data-t="abajo" class="mt-ab">▼</button>
        <button type="button" data-t="izquierda" class="mt-iz">◀</button>
        <button type="button" data-t="derecha" class="mt-de">▶</button>
      </div><button type="button" class="movil-guardar" data-cerrar>Guardar el móvil</button></div>`);
    raiz.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); teclaMovil(b.dataset.t); }));
    movil.vista = 'inicio'; movil.sel = 0;
    pintarMovil();
    return true;
  }
  function cobertura() {
    // Sin cobertura lejos de los pueblos grandes y cerca de SierraLAB (allí no llega nada).
    const M = V();
    if (!M || !J || !J.enMundo) return 4;
    const yo = J.pos, sl = M.lugares.find((l) => l.tipo === 'sierralab');
    if (sl && Math.hypot(sl.x - yo.x, sl.y - yo.y) < 15000 * M.k) return 0;
    const d = Math.min(...M.pueblos.map((p) => Math.hypot(p.x - yo.x, p.y - yo.y) / M.k));
    return d < 6000 ? 4 : d < 12000 ? 3 : d < 20000 ? 2 : d < 30000 ? 1 : 0;
  }
  function teclaMovil(n) {
    if (n === 'movil' || n === 'menu') return cerrar();
    const v = movil.vista;
    if (v === 'snake') return teclaSnake(n);
    if (n === 'b') {
      if (v === 'inicio') return cerrar();
      movil.vista = v === 'sms' ? 'mensajes' : v === 'llamada' ? 'contactos' : v === 'menu' ? 'inicio' : 'menu';
      movil.sel = 0; movil.scroll = 0; movil.llamada = null;
      return pintarMovil();
    }
    if (v === 'inicio' && n === 'a') { movil.vista = 'menu'; movil.sel = 0; }
    else if (v === 'menu' || v === 'mensajes' || v === 'contactos') {
      const n_ = v === 'menu' ? 4 : v === 'mensajes' ? movil.sms.length : CONTACTOS.length;
      if (n === 'arriba') movil.sel = (movil.sel + n_ - 1) % Math.max(1, n_);
      if (n === 'abajo') movil.sel = (movil.sel + 1) % Math.max(1, n_);
      if (n === 'a') {
        if (v === 'menu') { movil.vista = ['mensajes', 'contactos', 'snake', 'reloj'][movil.sel]; movil.sel = 0; if (movil.vista === 'snake') nuevaSnake(); }
        else if (v === 'mensajes' && movil.sms.length) { movil.abierto = movil.sms[movil.sel]; movil.abierto.leido = true; movil.vista = 'sms'; movil.scroll = 0; }
        else if (v === 'contactos') llamar(CONTACTOS[movil.sel]);
      }
    } else if (v === 'sms') {
      if (n === 'abajo') movil.scroll += 1; if (n === 'arriba') movil.scroll = Math.max(0, movil.scroll - 1);
    }
    pintarMovil();
  }
  function llamar(ct) {
    movil.vista = 'llamada';
    let resp;
    if (ct.cabina) resp = 'El numero de Bill solo coge llamadas de cabina. Manias suyas. Busca una gasolinera.';
    else if (!cobertura()) resp = 'Sin cobertura.';
    else if (ct.si && !J.tiene(ct.si)) resp = 'Numero desconocido.';
    else resp = ct.lineas[Math.floor(Math.random() * ct.lineas.length)];
    movil.llamada = { ct, t: 0, resp };
  }
  function actualizarMovil(dt) {
    if (movil.llamada) { movil.llamada.t += dt; pintarMovil(); }
    if (movil.vista === 'snake') pasoSnake(dt);
  }
  function pintarMovil() {
    const cv = $('movil-lcd');
    if (!cv) return;
    const c = cv.getContext('2d'), T = LCD.tinta;
    c.fillStyle = LCD.fondo; c.fillRect(0, 0, LCD.w, LCD.h);
    const v = movil.vista, cie = C();
    const titulo = (t) => { c.fillStyle = T; c.fillRect(0, 0, LCD.w, 7); escribir(c, t, 2, 1, LCD.fondo); };
    const lista = (items) => {
      const ini = Math.max(0, Math.min(movil.sel - 3, items.length - 5));
      items.slice(ini, ini + 5).forEach((t, i) => {
        const y = 9 + i * 7, s = ini + i === movil.sel;
        if (s) { c.fillStyle = T; c.fillRect(0, y - 1, LCD.w, 7); }
        escribir(c, t.slice(0, 20), 2, y, s ? LCD.fondo : T);
      });
    };
    if (v === 'inicio') {
      const cob = cobertura();
      for (let i = 0; i < 4; i++) if (i < cob) { c.fillStyle = T; c.fillRect(1 + i * 2, 6 - i - 1, 1, i + 1); }
      c.fillStyle = T; c.fillRect(LCD.w - 9, 1, 7, 4); c.fillRect(LCD.w - 2, 2, 1, 2); c.fillStyle = LCD.fondo; c.fillRect(LCD.w - 8, 2, 2, 2);
      if (movil.sms.some((m) => !m.leido)) { c.fillStyle = T; c.fillRect(38, 1, 8, 5); c.fillStyle = LCD.fondo; c.fillRect(39, 2, 6, 3); c.fillStyle = T; c.fillRect(40, 3, 1, 1); c.fillRect(43, 3, 1, 1); c.fillRect(41, 4, 2, 1); }
      const h = cie && cie.t !== null ? cie.hora() : '--:--';
      escribir(c, h, (LCD.w - anchoTexto(h, 3)) / 2, 11, T, 3);
      const d = cie && cie.t !== null ? cie.hoy().txt : '';
      escribir(c, d, (LCD.w - anchoTexto(d)) / 2, 31, T);
      escribir(c, 'MENU', (LCD.w - anchoTexto('MENU')) / 2, 41, T);
      if (!cob) escribir(c, 'SIN RED', 10, 1, T);
    } else if (v === 'menu') {
      titulo('MENU'); lista(['1 MENSAJES', '2 CONTACTOS', '3 SNAKE', '4 RELOJ']);
    } else if (v === 'mensajes') {
      titulo(`MENSAJES ${movil.sms.length}`);
      if (!movil.sms.length) escribir(c, 'SIN MENSAJES', 2, 20, T);
      else lista(movil.sms.map((m) => `${m.leido ? ' ' : '*'}${m.de}`));
    } else if (v === 'sms') {
      const m = movil.abierto;
      titulo(m.de.slice(0, 19));
      const lineas = [cie ? `${cie.hora(m.t)} ${cie.local(m.t).dia}/${cie.local(m.t).mes + 1}` : '', ...partir(m.texto, 20)];
      lineas.slice(movil.scroll, movil.scroll + 6).forEach((l, i) => escribir(c, l, 2, 9 + i * 6, T));
    } else if (v === 'contactos') {
      titulo('CONTACTOS'); lista(CONTACTOS.map((ct) => ct.nombre));
    } else if (v === 'llamada') {
      const L_ = movil.llamada;
      titulo(L_.ct.nombre);
      if (L_.t < 1.8) escribir(c, `LLAMANDO${'.'.repeat(1 + Math.floor(L_.t * 3) % 3)}`, 2, 20, T);
      else partir(L_.resp, 20).slice(0, 6).forEach((l, i) => escribir(c, l, 2, 9 + i * 6, T));
    } else if (v === 'reloj') {
      titulo('RELOJ');
      if (cie && cie.t !== null) {
        escribir(c, cie.hora(), (LCD.w - anchoTexto(cie.hora(), 2)) / 2, 10, T, 2);
        const g = J.geo();
        if (g) {
          const sp = cie.salidaPuesta('sol', cie.t, g.lat, g.lng), l = cie.luna(cie.t, g.lat, g.lng);
          escribir(c, `SOL ${sp.sale ? cie.hora(sp.sale) : '--:--'}-${sp.pone ? cie.hora(sp.pone) : '--:--'}`, 2, 26, T);
          escribir(c, `LUNA ${Math.round(l.ilum * 100)}% ${l.creciente ? 'CREC' : 'MENG'}`, 2, 33, T);
        }
        escribir(c, cie.hoy().txt, 2, 41, T);
      }
    } else if (v === 'snake') pintarSnake(c);
  }

  // Snake, como el de siempre: casillas de 3 px, se acelera con cada bocado.
  const SN = { cols: 27, filas: 12, x0: 1, y0: 9, k: 3 };
  function nuevaSnake() {
    movil.snake = { cuerpo: [[6, 6], [5, 6], [4, 6]], dir: [1, 0], sig: [1, 0], comida: null, t: 0, ritmo: 0.16, puntos: 0, fin: false };
    ponerComida();
  }
  function ponerComida() {
    const s = movil.snake;
    do s.comida = [Math.floor(Math.random() * SN.cols), Math.floor(Math.random() * SN.filas)];
    while (s.cuerpo.some(([x, y]) => x === s.comida[0] && y === s.comida[1]));
  }
  function teclaSnake(n) {
    const s = movil.snake;
    if (n === 'b') { movil.vista = 'menu'; movil.sel = 2; return pintarMovil(); }
    if (s.fin) { if (n === 'a') nuevaSnake(); return pintarMovil(); }
    const d = { arriba: [0, -1], abajo: [0, 1], izquierda: [-1, 0], derecha: [1, 0] }[n];
    if (d && (d[0] !== -s.dir[0] || d[1] !== -s.dir[1])) s.sig = d;
  }
  function pasoSnake(dt) {
    const s = movil.snake;
    if (!s || s.fin) return;
    s.t += dt;
    if (s.t < s.ritmo) return;
    s.t = 0; s.dir = s.sig;
    const [hx, hy] = s.cuerpo[0], nx = hx + s.dir[0], ny = hy + s.dir[1];
    if (nx < 0 || ny < 0 || nx >= SN.cols || ny >= SN.filas || s.cuerpo.some(([x, y]) => x === nx && y === ny)) {
      s.fin = true; movil.record = Math.max(movil.record, s.puntos); pintarMovil(); return;
    }
    s.cuerpo.unshift([nx, ny]);
    if (nx === s.comida[0] && ny === s.comida[1]) { s.puntos += 1; s.ritmo = Math.max(0.07, s.ritmo - 0.006); ponerComida(); }
    else s.cuerpo.pop();
    pintarMovil();
  }
  function pintarSnake(c) {
    const s = movil.snake, T = LCD.tinta;
    escribir(c, `${s.puntos}`, 2, 1, T);
    const rec = `REC ${movil.record}`;
    escribir(c, rec, LCD.w - anchoTexto(rec) - 2, 1, T);
    c.fillStyle = T; c.fillRect(0, 7, LCD.w, 1); c.fillRect(0, LCD.h - 1, LCD.w, 1); c.fillRect(0, 7, 1, LCD.h - 7); c.fillRect(LCD.w - 1, 7, 1, LCD.h - 7);
    for (const [x, y] of s.cuerpo) c.fillRect(SN.x0 + x * SN.k, SN.y0 + y * SN.k, SN.k - 1, SN.k - 1);
    const [fx, fy] = s.comida;
    c.fillRect(SN.x0 + fx * SN.k + 1, SN.y0 + fy * SN.k, 1, 1); c.fillRect(SN.x0 + fx * SN.k, SN.y0 + fy * SN.k + 1, 1, 1); c.fillRect(SN.x0 + fx * SN.k + 2, SN.y0 + fy * SN.k + 1, 1, 1); c.fillRect(SN.x0 + fx * SN.k + 1, SN.y0 + fy * SN.k + 2, 1, 1);
    if (s.fin) { c.fillStyle = LCD.fondo; c.fillRect(14, 18, 56, 15); escribir(c, 'FIN DEL JUEGO', 16, 19, T); escribir(c, 'OK: OTRA', 26, 26, T); }
  }

  // SMS que llegan (Bill, el INABA…): se guardan con la partida y avisan con un sobre.
  function sms(de, texto) {
    const t = C() && C().t !== null ? C().t : Date.now();
    movil.sms.unshift({ de, texto, t, leido: false });
    movil.sms = movil.sms.slice(0, 30);
    const el = $('sms-aviso');
    if (el) { el.textContent = `✉ SMS de ${de} · T para leer`; el.classList.add('visible'); clearTimeout(sms.timer); sms.timer = setTimeout(() => el.classList.remove('visible'), 3600); }
    if (abierta === 'movil') pintarMovil();
  }

  // ------------------------------------------------------------------ mirar al cielo

  const cielo = { az: 180, foco: 'sol', desfase: 0 };
  function abrirCielo() {
    const cie = C(), g = J && J.geo();
    if (!cie || !g) { if (J) J.rotulo('Desde aquí no se ve el cielo'); return false; }
    if (!J.alAireLibre) { J.rotulo('Aquí dentro no se ve el cielo. Sal fuera.'); return false; }
    cielo.desfase = 0;
    const s = cie.sol(cie.t, g.lat, g.lng), l = cie.luna(cie.t, g.lat, g.lng);
    cielo.foco = s.alt > -3 ? 'sol' : 'luna';
    cielo.az = cielo.foco === 'sol' ? s.az : l.az;
    montar('cielo', `<div class="cielo-cabecera"><b>Mirar al cielo</b><span id="cielo-cuando"></span><button type="button" data-cerrar title="Cerrar (B)">✕</button></div>
      <canvas id="cielo-vista" width="240" height="120"></canvas>
      <div class="cielo-botones"><button type="button" data-c="izquierda">◀ girar</button><button type="button" data-c="a">Sol / Luna</button>
        <button type="button" data-c="abajo">−1 h</button><button type="button" data-c="arriba">+1 h</button><button type="button" data-c="ahora">ahora</button><button type="button" data-c="derecha">girar ▶</button></div>
      <div id="cielo-datos" class="cielo-datos"></div>
      <div class="cielo-mes"><b>La Luna este mes</b> <small>(cada día a las 22:00; toca uno para verlo)</small><div id="cielo-dias" class="cielo-dias"></div><p id="cielo-fases"></p></div>
      <p class="cielo-nota">Calculado para la fecha del juego y el sitio donde estás, con las fórmulas de baja precisión de Meeus (Astronomical Algorithms): décimas de grado como mucho. El Sol y la Luna se dibujan más grandes de lo que se ven.</p>`);
    raiz.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => (b.dataset.c === 'ahora' ? (cielo.desfase = 0, pintarCielo()) : teclaCielo(b.dataset.c))));
    pintarMes();
    pintarCielo();
    return true;
  }
  function teclaCielo(n) {
    if (n === 'b' || n === 'menu' || n === 'cielo') return cerrar();
    if (n === 'izquierda') cielo.az -= 15;
    if (n === 'derecha') cielo.az += 15;
    if (n === 'arriba') cielo.desfase += 60;
    if (n === 'abajo') cielo.desfase -= 60;
    if (n === 'a') {
      cielo.foco = cielo.foco === 'sol' ? 'luna' : 'sol';
      const cie = C(), g = J.geo(), ms = cie.t + cielo.desfase * 60000;
      cielo.az = (cielo.foco === 'sol' ? cie.sol(ms, g.lat, g.lng) : cie.luna(ms, g.lat, g.lng)).az;
    }
    pintarCielo();
  }
  function pintarCielo() {
    const cv = $('cielo-vista');
    if (!cv) return;
    const cie = C(), g = J.geo(), t0 = cie.t, ms = t0 + cielo.desfase * 60000;
    cie.poner(ms);
    const { sol: s, luna: l } = cie.dibujarCielo(cv, cielo.az, g, cielo.foco);
    const sps = cie.salidaPuesta('sol', ms, g.lat, g.lng), spl = cie.salidaPuesta('luna', ms, g.lat, g.lng);
    const h = (x) => (x ? cie.hora(x) : 'no ese día');
    const deg = (x) => cie.grados(x);
    $('cielo-cuando').textContent = `${cie.fecha(ms)} · ${cie.hora(ms)} (${cie.local(ms).zona})${cielo.desfase ? ` · vista ${cielo.desfase > 0 ? '+' : ''}${cielo.desfase / 60} h` : ''}`;
    $('cielo-datos').innerHTML = `
      <p><b>☀ Sol</b> · altura ${deg(s.alt)}, acimut ${deg(s.az)} (${cie.rumbo(s.az)}) · sale ${h(sps.sale)} · se pone ${h(sps.pone)}</p>
      <p><b>☾ Luna</b> · ${cie.nombreFase(l)}, ${cie.pct(l.ilum)} iluminada · altura ${deg(l.alt)}, acimut ${deg(l.az)} (${cie.rumbo(l.az)}) · sale ${h(spl.sale)} · se pone ${h(spl.pone)}</p>
      <p class="cielo-donde">Desde ${g.lat.toFixed(2).replace('.', ',')}° N, ${Math.abs(g.lng).toFixed(2).replace('.', ',')}° ${g.lng < 0 ? 'O' : 'E'}: donde estás en el mapa del juego.</p>`;
    cie.poner(t0);
  }
  function pintarMes() {
    const cie = C(), caja = $('cielo-dias');
    if (!caja) return;
    const l0 = cie.local(cie.t), z = cie.local(cie.t).zona === 'CEST' ? 2 : 1;
    caja.innerHTML = '';
    for (let i = 0; i < 30; i++) {
      const ms = Date.UTC(l0.año, l0.mes, l0.dia + i, 22) - z * 3600000, g = J.geo(), lu = cie.luna(ms, g.lat, g.lng), d = cie.local(ms);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cielo-dia';
      b.title = `${cie.fecha(ms)}: ${cie.nombreFase(lu)}, ${cie.pct(lu.ilum)}`;
      const cv = document.createElement('canvas'); cv.width = 13; cv.height = 13; cie.disco(cv, lu);
      b.appendChild(cv); b.appendChild(document.createTextNode(String(d.dia)));
      b.addEventListener('click', () => { cielo.desfase = Math.round((ms - cie.t) / 60000); cielo.foco = 'luna'; cielo.az = cie.luna(ms, g.lat, g.lng).az; pintarCielo(); });
      caja.appendChild(b);
    }
    const fases = cie.proximasFases(cie.t, 30);
    $('cielo-fases').textContent = fases.map((f) => `${f.nombre}: ${cie.local(f.ms).dia}/${cie.local(f.ms).mes + 1} hacia las ${cie.hora(f.ms).slice(0, 2)} h`).join(' · ');
  }

  // Lo mismo en texto, para la terminal (sol, luna).
  function textoCielo(que) {
    const cie = C(), g = J && J.geo();
    if (!cie || !g || cie.t === null) return 'Sin datos del cielo.';
    if (que === 'luna') {
      const l = cie.luna(cie.t, g.lat, g.lng), sp = cie.salidaPuesta('luna', cie.t, g.lat, g.lng);
      return `${cie.fecha()} ${cie.hora()}\nLuna: ${cie.nombreFase(l)}, ${cie.pct(l.ilum)} iluminada\naltura ${cie.grados(l.alt, 1)}  acimut ${cie.grados(l.az, 1)} (${cie.rumbo(l.az)})\nsale ${sp.sale ? cie.hora(sp.sale) : '--:--'}  se pone ${sp.pone ? cie.hora(sp.pone) : '--:--'}\ndistancia ${Math.round(l.km).toLocaleString('es-ES')} km`;
    }
    const s = cie.sol(cie.t, g.lat, g.lng), sp = cie.salidaPuesta('sol', cie.t, g.lat, g.lng);
    return `${cie.fecha()} ${cie.hora()}\nSol: altura ${cie.grados(s.alt, 1)}  acimut ${cie.grados(s.az, 1)} (${cie.rumbo(s.az)})\nsale ${sp.sale ? cie.hora(sp.sale) : '--:--'}  se pone ${sp.pone ? cie.hora(sp.pone) : '--:--'}\ndeclinación ${cie.grados(s.dec, 2)}`;
  }

  return {
    conectar(api) { J = api; },
    abrir,
    cerrar,
    tecla,
    actualizar,
    sms,
    textoCielo,
    escribir,
    get abierta() { return abierta; },
    guardar: () => ({ sms: movil.sms, record: movil.record, libreta: libreta.notas }),
    cargar(p) {
      if (p && Array.isArray(p.sms)) { movil.sms = p.sms.slice(0, 30); movil.record = p.record || 0; }
      libreta.notas = p && Array.isArray(p.libreta) ? p.libreta.slice(-120) : [];
    },
    apuntar,
    get libreta() { return libreta.notas; },
    get movil() { return movil; },
  };
})();
