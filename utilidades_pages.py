"""Páginas de Utilidades. La fuente de los textos es utilidades_data.py."""

from __future__ import annotations

import hashlib
import json
from html import escape
from pathlib import Path

from entities import SITE_NAME, SITE_URL, abs_url
from utilidades_data import (
    FAQ,
    ONTOLOGY_PATH,
    SCHEME_ID,
    SIDE_VIEWS,
    TERMS,
    TOOL_ID,
    TOOL_PATH,
    cache_urls,
    children_of,
    term_id,
    term_path,
    terms_by_id,
    tool_href,
)

ROOT = Path(__file__).parent


def utilidades_css() -> str:
    return (ROOT / "assets_src" / "utilidades.css").read_text(encoding="utf-8")


def h(value) -> str:
    return escape(str(value), quote=True)


def _jsonld(context_obj):
    """El shell ya envuelve con su @context si se lo damos vía with_context en build."""
    return context_obj


def graph_nodes():
    """Grafo enlazado de la utilidad: aplicación, esquema y cada vista."""
    by_id = terms_by_id()
    terms = []
    for term in TERMS:
        node = {
            "@id": term_id(term["id"]),
            "@type": "DefinedTerm",
            "name": term["label"],
            "alternateName": [term["en"], *term["also"]],
            "description": term["definition"],
            "inLanguage": "es",
            "url": abs_url(term_path(term["id"])),
            "inDefinedTermSet": {"@id": SCHEME_ID},
        }
        if term.get("broader"):
            node["isPartOf"] = {"@id": term_id(term["broader"])}
        if term.get("related"):
            node["relatedLink"] = [{"@id": term_id(rel)} for rel in term["related"]]
        terms.append(node)
    scheme = {
        "@id": SCHEME_ID,
        "@type": "DefinedTermSet",
        "name": "Perspectiva 3D",
        "description": (
            "Vistas con las que se define un volumen, y el cubo de un metro cúbico "
            "sobre el que se miden. La grilla se tiende entre las esquinas y no "
            "sigue la arista de pliegue."
        ),
        "inLanguage": "es",
        "url": abs_url(ONTOLOGY_PATH),
        "hasDefinedTerm": [{"@id": term_id(term["id"])} for term in TERMS],
    }
    app = {
        "@id": TOOL_ID,
        "@type": "WebApplication",
        "name": "Perspectiva 3D",
        "applicationCategory": "DesignApplication",
        "operatingSystem": "Web",
        "browserRequirements": "Canvas y caché del navegador.",
        "isAccessibleForFree": True,
        "inLanguage": "es",
        "url": abs_url(TOOL_PATH),
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "EUR"},
        "description": (
            "Utilidad para definir un volumen con alzado, perfil, planta y zaga, "
            "y verlo en isométrica o en perspectiva cónica. El sólido de partida "
            "es un cubo de un metro cúbico. La grilla se tiende entre sus esquinas."
        ),
        "featureList": (
            "Vista 3D en perspectiva cónica e isométrica; alzado, perfil, planta "
            "y zaga en un lateral redimensionable; cubo de un metro cúbico editable "
            "por aristas; grilla entre las esquinas, que no sigue la arista de "
            "pliegue; caché en el navegador con vaciado."
        ),
        "about": [{"@id": term_id(term["id"])} for term in TERMS],
        "isPartOf": {"@id": f"{SITE_URL}/#website"},
    }
    # relatedLink no está en schema.org como propiedad de DefinedTerm.
    # En el JSON-LD de las páginas usamos el contexto del sitio, donde rm:relatedLink
    # existe como etiqueta del proyecto. Aquí devolvemos nodos schema limpios y
    # el fichero de ontología añade SKOS aparte.
    for node in terms:
        node.pop("relatedLink", None)
        broader = next(term.get("broader") for term in TERMS if term_id(term["id"]) == node["@id"])
        if not broader:
            node.pop("isPartOf", None)
    return app, scheme, terms, by_id


def ontology_document():
    """JSON-LD con schema.org y SKOS, para reutilizar el vocabulario."""
    _, scheme, _, _ = graph_nodes()
    concepts = []
    for term in TERMS:
        concept = {
            "@id": term_id(term["id"]),
            "@type": ["DefinedTerm", "skos:Concept"],
            "name": term["label"],
            "alternateName": [term["en"], *term["also"]],
            "description": term["definition"],
            "inLanguage": "es",
            "url": abs_url(term_path(term["id"])),
            "inDefinedTermSet": {"@id": SCHEME_ID},
            "skos:prefLabel": {"@value": term["label"], "@language": "es"},
            "skos:altLabel": [
                {"@value": term["en"], "@language": "en"},
                *({"@value": name, "@language": "es"} for name in term["also"]),
            ],
            "skos:definition": {"@value": term["definition"], "@language": "es"},
        }
        if term.get("broader"):
            concept["skos:broader"] = {"@id": term_id(term["broader"])}
        if term.get("related"):
            concept["skos:related"] = [{"@id": term_id(rel)} for rel in term["related"]]
        concepts.append(concept)
    app, _, _, _ = graph_nodes()
    return {
        "@context": {
            "@vocab": "https://schema.org/",
            "skos": "http://www.w3.org/2004/02/skos/core#",
            "rm": f"{SITE_URL}/vocab/",
        },
        "@id": abs_url(ONTOLOGY_PATH),
        "@graph": [app, scheme, *concepts],
    }


def _props_table(term):
    rows = "\n".join(f"<tr><th>{h(k)}</th><td>{h(v)}</td></tr>" for k, v in term["props"])
    return f'<table class="props">{rows}</table>'


def _relation_groups(term):
    by_id = terms_by_id()
    groups = []
    if term.get("broader"):
        parent = by_id[term["broader"]]
        groups.append(
            f'<div class="relation-group"><span class="pred">Es un tipo de:</span> '
            f'<a href="{term_path(parent["id"])}">{h(parent["label"])}</a></div>'
        )
    kids = children_of(term["id"])
    if kids:
        links = " ".join(f'<a href="{term_path(kid["id"])}">{h(kid["label"])}</a>' for kid in kids)
        groups.append(f'<div class="relation-group"><span class="pred">Incluye:</span> {links}</div>')
    related = term.get("related") or ()
    if related:
        links = " ".join(
            f'<a href="{term_path(rel)}">{h(by_id[rel]["label"])}</a>' for rel in related
        )
        groups.append(f'<div class="relation-group"><span class="pred">Se cruza con:</span> {links}</div>')
    if not groups:
        return ""
    return f'<h2>Relacionado</h2><div class="relations">{"".join(groups)}</div>'


def _faq_html():
    blocks = []
    for item in FAQ:
        blocks.append(f"<h2>{h(item['q'])}</h2><p>{h(item['a'])}</p>")
    return "\n".join(blocks)


def _faq_entities():
    return [
        {
            "@type": "Question",
            "name": item["q"],
            "acceptedAnswer": {"@type": "Answer", "text": item["a"]},
        }
        for item in FAQ
    ]


def _sw_source(cache_name: str) -> str:
    urls = json.dumps(cache_urls(), ensure_ascii=False)
    return f"""/* Caché de Utilidades. La genera build_site.py; no se edita a mano. */
const CACHE = {json.dumps(cache_name)};
const PRECACHE = {urls};
let accept = true;

self.addEventListener("install", (event) => {{
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
}});

self.addEventListener("activate", (event) => {{
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("rm-utilidades-") && key !== CACHE).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
}});

self.addEventListener("message", (event) => {{
  if (!event.data || event.data.type !== "flush") return;
  accept = false;
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("rm-utilidades-")).map((key) => caches.delete(key)))
    )
  );
}});

self.addEventListener("fetch", (event) => {{
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const path = url.pathname;
  const kept = path.startsWith("/utilidades/") || PRECACHE.includes(path);
  if (!kept) return;
  event.respondWith((async () => {{
    if (!accept) return fetch(event.request);
    const cache = await caches.open(CACHE);
    const hit = await cache.match(event.request, {{ ignoreSearch: true }});
    if (hit) return hit;
    const fresh = await fetch(event.request);
    if (fresh.ok) cache.put(event.request, fresh.clone());
    return fresh;
  }})());
}});
"""


SW_BOOT = """<script>
(function () {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/utilidades/sw.js", {scope: "/utilidades/", updateViaCache: "none"}).catch(function () {});
})();
</script>"""


def _view_section(term):
    anchor = term["anchor"]
    caption = term.get("caption", term["en"])
    return f'''<section class="p3d-view" id="{h(anchor)}" data-view="{h(anchor)}" aria-label="{h(term["label"])}">
          <a class="p3d-cap" href="{term_path(term["id"])}">{h(term["label"])} <span>{h(caption)}</span></a>
          <canvas data-canvas="{h(anchor)}" aria-label="{h(term["label"])} del volumen de ejemplo"></canvas>
        </section>'''


def _icon(inner):
    return (
        '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" '
        'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">'
        + inner
        + "</svg>"
    )


ICON_CUBE = _icon('<rect x="2.4" y="2.4" width="11.2" height="11.2"/>')
ICON_EXAMPLE = _icon(
    '<path d="M2.2 10.2h11.6"/>'
    '<path d="M3.4 10.2 4.6 7.3h5.2l1.9 2.9"/>'
    '<circle cx="5" cy="11.5" r="1.15"/>'
    '<circle cx="11.1" cy="11.5" r="1.15"/>'
)
ICON_PERSP = _icon('<path d="M1.8 3.4h6.4v9.2H1.8z"/><path d="M8.2 3.4 14 1.6v12.8L8.2 12.6"/>')
ICON_ISO = _icon(
    '<path d="M8 1.6 13.4 4.6v6.8L8 14.4 2.6 11.4V4.6Z"/>'
    '<path d="M8 8.1V14.4M8 8.1 2.6 4.6M8 8.1l5.4-3.5"/>'
)
ICON_FRAME = _icon('<path d="M2.6 6V2.6H6M10 2.6h3.4V6M13.4 10v3.4H10M6 13.4H2.6V10"/>')
ICON_CLEAN = _icon(
    '<path d="M1.4 8s2.3-3.4 6.6-3.4S14.6 8 14.6 8s-2.3 3.4-6.6 3.4S1.4 8 1.4 8z"/>'
    '<circle cx="8" cy="8" r="1.45" fill="currentColor" stroke="none"/>'
)
ICON_FLUSH = _icon('<path d="M3.2 4.4h9.6M6.1 4.4V3h3.8v1.4M4.4 4.4l.6 8.4h6l.6-8.4"/>')
ICON_AXES = _icon(
    '<path d="M3 13V3.2M3 13h9.8M3 13l7-5.4"/>'
    '<path d="M1.6 4.6 3 3l1.4 1.6M11.4 11.6 13 13l-1.6 1.4"/>'
)
ICON_GRID = _icon(
    '<path d="M2.2 2.2h11.6v11.6H2.2z"/>'
    '<path d="M2.2 6h11.6M2.2 10h11.6M6 2.2v11.6M10 2.2v11.6"/>'
)
ICON_ELEPHANT = _icon(
    '<path d="M3.4 8.2c.2-2.6 2-4.6 4.4-4.6 2.6 0 4.6 2 4.6 4.6v3"/>'
    '<path d="M3.4 8.4C2 8.6 1.2 10 1.8 11.4"/>'
    '<path d="M8.2 3.8c.4-1.5 1.6-2.1 2.6-1.5"/>'
    '<circle cx="6.2" cy="7.2" r=".45" fill="currentColor" stroke="none"/>'
)
ICON_PANTHER = _icon(
    '<path d="M1.8 8.6c.8-1.2 1.8-.8 2.6.4 1.2-1.8 2.6-2.6 4.2-2.2 1.8.4 2.8 1.6 3.4 3"/>'
    '<path d="M12 10.2c.9.1 1.8.8 1.7 1.6"/>'
    '<path d="M1.8 8.8C.8 8 1 6.4 2.2 6"/>'
    '<path d="M4.4 10.4 4.1 13M6.8 10.6 6.7 13.2M9.4 10.4 9.7 13.1M11.8 10.6 12.2 13"/>'
    '<circle cx="13.2" cy="9.4" r=".35" fill="currentColor" stroke="none"/>'
)
ICON_PERSON = _icon(
    '<circle cx="8" cy="3.2" r="1.45"/>'
    '<path d="M8 4.8v4.2M5.2 7.2h5.6M8 9 5.4 13.2M8 9l2.6 4.2"/>'
)
ICON_MOUSE = _icon(
    '<circle cx="5.4" cy="5.6" r="1.45"/>'
    '<circle cx="9.2" cy="5.6" r="1.45"/>'
    '<ellipse cx="7.2" cy="9.4" rx="3.1" ry="2.2"/>'
    '<path d="M10 10.2c1.5.7 3 .3 3.6-.8"/>'
)
ICON_ANT = _icon(
    '<circle cx="4" cy="8.4" r="1.45"/>'
    '<circle cx="8" cy="8.1" r="1.65"/>'
    '<circle cx="11.7" cy="7.6" r="1.25"/>'
    '<path d="M11.4 6.5 13.6 3.8M12.4 6.3l2 .2"/>'
    '<path d="M6.4 9.6 4.6 12.6M8 9.7v3M9.6 9.4l1.8 2.8"/>'
)
ICON_WALK = _icon(
    '<circle cx="6" cy="3.3" r="1.35"/>'
    '<path d="M6 4.8v3.4M6 8.2 3.8 12.4M6 8.2l2.4 4.2M4.2 7h3.4"/>'
    '<path d="M10.2 5.2 13.6 7.4 10.2 9.6"/>'
)


def _tool_body(crumbs_html, crumbs):
    by_id = terms_by_id()
    side = []
    for index, slug in enumerate(SIDE_VIEWS):
        if index:
            side.append(
                f'<div class="p3d-split p3d-split-row" role="separator" aria-orientation="horizontal" '
                f'aria-label="Tamaño entre {h(by_id[SIDE_VIEWS[index - 1]]["label"])} y {h(by_id[slug]["label"])}" '
                f'tabindex="0" data-row="{index - 1}"></div>'
            )
        side.append(_view_section(by_id[slug]))
    main_href = term_path("perspectiva-conica")
    notes = []
    for slug in ("alzado", "perfil", "planta", "zaga", "vista-isometrica", "perspectiva-conica", "blueprint"):
        term = by_id[slug]
        notes.append(
            f'<p><a href="{term_path(slug)}"><strong>{h(term["label"])}</strong></a>. {h(term["definition"])}</p>'
        )
    return f"""
{crumbs_html(crumbs)}
<div class="p3d-copy">
<p class="pill">Utilidades · volumen</p>
<h1>Perspectiva 3D</h1>
<p class="lead">Se parte de un cubo. En el alzado, el perfil, la planta y la zaga se arrastran los puntos y las aristas; la vista grande enseña el volumen. El coche sigue ahí como ejemplo.</p>
</div>
<div class="p3d-app" id="p3d-app">
  <div class="p3d-bar">
    <div class="p3d-group">
      <span class="p3d-group-label">Modelo</span>
      <div class="p3d-seg" role="group" aria-label="Modelo">
        <button type="button" data-shape="cubo" aria-pressed="true">{ICON_CUBE}<span>Cubo</span></button>
        <button type="button" data-shape="ejemplo" aria-pressed="false">{ICON_EXAMPLE}<span>Ejemplo</span></button>
      </div>
    </div>
    <div class="p3d-group">
      <span class="p3d-group-label">Proyección</span>
      <div class="p3d-seg" role="group" aria-label="Proyección de la vista 3D">
        <button type="button" data-mode="conica" aria-pressed="true">{ICON_PERSP}<span>Perspectiva</span></button>
        <button type="button" data-mode="isometrica" aria-pressed="false">{ICON_ISO}<span>Isométrica</span></button>
      </div>
    </div>
    <div class="p3d-group p3d-group-zoom">
      <span class="p3d-group-label">Zoom</span>
      <div class="p3d-seg p3d-seg-wrap" role="group" aria-label="Nivel de zoom">
        <button type="button" class="p3d-zoom" data-lens="elefante" aria-pressed="false" title="Elefante">{ICON_ELEPHANT}<span>Elefante</span></button>
        <button type="button" class="p3d-zoom" data-lens="pantera" aria-pressed="false" title="Pantera">{ICON_PANTHER}<span>Pantera</span></button>
        <button type="button" class="p3d-zoom" data-lens="persona" aria-pressed="true" title="Persona">{ICON_PERSON}<span>Persona</span></button>
        <button type="button" class="p3d-zoom" data-lens="raton" aria-pressed="false" title="Ratón">{ICON_MOUSE}<span>Ratón</span></button>
        <button type="button" class="p3d-zoom" data-lens="hormiga" aria-pressed="false" title="Hormiga">{ICON_ANT}<span>Hormiga</span></button>
      </div>
    </div>
    <div class="p3d-group">
      <span class="p3d-group-label">Encuadre</span>
      <div class="p3d-seg" role="group" aria-label="Encuadre">
        <button type="button" id="p3d-reset">{ICON_FRAME}<span>Encuadrar</span></button>
        <button type="button" id="p3d-capture" aria-pressed="false">{ICON_CLEAN}<span>Vista limpia</span></button>
        <button type="button" id="p3d-axes-toggle" aria-pressed="true" title="Flechas de los ejes X, Y y Z en la vista 3D">{ICON_AXES}<span>Ejes</span></button>
        <button type="button" id="p3d-avatar" aria-pressed="false" title="Andar dentro: arriba y abajo caminan, izquierda y derecha giran, ratón para mirar">{ICON_WALK}<span>Andar</span></button>
      </div>
    </div>
    <div class="p3d-group">
      <span class="p3d-group-label">Medida</span>
      <div class="p3d-seg p3d-seg-wrap" role="group" aria-label="Grilla y unidad">
        <button type="button" id="p3d-grid" aria-pressed="false">{ICON_GRID}<span>Grilla</span></button>
        <button type="button" class="p3d-unit" data-unit="km" aria-pressed="false">km</button>
        <button type="button" class="p3d-unit" data-unit="m" aria-pressed="true">m</button>
        <button type="button" class="p3d-unit" data-unit="cm" aria-pressed="false">cm</button>
        <button type="button" class="p3d-unit" data-unit="mm" aria-pressed="false">mm</button>
        <label class="p3d-len" id="p3d-len" hidden>
          <span>Arista</span>
          <input id="p3d-len-input" type="number" min="0.02" max="80" step="0.01" inputmode="decimal" aria-label="Medida de la arista en metros">
          <span>m</span>
        </label>
      </div>
    </div>
    <div class="p3d-group">
      <span class="p3d-group-label">Caché</span>
      <div class="p3d-seg" role="group" aria-label="Caché">
        <button type="button" id="p3d-flush" title="Borra la caché de esta utilidad y el tamaño guardado de las vistas">{ICON_FLUSH}<span>Vaciar caché</span></button>
        <span id="p3d-cache" class="p3d-cache" role="status">Caché…</span>
      </div>
    </div>
  </div>
  <div class="p3d-stage" id="p3d-stage">
    <section class="p3d-main p3d-view" id="vista-3d" aria-label="Vista 3D">
      <a class="p3d-cap" id="p3d-main-cap" href="{main_href}">Perspectiva cónica</a>
      <canvas data-canvas="main" aria-label="Vista tridimensional del volumen de ejemplo"></canvas>
      <p class="p3d-axes">X longitud · Y izquierda · Z alto</p>
    </section>
    <div class="p3d-split p3d-split-side" role="separator" aria-orientation="vertical" aria-label="Ancho de las vistas laterales" tabindex="0"></div>
    <div class="p3d-side" id="p3d-side">
      {"".join(side)}
    </div>
  </div>
</div>
<div class="p3d-keys" id="p3d-keys" aria-hidden="true">
  <kbd data-key="Shift">Mayús</kbd>
  <kbd data-key="ArrowLeft">←</kbd>
  <kbd data-key="ArrowUp">↑</kbd>
  <kbd data-key="ArrowDown">↓</kbd>
  <kbd data-key="ArrowRight">→</kbd>
  <kbd data-key="+">+</kbd>
  <kbd data-key="-">−</kbd>
  <span>mueve la vista</span>
</div>
<div class="p3d-copy">
<details class="p3d-notes">
  <summary>Qué fija cada vista</summary>
  <p>El cubo de partida es un metro cúbico: cada arista mide un metro y está centrado. En cada vista simplificada, un punto mueve ese vértice en los dos ejes que la vista muestra; una arista mueve sus dos extremos a la vez, y al elegirla se puede escribir su medida en metros. Un clic en un objeto del entorno 3D lleva las vistas a ese objeto, siempre a la misma escala; en el ejemplo, un clic fuera las deja vacías hasta que se toque otro objeto; el cubo no se va de ellas. Los ejes van en color, como en Blender: X rojo (la longitud), Y verde (la izquierda) y Z azul (el alto); Ejes los muestra u oculta en la escena. El gizmo de la esquina gira con la cámara, y un clic en una de sus bolas mira desde ese eje. Mayús y las flechas desplazan la vista. El zoom tiene cinco tamaños, de elefante a hormiga: Mayús y + crece hacia el elefante, Mayús y − mengua hacia la hormiga. Andar coloca la mirada dentro del objeto: arriba y abajo caminan, izquierda y derecha giran, y el ratón mira en todos los ángulos. La criatura grande ocupa más sitio: el elefante mira desde arriba, da un paso largo y ve la habitación cerca; la hormiga va a ras de suelo, avanza un paso mínimo y lo mismo se ve lejos. La grilla no cambia la medida del objeto: en metros marca cada metro, y en centímetros parte ese metro en diez. Lo que queda en la dirección de la mirada no cambia: para eso está otra vista. El ejemplo del coche se puede abrir para comparar, y no se edita. El navegador guarda el cubo y el tamaño de las vistas hasta que vacíes la caché. En un plano europeo normalizado estas vistas irían en proyección del primer diedro. Aquí siguen ese sistema: el perfil es la vista desde la izquierda de quien mira el alzado y, en cuadrícula, va a la derecha del alzado; la planta va debajo del alzado, alineada con él; la zaga, en el hueco que queda. En la columna lateral, la planta va justo debajo del alzado. No es un plano de fabricación.</p>
  {"".join(notes)}
</details>
<p class="ontology-link"><a href="{ONTOLOGY_PATH}">Ontología</a> · <a href="{ONTOLOGY_PATH}ontology.jsonld">JSON-LD</a> · <a href="{TOOL_PATH}cubo-grilla.json" download="cubo-grilla.json">Cubo y grilla · JSON</a></p>
</div>
{SW_BOOT}
<script src="/assets/perspectiva-3d.js" defer></script>
"""


def _term_json(term, crumbs_jsonld, crumbs):
    node = {
        "@type": "DefinedTerm",
        "@id": term_id(term["id"]),
        "name": term["label"],
        "alternateName": [term["en"], *term["also"]],
        "description": term["definition"],
        "inLanguage": "es",
        "url": abs_url(term_path(term["id"])),
        "inDefinedTermSet": {"@id": SCHEME_ID},
        "additionalProperty": [
            {"@type": "PropertyValue", "name": key, "value": value} for key, value in term["props"]
        ],
    }
    return [node, crumbs_jsonld(crumbs)]


def build_utilidades(shell, write_text, write_json, docs, crumbs_html, crumbs_jsonld, with_context):
    terms_by_id()
    js_path = ROOT / "assets_src" / "perspectiva-3d.js"
    css_path = ROOT / "assets_src" / "utilidades.css"
    js = js_path.read_bytes()
    (docs / "assets" / "perspectiva-3d.js").parent.mkdir(parents=True, exist_ok=True)
    (docs / "assets" / "perspectiva-3d.js").write_bytes(js)
    study = ROOT / "content" / "perspectiva-3d" / "cubo-grilla.json"
    write_text(
        docs / "utilidades" / "perspectiva-3d" / "cubo-grilla.json",
        study.read_text(encoding="utf-8"),
    )
    style = (docs / "assets" / "style.css").read_bytes()
    digest = hashlib.sha256(js + b"\n" + css_path.read_bytes() + b"\n" + style).hexdigest()[:10]
    write_text(docs / "utilidades" / "sw.js", _sw_source(f"rm-utilidades-{digest}"))

    hub_crumbs = [("Radio Micelio", "/"), ("Utilidades", None)]
    hub_body = f"""
{crumbs_html(hub_crumbs)}
<p class="pill">Herramientas</p>
<h1>Utilidades</h1>
<p class="lead">Piezas ligeras para mirar un problema con calma. Se quedan en la caché del navegador y se pueden borrar desde la propia herramienta.</p>
<div class="cat-grid">
  <a class="cat-card" href="{TOOL_PATH}">
    <div class="icon">3D</div>
    <h3>Perspectiva 3D</h3>
    <p>Alzado, perfil, planta y zaga junto a la vista de volumen.</p>
  </a>
</div>
"""
    hub_json = with_context({
        "@type": "CollectionPage",
        "name": f"Utilidades · {SITE_NAME}",
        "description": "Herramientas ligeras de Radio Micelio.",
        "url": abs_url("/utilidades/"),
        "inLanguage": "es",
        "isPartOf": {"@id": f"{SITE_URL}/#website"},
        "hasPart": {"@id": TOOL_ID},
        "breadcrumb": crumbs_jsonld(hub_crumbs),
    })
    write_text(docs / "utilidades" / "index.html", shell(
        title=f"Utilidades · {SITE_NAME}",
        description="Herramientas ligeras de Radio Micelio. La primera es Perspectiva 3D, con alzado, perfil, planta y zaga.",
        canonical=abs_url("/utilidades/"),
        body_html=hub_body + SW_BOOT,
        jsonld_obj=hub_json,
        active_section="utilidades",
        active_path="/utilidades/",
        body_class="page-util",
    ))

    tool_crumbs = [("Radio Micelio", "/"), ("Utilidades", "/utilidades/"), ("Perspectiva 3D", None)]
    app, _, _, _ = graph_nodes()
    tool_json = with_context([
        {**app, "breadcrumb": crumbs_jsonld(tool_crumbs)},
        crumbs_jsonld(tool_crumbs),
    ])
    write_text(docs / "utilidades" / "perspectiva-3d" / "index.html", shell(
        title=f"Perspectiva 3D · {SITE_NAME}",
        description="Vista 3D con alzado, perfil, planta y zaga redimensionables. El volumen de ejemplo es un coche; las vistas valen para cualquier sólido.",
        canonical=abs_url(TOOL_PATH),
        body_html=_tool_body(crumbs_html, tool_crumbs),
        jsonld_obj=tool_json,
        active_section="utilidades",
        active_path=TOOL_PATH,
        body_class="page-util page-util-tool page-lab-focus",
        extra_head=f'<link rel="alternate" type="application/ld+json" href="{ONTOLOGY_PATH}ontology.jsonld">',
    ))

    for term in TERMS:
        crumbs = [
            ("Radio Micelio", "/"),
            ("Utilidades", "/utilidades/"),
            ("Perspectiva 3D", TOOL_PATH),
            (term["label"], None),
        ]
        opener = (
            f'<p><a class="btn ghost" href="{h(tool_href(term))}">Ver esta vista en la utilidad</a></p>'
            if term.get("anchor") else
            f'<p><a class="btn ghost" href="{TOOL_PATH}">Abrir Perspectiva 3D</a></p>'
        )
        body = f"""
{crumbs_html(crumbs)}
<p class="pill">Perspectiva 3D</p>
<h1>{h(term["label"])}</h1>
<p class="lead">{h(term["definition"])}</p>
<p class="p3d-alias">{h(term["en"])}</p>
{_props_table(term)}
{opener}
{_relation_groups(term)}
<p class="ontology-link"><a href="{TOOL_PATH}">Volver a la utilidad</a> · <a href="{ONTOLOGY_PATH}">Ontología</a></p>
{SW_BOOT}
"""
        write_text(docs / term_path(term["id"]).strip("/") / "index.html", shell(
            title=f"{term['label']} · Perspectiva 3D · {SITE_NAME}",
            description=term["definition"][:160],
            canonical=abs_url(term_path(term["id"])),
            body_html=body,
            jsonld_obj=with_context(_term_json(term, crumbs_jsonld, crumbs)),
            active_section="utilidades",
            active_path=term_path(term["id"]),
            body_class="page-util",
        ))

    onto_crumbs = [
        ("Radio Micelio", "/"),
        ("Utilidades", "/utilidades/"),
        ("Perspectiva 3D", TOOL_PATH),
        ("Ontología", None),
    ]
    vistas = [term for term in TERMS if term.get("grupo") != "solido"]
    solido = [term for term in TERMS if term.get("grupo") == "solido"]

    def listing(terms):
        return "\n".join(
            f'<li><a href="{term_path(term["id"])}">{h(term["label"])}</a> — {h(term["definition"])}</li>'
            for term in terms
        )

    onto_body = f"""
{crumbs_html(onto_crumbs)}
<p class="pill">Vocabulario</p>
<h1>Ontología · Perspectiva 3D</h1>
<p class="lead">Las vistas con las que se define un volumen, y el cubo de un metro cúbico sobre el que se miden. Sirven en automoción y en el resto de la industria: el triedro no depende del objeto. La grilla se tiende entre las esquinas y no sigue la arista de pliegue.</p>
<nav class="ontology-trail" aria-label="Jerarquía ontológica"><a href="/ontologia/">Radio Micelio</a> <span>→</span> <a href="/utilidades/">Utilidades</a> <span>→</span> <a href="{TOOL_PATH}">Perspectiva 3D</a></nav>
<p class="entity-id">ID permanente: <code>{h(TOOL_ID)}</code></p>
<h2>Vistas</h2>
<ul class="p3d-term-list">{listing(vistas)}</ul>
<h2>El sólido</h2>
<ul class="p3d-term-list">{listing(solido)}</ul>
{_faq_html()}
<p>En un plano europeo normalizado, alzado, perfil y planta se colocan en proyección del primer diedro. La utilidad los deja en un lateral para verlos a la vez en pantalla. No sustituye a un plano de fabricación.</p>
<p class="ontology-link"><a href="{ONTOLOGY_PATH}ontology.jsonld">Datos enlazados · JSON-LD</a> · <a href="{TOOL_PATH}cubo-grilla.json" download="cubo-grilla.json">Cubo y grilla · JSON</a> · <a href="{TOOL_PATH}">Abrir la utilidad</a> · <a href="/ontologia/">Ontología del proyecto</a></p>
{SW_BOOT}
"""
    faq_node = {
        "@type": "FAQPage",
        "@id": abs_url(ONTOLOGY_PATH) + "#faq",
        "name": "Ontología · Perspectiva 3D",
        "url": abs_url(ONTOLOGY_PATH),
        "inLanguage": "es",
        "isPartOf": {"@id": TOOL_ID},
        "mainEntity": _faq_entities(),
        "breadcrumb": crumbs_jsonld(onto_crumbs),
    }
    _, scheme, _, _ = graph_nodes()
    write_text(docs / "utilidades" / "perspectiva-3d" / "ontologia" / "index.html", shell(
        title=f"Ontología · Perspectiva 3D · {SITE_NAME}",
        description="Qué fijan el alzado, el perfil, la planta y la zaga, cómo está hecho el cubo de un metro cúbico y por qué la grilla no sigue la arista de pliegue.",
        canonical=abs_url(ONTOLOGY_PATH),
        body_html=onto_body,
        jsonld_obj=with_context([faq_node, scheme, crumbs_jsonld(onto_crumbs)]),
        active_section="utilidades",
        active_path=ONTOLOGY_PATH,
        body_class="page-util",
        extra_head=f'<link rel="alternate" type="application/ld+json" href="{ONTOLOGY_PATH}ontology.jsonld">',
    ))
    write_json(docs / "utilidades" / "perspectiva-3d" / "ontologia" / "ontology.jsonld", ontology_document())
