"""Conciertos de la banda (/banda/#conciertos): datos comprobados, orden y grafo."""

import json
import tempfile
import unittest
from pathlib import Path

from conciertos import concierto_nodes, fecha_texto, load_conciertos

ROOT = Path(__file__).resolve().parents[1]


class ConciertosTest(unittest.TestCase):
    def test_datos_y_orden(self):
        items = load_conciertos()
        self.assertTrue(items)
        keys = [c.get("orden") or c["fecha"] for c in items]
        self.assertEqual(keys, sorted(keys, reverse=True))
        self.assertEqual(items[0]["id"], "2026-duality-fest")      # «2026» con su vídeo de diciembre va primero

    def test_fechas_parciales(self):
        self.assertEqual(fecha_texto("2026-03-13"), "13 de marzo de 2026")
        self.assertEqual(fecha_texto("2024-03"), "marzo de 2024")
        self.assertEqual(fecha_texto("2026"), "2026")

    def test_rechaza_datos_mal_puestos(self):
        for bad in ({"id": "x", "fecha": "13/03/2026", "titulo": "T"},
                    {"id": "x", "fecha": "2026", "titulo": "T", "videos": [{"id": "corto", "tipo": "directo"}]},
                    {"id": "x", "fecha": "2026", "titulo": "T", "anuncios": [{"sitio": "S", "url": "http://a"}]}):
            with tempfile.TemporaryDirectory() as d:
                path = Path(d) / "c.json"
                path.write_text(json.dumps([bad]), encoding="utf-8")
                with self.assertRaises(ValueError):
                    load_conciertos(path)

    def test_grafo(self):
        nodes = concierto_nodes(load_conciertos())
        vesta = next(n for n in nodes if n["@id"].endswith("/id/concierto/2026-03-13-sala-vesta"))
        self.assertEqual((vesta["@type"], vesta["startDate"], vesta["location"]["name"]),
                         ("MusicEvent", "2026-03-13T21:00", "Sala Vesta"))
        self.assertTrue(all(v["url"].startswith("https://www.youtube.com/watch?v=") for v in vesta["recordedIn"]))

    def test_pagina_de_la_banda(self):
        html = (ROOT / "docs" / "banda" / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="conciertos"', html)
        self.assertIn('"MusicEvent"', html)
        self.assertIn("13 de marzo de 2026", html)


if __name__ == "__main__":
    unittest.main()


class SeoGeoTest(unittest.TestCase):
    """Lo que leen buscadores, redes y asistentes de IA."""

    def jsonld(self, path):
        import re
        html = (ROOT / "docs" / path / "index.html").read_text(encoding="utf-8")
        blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
        return html, [json.loads(b) for b in blocks]

    def test_pagina_de_conciertos(self):
        html, data = self.jsonld("banda/conciertos")
        graph = data[0]["@graph"]
        types = [n.get("@type") for n in graph]
        self.assertIn("CollectionPage", types)
        self.assertIn("BreadcrumbList", types)
        events = [n for n in graph if n.get("@type") == "MusicEvent"]
        self.assertEqual(len(events), len(load_conciertos()))
        video = events[0]["recordedIn"][0]
        for key in ("name", "thumbnailUrl", "uploadDate", "duration", "embedUrl"):
            self.assertIn(key, video)
        self.assertIn('<link rel="canonical" href="https://www.radiomicelio.es/banda/conciertos/">', html)
        self.assertIn("i.ytimg.com/vi/", html)              # miniaturas de los directos
        self.assertIn('href="/banda/conciertos/"', (ROOT / "docs/banda/index.html").read_text(encoding="utf-8"))

    def test_etiquetas_sociales(self):
        html = (ROOT / "docs/index.html").read_text(encoding="utf-8")
        for tag in ('property="og:image" content="https://www.radiomicelio.es/assets/img/og-radio-micelio.png"',
                    'name="twitter:card" content="summary_large_image"', 'property="og:locale" content="es_ES"',
                    'name="robots" content="index, follow', 'href="/llms.txt"'):
            self.assertIn(tag, html)
        self.assertTrue((ROOT / "docs/assets/img/og-radio-micelio.png").is_file())
        editor = (ROOT / "docs/editor/index.html").read_text(encoding="utf-8")
        self.assertEqual(editor.count('name="robots"'), 1)   # el editor sigue con noindex, sin otra etiqueta

    def test_robots_y_llms(self):
        robots = (ROOT / "docs/robots.txt").read_text(encoding="utf-8")
        self.assertIn("User-agent: ClaudeBot", robots)
        self.assertIn("Disallow: /editor/", robots)
        self.assertNotIn("caravan", robots)                 # la ruta oculta del juego no se anuncia
        llms = (ROOT / "docs/llms.txt").read_text(encoding="utf-8")
        self.assertTrue(llms.startswith("# Radio Micelio\n\n> Radio Micelio fusiona Grunge, Funk y Jazz"))   # texto de la banda
        self.assertIn("## [Conciertos](", llms)
        self.assertIn("Sala Vesta", llms)
        self.assertIn("La contraseña la tendrás si compras el cómic.", llms)

    def test_sitemap_con_fechas_reales(self):
        import re
        xml = (ROOT / "docs/sitemap.xml").read_text(encoding="utf-8")
        self.assertIn("https://www.radiomicelio.es/banda/conciertos/", xml)
        huellas = json.loads((ROOT / "sitemap_huellas.json").read_text(encoding="utf-8"))
        self.assertEqual(set(re.findall(r"<loc>([^<]+)</loc>", xml)), set(huellas))
