// CAR(A)VAN · recados del tío Pedro, el hartómetro, el taller de Bill el Púas y los sueños en la furgo.
//
// Tocarlos vive en casa del tío Pedro desde los 11 años (ahora tiene 31). Pedro le manda recados (la cerveza, el perro
// al veterinario) y, como no ve pero siente la furgo, le obliga a traérsela a casa cuando pasa mucho tiempo fuera.
// Cada encargo de quien te manda cosas (el tío Pedro, InventRolla, WTF) sube su hartómetro (0–100). Con el del tío
// lleno ya no aguantas más: camperizas la furgo en el taller de Bill (Mérida) y te vas a vivir en ella. Dormir en la
// furgo baja todos los hartómetros y trae un sueño: un personaje de Radio Micelio te cuenta una página del cómic,
// con su texto tal cual (suenos.js lo genera build_site.py desde content/comic/).
//
// Los textos están en datos.js → recados. El motor llama a hablar(), actualizar(), objetivo() y dormir() con su API
// (motor.js → recadosAPI); aquí no se toca el lienzo salvo en la escena del sueño.
(() => {
  const D = window.CARAVAN, R = D.recados;
  const nuevo = () => ({
    harto: Object.fromEntries(Object.keys(R.hartometro).map((q) => [q, 0])),
    recado: null,            // { id, fase: 'pedido' | 'listo' }
    idx: 0,                  // siguiente recado de la lista del tío Pedro
    veces: {},               // cuántas veces has hecho cada recado
    furgo: { lejos: null, activo: false, sms: 0 },
    entrega: -1e9,           // minuto del juego de la última entrega (Pedro descansa una hora)
    suenos: 0,
    horaVista: null,
  });
  let E = nuevo();

  const txt = (J, s, extra = {}) => s.replaceAll('{corto}', J.corto).replaceAll('{nombre}', J.nombre)
    .replace(/\{(\w+)\}/g, (m, k) => (k in extra ? String(extra[k]) : m));
  const lineas = (J, ls, extra) => ls.map((l) => txt(J, l, extra));
  const recadoDe = (id) => R.pedro.find((r) => r.id === id);
  const pedroNpc = () => D.mapas.barrio.npcs.find((n) => n.id === 'tio-pedro');

  // ------------------------------------------------------------------ hartómetro

  // Quién te manda cosas, según el NPC con el que hablas (un id que acaba en «-» vale como prefijo).
  function quienDe(npc) {
    if (!npc || !npc.id) return null;
    return Object.keys(R.hartometro).find((q) => R.hartometro[q].npcs.some((p) => npc.id === p || (p.endsWith('-') && npc.id.startsWith(p)))) || null;
  }

  function harto(J, quien, n) {
    if (!(quien in E.harto)) return;
    const suma = typeof n === 'number' ? n : (R.sube[n] || 0);
    if (!suma) return;
    const antes = E.harto[quien];
    E.harto[quien] = Math.max(0, Math.min(100, antes + suma));
    if (suma > 0) J.rotulo(`😤 Hartómetro · ${R.hartometro[quien].nombre}: ${Math.round(E.harto[quien])} %`, 2200);
    if (quien === 'pedro' && antes < 100 && E.harto.pedro >= 100 && !J.tiene('independiente')) {
      setTimeout(() => J.rotulo('😤 No aguantas más al tío Pedro. Ve a hablar con él.', 3200), 2300);
    }
    J.hud();
  }

  // Lleno: ese encargo no se acepta hasta que se te pase (dormir o dejar pasar unas horas).
  function harta(J, quien) {
    const cfg = R.hartometro[quien];
    if (!cfg || E.harto[quien] < 100 || !cfg.lleno) return false;
    J.dialogo([`😤 ${cfg.lleno}`]);
    return true;
  }

  // ------------------------------------------------------------------ hablar

  function hablar(npc, J) {
    if (npc.id === 'tio-pedro') return hablarPedro(npc, J);
    if (npc.id === 'bill-taller') { taller(npc, J); return true; }
    const r = E.recado && recadoDe(E.recado.id);
    if (!r || r.npc !== npc.id || E.recado.fase !== 'pedido') return false;
    if (r.perro && !J.perroCerca()) { J.dialogo(lineas(J, r.sinPerro), npc); return true; }
    J.dialogo(lineas(J, r.recoger), npc, () => {
      E.recado.fase = 'listo';
      J.rotulo(r.perro ? '🐕 Vacunado. Vuelve con él a casa del tío Pedro.' : '🍺 Tienes el pack de cervezas. A casa del tío Pedro.', 2600);
      J.hud();
    });
    return true;
  }

  function hablarPedro(npc, J) {
    if (!J.tiene('llaves')) return false;
    // lo que dan los propios datos (las llaves, el limpiabajos) va primero
    const d = npc.dialogos.find((o) => J.cumple(o.si));
    if (d && d.hace && !d.hace.split(',').every((f) => J.tiene(f))) return false;

    if (J.tiene('independiente')) {
      J.dialogo(lineas(J, J.furgoEnCasa() ? R.visita : R.visita.slice(1)), npc);
      return true;
    }
    if (E.furgo.activo) {
      const F = R.furgoCasa;
      if (!J.furgoEnCasa()) { J.dialogo(lineas(J, F.recordar), npc); return true; }
      J.dialogo(lineas(J, F.entregar, { paga: F.paga }), npc, () => {
        E.furgo.activo = false; E.furgo.lejos = null;
        J.cobrar(F.paga); harto(J, 'pedro', F.harto);
      });
      return true;
    }
    if (E.recado) {
      const r = recadoDe(E.recado.id);
      if (E.recado.fase !== 'listo' || (r.perro && !J.perroCerca())) { J.dialogo(lineas(J, r.recordar), npc); return true; }
      J.dialogo(lineas(J, r.entregar, { paga: r.paga }), npc, () => {
        E.recado = null; E.entrega = J.minutos;
        E.veces[r.id] = (E.veces[r.id] || 0) + 1;
        if (r.perro) J.soltarPerro();
        J.cobrar(r.paga); harto(J, 'pedro', r.harto - Math.round(r.harto / 2));
      });
      return true;
    }
    if (E.harto.pedro >= 100) {
      if (!J.tiene('quiero_irme')) { J.dialogo(lineas(J, R.harto), null, () => J.ganar('quiero_irme')); return true; }
      if (!J.tiene('camper')) { J.dialogo(lineas(J, R.harto.slice(-2)), null); return true; }
      J.pregunta(lineas(J, ['¿Qué te pasa, {corto}? Te noto raro.']), npc, R.pregunta, () => {
        J.dialogo(lineas(J, R.despedida), npc, () => J.ganar('independiente'));
      }, () => J.dialogo(lineas(J, R.noTeVas), null));
      return true;
    }
    if (J.minutos - E.entrega < 60) { J.dialogo(lineas(J, R.descanso), npc); return true; }

    // un recado nuevo: la mitad del hartazgo al pedírtelo y la otra mitad al entregarlo
    const r = R.pedro[E.idx % R.pedro.length];
    E.idx += 1;
    E.recado = { id: r.id, fase: 'pedido' };
    const otraVez = E.veces[r.id] ? ['¿Otra vez yo? Sí, otra vez yo.'] : [];
    J.dialogo(lineas(J, [...otraVez, ...r.encargo]), npc, () => {
      harto(J, 'pedro', Math.round(r.harto / 2));
      if (r.perro) J.llevarPerro();
      J.hud();
    });
    return true;
  }

  // ------------------------------------------------------------------ taller de Bill el Púas

  function taller(npc, J) {
    const T = R.taller, extra = { precio: T.precio, dinero: J.dinero };
    if (J.tiene('camper')) { J.dialogo(lineas(J, T.yaEsta, extra), npc); return; }
    J.dialogo(lineas(J, [...T.saludo, T.oferta], extra), npc, () => {
      if (!J.furgoEnTaller()) { J.dialogo(lineas(J, T.sinFurgo, extra), npc); return; }
      if (J.dinero < T.precio) { J.dialogo(lineas(J, T.sinDinero, extra), npc); return; }
      J.pregunta([], npc, txt(J, T.pregunta, extra), () => {
        J.cobrar(-T.precio);
        J.fundido(T.minutos, () => { J.ganar('camper'); J.dialogo(lineas(J, T.hecho, extra), npc); }, 'Camperizando la furgo…');
      }, () => J.dialogo(lineas(J, T.noQuiere, extra), npc));
    });
  }

  // ------------------------------------------------------------------ cada segundo

  let t = 0;
  function actualizar(dt, J) {
    t += dt;
    if (t < 1) return;
    t = 0;
    const ahora = J.minutos;
    if (E.horaVista === null) E.horaVista = ahora;
    const horas = Math.max(0, (ahora - E.horaVista) / 60);
    E.horaVista = ahora;
    // se te pasa poco a poco (al tío Pedro no, mientras vivas con él)
    for (const [q, cfg] of Object.entries(R.hartometro)) {
      const baja = q === 'pedro' && J.tiene('independiente') ? 1 : cfg.baja;
      if (baja && E.harto[q] > 0) E.harto[q] = Math.max(0, E.harto[q] - baja * horas);
    }
    // la furgo lejos de casa: a las tantas horas, SMS; y luego, cada poco, otro
    const F = R.furgoCasa;
    if (!J.tiene('llaves') || J.tiene('independiente')) { E.furgo.lejos = null; E.furgo.activo = false; return; }
    if (!E.furgo.activo) {
      if (J.furgoEnCasa()) { E.furgo.lejos = null; return; }
      if (E.furgo.lejos === null) E.furgo.lejos = ahora;
      if (ahora - E.furgo.lejos >= F.horas * 60) {
        E.furgo.activo = true; E.furgo.sms = ahora;
        J.sms('Tio Pedro', txt(J, F.sms));
        J.hud();
      }
    } else if (ahora - E.furgo.sms >= F.cada * 60 && !J.furgoEnCasa()) {
      E.furgo.sms = ahora;
      J.sms('Tio Pedro', txt(J, F.insiste));
      harto(J, 'pedro', 'furgoSms');
    }
  }

  // La segunda línea del objetivo: el encargo que tienes pendiente.
  function objetivo(J) {
    if (E.furgo.activo) return `📱 ${R.furgoCasa.objetivo}`;
    if (E.recado) {
      const r = recadoDe(E.recado.id);
      if (E.recado.fase === 'listo') return r.perro ? '🐕 Vuelve con el perro a casa del tío Pedro' : '🍺 Lleva la cerveza al tío Pedro';
      return `📝 ${r.objetivo}`;
    }
    if (J.tiene('quiero_irme') && !J.tiene('camper')) return `😤 ${R.objetivoHarto}`;
    if (J.tiene('camper') && !J.tiene('independiente') && E.harto.pedro >= 100) return `🚐 ${R.objetivoIrse}`;
    return '';
  }

  // ------------------------------------------------------------------ dormir y soñar

  function dormir(J) {
    const lista = window.CaravanSuenos || [];
    const sueno = lista.length ? lista[E.suenos % lista.length] : null;
    J.escena('sueno', { sueno }, () => {
      if (sueno) E.suenos += 1;
      for (const q of Object.keys(E.harto)) E.harto[q] = Math.max(0, E.harto[q] - R.dormir.baja);
      J.psico(R.dormir.psico);
      J.rotulo('🌅 Te despiertas en la furgo. El hartómetro ha bajado.', 3000);
      J.hud();
    });
  }

  // Pantalla del sueño: colores que respiran, setas, el personaje en medio y su historia abajo, línea a línea.
  (window.CaravanEscenas = window.CaravanEscenas || {}).sueno = (API, op, fin) => {
    const s = op.sueno;
    const textos = s
      ? [`Duermes. La furgo zumba bajito y la radio se queda en el 27. Alguien llama a la ventanilla…`,
        `Es ${s.personaje}. Se sienta en el capó y te cuenta:`, ...s.lineas,
        `— ${s.obra}, página ${s.pagina}. (radiomicelio.es${s.ruta})`]
      : ['Duermes del tirón. Esta vez no sueñas nada.'];
    const ui = API.ui();
    ui.classList.add('sueno-ui');
    ui.innerHTML = '<p class="sueno-texto"></p><p class="sueno-pie">A / Z: seguir</p>';
    const p = ui.querySelector('.sueno-texto');
    let i = 0, chars = 0, t = 0;
    // un aspecto por personaje, siempre el mismo (el cómic no tiene sprites: es un sueño, no un retrato)
    let h = 7;
    for (const ch of s ? s.id : 'nadie') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const col = (k) => `hsl(${(h >> k) % 360},70%,60%)`;
    const aspecto = { pelo: col(3), piel: '#f4efe6', camisa: col(9), pantalon: col(15), largo: !!(h & 1) };
    const avanzar = () => {
      if (chars < textos[i].length) { chars = textos[i].length; return; }
      i += 1; chars = 0;
      if (i >= textos.length) { ui.classList.remove('sueno-ui'); fin('ok'); }
    };
    ui.addEventListener('click', avanzar);
    return {
      actualizar(dt) {
        t += dt;
        if (API.Entrada.pulsa('a') || API.Entrada.pulsa('b')) { avanzar(); if (i >= textos.length) return; }
        chars = Math.min(textos[i].length, chars + dt * 40);
        p.textContent = textos[i].slice(0, Math.floor(chars));
      },
      dibujar(c) {
        const { W, H } = API;
        for (let k = 14; k >= 0; k--) {                      // anillos de colores que giran
          c.fillStyle = `hsl(${(t * 60 + k * 24) % 360},65%,${18 + (k % 2) * 10}%)`;
          c.beginPath(); c.arc(W / 2, H / 2 - 10, 10 + k * 11 + Math.sin(t * 2 + k) * 3, 0, Math.PI * 2); c.fill();
        }
        for (let k = 0; k < 7; k++) {                        // setas (el micelio) alrededor
          const a = t * 0.4 + k * (Math.PI * 2 / 7), x = W / 2 + Math.cos(a) * 92, y = H / 2 - 10 + Math.sin(a) * 52;
          API.r(c, Math.round(x - 1), Math.round(y), 3, 5, '#f4efe6');
          API.r(c, Math.round(x - 4), Math.round(y - 3), 9, 3, `hsl(${(k * 50 + t * 90) % 360},80%,55%)`);
        }
        c.save();
        c.globalAlpha = 0.75 + 0.25 * Math.sin(t * 3);
        c.translate(W / 2 - 16, H / 2 - 42); c.scale(2, 2);
        API.persona(c, aspecto, 0, 0, 'abajo', Math.floor(t * 2) % 2);
        c.restore();
        c.fillStyle = '#fff'; c.font = 'bold 8px monospace'; c.textAlign = 'center';
        if (s) c.fillText(s.personaje, W / 2, H / 2 + 4);
      },
    };
  };

  // ------------------------------------------------------------------ partida

  window.CaravanRecados = {
    hablar, harto, harta, actualizar, objetivo, dormir, quienDe,
    get perroFuera() { return !!(E.recado && recadoDe(E.recado.id) && recadoDe(E.recado.id).perro); },
    nivel: (q) => E.harto[q] || 0,
    barra(npc) { const q = quienDe(npc); return q ? { nombre: R.hartometro[q].nombre, valor: E.harto[q] } : null; },
    todos: () => Object.entries(R.hartometro).map(([q, cfg]) => ({ id: q, nombre: cfg.nombre, valor: E.harto[q] })),
    casa: () => { const p = pedroNpc(); return { mapa: 'barrio', x: p.x, y: p.y, radio: R.furgoCasa.radio }; },
    guardar: () => JSON.parse(JSON.stringify(E)),
    cargar(p) { E = Object.assign(nuevo(), p || {}); E.harto = Object.assign(nuevo().harto, (p && p.harto) || {}); E.horaVista = null; },
  };
})();
