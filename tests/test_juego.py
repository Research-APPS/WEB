"""CAR(A)VAN: ruta oculta, clave y mapas bien formados."""

import json
import re
import subprocess
import unittest
from pathlib import Path

from juego_pages import ARCHIVOS, CLAVE, RUTA, SRC, huella

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


def datos():
    """Lee datos.js con node (es JS, no JSON)."""
    js = (SRC / "datos.js").read_text(encoding="utf-8")
    out = subprocess.run(
        ["node", "-e", "global.window={};" + js + ";process.stdout.write(JSON.stringify(window.CARAVAN))"],
        capture_output=True, text=True, check=True,
    )
    return json.loads(out.stdout)


class JuegoPublicadoTests(unittest.TestCase):
    def test_copiado_con_clave(self):
        html = (DOCS / RUTA / "index.html").read_text(encoding="utf-8")
        self.assertIn(huella(CLAVE), html)
        self.assertNotIn("__CLAVE_SHA256__", html)
        self.assertNotIn(f'"{CLAVE}"', html)
        for nombre in ARCHIVOS:
            self.assertTrue((DOCS / RUTA / nombre).exists(), nombre)
            if nombre != "index.html":
                self.assertRegex(html, rf'"{re.escape(nombre)}\?v=[0-9a-f]{{10}}"')

    def test_oculto(self):
        html = (DOCS / RUTA / "index.html").read_text(encoding="utf-8")
        self.assertIn('name="robots" content="noindex, nofollow"', html)
        self.assertNotIn('rel="canonical"', html)
        self.assertNotIn(RUTA, (DOCS / "sitemap.xml").read_text(encoding="utf-8"))
        self.assertNotIn(RUTA, (DOCS / "robots.txt").read_text(encoding="utf-8"))
        for pagina in DOCS.rglob("*.html"):
            if pagina.parent != DOCS / RUTA:
                self.assertNotIn(RUTA, pagina.read_text(encoding="utf-8"), pagina)


class JuegoDatosTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = datos()

    def test_mapas_rectangulares_y_tiles_conocidos(self):
        for mid, m in self.d["mapas"].items():
            ancho = len(m["filas"][0])
            for y, fila in enumerate(m["filas"]):
                self.assertEqual(len(fila), ancho, f"{mid} fila {y}")
                for ch in fila:
                    self.assertIn(ch, self.d["tiles"], f"{mid} fila {y}: {ch!r}")

    def test_posiciones_validas(self):
        d = self.d

        def tile(mid, x, y):
            return d["mapas"][mid]["filas"][y][x]

        i = d["inicio"]
        self.assertIn(tile(i["mapa"], i["x"], i["y"]), d["pasable"])
        f = d["furgo"]
        self.assertIn(tile(f["mapa"], f["x"], f["y"]), d["furgoPasable"])
        for mid, m in d["mapas"].items():
            for n in m.get("npcs", []):
                self.assertIn(tile(mid, n["x"], n["y"]), d["pasable"], n["id"])
                self.assertTrue(n["dialogos"], n["id"])
            for c in m.get("carteles", []):
                self.assertNotIn(tile(mid, c["x"], c["y"]), d["pasable"], c["texto"])
            for p in m.get("puertas", []):
                self.assertNotIn(tile(mid, p["x"], p["y"]), d["pasable"])
                self.assertIn(tile(p["a"], p["ax"], p["ay"]), d["pasable"], p)

    def test_nombre_por_defecto(self):
        self.assertIn("Tocarlos el Niño Rave", self.d["nombres"])


if __name__ == "__main__":
    unittest.main()
