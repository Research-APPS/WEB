// CAR(A)VAN · terminal simulado (shell de Linux de juguete) con ssh a la IMT.
// No ejecuta nada de verdad: las máquinas y sus archivos están en datos.js (CARAVAN.red).
// El botón «Informático AIRAM» lleva a /tecnologia/informatica/#<último comando>, y `man` lee esa misma ontología.
window.CaravanTerminal = (() => {
  'use strict';

  const D = window.CARAVAN;
  const AYUDA = '/tecnologia/informatica/';
  const TERMINOS = {      // comando → id del término en la ontología
    ls: 'ls', cd: 'cd', pwd: 'pwd', cat: 'cat', whoami: 'whoami', history: 'history', who: 'who', write: 'write',
    talk: 'write', man: 'man', clear: 'clear', exit: 'exit', logout: 'exit', sudo: 'sudo', ssh: 'ssh', ping: 'ping',
    sh: 'ejecutable', bash: 'ejecutable', './': 'ejecutable', tab: 'autocompletado',
  };
  const AYUDA_TEXTO = [
    'Órdenes que entiende esta máquina:',
    '  ls [-a] [-l] [ruta]   lista archivos (-a: también los ocultos · -l: permisos)',
    '  cd [ruta]          cambia de directorio (cd .. sube uno)',
    '  pwd                dice dónde estás',
    '  cat archivo        enseña un archivo',
    '  ./programa         ejecuta un programa (los que llevan x en ls -l)',
    '  history            últimas órdenes',
    '  whoami · hostname  quién eres · qué máquina es',
    '  ping máquina       ¿está viva en la red?',
    '  ssh usuario@máquina   entra en otra máquina',
    '  who · write usuario   quién está conectado · escribirle',
    '  man orden          manual (lo explica el informático de AIRAM)',
    '  sol · luna         dónde están ahora mismo (no es de Linux: lo calcula esta máquina)',
    '  clear · exit',
    '',
    'Tab completa la orden o el archivo; si hay varios, pulsa Tab otra vez para pasar al siguiente.',
    '↑ ↓ recuperan órdenes anteriores.',
  ].join('\n');

  // Teclado de la pantalla, para jugar sin teclado físico. «inserta» deja la orden escrita para completarla.
  const ORDENES_BOTON = [
    ['ls', 'ejecuta'], ['ls -a', 'ejecuta'], ['ls -l', 'ejecuta'], ['cd ', 'inserta'], ['cd ..', 'ejecuta'],
    ['cat ', 'inserta'], ['./', 'inserta'], ['sudo ', 'inserta'], ['ssh ', 'inserta'], ['ping ', 'inserta'],
    ['who', 'ejecuta'], ['write ', 'inserta'], ['man ', 'inserta'], ['history', 'ejecuta'], ['help', 'ejecuta'],
    ['clear', 'ejecuta'], ['exit', 'ejecuta'],
  ];
  const TECLAS_BOTON = [
    ['tab', '⇥ Tab'], ['arriba', '↑'], ['abajo', '↓'], ['palabra', '⌫ palabra'], ['borrar', '✕ línea'],
    ['teclado', '⌨ teclado'], ['enter', '⏎ Enter'],
  ];

  let el, salida, entrada, promptEl, airam, juego;
  let abierto = false, ocupado = false, sesiones = [], historial = [], hIdx = 0, pidiendoClave = null, ontologia = null;
  let tabulando = null, musica = null;

  const $ = (id) => document.getElementById(id);
  const sesion = () => sesiones[sesiones.length - 1];
  const maquina = () => D.red[sesion().host];
  const home = () => `/home/${sesion().usuario}`;

  function crear() {
    el = document.createElement('div');
    el.id = 'terminal';
    el.className = 'terminal';
    el.hidden = true;
    el.innerHTML = `
      <div class="t-barra">
        <span id="t-titulo">Terminal</span>
        <a id="t-airam" class="t-airam" target="_blank" rel="noopener" href="${AYUDA}#terminal">🧑‍💻 Informático AIRAM</a>
        <button id="t-cerrar" type="button" aria-label="Cerrar el terminal">✕</button>
      </div>
      <pre id="t-salida" class="t-salida" aria-live="polite"></pre>
      <div class="t-linea"><span id="t-prompt"></span><input id="t-entrada" autocomplete="off" autocapitalize="off"
        autocorrect="off" spellcheck="false" enterkeyhint="send" aria-label="Orden"></div>
      <div class="t-teclas">${TECLAS_BOTON.map(([k, t]) => `<button type="button" data-tecla="${k}">${t}</button>`).join('')}</div>
      <div class="t-atajos">${ORDENES_BOTON
        .map(([c, modo]) => `<button type="button" data-orden="${c}" data-modo="${modo}">${c.trim()}</button>`).join('')}</div>`;
    document.body.appendChild(el);
    salida = $('t-salida'); entrada = $('t-entrada'); promptEl = $('t-prompt'); airam = $('t-airam');
    $('t-cerrar').addEventListener('click', cerrar);
    el.addEventListener('click', (e) => { if (e.target === el || e.target === salida) entrada.focus(); });
    // Los botones no roban el foco: si el teclado del móvil está abierto, sigue abierto; si no, no se abre.
    el.querySelectorAll('.t-atajos button, .t-teclas button').forEach((b) => b.addEventListener('mousedown', (e) => e.preventDefault()));
    el.querySelectorAll('.t-atajos button').forEach((b) => b.addEventListener('click', () => {
      const o = b.dataset.orden;
      if (pidiendoClave || ocupado) return;
      if (b.dataset.modo === 'ejecuta') { entrada.value = ''; ejecutarLinea(o); return; }
      const v = entrada.value.trim();
      // Vacía: la orden. «./»: se añade a lo escrito. Otra orden con algo escrito: va delante (cat + notas.txt).
      if (!v) entrada.value = o;
      else if (o === './') entrada.value = `${v} ./`;
      else entrada.value = `${o}${v} `;
      tabulando = null;
    }));
    el.querySelectorAll('.t-teclas button').forEach((b) => b.addEventListener('click', () => tecla(b.dataset.tecla)));
    entrada.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); tecla('enter'); }
      else if (e.key === 'Tab') { e.preventDefault(); tecla('tab'); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); tecla('arriba'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); tecla('abajo'); }
      else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); salida.textContent = ''; }
      else if (e.key === 'c' && e.ctrlKey) { e.preventDefault(); escribir(`${promptEl.textContent}${entrada.value}^C`); entrada.value = ''; }
    });
    entrada.addEventListener('input', () => { tabulando = null; });
  }

  function tecla(k) {
    if (k === 'teclado') { entrada.focus(); return; }
    if (ocupado) return;
    if (k === 'enter') { const v = entrada.value; entrada.value = ''; tabulando = null; ejecutarLinea(v); return; }
    if (pidiendoClave) { if (k === 'borrar' || k === 'palabra') entrada.value = ''; return; }
    if (k === 'tab') { completar(); return; }
    tabulando = null;
    if (k === 'arriba') { hIdx = Math.max(0, hIdx - 1); entrada.value = historial[hIdx] || ''; }
    else if (k === 'abajo') { hIdx = Math.min(historial.length, hIdx + 1); entrada.value = historial[hIdx] || ''; }
    else if (k === 'borrar') entrada.value = '';
    else if (k === 'palabra') entrada.value = entrada.value.replace(/\S*\s*$/, '');
  }

  // Tab: completa la orden (primera palabra) o la ruta. Con varias opciones las lista y, pulsando otra vez, va
  // pasando de una a otra. Los ocultos solo salen si lo que escribes empieza por punto, como en bash.
  function completar() {
    const v = entrada.value;
    if (tabulando && v === tabulando.ultimo) {
      tabulando.i = (tabulando.i + 1) % tabulando.opciones.length;
      entrada.value = tabulando.ultimo = tabulando.base + tabulando.opciones[tabulando.i];
      return;
    }
    const [, antes, palabra] = v.match(/^(.*?)(\S*)$/);
    const orden = antes.trim().split(/\s+/)[0];
    let opciones;
    const nombres = antes.trim() === orden ? nombresPara(orden, palabra) : null;
    if (!antes.trim() && !palabra.includes('/')) {
      opciones = Object.keys(ORDENES).filter((o) => o.startsWith(palabra)).sort().map((o) => `${o} `);
    } else if (nombres) {
      opciones = nombres.lista.filter((n) => n.startsWith(nombres.prefijo)).sort().map((n) => `${nombres.pone}${n} `);
    } else {
      const corte = palabra.lastIndexOf('/');
      const dirTexto = corte >= 0 ? palabra.slice(0, corte + 1) : '';
      const pref = palabra.slice(corte + 1);
      const dir = dirTexto ? normalizar(dirTexto) : sesion().cwd;
      if (!esDir(dir)) return;
      const base = dir === '/' ? '' : dir;
      let hs = hijos(dir).filter((h) => h.startsWith(pref) && (pref.startsWith('.') || !h.startsWith('.')));
      if (orden === 'cd') hs = hs.filter((h) => h.endsWith('/'));
      if (!antes.trim() || orden === 'sh' || orden === 'bash') hs = hs.filter((h) => h.endsWith('/') || esPrograma(`${base}/${h}`));
      opciones = hs.map((h) => `${dirTexto}${h}${h.endsWith('/') ? '' : ' '}`);
    }
    if (!opciones.length) return;
    if (opciones.length === 1) { entrada.value = antes + opciones[0]; tabulando = null; return; }
    escribir(`${promptEl.textContent}${v}\n${opciones.map((o) => o.trim().split('/').filter(Boolean).pop() + (o.endsWith('/') ? '/' : '')).join('  ')}`);
    tabulando = { base: antes, opciones, i: 0 };
    entrada.value = tabulando.ultimo = antes + opciones[0];
    enlazar('autocompletado');
  }

  function abrir(host, ctxJuego) {
    if (!el) crear();
    juego = ctxJuego;
    sesiones = [{ host, usuario: D.red[host].usuario, cwd: `/home/${D.red[host].usuario}` }];
    salida.textContent = '';
    escribir(`Debian GNU/Linux · ${host}\nÚltimo acceso: hoy, desde el sofá.\nEscribe help si no sabes por dónde empezar.\n`);
    abierto = true; el.hidden = false;
    pintarPrompt(); enlazar('terminal');
    setTimeout(() => entrada.focus(), 30);
  }

  function cerrar() {
    abierto = false; pidiendoClave = null; ocupado = false; musica = null; tabulando = null;
    if (el) { el.hidden = true; entrada.type = 'text'; entrada.blur(); }
  }

  function escribir(texto) {
    salida.textContent += texto.endsWith('\n') ? texto : `${texto}\n`;
    salida.scrollTop = salida.scrollHeight;
  }

  function pintarPrompt() {
    if (pidiendoClave) { promptEl.textContent = `${pidiendoClave.usuario}@${pidiendoClave.host}'s password: `; return; }
    const s = sesion(), corto = s.host.split('.')[0];
    const ruta = s.cwd === home() ? '~' : s.cwd.startsWith(`${home()}/`) ? `~${s.cwd.slice(home().length)}` : s.cwd;
    promptEl.textContent = `${s.usuario}@${corto}:${ruta}$ `;
    $('t-titulo').textContent = `${s.usuario}@${s.host}`;
  }

  function enlazar(id) { airam.href = `${AYUDA}#${id}`; airam.title = `Qué es «${id}», según el informático de AIRAM`; }

  // ------------------------------------------------------------------ sistema de archivos

  function normalizar(ruta) {
    const s = sesion();
    let r = (ruta || '').trim();
    if (!r || r === '~') return home();
    if (r.startsWith('~/')) r = home() + r.slice(1);
    else if (!r.startsWith('/')) r = `${s.cwd}/${r}`;
    const partes = [];
    for (const p of r.split('/')) {
      if (!p || p === '.') continue;
      if (p === '..') partes.pop(); else partes.push(p);
    }
    return `/${partes.join('/')}`;
  }
  const fs = () => maquina().fs;
  const esArchivo = (p) => Object.prototype.hasOwnProperty.call(fs(), p);
  const esDir = (p) => p === '/' || Object.keys(fs()).some((k) => k.startsWith(`${p}/`));
  const esPrograma = (p) => !!(maquina().programas && maquina().programas[p]);

  function hijos(dir) {
    const pref = dir === '/' ? '/' : `${dir}/`, out = new Set();
    for (const k of Object.keys(fs())) {
      if (!k.startsWith(pref)) continue;
      const resto = k.slice(pref.length), i = resto.indexOf('/');
      out.add(i < 0 ? resto : `${resto.slice(0, i)}/`);
    }
    return [...out].sort((a, b) => a.replace(/^\./, '').localeCompare(b.replace(/^\./, '')));
  }

  // ------------------------------------------------------------------ órdenes

  function ejecutarLinea(linea) {
    if (ocupado) return;
    if (pidiendoClave) { comprobarClave(linea); return; }
    const s = sesion();
    escribir(`${promptEl.textContent}${linea}`);
    const texto = linea.trim();
    if (!texto) return;
    historial.push(texto); hIdx = historial.length;
    const [orden, ...args] = texto.split(/\s+/);
    enlazar(TERMINOS[orden] || 'comando');
    const f = ORDENES[orden];
    if (f) f(args, s);
    else if (orden.includes('/')) lanzar(orden);
    else escribir(`bash: ${orden}: orden no encontrada${esPrograma(normalizar(orden)) ? `. ¿Querías decir ./${orden}?` : ''}`);
    if (abierto) pintarPrompt();
  }

  const ORDENES = {
    help: () => escribir(AYUDA_TEXTO),
    ayuda: () => escribir(AYUDA_TEXTO),
    pwd: (a, s) => escribir(s.cwd),
    whoami: (a, s) => escribir(s.usuario),
    hostname: (a, s) => escribir(s.host),
    uname: (a, s) => escribir(a.includes('-a') ? `Linux ${s.host.split('.')[0]} 5.10.0 x86_64 GNU/Linux` : 'Linux'),
    date: () => escribir(new Date().toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'medium' })),
    sol: () => escribir(window.CaravanPantallas ? window.CaravanPantallas.textoCielo('sol') : 'Sin datos del cielo.'),
    luna: () => escribir(window.CaravanPantallas ? window.CaravanPantallas.textoCielo('luna') : 'Sin datos del cielo.'),
    echo: (a) => escribir(a.join(' ')),
    clear: () => { salida.textContent = ''; },
    history: () => escribir(historial.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n')),
    ls(args, s) {
      const ocultos = args.some((x) => /^-[a-z]*a/.test(x));
      const largo = args.some((x) => /^-[a-z]*l/.test(x));
      const rutas = args.filter((x) => !x.startsWith('-'));
      const p = normalizar(rutas[0] || s.cwd);
      if (largo) enlazar('permisos');
      if (esArchivo(p)) { escribir(largo ? lineaLarga(p, p.split('/').pop(), s) : p.split('/').pop()); return; }
      if (!esDir(p)) { escribir(`ls: no se puede acceder a '${rutas[0]}': No existe el archivo o el directorio`); return; }
      const lista = hijos(p).filter((n) => ocultos || !n.startsWith('.'));
      const todos = ocultos ? ['./', '../', ...lista] : lista;
      if (!largo) { escribir(todos.join('  ') || ''); return; }
      const base = p === '/' ? '' : p;
      escribir([`total ${todos.length * 4}`, ...todos.map((n) => lineaLarga(`${base}/${n.replace(/\/$/, '')}`, n, s))].join('\n'));
    },
    cd(args, s) {
      const p = normalizar(args[0]);
      if (esDir(p)) s.cwd = p;
      else if (esArchivo(p)) escribir(`bash: cd: ${args[0]}: No es un directorio`);
      else escribir(`bash: cd: ${args[0]}: No existe el archivo o el directorio`);
    },
    cat(args) {
      if (!args.length) { escribir('cat: falta el archivo. Prueba: cat notas.txt'); return; }
      for (const a of args) {
        const p = normalizar(a);
        if (esArchivo(p)) escribir(fs()[p]);
        else if (esDir(p)) escribir(`cat: ${a}: Es un directorio`);
        else escribir(`cat: ${a}: No existe el archivo o el directorio`);
      }
    },
    ping(args) {
      const host = resolver(args[0]);
      if (!args[0]) { escribir('ping: falta la máquina. Prueba: ping localhost'); return; }
      const silencio = (D.red[sesiones[0].host].silenciosas || {})[args[0]];
      if (!host && silencio) {
        escribir(`PING ${args[0]} (${ipDe(args[0]) || '0.0.0.0'}) 56(84) bytes de datos.`);
        escribir(`--- ${args[0]} ---\n3 paquetes enviados, 0 recibidos, 100 % perdidos`);
        escribir(silencio);
        return;
      }
      if (!host) { escribir(`ping: ${args[0]}: Nombre o servicio desconocido`); return; }
      const ip = host === 'localhost' ? '127.0.0.1' : (ipDe(host) || '10.0.0.1');
      escribir(`PING ${args[0]} (${ip}) 56(84) bytes de datos.`);
      escribir([1, 2, 3].map((n) => `64 bytes de ${ip}: icmp_seq=${n} ttl=64 tiempo=${(27 + Math.random()).toFixed(1)} ms`).join('\n'));
      escribir(`--- ${args[0]} ---\n3 paquetes enviados, 3 recibidos, 0 % perdidos`);
    },
    ssh(args, s) {
      const destino = args.find((x) => !x.startsWith('-'));
      if (!destino || !destino.includes('@')) { escribir('Uso: ssh usuario@máquina'); return; }
      if (sesiones.length > 1) { escribir(`Ya estás dentro de ${s.host}. Sal con exit antes de saltar a otra máquina.`); return; }
      const [usuario, nombre] = destino.split('@');
      const host = resolver(nombre);
      if (!host || host === 'localhost' || host === s.host) { escribir(`ssh: Could not resolve hostname ${nombre}: Nombre o servicio desconocido`); return; }
      const m = D.red[host];
      if (!m || m.usuario !== usuario) { escribir(`${usuario}@${nombre}: Permission denied (publickey,password).`); return; }
      pidiendoClave = { host, usuario, intentos: 0 };
      entrada.type = 'password';
      enlazar('contrasena');
    },
    who() {
      const m = maquina();
      const filas = m.conectados || [[sesion().usuario, 'tty1', 'local']];
      escribir(filas.map(([u, t, d]) => `${u.padEnd(10)}${t.padEnd(8)}${d}`).join('\n'));
    },
    write: (args) => charlar(args[0]),
    talk: (args) => charlar(args[0]),
    man(args) {
      if (!args[0]) { escribir('¿Qué manual quieres? Prueba: man ssh'); return; }
      const id = TERMINOS[args[0]] || args[0];
      enlazar(id);
      escribir('Consultando al informático de AIRAM…');
      cargarOntologia().then((conceptos) => {
        const c = conceptos && conceptos.find((x) => x['skos:notation'] === id);
        if (!c) { escribir(`No hay manual para ${args[0]}. Pulsa «Informático AIRAM» arriba.`); return; }
        const ej = c['skos:example'] ? `\nPrueba: ${c['skos:example']['@value']}` : '';
        escribir(`${c.name.toUpperCase()}\n${c.description}${ej}\n(Más en el botón «Informático AIRAM».)`);
      });
    },
    sudo: (a, s) => escribir(`[sudo] contraseña para ${s.usuario}:\n${s.usuario} no está en el archivo sudoers. Se informará de este incidente… a la Diputación.`),
    rm: () => escribir('rm: no tienes permiso. Y mejor así.'),
    sh: (args) => (args[0] ? lanzar(args[0]) : escribir('Uso: sh programa')),
    bash: (args) => (args[0] ? lanzar(args[0]) : escribir('Uso: bash programa')),
    chmod: () => escribir('chmod: Operación no permitida. Aquí los permisos los pone la IMT.'),
    exit: salir,
    logout: salir,
  };

  // Lo que Tab completa tras órdenes que no piden archivos: máquinas, usuarios conectados, manuales.
  function nombresPara(orden, palabra) {
    const maquinas = () => {
      const hosts = D.red[sesiones[0].host].fs['/etc/hosts'] || '';
      return hosts.split('\n').map((l) => l.split('#')[0].trim().split(/\s+/).slice(1)).flat().filter(Boolean);
    };
    if (orden === 'ping') return { lista: maquinas(), prefijo: palabra, pone: '' };
    if (orden === 'ssh') {
      const at = palabra.indexOf('@');
      return at < 0 ? { lista: [], prefijo: palabra, pone: '' } : { lista: maquinas(), prefijo: palabra.slice(at + 1), pone: palabra.slice(0, at + 1) };
    }
    if (orden === 'write' || orden === 'talk') return { lista: (maquina().conectados || []).map(([u]) => u), prefijo: palabra, pone: '' };
    if (orden === 'man') return { lista: Object.keys(TERMINOS).filter((t) => /^[a-z]+$/.test(t)), prefijo: palabra, pone: '' };
    return null;
  }

  function lineaLarga(ruta, nombre, s) {
    const dir = nombre.endsWith('/') || nombre === './' || nombre === '../' || esDir(ruta);
    const prog = esPrograma(ruta);
    const permisos = dir ? 'drwxr-xr-x' : prog ? '-rwxr-xr-x' : '-rw-r--r--';
    const tam = dir ? 4096 : (fs()[ruta] || '').length;
    const dueño = ruta.startsWith('/home/') ? s.usuario : 'root';
    return `${permisos} 1 ${dueño.padEnd(8)} ${dueño.padEnd(8)} ${String(tam).padStart(5)} 27 dic  ${nombre}`;
  }

  // Ejecuta un programa de la máquina (./nombre, ruta absoluta o sh nombre): escribe línea a línea.
  function lanzar(ruta) {
    const p = normalizar(ruta);
    enlazar('ejecutable');
    if (esDir(p)) { escribir(`bash: ${ruta}: Es un directorio`); return; }
    if (!esArchivo(p)) { escribir(`bash: ${ruta}: No existe el archivo o el directorio`); return; }
    const prog = maquina().programas && maquina().programas[p];
    if (!prog) { escribir(`bash: ${ruta}: Permiso denegado (no es un ejecutable: prueba cat)`); enlazar('permisos'); return; }
    ocupado = true; entrada.disabled = true;
    if (prog.musica) musica = prog.musica;
    prog.lineas.forEach((l, i) => setTimeout(() => {
      if (!abierto) return;
      escribir(textoJuego(l));
      if (i === prog.lineas.length - 1) {
        ocupado = false; entrada.disabled = false;
        if (juego && prog.hace) juego.ganar(prog.hace);
        pintarPrompt();
      }
    }, 400 + i * 700));
  }

  const textoJuego = (l) => {
    const nombre = (juego && juego.nombre) || '';
    return l.replaceAll('{nombre}', nombre).replaceAll('{corto}', nombre.split(' ')[0]);
  };
  const cumple = (cond) => !cond || cond.split(',').every((c) => (c.startsWith('!') ? !(juego && juego.tiene(c.slice(1))) : !!(juego && juego.tiene(c))));

  function salir() {
    if (sesiones.length > 1) {
      const fuera = sesiones.pop();
      escribir(`Conexión con ${fuera.host} cerrada.`);
    } else cerrar();
  }

  function resolver(nombre) {
    if (!nombre) return null;
    if (nombre === 'localhost' || nombre === '127.0.0.1') return 'localhost';
    if (D.red[nombre]) return nombre;
    const largo = Object.keys(D.red).find((h) => h.split('.')[0] === nombre);
    if (largo) return largo;
    const porIp = Object.keys(D.red).find((h) => ipDe(h) === nombre);
    return porIp || null;
  }

  function ipDe(host) {   // lo que diga /etc/hosts de la máquina local
    const hosts = D.red[sesiones[0].host].fs['/etc/hosts'] || '';
    const linea = hosts.split('\n').find((l) => l.split(/\s+/).slice(1).includes(host));
    return linea ? linea.split(/\s+/)[0] : null;
  }

  function comprobarClave(linea) {
    const p = pidiendoClave, m = D.red[p.host];
    escribir(promptEl.textContent);
    if (linea === m.clave) {
      pidiendoClave = null; entrada.type = 'text';
      sesiones.push({ host: p.host, usuario: p.usuario, cwd: `/home/${p.usuario}` });
      escribir(m.banner ? `\n${m.banner}\n` : '');
      enlazar('ssh');
    } else if (++p.intentos >= 3) {
      pidiendoClave = null; entrada.type = 'text';
      escribir(`${p.usuario}@${p.host}: Permission denied (publickey,password).`);
    } else escribir('Permission denied, please try again.');
    pintarPrompt();
  }

  function charlar(usuario) {
    const m = maquina();
    const chat = m.chat && m.chat[usuario] && [].concat(m.chat[usuario]).find((c) => cumple(c.si));
    if (!usuario) { escribir('Uso: write usuario'); return; }
    const conectado = (m.conectados || []).some(([u]) => u === usuario);
    if (!conectado || !chat) { escribir(`write: ${usuario} no está conectado`); return; }
    ocupado = true; entrada.disabled = true;
    escribir(`Mensaje de ${usuario}@${sesion().host.split('.')[0]} en tty27…`);
    chat.lineas.forEach((l, i) => setTimeout(() => {
      if (!abierto) return;
      escribir(l.startsWith('—') ? l : `${usuario}: ${textoJuego(l)}`);
      if (i === chat.lineas.length - 1) {
        ocupado = false; entrada.disabled = false; entrada.focus();
        if (juego && chat.hace) juego.ganar(chat.hace);
      }
    }, 900 + i * 1500));
  }

  async function cargarOntologia() {
    if (ontologia) return ontologia;
    try {
      const res = await fetch(`${AYUDA}ontology.jsonld`);
      const doc = await res.json();
      ontologia = (doc['@graph'] || []).filter((n) => [].concat(n['@type']).includes('skos:Concept'));
    } catch (e) { ontologia = null; }
    return ontologia;
  }

  // musica: el tema que pide el programa que se está ejecutando (el motor lo toca mientras el terminal siga abierto).
  return { get abierto() { return abierto; }, get musica() { return musica; }, abrir, cerrar };
})();
