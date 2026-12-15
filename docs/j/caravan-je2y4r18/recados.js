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
  const D = window.CARAVAN, R = D.recados, EN = D.encuentros;
  const QUIENES = Object.keys(EN).filter((k) => EN[k] && EN[k].tareas);
  const nuevo = () => ({
    harto: Object.fromEntries(Object.keys(R.hartometro).map((q) => [q, 0])),
    recado: null,            // { id, fase: 'pedido' | 'listo' }
    idx: 0,                  // siguiente recado de la lista del tío Pedro
    veces: {},               // cuántas veces has hecho cada recado
    furgo: { lejos: null, activo: false, sms: 0 },
    entrega: -1e9,           // minuto del juego de la última entrega (Pedro descansa una hora)
    suenos: 0,               // páginas del cómic que ya te ha contado Sísmico
    horaVista: null,
    // encargos de los sueños: por personaje, la tarea en curso (índice), cuánto llevas y si ya os conocéis
    sueno: Object.fromEntries(QUIENES.map((q) => [q, { tarea: -1, lleva: 0, visto: false }])),
    ultimoSueno: null,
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
    // los golpes: Bill arregla la furgo (2 € por cada punto de daño), y luego lo de camperizar
    const danio = Math.ceil(J.danio || 0);
    if (danio > 0) {
      const precio = danio * 2;
      J.dialogo(lineas(J, [`Madre mía, cómo me la has traído. Tiene un ${danio} % de golpes.`]), npc, () => {
        if (!J.furgoEnTaller()) { J.dialogo(['¿Y la furgo? Tráela a la explanada de fuera y le echo un ojo.'], npc); return; }
        if (J.dinero < precio) { J.dialogo([`Arreglarla son ${precio} €. Llevas ${J.dinero} €.`], npc); return; }
        J.pregunta([], npc, `¿Arreglas la furgo por ${precio} €?`, () => {
          J.cobrar(-precio);
          J.fundido(60, () => { J.reparar(); J.dialogo(['Chapa, pintura y un par de tornillos que le faltaban. Como nueva. Bueno, como antes.'], npc); }, 'Bill arregla la furgo…');
        }, () => J.dialogo(lineas(J, T.noQuiere, extra), npc));
      });
      return;
    }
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
    const q = QUIENES.find((k) => tareaDe(k));
    if (q) {
      const t = tareaDe(q), s = E.sueno[q];
      return s.lleva >= t.n ? `🌙 ${EN[q].nombre}: vuelve a soñar con él (encargo hecho)` : `🌙 ${EN[q].nombre}: ${t.texto} (${s.lleva}/${t.n})`;
    }
    return '';
  }

  // ------------------------------------------------------------------ encargos de los sueños

  const tareaDe = (q) => { const s = E.sueno[q]; return s && s.tarea >= 0 ? EN[q].tareas[s.tarea] : null; };

  // El motor avisa de cada acción que da experiencia: cuenta para los encargos que la piden.
  function accion(id, J) {
    for (const q of QUIENES) {
      const t = tareaDe(q), s = E.sueno[q];
      if (t && t.accion === id && s.lleva < t.n) {
        s.lleva += 1;
        if (s.lleva >= t.n) J.rotulo(`🌙 Encargo de ${EN[q].nombre} cumplido. Duerme para contárselo.`, 3000);
        J.hud();
      }
    }
  }

  // Quién te visita: al azar, nunca el mismo dos veces seguidas, y más a menudo quien tiene un encargo cumplido.
  function elegir() {
    const pesos = QUIENES.map((q) => {
      if (q === E.ultimoSueno && QUIENES.length > 1) return 0;
      const t = tareaDe(q), s = E.sueno[q];
      return t && s.lleva >= t.n ? 4 : 1;
    });
    let r = Math.random() * pesos.reduce((a, b) => a + b, 0);
    for (let i = 0; i < QUIENES.length; i++) { r -= pesos[i]; if (r <= 0) return QUIENES[i]; }
    return QUIENES[0];
  }

  // Lo que pasa en el sueño con `q`: las líneas, y qué cambia al despertar.
  function encuentro(J, q) {
    const P = EN[q], s = E.sueno[q], t = tareaDe(q), out = [txt(J, P.entrar)];
    const cambios = [];
    out.push(...lineas(J, s.visto ? P.vuelta : P.saludo));
    if (P.comic) {                                                // Sísmico cuenta el cómic publicado, tal cual
      const lista = window.CaravanSuenos || [];
      if (lista.length) {
        const pg = lista[E.suenos % lista.length];
        out.push(P.cuenta, ...pg.lineas, `— ${pg.obra}, página ${pg.pagina}. (radiomicelio.es${pg.ruta})`);
        cambios.push(() => { E.suenos += 1; });
      }
    }
    // Con examen (Tamen, de los 40Pop): lo del encargo solo si apruebas; si suspendes, nada.
    const deTarea = P.examen ? [] : out, cambiosTarea = P.examen ? [] : cambios;
    const Cons = window.CaravanCompetencias, rama = Cons && Cons.nombreRama ? Cons.nombreRama(P.rama) : P.rama;
    {
    const out = deTarea, cambios = cambiosTarea;
    if (t && s.lleva >= t.n) {
      out.push(...lineas(J, t.hecho), `(+${EN.bonus} XP en ${rama.toLowerCase()})`);
      const sig = P.tareas[s.tarea + 1];
      if (sig) out.push(...lineas(J, sig.pide), `Encargo: ${sig.texto}.`);
      else out.push(...lineas(J, P.final));
      cambios.push(() => {
        if (Cons) Cons.bonus(P.rama, EN.bonus);
        s.tarea = sig ? s.tarea + 1 : -2; s.lleva = 0;            // -2: ya no le quedan encargos
      });
    } else if (t) {
      out.push(`Aún te falta: ${t.texto} (${s.lleva}/${t.n}).`);
    } else if (s.tarea === -1) {
      out.push(...lineas(J, P.tareas[0].pide), `Encargo: ${P.tareas[0].texto}.`);
      cambios.push(() => { s.tarea = 0; s.lleva = 0; });
    } else out.push(...lineas(J, P.final));
    }
    let examen = null;
    if (P.examen) {
      const X = P.examen, pool = X.lista.slice();
      out.push(...lineas(J, X.intro));
      for (let k = 0; k < X.preguntas && pool.length; k++) {
        const q2 = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
        const ops = q2.ops.map((o, j) => ({ texto: o, buena: j === 0 })).sort(() => Math.random() - 0.5);
        out.push({ pregunta: q2.p, ops });
      }
      out.push({ corte: true, minimo: X.minimo, aprueba: [...lineas(J, X.aprueba), ...deTarea], suspende: lineas(J, X.suspende) });
      examen = { bien: X.bien, mal: X.mal };
    }
    cambios.push(() => { s.visto = true; E.ultimoSueno = q; });
    return { lineas: out, cambios, cambiosTarea: P.examen ? cambiosTarea : [], examen };
  }

  // ------------------------------------------------------------------ dormir y soñar

  // `quien`: solo para las pruebas (soñar con alguien en concreto).
  function dormir(J, enCamper, quien) {
    const q = quien && EN[quien] ? quien : QUIENES.length ? elegir() : null;
    const enc = q ? encuentro(J, q) : null;
    J.escena('sueno', { quien: q, personaje: q && EN[q], lineas: enc ? enc.lineas : null, examen: enc && enc.examen }, (res) => {
      if (enc) enc.cambios.forEach((f) => f());
      if (enc && res && res.aprobado) enc.cambiosTarea.forEach((f) => f());
      if (enc && enc.examen) J.rotulo(res && res.aprobado ? '🎧 Examen de los 40Pop: aprobado.' : '🎧 Examen de los 40Pop: suspendido.', 2600);
      const baja = enCamper ? R.dormir.baja : R.dormir.bajaFuera;
      for (const k of Object.keys(E.harto)) E.harto[k] = Math.max(0, E.harto[k] - baja);
      J.psico(R.dormir.psico);
      J.rotulo(enCamper ? '🌅 Te despiertas en la furgo. El hartómetro ha bajado mucho.' : '🌅 Te despiertas con la espalda hecha polvo. El hartómetro ha bajado un poco.', 3200);
      J.hud();
    });
  }

  // Pantalla del sueño: el paisaje de quien te visita, el personaje en medio y lo que dice abajo, línea a línea.
  const PAISAJES = {
    // Polo Norte: cielo de noche, aurora que ondula, hielo con grietas
    hielo(c, W, H, t, r) {
      r(c, 0, 0, W, H, '#0b1430');
      for (let i = 0; i < 40; i++) r(c, (i * 53) % W, (i * 29) % 70, 1, 1, i % 3 ? '#cfd8ff' : '#ffffff');
      for (let x = 0; x < W; x += 2) {
        const y = 30 + Math.sin(x / 18 + t * 1.3) * 10 + Math.sin(x / 7 + t) * 3;
        c.fillStyle = `rgba(90,255,160,${0.25 + 0.2 * Math.sin(x / 30 + t * 2)})`; c.fillRect(x, y, 2, 22);
      }
      r(c, 0, H * 0.62, W, H * 0.38, '#dfeef7');
      c.strokeStyle = '#a9c4d6'; c.lineWidth = 1; c.beginPath();
      for (let i = 0; i < 6; i++) { c.moveTo(20 + i * 40, H * 0.66); c.lineTo(35 + i * 40, H * 0.8); c.lineTo(28 + i * 40, H * 0.95); }
      c.stroke();
    },
    // la celda del zoológico de la IMT: paredes, barrotes y el destello que entra por la claraboya
    celda(c, W, H, t, r) {
      r(c, 0, 0, W, H, '#16141c');
      for (let y = 0; y < H; y += 12) for (let x = (y / 12) % 2 ? 0 : 10; x < W; x += 20) r(c, x, y, 19, 11, '#1f1c27');
      const luz = 0.35 + 0.35 * Math.max(0, Math.sin(t * 5));
      c.fillStyle = `rgba(255,245,190,${luz * 0.4})`;
      c.beginPath(); c.moveTo(W / 2 - 14, 0); c.lineTo(W / 2 + 14, 0); c.lineTo(W / 2 + 40, H * 0.75); c.lineTo(W / 2 - 40, H * 0.75); c.fill();
      r(c, W / 2 - 14, 0, 28, 4, `rgba(255,250,210,${0.5 + luz})`);
      for (let x = 6; x < W; x += 16) { r(c, x, 0, 3, H * 0.78, '#3a3844'); }
      r(c, 0, H * 0.78, W, H * 0.22, '#24212c');
    },
    // la red de micelio: hilos de luz entre nodos que laten
    micelio(c, W, H, t, r) {
      r(c, 0, 0, W, H, '#1a120c');
      const nodos = [];
      for (let i = 0; i < 14; i++) nodos.push([(i * 71 + 20) % W, (i * 37 + 15) % (H - 20) + 10]);
      c.lineWidth = 1;
      for (let i = 0; i < nodos.length; i++) for (let j = i + 1; j < nodos.length; j++) {
        const [x1, y1] = nodos[i], [x2, y2] = nodos[j];
        if (Math.hypot(x2 - x1, y2 - y1) > 80) continue;
        c.strokeStyle = `rgba(255,236,180,${0.15 + 0.35 * Math.max(0, Math.sin(t * 2 + i + j))})`;
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      }
      for (const [i, [x, y]] of nodos.entries()) r(c, x - 1, y - 1, 3, 3, `hsl(${40 + i * 8},90%,${55 + 20 * Math.sin(t * 3 + i)}%)`);
    },
    // bosque de amatistas: cristales morados y helechos que brillan
    amatista(c, W, H, t, r) {
      r(c, 0, 0, W, H, '#2a1638');
      r(c, 0, H * 0.7, W, H * 0.3, '#3b2a20');
      for (let i = 0; i < 12; i++) {
        const x = (i * 47 + 8) % W, h = 20 + (i * 13) % 34, y = H * 0.72 - h;
        c.fillStyle = `hsl(${275 + (i % 3) * 10},60%,${45 + 10 * Math.sin(t * 2 + i)}%)`;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + 7, y + h); c.lineTo(x - 7, y + h); c.fill();
      }
      for (let i = 0; i < 16; i++) {
        const x = (i * 31 + 4) % W, y = H * 0.7 + (i * 7) % 20;
        r(c, x, y - 6, 1, 6, '#7bd66b'); r(c, x - 3, y - 4 - Math.sin(t * 2 + i), 3, 1, '#9bf08b'); r(c, x + 1, y - 3 + Math.sin(t * 2 + i), 3, 1, '#9bf08b');
      }
    },
  };

  // Las líneas son texto; o una pregunta del examen ({ pregunta, ops }: ↑ ↓ y A, o tocarla); o el corte del examen
  // ({ corte, minimo, aprueba, suspende }), que sigue por un lado o por otro según los aciertos.
  (window.CaravanEscenas = window.CaravanEscenas || {}).sueno = (API, op, fin) => {
    const P = op.personaje, X = op.examen;
    const textos = op.lineas && op.lineas.length ? op.lineas.slice() : ['Duermes del tirón. Esta vez no sueñas nada.'];
    const ui = API.ui();
    ui.classList.add('sueno-ui');
    ui.innerHTML = '<p class="sueno-texto"></p><div class="sueno-ops"></div><p class="sueno-pie">A / Z: seguir</p>';
    const p = ui.querySelector('.sueno-texto'), caja = ui.querySelector('.sueno-ops'), pie = ui.querySelector('.sueno-pie');
    let i = 0, chars = 0, t = 0, aciertos = 0, hubo = false, sel = 0, pintada = -1;
    const azar = (ls) => ls[Math.floor(Math.random() * ls.length)];
    const actual = () => textos[i];
    const terminar = () => { ui.classList.remove('sueno-ui'); fin({ aprobado: !hubo || aciertos >= (X && X.minimo) || false, aciertos }); };
    function siguiente() {
      i += 1; chars = 0;
      while (i < textos.length && textos[i] && textos[i].corte) {       // el corte: aprueba o suspende
        const c = textos[i];
        textos.splice(i, 1, ...(aciertos >= c.minimo ? c.aprueba : c.suspende));
        hubo = true;
        X.minimo = c.minimo;
      }
      if (i >= textos.length) terminar();
    }
    function responder(k) {
      const q = actual();
      const bien = q.ops[k].buena;
      if (bien) aciertos += 1;
      textos.splice(i + 1, 0, `«${q.ops[k].texto}». ${azar(bien ? X.bien : X.mal)}`);
      siguiente();
    }
    function pintarPregunta() {
      const q = actual();
      p.textContent = q.pregunta;
      caja.innerHTML = '';
      q.ops.forEach((o, k) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = o.texto; b.className = k === sel ? 'sel' : '';
        b.addEventListener('click', (e) => { e.stopPropagation(); responder(k); });
        caja.appendChild(b);
      });
      pie.textContent = '↑ ↓ elegir · A responder';
      pintada = i;
    }
    const avanzar = () => {
      const q = actual();
      if (q && q.pregunta) return;
      if (chars < q.length) { chars = q.length; return; }
      siguiente();
    };
    ui.addEventListener('click', avanzar);
    return {
      actualizar(dt) {
        t += dt;
        if (i >= textos.length) return;
        const q = actual();
        if (q.pregunta) {
          if (pintada !== i) { sel = 0; pintarPregunta(); }
          const n = q.ops.length;
          if (API.Entrada.pulsa('arriba')) { sel = (sel + n - 1) % n; pintarPregunta(); }
          if (API.Entrada.pulsa('abajo')) { sel = (sel + 1) % n; pintarPregunta(); }
          if (API.Entrada.pulsa('a')) responder(sel);
          return;
        }
        if (pintada !== -1) { caja.innerHTML = ''; pie.textContent = 'A / Z: seguir'; pintada = -1; }
        if (API.Entrada.pulsa('a') || API.Entrada.pulsa('b')) { avanzar(); if (i >= textos.length) return; }
        const tx = actual();
        if (typeof tx !== 'string') return;
        chars = Math.min(tx.length, chars + dt * 40);
        p.textContent = tx.slice(0, Math.floor(chars));
      },
      dibujar(c) {
        const { W, H } = API;
        (PAISAJES[P && P.paisaje] || PAISAJES.micelio)(c, W, H, t, API.r);
        if (!P) return;
        c.save();
        c.globalAlpha = 0.8 + 0.2 * Math.sin(t * 3);
        c.translate(W / 2 - 16, H / 2 - 46); c.scale(2, 2);
        API.persona(c, P.aspecto, 0, 0, 'abajo', Math.floor(t * 2) % 2);
        c.restore();
        c.fillStyle = '#fff'; c.strokeStyle = '#14121a'; c.lineWidth = 3; c.font = 'bold 8px monospace'; c.textAlign = 'center';
        c.strokeText(P.nombre, W / 2, H / 2 + 2); c.fillText(P.nombre, W / 2, H / 2 + 2);
      },
    };
  };

  // ------------------------------------------------------------------ partida

  window.CaravanRecados = {
    hablar, harto, harta, actualizar, objetivo, dormir, quienDe, accion,
    // encargos de los sueños, para el menú
    suenos: () => QUIENES.map((q) => ({ nombre: EN[q].nombre, tarea: tareaDe(q), lleva: E.sueno[q].lleva, hechas: E.sueno[q].tarea === -2 ? EN[q].tareas.length : Math.max(0, E.sueno[q].tarea), total: EN[q].tareas.length })),
    get perroFuera() { return !!(E.recado && recadoDe(E.recado.id) && recadoDe(E.recado.id).perro); },
    nivel: (q) => E.harto[q] || 0,
    barra(npc) { const q = quienDe(npc); return q ? { nombre: R.hartometro[q].nombre, valor: E.harto[q] } : null; },
    todos: () => Object.entries(R.hartometro).map(([q, cfg]) => ({ id: q, nombre: cfg.nombre, valor: E.harto[q] })),
    casa: () => { const p = pedroNpc(); return { mapa: 'barrio', x: p.x, y: p.y, radio: R.furgoCasa.radio }; },
    guardar: () => JSON.parse(JSON.stringify(E)),
    cargar(p) {
      const n = nuevo();
      E = Object.assign(n, p || {});
      E.harto = Object.assign(nuevo().harto, (p && p.harto) || {});
      E.sueno = Object.assign(nuevo().sueno, (p && p.sueno) || {});
      E.horaVista = null;
    },
  };
})();
