// CAR(A)VAN · pelea de recreativa clásica: vista lateral, al mejor de 3 rondas.
// ← → andar · ↑ saltar · ↓ agacharse · A puñetazo · B patada · ↓ + A gancho · mantener «atrás» = cubrirse.
(() => {
  'use strict';
  const E = (window.CaravanEscenas = window.CaravanEscenas || {});
  const SUELO = 150, U = 3;                      // U: tamaño de un "píxel" del luchador
  const GOLPES = {
    puno: { dur: 0.28, activo: [0.08, 0.16], alcance: 30, dano: 7, aturde: 0.22, empuje: 40 },
    patada: { dur: 0.42, activo: [0.14, 0.26], alcance: 38, dano: 10, aturde: 0.3, empuje: 70 },
    gancho: { dur: 0.55, activo: [0.12, 0.24], alcance: 26, dano: 16, aturde: 0.7, empuje: 120, lanza: true },
  };

  function luchador(x, dir, aspecto, nombre) {
    return { x, y: 0, vy: 0, dir, aspecto, nombre, vida: 100, estado: 'quieto', t: 0, golpe: null, acerto: false,
      aturdido: 0, cubre: false, agacha: false, paso: 0, vx: 0 };
  }

  E.pelea = (api, op, fin) => {
    api.ui().hidden = true;
    const rival = op.aspecto || api.D.policia.aspecto;
    const nivel = op.nivel || 1;
    const yo = luchador(70, 1, api.prota(), api.nombre().split(' ')[0]);
    const el = luchador(170, -1, rival, op.rival || 'Rival');
    const vic = { yo: 0, el: 0 };
    let ronda = 1, fase = 'presenta', t = 0, reloj = 60, ia = { t: 0.6, quiere: 0 }, ganadorRonda = null, chispas = [];

    function reiniciar() {
      Object.assign(yo, luchador(70, 1, yo.aspecto, yo.nombre));
      Object.assign(el, luchador(170, -1, el.aspecto, el.nombre));
      reloj = 60; fase = 'presenta'; t = 0; chispas = [];
    }

    function atacar(f, tipo) {
      if (f.golpe || f.aturdido > 0 || f.estado === 'ko') return;
      f.golpe = { tipo, t: 0, ...GOLPES[tipo] }; f.acerto = false;
      if (tipo === 'gancho') f.agacha = false;
    }

    function mover(f, otro, dt, ctrl) {
      f.t += dt;
      if (f.aturdido > 0) f.aturdido -= dt;
      // gravedad y saltos
      if (f.y > 0 || f.vy !== 0) {
        f.vy -= 620 * dt; f.y += f.vy * dt;
        if (f.y <= 0) { f.y = 0; f.vy = 0; }
      }
      f.x += f.vx * dt; f.vx *= Math.pow(0.02, dt);
      if (f.estado === 'ko') return;
      f.dir = otro.x > f.x ? 1 : -1;
      if (f.golpe) {
        const g = f.golpe;
        g.t += dt;
        if (!f.acerto && g.t >= g.activo[0] && g.t <= g.activo[1]) golpear(f, otro, g);
        if (g.t >= g.dur) f.golpe = null;
      } else if (f.aturdido <= 0) {
        const atras = ctrl.mov === -f.dir;
        f.cubre = atras && f.y === 0 && !ctrl.ataque;
        f.agacha = ctrl.abajo && f.y === 0;
        if (ctrl.salto && f.y === 0) { f.vy = 230; f.vx = ctrl.mov * 70; }
        else if (f.y === 0 && !f.agacha && ctrl.mov) { f.x += ctrl.mov * (atras ? 45 : 65) * dt; f.paso += dt; }
        if (ctrl.ataque) atacar(f, ctrl.ataque === 'puno' && f.agacha ? 'gancho' : ctrl.ataque);
      }
      f.x = Math.max(16, Math.min(224, f.x));
      if (Math.abs(f.x - otro.x) < 18 && f.y === 0 && otro.y === 0) {          // no se atraviesan
        const m = (f.x + otro.x) / 2, s = f.x < otro.x ? -1 : 1;
        f.x = m + s * 9; otro.x = m - s * 9;
      }
    }

    function golpear(f, otro, g) {
      const dist = Math.abs(otro.x - f.x), altura = Math.abs(otro.y - f.y);
      if (dist > g.alcance || altura > 30 || otro.estado === 'ko') return;
      if (g.tipo === 'puno' && otro.agacha) return;                             // el puñetazo pasa por encima
      f.acerto = true;
      const cubierto = otro.cubre && !g.lanza;
      const dano = cubierto ? Math.ceil(g.dano * 0.15) : g.dano;
      otro.vida = Math.max(0, otro.vida - dano);
      otro.vx = f.dir * g.empuje * (cubierto ? 0.4 : 1);
      if (!cubierto) {
        otro.aturdido = g.aturde; otro.golpe = null;
        if (g.lanza) otro.vy = 200;
      }
      chispas.push({ x: (f.x + otro.x) / 2 + f.dir * 6, y: SUELO - 30 - otro.y, t: 0, azul: cubierto });
      if (otro.vida <= 0) { otro.estado = 'ko'; otro.vy = 160; otro.vx = f.dir * 90; }
    }

    // La máquina: se acerca, golpea a ratos, se cubre si le atacas, salta de vez en cuando.
    function cerebro(dt) {
      const c = { mov: 0, salto: false, abajo: false, ataque: null };
      const dist = Math.abs(yo.x - el.x);
      ia.t -= dt;
      if (yo.golpe && dist < 44 && Math.random() < 0.02 + nivel * 0.025) ia.cubre = 0.35;
      if (ia.cubre > 0) { ia.cubre -= dt; c.mov = -el.dir; return c; }
      if (dist > 34) c.mov = el.dir;
      else if (dist < 20) c.mov = -el.dir * (Math.random() < 0.5 ? 1 : 0);
      if (ia.t <= 0) {
        ia.t = Math.max(0.25, 0.9 - nivel * 0.18) + Math.random() * 0.6;
        const rnd = Math.random();
        if (dist < 40) c.ataque = rnd < 0.45 ? 'puno' : rnd < 0.85 ? 'patada' : null;
        if (dist < 28 && rnd > 0.85) { c.abajo = true; c.ataque = 'puno'; }
        if (rnd > 0.93) c.salto = true;
      }
      return c;
    }

    function control() {
      const I = api.Entrada;
      const mov = (I.mantiene('derecha') ? 1 : 0) - (I.mantiene('izquierda') ? 1 : 0);
      return { mov, salto: I.pulsa('arriba'), abajo: I.mantiene('abajo'), ataque: I.pulsa('a') ? 'puno' : I.pulsa('b') ? 'patada' : null };
    }

    return {
      actualizar(dt) {
        t += dt;
        for (const s of chispas) s.t += dt;
        chispas = chispas.filter((s) => s.t < 0.25);
        if (fase === 'presenta') { if (t > 1.6) { fase = 'pelea'; t = 0; } return; }
        if (fase === 'pelea') {
          mover(yo, el, dt, control());
          mover(el, yo, dt, cerebro(dt));
          reloj -= dt;
          if (yo.vida <= 0 || el.vida <= 0 || reloj <= 0) {
            ganadorRonda = yo.vida === el.vida ? null : yo.vida > el.vida ? 'yo' : 'el';
            if (ganadorRonda) vic[ganadorRonda] += 1;
            fase = 'ko'; t = 0;
          }
          return;
        }
        if (fase === 'ko') {
          mover(yo, el, dt, {}); mover(el, yo, dt, {});
          if (t < 2.2) return;
          if (vic.yo >= 2 || vic.el >= 2) { fase = 'final'; t = 0; return; }
          ronda += 1; reiniciar();
          return;
        }
        if (fase === 'final' && t > 2.4) fin(vic.yo >= 2 ? 'gana' : 'pierde');
      },
      dibujar(c) {
        const r = (x, y, w, h, col) => api.r(c, x, y, w, h, col);
        // escenario: la nave de InventRolla de noche
        r(0, 0, 240, 176, '#2a2436');
        for (let x = 0; x < 240; x += 30) { r(x, 20, 2, 130, '#3a3448'); }
        r(0, 20, 240, 3, '#3a3448');
        r(20, 96, 34, 54, '#a8743a'); r(20, 96, 34, 3, '#c98e4a'); r(36, 96, 1, 54, '#7a5228');
        r(190, 80, 30, 70, '#c9c94a'); r(200, 104, 10, 10, '#222');
        r(0, SUELO, 240, 26, '#5a5a62'); r(0, SUELO, 240, 2, '#7a7a80');
        for (let x = 0; x < 240; x += 24) r(x, SUELO + 10, 12, 2, '#6a6a72');
        // marcador
        barra(c, 8, 8, yo.vida, false); barra(c, 132, 8, el.vida, true);
        c.font = '8px monospace'; c.fillStyle = '#f2ead8';
        c.textAlign = 'left'; c.fillText(yo.nombre.toUpperCase(), 8, 26);
        c.textAlign = 'right'; c.fillText(el.nombre.toUpperCase(), 232, 26);
        c.textAlign = 'center'; c.fillText(String(Math.max(0, Math.ceil(reloj))), 120, 16);
        for (let i = 0; i < vic.yo; i++) r(8 + i * 8, 30, 5, 5, '#ffd54a');
        for (let i = 0; i < vic.el; i++) r(227 - i * 8, 30, 5, 5, '#ffd54a');
        dibujarLuchador(c, el); dibujarLuchador(c, yo);
        for (const s of chispas) {
          const k = 1 - s.t / 0.25, col = s.azul ? '#9fe3f7' : '#fff6a0';
          r(s.x - 6 * k, s.y - 1, 12 * k, 2, col); r(s.x - 1, s.y - 6 * k, 2, 12 * k, col);
        }
        if (fase === 'presenta') rotuloGrande(c, t < 1 ? `RONDA ${ronda}` : '¡PELEA!');
        if (fase === 'ko') rotuloGrande(c, reloj <= 0 && yo.vida > 0 && el.vida > 0 ? '¡TIEMPO!' : '¡K.O.!');
        if (fase === 'final') rotuloGrande(c, vic.yo >= 2 ? '¡GANAS!' : 'PIERDES');
        c.textAlign = 'start';
      },
    };

    function barra(c, x, y, vida, derecha) {
      api.r(c, x, y, 100, 8, '#14121a'); api.r(c, x + 1, y + 1, 98, 6, '#8a1c1c');
      const w = Math.round(98 * vida / 100);
      api.r(c, derecha ? x + 99 - w : x + 1, y + 1, w, 6, vida > 30 ? '#ffd54a' : '#ff7043');
    }

    function rotuloGrande(c, txt) {
      c.font = 'bold 20px monospace'; c.textAlign = 'center';
      c.fillStyle = '#14121a'; c.fillText(txt, 122, 82);
      c.fillStyle = '#ff4d3d'; c.fillText(txt, 120, 80);
    }

    // Luchador de "píxeles" grandes. (0,0) = entre los pies; las y de las piezas crecen hacia arriba.
    function dibujarLuchador(c, f) {
      const a = f.aspecto, d = f.dir;
      const px = (ux, uy, uw, uh, col) => {
        const x = d > 0 ? f.x + ux * U : f.x - (ux + uw) * U;
        api.r(c, Math.round(x), Math.round(SUELO - f.y - (uy + uh) * U), uw * U, uh * U, col);
      };
      api.r(c, Math.round(f.x - 12), SUELO + 1, 24, 3, 'rgba(0,0,0,.35)');
      if (f.estado === 'ko' && f.y === 0) {                                      // tumbado
        px(-6, 0, 6, 2, a.pantalon); px(0, 0, 5, 3, a.camisa === 'arcoiris' ? '#f08a24' : a.camisa);
        px(5, 0, 3, 3, a.piel); px(7, 0, 1, 3, a.pelo);
        return;
      }
      const g = f.golpe, k = g ? g.tipo : null;
      const baja = f.agacha ? 3 : 0;
      const atras = f.aturdido > 0 ? -1 : 0;                                    // se echa hacia atrás al recibir
      const anda = f.y === 0 && !g && Math.floor(f.paso * 8) % 2;
      // piernas
      if (k === 'patada' && g.t > 0.08 && g.t < 0.34) {
        px(-2, 0, 2, 6, a.pantalon); px(1, 5, 8, 2, a.pantalon); px(9, 5, 1, 2, '#1d1b24');
      } else if (f.agacha) {
        px(-2, 0, 2, 3, a.pantalon); px(1, 0, 3, 3, a.pantalon);
      } else {
        px(-2 + (anda ? 1 : 0), 0, 2, 6, a.pantalon); px(1 - (anda ? 1 : 0), 0, 2, 6, a.pantalon);
      }
      px(-2, 0, 2, 1, '#1d1b24'); px(1, 0, 2, 1, '#1d1b24');
      // tronco
      const ty = 6 - baja;
      if (a.camisa === 'arcoiris') ['#e43b3b', '#f08a24', '#f3d03b', '#4cb84a', '#2f8fd8', '#4b3cc0'].forEach((col, i) => px(-2 + atras, ty + 5 - i, 5, 1, col));
      else px(-2 + atras, ty, 5, 6, a.camisa);
      // cabeza
      const hy = ty + 6;
      px(-1 + atras, hy, 4, 4, a.piel);
      px(-1 + atras, hy + 3, 4, 2, a.pelo); px(-2 + atras, hy + 1, 1, a.largo ? 4 : 3, a.pelo);
      if (a.gorra) { px(-1 + atras, hy + 3, 4, 2, a.gorra); px(3 + atras, hy + 3, 2, 1, a.gorra); }
      if (a.punta) { px(0 + atras, hy + 5, 1, 1, a.pelo); px(2 + atras, hy + 5, 1, 1, a.pelo); }
      px(2 + atras, hy + 2, 1, 1, '#1d1b24');
      // brazos
      if (k === 'puno' && g.t > 0.05 && g.t < 0.22) px(2, ty + 4, 8, 2, a.piel);
      else if (k === 'gancho' && g.t > 0.08) { px(2, ty + 4, 2, 7, a.piel); px(2, ty + 10, 2, 2, '#ffd54a'); }
      else if (f.cubre) { px(3, ty + 2, 2, 6, a.piel); }
      else { px(2 + atras, ty + 3, 3, 2, a.piel); px(4 + atras, ty + 4, 1, 2, a.piel); }
    }
  };
})();
