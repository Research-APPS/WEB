"""Página /tecnologia/competencias/: el árbol de competencias de CAR(A)VAN, con su JSON-LD (schema.org + SKOS).

Los datos no se escriben aquí: los exporta AIRAM (`manage.py competencias exportar`) a content/competencias/
competencias.json, que es también lo que lee el juego. Cada competencia es un ancla (#lidar, #pir…): la notificación
del juego al conseguir una enlaza ahí, y desde ahí al estándar de competencias de INCUAL.

Tres capas separadas en la página: ciencia (qué es y en qué se basa), formación (INCUAL, con la frase que lo
justifica) y juego (cómo se consigue y qué pide antes). Todo lo que no esté validado se marca como pendiente.
"""
from __future__ import annotations

import json
from html import escape
from pathlib import Path

from entities import SITE_NAME, SITE_URL, abs_url

PAGE_PATH = "/tecnologia/competencias/"
DATOS = Path(__file__).resolve().parent / "content" / "competencias" / "competencias.json"
SCHEME_ID = f"{SITE_URL}/id/competencia#esquema"
ROMANOS = ["I", "II", "III", "IV", "V"]
PREDICADOS = {"es_base_de": "Es la base de", "comparte_principio": "Comparte principio con", "es_un": "Es un tipo de"}

CSS = """<style>
.cmp-rama{border-left:4px solid var(--c,#888);padding-left:.8rem;margin:2rem 0 1rem}
.cmp-nivel{font-size:.8rem;letter-spacing:.08em;text-transform:uppercase;opacity:.7;margin:1.2rem 0 .2rem}
.cmp{border-top:1px solid #8884;padding:.6rem 0 .8rem;scroll-margin-top:4rem}
.cmp:target{background:#ffd54a22;outline:2px solid #ffd54a88;outline-offset:4px;border-radius:4px}
.cmp h3{margin:.2rem 0}.cmp h3 .alias{opacity:.7;font-weight:400;font-size:.85em}
.cmp-estado{font-size:.72rem;border:1px solid #8888;border-radius:99px;padding:.05rem .45rem;margin-left:.4rem;vertical-align:middle}
.cmp-capa{font-size:.92em;margin:.35rem 0 0}.cmp-capa b{font-weight:600}
.cmp-form li{margin:.25rem 0}.cmp-form q{display:block;font-size:.85em;opacity:.75;margin:.1rem 0 0 .8rem}
.cmp-juego{background:#0001;border-radius:6px;padding:.4rem .6rem;margin-top:.4rem;font-size:.9em}
.cmp-indice{columns:3 12rem;padding-left:1.1rem;font-size:.92em}
</style>"""


def h(value) -> str:
    return escape(str(value), quote=True)


def cargar():
    return json.loads(DATOS.read_text(encoding="utf-8"))


def term_id(slug):
    return f"{SITE_URL}/id/competencia/{slug}"


def regla_texto(r, etiquetas):
    """Una regla {"y": […]} / {"o": […]} / {"nodo": …} / {"flag": …} en castellano."""
    if not r:
        return ""
    if "nodo" in r:
        return f'<a href="#{h(r["nodo"])}">{h(etiquetas.get(r["nodo"], r["nodo"]))}</a>'
    if "flag" in r:
        return "un hecho de la historia del juego"
    for clave, une in (("y", " y "), ("o", " o ")):
        if clave in r:
            partes = [regla_texto(x, etiquetas) for x in r[clave]]
            return "(" + une.join(partes) + ")" if len(partes) > 1 else une.join(partes)
    return ""


def logro_texto(l, ramas):
    if not l:
        return ""
    if "flag" in l:
        return "una acción concreta de la historia"
    if "xp" in l:
        return " y ".join(f"{v} puntos de experiencia en {ramas.get(k, k).lower()}" for k, v in l["xp"].items())
    return ""


def ontology_document(datos):
    ramas = {r["id"]: r for r in datos["ramas"]}
    scheme = {
        "@id": SCHEME_ID,
        "@type": ["DefinedTermSet", "skos:ConceptScheme"],
        "name": "Competencias de CAR(A)VAN",
        "description": "Árbol de competencias científicas y técnicas del videojuego CAR(A)VAN de Radio Micelio, "
                       "enlazado a los estándares de competencias profesionales del INCUAL.",
        "inLanguage": "es",
        "url": abs_url(PAGE_PATH),
        "version": datos["version"],
        "skos:hasTopConcept": [{"@id": term_id(f"rama-{r}")} for r in ramas],
    }
    grafo = [scheme]
    for r in datos["ramas"]:
        grafo.append({"@id": term_id(f"rama-{r['id']}"), "@type": ["DefinedTerm", "skos:Concept"], "name": r["nombre"],
                      "inDefinedTermSet": {"@id": SCHEME_ID}, "skos:inScheme": {"@id": SCHEME_ID},
                      "skos:prefLabel": {"@value": r["nombre"], "@language": "es"},
                      "url": abs_url(f"{PAGE_PATH}#rama-{r['id']}")})
    por_nodo = {}
    for rel in datos["relaciones"]:
        por_nodo.setdefault(rel["de"], []).append(rel)
    for n in datos["nodos"]:
        c = {
            "@id": term_id(n["id"]),
            "@type": ["DefinedTerm", "skos:Concept"],
            "name": n["etiqueta"],
            "description": n["definicion"],
            "inLanguage": "es",
            "url": abs_url(f"{PAGE_PATH}#{n['id']}"),
            "inDefinedTermSet": {"@id": SCHEME_ID},
            "skos:inScheme": {"@id": SCHEME_ID},
            "skos:prefLabel": {"@value": n["etiqueta"], "@language": "es"},
            "skos:definition": {"@value": n["definicion"], "@language": "es"},
            "skos:notation": n["id"],
            "skos:broader": {"@id": term_id(f"rama-{n['rama']}")},
            "creativeWorkStatus": n["estado"],
        }
        if n.get("alias"):
            c["alternateName"] = n["alias"]
            c["skos:altLabel"] = [{"@value": a, "@language": "es"} for a in n["alias"]]
        if n["formaciones"]:
            c["subjectOf"] = [{"@type": "CreativeWork", "name": f["titulo"], "identifier": f["codigo"], "url": f["url"],
                               "publisher": "INCUAL"} for f in n["formaciones"]]
        rel = [r["a"] for r in por_nodo.get(n["id"], []) if r["tipo"] in ("es_base_de", "comparte_principio")]
        if rel:
            c["skos:related"] = [{"@id": term_id(x)} for x in rel]
        grafo.append(c)
    return {
        "@context": {"@vocab": "https://schema.org/", "skos": "http://www.w3.org/2004/02/skos/core#"},
        "@id": abs_url(f"{PAGE_PATH}ontology.jsonld"),
        "@graph": grafo,
    }


def _nodo_html(n, etiquetas, relaciones, ramas):
    alias = f' <span class="alias">{" · ".join(h(a) for a in n["alias"])}</span>' if n.get("alias") else ""
    estado = "pendiente de validación" if n["estado"] == "candidato" else "validada"
    ciencia = [f'<p>{h(n["definicion"])}</p>']
    if n.get("principio"):
        ciencia.append(f'<p class="cmp-capa"><b>Principio:</b> {h(n["principio"])}</p>')
    real = (n.get("aplicacion") or {}).get("real")
    if real:
        ciencia.append(f'<p class="cmp-capa"><b>Se usa en:</b> {h(real)}</p>')
    rel = [f'{PREDICADOS.get(r["tipo"], r["tipo"])} <a href="#{h(r["a"])}">{h(etiquetas.get(r["a"], r["a"]))}</a>'
           for r in relaciones.get(n["id"], [])]
    rel += [f'<a href="#{h(r["de"])}">{h(etiquetas.get(r["de"], r["de"]))}</a> es su base'
            for r in relaciones.get(("a", n["id"]), []) if r["tipo"] == "es_base_de"]
    if rel:
        ciencia.append(f'<p class="cmp-capa"><b>Relaciones:</b> {" · ".join(rel)}</p>')
    if n["formaciones"]:
        items = "".join(
            f'<li><a href="{h(f["url"])}" rel="noopener">{h(f["codigo"])} · {h(f["titulo"])}</a>'
            f' ({h(f["familia"])}, nivel {h(f["nivel"])}{", técnica vecina" if f["encaje"] == "relacionado" else ""})'
            f'<q>{h(f["evidencia"])}</q></li>' for f in n["formaciones"])
        formacion = f'<p class="cmp-capa"><b>Formación (INCUAL):</b></p><ul class="cmp-form">{items}</ul>'
    else:
        formacion = '<p class="cmp-capa"><b>Formación:</b> ningún estándar de INCUAL la nombra todavía.</p>'
    juego = []
    if n.get("requiere"):
        juego.append(f"Pide antes: {regla_texto(n['requiere'], etiquetas)}.")
    l = logro_texto(n.get("logro"), ramas)
    if l:
        juego.append(f"Se consigue con {l}.")
    uso = (n.get("aplicacion") or {}).get("juego")
    if uso and uso != "—":
        juego.append(f"En el juego: {h(uso)}")
    juego_html = f'<div class="cmp-juego"><b>CAR(A)VAN</b> · {" ".join(juego)}</div>' if juego else ""
    return (f'<section class="cmp" id="{h(n["id"])}"><h3>{h(n["etiqueta"])}{alias}'
            f'<span class="cmp-estado">{estado}</span></h3>{"".join(ciencia)}{formacion}{juego_html}</section>')


def build_competencias(shell, write_text, write_json, docs, crumbs_html, crumbs_jsonld, with_context):
    datos = cargar()
    etiquetas = {n["id"]: n["etiqueta"] for n in datos["nodos"]}
    nombres_rama = {r["id"]: r["nombre"] for r in datos["ramas"]}
    relaciones = {}
    for r in datos["relaciones"]:
        relaciones.setdefault(r["de"], []).append(r)
        relaciones.setdefault(("a", r["a"]), []).append(r)
    crumbs = [("Radio Micelio", "/"), ("Tecnología", "/tecnologia/"), ("Competencias de CAR(A)VAN", None)]
    indice = "".join(f'<li><a href="#rama-{h(r["id"])}">{h(r["letra"])} · {h(r["nombre"])}</a></li>' for r in datos["ramas"])
    bloques = []
    for r in datos["ramas"]:
        de_rama = [n for n in datos["nodos"] if n["rama"] == r["id"]]
        partes = [f'<h2 class="cmp-rama" id="rama-{h(r["id"])}" style="--c:{h(r.get("color", "#888"))}">'
                  f'{h(r["letra"])} · {h(r["nombre"])}</h2>']
        for nivel in range(1, 6):
            del_nivel = [n for n in de_rama if n["nivel"] == nivel]
            if not del_nivel:
                continue
            partes.append(f'<p class="cmp-nivel">Nivel {ROMANOS[nivel - 1]} · {h(datos["niveles"][nivel - 1])}</p>')
            partes += [_nodo_html(n, etiquetas, relaciones, nombres_rama) for n in del_nivel]
        bloques.append("".join(partes))
    con_formacion = sum(1 for n in datos["nodos"] if n["formaciones"])
    body = f"""{crumbs_html(crumbs)}
<p class="pill">Sensores · formación · videojuego</p>
<h1>Competencias de CAR(A)VAN</h1>
<p class="lead">En CAR(A)VAN se aprende haciendo: montar un LiDAR en la furgo, escaparse de unos vigilantes o escuchar la
radio dan experiencia, y con ella se encienden las estrellas de un mapa de competencias. Esta es la ficha técnica de cada
una: qué es, en qué principio se basa, para qué se usa y qué formación oficial la enseña.</p>
<p>{len(datos["nodos"])} competencias en {len(datos["ramas"])} familias de sensores; {con_formacion} tienen al menos un
estándar de competencias profesionales del INCUAL que las nombra (se cita la frase). Los cinco niveles son categorías del
juego, no una clasificación científica. Todo está <strong>pendiente de validación</strong> mientras no se diga lo
contrario. La historia de cada técnica (quién, cuándo y dónde) llegará con sus fuentes.</p>
<ul class="cmp-indice">{indice}</ul>
{"".join(bloques)}
<p class="ontology-link">Versión {h(datos["version"])} · <a href="{PAGE_PATH}competencias.json">Contrato JSON del juego</a> ·
<a href="{PAGE_PATH}ontology.jsonld">Datos enlazados · JSON-LD (SKOS)</a> · <a href="/tecnologia/informatica/">Informática de AIRAM</a></p>
<p class="ontology-link">{h(datos["fuentes"])}</p>
"""
    page = {
        "@type": "CollectionPage",
        "@id": abs_url(PAGE_PATH),
        "name": f"Competencias de CAR(A)VAN · {SITE_NAME}",
        "url": abs_url(PAGE_PATH),
        "inLanguage": "es",
        "about": {"@id": SCHEME_ID},
        "breadcrumb": crumbs_jsonld(crumbs),
    }
    destino = docs / "tecnologia" / "competencias"
    write_text(destino / "index.html", shell(
        title=f"Competencias de CAR(A)VAN · {SITE_NAME}",
        description="Sensores y técnicas de percepción, acústica, electromagnetismo, química, radiación y tecnologías "
                    "cuánticas, con su principio físico y los estándares de competencias del INCUAL que los enseñan.",
        canonical=abs_url(PAGE_PATH),
        body_html=body,
        jsonld_obj=with_context([page, crumbs_jsonld(crumbs)]),
        active_section="tecnologia",
        active_path=PAGE_PATH,
        extra_head=f'<link rel="alternate" type="application/ld+json" href="{PAGE_PATH}ontology.jsonld">' + CSS,
    ))
    write_json(destino / "ontology.jsonld", ontology_document(datos))
    write_json(destino / "competencias.json", datos)
