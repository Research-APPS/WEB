// CAR(A)VAN · mando de PS3 (DualShock 3) por USB con WebHID (Chrome, Edge, Opera).
// En macOS el sistema no «despierta» el DualShock 3: se queda con las cuatro luces parpadeando y no manda nada, así
// que la API de mandos del navegador no lo ve. Aquí se le manda la orden de arranque (la misma que le manda Linux o
// la propia PS3), se enciende la luz 1 y se leen los botones directamente. También vibra.
window.CaravanPS3 = (() => {
  'use strict';

  const FILTRO = { vendorId: 0x054c, productId: 0x0268 };       // Sony · PLAYSTATION(R)3 Controller
  const disponible = !!(navigator.hid && window.isSecureContext);
  if (!disponible) setTimeout(() => anota(navigator.hid ? 'WebHID necesita https o localhost' : 'este navegador no tiene WebHID: usa Chrome'), 0);
  let dispositivo = null, estado = null, crudo = null, vibrando = null, informes = 0;
  const registro = [];          // qué ha pasado en cada paso, para el panel ?mando
  const anota = (t) => { registro.push(t); if (registro.length > 14) registro.shift(); };
  const fallo = (e) => (e && (e.name || e.message) ? `${e.name || ''} ${e.message || ''}`.trim() : String(e));

  // Informe de salida: vibración (5 bytes), relleno, luces encendidas (bit 1 = luz 1) y cómo parpadea cada luz.
  function salida(luces = 0x02, debil = 0, fuerte = 0) {
    const r = new Uint8Array(48);
    r.set([0x00, debil ? 0xfe : 0, debil ? 1 : 0, fuerte ? 0xfe : 0, fuerte]);
    r[9] = luces;
    for (let i = 0; i < 4; i++) r.set([0xff, 0x27, 0x10, 0x00, 0x32], 10 + i * 5);
    return r;
  }

  async function activar(d) {
    if (dispositivo === d) return;
    anota(`encontrado: ${d.productName || '?'} (${d.vendorId.toString(16)}:${d.productId.toString(16)})`);
    const ids = (d.collections || []).flatMap((c) => [
      ...(c.inputReports || []).map((r) => `in ${r.reportId}`), ...(c.featureReports || []).map((r) => `feat ${r.reportId}`)]);
    if (ids.length) anota(`informes: ${ids.join(', ')}`);
    try { if (!d.opened) await d.open(); anota('abierto'); }
    catch (e) { anota(`no se puede abrir: ${fallo(e)}`); throw e; }
    d.addEventListener('inputreport', leer);
    // Lo que hace Linux para ponerlo en marcha por USB: pedirle dos informes de configuración y mandarle la orden 0xF4.
    for (const id of [0xf2, 0xf5]) {
      try { const r = await d.receiveFeatureReport(id); anota(`leído 0x${id.toString(16)} (${r.byteLength} bytes)`); }
      catch (e) { anota(`0x${id.toString(16)} falla: ${fallo(e)}`); }
    }
    try { await d.sendFeatureReport(0xf4, new Uint8Array([0x42, 0x0c, 0x00, 0x00])); anota('orden de arranque 0xF4 enviada'); }
    catch (e) { anota(`0xF4 falla: ${fallo(e)}`); }
    try { await d.sendReport(0x01, salida()); anota('luz 1 encendida'); }
    catch (e) { anota(`luces fallan: ${fallo(e)}`); }
    dispositivo = d;
    // Sin datos al rato: en el Mac muchas veces hay que pulsar el botón PS del centro para que empiece a mandar.
    setTimeout(() => {
      if (dispositivo === d && !informes) {
        anota('sin datos todavía: pulsa el botón PS del centro');
        window.dispatchEvent(new CustomEvent('caravan-mando', { detail: { aviso: 'Pulsa el botón PS del centro del mando' } }));
      }
    }, 1500);
    window.dispatchEvent(new CustomEvent('caravan-mando', { detail: { id: 'PS3 (USB)', ps3: true } }));
  }

  function leer(e) {
    if (!informes++) anota(`primer dato recibido (informe ${e.reportId}, ${e.data.byteLength} bytes)`);
    if (e.reportId !== 1 && e.reportId !== 0) return;
    const v = e.data, o = e.reportId === 0 && v.getUint8(0) === 1 ? 1 : 0;   // sin id de informe, el primer byte es el id
    if (v.byteLength < 19 + o) return;
    const b = (i) => v.getUint8(i + o);
    crudo = [...new Uint8Array(v.buffer, v.byteOffset, Math.min(v.byteLength, 26))];
    const b1 = b(1), b2 = b(2), eje = (x) => (x - 128) / 127;
    estado = {
      select: !!(b1 & 1), l3: !!(b1 & 2), start: !!(b1 & 8),
      arriba: !!(b1 & 16), derecha: !!(b1 & 32), abajo: !!(b1 & 64), izquierda: !!(b1 & 128),
      l2: !!(b2 & 1), r2: !!(b2 & 2), l1: !!(b2 & 4), r1: !!(b2 & 8),
      triangulo: !!(b2 & 16), circulo: !!(b2 & 32), x: !!(b2 & 64), cuadrado: !!(b2 & 128), ps: !!(b(3) & 1),
      lx: eje(b(5)), ly: eje(b(6)),
      gas: b(18) / 255 || (b2 & 2 ? 1 : 0), freno: b(17) / 255 || (b2 & 1 ? 1 : 0),
    };
  }

  async function conectar() {
    if (!disponible) return false;
    try {
      const [d] = await navigator.hid.requestDevice({ filters: [FILTRO] });
      if (!d) { anota('no elegiste ningún mando en la lista'); return false; }
      await activar(d);
      return true;
    } catch (e) { anota(`error al conectar: ${fallo(e)}`); return false; }
  }

  if (disponible) {
    // Si ya diste permiso otro día, se conecta solo.
    navigator.hid.getDevices().then((lista) => {
      const d = lista.find((x) => x.vendorId === FILTRO.vendorId && x.productId === FILTRO.productId);
      if (d) activar(d).catch(() => {});
      else anota('aún sin permiso: pulsa «🎮 Mando PS3»');
    });
    navigator.hid.addEventListener('connect', (e) => {
      if (e.device.vendorId === FILTRO.vendorId && e.device.productId === FILTRO.productId) activar(e.device).catch(() => {});
    });
    navigator.hid.addEventListener('disconnect', (e) => {
      if (e.device === dispositivo) { dispositivo = null; estado = null; informes = 0; anota('desconectado'); }
    });
  }

  return {
    disponible,
    conectar,
    get conectado() { return !!dispositivo; },
    estado: () => (dispositivo ? estado : null),
    crudo: () => crudo,
    registro: () => registro,
    informes: () => informes,
    // fuerza 0-1 durante ms milisegundos
    vibrar(fuerza, ms = 200) {
      if (!dispositivo) return;
      clearTimeout(vibrando);
      dispositivo.sendReport(0x01, salida(0x02, fuerza > 0.5 ? 1 : 0, Math.round(fuerza * 255))).catch(() => {});
      vibrando = setTimeout(() => dispositivo && dispositivo.sendReport(0x01, salida()).catch(() => {}), ms);
    },
  };
})();
