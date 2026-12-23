// CAR(A)VAN · el subsuelo: meditar para salir (A y B a tiempo) y, si no sale, game over.
// En pantalla, cada botón con el nombre que tiene en lo que usas: Z / X en el teclado, ✕ / ○ en el mando, A / B en el móvil.
// Lo abre motor.js desde el hueco del fondo del mapa «subsuelo» (datos.js). Configuración: CARAVAN.subsuelo.
(() => {
  const E = (window.CaravanEscenas = window.CaravanEscenas || {});

  // Meditar: un círculo que respira; cuando dentro aparece A o B, hay que pulsarla antes de que se cierre el anillo.
  // `rondas` aciertos para salir; con `fallos` fallos (tecla equivocada o tarde), se acabó.
  E.meditar = (API, op, fin) => {
    const RONDAS = op.rondas || 10, FALLOS = op.fallos || 3, VENTANA = op.ventana || 1.25;
    const ui = API.ui();
    const N = (k) => API.Entrada.nombre(k);
    ui.innerHTML = `<p class="meditar-texto">Te sientas. Las teles no se callan. Respira… y cuando aparezca ${N('a')} o ${N('b')} en el círculo, púlsala antes de que se cierre.</p>`;
    const texto = ui.querySelector('.meditar-texto');
    let t = 0, fase = 'intro', espera = 3, pide = null, aciertos = 0, fallos = 0, flash = null, hecho = 0;
    const FRASES = ['Inspira…', 'Suelta el aire…', 'Las teles siguen. Tú, no.', 'Nota los pies. Sin micelio.', 'Inspira…', 'Suelta…'];

    function nueva() {
      const dur = Math.max(0.6, VENTANA * (1 - aciertos * 0.04));
      pide = { tecla: Math.random() < 0.5 ? 'a' : 'b', t: 0, dur };
    }
    function resultado(bien) {
      flash = { bien, t: 0 };
      pide = null;
      if (bien) aciertos += 1; else fallos += 1;
      if (fallos >= FALLOS) { fase = 'cae'; hecho = 0; texto.textContent = 'Las imágenes te llenan la cabeza. No puedes respirar.'; return; }
      if (aciertos >= RONDAS) { fase = 'calma'; hecho = 0; texto.textContent = 'Silencio. Las teles se apagan una a una. Arriba hay luz.'; return; }
      espera = 0.5 + Math.random() * 0.9;
      texto.textContent = FRASES[(aciertos + fallos) % FRASES.length];
    }

    return {
      info: () => ({ fase, pide: pide && pide.tecla, aciertos, fallos }),     // para las pruebas automáticas
      actualizar(dt) {
        t += dt;
        if (flash) { flash.t += dt; if (flash.t > 0.4) flash = null; }
        if (fase === 'intro' || fase === 'juego') {
          if (fase === 'intro') { espera -= dt; if (espera <= 0) { fase = 'juego'; espera = 0.4; texto.textContent = 'Inspira…'; } return; }
          if (!pide) {
            espera -= dt;
            if (API.Entrada.pulsa('a') || API.Entrada.pulsa('b')) resultado(false);      // a destiempo también cuenta
            else if (espera <= 0) nueva();
            return;
          }
          pide.t += dt;
          const a = API.Entrada.pulsa('a'), b = API.Entrada.pulsa('b');
          if (a || b) resultado((a && pide.tecla === 'a') || (b && pide.tecla === 'b'));
          else if (pide.t >= pide.dur) resultado(false);
          return;
        }
        hecho += dt;
        if (hecho > 1.8) fin(fase === 'calma' ? 'ok' : 'muere');
      },
      dibujar(c) {
        const { W, H, r } = API;
        r(c, 0, 0, W, H, '#07050a');
        // teles alrededor, cada vez más fuertes con los fallos
        for (let i = 0; i < 10; i++) {
          const x = (i * 47 + 6) % (W - 20), y = i % 2 ? 8 : H - 26, ruido = 0.25 + fallos * 0.2;
          r(c, x, y, 18, 14, '#2a2a30');
          const col = ['#3a0c08', '#20304a', '#4a4a3a', '#3a4a5a'][(i + Math.floor(t * 0.8)) % 4];
          r(c, x + 2, y + 2, 14, 10, col);
          if (Math.random() < ruido) r(c, x + 2, y + 2 + Math.floor(Math.random() * 10), 14, 1, 'rgba(255,255,255,.4)');
          if ((i + Math.floor(t * 3)) % 3 === 0) r(c, x + 4 + (i % 5), y + 5, 3, 3, i % 2 ? '#ff5a1a' : '#c0392b');
        }
        // el círculo que respira
        const cx = W / 2, cy = H / 2 - 8, resp = fase === 'calma' ? 40 + hecho * 30 : 30 + 8 * Math.sin(t * 1.4);
        c.fillStyle = fase === 'cae' ? `rgba(140,0,40,${0.3 + hecho * 0.3})` : 'rgba(180,140,255,0.16)';
        c.beginPath(); c.arc(cx, cy, resp, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(200,170,255,0.5)'; c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, resp, 0, Math.PI * 2); c.stroke();
        if (pide) {
          const k = 1 - pide.t / pide.dur;
          c.strokeStyle = k > 0.35 ? '#ffd54a' : '#ff2a4a'; c.lineWidth = 3;
          c.beginPath(); c.arc(cx, cy, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); c.stroke();
          c.fillStyle = pide.tecla === 'a' ? '#ff4d3d' : '#d8d2e8';
          c.beginPath(); c.arc(cx, cy, 16, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#14121a'; c.font = 'bold 18px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(N(pide.tecla), cx, cy + 1);
          c.textBaseline = 'alphabetic';
        }
        if (flash) {
          c.fillStyle = flash.bien ? `rgba(110,255,140,${0.35 * (1 - flash.t / 0.4)})` : `rgba(255,40,70,${0.45 * (1 - flash.t / 0.4)})`;
          c.fillRect(0, 0, W, H);
        }
        // marcador: aciertos (puntos) y fallos (cruces)
        c.textAlign = 'center'; c.font = 'bold 8px monospace';
        for (let i = 0; i < RONDAS; i++) r(c, cx - RONDAS * 4 + i * 8 + 2, cy + 46, 4, 4, i < aciertos ? '#b48cff' : '#2a2440');
        c.fillStyle = '#ff2a4a';
        c.fillText('✕'.repeat(fallos) + '·'.repeat(Math.max(0, FALLOS - fallos)), cx, cy + 62);
        if (fase === 'calma') { c.fillStyle = `rgba(255,250,220,${Math.min(1, hecho / 1.8)})`; c.fillRect(0, 0, W, H); }
        c.textAlign = 'start';
      },
    };
  };

  // Game over: la tierra se queda contigo. A (o tocar) para empezar de nuevo, desde cero.
  E.muerte = (API, op, fin) => {
    const ui = API.ui();
    ui.innerHTML = '';
    let t = 0, listo = false;
    ui.addEventListener('click', () => { if (listo) fin('ok'); });
    return {
      actualizar(dt) {
        t += dt;
        listo = t > 1.6;
        if (listo && (API.Entrada.pulsa('a') || API.Entrada.pulsa('b'))) fin('ok');
      },
      dibujar(c) {
        const { W, H, r } = API;
        r(c, 0, 0, W, H, '#000');
        const a = Math.min(1, t / 1.2);
        for (let i = 0; i < 30; i++) r(c, (i * 37 + Math.floor(t * 20)) % W, H - ((i * 13 + t * 12) % 40), 1, 3, `rgba(60,40,30,${a})`);
        c.textAlign = 'center';
        c.globalAlpha = a;
        c.fillStyle = '#14121a'; c.font = 'bold 22px monospace'; c.fillText('HAS MUERTO', W / 2 + 2, H / 2 - 8);
        c.fillStyle = Math.floor(t * 4) % 2 ? '#c0392b' : '#ff2a4a'; c.fillText('HAS MUERTO', W / 2, H / 2 - 10);
        c.fillStyle = '#9aa0aa'; c.font = '8px monospace'; c.fillText('La tierra se queda contigo.', W / 2, H / 2 + 10);
        if (listo) { c.fillStyle = '#f2ead8'; c.fillText(`${API.Entrada.nombre('a')}: empezar de nuevo (la partida se borra)`, W / 2, H / 2 + 34); }
        c.globalAlpha = 1; c.textAlign = 'start';
      },
    };
  };
})();
