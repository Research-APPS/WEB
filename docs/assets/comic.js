// Cómic por capas: lo que añade JavaScript a una página que ya funciona sin él.
// Pasar por una zona, un chip o una tarjeta ilumina esa entidad en todo el cómic; «Mostrar zonas» enseña todas las capas.
(function () {
  const body = document.body;
  const all = key => document.querySelectorAll(`[data-entity="${CSS.escape(key)}"]`);
  const tip = document.createElement('div');
  tip.className = 'comic-tip';
  tip.hidden = true;
  document.body.append(tip);
  const light = (key, on) => all(key).forEach(el => el.classList.toggle('lit', on));
  document.addEventListener('pointerover', e => {
    const el = e.target.closest('[data-entity]');
    if (el) light(el.dataset.entity, true);
    const zone = e.target.closest('.comic-zones a');
    tip.hidden = !zone;
    if (zone) tip.textContent = zone.getAttribute('aria-label');
  });
  document.addEventListener('pointerout', e => {
    const el = e.target.closest('[data-entity]');
    if (el) light(el.dataset.entity, false);
    if (e.target.closest('.comic-zones a')) tip.hidden = true;
  });
  document.addEventListener('pointermove', e => {
    if (!tip.hidden) { tip.style.left = `${e.clientX + 14}px`; tip.style.top = `${e.clientY + 12}px`; }
  });
  // El botón solo existe con JavaScript: sin él no haría nada.
  const toc = document.querySelector('.comic-toc');
  if (toc) {
    const button = Object.assign(document.createElement('button'), {type: 'button', className: 'btn ghost comic-layers', textContent: 'Mostrar zonas'});
    button.setAttribute('aria-pressed', 'false');
    toc.append(button);
    button.addEventListener('click', () => {
      const on = body.classList.toggle('layers');
      button.setAttribute('aria-pressed', on);
      button.textContent = on ? 'Ocultar zonas' : 'Mostrar zonas';
    });
  }
})();
