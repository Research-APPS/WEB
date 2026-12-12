// CAR(A)VAN · el mundo vivo de Radio Micelio: lo que haces para InventRolla o para WTF cambia el territorio.
//
// Simulación de juego (ficción), no un modelo científico calibrado: las cifras de población, natalidad o capacidad
// de carga son valores de juego. Son reales los nombres científicos de las especies y las definiciones de cada
// indicador (riqueza ≠ abundancia, natalidad, mortalidad, éxito reproductivo, capacidad de carga…).
//
// Todo el estado vive aquí y se guarda con la partida (guardar/cargar). No depende del DOM: se prueba con node.
//   · Regiones: cuadrícula de REGION metros sobre el mapa grande, cada una con sus valores ambientales y sus
//     poblaciones. Se crean al visitarlas (deterministas: misma región, mismo punto de partida).
//   · Ciclos: cada CICLO minutos de juego se actualizan todas las regiones conocidas (nada cambia al instante).
//   · Indicadores independientes: huella del jugador (motor.js), contaminación del territorio, residuos, riqueza,
//     abundancia por especie, reputación con WTF, reputación con InventRolla, eje emprendedor–ecologista y
//     competencias (competencias.js). Cada acción toca solo los suyos.
window.CaravanEco = (() => {
  'use strict';
  const REGION = 30000;          // metros por lado de cada región
  const CICLO = 120;             // minutos de juego por ciclo de simulación
  const MAX_CICLOS = 48;         // como mucho, cuántos ciclos se recuperan de golpe (p. ej. tras una espera larga)

  // Especies que se ven por las carreteras de Extremadura (nombre científico real; parámetros de juego).
  //   K: capacidad de carga base (ejemplares por región con hábitat perfecto); nat/mort: tasas por ciclo;
  //   sens: sensibilidad a la contaminación (0–1); presencia: probabilidad de que la especie esté en una región.
  const ESPECIES = [
    { id: 'conejo', nombre: 'Conejo europeo', cientifico: 'Oryctolagus cuniculus', K: 900, nat: 0.10, mort: 0.028, sens: 0.45, presencia: 1 },
    { id: 'liebre', nombre: 'Liebre ibérica', cientifico: 'Lepus granatensis', K: 260, nat: 0.07, mort: 0.02, sens: 0.45, presencia: 0.95 },
    { id: 'zorro', nombre: 'Zorro rojo', cientifico: 'Vulpes vulpes', K: 60, nat: 0.05, mort: 0.014, sens: 0.35, presencia: 0.95 },
    { id: 'jabali', nombre: 'Jabalí', cientifico: 'Sus scrofa', K: 140, nat: 0.06, mort: 0.016, sens: 0.3, presencia: 0.9, peligrosa: true },
    { id: 'erizo', nombre: 'Erizo europeo', cientifico: 'Erinaceus europaeus', K: 180, nat: 0.05, mort: 0.014, sens: 0.6, presencia: 0.85 },
    { id: 'lince', nombre: 'Lince ibérico', cientifico: 'Lynx pardinus', K: 10, nat: 0.035, mort: 0.009, sens: 0.8, presencia: 0.3, protegida: true },
    { id: 'perdiz', nombre: 'Perdiz roja', cientifico: 'Alectoris rufa', K: 420, nat: 0.08, mort: 0.022, sens: 0.5, presencia: 0.95, ave: true },
    { id: 'abubilla', nombre: 'Abubilla', cientifico: 'Upupa epops', K: 200, nat: 0.06, mort: 0.017, sens: 0.55, presencia: 0.9, ave: true },
  ];
  const ESP = Object.fromEntries(ESPECIES.map((e) => [e.id, e]));

  // Residuos: qué se recoge y adónde va en el centro de reciclaje de WTF.
  const RESIDUOS = [
    { id: 'plastico', nombre: 'Plástico', contenedor: 'amarillo' },
    { id: 'vidrio', nombre: 'Vidrio', contenedor: 'verde (iglú)' },
    { id: 'metal', nombre: 'Metal', contenedor: 'amarillo (envases) o punto limpio' },
    { id: 'papel', nombre: 'Papel y cartón', contenedor: 'azul' },
    { id: 'electronico', nombre: 'Residuo electrónico (RAEE)', contenedor: 'punto limpio' },
    { id: 'industrial', nombre: 'Residuo industrial', contenedor: 'gestor autorizado' },
  ];
  const CAPACIDAD_RESIDUOS = 24;
  const CAPACIDAD_ANIMALES = 2, CAPACIDAD_AMPLIADA = 4;

  // Estados de un animal (en carretera o rescatado).
  const ESTADOS = ['sano', 'asustado', 'afectado', 'desmayado', 'rescatado', 'rehabilitacion', 'recuperado', 'reintroducido'];

  const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  let E = nuevo();
  function nuevo() {
    return {
      v: 1,
      regiones: {},              // 'x,y' → región
      ultimoCiclo: null,         // minutos de juego del último ciclo
      ciclos: 0,
      rep: { wtf: 0, inventrolla: 0 },    // reputación con cada uno (0–100; no se olvida)
      eje: 0,                    // −100 emprendedor … +100 ecologista
      actividad: { wtf: 0, inventrolla: 0 },
      cuenta: { turnos: 0, rescates: 0, residuos: 0, entregas: 0, voluntariados: 0, liberados: 0 },
      historial: [],             // últimas acciones: { t, quien, que, region }
      carga: { residuos: {}, animales: [] },
      equipo: { transportin: false },
      rehab: [],                 // animales en el centro de WTF
      sigId: 1,
    };
  }

  // ------------------------------------------------------------------ regiones

  const claveDe = (xm, ym) => `${Math.floor(xm / REGION)},${Math.floor(ym / REGION)}`;
  function region(xm, ym) {
    const key = typeof xm === 'string' ? xm : claveDe(xm, ym);
    if (!E.regiones[key]) E.regiones[key] = crearRegion(key);
    return E.regiones[key];
  }
  function crearRegion(key) {
    const [rx, ry] = key.split(',').map(Number);
    const base = 0.08 + hash(rx, ry, 1) * 0.12;              // contaminación de fondo (0,08–0,20)
    const habitat = lim(1.05 - base * 0.85 - (0.25 + hash(rx, ry, 3) * 0.15) * 0.25);   // el de equilibrio
    const pob = {}, Kb = {};
    ESPECIES.forEach((e, i) => {
      if (hash(rx, ry, 10 + i) >= e.presencia) return;      // la especie no vive en esta región
      Kb[e.id] = Math.max(2, Math.round(e.K * (0.6 + hash(rx, ry, 30 + i) * 0.8)));
      pob[e.id] = Kb[e.id] * habitat;            // se ajusta al equilibrio justo abajo
    });
    const residuosBase = 0.25 + hash(rx, ry, 3) * 0.15;
    const R = { key, base, contaminacion: base, habitat, residuos: residuosBase, residuosBase,
      industria: 0, conservacion: 0, pob, Kb, extintas: [], ultimo: {}, crias: 0 };
    // cada población empieza en su equilibrio (donde nacen tantos como mueren), con un poco de variación
    ESPECIES.forEach((e, i) => {
      if (pob[e.id] === undefined) return;
      const m = mortalidadBase(R, e), b = e.nat * exitoRepro(R, e);
      pob[e.id] = Math.max(2, Math.round(capacidad(R, e.id) * Math.max(0.15, 1 - m / b) * (0.92 + hash(rx, ry, 50 + i) * 0.16)));
    });
    return R;
  }
  const mortalidadBase = (R, e) => e.mort * (1 + 2.2 * e.sens * R.contaminacion + 0.6 * R.residuos);

  // Capacidad de carga del ecosistema para una especie: la base de la región por la calidad del hábitat.
  const capacidad = (R, id) => Math.max(0, (R.Kb[id] || 0) * R.habitat);
  // Éxito reproductivo (0–1): baja con la contaminación según la sensibilidad de la especie.
  const exitoRepro = (R, e) => lim(1 - e.sens * R.contaminacion * 1.6);

  function cicloRegion(R) {
    const ind = R.industria, cons = R.conservacion;
    // contaminación: sube con la industria, baja (despacio) con la conservación y vuelve poco a poco a su fondo
    R.contaminacion = lim(R.contaminacion + 0.014 * ind * (1 - R.contaminacion) - 0.012 * cons * R.contaminacion - 0.008 * (R.contaminacion - R.base));
    // residuos: tienden a su nivel de fondo; la industria genera más y la conservación los reduce (recoger uno lo
    // descuenta al momento)
    R.residuos = lim(R.residuos + 0.02 * ind * (1 - R.residuos) - 0.012 * cons * R.residuos - 0.006 * (R.residuos - R.residuosBase));
    // hábitat: tiende a lo que permiten la contaminación y los residuos; la conservación ayuda a recuperarlo
    const objetivo = lim(1.05 - 0.85 * R.contaminacion - 0.25 * R.residuos + 0.1 * cons);
    R.habitat = lim(R.habitat + (objetivo > R.habitat ? 0.02 + 0.03 * cons : 0.05) * (objetivo - R.habitat));
    // poblaciones (logística discreta): natalidad × éxito reproductivo × hueco hasta la capacidad de carga; la
    // mortalidad sube con la contaminación y los residuos, y la conservación la reduce.
    R.ultimo = {}; R.crias = 0;
    for (const id of Object.keys(R.pob)) {
      const e = ESP[id], N = R.pob[id];
      if (N <= 0) continue;
      const K = capacidad(R, id);
      const natal = N >= 2 ? e.nat * exitoRepro(R, e) * Math.max(0, 1 - N / Math.max(1, K)) : 0;
      const mort = mortalidadBase(R, e) * (1 - 0.35 * lim(cons)) + (N > K ? 0.04 * (N - K) / Math.max(1, K) : 0);
      const nacen = N * natal, mueren = N * mort;
      let N2 = N + nacen - mueren;
      if (N2 < 1) { N2 = 0; if (!R.extintas.includes(id)) R.extintas.push(id); }   // desaparece de la región
      R.pob[id] = N2;
      R.ultimo[id] = { nacen, mueren, natalidad: natal, mortalidad: mort, exito: exitoRepro(R, e), K };
      R.crias += nacen;
    }
    // el esfuerzo de cada lado se va apagando si no se repite (la reputación, no: está en E.rep)
    R.industria *= 0.94; R.conservacion *= 0.94;
  }

  // Pasa los ciclos que tocan hasta `minutos` (hora de juego en minutos).
  function avanzar(minutos) {
    if (typeof minutos !== 'number' || !isFinite(minutos)) return 0;
    if (E.ultimoCiclo === null) { E.ultimoCiclo = minutos; return 0; }
    let n = Math.floor((minutos - E.ultimoCiclo) / CICLO);
    if (n <= 0) return 0;
    E.ultimoCiclo += n * CICLO;
    n = Math.min(n, MAX_CICLOS);
    for (let i = 0; i < n; i++) { for (const R of Object.values(E.regiones)) cicloRegion(R); E.ciclos++; }
    return n;
  }

  // ------------------------------------------------------------------ acciones del jugador

  function anotar(quien, que, R) {
    E.historial.push({ c: E.ciclos, quien, que, region: R ? R.key : null });
    if (E.historial.length > 80) E.historial.shift();
  }
  const moverEje = (d) => { E.eje = lim(E.eje + d, -100, 100); };
  const subirRep = (quien, d) => { E.rep[quien] = lim(E.rep[quien] + d, 0, 100); };

  // Un turno en una nave de InventRolla: más industria en esa región (y un poco en las vecinas).
  function turnoInventRolla(xm, ym) {
    const R = region(xm, ym);
    R.industria = lim(R.industria + 0.5, 0, 3);
    const [rx, ry] = R.key.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const V = E.regiones[`${rx + dx},${ry + dy}`]; if (V) V.industria = lim(V.industria + 0.15, 0, 3); }
    E.actividad.inventrolla++; E.cuenta.turnos++;
    subirRep('inventrolla', 6); moverEje(-6);
    anotar('inventrolla', 'turno', R);
    return R;
  }

  // Voluntariado con WTF (limpieza, censos): conservación en la región.
  function voluntariadoWTF(xm, ym) {
    const R = region(xm, ym);
    R.conservacion = lim(R.conservacion + 0.5, 0, 3);
    R.residuos = lim(R.residuos - 0.04);
    E.actividad.wtf++; E.cuenta.voluntariados++;
    subirRep('wtf', 5); moverEje(4);
    anotar('wtf', 'voluntariado', R);
    return R;
  }

  // Residuos: recoger uno (a pie o desde la furgo) y entregarlos clasificados en un centro de WTF.
  const totalResiduos = () => Object.values(E.carga.residuos).reduce((a, b) => a + b, 0);
  function recogerResiduo(xm, ym, tipo, enFurgo) {
    if (enFurgo && totalResiduos() >= CAPACIDAD_RESIDUOS) return { lleno: true };
    const R = region(xm, ym);
    R.residuos = lim(R.residuos - 0.006);
    if (enFurgo) E.carga.residuos[tipo] = (E.carga.residuos[tipo] || 0) + 1;
    E.cuenta.residuos++;
    return { ok: true, carga: totalResiduos() };
  }
  function entregarResiduos(xm, ym) {
    const lote = { ...E.carga.residuos }, n = Object.values(lote).reduce((a, b) => a + b, 0);
    if (!n) return null;
    E.carga.residuos = {};
    const R = region(xm, ym);
    R.conservacion = lim(R.conservacion + 0.05 * n, 0, 3);
    E.actividad.wtf++; E.cuenta.entregas++;
    subirRep('wtf', Math.min(8, 1 + n / 3)); moverEje(Math.min(5, n / 4));
    anotar('wtf', `reciclaje:${n}`, R);
    return { lote, n, filas: RESIDUOS.filter((r) => lote[r.id]).map((r) => ({ ...r, n: lote[r.id] })) };
  }

  // Animales: probabilidad de ver cada especie en una región (para los que aparecen junto a la carretera).
  function fauna(xm, ym) {
    const R = region(xm, ym);
    return Object.keys(R.pob).filter((id) => R.pob[id] >= 1).map((id) => ({
      id, peso: R.pob[id] / Math.max(1, ESP[id].K), afectado: lim(ESP[id].sens * R.contaminacion * 1.5),
      crias: R.ultimo[id] ? R.ultimo[id].natalidad > 0.02 : false }));
  }
  const capacidadAnimales = () => (E.equipo.transportin ? CAPACIDAD_AMPLIADA : CAPACIDAD_ANIMALES);
  function cargarAnimal(a) {
    if (E.carga.animales.length >= capacidadAnimales()) return false;
    E.carga.animales.push({ id: E.sigId++, tipo: a.tipo, region: a.region, mutante: !!a.mutante, estado: 'rescatado' });
    return true;
  }
  // Entregar en el hospital de WTF: empieza la rehabilitación (tarda unos ciclos y luego se libera).
  function entregarAnimales(xm, ym) {
    const n = E.carga.animales.length;
    if (!n) return null;
    const R = region(xm, ym), lista = E.carga.animales;
    E.carga.animales = [];
    for (const a of lista) E.rehab.push({ ...a, estado: 'rehabilitacion', desde: E.ciclos, avisos: 0 });
    E.cuenta.rescates += n; E.actividad.wtf++;
    subirRep('wtf', 4 * n); moverEje(5 * n);
    anotar('wtf', `rescate:${n}`, R);
    return lista;
  }
  // Avisar a WTF (especie protegida o peligrosa): se lo llevan ellos, sin pasar por el transportín.
  function avisarWTF(a, xm, ym) {
    const R = region(xm, ym);
    E.rehab.push({ id: E.sigId++, tipo: a.tipo, region: a.region, mutante: !!a.mutante, estado: 'rehabilitacion', desde: E.ciclos, avisos: 0 });
    E.cuenta.rescates++; E.actividad.wtf++;
    subirRep('wtf', 2); moverEje(3);
    anotar('wtf', 'aviso:1', R);
  }
  // Avance de la rehabilitación: devuelve los avisos que toca mandar (SMS de WTF).
  function rehabilitar() {
    const avisos = [];
    for (const a of E.rehab) {
      const ciclos = E.ciclos - a.desde, e = ESP[a.tipo];
      if (a.estado === 'rehabilitacion' && ciclos >= 3) { a.estado = 'recuperado'; avisos.push({ a, texto: `WTF: ${e ? e.nombre.toLowerCase() : a.tipo} #${a.id} ya come solo y se recupera bien.` }); }
      else if (a.estado === 'recuperado' && ciclos >= 6) {
        a.estado = 'reintroducido';
        const R = E.regiones[a.region];
        // vuelve a su región; si su especie ya no está allí, uno solo no basta para que se reproduzca
        if (R && R.pob[a.tipo] !== undefined) R.pob[a.tipo] += 1;
        E.cuenta.liberados++;
        avisos.push({ a, texto: `WTF: ${e ? e.nombre.toLowerCase() : a.tipo} #${a.id} liberado en su habitat. Gracias por el rescate.` });
      }
    }
    E.rehab = E.rehab.filter((a) => a.estado !== 'reintroducido' || E.ciclos - a.desde < 12);
    return avisos;
  }

  // ------------------------------------------------------------------ indicadores

  function conservacion(R, id) {
    const N = R.pob[id] || 0, Kb = R.Kb[id] || 1;
    if (N <= 0) return 'desaparecida de la región';
    const f = N / Kb;                               // en equilibrio, sin presión, ronda 0,45
    return f > 0.35 ? 'favorable' : f > 0.15 ? 'desfavorable-inadecuado' : 'desfavorable-malo';
  }
  function resumen(xm, ym) {
    const R = typeof xm === 'object' ? xm : region(xm, ym);
    const especies = ESPECIES.filter((e) => R.pob[e.id] !== undefined).map((e) => ({
      id: e.id, nombre: e.nombre, cientifico: e.cientifico, N: Math.round(R.pob[e.id]), K: Math.round(capacidad(R, e.id)),
      natalidad: R.ultimo[e.id] ? R.ultimo[e.id].natalidad : null, mortalidad: R.ultimo[e.id] ? R.ultimo[e.id].mortalidad : null,
      exito: exitoRepro(R, e), estado: conservacion(R, e.id), protegida: !!e.protegida }));
    const vivas = especies.filter((e) => e.N >= 1);
    return { key: R.key, contaminacion: R.contaminacion, habitat: R.habitat, residuos: R.residuos,
      riqueza: vivas.length, abundancia: vivas.reduce((a, e) => a + e.N, 0), especies, extintas: R.extintas.slice(), crias: R.crias };
  }
  function totales() {
    const act = E.actividad.wtf + E.actividad.inventrolla || 1;
    return { rep: { ...E.rep }, eje: E.eje, actividad: { wtf: E.actividad.wtf / act, inventrolla: E.actividad.inventrolla / act },
      cuenta: { ...E.cuenta }, ciclos: E.ciclos, regiones: Object.keys(E.regiones).length };
  }

  return {
    REGION, CICLO, ESPECIES, ESP, RESIDUOS, ESTADOS, CAPACIDAD_RESIDUOS,
    get estado() { return E; },
    region, claveDe, avanzar, resumen, totales, fauna,
    turnoInventRolla, voluntariadoWTF, recogerResiduo, entregarResiduos, totalResiduos,
    cargarAnimal, entregarAnimales, avisarWTF, rehabilitar, capacidadAnimales,
    equipar(que) { E.equipo[que] = true; },
    guardar() {
      // poblaciones redondeadas a décimas: la partida no crece sin control
      const regiones = Object.fromEntries(Object.entries(E.regiones).map(([k, R]) => [k, { ...R,
        pob: Object.fromEntries(Object.entries(R.pob).map(([id, n]) => [id, Math.round(n * 10) / 10])), ultimo: {} }]));
      return JSON.parse(JSON.stringify({ ...E, regiones }));
    },
    cargar(p) {
      E = nuevo();
      if (p && p.v === 1) Object.assign(E, p, { carga: { residuos: { ...(p.carga && p.carga.residuos) }, animales: [...((p.carga && p.carga.animales) || [])] } });
    },
  };
})();
