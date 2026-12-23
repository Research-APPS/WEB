// CAR(A)VAN · núcleo: cómo se dibuja una persona en pixel art (16 × 16), igual en la vista 2D (motor.js) y en la 3D
// (3d/conduce3d.js, que la pinta en un lienzo pequeño y la pone de cartel que mira a la cámara).
//
// `a` es el aspecto (datos.js: prota, agentes del INABA, vecinos…): pelo, piel, camisa ('arcoiris' o un color),
// pantalón y extras (punta, largo, parche, cinta, chip, bufón, gorra, arlequín). `dir`: arriba, abajo, izquierda o
// derecha. `fase`: 0 quieto, 1 y 2 los pasos. `reloj`: segundos, para el parpadeo del chip del INABA.
window.CaravanPersonas = (() => {
  'use strict';
  const ARCOIRIS = ['#e43b3b', '#f08a24', '#f3d03b', '#4cb84a', '#2f8fd8', '#4b3cc0', '#a43cc0'];
  const r = (c, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

  function dibujar(c, a, x, y, dir, fase, sombra, reloj = 0) {
    // ¿Hay un sprite dibujado a mano para este aspecto? (nucleo/sprites.js, juego_sprites.py importar)
    if (window.CaravanSprites && window.CaravanSprites.persona(c, a, x, y, dir, fase, sombra)) return;
    x = Math.round(x); y = Math.round(y);
    const bote = fase ? 1 : 0;
    if (sombra) r(c, x + 3, y + 15, 10, 2, 'rgba(0,0,0,.25)');
    const izq = fase === 1 ? 2 : 3, der = fase === 2 ? 2 : 3;
    r(c, x + 5, y + 12, 2, izq, a.pantalon); r(c, x + 9, y + 12, 2, der, a.pantalon);
    y -= bote;
    if (a.camisa === 'arcoiris') ARCOIRIS.slice(0, 5).forEach((col, i) => r(c, x + 4, y + 7 + i, 8, 1, col));
    else if (a.arlequin) {                          // rombos de arlequín
      for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 8; xx++) r(c, x + 4 + xx, y + 7 + yy, 1, 1, ((xx >> 1) + (yy >> 1)) % 2 ? a.arlequin[0] : a.arlequin[1]);
    } else r(c, x + 4, y + 7, 8, 5, a.camisa);
    r(c, x + 3, y + 8, 1, 3, a.piel); r(c, x + 12, y + 8, 1, 3, a.piel);
    r(c, x + 5, y + 2, 6, 5, a.piel);
    if (dir === 'arriba') {
      r(c, x + 4, y + 1, 8, 6, a.pelo);
      if (a.largo) r(c, x + 4, y + 7, 8, 3, a.pelo);
    } else {
      r(c, x + 4, y + 1, 8, 2, a.pelo);
      if (dir !== 'derecha') r(c, x + 4, y + 3, 1, a.largo ? 7 : 3, a.pelo);
      if (dir !== 'izquierda') r(c, x + 11, y + 3, 1, a.largo ? 7 : 3, a.pelo);
      if (dir === 'izquierda') r(c, x + 9, y + 3, 3, a.largo ? 7 : 3, a.pelo);
      if (dir === 'derecha') r(c, x + 4, y + 3, 3, a.largo ? 7 : 3, a.pelo);
      const ojo = '#1d1b24';
      if (dir === 'abajo') {
        r(c, x + 6, y + 4, 1, 1, ojo);
        if (a.parche) r(c, x + 8, y + 4, 3, 2, '#111'); else r(c, x + 9, y + 4, 1, 1, ojo);
      } else if (dir === 'izquierda') r(c, x + 5, y + 4, 1, 1, ojo);
      else if (a.parche) r(c, x + 9, y + 4, 2, 2, '#111'); else r(c, x + 10, y + 4, 1, 1, ojo);
    }
    if (a.punta) { r(c, x + 5, y, 1, 1, a.pelo); r(c, x + 8, y, 1, 1, a.pelo); r(c, x + 10, y, 1, 1, a.pelo); }
    if (a.cinta) r(c, x + 4, y + 2, 8, 1, a.cinta);
    // el chip IMT del cuello: siempre azul (solo parpadea su brillo; los colores de cada agente no cambian)
    if (a.chip) { r(c, x + 6, y + 6, 4, 1, '#1d1b24'); r(c, x + 7, y + 6, 2, 1, Math.floor(reloj * 1.5) % 3 ? '#57c7ff' : '#2a6f9a'); }
    if (a.bufon) {                                  // gorro de bufón con cascabeles
      r(c, x + 4, y, 8, 2, a.bufon[0]); r(c, x + 8, y, 4, 2, a.bufon[1]);
      r(c, x + 2, y - 2, 3, 2, a.bufon[0]); r(c, x + 11, y - 2, 3, 2, a.bufon[1]);
      r(c, x + 1, y - 3, 2, 2, '#ffd54a'); r(c, x + 13, y - 3, 2, 2, '#ffd54a');
    }
    if (a.gorra) {
      r(c, x + 4, y + 1, 8, 2, a.gorra);
      if (dir === 'abajo') r(c, x + 4, y + 3, 8, 1, a.gorra);
      if (dir === 'izquierda') r(c, x + 2, y + 2, 3, 1, a.gorra);
      if (dir === 'derecha') r(c, x + 11, y + 2, 3, 1, a.gorra);
    }
  }

  // Los agentes del INABA: cada uno con su paleta fija (datos.js → agentesINABA), por turno.
  function agente(D, i) {
    const A = D.agentesINABA, ag = A[((i % A.length) + A.length) % A.length];
    return { nombre: ag.nombre, aspecto: { pelo: '#1d1b24', piel: '#f4efe6', camisa: ag.rombos[0], arlequin: ag.rombos, pantalon: '#1d1b24', chip: true, bufon: ag.rombos } };
  }
  return { dibujar, agente, ARCOIRIS };
})();
