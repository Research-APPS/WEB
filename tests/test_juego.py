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


# Escenas que existen (cada una en su archivo) y flags que da el propio motor, no los datos.
ESCENAS = {"aventura", "pelea", "ajedrez", "despiece"}
MOTOR = {"multa", "detenido", "hidrogeno", "tirachinas", "conducido"}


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

    def test_partida_guardada(self):
        html = (DOCS / RUTA / "index.html").read_text(encoding="utf-8")
        js = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn('id="reiniciar"', html)
        self.assertIn("const PARTIDA = 'caravan-partida-v1'", js)
        self.assertIn("navigator.storage.persist()", js)

    def test_musica(self):
        """Cada tema que piden los datos existe, se publica y tiene notas en los cuatro canales."""
        html = (DOCS / RUTA / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("__MUSICA_V__", html)
        m = datos()["musica"]
        temas = {m["interior"], m["furgo"], m["bici"], m["pelea"], *m["mapas"].values(), *m["escenas"].values()}
        for tema in temas:
            ruta = DOCS / RUTA / "musica" / f"{tema}.json"
            self.assertTrue(ruta.exists(), tema)
            j = json.loads(ruta.read_text(encoding="utf-8"))
            self.assertGreater(j["dur"], 10000, tema)
            for canal in ("p1", "p2", "w", "n"):
                self.assertTrue(j[canal], f"{tema} {canal}")
        for mid in m["mapas"]:
            self.assertIn(mid, datos()["mapas"])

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
                if p.get("a"):
                    self.assertIn(tile(p["a"], p["ax"], p["ay"]), d["pasable"], p)
                elif p.get("escena"):
                    self.assertIn(p["escena"], d["escenas"], p)
                else:
                    self.assertTrue(p.get("texto"), p)
            for n in m.get("npcs", []):
                if n.get("escena"):
                    self.assertIn(n["escena"], d["escenas"], n["id"])
                for dlg in n["dialogos"]:
                    if dlg.get("escena"):
                        self.assertIn(dlg["escena"], ESCENAS, n["id"])
                for x, y in (n.get("vigila") or {}).get("ruta", []):
                    self.assertIn(tile(mid, x, y), d["pasable"], f"{n['id']} ruta {x},{y}")
            if m.get("charcos"):
                self.assertTrue(any("r" in fila for fila in m["filas"]), mid)

    def test_sitios_fijos_del_motor(self):
        """Donde el motor deja al jugador al multarle, detenerle o escapar."""
        d = self.d
        for mid, x, y in [("inventrolla", 20, 15), ("carcel", 3, 3), ("centro", 30, 19)]:
            self.assertIn(d["mapas"][mid]["filas"][y][x], d["pasable"], mid)
        js = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("a: 'inventrolla', destino: { x: 20, y: 15", js)
        self.assertIn("a: 'carcel', destino: { x: 3, y: 3", js)
        self.assertIn("a: 'centro', destino: { x: 30, y: 19", js)

    def test_escenas_bien_formadas(self):
        for eid, e in self.d["escenas"].items():
            for t in e["temas"].values():
                self.assertTrue(t["respuestas"], eid)
                for r in t["respuestas"]:
                    self.assertTrue(r["lineas"], eid)
                    if r.get("escena"):
                        self.assertIn(r["escena"], ESCENAS)
                    for tema in filter(None, (r.get("aprende") or "").split(",")):
                        self.assertIn(tema, e["temas"], eid)
            for tema in e["inicial"]:
                self.assertIn(tema, e["temas"], eid)
            for h in e["hotspots"]:
                x, y, w, alto = h["rect"]
                self.assertTrue(0 <= x and x + w <= 240 and 0 <= y and y + alto <= 176, h["id"])
                self.assertTrue(h.get("salir") or h["acciones"], h["id"])

    def test_despiece_tiene_solucion_y_pistas(self):
        js = (SRC / "aventura.js").read_text(encoding="utf-8")
        bloque = js.split("const HUECOS = {", 1)[1].split("};", 1)[0]
        huecos = set(re.findall(r"^\s+([a-z]+): \{", bloque, re.M))
        self.assertEqual(huecos, {"techo", "motor", "asientos", "maletero", "suelo"})
        for pieza in self.d["despiece"]["piezas"]:
            self.assertIn(pieza["correcta"], huecos)
            self.assertEqual(set(pieza["mal"]) | {pieza["correcta"]}, huecos, pieza["id"])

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

    def test_todo_lo_que_se_pide_se_puede_conseguir(self):
        """Cada flag que pide una condición se gana en algún sitio (datos o motor)."""
        ganables, pedidos = set(MOTOR), set()

        def gana(o):
            for campo in ("hace", "gana"):
                ganables.update(filter(None, (o.get(campo) or "").split(",")))
            ganables.update(f"tema:{t}" for t in filter(None, (o.get("aprende") or "").split(",")))

        def pide(cond):
            pedidos.update(c.lstrip("!") for c in (cond or "").split(",") if c)

        for m in self.d["mapas"].values():
            for fuente in [*(m.get("carteles") or []), *(m.get("objetos") or []), *(m.get("puertas") or []), *(m.get("cambios") or [])]:
                gana(fuente); pide(fuente.get("si"))
            if m.get("charcos"):
                gana(m["charcos"])
            for n in m.get("npcs", []):
                for dlg in n["dialogos"]:
                    gana(dlg); pide(dlg.get("si"))
        for e in self.d["escenas"].values():
            pide((e.get("personaje") or {}).get("ausenteSi"))
            for lista in (e.get("alEntrar") or [], e.get("alSalir") or [], *(h.get("acciones", []) for h in e["hotspots"])):
                for o in lista:
                    gana(o); pide(o.get("si"))
            for t in e["temas"].values():
                pide(t.get("si"))
                for r in t["respuestas"]:
                    gana(r); pide(r.get("si"))
        for o in self.d["objetivos"]:
            pide(o.get("si"))
        for host in self.d["red"].values():
            for chat in (host.get("chat") or {}).values():
                gana(chat)
        self.assertLessEqual(pedidos, ganables, pedidos - ganables)
        self.assertLessEqual({"oferta", "curso", "tarjeta", "recomendacion", "contrato", "sismico",
                              "tarea1_hecha", "cafe", "llave_lab", "modulo_h2", "bici", "fuga"}, ganables)
        self.assertNotIn("si", self.d["objetivos"][-1])

    def test_ajedrez_movimientos_legales(self):
        """perft: número exacto de partidas posibles desde posiciones de referencia."""
        js = (SRC / "ajedrez.js").read_text(encoding="utf-8")
        prueba = js + """
        const M = window.CaravanEscenas.ajedrez.motor;
        const perft = (s, d) => d ? M.legales(s).reduce((n, m) => n + perft(M.hacer(s, m), d - 1), 0) : 1;
        const fen = (f) => { const [pos, t, c] = f.split(' '); const b = [];
          for (const ch of pos.replaceAll('/', '')) /\\d/.test(ch) ? b.push(...'.'.repeat(+ch)) : b.push(ch);
          return { b, turno: t, enroque: { K: c.includes('K'), Q: c.includes('Q'), k: c.includes('k'), q: c.includes('q') }, ep: -1 }; };
        process.stdout.write(JSON.stringify([perft(M.nueva(), 3),
          perft(fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq'), 2),
          perft(fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w -'), 3)]));
        """
        out = subprocess.run(["node", "-e", "global.window={};" + prueba], capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(out.stdout), [8902, 2039, 2812])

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
