"""Página /tecnologia/informatica/: el vocabulario del informático de AIRAM, con su JSON-LD (schema.org + SKOS).

Cada término es un ancla de la página (#ssh, #ls…): el terminal de los juegos enlaza ahí con el último comando usado.
"""
from __future__ import annotations

from html import escape

from entities import SITE_NAME, SITE_URL, abs_url
from informatica_data import GROUPS, PAGE_PATH, SCHEME_ID, TERMS, term_id, terms_by_id

CSS = """<style>
.inf-term{border-top:1px solid #8884;padding:.6rem 0 .8rem;scroll-margin-top:4rem}
.inf-term:target{background:#ffd54a22;outline:2px solid #ffd54a88;outline-offset:4px;border-radius:4px}
.inf-term h3{margin:.2rem 0}.inf-term .en{opacity:.7;font-weight:400;font-size:.9em}
.inf-term code{background:#0002;padding:.05rem .35rem;border-radius:3px}
.inf-rel{font-size:.92em;opacity:.85;margin:.3rem 0 0}
.inf-index{columns:3 12rem;padding-left:1.1rem}
</style>"""


def h(value) -> str:
    return escape(str(value), quote=True)


def ontology_document():
    scheme = {
        "@id": SCHEME_ID,
        "@type": ["DefinedTermSet", "skos:ConceptScheme"],
        "name": "Informática de AIRAM",
        "description": "Vocabulario del terminal, los archivos, las cuentas y la red que explica el informático de "
                       "AIRAM en los juegos de Radio Micelio.",
        "inLanguage": "es",
        "url": abs_url(PAGE_PATH),
        "skos:hasTopConcept": [{"@id": term_id(t["id"])} for t in TERMS if not t.get("broader")],
    }
    concepts = []
    for t in TERMS:
        c = {
            "@id": term_id(t["id"]),
            "@type": ["DefinedTerm", "skos:Concept"],
            "name": t["label"],
            "alternateName": [t["en"], *t.get("also", [])],
            "description": t["definition"],
            "inLanguage": "es",
            "url": abs_url(f"{PAGE_PATH}#{t['id']}"),
            "inDefinedTermSet": {"@id": SCHEME_ID},
            "skos:inScheme": {"@id": SCHEME_ID},
            "skos:prefLabel": {"@value": t["label"], "@language": "es"},
            "skos:altLabel": [{"@value": t["en"], "@language": "en"},
                              *({"@value": a, "@language": "es"} for a in t.get("also", []))],
            "skos:definition": {"@value": t["definition"], "@language": "es"},
            "skos:notation": t["id"],
        }
        if t.get("broader"):
            c["skos:broader"] = {"@id": term_id(t["broader"])}
        if t.get("related"):
            c["skos:related"] = [{"@id": term_id(r)} for r in t["related"]]
        if t.get("uso"):
            c["skos:example"] = {"@value": t["uso"], "@language": "es"}
        concepts.append(c)
    return {
        "@context": {"@vocab": "https://schema.org/", "skos": "http://www.w3.org/2004/02/skos/core#"},
        "@id": abs_url(f"{PAGE_PATH}ontology.jsonld"),
        "@graph": [scheme, *concepts],
    }


def _term_html(t, by_id):
    def link(slug):
        return f'<a href="#{h(slug)}">{h(by_id[slug]["label"])}</a>'

    names = " · ".join(h(n) for n in [t["en"], *t.get("also", [])] if n != t["label"])
    rel = []
    if t.get("broader"):
        rel.append(f"Más general: {link(t['broader'])}")
    narrower = [x["id"] for x in TERMS if x.get("broader") == t["id"]]
    if narrower:
        rel.append("Más concretos: " + ", ".join(link(n) for n in narrower))
    if t.get("related"):
        rel.append("Relacionados: " + ", ".join(link(r) for r in t["related"]))
    uso = f'<p>Prueba: <code>{h(t["uso"])}</code></p>' if t.get("uso") else ""
    return (f'<section class="inf-term" id="{h(t["id"])}"><h3>{h(t["label"])} <span class="en">{names}</span></h3>'
            f'<p>{h(t["definition"])}</p>{uso}<p class="inf-rel">{" · ".join(rel)}</p></section>')


def build_informatica(shell, write_text, write_json, docs, crumbs_html, crumbs_jsonld, with_context):
    by_id = terms_by_id()
    crumbs = [("Radio Micelio", "/"), ("Tecnología", "/tecnologia/"), ("Informática de AIRAM", None)]
    index = "".join(f'<li><a href="#{h(t["id"])}">{h(t["label"])}</a></li>' for t in TERMS)
    groups = "".join(
        f"<h2>{h(title)}</h2>" + "".join(_term_html(t, by_id) for t in TERMS if t["group"] == gid)
        for gid, title in GROUPS
    )
    body = f"""{crumbs_html(crumbs)}
<p class="pill">Terminal · archivos · red</p>
<h1>Informática de AIRAM</h1>
<p class="lead">En los juegos de Radio Micelio hay ordenadores que abren un terminal de Linux. Cuando no sabes qué
escribir, el informático de AIRAM te manda aquí: qué es cada cosa, de qué cuelga y con qué se relaciona.</p>
<p>El terminal del juego es un simulacro: imita una shell de Linux con unos pocos comandos y no ejecuta nada en tu
ordenador. Lo que se aprende sí vale para un Linux de verdad.</p>
<ul class="inf-index">{index}</ul>
{groups}
<p class="ontology-link"><a href="{PAGE_PATH}ontology.jsonld">Datos enlazados · JSON-LD (SKOS)</a> · <a href="/ontologia/">Ontología del proyecto</a></p>
"""
    page = {
        "@type": "CollectionPage",
        "@id": abs_url(PAGE_PATH),
        "name": f"Informática de AIRAM · {SITE_NAME}",
        "url": abs_url(PAGE_PATH),
        "inLanguage": "es",
        "about": {"@id": SCHEME_ID},
        "breadcrumb": crumbs_jsonld(crumbs),
    }
    write_text(docs / "tecnologia" / "informatica" / "index.html", shell(
        title=f"Informática de AIRAM · {SITE_NAME}",
        description="Terminal, shell, rutas, usuarios, SSH y los comandos básicos de Linux, explicados como "
                    "vocabulario enlazado.",
        canonical=abs_url(PAGE_PATH),
        body_html=body,
        jsonld_obj=with_context([page, crumbs_jsonld(crumbs)]),
        active_section="tecnologia",
        active_path=PAGE_PATH,
        extra_head=f'<link rel="alternate" type="application/ld+json" href="{PAGE_PATH}ontology.jsonld">' + CSS,
    ))
    write_json(docs / "tecnologia" / "informatica" / "ontology.jsonld", ontology_document())
