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
  };
  const AYUDA_TEXTO = [
    'Órdenes que entiende esta máquina:',
    '  ls [-a] [ruta]     lista archivos (-a: también los ocultos)',
    '  cd [ruta]          cambia de directorio (cd .. sube uno)',
    '  pwd                dice dónde estás',
    '  cat archivo        enseña un archivo',
    '  history            últimas órdenes',
    '  whoami · hostname  quién eres · qué máquina es',
    '  ping máquina       ¿está viva en la red?',
    '  ssh usuario@máquina   entra en otra máquina',
    '  who · write usuario   quién está conectado · escribirle',
    '  man orden          manual (lo explica el informático de AIRAM)',
    '  clear · exit',
  ].join('\n');

  let el, salida, entrada, promptEl, airam, juego;
  let abierto = false, ocupado = false, sesiones = [], historial = [], hIdx = 0, pidiendoClave = null, ontologia = null;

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
      <div class="t-atajos">${['ls -a', 'cd ..', 'cat ', 'history', 'help', 'exit']
        .map((c) => `<button type="button" data-orden="${c}">${c.trim()}</button>`).join('')}</div>`;
    document.body.appendChild(el);
    salida = $('t-salida'); entrada = $('t-entrada'); promptEl = $('t-prompt'); airam = $('t-airam');
    $('t-cerrar').addEventListener('click', cerrar);
    el.addEventListener('click', (e) => { if (e.target === el || e.target === salida) entrada.focus(); });
    el.querySelectorAll('.t-atajos button').forEach((b) => b.addEventListener('click', () => {
      const o = b.dataset.orden;
      if (o.endsWith(' ')) { entrada.value = o; entrada.focus(); } else ejecutarLinea(o);
    }));
    entrada.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); const v = entrada.value; entrada.value = ''; ejecutarLinea(v); }
      else if (e.key === 'ArrowUp' && !pidiendoClave) { e.preventDefault(); hIdx = Math.max(0, hIdx - 1); entrada.value = historial[hIdx] || ''; }
      else if (e.key === 'ArrowDown' && !pidiendoClave) { e.preventDefault(); hIdx = Math.min(historial.length, hIdx + 1); entrada.value = historial[hIdx] || ''; }
      else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); salida.textContent = ''; }
    });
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
    abierto = false; pidiendoClave = null; ocupado = false;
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
    if (f) f(args, s); else escribir(`bash: ${orden}: orden no encontrada`);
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
    echo: (a) => escribir(a.join(' ')),
    clear: () => { salida.textContent = ''; },
    history: () => escribir(historial.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n')),
    ls(args, s) {
      const ocultos = args.some((x) => /^-[a-z]*a/.test(x));
      const rutas = args.filter((x) => !x.startsWith('-'));
      const p = normalizar(rutas[0] || s.cwd);
      if (esArchivo(p)) { escribir(p.split('/').pop()); return; }
      if (!esDir(p)) { escribir(`ls: no se puede acceder a '${rutas[0]}': No existe el archivo o el directorio`); return; }
      const lista = hijos(p).filter((n) => ocultos || !n.startsWith('.'));
      escribir((ocultos ? ['./', '../', ...lista] : lista).join('  ') || '');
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
    exit: salir,
    logout: salir,
  };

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
    const chat = m.chat && m.chat[usuario];
    if (!usuario) { escribir('Uso: write usuario'); return; }
    const conectado = (m.conectados || []).some(([u]) => u === usuario);
    if (!conectado || !chat) { escribir(`write: ${usuario} no está conectado`); return; }
    ocupado = true; entrada.disabled = true;
    escribir(`Mensaje de ${usuario}@${sesion().host.split('.')[0]} en tty27…`);
    chat.lineas.forEach((l, i) => setTimeout(() => {
      if (!abierto) return;
      escribir(l.startsWith('—') ? l : `${usuario}: ${l}`);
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

  return { get abierto() { return abierto; }, abrir, cerrar };
})();
