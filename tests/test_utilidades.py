"""Utilidades: vistas enlazadas, páginas y caché nombrada."""

import json
import unittest
from pathlib import Path

from utilidades_data import FAQ, SIDE_VIEWS, TERMS, cache_urls, terms_by_id

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


class UtilidadesDataTests(unittest.TestCase):
    def test_relations_resolve(self):
        by_id = terms_by_id()
        self.assertEqual(set(by_id), {term["id"] for term in TERMS})
        for term in TERMS:
            self.assertTrue(term["definition"])
            self.assertTrue(term["label"])
            self.assertTrue(term["en"])

    def test_side_views_are_orthographic(self):
        by_id = terms_by_id()
        for slug in SIDE_VIEWS:
            self.assertEqual(by_id[slug]["broader"], "vistas-ortograficas")
            self.assertEqual(by_id[slug]["anchor"], slug)

    def test_cache_stays_inside_the_section(self):
        for url in cache_urls():
            self.assertTrue(url.startswith("/utilidades/") or url.startswith("/assets/"), url)


class UtilidadesPageTests(unittest.TestCase):
    def test_sidebar_lists_utilidades(self):
        html = (DOCS / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="/utilidades/"', html)
        self.assertIn(">Utilidades</a>", html)
        self.assertIn("Otros espacios", html)

    def test_tool_has_views_and_flush(self):
        html = (DOCS / "utilidades/perspectiva-3d/index.html").read_text(encoding="utf-8")
        for slug in SIDE_VIEWS:
            self.assertIn(f'id="{slug}"', html)
            self.assertIn(f'/utilidades/perspectiva-3d/{slug}/', html)
        self.assertIn('id="p3d-flush"', html)
        self.assertIn('src="/assets/perspectiva-3d.js"', html)
        self.assertIn("Vaciar caché", html)
        self.assertIn('data-shape="cubo"', html)
        self.assertIn('data-shape="ejemplo"', html)
        self.assertIn("puntos y las aristas", html)

    def test_ontology_matches_visible_answers(self):
        html = (DOCS / "utilidades/perspectiva-3d/ontologia/index.html").read_text(encoding="utf-8")
        data = json.loads((DOCS / "utilidades/perspectiva-3d/ontologia/ontology.jsonld").read_text(encoding="utf-8"))
        ids = {node["@id"] for node in data["@graph"]}
        for term in TERMS:
            self.assertIn(term["label"], html)
            self.assertTrue(any(node_id.endswith("/" + term["id"]) for node_id in ids))
        for item in FAQ:
            self.assertIn(item["q"], html)
            self.assertIn(item["a"], html)
        page = json.loads(
            html.split('type="application/ld+json">', 1)[1].split("</script>", 1)[0]
        )
        questions = page["@graph"][0]["mainEntity"]
        self.assertEqual([q["acceptedAnswer"]["text"] for q in questions], [item["a"] for item in FAQ])

    def test_service_worker_lists_real_files(self):
        sw = (DOCS / "utilidades/sw.js").read_text(encoding="utf-8")
        self.assertIn("rm-utilidades-", sw)
        self.assertIn("flush", sw)
        for url in cache_urls():
            self.assertIn(json.dumps(url), sw)
            target = DOCS / url.lstrip("/")
            if target.is_dir() or url.endswith("/"):
                target = DOCS / url.strip("/") / "index.html"
            self.assertTrue(target.is_file(), url)
