// CAR(A)VAN · portada de carga entre el 2D y el 3D: una viñeta del cómic publicado a pantalla grande, sin texto.
// Tapa el cambio de página (2D → carretera 3D, y 3D → ciudad o campamento en 2D) para que no se vea un mundo
// cargando el otro. Cada viñeta es un recorte pequeño (portadas/, 20–70 KB) de las páginas ya publicadas del cómic
// (/assets/img/comic/), no la página entera; el juego las precarga mientras juegas. La misma portada sigue de una
// página a otra (sessionStorage), y se va sola cuando el juego ya está dibujando.
// Va como primer script del <body>: si la página anterior la dejó puesta, sale antes de que se pinte nada.
window.CaravanPortada = (() => {
  // recortes de El despertar de Sísmico (pág. 4, 2 y 3), hechos con PIL desde las páginas publicadas; colores del fondo partido
  const BASE = new URL('../portadas/', document.currentScript ? document.currentScript.src : location.href).href;
  const PORTADAS = [
    { img: 'portada-1.webp', asp: 450 / 262, fondo: ['#cbb8e8', '#2f3532'] },   // Sísmico se pone en marcha
    { img: 'portada-2.webp', asp: 630 / 380, fondo: ['#3a3550', '#e9e4d8'] },   // dormido, con el vampiro de guardia
    { img: 'portada-3.webp', asp: 830 / 690, fondo: ['#8f7ab8', '#1d2220'] },   // despierta, y su carcelero también
  ];
  const CLAVE = 'caravan-portada';
  let el = null, desde = 0;

  function estilo() {
    if (document.getElementById('caravan-portada-css')) return;
    const s = document.createElement('style'); s.id = 'caravan-portada-css';
    s.textContent = `
.caravan-portada { position: fixed; inset: 0; z-index: 99999; overflow: hidden; display: grid; place-items: center;
  background: linear-gradient(112deg, var(--a) 0 58%, var(--b) 58% 100%); transition: opacity .6s ease; }
.caravan-portada.fuera { opacity: 0; pointer-events: none; }
.caravan-portada .arte { position: relative; width: min(86vw, calc(76vh * var(--asp))); aspect-ratio: var(--asp); background: #111 no-repeat center / cover;
  border: 6px solid #111; outline: 3px solid #f2ead8; box-shadow: 16px 16px 0 #0007; transform: rotate(-1.6deg);
  animation: caravan-portada-zoom 9s ease-out forwards; }
.caravan-portada .arte::after { content: ""; position: absolute; inset: 0; background: #111; transition: opacity .35s ease; }
.caravan-portada .arte.lista::after { opacity: 0; }
@keyframes caravan-portada-zoom { from { transform: rotate(-1.6deg) scale(1); } to { transform: rotate(-1.6deg) scale(1.05); } }
.caravan-portada .marca { position: absolute; right: max(18px, env(safe-area-inset-right)); bottom: max(14px, env(safe-area-inset-bottom));
  display: flex; align-items: center; gap: 12px; font: bold clamp(16px, 2.6vw, 26px)/1 ui-monospace, Menlo, monospace;
  color: #f2ead8; text-shadow: 3px 3px 0 #111; letter-spacing: .04em; background: #111c; padding: 8px 14px; border-radius: 4px; }
.caravan-portada .rueda { width: 1.1em; height: 1.1em; border-radius: 50%; border: .18em solid #f2ead855; border-top-color: #ffd54a;
  animation: caravan-portada-gira .9s linear infinite; }
@keyframes caravan-portada-gira { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .caravan-portada .arte { animation: none; } }`;
    (document.head || document.documentElement).appendChild(s);
  }

  // Pone la portada (la que ya hubiera en esta pestaña, o una al azar) y la recuerda para la página siguiente.
  function mostrar() {
    if (el) return el;
    let i = parseInt(sessionStorage.getItem(CLAVE), 10);
    if (!(i >= 0 && i < PORTADAS.length)) i = Math.floor(Math.random() * PORTADAS.length);
    try { sessionStorage.setItem(CLAVE, String(i)); } catch (e) { /* sin sessionStorage: solo en esta página */ }
    const P = PORTADAS[i];
    estilo();
    el = document.createElement('div'); el.className = 'caravan-portada'; el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--a', P.fondo[0]); el.style.setProperty('--b', P.fondo[1]); el.style.setProperty('--asp', String(P.asp));
    // el fondo de colores y el marco salen ya; la viñeta, con un fundido en cuanto ha cargado (normalmente, de la caché)
    const arte = document.createElement('div'); arte.className = 'arte';
    const img = new Image();
    img.onload = () => { arte.style.backgroundImage = `url("${img.src}")`; arte.classList.add('lista'); };
    img.src = BASE + P.img;
    const marca = document.createElement('div'); marca.className = 'marca';
    marca.innerHTML = '<span class="rueda"></span><span>CAR(A)VAN</span>';
    el.append(arte, marca);
    (document.body || document.documentElement).appendChild(el);
    desde = performance.now();
    return el;
  }

  // La quita con un fundido cuando el juego ya está dibujando (como poco, `minimo` ms en pantalla, para que no parpadee).
  function quitar(minimo = 900) {
    try { sessionStorage.removeItem(CLAVE); } catch (e) { /* nada */ }
    if (!el) return;
    const yo = el;
    el = null;
    const espera = Math.max(0, minimo - (performance.now() - desde));
    setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      yo.classList.add('fuera');
      setTimeout(() => yo.remove(), 700);
    })), espera);
  }

  // Si la página anterior se fue con la portada puesta, sigue aquí desde el primer momento (y, por si acaso, se va
  // sola a los 25 s aunque nadie la quite).
  const pendiente = (() => { try { return sessionStorage.getItem(CLAVE) !== null; } catch (e) { return false; } })();
  if (pendiente) { const primera = mostrar(); setTimeout(() => { if (el === primera) quitar(0); }, 25000); }

  // Para que la portada salga al momento cuando toque: las tres a la caché, sin prisa (cuando el juego ya ha arrancado).
  function precargar() {
    const ir = () => PORTADAS.forEach((P) => { const i = new Image(); i.decoding = 'async'; i.src = BASE + P.img; });
    if (window.requestIdleCallback) requestIdleCallback(ir, { timeout: 4000 }); else setTimeout(ir, 1500);
  }

  return { mostrar, quitar, precargar, get puesta() { return !!el; }, PORTADAS };
})();
