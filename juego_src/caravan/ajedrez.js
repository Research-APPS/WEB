// CAR(A)VAN · ajedrez contra un personaje. Motor propio y pequeño: movimientos legales (enroque, al paso,
// coronación a dama) y búsqueda alfa-beta a poca profundidad según el `nivel` del rival.
// Juegas con blancas. Botón «Ganar (test)» para saltarse la partida mientras se prueba el juego.
(() => {
  'use strict';
  const E = (window.CaravanEscenas = window.CaravanEscenas || {});

  // ------------------------------------------------------------------ reglas
  // Tablero: 64 casillas, índice = fila * 8 + columna; fila 0 = la octava (arriba). Mayúsculas = blancas.
  const INICIAL = 'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR';
  const VALOR = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const CABALLO = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const REY = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const ALFIL = [[-1, -1], [-1, 1], [1, -1], [1, 1]], TORRE = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  const color = (p) => (p === '.' ? null : p === p.toUpperCase() ? 'w' : 'b');
  const nueva = () => ({ b: INICIAL.split(''), turno: 'w', enroque: { K: true, Q: true, k: true, q: true }, ep: -1 });

  function pseudo(s) {
    const out = [], col = s.turno, b = s.b;
    const add = (de, a, extra) => out.push({ de, a, ...extra });
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (color(p) !== col) continue;
      const t = p.toLowerCase(), f = i >> 3, c = i & 7;
      if (t === 'p') {
        const dir = col === 'w' ? -1 : 1, salida = col === 'w' ? 6 : 1, ultima = col === 'w' ? 0 : 7;
        const f1 = f + dir;
        if (f1 < 0 || f1 > 7) continue;
        const promo = f1 === ultima ? { promo: col === 'w' ? 'Q' : 'q' } : {};
        if (b[f1 * 8 + c] === '.') {
          add(i, f1 * 8 + c, promo);
          if (f === salida && b[(f + 2 * dir) * 8 + c] === '.') add(i, (f + 2 * dir) * 8 + c, { doble: true });
        }
        for (const dc of [-1, 1]) {
          const c1 = c + dc;
          if (c1 < 0 || c1 > 7) continue;
          const j = f1 * 8 + c1;
          if (b[j] !== '.' && color(b[j]) !== col) add(i, j, promo);
          else if (j === s.ep) add(i, j, { alPaso: true });
        }
      } else if (t === 'n' || t === 'k') {
        for (const [df, dc] of t === 'n' ? CABALLO : REY) {
          const f1 = f + df, c1 = c + dc;
          if (f1 < 0 || f1 > 7 || c1 < 0 || c1 > 7) continue;
          if (color(b[f1 * 8 + c1]) !== col) add(i, f1 * 8 + c1);
        }
        if (t === 'k') enroques(s, i, add);
      } else {
        const dirs = t === 'b' ? ALFIL : t === 'r' ? TORRE : ALFIL.concat(TORRE);
        for (const [df, dc] of dirs) {
          for (let f1 = f + df, c1 = c + dc; f1 >= 0 && f1 < 8 && c1 >= 0 && c1 < 8; f1 += df, c1 += dc) {
            const q = b[f1 * 8 + c1];
            if (q === '.') { add(i, f1 * 8 + c1); continue; }
            if (color(q) !== col) add(i, f1 * 8 + c1);
            break;
          }
        }
      }
    }
    return out;
  }

  function enroques(s, i, add) {
    const w = s.turno === 'w', rival = w ? 'b' : 'w', b = s.b;
    if (i !== (w ? 60 : 4) || atacada(s, i, rival)) return;
    const corto = w ? 'K' : 'k', largo = w ? 'Q' : 'q';
    if (s.enroque[corto] && b[i + 1] === '.' && b[i + 2] === '.' && !atacada(s, i + 1, rival)) add(i, i + 2, { enroque: 'corto' });
    if (s.enroque[largo] && b[i - 1] === '.' && b[i - 2] === '.' && b[i - 3] === '.' && !atacada(s, i - 1, rival)) add(i, i - 2, { enroque: 'largo' });
  }

  // ¿Ataca el color `por` la casilla i?
  function atacada(s, i, por) {
    const b = s.b, f = i >> 3, c = i & 7, may = por === 'w';
    const es = (j, t) => b[j] === (may ? t.toUpperCase() : t);
    const pf = f + (may ? 1 : -1);                         // los peones blancos atacan hacia arriba
    if (pf >= 0 && pf < 8) for (const dc of [-1, 1]) { const c1 = c + dc; if (c1 >= 0 && c1 < 8 && es(pf * 8 + c1, 'p')) return true; }
    for (const [df, dc] of CABALLO) { const f1 = f + df, c1 = c + dc; if (f1 >= 0 && f1 < 8 && c1 >= 0 && c1 < 8 && es(f1 * 8 + c1, 'n')) return true; }
    for (const [df, dc] of REY) { const f1 = f + df, c1 = c + dc; if (f1 >= 0 && f1 < 8 && c1 >= 0 && c1 < 8 && es(f1 * 8 + c1, 'k')) return true; }
    for (const [dirs, piezas] of [[ALFIL, 'bq'], [TORRE, 'rq']]) {
      for (const [df, dc] of dirs) {
        for (let f1 = f + df, c1 = c + dc; f1 >= 0 && f1 < 8 && c1 >= 0 && c1 < 8; f1 += df, c1 += dc) {
          const q = b[f1 * 8 + c1];
          if (q === '.') continue;
          if (color(q) === por && piezas.includes(q.toLowerCase())) return true;
          break;
        }
      }
    }
    return false;
  }

  function hacer(s, m) {
    const b = s.b.slice(), p = b[m.de];
    const n = { b, turno: s.turno === 'w' ? 'b' : 'w', enroque: { ...s.enroque }, ep: -1 };
    b[m.a] = m.promo || p; b[m.de] = '.';
    if (m.alPaso) b[m.a + (s.turno === 'w' ? 8 : -8)] = '.';
    if (m.doble) n.ep = (m.de + m.a) / 2;
    if (m.enroque === 'corto') { b[m.a - 1] = b[m.a + 1]; b[m.a + 1] = '.'; }
    if (m.enroque === 'largo') { b[m.a + 1] = b[m.a - 2]; b[m.a - 2] = '.'; }
    if (p === 'K') n.enroque.K = n.enroque.Q = false;
    if (p === 'k') n.enroque.k = n.enroque.q = false;
    for (const [casilla, derecho] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.de === casilla || m.a === casilla) n.enroque[derecho] = false;
    return n;
  }

  const rey = (s, col) => s.b.indexOf(col === 'w' ? 'K' : 'k');
  const enJaque = (s, col = s.turno) => atacada(s, rey(s, col), col === 'w' ? 'b' : 'w');

  function legales(s) {
    return pseudo(s).filter((m) => !enJaque(hacer(s, m), s.turno));
  }

  // ------------------------------------------------------------------ la máquina

  function evaluar(s) {                                     // desde las blancas
    let v = 0;
    for (let i = 0; i < 64; i++) {
      const p = s.b[i];
      if (p === '.') continue;
      const t = p.toLowerCase(), f = i >> 3, c = i & 7, w = p !== t;
      let x = VALOR[t];
      const centro = 3.5 - Math.max(Math.abs(3.5 - f), Math.abs(3.5 - c));
      if (t === 'n' || t === 'b') x += centro * 8;
      if (t === 'p') x += (w ? 6 - f : f - 1) * 6 + (c > 1 && c < 6 ? centro * 4 : 0);
      v += w ? x : -x;
    }
    return v;
  }

  function negamax(s, prof, alfa, beta) {
    const ms = legales(s);
    if (!ms.length) return enJaque(s) ? -100000 - prof : 0;
    if (prof === 0) return (s.turno === 'w' ? 1 : -1) * evaluar(s);
    ms.sort((a, b) => (s.b[b.a] !== '.') - (s.b[a.a] !== '.'));
    for (const m of ms) {
      const v = -negamax(hacer(s, m), prof - 1, -beta, -alfa);
      if (v > alfa) alfa = v;
      if (alfa >= beta) break;
    }
    return alfa;
  }

  function mejor(s, nivel) {
    const prof = Math.max(1, Math.min(3, nivel));
    const ruido = nivel <= 1 ? 60 : 12;                     // Paco juega con alegría
    let mejorV = -Infinity, elegido = null;
    for (const m of legales(s)) {
      const v = -negamax(hacer(s, m), prof - 1, -Infinity, Infinity) + Math.random() * ruido;
      if (v > mejorV) { mejorV = v; elegido = m; }
    }
    return elegido;
  }

  // ------------------------------------------------------------------ la escena

  const GLIFO = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const X0 = 4, Y0 = 8, L = 20;

  E.ajedrez = (api, op, fin) => {
    const nivel = op.nivel || 1, rival = op.rival || 'Rival';
    let s = nueva(), sel = -1, cursor = 52, destinos = [], ultima = null, estado = 'juegas', piensa = false, fin2 = null, jugadas = 0;
    const ui = api.ui();
    ui.classList.add('lado');                                  // a la derecha del tablero, sin taparlo
    ui.innerHTML = '<div class="e-texto"><span class="e-linea"></span></div><div class="e-botones">'
      + '<button type="button" class="ganar-test">🏆 Ganar (test)</button><button type="button" class="salir">🏳 Rendirse</button></div>';
    const linea = ui.querySelector('.e-linea');
    ui.querySelector('.ganar-test').addEventListener('click', () => terminar('gana', 'Ganas la partida (atajo de pruebas).'));
    ui.querySelector('.salir').addEventListener('click', () => terminar('pierde', `Te rindes. ${rival} sonríe.`));
    const decir = (t) => { linea.textContent = t; };
    decir(`Juegas con blancas contra ${rival}. Toca una pieza y luego su destino (o flechas + A).`);

    function terminar(res, texto) {
      if (fin2) return;
      estado = 'fin'; decir(texto);
      fin2 = { res, t: 1.8 };
    }

    function comprobar() {
      const ms = legales(s);
      if (!ms.length) {
        if (enJaque(s)) terminar(s.turno === 'w' ? 'pierde' : 'gana', s.turno === 'w' ? `Jaque mate. Gana ${rival}.` : '¡Jaque mate! Ganas la partida.');
        else terminar('tablas', 'Rey ahogado: tablas.');
        return true;
      }
      if (jugadas >= 160) { terminar('tablas', 'Demasiadas jugadas: tablas.'); return true; }
      if (enJaque(s)) decir(s.turno === 'w' ? '¡Jaque! Protege a tu rey.' : `Jaque a ${rival}.`);
      return false;
    }

    function jugar(m) {
      s = hacer(s, m); ultima = m; sel = -1; destinos = []; jugadas += 1;
      if (comprobar()) return;
      if (s.turno === 'b') {
        piensa = true;
        if (!enJaque(s)) decir(`${rival} piensa…`);
        setTimeout(() => {
          if (estado === 'fin') return;
          const m2 = mejor(s, nivel);
          piensa = false;
          s = hacer(s, m2); ultima = m2; jugadas += 1;
          if (!comprobar()) decir(enJaque(s) ? '¡Jaque! Protege a tu rey.' : 'Te toca.');
        }, 350);
      }
    }

    function tocar(i) {
      if (estado === 'fin' || piensa || s.turno !== 'w') return;
      const m = destinos.find((d) => d.a === i);
      if (m) { jugar(m); return; }
      if (color(s.b[i]) === 'w') { sel = i; destinos = legales(s).filter((d) => d.de === i); }
      else { sel = -1; destinos = []; }
    }

    return {
      actualizar(dt) {
        if (fin2) { fin2.t -= dt; if (fin2.t <= 0) fin(fin2.res); return; }
        const I = api.Entrada;
        const f = cursor >> 3, c = cursor & 7;
        if (I.pulsa('arriba') && f > 0) cursor -= 8;
        if (I.pulsa('abajo') && f < 7) cursor += 8;
        if (I.pulsa('izquierda') && c > 0) cursor -= 1;
        if (I.pulsa('derecha') && c < 7) cursor += 1;
        if (I.pulsa('a')) tocar(cursor);
        if (I.pulsa('b')) { sel = -1; destinos = []; }
      },
      clic(x, y) {
        const c = Math.floor((x - X0) / L), f = Math.floor((y - Y0) / L);
        if (c < 0 || c > 7 || f < 0 || f > 7) return;
        cursor = f * 8 + c;
        tocar(cursor);
      },
      dibujar(cx) {
        const r = (x, y, w, h, col) => api.r(cx, x, y, w, h, col);
        r(0, 0, 240, 176, '#2a2436');
        const jaque = enJaque(s) ? rey(s, s.turno) : -1;
        for (let i = 0; i < 64; i++) {
          const f = i >> 3, c = i & 7, x = X0 + c * L, y = Y0 + f * L;
          let col = (f + c) % 2 ? '#8a6a4a' : '#e8d8b0';
          if (ultima && (i === ultima.de || i === ultima.a)) col = (f + c) % 2 ? '#a8a04a' : '#e8e080';
          if (i === sel) col = '#5fd0f0';
          if (i === jaque) col = '#e53935';
          r(x, y, L, L, col);
          if (destinos.some((d) => d.a === i)) r(x + 8, y + 8, 4, 4, 'rgba(20,18,26,0.55)');
          const p = s.b[i];
          if (p !== '.') {
            cx.font = '17px serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
            cx.lineWidth = 2; cx.strokeStyle = p === p.toUpperCase() ? '#14121a' : '#f2ead8';
            cx.strokeText(GLIFO[p.toLowerCase()], x + L / 2, y + L / 2 + 1);
            cx.fillStyle = p === p.toUpperCase() ? '#fbf6e4' : '#14121a';
            cx.fillText(GLIFO[p.toLowerCase()], x + L / 2, y + L / 2 + 1);
          }
        }
        const fc = cursor >> 3, cc = cursor & 7;
        cx.strokeStyle = '#ffd54a'; cx.lineWidth = 1; cx.strokeRect(X0 + cc * L + 0.5, Y0 + fc * L + 0.5, L - 1, L - 1);
        cx.textBaseline = 'alphabetic'; cx.textAlign = 'left'; cx.font = '8px monospace'; cx.fillStyle = '#f2ead8';
        cx.fillText(rival.toUpperCase(), 170, 16);
        cx.fillText(`nivel ${nivel}`, 170, 26);
        
        cx.fillText(s.turno === 'w' ? '▶ tu turno' : '… piensa', 170, 36);
        // piezas capturadas
        const cuenta = (p) => s.b.filter((q) => q === p).length;
        const ini = { p: 8, n: 2, b: 2, r: 2, q: 1 };
        let k = 0;
        for (const t of 'qrbnp') for (let i = cuenta(t); i < ini[t]; i++, k++) { cx.fillStyle = '#a89cb8'; cx.font = '10px serif'; cx.fillText(GLIFO[t], 170 + (k % 6) * 11, 70 - Math.floor(k / 6) * 10); }
        k = 0;
        for (const t of 'QRBNP') for (let i = cuenta(t); i < ini[t.toLowerCase()]; i++, k++) { cx.fillStyle = '#fbf6e4'; cx.font = '10px serif'; cx.fillText(GLIFO[t.toLowerCase()], 170 + (k % 6) * 11, 50 + Math.floor(k / 6) * 10); }
      },
    };
  };

  E.ajedrez.motor = { nueva, legales, hacer, enJaque, mejor };   // para las pruebas
})();
