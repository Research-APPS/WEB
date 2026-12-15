"""Conciertos de la banda: la página /banda/conciertos/ (con sus vídeos y los anuncios de venta de entradas), un
resumen en /banda/ y cada concierto como schema:MusicEvent en el grafo.

Los datos están en content/banda/conciertos.json y solo llevan lo comprobado. Si no sabemos el día o la sala, se deja
vacío: la fecha puede ser «AAAA», «AAAA-MM» o «AAAA-MM-DD». Con una fecha incompleta, «orden» (AAAA-MM-DD) solo sirve
para ordenar: es el día en que se subió su vídeo, así que el concierto fue ese día o antes; no se muestra. De cada
vídeo se guarda el día en que se subió y su duración, tal como los da YouTube. Nunca nombres civiles: solo los
artísticos."""

from __future__ import annotations

import json
import re
from html import escape
from pathlib import Path

from entities import abs_url

ROOT = Path(__file__).parent
CONCIERTOS = ROOT / "content" / "banda" / "conciertos.json"
PAGE = "/banda/conciertos/"
CANAL = "https://www.youtube.com/@radiomicelio"
QUIEN = {"banda": ("/id/banda", "Radio Micelio"), "sismico": ("/id/sismico", "Sísmico")}
TIPOS_VIDEO = {"directo": "Directo", "corto": "Corto", "entrevista": "Entrevista"}
MESES = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
         "noviembre", "diciembre")
_FECHA = re.compile(r"^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$")
_DIA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_VIDEO = re.compile(r"^[A-Za-z0-9_-]{11}$")
_ID = re.compile(r"^[a-z0-9-]+$")


def h(value) -> str:
    return escape(str(value), quote=True)


# ── Datos ─────────────────────────────────────────────────────────────────────────────────────────────────────
def load_conciertos(path: Path = CONCIERTOS) -> list[dict]:
    """Los conciertos, del más reciente al más antiguo. Falla con un mensaje claro si algo no cuadra."""
    if not path.is_file():
        return []
    items = json.loads(path.read_text(encoding="utf-8"))
    seen = set()
    for c in items:
        cid = c.get("id", "")
        if not _ID.match(cid) or cid in seen:
            raise ValueError(f"Concierto con id no válido o repetido: {cid!r}")
        seen.add(cid)
        if not _FECHA.match(c.get("fecha", "")):
            raise ValueError(f"{cid}: la fecha va como AAAA, AAAA-MM o AAAA-MM-DD")
        if c.get("orden") and not _DIA.match(c["orden"]):
            raise ValueError(f"{cid}: «orden» va como AAAA-MM-DD")
        if not c.get("titulo", "").strip():
            raise ValueError(f"{cid}: falta el título")
        if c.get("quien", "banda") not in QUIEN:
            raise ValueError(f"{cid}: «quien» es banda o sismico")
        for v in c.get("videos", []):
            if not _VIDEO.match(v.get("id", "")) or v.get("tipo") not in TIPOS_VIDEO:
                raise ValueError(f"{cid}: vídeo no válido {v!r}")
            if not _DIA.match(v.get("subido", "")) or not isinstance(v.get("segundos"), int):
                raise ValueError(f"{cid}: el vídeo {v['id']} necesita «subido» (AAAA-MM-DD) y «segundos»")
        for a in c.get("anuncios", []):
            if not str(a.get("url", "")).startswith("https://") or not a.get("sitio"):
                raise ValueError(f"{cid}: anuncio no válido {a!r}")
    return sorted(items, key=lambda c: c.get("orden") or c["fecha"], reverse=True)


def fecha_texto(fecha: str) -> str:
    """«2026-03-13» → «13 de marzo de 2026»; «2024-03» → «marzo de 2024»; «2026» → «2026»."""
    partes = fecha.split("-")
    if len(partes) == 3:
        return f"{int(partes[2])} de {MESES[int(partes[1]) - 1]} de {partes[0]}"
    if len(partes) == 2:
        return f"{MESES[int(partes[1]) - 1]} de {partes[0]}"
    return fecha


def video_url(vid: str) -> str:
    return f"https://www.youtube.com/watch?v={vid}"


def miniatura(vid: str) -> str:
    return f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"


def mmss(segundos: int) -> str:
    m, s = divmod(segundos, 60)
    return f"{m // 60}:{m % 60:02d}:{s:02d}" if m >= 60 else f"{m}:{s:02d}"


def iso_duracion(segundos: int) -> str:
    m, s = divmod(segundos, 60)
    hh, m = divmod(m, 60)
    return "PT" + (f"{hh}H" if hh else "") + (f"{m}M" if m else "") + f"{s}S"


def lugar(c: dict) -> str:
    return " · ".join(x for x in (c.get("sala"), c.get("direccion"), c.get("ciudad")) if x)


def _y(items: list[str]) -> str:
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " y " + items[-1]


def resumen(conciertos: list[dict]) -> str:
    """Una o dos frases con lo que dicen los datos, para la página, su descripción y llms.txt."""
    banda = [c for c in conciertos if c.get("quien", "banda") == "banda"]
    if not banda:
        return ""
    salas: dict[str, list[str]] = {}
    for c in banda:
        if c.get("sala") and c.get("ciudad") and c["sala"] not in salas.setdefault(c["ciudad"], []):
            salas[c["ciudad"]].append(c["sala"])
    sitios = [f"en {ciudad} ({_y(s)})" for ciudad, s in salas.items() if s]
    festivales = [f"en el {c['titulo']}" for c in banda if not c.get("sala")]
    donde = _y(sitios + festivales)
    primero = min((c.get("orden") or c["fecha"]) for c in banda)
    texto = (f"Radio Micelio ha tocado en directo {donde}. Aquí están sus {len(banda)} conciertos documentados desde "
             f"{fecha_texto(primero[:7])}, con los vídeos del canal @radiomicelio y, cuando los hay, los anuncios de venta de entradas.")
    solo = [c for c in conciertos if c.get("quien") == "sismico"]
    if solo:
        texto += f" Sísmico también ha tocado en solitario en {_y(['el ' + c['titulo'] for c in solo])}."
    return texto


# ── HTML ──────────────────────────────────────────────────────────────────────────────────────────────────────
def _video(v: dict) -> str:
    return (f'<a class="gig-video" href="{h(video_url(v["id"]))}" rel="noopener" target="_blank">'
            f'<img src="{h(miniatura(v["id"]))}" alt="{h(v["titulo"])}" loading="lazy" width="480" height="360">'
            f'<span>▶ {TIPOS_VIDEO[v["tipo"]]} · {mmss(v["segundos"])}</span><b>{h(v["titulo"])}</b></a>')


def concierto_html(c: dict) -> str:
    """Un concierto completo, para /banda/conciertos/."""
    cartel = f'<p class="gig-bill">Con {h(_y(c["cartel"]))}</p>' if c.get("cartel") else ""
    quien = "" if c.get("quien", "banda") == "banda" else f'<p class="gig-bill">{h(QUIEN[c["quien"]][1])} en solitario</p>'
    precio = c.get("precio")
    precio = (f'<p class="gig-meta">Entradas: {precio["anticipada"]} € anticipada · {precio["taquilla"]} € taquilla</p>'
              if precio else "")
    hora = f' · {h(c["hora"])}' if c.get("hora") else ""
    anuncios = "".join(f'<a href="{h(a["url"])}" rel="noopener" target="_blank">Anuncio · {h(a["sitio"])}</a>'
                       for a in c.get("anuncios", []))
    videos = "".join(_video(v) for v in c.get("videos", []))
    return (f'<article class="gig" id="concierto-{h(c["id"])}">'
            f'<time datetime="{h(c["fecha"])}">{h(fecha_texto(c["fecha"]))}{hora}</time>'
            f'<div><h2>{h(c["titulo"])}</h2>'
            + (f'<p class="gig-meta">{h(lugar(c))}</p>' if lugar(c) else "")
            + cartel + quien
            + (f'<p>{h(c["nota"])}</p>' if c.get("nota") else "")
            + precio
            + (f'<div class="gig-links">{anuncios}</div>' if anuncios else "")
            + (f'<div class="gig-videos">{videos}</div>' if videos else "")
            + "</div></article>")


def conciertos_html(conciertos: list[dict]) -> str:
    """El resumen de conciertos para la portada de la banda: una línea por concierto y el enlace a la página."""
    if not conciertos:
        return ""
    filas = "".join(
        f'<li><a href="{PAGE}#concierto-{h(c["id"])}"><time datetime="{h(c["fecha"])}">{h(fecha_texto(c["fecha"]))}</time>'
        f'<b>{h(c["titulo"])}</b><span>{h(c.get("sala") or "")}{" · " + h(c["ciudad"]) if c.get("ciudad") else ""}</span></a></li>'
        for c in conciertos)
    return (f'<section class="roster-section" id="conciertos"><div class="section-heading"><h2><a href="{PAGE}">Conciertos</a></h2>'
            f'<span>{len(conciertos):02d}</span></div><ul class="gig-list">{filas}</ul>'
            f'<p class="gig-more"><a href="{PAGE}">Todos los conciertos, con sus vídeos →</a></p></section>')


# ── Grafo ─────────────────────────────────────────────────────────────────────────────────────────────────────
def video_node(v: dict) -> dict:
    return {"@id": abs_url(PAGE) + f"#video-{v['id']}", "@type": "VideoObject", "name": v["titulo"],
            "description": f"{TIPOS_VIDEO[v['tipo']]} de Radio Micelio: {v['titulo']}.",
            "thumbnailUrl": miniatura(v["id"]), "uploadDate": v["subido"], "duration": iso_duracion(v["segundos"]),
            "url": video_url(v["id"]), "embedUrl": f"https://www.youtube.com/embed/{v['id']}", "inLanguage": "es"}


def concierto_nodes(conciertos: list[dict]) -> list[dict]:
    """Cada concierto como schema:MusicEvent: quién toca, dónde, sus vídeos, sus anuncios y el precio."""
    nodes = []
    for c in conciertos:
        performer, nombre = QUIEN[c.get("quien", "banda")]
        node = {"@id": abs_url(f"/id/concierto/{c['id']}"), "@type": "MusicEvent", "name": c["titulo"],
                "startDate": c["fecha"] + (f"T{c['hora']}" if c.get("hora") and len(c["fecha"]) == 10 else ""),
                "eventStatus": "https://schema.org/EventScheduled",
                "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
                "performer": [{"@id": abs_url(performer), "name": nombre}]
                             + [{"@type": "MusicGroup", "name": n} for n in c.get("cartel", [])],
                "url": abs_url(PAGE) + f"#concierto-{c['id']}", "inLanguage": "es"}
        node["description"] = c.get("nota") or (
            f"{nombre} en directo" + (f" en {c['sala']}" if c.get("sala") else f" en {c['titulo']}")
            + (f" ({c['ciudad']})" if c.get("ciudad") else "") + f", {fecha_texto(c['fecha'])}.")
        if c.get("sala"):
            place = {"@type": "Place", "name": c["sala"]}
            if c.get("ciudad"):
                address = {"@type": "PostalAddress", "addressLocality": c["ciudad"]}
                if c.get("direccion"):
                    address["streetAddress"] = c["direccion"]
                if c.get("pais"):
                    address["addressCountry"] = c["pais"]
                place["address"] = address
            node["location"] = place
        if c.get("videos"):
            node["image"] = [miniatura(v["id"]) for v in c["videos"]]
            node["recordedIn"] = [video_node(v) for v in c["videos"]]
        if c.get("anuncios"):
            node["subjectOf"] = [{"@type": "WebPage", "name": f"Anuncio · {a['sitio']}", "url": a["url"]}
                                 for a in c["anuncios"]]
        if c.get("precio"):
            offer_url = c["anuncios"][0]["url"] if c.get("anuncios") else None
            node["offers"] = [{"@type": "Offer", "name": f"Entrada {k}", "price": v, "priceCurrency": "EUR",
                               **({"url": offer_url} if offer_url else {})} for k, v in c["precio"].items()]
        nodes.append(node)
    return nodes


# ── Página ────────────────────────────────────────────────────────────────────────────────────────────────────
def build_conciertos(shell, write_text, docs: Path, crumbs_html, crumbs_jsonld, conciertos=None) -> None:
    """/banda/conciertos/: todos los conciertos con sus vídeos; en el grafo, una lista de MusicEvent."""
    conciertos = load_conciertos() if conciertos is None else conciertos
    if not conciertos:
        return
    trail = [("Radio Micelio", "/"), ("La banda", "/banda/"), ("Conciertos", None)]
    intro = resumen(conciertos)
    events = concierto_nodes(conciertos)
    page = {"@id": abs_url(PAGE), "@type": "CollectionPage", "name": "Conciertos de Radio Micelio", "url": abs_url(PAGE),
            "description": intro, "inLanguage": "es", "about": {"@id": abs_url("/id/banda")},
            "isPartOf": {"@id": abs_url("/banda/")},
            "mainEntity": {"@type": "ItemList", "numberOfItems": len(events),
                           "itemListElement": [{"@type": "ListItem", "position": i, "item": {"@id": e["@id"]}}
                                               for i, e in enumerate(events, start=1)]}}
    body = (crumbs_html(trail)
            + '<p class="eyebrow">Radio Micelio · Música</p><h1>Conciertos</h1>'
            + f'<p class="lead">{h(intro)}</p>'
            + f'<div class="gigs">{"".join(concierto_html(c) for c in conciertos)}</div>'
            + f'<p class="gig-more">Más directos en el canal <a href="{CANAL}" rel="noopener" target="_blank">@radiomicelio</a>.</p>')
    first_video = next((v["id"] for c in conciertos for v in c.get("videos", [])), None)
    corta = intro.split(". ")[0].rstrip(".") + "."   # la primera frase: lo que cabe en un resultado de búsqueda
    html = shell(title="Conciertos · La banda · Radio Micelio", description=corta, canonical=abs_url(PAGE),
                 body_html=body, jsonld_obj={"@context": "https://schema.org", "@graph": [page, *events, crumbs_jsonld(trail)]},
                 active_nav="/banda/", active_section="banda", active_path=PAGE, body_class="page-project",
                 image=miniatura(first_video) if first_video else None)
    write_text(docs / PAGE.strip("/") / "index.html", html)


CONCIERTOS_CSS = """
.gigs { display: flex; flex-direction: column; gap: 14px; margin-top: 22px; }
.gig { display: grid; grid-template-columns: 170px 1fr; gap: 18px; padding: 16px 18px; border: 1px solid var(--line); background: var(--panel); }
.gig time, .gig-list time { color: var(--muted); font: 600 12px/1.6 -apple-system, sans-serif; text-transform: uppercase; letter-spacing: .06em; }
.gig h2 { margin: 0 0 4px; font: 700 20px/1.3 Georgia, serif; }
.gig p { margin: 2px 0; font: 13px/1.6 -apple-system, sans-serif; color: var(--text-2); }
.gig .gig-meta { color: var(--muted); font-size: 12px; }
.gig .gig-bill { font-style: italic; }
.gig-links { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-top: 8px; }
.gig-links a { color: var(--text-2); font: 12px/1.6 -apple-system, sans-serif; }
.gig-videos { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; margin-top: 12px; }
.gig-video { display: flex; flex-direction: column; gap: 3px; color: var(--text); text-decoration: none; font: 12px/1.5 -apple-system, sans-serif; }
.gig-video img { width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; border: 1px solid var(--line); background: #000; }
.gig-video span { color: var(--accent-2, #ff7878); font-weight: 600; }
.gig-video:hover img { border-color: var(--text-2); }
.gig-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.gig-list a { display: grid; grid-template-columns: 190px 1fr auto; gap: 14px; padding: 9px 4px; border-bottom: 1px solid var(--line); color: var(--text); text-decoration: none; font: 13px/1.5 -apple-system, sans-serif; }
.gig-list a:hover { background: var(--panel); }
.gig-list span { color: var(--muted); }
.gig-more { color: var(--muted); font: 12px/1.6 -apple-system, sans-serif; margin-top: 12px; }
@media (max-width: 640px) { .gig, .gig-list a { grid-template-columns: 1fr; gap: 4px; } }
"""
