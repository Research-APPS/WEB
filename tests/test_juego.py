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
        f = d["furgoInicio"]
        self.assertIn(tile(f["mapa"], int(f["x"] // 16), int(f["y"] // 16)), d["furgo"])
        for mid, m in d["mapas"].items():
            for n in m.get("npcs", []):
                self.assertIn(tile(mid, n["x"], n["y"]), d["pasable"], n["id"])
                self.assertTrue(n["dialogos"], n["id"])
            for c in m.get("carteles", []):
                self.assertNotIn(tile(mid, c["x"], c["y"]), d["pasable"], c["texto"])
                if c.get("terminal"):
                    self.assertIn(c["terminal"], d["red"])
            for o in m.get("objetos", []):
                self.assertIn(tile(mid, o["x"], o["y"]), d["pasable"], o["id"])
            for cambio in m.get("cambios", []):
                self.assertIn(cambio["ch"], d["tiles"])
            for p in m.get("puertas", []):
                self.assertNotIn(tile(mid, p["x"], p["y"]), d["pasable"])
                self.assertIn(tile(p["a"], p["ax"], p["ay"]), d["pasable"], p)

    def test_salidas_casan_en_los_dos_mapas(self):
        opuesto = {"arriba": "abajo", "abajo": "arriba", "izquierda": "derecha", "derecha": "izquierda"}
        for mid, m in self.d["mapas"].items():
            ancho, alto = len(m["filas"][0]), len(m["filas"])
            cambios = {(c["x"], c["y"]): c["ch"] for c in m.get("cambios", [])}   # p. ej. barreras que se abren
            for s in m.get("salidas", []):
                for pos in range(s["desde"], s["hasta"] + 1):
                    x, y = {"arriba": (pos, 0), "abajo": (pos, alto - 1),
                            "izquierda": (0, pos), "derecha": (ancho - 1, pos)}[s["lado"]]
                    self.assertIn(cambios.get((x, y), m["filas"][y][x]), self.d["furgo"], f"{mid} {s}")
                if not s.get("a"):
                    self.assertTrue(s.get("texto"))
                    continue
                vuelta = [v for v in self.d["mapas"][s["a"]].get("salidas", []) if v.get("a") == mid]
                self.assertTrue(vuelta, f"{s['a']} no tiene salida de vuelta a {mid}")
                self.assertEqual(vuelta[0]["lado"], opuesto[s["lado"]])
                self.assertEqual((vuelta[0]["desde"], vuelta[0]["hasta"]), (s["desde"], s["hasta"]))

    def test_mision_del_contrato_se_puede_completar(self):
        """Los flags que piden los diálogos se pueden ganar en algún sitio."""
        ganables, pedidos = set(), set()
        for m in self.d["mapas"].values():
            for fuente in [*(m.get("carteles") or []), *(m.get("objetos") or [])]:
                ganables.update(filter(None, (fuente.get("hace") or "").split(",")))
            for n in m.get("npcs", []):
                for dlg in n["dialogos"]:
                    ganables.update(filter(None, (dlg.get("hace") or "").split(",")))
                    pedidos.update(c.lstrip("!") for c in (dlg.get("si") or "").split(",") if c)
        for host in self.d["red"].values():
            for chat in (host.get("chat") or {}).values():
                ganables.update(filter(None, chat.get("hace", "").split(",")))
        self.assertLessEqual(pedidos, ganables)
        self.assertLessEqual({"oferta", "curso", "tarjeta", "recomendacion", "contrato", "sismico"}, ganables)

    def test_clave_ssh_se_puede_encontrar(self):
        red = self.d["red"]
        imt = red["imt-torre.musitoxic.net"]
        local = "\n".join(red["dip-pc07"]["fs"].values())
        self.assertIn(imt["clave"], local)
        self.assertIn(imt["usuario"], local)

    def test_nombre_por_defecto(self):
        self.assertIn("Tocarlos el Niño Rave", self.d["nombres"])



class InformaticaTests(unittest.TestCase):
    def test_relaciones_resuelven(self):
        from informatica_data import GROUPS, TERMS, terms_by_id
        ids = terms_by_id()
        grupos = {g for g, _ in GROUPS}
        for t in TERMS:
            self.assertIn(t["group"], grupos)
            self.assertTrue(t["definition"])
            if t.get("broader"):
                self.assertIn(t["broader"], ids, t["id"])
            for r in t.get("related", []):
                self.assertIn(r, ids, t["id"])

    def test_terminal_enlaza_a_terminos_que_existen(self):
        from informatica_data import terms_by_id
        js = (SRC / "terminal.js").read_text(encoding="utf-8")
        bloque = js.split("const TERMINOS = {", 1)[1].split("};", 1)[0]
        enlazados = set(re.findall(r":\s*'([a-z-]+)'", bloque)) | set(re.findall(r"enlazar\('([a-z-]+)'\)", js))
        self.assertTrue(enlazados)
        self.assertLessEqual(enlazados, set(terms_by_id()))

    def test_pagina_y_jsonld(self):
        from informatica_data import TERMS
        html = (DOCS / "tecnologia" / "informatica" / "index.html").read_text(encoding="utf-8")
        for t in TERMS:
            self.assertIn(f'id="{t["id"]}"', html)
        doc = json.loads((DOCS / "tecnologia" / "informatica" / "ontology.jsonld").read_text(encoding="utf-8"))
        conceptos = [n for n in doc["@graph"] if "skos:Concept" in n["@type"]]
        self.assertEqual(len(conceptos), len(TERMS))
        self.assertIn('href="/tecnologia/informatica/"', (DOCS / "tecnologia" / "index.html").read_text(encoding="utf-8"))
        self.assertNotIn(RUTA, html)


if __name__ == "__main__":
    unittest.main()
