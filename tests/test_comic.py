"""El cómic por capas: lo que llega de Comic Stage se presenta completo, enlazado y sin dejar pasar HTML."""

import json
import tempfile
import unittest
from pathlib import Path

import build_site
from comic_pages import build_comics, load_comics, text_html

CONTRACT = {
    "schema_version": "1.0", "generator": "comic-stage",
    "work": {"id": "comic/prueba", "uri": "https://www.radiomicelio.es/id/comic/prueba", "title": "Prueba <b>", "slug": "prueba",
             "canonical_path": "/comic/prueba/", "language": "es", "author": "Autoría", "part_of": "https://www.radiomicelio.es/id/comic"},
    "ontology": {"namespace": "https://w3id.org/radio-micelio/ns#", "types": {
        "personajes": {"label": "Personajes", "one": "Personaje", "class": "mic:Personaje"},
        "lugares": {"label": "Lugares", "one": "Lugar", "class": "mic:Lugar"}}},
    "pages": [{"number": 2, "id": "pagina-2", "image": {"src": "/assets/img/comic/prueba/pagina-002.webp", "alt": "Página 2", "width": 100, "height": 160},
               "setting": ["lugar/zoo"],
               "zones": [{"id": "zona-1", "entity": "personaje/sismico", "label": "Sísmico", "shape": "polygon", "points": [[0.1, 0.1], [0.3, 0.1], [0.3, 0.3]]},
                         {"id": "zona-2", "entity": "lugar/jaula", "label": "Jaula", "shape": "polygon", "points": [[0.5, 0.5], [0.6, 0.5], [0.6, 0.6]]}],
               "text": [{"type": "paragraph", "spans": [{"text": "Sísmico", "bold": True}, {"text": " <script>alert(1)</script>"}]},
                        {"type": "list-item", "list": "bullet", "spans": [{"text": "uno"}]},
                        {"type": "list-item", "list": "bullet", "spans": [{"text": "dos", "link": "javascript:alert(1)"}]}]}],
    "entities": [
        {"id": "personaje/sismico", "uri": "https://www.radiomicelio.es/id/sismico", "name": "Sísmico", "type": "personajes", "type_label": "Personaje",
         "class": "mic:Personaje", "web_path": "/personajes/sismico/", "pages": [2]},
        {"id": "lugar/zoo", "uri": "https://www.radiomicelio.es/id/lugar/zoo", "name": "Zoo", "type": "lugares", "type_label": "Lugar", "class": "mic:Lugar", "pages": [2]},
        {"id": "lugar/jaula", "uri": "https://www.radiomicelio.es/id/lugar/jaula", "name": "Jaula", "type": "lugares", "type_label": "Lugar", "class": "mic:Lugar",
         "parent": "lugar/zoo", "pages": [2]}],
    "relations": [{"subject": "personaje/sismico", "verb": "escapa de", "target": "lugar/jaula"}],
}


class ComicTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / "content" / "comic").mkdir(parents=True)
        self.docs = self.root / "docs"
        (self.docs / "personajes" / "sismico").mkdir(parents=True)
        (self.docs / "personajes" / "sismico" / "index.html").write_text("ficha")

    def write(self, doc):
        (self.root / "content" / "comic" / "prueba.json").write_text(json.dumps(doc))

    def build(self, doc=CONTRACT):
        self.write(doc)
        comics = load_comics(self.root)
        build_comics(comics, build_site.page_shell, build_site.write_text, self.docs, build_site.crumbs_html, build_site.crumbs_jsonld)
        return (self.docs / "comic" / "prueba" / "index.html").read_text()

    def test_page_works_without_javascript_and_escapes_everything(self):
        html = self.build()
        self.assertIn('<link rel="canonical" href="https://www.radiomicelio.es/comic/prueba/">', html)
        self.assertIn('href="/personajes/sismico/" data-entity="personaje/sismico" aria-label="Sísmico"', html)   # la zona enlaza su ficha
        self.assertIn('href="#entidad-lugar-jaula"', html)                     # sin ficha: su tarjeta en la página
        self.assertNotIn("<script>alert", html)
        self.assertIn("&lt;script&gt;", html)
        self.assertNotIn("javascript:", html)
        self.assertIn("<strong>Sísmico</strong>", html)
        self.assertIn("<ul><li>uno</li>", html.replace("\n", ""))
        self.assertIn("Prueba &lt;b&gt;", html)
        self.assertIn('Escenario: <a href="#entidad-lugar-zoo"', html)
        self.assertNotIn('data-entity="lugar/zoo" aria-label', html)          # el escenario no es una zona
        self.assertIn("Dentro de <a", html)
        self.assertIn("escapa de", html)
        self.assertNotIn("comic-layers", html)                                # el botón de capas lo pone JavaScript

    def test_jsonld_matches_visible_content(self):
        html = self.build()
        data = json.loads(html.split('<script type="application/ld+json">')[1].split("</script>")[0])
        nodes = {n.get("@id"): n for n in data["@graph"]}
        work = nodes["https://www.radiomicelio.es/id/comic/prueba"]
        self.assertEqual(work["@type"], "ComicStory")
        self.assertEqual(work["character"], [{"@id": "https://www.radiomicelio.es/id/sismico", "name": "Sísmico"}])
        page = nodes["https://www.radiomicelio.es/comic/prueba/#pagina-2"]
        self.assertIn("Sísmico", page["text"])
        self.assertEqual(len(page["mentions"]), 3)
        self.assertEqual(nodes["https://www.radiomicelio.es/id/lugar/zoo"]["additionalType"], "https://w3id.org/radio-micelio/ns#Lugar")
        self.assertEqual(json.loads((self.docs / "comic" / "prueba" / "ontologia.json").read_text())["schema_version"], "1.0")

    def test_bad_contracts_are_refused(self):
        self.write({**CONTRACT, "schema_version": "2.0"})
        with self.assertRaises(ValueError):
            load_comics(self.root)
        broken = json.loads(json.dumps(CONTRACT))
        broken["pages"][0]["zones"][0]["entity"] = "personaje/nadie"
        self.write(broken)
        with self.assertRaises(ValueError):
            load_comics(self.root)

    def test_rights_only_claim_registration_with_a_number(self):
        doc = json.loads(json.dumps(CONTRACT))
        doc["work"]["rights"] = {"holder": "Autoría", "notice": "Todos los derechos reservados", "license": None}
        html = self.build(doc)
        self.assertIn("© Autoría. Todos los derechos reservados.", html)
        self.assertIn("no se publica bajo la licencia CC BY 4.0", html)
        self.assertNotIn("Inscrita", html)
        doc["work"]["rights"].update(year=2025, registry="Registro X", registration_number="M-1/2026", registered_title="Obra")
        html = self.build(doc)
        self.assertIn("© 2025 Autoría", html)
        self.assertIn("Inscrita en el Registro X, asiento registral M-1/2026.", html)
        work = next(n for n in json.loads(html.split('<script type="application/ld+json">')[1].split("</script>")[0])["@graph"] if n.get("@type") == "ComicStory")
        self.assertEqual((work["copyrightYear"], work["copyrightHolder"]["name"]), (2025, "Autoría"))
        self.assertNotIn("license", work)
        self.assertEqual(work["copyrightNotice"], "© 2025 Autoría. Todos los derechos reservados. Inscrita en el Registro X, asiento registral M-1/2026.")

    def test_big_zones_go_underneath(self):
        doc = json.loads(json.dumps(CONTRACT))
        doc["pages"][0]["zones"].append({"id": "zona-3", "entity": "lugar/zoo", "label": "Zoo", "shape": "polygon",
                                         "points": [[0, 0], [1, 0], [1, 1], [0, 1]]})
        html = self.build(doc)
        order = [html.index('aria-label="Zoo"'), html.index('aria-label="Sísmico"'), html.index('aria-label="Jaula"')]
        self.assertEqual(order, sorted(order))

    def test_comic_hub_lists_chapters_before_characters(self):
        html = (build_site.DOCS / "comic" / "index.html").read_text()
        self.assertLess(html.index("<h2>Capítulos</h2>"), html.index("Personajes</a></h2>"))

    def test_lists_and_quotes(self):
        html = text_html([{"type": "list-item", "list": "ordered", "spans": [{"text": "a"}]}, {"type": "quote", "spans": [{"text": "b", "italic": True}]}])
        self.assertEqual(html, "<ol>\n<li>a</li>\n</ol>\n<blockquote><em>b</em></blockquote>")


if __name__ == "__main__":
    unittest.main()
