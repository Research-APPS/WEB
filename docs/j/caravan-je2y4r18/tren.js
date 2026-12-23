// CAR(A)VAN · tren de los sueños: cuatro obras en el mapa Badajoz–Madrid.
// Las estaciones salen del texto descargado o, en La vida es sueño, de la escena
// que el propio texto sitúa en Polonia y de la impresión de 1636 en Madrid.
(() => {
  'use strict';

  const ESTACIONES = [
    {
      id: 'quijote',
      obra: 'Don Quijote de la Mancha',
      autor: 'Miguel de Cervantes',
      sitio: 'Puerto Lápice',
      pueblo: null,
      lat: 39.3236,
      lng: -3.4814,
      porque: 'El texto dice que siguieron el camino del Puerto Lápice. El Toboso, también nombrado, queda fuera de este mapa.',
      fuente: 'obras/quijote_gutenberg_2000.txt',
      lineas: [
        { quien: 'Acotación', texto: 'Tornaron a su comenzado camino del Puerto Lápice, y a obra de las tres del día le descubrieron.' },
        { quien: 'Don Quijote', texto: 'Aquí —dijo, en viéndole, don Quijote— podemos, hermano Sancho Panza, meter las manos hasta los codos en esto que llaman aventuras.' },
        { quien: 'Sancho', texto: 'Por cierto, señor —respondió Sancho—, que vuestra merced sea muy bien obedicido en esto; y más, que yo de mío me soy pacífico y enemigo de meterme en ruidos ni pendencias.' },
      ],
    },
    {
      id: 'selva',
      obra: 'La selva sin amor',
      autor: 'Lope de Vega',
      sitio: 'Madrid, soto del Manzanares',
      pueblo: 'Madrid',
      porque: 'Venus sitúa la selva en la corte de España, junto al Manzanares. Lope escribe que el mar del teatro se transformó en una selva que significaba el soto de Manzanares.',
      fuente: 'obras/la_selva_sin_amor_artelope.txt',
      lineas: [
        { quien: 'Lope de Vega', texto: 'Para el discurso de los pastores se desapareció el teatro marítimo, transformándose el mar en una selva, que significaba el soto de Manzanares con la puente.' },
        { quien: 'Venus', texto: 'Hay una selva a Dafne consagrada, opuesta a Pafo, Chipre y Ericina, en la corte de España, Amor querido, donde Felipe e Isabel divina reinan en paz.' },
        { quien: 'Venus', texto: 'Esta selva, este campo, este florido bosque, por más que sus orillas peinen las aguas del humilde Manzanares.' },
        { quien: 'Venus', texto: 'Esta la selva sin amor se llama, si no miente la fama.' },
      ],
    },
    {
      id: 'vida',
      obra: 'La vida es sueño',
      autor: 'Pedro Calderón de la Barca',
      sitio: 'Madrid',
      pueblo: 'Madrid',
      porque: 'El texto pone la escena en la corte de Polonia, fuera de este mapa. La parada en Madrid sigue la impresión de 1636: En Madrid, por María de Quiñones.',
      fuente: 'obras/la_vida_es_sueno_pg54436.txt',
      lineas: [
        { quien: 'Acotación', texto: 'La escena es en la corte de Polonia, en una fortaleza poco distante y en el campo.' },
        { quien: 'Acotación', texto: 'A un lado monte fragoso y al otro una torre cuya planta baja sirve de prisión a Segismundo. La puerta, que da frente al espectador, está entreabierta. La acción principia al anochecer.' },
        { quien: 'Acotación', texto: 'Rosaura vestida de hombre aparece en lo alto de las peñas, y baja a lo llano; tras ella viene Clarín.' },
        { quien: 'Rosaura', texto: 'Hipogrifo violento, que corriste parejas con el viento.' },
        { quien: 'Segismundo', texto: '¿Qué es la vida? Un frenesí. ¿Qué es la vida? Una ilusión, una sombra, una ficción, y el mayor bien es pequeño; que toda la vida es sueño, y los sueños, sueños son.' },
      ],
    },
    {
      id: 'luces',
      obra: 'Luces de bohemia',
      autor: 'Ramón del Valle-Inclán',
      sitio: 'Madrid',
      pueblo: 'Madrid',
      porque: 'La escena segunda nombra la cueva de Zaratustra en el Pretil de los Consejos. El recorrido de Max Estrella es Madrid.',
      fuente: 'obras/luces_de_bohemia_pg68745.txt',
      lineas: [
        { quien: 'Acotación', texto: 'HORA CREPUSCULAR. Un guardillón con ventano angosto, lleno de sol. El hombre ciego es un hiperbólico andaluz, poeta de odas y madrigales, Máximo Estrella.' },
        { quien: 'Max', texto: 'Vuelve a leerme la carta del Buey Apis.' },
        { quien: 'Madama Collet', texto: 'Ten paciencia, Max.' },
        { quien: 'Acotación', texto: 'LA CUEVA de Zaratustra en el Pretil de los Consejos. Rimeros de libros hacen escombro y cubren las paredes.' },
      ],
    },
  ];

  const M_LAT = 110574, M_LNG = 111320;
  let caja = null;
  let abierto = false;
  let iEst = 0;
  let iLin = 0;
  let viaje = null;

  const $ = (id) => document.getElementById(id);

  function xy(est) {
    const V = window.CaravanViaje;
    if (!V || !V.datos) return null;
    if (est.pueblo) {
      const p = V.datos.pueblos.find((q) => q.nombre === est.pueblo);
      return p ? { x: p.x, y: p.y } : null;
    }
    const k = 1 / V.metrosPorPixel;
    const g = V.datos.geo;
    return {
      x: (est.lng - g.w) * g.cos * M_LNG * k,
      y: (g.n - est.lat) * M_LAT * k,
    };
  }

  function marcar(est) {
    const p = xy(est);
    if (!p || !window.CaravanViaje) return;
    window.CaravanViaje.ponerDestino({ x: p.x, y: p.y, nombre: `${est.obra} · ${est.sitio}`, id: `tren-${est.id}` });
  }

  function panel() {
    let el = $('tren-panel');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'tren-panel';
    el.className = 'tren-panel';
    el.hidden = true;
    el.innerHTML = `
      <div class="tren-caja">
        <header>
          <strong>Tren de los sueños</strong>
          <button type="button" id="tren-cerrar">Cerrar</button>
        </header>
        <p class="tren-mapa-nota">Mapa del juego: Badajoz–Madrid. El tren para donde el texto o la edición lo dejan.</p>
        <canvas id="tren-mapa" width="520" height="200" aria-label="Paradas del tren"></canvas>
        <ol id="tren-lista"></ol>
        <div class="tren-acciones">
          <button type="button" id="tren-recorrer">Recorrer</button>
          <button type="button" id="tren-aqui">Ver esta parada</button>
        </div>
        <div id="tren-escena" class="tren-escena" hidden>
          <p id="tren-quien"></p>
          <p id="tren-texto"></p>
          <button type="button" id="tren-sigue">Seguir</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    $('tren-cerrar').onclick = cerrar;
    $('tren-recorrer').onclick = () => recorrer(0);
    $('tren-aqui').onclick = () => mostrar(iEst, 0);
    $('tren-sigue').onclick = seguir;
    return el;
  }

  function pintarLista() {
    const ol = $('tren-lista');
    ol.innerHTML = '';
    ESTACIONES.forEach((est, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${i + 1}. ${est.obra} · ${est.sitio}`;
      b.onclick = () => { iEst = i; marcar(est); mostrar(i, 0); pintarMapa(); };
      li.appendChild(b);
      const n = document.createElement('small');
      n.textContent = est.porque;
      li.appendChild(n);
      ol.appendChild(li);
    });
  }

  function pintarMapa(trenT) {
    const c = $('tren-mapa');
    if (!c || !caja) return;
    const ctx = c.getContext('2d');
    const [s, w, n, e] = caja;
    ctx.fillStyle = '#1b2430';
    ctx.fillRect(0, 0, c.width, c.height);
    const px = (lng) => 16 + (lng - w) / (e - w) * (c.width - 32);
    const py = (lat) => 16 + (n - lat) / (n - s) * (c.height - 32);
    const puntos = ESTACIONES.map((est) => {
      const p = xy(est);
      const g = p && window.CaravanViaje ? window.CaravanViaje.geo(p.x, p.y) : null;
      return { lat: g ? g.lat : est.lat, lng: g ? g.lng : est.lng, est };
    });
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 3;
    ctx.beginPath();
    puntos.forEach((p, i) => { if (i) ctx.lineTo(px(p.lng), py(p.lat)); else ctx.moveTo(px(p.lng), py(p.lat)); });
    ctx.stroke();
    const vistos = new Set();
    puntos.forEach((p, i) => {
      const clave = `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
      ctx.fillStyle = i === iEst ? '#ffd54a' : '#f2ead8';
      ctx.beginPath();
      ctx.arc(px(p.lng), py(p.lat), i === iEst ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      if (vistos.has(clave)) return;
      vistos.add(clave);
      const etiqueta = p.est.pueblo === 'Madrid' ? 'Madrid' : p.est.sitio;
      ctx.fillStyle = '#f2ead8';
      ctx.font = '12px monospace';
      const ancho = ctx.measureText(etiqueta).width;
      const x = Math.min(c.width - ancho - 8, Math.max(8, px(p.lng) - ancho - 10));
      const y = Math.max(14, py(p.lat) - 8);
      ctx.fillText(etiqueta, x, y);
    });
    if (trenT != null) {
      const a = puntos[Math.max(0, iEst - 1)] || puntos[0];
      const b = puntos[iEst];
      const t = Math.max(0, Math.min(1, trenT));
      const lat = a.lat + (b.lat - a.lat) * t;
      const lng = a.lng + (b.lng - a.lng) * t;
      ctx.fillStyle = '#ff4d3d';
      ctx.fillRect(px(lng) - 8, py(lat) - 5, 16, 10);
    }
  }

  function mostrar(i, linea) {
    iEst = i;
    iLin = linea;
    const est = ESTACIONES[i];
    const L = est.lineas[linea];
    $('tren-escena').hidden = false;
    $('tren-quien').textContent = `${est.obra} · ${L.quien}`;
    $('tren-texto').textContent = L.texto;
    marcar(est);
    pintarMapa();
  }

  function seguir() {
    const est = ESTACIONES[iEst];
    if (iLin + 1 < est.lineas.length) mostrar(iEst, iLin + 1);
    else if (viaje != null && iEst + 1 < ESTACIONES.length) recorrer(iEst + 1);
    else $('tren-texto').textContent = 'Fin del recorrido. Las cuatro obras quedan en el mapa.';
  }

  function recorrer(i) {
    viaje = i;
    iEst = i;
    const est = ESTACIONES[i];
    marcar(est);
    const t0 = performance.now();
    const paso = (ahora) => {
      const t = (ahora - t0) / 1400;
      pintarMapa(t);
      if (t < 1) requestAnimationFrame(paso);
      else { pintarMapa(); mostrar(i, 0); }
    };
    requestAnimationFrame(paso);
  }

  function abrir() {
    const juego = $('juego');
    if (!juego || juego.hidden) return;
    panel().hidden = false;
    abierto = true;
    pintarLista();
    const listo = () => {
      if (window.CaravanViaje && window.CaravanViaje.listo) {
        fetch(`mundo/a5.json?v=${window.CARAVAN_MUNDO_V || ''}`).then((r) => r.json()).then((d) => {
          caja = d.caja;
          pintarMapa();
          marcar(ESTACIONES[iEst]);
        });
      } else setTimeout(listo, 300);
    };
    listo();
  }

  function cerrar() {
    const el = $('tren-panel');
    if (el) el.hidden = true;
    abierto = false;
    viaje = null;
  }

  function boton() {
    const b = $('tren-boton');
    if (!b || b.dataset.listo) return;
    b.dataset.listo = '1';
    b.onclick = () => (abierto ? cerrar() : abrir());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boton);
  else boton();
})();
