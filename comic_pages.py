"""Cómics por capas en radiomicelio.es, a partir del contrato que exporta Comic Stage (rm_prod).

Comic Stage escribe content/comic/<slug>.json (schema_version 1.x) y las imágenes en assets_src/comic/<slug>/. Aquí solo se
presenta: cada cómic es una página HTML completa sin JavaScript (imagen, zonas como enlaces, relato, entidades y JSON-LD), con una
capa interactiva ligera encima (assets/comic.js). El contrato se publica tal cual en /comic/<slug>/ontologia.json.

El JSON nunca trae HTML ni código: el texto llega en bloques y trozos marcados, y aquí se escapa todo."""

from __future__ import annotations

import json
from html import escape
from pathlib import Path

from entities import SITE_URL, abs_url

SUPPORTED = "1."
ROOT = Path(__file__).parent


def h(value) -> str:
    return escape(str(value), quote=True)


def anchor(entity_id: str) -> str:
    return "entidad-" + entity_id.replace("/", "-")


def load_comics(root: Path = ROOT) -> list[dict]:
    """Los contratos exportados, validados. Un contrato de otra versión mayor es un error: mejor no publicar que publicar mal."""
    comics = []
    for path in sorted((root / "content" / "comic").glob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        version = str(doc.get("schema_version", ""))
        if not version.startswith(SUPPORTED):
            raise ValueError(f"{path.name}: schema_version {version!r} no soportada (se espera {SUPPORTED}x)")
        for key in ("work", "pages", "entities", "relations"):
            if key not in doc:
                raise ValueError(f"{path.name}: falta «{key}»")
        known = {e["id"] for e in doc["entities"]}
        for page in doc["pages"]:
            for zone in page["zones"]:
                if zone["entity"] not in known:
                    raise ValueError(f"{path.name}: la página {page['number']} enlaza {zone['entity']}, que no está en el contrato")
        comics.append(doc)
    return comics


def _spans(spans) -> str:
    out = []
    for span in spans:
        text = h(span["text"])
        for flag, tag in (("strike", "s"), ("underline", "u"), ("italic", "em"), ("bold", "strong")):
            if span.get(flag):
                text = f"<{tag}>{text}</{tag}>"
        link = span.get("link")
        if isinstance(link, str) and link.startswith(("https://", "http://", "/")):
            external = "" if link.startswith("/") else ' rel="noopener"'
            text = f'<a href="{h(link)}"{external}>{text}</a>'
        out.append(text)
    return "".join(out)


def text_html(blocks) -> str:
    """Bloques de texto → HTML. Los elementos de lista seguidos se agrupan en su lista."""
    html, open_list = [], None
    for block in blocks:
        kind = block.get("type")
        if kind == "list-item":
            tag = "ol" if block.get("list") == "ordered" else "ul"
            if open_list != tag:
                if open_list:
                    html.append(f"</{open_list}>")
                html.append(f"<{tag}>")
                open_list = tag
            html.append(f"<li>{_spans(block['spans'])}</li>")
            continue
        if open_list:
            html.append(f"</{open_list}>")
            open_list = None
        tag = "blockquote" if kind == "quote" else "p"
        html.append(f"<{tag}>{_spans(block['spans'])}</{tag}>")
    if open_list:
        html.append(f"</{open_list}>")
    return "\n".join(html)


def plain_text(blocks) -> str:
    return "\n".join("".join(s["text"] for s in b["spans"]) for b in blocks)


def entity_href(entity: dict, docs: Path) -> str:
    """La ficha de la web si existe; si no, su tarjeta en esta misma página."""
    path = entity.get("web_path")
    if path and (docs / path.strip("/") / "index.html").is_file():
        return path
    return f"#{anchor(entity['id'])}"


def comic_cards(comics) -> str:
    """Tarjetas para la portada del cómic (/comic/)."""
    if not comics:
        return ""
    cards = "".join(
        f'<a class="comic-card" href="{h(c["work"]["canonical_path"])}">'
        f'<img src="{h(c["pages"][0]["image"]["src"])}" alt="" loading="lazy" width="{c["pages"][0]["image"]["width"]}" height="{c["pages"][0]["image"]["height"]}">'
        f'<b>{h(c["work"]["title"])}</b><span>{len(c["pages"])} páginas · por capas</span></a>'
        for c in comics)
    return (f'<section class="roster-section"><div class="section-heading"><h2>Capítulos</h2><span>{len(comics):02d}</span></div>'
            f'<div class="comic-cards">{cards}</div></section>')


def _area(points) -> float:
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]))) / 2


def _page_section(doc, page, by_id, docs, first) -> str:
    n = page["number"]
    image = page["image"]
    # Las zonas grandes primero (debajo): una viñeta no tapa a los personajes que contiene.
    ordered = sorted(page["zones"], key=lambda z: -_area(z["points"]))
    zones = "".join(
        f'<a href="{h(entity_href(by_id[z["entity"]], docs))}" data-entity="{h(z["entity"])}" aria-label="{h(z["label"])}">'
        f'<title>{h(z["label"])}</title><polygon points="{" ".join(f"{x},{y}" for x, y in z["points"])}"/></a>'
        for z in ordered)
    who = list(dict.fromkeys(z["entity"] for z in page["zones"]))
    chips = "".join(f'<a class="comic-chip" href="{h(entity_href(by_id[k], docs))}" data-entity="{h(k)}">{h(by_id[k]["name"])}</a>' for k in who)
    setting = ""
    if page["setting"]:
        places = ", ".join(f'<a href="{h(entity_href(by_id[k], docs))}" data-entity="{h(k)}">{h(by_id[k]["name"])}</a>' for k in page["setting"])
        setting = f'<p class="comic-setting">Escenario: {places}</p>'
    text = text_html(page["text"])
    return f"""<section class="comic-page" id="{h(page['id'])}" aria-labelledby="{h(page['id'])}-t">
<figure class="comic-figure">
<img src="{h(image['src'])}" alt="{h(image['alt'])}" width="{image['width']}" height="{image['height']}"{'' if first else ' loading="lazy"'}>
<svg class="comic-zones" viewBox="0 0 1 1" preserveAspectRatio="none" role="group" aria-label="Zonas de la página {n}">{zones}</svg>
</figure>
<div class="comic-side">
<h2 id="{h(page['id'])}-t">Página {n}</h2>
{setting}
{f'<p class="comic-who"><span class="eyebrow">En esta página</span> {chips}</p>' if chips else ''}
<div class="comic-text">{text}</div>
</div>
</section>"""


def _entity_card(entity, doc, by_id, docs) -> str:
    rows = []
    if entity.get("parent") in by_id:
        parent = by_id[entity["parent"]]
        rows.append(f'Dentro de <a href="#{anchor(parent["id"])}">{h(parent["name"])}</a>')
    inside = [e for e in doc["entities"] if e.get("parent") == entity["id"]]
    if inside:
        rows.append("Contiene " + ", ".join(f'<a href="#{anchor(e["id"])}">{h(e["name"])}</a>' for e in inside))
    for r in doc["relations"]:
        if entity["id"] in (r["subject"], r["target"]):
            subject, target = by_id[r["subject"]], by_id[r["target"]]
            rows.append(f'<a href="#{anchor(subject["id"])}">{h(subject["name"])}</a> {h(r["verb"])} '
                        f'<a href="#{anchor(target["id"])}">{h(target["name"])}</a>')
    if entity.get("pages"):
        rows.append("Aparece en " + ", ".join(f'<a href="#pagina-{n}">la página {n}</a>' for n in entity["pages"]))
    profile = entity.get("web_path")
    if profile and (docs / profile.strip("/") / "index.html").is_file():
        rows.append(f'<a href="{h(profile)}">Ficha de {h(entity["name"])} ↗</a>')
    description = f'<p>{h(entity["description"])}</p>' if entity.get("description") else ""
    return (f'<article class="comic-entity" id="{anchor(entity["id"])}" data-entity="{h(entity["id"])}">'
            f'<h4>{h(entity["name"])}</h4><span class="eyebrow">{h(entity["type_label"])}</span>{description}'
            + "".join(f"<p>{row}</p>" for row in rows) + "</article>")


def rights_html(work) -> str:
    """La nota de derechos visible. Solo afirma la inscripción si el contrato trae su número."""
    r = work.get("rights")
    if not r:
        return ""
    year = f'{r["year"]} ' if r.get("year") else ""
    parts = [f'© {year}{h(r["holder"])}. {h(r["notice"])}.']
    if r.get("registered_title"):
        parts.append(f'Forma parte de la obra «{h(r["registered_title"])}».')
    if r.get("registration_number"):
        parts.append(f'Inscrita en el {h(r["registry"])}, asiento registral {h(r["registration_number"])}.')
    parts.append("Este cómic no se publica bajo la licencia CC BY 4.0 del resto de la web.")
    return f'<p class="comic-rights">{" ".join(parts)}</p>'


def _jsonld(doc, canonical, crumbs_node) -> dict:
    work = doc["work"]
    by_id = {e["id"]: e for e in doc["entities"]}
    page_nodes = []
    for page in doc["pages"]:
        node = {"@id": f"{canonical}#{page['id']}", "@type": "CreativeWork", "name": f"{work['title']} · página {page['number']}",
                "position": page["number"], "image": abs_url(page["image"]["src"]), "isPartOf": {"@id": work["uri"]},
                "mentions": [{"@id": by_id[k]["uri"]} for k in dict.fromkeys([z["entity"] for z in page["zones"]] + page["setting"])]}
        text = plain_text(page["text"])
        if text:
            node["text"] = text
        page_nodes.append(node)
    characters = [{"@id": e["uri"], "name": e["name"]} for e in doc["entities"] if e["type"] == "personajes"]
    things = [{"@id": e["uri"], "@type": "Thing", "name": e["name"],
               "additionalType": doc["ontology"]["namespace"] + e["class"].split(":", 1)[1],
               **({"description": e["description"]} if e.get("description") else {})}
              for e in doc["entities"] if e["type"] != "personajes"]
    work_node = {"@id": work["uri"], "@type": "ComicStory", "name": work["title"], "url": canonical, "inLanguage": work["language"],
                 "isPartOf": {"@id": work["part_of"]}, "image": abs_url(doc["pages"][0]["image"]["src"]),
                 "hasPart": [{"@id": p["@id"]} for p in page_nodes], "character": characters,
                 "about": [{"@id": t["@id"]} for t in things]}
    if work.get("author"):
        work_node["author"] = {"@type": "Person", "name": work["author"]}
    rights = work.get("rights")
    if rights:
        work_node["copyrightHolder"] = {"@type": "Person", "name": rights["holder"]}
        holder = f'© {rights["year"]} {rights["holder"]}' if rights.get("year") else f'© {rights["holder"]}'
        registry = f'Inscrita en el {rights["registry"]}, asiento registral {rights["registration_number"]}' if rights.get("registration_number") else ""
        work_node["copyrightNotice"] = ". ".join(filter(None, [holder, rights["notice"], registry])) + "."
        if rights.get("year"):
            work_node["copyrightYear"] = rights["year"]
    page = {"@id": canonical, "@type": "WebPage", "name": work["title"], "url": canonical, "mainEntity": {"@id": work["uri"]}}
    return {"@context": "https://schema.org", "@graph": [page, work_node, *page_nodes, *things, crumbs_node]}


def build_comics(comics, shell, write_text, docs: Path, crumbs_html, crumbs_jsonld):
    """Una página por cómic y su contrato al lado. Va después de las fichas de personajes, para poder enlazarlas."""
    for doc in comics:
        work = doc["work"]
        path = work["canonical_path"]
        canonical = abs_url(path)
        by_id = {e["id"]: e for e in doc["entities"]}
        trail = [("Radio Micelio", "/"), ("Cómic", "/comic/"), (work["title"], None)]
        sections = "\n".join(_page_section(doc, p, by_id, docs, i == 0) for i, p in enumerate(doc["pages"]))
        toc = " · ".join(f'<a href="#{h(p["id"])}">Página {p["number"]}</a>' for p in doc["pages"])
        groups = ""
        for key, info in doc["ontology"]["types"].items():
            members = [e for e in doc["entities"] if e["type"] == key]
            if members:
                groups += f'<h3>{h(info["label"])}</h3><div class="comic-entities">' + "".join(_entity_card(e, doc, by_id, docs) for e in members) + "</div>"
        body = (crumbs_html(trail)
                + f'<p class="eyebrow">Cómic · Radio Micelio</p><h1>{h(work["title"])}</h1>'
                + f'<p class="lead">Muestra de {len(doc["pages"])} páginas, por capas: la viñeta, quién y qué aparece en ella, y lo que sucede.</p>'
                + (f'<p class="comic-byline">© {h(str(work["rights"].get("year", "")) + " " if work["rights"].get("year") else "")}{h(work["rights"]["holder"])} · {h(work["rights"]["notice"])}</p>' if work.get("rights") else "")
                + f'<nav class="comic-toc" aria-label="Páginas">{toc}</nav>'
                + sections
                + f'<section class="comic-index" id="entidades"><h2>Quién y qué aparece</h2>{groups}</section>'
                + rights_html(work)
                + '<p class="ontology-link"><a href="ontologia.json">Ontología de este cómic (JSON)</a></p>')
        head = ('<link rel="alternate" type="application/json" href="ontologia.json" title="Ontología de este cómic">'
                '<script src="/assets/comic.js" defer></script>'
                f'<meta property="og:image" content="{h(abs_url(doc["pages"][0]["image"]["src"]))}">')
        first = plain_text(doc["pages"][0]["text"])
        description = (first[:155] + "…") if len(first) > 156 else (first or f"{work['title']}: cómic de Radio Micelio por capas.")
        html = shell(title=f"{work['title']} · Cómic · Radio Micelio", description=description, canonical=canonical, body_html=body,
                     jsonld_obj=_jsonld(doc, canonical, crumbs_jsonld(trail)), active_nav="/comic/", active_section="comic",
                     active_path=path, body_class="page-project page-comic", extra_head=head)
        write_text(docs / path.strip("/") / "index.html", html)
        write_text(docs / path.strip("/") / "ontologia.json", json.dumps(doc, ensure_ascii=False, indent=2) + "\n")
    write_text(docs / "assets" / "comic.js", COMIC_JS)


COMIC_CSS = """
/* Cómic por capas (comic_pages.py) */
.comic-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 14px; }
.comic-card { display: flex; flex-direction: column; gap: 4px; text-decoration: none; color: var(--text); }
.comic-card img { width: 100%; height: auto; aspect-ratio: 432 / 684; object-fit: cover; border: 1px solid var(--line); border-radius: 6px; }
.comic-card span { color: var(--muted); font-size: 13px; }
.comic-toc { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; margin: 4px 0 26px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 14px; }
.comic-toc .comic-layers { margin-left: auto; }
.comic-page { display: grid; grid-template-columns: minmax(0, 560px) minmax(0, 1fr); gap: 28px; align-items: start; padding: 26px 0; border-top: 1px solid var(--line); scroll-margin-top: 20px; }
.comic-figure { position: relative; margin: 0; }
.comic-figure img { display: block; width: 100%; height: auto; border-radius: 4px; }
.comic-zones { position: absolute; inset: 0; width: 100%; height: 100%; }
.comic-zones polygon { fill: transparent; stroke: transparent; stroke-width: 2; vector-effect: non-scaling-stroke; transition: fill .15s, stroke .15s; }
.comic-zones a:hover polygon, .comic-zones a:focus-visible polygon, .comic-zones a.lit polygon, .page-comic.layers .comic-zones polygon { fill: rgba(239,43,43,.16); stroke: var(--accent-2); }
.comic-zones a:focus { outline: none; }
.comic-side h2 { margin-top: 0; }
.comic-setting { color: var(--text-2); font-size: 15px; }
.comic-who { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.comic-chip { padding: 2px 10px; border: 1px solid var(--line); border-radius: 999px; text-decoration: none; color: var(--text-2); font: 13px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
.comic-chip:hover, .comic-chip.lit { border-color: var(--accent-2); color: var(--text); }
.comic-text { color: var(--text-2); font-size: 17px; }
.comic-text blockquote { margin: 0 0 1em; padding-left: 14px; border-left: 2px solid var(--line); font-style: italic; }
.comic-index h3 { margin: 26px 0 10px; }
.comic-entities { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }
.comic-entity { padding: 12px 14px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; font-size: 14px; scroll-margin-top: 20px; }
.comic-entity:target, .comic-entity.lit { border-color: var(--accent-2); }
.comic-entity h4 { margin: 0; font-size: 16px; }
.comic-entity p { margin: 6px 0 0; color: var(--text-2); }
.comic-byline { margin: -6px 0 6px; color: var(--muted); font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
.comic-rights { margin-top: 34px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 8px; color: var(--text-2); font: 13px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
.comic-tip { position: fixed; z-index: 30; pointer-events: none; padding: 3px 9px; border-radius: 6px; background: var(--panel-2); border: 1px solid var(--line); color: var(--text); font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
@media (max-width: 900px) { .comic-page { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .comic-zones polygon { transition: none; } }
"""

COMIC_JS = r"""// Cómic por capas: lo que añade JavaScript a una página que ya funciona sin él.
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
"""
