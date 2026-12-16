// CAR(A)VAN · núcleo: la partida guardada, compartida por la vista 2D (motor.js) y la 3D (3d/conduce3d.js).
//
// Una sola partida para las dos vistas: la 2D la escribe entera (motor.js → guardarPartida) y la 3D solo toca lo suyo
// (dónde está la furgo y la hora) al volver. No dibuja ni depende del DOM salvo localStorage.
//
// Coordenadas: el mapa 2D de España va en píxeles del juego, k = T / metrosPorCasilla píxeles por metro (datos.js →
// mundo); la 3D va en metros. 1 casilla = T px.
window.CaravanPartida = (() => {
  'use strict';
  const CLAVE = 'caravan-partida-v1';
  const T = 16;
  const D = () => window.CARAVAN || {};
  const mundo = () => D().mundo || { id: 'espana', metrosPorCasilla: 500 };
  const k = () => T / (mundo().metrosPorCasilla || 500);

  function leer() {
    try { const p = JSON.parse(localStorage.getItem(CLAVE) || 'null'); return p && (p.v === 1 || p.v === 2) ? p : null; }
    catch (e) { return null; }
  }
  function escribir(p) {
    try { localStorage.setItem(CLAVE, JSON.stringify(p)); return true; } catch (e) { return false; }
  }
  // ¿Tiene ya la furgo? (sin las llaves la historia aún no ha llegado a la carretera)
  const conFurgo = (p) => !!(p && Array.isArray(p.flags) && p.flags.includes('llaves'));

  // Dónde está la furgo, en metros del mapa de España; null si está en una ciudad o en un interior.
  function furgoEnMetros(p) {
    const f = p && p.furgo;
    if (!f || f.mapa !== mundo().id || f.lugar || typeof f.x !== 'number') return null;
    return { x: f.x / k(), z: f.y / k(), a: f.ang || 0 };
  }
  // El sitio de España en el que está la partida cuando no es la carretera: la salida de un pueblo si la furgo está
  // aparcada en una (furgo.lugar), si no la ciudad de casa (Badajoz) para sus mapas e interiores. Devuelve el nombre
  // del pueblo (lo busca la vista 3D en el mapa).
  function ciudadDe(p) {
    if (!p) return null;
    const f = p.furgo;
    if (f && f.mapa === mundo().id && f.lugar) return f.lugar;
    return mundo().casa || 'Badajoz';
  }
  // Vuelve del 3D: la furgo (y tú dentro) en la carretera donde la dejaste, mirando hacia donde ibas, y la hora.
  function desde3D(p, { x, z, a, reloj }) {
    const K = k(), id = mundo().id;
    p.mapa = id; p.modo = 'furgo'; p.bici = false;
    p.furgo = { mapa: id, x: Math.round(x * K), y: Math.round(z * K), ang: +(+a).toFixed(3) };
    p.jugador = { x: Math.floor((x * K) / T), y: Math.floor((z * K) / T), dir: (p.jugador && p.jugador.dir) || 'abajo' };
    if (typeof reloj === 'number' && isFinite(reloj)) p.reloj = reloj;
    p.desde3d = new Date().toISOString().slice(0, 19);
    return p;
  }
  // Dónde se juega la carretera: '3d' (la vista 3D; las ciudades, en 2D) o '2d'. Se cambia con «🧪 3D» en el juego y
  // con «2D» en la vista 3D.
  const CARRETERA = 'caravan-carretera';
  function carretera() { try { return localStorage.getItem(CARRETERA) === '2d' ? '2d' : '3d'; } catch (e) { return '3d'; } }
  function ponerCarretera(v) { try { localStorage.setItem(CARRETERA, v === '2d' ? '2d' : '3d'); } catch (e) { /* modo privado */ } }
  return { CLAVE, T, get k() { return k(); }, leer, escribir, conFurgo, furgoEnMetros, ciudadDe, desde3D,
    get carretera() { return carretera(); }, ponerCarretera };
})();
