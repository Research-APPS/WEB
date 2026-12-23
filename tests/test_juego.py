"""CAR(A)VAN: ruta oculta, clave y mapas bien formados."""

import json
import re
import subprocess
import unittest
from pathlib import Path

from juego_pages import ARCHIVOS, ARCHIVOS_3D, CLAVE, COMIC, MUNDO_3D, RUTA, SRC, SRC_3D, huella, suenos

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
MOTOR = {"multa", "detenido", "hidrogeno", "tirachinas", "conducido", "lidar"}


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
        self.assertIn("CaravanPartida.CLAVE", js)
        self.assertIn("CLAVE = 'caravan-partida-v1'", (SRC / "nucleo" / "partida.js").read_text(encoding="utf-8"))
        self.assertIn("navigator.storage.persist()", js)

    def test_musica(self):
        """Cada tema que piden los datos existe, se publica y tiene notas en los cuatro canales."""
        html = (DOCS / RUTA / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("__MUSICA_V__", html)
        m = datos()["musica"]
        temas = {m["interior"], m["furgo"], m["bici"], m["pelea"], *m["mapas"].values(), *m["escenas"].values(),
                 *(e["id"] for e in m["radio"])}
        for tema in temas:
            ruta = DOCS / RUTA / "musica" / f"{tema}.json"
            self.assertTrue(ruta.exists(), tema)
            j = json.loads(ruta.read_text(encoding="utf-8"))
            self.assertGreater(j["dur"], 10000, tema)
            for canal in ("p1", "p2", "w"):
                self.assertTrue(j[canal], f"{tema} {canal}")
            self.assertIn("n", j)       # batería solo si la partitura la trae: no se inventa
        for mid in m["mapas"]:
            self.assertIn(mid, datos()["mapas"])

    def test_oculto(self):
        html = (DOCS / RUTA / "index.html").read_text(encoding="utf-8")
        self.assertIn('name="robots" content="noindex, nofollow"', html)
        self.assertNotIn('rel="canonical"', html)
        self.assertNotIn(RUTA, (DOCS / "sitemap.xml").read_text(encoding="utf-8"))
        self.assertNotIn(RUTA, (DOCS / "robots.txt").read_text(encoding="utf-8"))
        # Solo Lore enlaza al juego, avisando de que la contraseña viene con el cómic.
        lore = DOCS / "comic" / "index.html"
        self.assertIn(f'href="/{RUTA}/"', lore.read_text(encoding="utf-8"))
        self.assertIn("La contraseña la tendrás si compras el cómic.", lore.read_text(encoding="utf-8"))
        for pagina in DOCS.rglob("*.html"):
            if pagina.parent != DOCS / RUTA and pagina != lore:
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
        kits = [self.d["despiece"], *self.d["despiece"].get("kits", {}).values()]
        for kit in kits:
            for campo in ("modulo", "da", "aviso", "titulo", "final"):
                self.assertTrue(kit.get(campo), campo)
            for pieza in kit["piezas"]:
                self.assertIn(pieza["correcta"], huecos)
                self.assertEqual(set(pieza["mal"]) | {pieza["correcta"]}, huecos, pieza["id"])
        # cada módulo se puede conseguir: algún objeto de los mapas lo da
        dan = {o.get("hace") for m in self.d["mapas"].values() for o in m.get("objetos", [])}
        for kit in kits:
            self.assertIn(kit["modulo"], dan)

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
                if s["a"] == self.d["mundo"]["id"]:            # al mapa abierto de España: por un acceso de la ciudad
                    _, pueblo, lado = s.get("lugar", "").split(":")
                    ent = [e for e in self.d["mundo"]["entradas"] if e["pueblo"] == pueblo]
                    self.assertTrue(ent, s)
                    self.assertEqual(ent[0]["accesos"][lado]["a"], mid, s)   # se vuelve a entrar por el mismo lado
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
            for chats in (host.get("chat") or {}).values():
                for chat in chats if isinstance(chats, list) else [chats]:
                    gana(chat); pide(chat.get("si"))
            for prog in (host.get("programas") or {}).values():
                gana(prog)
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

    def test_programas_y_maquinas_silenciosas(self):
        """Cada programa está en el disco de su máquina, oculto o no, y su música existe."""
        musica = set((SRC / "musica").glob("*.json"))
        for host, m in self.d["red"].items():
            for ruta, prog in (m.get("programas") or {}).items():
                self.assertIn(ruta, m["fs"], f"{host} {ruta}")
                self.assertTrue(prog["lineas"])
                if prog.get("musica"):
                    self.assertIn(SRC / "musica" / f"{prog['musica']}.json", musica)
            for nombre in m.get("silenciosas") or {}:
                self.assertIn(nombre, m["fs"]["/etc/hosts"])
                self.assertNotIn(nombre, self.d["red"])
        torre = self.d["red"]["imt-torre.musitoxic.net"]
        self.assertIn("/srv/radio/.vaquero_atomico", torre["programas"])
        pista = "\n".join(l for c in torre["chat"]["sismico"] for l in c["lineas"])
        self.assertIn("/srv/radio", pista)

    def test_clave_ssh_se_puede_encontrar(self):
        red = self.d["red"]
        imt = red["imt-torre.musitoxic.net"]
        local = "\n".join(red["dip-pc07"]["fs"].values())
        self.assertIn(imt["clave"], local)
        self.assertIn(imt["usuario"], local)

    def test_nombre_por_defecto(self):
        self.assertIn("Tocarlos el Niño Rave", self.d["nombres"])


class MundoTests(unittest.TestCase):
    """El viaje por España: los datos de AIRAM están, se publican y casan con la configuración del juego."""

    @classmethod
    def setUpClass(cls):
        cls.d = datos()
        cls.cfg = cls.d["mundo"]
        cls.m = json.loads((SRC / cls.cfg["archivo"]).read_text(encoding="utf-8"))

    def test_publicado(self):
        html = (DOCS / RUTA / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("__MUNDO_V__", html)
        self.assertTrue((DOCS / RUTA / self.cfg["archivo"]).exists())

    def test_datos(self):
        self.assertIn("OpenStreetMap", self.m["fuentes"])
        refs = {c["ref"] for c in self.m["carreteras"]}
        self.assertIn("A-5", refs)
        for c in self.m["carreteras"]:
            self.assertEqual(len(c["p"]) % 2, 0)
            self.assertIn(c["tipo"], {"autovia", "autopista", "nacional"})

    def test_lugares_existen(self):
        pueblos = {p["nombre"] for p in self.m["pueblos"]}
        sitios = {s["id"] for s in self.m["sitios"]}
        for e in self.cfg["entradas"]:
            self.assertIn(e["pueblo"], pueblos)
            self.assertIn(e.get("hacia", e["pueblo"]), pueblos)
            # cuatro accesos (norte, sur, este, oeste): cada uno deja la furgo dentro del mapa, en un sitio por donde
            # se conduce y junto al borde de su lado
            self.assertEqual(set(e["accesos"]), {"norte", "sur", "este", "oeste"})
            for lado, acc in e["accesos"].items():
                filas = self.d["mapas"][acc["a"]]["filas"]
                ancho, alto = len(filas[0]) * 16, len(filas) * 16
                x, y = acc["furgo"]["x"], acc["furgo"]["y"]
                self.assertTrue(0 < x < ancho and 0 < y < alto, (lado, acc))
                self.assertIn(filas[int(y // 16)][int(x // 16)], self.d["furgo"], (lado, acc))
                borde = {"norte": y, "sur": alto - y, "oeste": x, "este": ancho - x}[lado]
                self.assertLess(borde, 32, (lado, acc))
                salida = [s for s in self.d["mapas"][acc["a"]]["salidas"] if s.get("lugar") == f"acceso:{e['pueblo']}:{lado}"]
                self.assertTrue(salida, f"{acc['a']} no tiene salida por el acceso {lado}")
        for z in self.cfg["restringidos"]:
            self.assertTrue(z.get("sitio") in sitios or z.get("pueblo") in pueblos, z["id"])

    def test_casillas_del_mundo(self):
        """Las casillas que monta viaje.js están en la leyenda; las que se conducen, en `furgo`."""
        js = (SRC / "viaje.js").read_text(encoding="utf-8")
        letras = re.search(r"const LETRA = '([^']+)'", js).group(1)
        for ch in letras:
            self.assertIn(ch, self.d["tiles"])
        for ch in "oanuy":
            self.assertIn(ch, self.d["furgo"])
        for ch in "HwIZ":
            self.assertNotIn(ch, self.d["furgo"])


class WTFTests(unittest.TestCase):
    """Campamentos de WTF en espacios de la Red Natura 2000: datos con su procedencia y casillas que el juego conoce."""

    @classmethod
    def setUpClass(cls):
        cls.d = datos()
        cls.m = json.loads((SRC / cls.d["mundo"]["archivo"]).read_text(encoding="utf-8"))

    def test_espacios_con_procedencia(self):
        self.assertIn("Wikidata", self.m["fuentes"])
        self.assertTrue(self.m["espacios"])
        ids = [e["id"] for e in self.m["espacios"]]
        self.assertEqual(len(ids), len(set(ids)))
        for e in self.m["espacios"]:
            self.assertRegex(e["codigo"], r"^ES[0-9A-Z]{7}$")
            self.assertRegex(e["wikidata"], r"^Q[0-9]+$")
            self.assertRegex(e["aparcamiento"]["osm"], r"^[nwr][0-9]+$")
            for m in e["minas"]:
                self.assertRegex(m["osm"], r"^[nwr][0-9]+$")
        self.assertTrue(any(e["minas"] for e in self.m["espacios"]), "al menos un campamento con minería cerca")

    def test_casillas_y_logo(self):
        for ch in "efjqp":
            self.assertIn(ch, self.d["tiles"])
            self.assertNotIn(ch, self.d["furgo"])
        self.assertIn("e", self.d["pasable"])
        self.assertIn("f", self.d["pasable"])
        logo = self.d["logos"]["wtf"]
        self.assertEqual({len(f) for f in logo["filas"]}, {32})
        self.assertEqual(len(logo["filas"]), 32)
        usados = set("".join(logo["filas"])) - {"."}
        self.assertLessEqual(usados, set(logo["paleta"]))


class CarreterasTests(unittest.TestCase):
    """Carriles por sentido (OSM lanes/oneway), gasolineras junto a las vías y sitios por descubrir con su procedencia."""

    @classmethod
    def setUpClass(cls):
        cls.d = datos()
        cls.m = json.loads((SRC / cls.d["mundo"]["archivo"]).read_text(encoding="utf-8"))

    def test_carriles(self):
        hay3 = False
        for c in self.m["carreteras"]:
            puntos = len(c["p"]) // 2
            self.assertTrue(c["carriles"], c["ref"])
            previo = -1
            for i, n in c["carriles"]:
                self.assertGreater(i, previo)
                self.assertLess(i, max(1, puntos - 1))
                self.assertIn(n, {1, 2, 3, 4})
                previo = i
                hay3 |= c["tipo"] != "nacional" and n >= 3
        self.assertTrue(hay3, "alguna autovía con 3 carriles o más (cerca de Madrid)")
        self.assertIn("lanes", self.m["fuentes"])

    def test_gasolineras(self):
        self.assertGreater(len(self.m["gasolineras"]), 50)
        for g in self.m["gasolineras"]:
            self.assertRegex(g["osm"], r"^[nwr][0-9]+$")
            self.assertIsInstance(g["x"], int)

    def test_lugares(self):
        tipos = {l["tipo"] for l in self.m["lugares"]}
        self.assertLessEqual(tipos, {"poligono", "parque", "mina", "bar", "basscolgado", "sierralab"})
        self.assertLessEqual({"poligono", "parque", "mina", "basscolgado", "sierralab"}, tipos)
        ids = [l["id"] for l in self.m["lugares"]]
        self.assertEqual(len(ids), len(set(ids)))
        for l in self.m["lugares"]:
            self.assertTrue(l["osm"], l["id"])
            # solo los dos sitios del guion llevan la marca de ficción
            self.assertEqual(bool(l.get("ficcion")), l["tipo"] in {"basscolgado", "sierralab"}, l["id"])

    def test_campo_gbif(self):
        """Aves, árboles e indicadores de agua limpia de cada espacio: registros de GBIF con su fecha de consulta."""
        self.assertIn("GBIF", self.m["fuentes"])
        for e in self.m["espacios"]:
            c = e["campo"]
            self.assertRegex(c["consulta"], r"^\d{4}-\d{2}-\d{2}$")
            self.assertGreater(c["radio_km"], 0)
            for grupo in ("aves", "arboles", "agua"):
                g = c[grupo]
                self.assertGreaterEqual(g["especies"], len(g["top"]), (e["id"], grupo))
                for t in g["top"]:
                    self.assertTrue(t["cientifico"])
                    self.assertIsInstance(t["gbif"], int)
                    self.assertIsInstance(t["comunes"], list)
            self.assertGreater(c["aves"]["especies"], 0, e["id"])
        viaje = (SRC / "viaje.js").read_text(encoding="utf-8")
        # el estado oficial del agua no se inventa: queda pendiente
        self.assertIn("pendiente de cargar", viaje)

    def test_iconos_y_clases(self):
        """Cada tipo de sitio tiene icono y nombre en viaje.js (el mapa del menú los usa)."""
        js = (SRC / "viaje.js").read_text(encoding="utf-8")
        for tipo in ["poligono", "parque", "mina", "bar", "natura", "inventrolla", "basscolgado", "sierralab"]:
            self.assertRegex(js, rf"\n    {tipo}: \[")
            self.assertRegex(js, rf"[ {{]{tipo}: '")


    def test_red_de_carreteras_para_el_destino(self):
        """El destino del mapa sigue las carreteras: se cruzan (o se tocan a menos de 560 m) y los finales de vía se
        unen a otra a menos de 3 km. Así casi toda la red queda unida y las capitales tienen carretera al lado.
        Es el mismo grafo que monta viaje.js → grafo(), en metros."""
        import math
        from collections import Counter
        xs, ys, via, par, segs, extremos = [], [], [], [], [], []

        def raiz(a):
            while par[a] != a:
                par[a] = par[par[a]]
                a = par[a]
            return a

        def unir(a, b):
            par[raiz(a)] = raiz(b)

        for ci, c in enumerate(self.m["carreteras"]):
            x = y = 0
            ant = -1
            for i in range(0, len(c["p"]), 2):
                x += c["p"][i]; y += c["p"][i + 1]
                xs.append(x * 10.0); ys.append(y * 10.0); via.append(ci); par.append(len(par))
                n = len(xs) - 1
                if ant >= 0:
                    unir(ant, n); segs.append((ant, n))
                else:
                    extremos.append(n)
                ant = n
            extremos.append(ant)
        TOCA, PUENTE = 560.0, 3000.0

        def cerca(n, a, b):
            dx, dy = xs[b] - xs[a], ys[b] - ys[a]
            l2 = dx * dx + dy * dy or 1
            t = max(0, min(1, ((xs[n] - xs[a]) * dx + (ys[n] - ys[a]) * dy) / l2))
            return math.hypot(xs[a] + dx * t - xs[n], ys[a] + dy * t - ys[n])

        celdas = {}
        for k, (a, b) in enumerate(segs):
            for cx in range(int((min(xs[a], xs[b]) - TOCA) // 3000), int((max(xs[a], xs[b]) + TOCA) // 3000) + 1):
                for cy in range(int((min(ys[a], ys[b]) - TOCA) // 3000), int((max(ys[a], ys[b]) + TOCA) // 3000) + 1):
                    celdas.setdefault((cx, cy), []).append(k)
        for lista in celdas.values():
            for i in range(len(lista)):
                for j in range(i + 1, len(lista)):
                    (a1, a2), (b1, b2) = segs[lista[i]], segs[lista[j]]
                    if via[a1] == via[b1] or raiz(a1) == raiz(b1):
                        continue
                    d1x, d1y, d2x, d2y = xs[a2] - xs[a1], ys[a2] - ys[a1], xs[b2] - xs[b1], ys[b2] - ys[b1]
                    den = d1x * d2y - d1y * d2x
                    corta = False
                    if abs(den) > 1e-9:
                        t = ((xs[b1] - xs[a1]) * d2y - (ys[b1] - ys[a1]) * d2x) / den
                        u = ((xs[b1] - xs[a1]) * d1y - (ys[b1] - ys[a1]) * d1x) / den
                        corta = 0 <= t <= 1 and 0 <= u <= 1
                    if corta or any(cerca(n, o1, o2) < TOCA for n, o1, o2 in ((a1, b1, b2), (a2, b1, b2), (b1, a1, a2), (b2, a1, a2))):
                        unir(a1, b1)
        celN = {}
        for i in range(len(xs)):
            celN.setdefault((int(xs[i] // PUENTE), int(ys[i] // PUENTE)), []).append(i)
        for e in extremos:
            cx, cy = int(xs[e] // PUENTE), int(ys[e] // PUENTE)
            cand = [(math.hypot(xs[j] - xs[e], ys[j] - ys[e]), j) for dx in (-1, 0, 1) for dy in (-1, 0, 1)
                    for j in celN.get((cx + dx, cy + dy), []) if via[j] != via[e]]
            cand = [q for q in cand if q[0] < PUENTE]
            if cand:
                unir(e, min(cand)[1])
        grande, n = Counter(raiz(i) for i in range(len(xs))).most_common(1)[0]
        self.assertGreater(n / len(xs), 0.9, "la red principal tiene casi todos los vértices")
        red = [i for i in range(len(xs)) if raiz(i) == grande]
        for nombre in ("Badajoz", "Mérida", "Cáceres", "Toledo", "Madrid", "Ciudad Real"):
            p = next(q for q in self.m["pueblos"] if q["nombre"] == nombre)
            d = min(math.hypot(xs[i] - p["x"], ys[i] - p["y"]) for i in red)
            self.assertLess(d, 5000, nombre)   # Mérida: las autovías la rodean a 3,5 km; se llega por su glorieta

    def test_destino_marcas_y_boton_de_mapa(self):
        """El mapa (M o 🗺) navega por categorías y fija un destino; el minimapa lo sigue y la partida lo guarda."""
        js = (SRC / "viaje.js").read_text(encoding="utf-8")
        for f in ("function grafo()", "function calcularRuta()", "function rutaDesde(", "function marcar(", "destino: M.destino"):
            self.assertIn(f, js)
        pant = (SRC / "pantallas.js").read_text(encoding="utf-8")
        for cat in ("misiones", "marcas", "ciudades", "wtf", "inventrolla", "imt", "gasolineras"):
            self.assertIn(f"id: '{cat}'", pant)
        html = (SRC / "index.html").read_text(encoding="utf-8")
        for id_ in ("minimapa-destino", "minimapa-abrir", "mapa-boton"):
            self.assertIn(f'id="{id_}"', html)
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("'mapa-boton', 'minimapa-abrir'", motor)

class EcoSimTests(unittest.TestCase):
    """El mundo vivo (ecosim.js): ciclos, consecuencias de cada facción, indicadores independientes y persistencia."""

    X, Y = 45000, 45000                               # una región cualquiera (metros)

    def correr(self, codigo):
        js = (SRC / "ecosim.js").read_text(encoding="utf-8")
        pre = "global.window={};" + js + ";const E=window.CaravanEco;E.cargar(null);const X=45000,Y=45000;"
        out = subprocess.run(["node", "-e", pre + codigo], capture_output=True, text=True, check=True)
        return json.loads(out.stdout)

    def ciclos(self, n, cada="", cada_n=1):
        """Código JS: pasa n ciclos y, cada `cada_n`, ejecuta `cada` (antes del ciclo)."""
        return (f"E.region(X,Y);E.avanzar(0);let t=0;for(let i=0;i<{n};i++){{if(i%{cada_n}===0){{{cada}}}"
                "t+=E.CICLO;E.avanzar(t);}")

    def test_ciclos_periodicos(self):
        r = self.correr("E.region(X,Y);const a=E.avanzar(0),b=E.avanzar(E.CICLO-1),c=E.avanzar(E.CICLO*3);"
                        "process.stdout.write(JSON.stringify([a,b,c,E.estado.ciclos]))")
        self.assertEqual(r, [0, 0, 3, 3])          # nada cambia al instante: solo por ciclos de juego

    def test_sin_presion_se_mantiene(self):
        r = self.correr("const r0=E.resumen(X,Y);" + self.ciclos(120) +
                        "const r=E.resumen(X,Y);process.stdout.write(JSON.stringify([r0,r]))")
        self.assertEqual(r[0]["riqueza"], r[1]["riqueza"])
        self.assertLess(abs(r[1]["abundancia"] - r[0]["abundancia"]) / r[0]["abundancia"], 0.1)
        self.assertAlmostEqual(r[0]["contaminacion"], r[1]["contaminacion"], places=2)

    def test_inventrolla_degrada_el_territorio(self):
        r = self.correr("const r0=E.resumen(X,Y);" + self.ciclos(120, "E.turnoInventRolla(X,Y);", 4) +
                        "process.stdout.write(JSON.stringify([r0,E.resumen(X,Y),E.totales()]))")
        r0, r1, t = r
        self.assertGreater(r1["contaminacion"], r0["contaminacion"] + 0.3)
        self.assertGreater(r1["residuos"], r0["residuos"] + 0.3)
        self.assertLess(r1["habitat"], r0["habitat"] - 0.3)
        self.assertLess(r1["abundancia"], r0["abundancia"] / 3)
        for e0, e1 in zip(r0["especies"], r1["especies"]):
            self.assertLess(e1["exito"], e0["exito"], e1["id"])           # menos éxito reproductivo
        self.assertGreater(t["rep"]["inventrolla"], 0)
        self.assertEqual(t["rep"]["wtf"], 0)
        self.assertLess(t["eje"], 0)                                       # hacia emprendedor

    def test_desaparicion_local_y_wtf_no_la_deshace(self):
        """Con mucha industria las especies sensibles desaparecen; WTF recupera las que quedan, no las perdidas."""
        r = self.correr(self.ciclos(400, "E.turnoInventRolla(X,Y);", 1) +
                        "const r1=E.resumen(X,Y);for(let i=0;i<300;i++){if(i%2===0)E.voluntariadoWTF(X,Y);t+=E.CICLO;E.avanzar(t);}"
                        "process.stdout.write(JSON.stringify([r1,E.resumen(X,Y)]))")
        r1, r2 = r
        self.assertTrue(r1["extintas"], "con 400 ciclos de industria algo tiene que desaparecer")
        self.assertEqual(set(r2["extintas"]) & set(r1["extintas"]), set(r1["extintas"]))
        self.assertLessEqual(r2["riqueza"], r1["riqueza"])                # riqueza: no sube sola
        self.assertGreater(r2["habitat"], r1["habitat"])
        for id_ in r1["extintas"]:
            self.assertEqual([e["N"] for e in r2["especies"] if e["id"] == id_], [0])

    def test_wtf_sube_la_abundancia_no_la_riqueza(self):
        r = self.correr("const r0=E.resumen(X,Y);" + self.ciclos(120, "E.voluntariadoWTF(X,Y);", 4) +
                        "process.stdout.write(JSON.stringify([r0,E.resumen(X,Y)]))")
        r0, r1 = r
        self.assertGreater(r1["abundancia"], r0["abundancia"] * 1.2)
        self.assertEqual(r1["riqueza"], r0["riqueza"])
        self.assertLess(r1["residuos"], r0["residuos"])

    def test_indicadores_independientes(self):
        """Rescatar o reciclar no toca la contaminación al momento ni la reputación con InventRolla; un turno no
        toca la de WTF. La huella de carbono ni siquiera vive aquí (motor.js)."""
        r = self.correr("const r0=E.resumen(X,Y);E.cargarAnimal({tipo:'erizo',region:E.claveDe(X,Y)});E.entregarAnimales(X,Y);"
                        "const r1=E.resumen(X,Y),t1=E.totales();E.turnoInventRolla(X,Y);const t2=E.totales();"
                        "process.stdout.write(JSON.stringify([r0,r1,t1,t2,Object.keys(E.estado).includes('huella')]))")
        r0, r1, t1, t2, huella = r
        self.assertEqual(r0["contaminacion"], r1["contaminacion"])
        self.assertEqual(t1["rep"]["inventrolla"], 0)
        self.assertGreater(t1["rep"]["wtf"], 0)
        self.assertGreater(t1["eje"], 0)
        self.assertEqual(t2["rep"]["wtf"], t1["rep"]["wtf"])              # WTF recuerda lo que hiciste
        self.assertFalse(huella)

    def test_residuos_y_capacidades(self):
        r = self.correr("const a=[];for(let i=0;i<E.CAPACIDAD_RESIDUOS+2;i++)a.push(!!E.recogerResiduo(X,Y,'vidrio',true).lleno);"
                        "const ent=E.entregarResiduos(X,Y);const an=[1,2,3].map(()=>E.cargarAnimal({tipo:'conejo'}));"
                        "E.equipar('transportin');const an2=E.cargarAnimal({tipo:'liebre'});"
                        "process.stdout.write(JSON.stringify([a,ent.n,ent.filas,an,an2,E.totalResiduos()]))")
        llenos, n, filas, an, an2, quedan = r
        self.assertEqual(llenos.count(True), 2)
        self.assertEqual(n, 24)
        self.assertEqual(filas[0]["id"], "vidrio")
        self.assertEqual(an, [True, True, False])                        # transportín de serie: 2
        self.assertTrue(an2)                                              # ampliado: 4
        self.assertEqual(quedan, 0)
        tipos = self.correr("process.stdout.write(JSON.stringify(E.RESIDUOS.map(r=>r.id)))")
        self.assertEqual(tipos, ["plastico", "vidrio", "metal", "papel", "electronico", "industrial"])

    def test_rehabilitacion_y_aviso(self):
        r = self.correr("E.region(X,Y);E.avanzar(0);E.cargarAnimal({tipo:'erizo',region:E.claveDe(X,Y)});E.entregarAnimales(X,Y);"
                        "const N0=E.region(X,Y).pob.erizo;const av=[];let t=0;for(let i=0;i<7;i++){t+=E.CICLO;E.avanzar(t);av.push(...E.rehabilitar().map(a=>a.a.estado));}"
                        "process.stdout.write(JSON.stringify([av,E.estado.cuenta.liberados]))")
        self.assertEqual(r[0], ["recuperado", "reintroducido"])
        self.assertEqual(r[1], 1)

    def test_aviso_a_wtf_no_toca_el_transportin(self):
        r = self.correr("E.cargarAnimal({tipo:'conejo'});E.cargarAnimal({tipo:'erizo'});E.avisarWTF({tipo:'lince'},X,Y);"
                        "process.stdout.write(JSON.stringify([E.estado.carga.animales.length,E.estado.rehab.map(a=>a.tipo)]))")
        self.assertEqual(r, [2, ["lince"]])

    def test_persistencia(self):
        r = self.correr(self.ciclos(30, "E.turnoInventRolla(X,Y);E.recogerResiduo(X,Y,'metal',true);", 5) +
                        "E.cargarAnimal({tipo:'zorro',region:E.claveDe(X,Y)});const g=JSON.stringify(E.guardar());"
                        "const a=JSON.stringify([E.resumen(X,Y).abundancia,E.totales(),E.estado.carga]);"
                        "E.cargar(null);E.cargar(JSON.parse(g));"
                        "const b=JSON.stringify([E.resumen(X,Y).abundancia,E.totales(),E.estado.carga]);"
                        "process.stdout.write(JSON.stringify([a,b,g.length]))")
        a, b, tam = r
        self.assertEqual(json.loads(a)[1:], json.loads(b)[1:])
        self.assertLess(abs(json.loads(a)[0] - json.loads(b)[0]), 3)       # poblaciones guardadas a décimas
        self.assertLess(tam, 4000)

    def test_especies_con_nombre_cientifico(self):
        esp = self.correr("process.stdout.write(JSON.stringify(E.ESPECIES))")
        nombres = {e["id"]: e["cientifico"] for e in esp}
        self.assertEqual(nombres["lince"], "Lynx pardinus")
        self.assertEqual(nombres["conejo"], "Oryctolagus cuniculus")
        for e in esp:
            self.assertRegex(e["cientifico"], r"^[A-Z][a-z]+ [a-z]+$", e["id"])
        self.assertTrue([e for e in esp if e.get("protegida")])


class INABATests(unittest.TestCase):
    """El carcelero y los agentes del INABA: arlequines, cada uno con su paleta fija."""

    @classmethod
    def setUpClass(cls):
        cls.d = datos()

    def test_carcelero_es_arlequin(self):
        rufo = next(n for n in self.d["mapas"]["carcel"]["npcs"] if n["id"] == "rufo")
        escena = self.d["escenas"]["guardia"]["personaje"]
        for a in (rufo["aspecto"], escena["aspecto"]):
            self.assertTrue(a.get("arlequin") and a.get("bufon") and a.get("chip"), a)
        self.assertEqual(rufo["aspecto"]["arlequin"], escena["aspecto"]["arlequin"])   # sprite y retrato, iguales
        self.assertNotIn("gorra", escena["aspecto"])

    def test_paletas_fijas_y_distintas(self):
        agentes = self.d["agentesINABA"]
        self.assertGreaterEqual(len(agentes), 4)
        paletas = [tuple(a["rombos"]) for a in agentes]
        self.assertEqual(len(set(paletas)), len(paletas))
        for a in agentes:
            for col in a["rombos"]:
                self.assertRegex(col, r"^#[0-9a-f]{6}$")

    def test_sin_colores_al_azar(self):
        """El chip del cuello solo cambia de brillo (azul), no de color; el dibujo de personas no usa azar."""
        js = (SRC / "motor.js").read_text(encoding="utf-8")
        persona = js[js.index("function dibujarPersona"):js.index("function dibujarConejo")]
        self.assertNotIn("Math.random", persona)
        self.assertNotIn("#e53935", persona)

    def test_detencion_con_paliza_una_sola_vez(self):
        js = (SRC / "motor.js").read_text(encoding="utf-8")
        det = js[js.index("function detenerINABA"):js.index("const PALIZA")]
        self.assertIn("if (detencion || flags.has('detenido')", det)     # no se dispara dos veces
        self.assertIn("'carcel'", js[js.index("function actualizarDetencion"):js.index("function dibujarDetencion")])


class CentroWTFTests(unittest.TestCase):
    """Campamento de WTF: hospital de fauna, reciclaje, recepción y taller junto al aparcamiento."""

    def test_instalaciones(self):
        d = datos()
        for ch in "Uxb1":
            self.assertIn(ch, d["tiles"])
            self.assertNotIn(ch, d["pasable"])
        js = (SRC / "viaje.js").read_text(encoding="utf-8")
        for que in ("hospital", "reciclaje", "recepcion", "taller"):
            self.assertIn(f"wtf: '{que}'", js)
        self.assertIn("turno: true", js)                                   # turno en la nave de InventRolla


class NivelesTests(unittest.TestCase):
    """Niveles diseñados en Comic Stage (🎮 Niveles): llegan como content/juego/niveles/*.json y el juego los carga."""

    def test_build_junta_los_niveles(self):
        import tempfile
        import juego_pages
        nivel = {"schema": "1.0", "id": "nivel-prueba", "slug": "prueba", "nombre": "Prueba", "autor": "Sísmico",
                 "filas": ["WWWWWW", "W____W", "W____E", "WWWWWW"], "inicio": {"x": 1, "y": 1, "dir": "abajo"},
                 "npcs": [{"id": "e1", "tipo": "vigilante", "x": 3, "y": 1, "dir": "abajo", "ruta": [[3, 1], [3, 2]], "vision": 5}],
                 "objetos": [], "flags": []}
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            (tmp / "niveles").mkdir()
            (tmp / "niveles" / "prueba.json").write_text(json.dumps(nivel), encoding="utf-8")
            antes, juego_pages.NIVELES = juego_pages.NIVELES, tmp / "niveles"
            try:
                escritos = {}
                juego_pages.build_juego(tmp / "docs", lambda ruta, texto: escritos.__setitem__(ruta, texto) or ruta)
            finally:
                juego_pages.NIVELES = antes
        js = escritos[tmp / "docs" / RUTA / "niveles.js"]
        out = subprocess.run(["node", "-e", "global.window={};" + js + ";process.stdout.write(JSON.stringify(window.CaravanNiveles))"],
                             capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(out.stdout), [nivel])
        self.assertRegex(escritos[tmp / "docs" / RUTA / "index.html"], r'"niveles\.js\?v=[0-9a-f]{10}"')

    def test_tipos_de_enemigo(self):
        """Comic Stage ofrece estos tipos (stage/levels.py → palette): cada uno con nombre, visión, frase y aspecto."""
        d = datos()
        self.assertEqual(set(d["enemigos"]), {"operario", "vigilante", "inaba"})
        for tipo, e in d["enemigos"].items():
            self.assertTrue(e["nombre"] and e["frase"] and e["aspecto"], tipo)
            self.assertTrue(1 <= e["vision"] <= 9, tipo)
        self.assertTrue(d["enemigos"]["inaba"]["aspecto"]["arlequin"])
        self.assertIn("E", d["tiles"])                     # la meta de los niveles

    def test_el_motor_carga_niveles(self):
        js = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("const PRUEBA = window.CaravanNivelPrueba || null;", js)
        self.assertIn("if (PRUEBA || !mapa ||", js)        # con un nivel de prueba no se guarda partida
        for f in ("function montarNiveles", "function mapaDeNivel", "function empezarNivel", "function nivelSuperado"):
            self.assertIn(f, js)


class CieloTests(unittest.TestCase):
    """Sol y Luna de cielo.js frente a PyEphem 4.2.1 (valores apuntados el 2026-12-12, observador en 39,46° N 6,35° O,
    sin refracción; altura de la Luna geocéntrica)."""

    REFERENCIA = [
        # fecha UTC, Sol altura, Sol acimut, Luna altura geocéntrica, fracción iluminada
        ((2026, 12, 12, 9, 16), 14.256, 137.156, -11.013, 0.0985),
        ((2027, 6, 21, 12, 0), 72.975, 158.247, -54.657, 0.9452),
        ((2026, 12, 24, 1, 28), -69.107, 44.529, 72.15, 0.9989),
    ]

    def correr(self, codigo):
        js = (SRC / "cielo.js").read_text(encoding="utf-8")
        out = subprocess.run(["node", "-e", "global.window={};global.document={getElementById:()=>null};" + js + codigo],
                             capture_output=True, text=True, check=True)
        return json.loads(out.stdout)

    def test_sol_y_luna(self):
        for (a, m, d, h, mi), salt, saz, lalt, ilum in self.REFERENCIA:
            r = self.correr(f"const C=window.CaravanCielo,t=Date.UTC({a},{m - 1},{d},{h},{mi}),s=C.sol(t,39.46,-6.35),l=C.luna(t,39.46,-6.35);"
                            "process.stdout.write(JSON.stringify([s.altGeo,s.az,l.altGeo,l.ilum]))")
            self.assertAlmostEqual(r[0], salt, delta=0.02)
            self.assertAlmostEqual(r[1], saz, delta=0.05)
            self.assertAlmostEqual(r[2], lalt, delta=0.5)
            self.assertAlmostEqual(r[3], ilum, delta=0.005)

    def test_luna_llena(self):
        """PyEphem: luna llena el 2026-12-24 a las 01:28 UTC. Media hora de margen."""
        r = self.correr("const C=window.CaravanCielo,f=C.proximasFases(Date.UTC(2026,11,20),6).find(x=>x.nombre==='luna llena');"
                        "process.stdout.write(JSON.stringify(f.ms))")
        self.assertLess(abs(r / 1000 - 1798075680), 30 * 60)

    def test_hora_peninsular(self):
        """Cambio de hora: último domingo de marzo y de octubre, a la 01:00 UTC."""
        r = self.correr("const C=window.CaravanCielo;process.stdout.write(JSON.stringify(["
                        "C.local(Date.UTC(2027,2,28,0,59)).zona,C.local(Date.UTC(2027,2,28,1,0)).zona,"
                        "C.local(Date.UTC(2027,9,31,0,59)).zona,C.local(Date.UTC(2027,9,31,1,0)).zona]))")
        self.assertEqual(r, ["CET", "CEST", "CEST", "CET"])


class PantallasTests(unittest.TestCase):
    def test_letra_de_pixeles(self):
        js = (SRC / "pantallas.js").read_text(encoding="utf-8")
        glifos = re.findall(r"\"(.)\": '([.#]+)'", js)
        self.assertGreater(len(glifos), 40)
        for ch, g in glifos:
            self.assertEqual(len(g), 15, ch)
        self.assertIn("cielo.js", ARCHIVOS)
        self.assertIn("pantallas.js", ARCHIVOS)
        self.assertLess(ARCHIVOS.index("pantallas.js"), ARCHIVOS.index("motor.js"))


class CompetenciasTests(unittest.TestCase):
    """El árbol de competencias (lo exporta AIRAM): reglas que se pueden resolver y publicado en la web y en el juego."""

    @classmethod
    def setUpClass(cls):
        from competencias_pages import DATOS
        cls.c = json.loads(DATOS.read_text(encoding="utf-8"))
        cls.ids = {n["id"] for n in cls.c["nodos"]}

    def citados(self, r):
        if not r:
            return set()
        if "nodo" in r:
            return {r["nodo"]}
        return set().union(*(self.citados(x) for x in r.get("y", []) + r.get("o", [])))

    def test_contrato(self):
        self.assertEqual(self.c["esquema"], 1)
        self.assertEqual(len(self.ids), len(self.c["nodos"]))
        ramas = {r["id"] for r in self.c["ramas"]}
        for n in self.c["nodos"]:
            self.assertIn(n["rama"], ramas)
            self.assertIn(n["nivel"], range(1, 6))
            self.assertLessEqual(self.citados(n["requiere"]), self.ids, n["id"])
            self.assertNotIn(n["id"], self.citados(n["requiere"]))
            for f in n["formaciones"]:
                self.assertRegex(f["codigo"], r"^ECP[0-9]{4}_[1-5]$")
                self.assertTrue(f["url"].startswith("http") and f["evidencia"], n["id"])
        for r in self.c["relaciones"]:
            self.assertIn(r["de"], self.ids)
            self.assertIn(r["a"], self.ids)
            self.assertEqual(r["capa"], "ciencia")

    def test_acciones_del_juego_en_la_tabla(self):
        motor = (SRC / "motor.js").read_text(encoding="utf-8") + (SRC / "viaje.js").read_text(encoding="utf-8")
        usadas = set(re.findall(r"experiencia\('([a-z_]+)'", motor))
        self.assertTrue(usadas)
        self.assertLessEqual(usadas, set(self.c["experiencia"]))

    def test_publicado(self):
        self.assertIn("competencias.js", ARCHIVOS)
        html = (DOCS / "tecnologia" / "competencias" / "index.html").read_text(encoding="utf-8")
        for n in self.c["nodos"]:
            self.assertIn(f'id="{n["id"]}"', html)
        self.assertNotIn(RUTA, html)
        juego = json.loads((DOCS / RUTA / "competencias" / "competencias.json").read_text(encoding="utf-8"))
        self.assertEqual(juego["version"], self.c["version"])
        self.assertNotIn("__COMPETENCIAS_V__", (DOCS / RUTA / "index.html").read_text(encoding="utf-8"))
        doc = json.loads((DOCS / "tecnologia" / "competencias" / "ontology.jsonld").read_text(encoding="utf-8"))
        self.assertEqual(sum(1 for g in doc["@graph"] if g["@id"].rsplit("/", 1)[1] in self.ids), len(self.ids))
        self.assertIn('href="/tecnologia/competencias/"', (DOCS / "tecnologia" / "index.html").read_text(encoding="utf-8"))


class RecadosTests(unittest.TestCase):
    """Recados del tío Pedro, hartómetro, limpiabajos, taller de Bill y sueños (recados.js)."""

    @classmethod
    def setUpClass(cls):
        cls.d = datos()
        cls.r = cls.d["recados"]

    def npcs(self):
        return {n["id"]: mid for mid, m in self.d["mapas"].items() for n in m.get("npcs", [])}

    def test_recados_con_quien_y_textos(self):
        npcs = self.npcs()
        self.assertEqual(npcs.get("tio-pedro"), "barrio")
        self.assertEqual(npcs.get("perro"), "barrio")
        for r in self.r["pedro"]:
            self.assertIn(r["npc"], npcs, r["id"])
            for campo in ("encargo", "recoger", "recordar", "entregar", "objetivo"):
                self.assertTrue(r[campo], f"{r['id']}: {campo}")
            self.assertGreater(r["harto"], 0)
            self.assertGreater(r["paga"], 0)
            if r.get("perro"):
                self.assertTrue(r["sinPerro"], r["id"])
        # se puede llegar a la tienda y a la clínica desde el barrio, y volver
        destinos = {p.get("a") for p in self.d["mapas"]["barrio"]["puertas"]}
        self.assertLessEqual({npcs["tendera"], npcs["veterinaria"]}, destinos)

    def test_hartometro(self):
        h = self.r["hartometro"]
        self.assertEqual(set(h), {"pedro", "inventrolla", "wtf"})
        self.assertEqual(h["pedro"]["baja"], 0)          # mientras vives con él no se te pasa
        self.assertIn("tio-pedro", h["pedro"]["npcs"])
        for clave in ("tarea1", "tarea2", "tarea3", "turno", "voluntariado", "furgoSms"):
            self.assertGreater(self.r["sube"][clave], 0, clave)
        js = (SRC / "viaje.js").read_text(encoding="utf-8")
        self.assertIn("J.harto('inventrolla', 'turno')", js)
        self.assertIn("J.harto('wtf', 'voluntariado')", js)
        # «desde los 11 años; ahora tiene 31», como pidió el autor
        texto = " ".join(self.r["harto"] + self.r["despedida"])
        self.assertIn("11 años", texto)
        self.assertIn("31", texto)

    def test_limpiabajos_con_el_contrato(self):
        pedro = [n for n in self.d["mapas"]["barrio"]["npcs"] if n["id"] == "tio-pedro"][0]
        dlg = [d for d in pedro["dialogos"] if "limpiabajos" in (d.get("hace") or "")]
        self.assertEqual(len(dlg), 1)
        self.assertIn("contrato", dlg[0]["si"])
        html = (SRC / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="quitar"', html)
        self.assertIn('data-tecla="palanca"', html)

    def test_taller_de_bill(self):
        talleres = [z for z in self.d["mundo"]["restringidos"] if z.get("tipo") == "taller"]
        self.assertEqual(len(talleres), 1)
        self.assertEqual(talleres[0]["pueblo"], "Mérida")
        js = (SRC / "viaje.js").read_text(encoding="utf-8")
        self.assertIn("id: 'bill-taller'", js)
        # la puerta de fuera deja dentro del interior que toque (el taller es más bajo que la nave de InventRolla)
        self.assertIn("ax: sal.x, ay: sal.y - 1", js)
        self.assertNotIn("ax: 9, ay: 11", js)
        self.assertGreater(self.r["taller"]["precio"], 0)

    def test_encuentros_en_suenos(self):
        """Atómico, Sísmico, Tamen y Amethystos: cada uno con su paisaje, su rama y encargos que dan experiencia."""
        en = self.d["encuentros"]
        quienes = {k: v for k, v in en.items() if isinstance(v, dict)}
        self.assertEqual({v["nombre"] for v in quienes.values()}, {"Atómico Vaquero", "Sísmico", "Tamen", "Amethystos"})
        from competencias_pages import DATOS
        comp = json.loads(DATOS.read_text(encoding="utf-8"))
        ramas, acciones = {r["id"] for r in comp["ramas"]}, set(comp["experiencia"])
        js = (SRC / "recados.js").read_text(encoding="utf-8")
        self.assertEqual(len({v["paisaje"] for v in quienes.values()}), len(quienes))   # un paisaje distinto cada uno
        self.assertEqual(len({v["rama"] for v in quienes.values()}), len(quienes))
        for q, v in quienes.items():
            self.assertIn(v["rama"], ramas, q)
            self.assertIn(f"    {v['paisaje']}(c, W, H, t, r)", js, q)
            for campo in ("entrar", "saludo", "vuelta", "final"):
                self.assertTrue(v[campo], f"{q}: {campo}")
            self.assertTrue(v["tareas"], q)
            for t in v["tareas"]:
                self.assertIn(t["accion"], acciones, f"{q}: {t['accion']}")
                self.assertGreater(t["n"], 0)
                self.assertTrue(t["texto"] and t["pide"] and t["hecho"], q)
        self.assertGreater(en["bonus"], 0)
        # los encargos avanzan con la experiencia que ya da el juego
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("window.CaravanRecados.accion(accion, recadosAPI)", motor)

    def test_dormir_bolsas_robo_y_golpes(self):
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        html = (SRC / "index.html").read_text(encoding="utf-8")
        # N mantenida, botón D en el móvil, L3 en el mando
        self.assertIn("n: 'dormir', N: 'dormir'", motor)
        self.assertIn('data-tecla="dormir"', html)
        self.assertIn("out.dormir = b('l3')", motor)
        # contenedores de basura en el barrio y el centro
        for mid in ("barrio", "centro"):
            m = self.d["mapas"][mid]
            bolsas = [c for c in m.get("carteles", []) if c.get("bolsa")]
            self.assertTrue(bolsas, mid)
            for c in bolsas:
                self.assertEqual(m["filas"][c["y"]][c["x"]], "x", mid)
        # las bolsas frenan el tráfico de la ciudad y el de carretera
        self.assertIn("porBolsa = true", motor)
        self.assertIn("bolsa: true", (SRC / "viaje.js").read_text(encoding="utf-8"))
        # la furgo se rompe con los choques y Bill la arregla
        self.assertIn("romper(v);", motor)
        self.assertIn("J.reparar()", (SRC / "recados.js").read_text(encoding="utf-8"))

    def test_examen_de_tamen(self):
        """Tamen es de los 40Pop: examen de conducta con preguntas de tres opciones (la primera, la «buena»)."""
        x = self.d["encuentros"]["tamen"]["examen"]
        self.assertLessEqual(x["minimo"], x["preguntas"])
        self.assertLessEqual(x["preguntas"], len(x["lista"]))
        for q in x["lista"]:
            self.assertTrue(q["p"])
            self.assertEqual(len(q["ops"]), 3, q["p"])
            self.assertEqual(len(set(q["ops"])), 3, q["p"])
        for campo in ("intro", "bien", "mal", "aprueba", "suspende"):
            self.assertTrue(x[campo], campo)
        self.assertIn("cambiosTarea", (SRC / "recados.js").read_text(encoding="utf-8"))

    def test_micelio_y_subsuelo(self):
        """Conejos mutantes con micelio, rastro que se vuelve negro y, si hay demasiado, el subsuelo con su salida."""
        m = self.d["micelio"]
        self.assertLess(m["aviso"], 1)
        self.assertGreater(m["limite"], 0)
        self.assertGreater(m["lento"], 1)
        su = self.d["subsuelo"]
        mapa = self.d["mapas"][su["mapa"]]
        self.assertTrue(mapa["subsuelo"] and mapa["oscuro"])
        self.assertIn(mapa["filas"][su["y"]][su["x"]], self.d["pasable"])
        meditar = [c for c in mapa["carteles"] if c.get("meditar")]
        self.assertEqual(len(meditar), 1)
        teles = sum(fila.count("4") for fila in mapa["filas"])
        self.assertEqual(teles, len(mapa["carteles"]) - 1)
        # desde la entrada se llega andando al hueco de meditar
        filas, pas = mapa["filas"], self.d["pasable"]
        vistos, cola = {(su["x"], su["y"])}, [(su["x"], su["y"])]
        while cola:
            x, y = cola.pop()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= ny < len(filas) and 0 <= nx < len(filas[0]) and (nx, ny) not in vistos and filas[ny][nx] in pas:
                    vistos.add((nx, ny)); cola.append((nx, ny))
        c = meditar[0]
        self.assertTrue(any(abs(c["x"] - x) + abs(c["y"] - y) == 1 for x, y in vistos))
        self.assertIn("subsuelo.js", ARCHIVOS)
        js = (SRC / "subsuelo.js").read_text(encoding="utf-8")
        self.assertIn("E.meditar =", js)
        self.assertIn("E.muerte =", js)
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("molestarConejo(conejo)", motor)
        self.assertIn("localStorage.removeItem(PARTIDA)", motor)

    def test_suenos_son_el_texto_del_comic(self):
        """Lo que cuentan los personajes en sueños es el texto publicado del cómic, tal cual."""
        lista = suenos()
        self.assertTrue(lista)
        publicados = {}
        for f in COMIC.glob("*.json"):
            d = json.loads(f.read_text(encoding="utf-8"))
            for pg in d["pages"]:
                for t in pg.get("text", []):
                    publicados.setdefault((d["work"]["title"], pg["number"]), []).append(" ".join(sp["text"] for sp in t.get("spans", [])).strip())
        for s in lista:
            self.assertEqual(s["lineas"], [l for l in publicados[(s["obra"], s["pagina"])] if l], s["pagina"])
            self.assertTrue(s["personaje"])
        texto = (DOCS / RUTA / "suenos.js").read_text(encoding="utf-8")
        self.assertIn("window.CaravanSuenos", texto)
        self.assertIn('"suenos.js?v=', (DOCS / RUTA / "index.html").read_text(encoding="utf-8"))


class HitosTests(unittest.TestCase):
    """Los hitos de prueba (solo en local, probar_juego.py) siguen apuntando a sitios y flags que existen."""

    @classmethod
    def setUpClass(cls):
        js = (SRC / "pruebas" / "hitos.js").read_text(encoding="utf-8")
        out = subprocess.run(["node", "-e", "global.window={};" + js + ";process.stdout.write(JSON.stringify(window.CaravanHitos))"],
                             capture_output=True, text=True, check=True)
        cls.hitos = json.loads(out.stdout)
        cls.d = datos()
        cls.texto = (SRC / "datos.js").read_text(encoding="utf-8")

    def test_ids_unicos(self):
        self.assertEqual(len({h["id"] for h in self.hitos}), len(self.hitos))
        for h in self.hitos:
            ids = [c[0] for c in h["comprobar"]]
            self.assertEqual(len(set(ids)), len(ids), h["id"])

    def test_sitios_y_flags(self):
        for h in self.hitos:
            p = h["partida"]
            if p is None:
                continue
            if p["mapa"] == self.d["mundo"]["id"]:
                self.assertTrue(p["furgo"].get("lugar"), h["id"])
                continue
            mapa = self.d["mapas"][p["mapa"]]
            x, y = p["jugador"]["x"], p["jugador"]["y"]
            self.assertIn(mapa["filas"][y][x], self.d["pasable"], f"{h['id']}: ({x},{y}) no se pisa")
            if p.get("modo") == "furgo":
                self.assertEqual(p["furgo"]["mapa"], p["mapa"], h["id"])
            for f in filter(None, p.get("flags", "").split(",")):
                self.assertTrue(f in MOTOR or f'"{f}' in self.texto or f",{f}" in self.texto, f"{h['id']}: flag {f}")
            if "escena" in h:
                self.assertIn(h["escena"]["tipo"], ESCENAS)

    def test_no_se_publican(self):
        publicado = DOCS / RUTA
        self.assertFalse((publicado / "hitos.js").exists())
        self.assertFalse((publicado / "pruebas.js").exists())
        self.assertFalse((publicado / "pruebas").exists())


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


class Demo3DTests(unittest.TestCase):
    """Demo de conducción 3D: apartado aparte (<RUTA>/3d/), con la misma clave, sin CDN y sin tocar la partida del 2D."""

    def test_publicada_con_clave_y_sin_indexar(self):
        html = (DOCS / RUTA / "3d" / "index.html").read_text(encoding="utf-8")
        self.assertIn(huella(CLAVE), html)
        self.assertIn('name="robots" content="noindex, nofollow"', html)
        self.assertNotIn("rel=\"canonical\"", html)
        for marca in ("__CLAVE_SHA256__", "__MUNDO_ARCHIVO__", "__MUNDO_V__"):
            self.assertNotIn(marca, html)
        self.assertRegex(html, r'"\.\./mundo/a5\.json\?v=[0-9a-f]{10}"')
        for nombre in ARCHIVOS_3D:
            self.assertTrue((DOCS / RUTA / "3d" / nombre).exists(), nombre)
        self.assertRegex(html, r'"conduce3d\.js\?v=[0-9a-f]{10}"')
        # el mapa que lee es el mismo que publica el juego
        self.assertIn(f'archivo: "{MUNDO_3D}"', (SRC / "datos.js").read_text(encoding="utf-8"))
        self.assertTrue((DOCS / RUTA / MUNDO_3D).exists())

    def test_sin_dependencias_de_fuera_y_licencia(self):
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        imports = re.findall(r"^import .* from '([^']+)'", js, re.M)
        self.assertEqual(imports, ["./vendor/three-0.187.0/three.min.js"])
        for nombre in ("index.html", "conduce3d.js", "conduce3d.css"):
            texto = (SRC_3D / nombre).read_text(encoding="utf-8")
            self.assertNotRegex(texto, r"(src|href)=\"https?://", nombre)
        lic = (SRC_3D / "vendor" / "three-0.187.0" / "LICENSE").read_text(encoding="utf-8")
        self.assertIn("The MIT License", lic)
        self.assertIn("three.js authors", lic)
        empaquetado = (SRC_3D / "vendor" / "three-0.187.0" / "three.min.js").read_text(encoding="utf-8")
        self.assertIn("SPDX-License-Identifier: MIT", empaquetado[:200])
        self.assertIn('"187"', empaquetado[:400])
        self.assertNotRegex(empaquetado, r"^import |from ['\"]\./", "un solo archivo, sin imports")
        # no toca la partida del juego 2D: solo lee la clave
        self.assertNotIn("caravan-partida", js)

    def test_superficies_de_la_tabla(self):
        """Las velocidades relativas de la tabla de diseño (orientativas, para ajustarlas jugando)."""
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        esperado = {"autovia": 1.00, "nacional": 0.85, "calle": 0.70, "tierra": 0.60, "campo": 0.40, "barro": 0.25}
        for clave, vel in esperado.items():
            m = re.search(rf"^  {clave}: +\{{ nombre: '[^']+', vel: ([0-9.]+)", js, re.M)
            self.assertIsNotNone(m, clave)
            self.assertAlmostEqual(float(m.group(1)), vel, msg=clave)

    def test_enlace_desde_el_juego(self):
        html = (SRC / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="demo3d"', html)
        self.assertIn('href="3d/#seguir"', html)

    def test_puente_con_la_partida(self):
        """nucleo/partida.js: la furgo pasa de píxeles 2D a metros 3D y vuelve al mismo sitio, con la hora."""
        js = (SRC / "nucleo" / "partida.js").read_text(encoding="utf-8")
        prueba = js + """
        const P = window.CaravanPartida;
        const p = { v: 2, mapa: 'espana', modo: 'furgo', flags: ['llaves'], reloj: 1000,
                    furgo: { mapa: 'espana', x: 3200, y: 6400, ang: 1.5 }, jugador: { x: 0, y: 0, dir: 'arriba' } };
        const m = P.furgoEnMetros(p);
        P.desde3D(p, { x: m.x + 500, z: m.z, a: 0.25, reloj: 5000 });
        const ciudad = { v: 2, flags: ['llaves'], furgo: { mapa: 'badajoz', x: 1, y: 1 } };
        process.stdout.write(JSON.stringify({ m, p, sin: P.conFurgo({ v: 2, flags: [] }),
                                              ciudad: [P.furgoEnMetros(ciudad), P.ciudadDe(ciudad)] }));
        """
        pre = "global.window={CARAVAN:{mundo:{id:'espana',metrosPorCasilla:500}}};"
        r = json.loads(subprocess.run(["node", "-e", pre + prueba], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(r["m"], {"x": 100000, "z": 200000, "a": 1.5})
        self.assertEqual((r["p"]["furgo"]["x"], r["p"]["furgo"]["y"], r["p"]["furgo"]["ang"]), (3216, 6400, 0.25))
        self.assertEqual((r["p"]["jugador"]["x"], r["p"]["jugador"]["y"], r["p"]["jugador"]["dir"]), (201, 400, "arriba"))
        self.assertEqual((r["p"]["modo"], r["p"]["reloj"]), ("furgo", 5000))
        self.assertFalse(r["sin"])
        self.assertEqual(r["ciudad"], [None, "Badajoz"])

    def test_3d_sigue_tu_partida_y_mide_fps(self):
        html = (DOCS / RUTA / "3d" / "index.html").read_text(encoding="utf-8")
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        for script in ("../datos.js?v=", "../nucleo/partida.js?v=", "../cielo.js?v="):
            self.assertIn(script, html)
        for ident in ('id="tu-partida"', 'id="b-2d"', 'id="calidad"', 'id="ver-fps"', 'id="rendimiento"', 'id="fps"', 'id="hora"'):
            self.assertIn(ident, html)
        self.assertIn("window.CaravanPartida", js)
        self.assertIn("Partida.desde3D(", js)
        self.assertIn("Cielo.avanzar(dt)", js)
        self.assertIn("'caravan3d-rendimiento'", js)
        for q in ("baja", "media", "alta"):
            self.assertIn(f"  {q}:", js)

    def test_relieve_del_ign_con_atribucion(self):
        """El relieve real (MDT200 del IGN a 300 m) se publica con su atribución CC BY 4.0."""
        png = DOCS / RUTA / "mundo" / "a5_relieve.png"
        self.assertTrue(png.exists())
        self.assertEqual(png.read_bytes()[:8], b"\x89PNG\r\n\x1a\n")
        self.assertLess(png.stat().st_size, 1_500_000)
        html = (DOCS / RUTA / "3d" / "index.html").read_text(encoding="utf-8")
        self.assertRegex(html, r'"\.\./mundo/a5_relieve\.png\?v=[0-9a-f]{10}"')
        self.assertIn("Obra derivada de MDT CC-BY 4.0 ign.es", html)

    def test_carretera_sin_bionda_y_con_cambios_de_sentido(self):
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        self.assertNotIn("bionda", js.lower().replace("sin bionda", ""))
        self.assertIn("function montarCruces()", js)
        self.assertIn("Cambio de sentido", js)

    def test_juego_en_la_carretera_3d(self):
        """Huella, INABA, golpes, a pie, basura y el paso al 2D en ciudades y campamentos, con las cifras del 2D."""
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        html = (DOCS / RUTA / "3d" / "index.html").read_text(encoding="utf-8")
        for script in ("../ecosim.js?v=", "../nucleo/personas.js?v="):
            self.assertIn(script, html)
        for ident in ('id="huella-barra"', 'id="danio"', 'id="sms"', 'id="accion"', 'id="b-accion"', 'id="fundido"'):
            self.assertIn(ident, html)
        # las mismas constantes que el 2D
        self.assertIn("HUELLA_GASOIL = 0.007, HUELLA_H2 = 0.0008", motor)
        self.assertIn("const HUELLA_SEG = 150 * 0.007 *", js)
        self.assertIn("const H2 = 0.0008 / 0.007;", js)
        self.assertIn("const BASURA_HUELLA = 2.5;", js)
        self.assertIn("(v2 - 40) * 0.22", js)
        self.assertIn("h > 0.95 ? 3 : h > 0.8 ? 2 : h > 0.55 ? 1 : 0", js)
        # el calabozo y los mapas 2D: la partida lleva lo pendiente
        self.assertIn("pendiente: { tipo: 'carcel'", js)
        self.assertIn("p.pendiente.tipo === 'carcel'", motor)
        self.assertIn("`wtf-${e.id}`", js)
        self.assertIn("cambios.retorno3d = retorno", js)
        self.assertIn("retorno3d: retorno3d || undefined", motor)
        self.assertIn("Partida.ponerCarretera('2d')", js)
        self.assertIn("location.hash === '#seguir'", js)

    def test_mapa_comprimido(self):
        """La 3D comprime distancias (1/10) y alturas (1/5); la partida y el ecosistema siguen en metros reales."""
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        self.assertIn("const ESC = 0.1, ESC_V = 0.2;", js)
        self.assertIn("out.push([x * 10 * ESC, y * 10 * ESC])", js)
        self.assertIn("Partida.desde3D(p, { x: aReal(coche.x), z: aReal(coche.z)", js)
        self.assertIn("Eco.region(aReal(b.x), aReal(b.z))", js)
        self.assertIn("Eco.recogerResiduo(aReal(b.x), aReal(b.z)", js)
        self.assertIn("m = mr && { x: aJuego(mr.x), z: aJuego(mr.z), a: mr.a }", js)
        self.assertIn("relajarCurvas(pts, R_MIN[c.tipo] || 40);", js)
        self.assertIn("aReal(x) / REL.paso", js)
        html = (DOCS / RUTA / "3d" / "index.html").read_text(encoding="utf-8")
        self.assertIn("distancias a 1/10", html)

    def test_personas_compartidas(self):
        """El dibujo de personas y los agentes del INABA salen de nucleo/personas.js, para el 2D y el 3D."""
        self.assertIn("nucleo/personas.js", ARCHIVOS)
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("window.CaravanPersonas.dibujar(", motor)
        self.assertIn("window.CaravanPersonas.agente(D, i)", motor)
        self.assertIn("window.CaravanPersonas", (SRC_3D / "conduce3d.js").read_text(encoding="utf-8"))

    def test_2d_pasa_a_la_carretera_3d(self):
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("const carretera3D = () => SALTO_AUTOMATICO_3D && !PRUEBA && !guardado.get('caravan-hito-activo')", motor)
        # de momento el 3D es una prueba: el 2D no salta solo (decisión del usuario, 2026-12-16)
        self.assertIn("const SALTO_AUTOMATICO_3D = false;", motor)
        self.assertIn("location.href = '3d/#seguir'", motor)
        partida = (SRC / "nucleo" / "partida.js").read_text(encoding="utf-8")
        self.assertIn("'caravan-carretera'", partida)


    def test_atropellos_con_los_textos_del_2d(self):
        """Atropellos en 3D: los mismos textos y personajes que el 2D, sacados a datos.js (atropello)."""
        at = datos()["atropello"]
        self.assertEqual(at["precio"], 60)
        for quien in ("seguro", "sanitario"):
            self.assertTrue(at[quien]["nombre"])
            self.assertIn("aspecto", at[quien])
        self.assertTrue(at["pinchazo"] and at["delirios"])
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("SANITARIO = D.atropello.sanitario", motor)
        self.assertIn("PRECIO_MEDICO = D.atropello.precio", motor)
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        self.assertIn("const AT = D.atropello || null;", js)
        self.assertIn("if (J.dinero >= AT.precio) dialogo(AT.llamada(AT.precio), AT.seguro", js)
        self.assertIn("psico = 75", js)
        self.assertIn("revisarAtropellos();", js)

    def test_ronda_5_carretera(self):
        """Huella más alta, drones delante, choques con cajas orientadas, rasantes unidas, salto y sitios de relleno."""
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        self.assertIn("const HUELLA_3D = 3;", js)
        self.assertIn("function cajas(", js)
        self.assertIn("unirRasantes();", js)
        self.assertIn("function carreteraEn(x, z, yRef = Infinity)", js)
        self.assertIn("yo.vy = 5.4", js)
        self.assertIn("inventarSitios();", js)
        self.assertIn("inventada: true", js)
        self.assertIn("puesto: true", js)
        self.assertIn("W.talleres", js)
        self.assertIn("function taller(t)", js)
        self.assertIn("Eco.entregarResiduos(aReal(e.x), aReal(e.z))", js)
        # el texto del panel ya no se lee en espejo por detrás
        self.assertNotIn("new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })", js)

    def test_mapa_grande_en_3d(self):
        """M (o Select, o 🗺) abre el mapa del tramo con gasolineras, WTF, talleres y cambios de sentido; un clic marca destino."""
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        for f in ("function alternarMapa()", "function pintarMapa()", "function ponerDestino(x, z)", "function hudDestino()"):
            self.assertIn(f, js)
        self.assertIn("if (e.code === 'KeyO') alternarSonido();", js)
        self.assertIn("if (e.code === 'KeyM' && (jugando || mapaAbierto))", js)
        html = (DOCS / RUTA / "3d" / "index.html").read_text(encoding="utf-8")
        for id_ in ("mapa", "mapa-lienzo", "b-mapa", "dinero", "destino", "dialogo", "dialogo-cara"):
            self.assertIn(f'id="{id_}"', html)
        self.assertIn("M: mapa", html)
        self.assertIn("O: sonido", html)
        self.assertIn("los puestos WTF", html)

    def test_barrios_y_nucleos_urbanos(self):
        """Barrios de AIRAM (manage.py mapas_barrios) en el 3D; los pueblos, en su núcleo urbano y no en el centro del término."""
        barrios = json.loads((SRC / "mundo" / "barrios.json").read_text(encoding="utf-8"))
        madrid = barrios["pueblos"]["Madrid"]
        self.assertEqual(madrid["fuente"], "airam")
        nombres = {b["nombre"] for b in madrid["barrios"]}
        for n in ("Lavapiés", "Carabanchel", "Puente de Vallecas", "Centro"):
            self.assertIn(n, nombres)
        self.assertTrue(any(b["tipo"] == "distrito" and b.get("contorno") for b in madrid["barrios"]))
        self.assertIn("Mérida", barrios["pueblos"])
        self.assertIn("OpenStreetMap", barrios["fuentes"])
        mundo = json.loads((SRC / MUNDO_3D).read_text(encoding="utf-8"))
        badajoz = next(p for p in mundo["pueblos"] if p["nombre"] == "Badajoz")
        # la ciudad está junto a la frontera (~20 km del borde oeste de la caja), no a 29 km (centro del término)
        self.assertLess(abs(badajoz["x"] - 19700), 1500)
        js = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        self.assertIn("await cargarBarrios();", js)
        self.assertIn("function barrioEn(p, x, z)", js)
        html = (DOCS / RUTA / "3d" / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="barrio"', html)
        self.assertTrue((DOCS / RUTA / "mundo" / "barrios.json").exists())

    def test_botones_con_el_nombre_de_cada_dispositivo(self):
        """El QTE del subsuelo y los textos dicen la tecla real: Z/X en el teclado, ✕/○ (o A/B en Xbox) en el mando."""
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("teclado: { a: 'Z', b: 'X', bici: 'B'", motor)
        self.assertIn("mando: { a: '✕', b: '○'", motor)
        self.assertIn("const conTeclas = (t) =>", motor)
        sub = (SRC / "subsuelo.js").read_text(encoding="utf-8")
        self.assertIn("c.fillText(N(pide.tecla)", sub)
        self.assertNotIn("fillText(pide.tecla", sub)
        datos = (SRC / "datos.js").read_text(encoding="utf-8")
        self.assertNotIn("pulsa B para montarte", datos)

    def test_animales_con_caja_de_colision(self):
        """Los animales del mapa del mundo son sólidos para la furgo, para ti a pie y para el tráfico (que frena)."""
        viaje = (SRC / "viaje.js").read_text(encoding="utf-8")
        self.assertIn("const CAJA_ANIMAL = {", viaje)
        for f in ("function animalEn(", "function animalBajoFurgo(", "function asustar("):
            self.assertIn(f, viaje)
        self.assertIn("animalEn, animalBajoFurgo, asustar,", viaje)
        self.assertIn("for (const a of M.animales) if (solido(a)) obst.push(", viaje)
        self.assertIn("const contraFurgo = J.furgoEnMundo && dentro(nx, ny) && !dentro(a.x, a.y);", viaje)
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("window.CaravanViaje.animalEn(x * T + 8, y * T + 8, 3)", motor)
        self.assertIn("V.animalBajoFurgo(x, y, ang)", motor)
        self.assertIn("if (conejos.some((c) => c !== quien && c.x === x && c.y === y)) return true;", motor)

    def test_portada_de_carga_entre_2d_y_3d(self):
        """Entre el 2D y el 3D, una viñeta del cómic publicado tapa el cambio (nucleo/portada.js), sin texto."""
        self.assertIn("nucleo/portada.js", ARCHIVOS)
        js = (SRC / "nucleo" / "portada.js").read_text(encoding="utf-8")
        imagenes = re.findall(r"img: '([^']+)'", js)
        self.assertEqual(len(imagenes), 3)
        for img in imagenes:
            # recortes pequeños de las páginas publicadas, que se publican con el juego
            f = DOCS / RUTA / "portadas" / img
            self.assertTrue(f.exists(), img)
            self.assertLess(f.stat().st_size, 100_000, img)
        for html in ((DOCS / RUTA / "index.html"), (DOCS / RUTA / "3d" / "index.html")):
            texto = html.read_text(encoding="utf-8")
            cuerpo = texto.split("<body>", 1)[1].lstrip()
            self.assertTrue(cuerpo.startswith('<script src="') and "nucleo/portada.js" in cuerpo.split("\n", 1)[0], html)
        motor = (SRC / "motor.js").read_text(encoding="utf-8")
        self.assertIn("if (irA3D && window.CaravanPortada) window.CaravanPortada.mostrar();", motor)
        self.assertIn("if (window.CaravanPortada && !irA3D) window.CaravanPortada.quitar();", motor)
        c3d = (SRC_3D / "conduce3d.js").read_text(encoding="utf-8")
        self.assertIn("function irAl2D() { if (Portada) Portada.mostrar();", c3d)
        self.assertNotIn("location.href = '../';\n", c3d.replace("function irAl2D() { if (Portada) Portada.mostrar(); jugando = false; location.href = '../'; }", ""))


try:
    import PIL  # noqa: F401
    HAY_PIL = True
except ImportError:            # el python3 de Homebrew no lo trae: esos tests se saltan
    HAY_PIL = False


class SpritesPropiosTests(unittest.TestCase):
    """Sprites dibujados a mano (juego_sprites.py): se empaquetan sin perder caja ni origen y se publican solo si hay."""

    @unittest.skipUnless(HAY_PIL, "sin Pillow")
    def test_empaquetar_y_leer(self):
        import tempfile

        import juego_sprites
        from PIL import Image

        with tempfile.TemporaryDirectory() as tmp:
            antes = juego_sprites.PROPIOS
            juego_sprites.PROPIOS = Path(tmp)
            try:
                rojo = Image.new("RGBA", (16, 21), (200, 0, 0, 255))
                azul = Image.new("RGBA", (32, 20), (0, 0, 200, 128))
                juego_sprites.guardar_propios({"persona/prota/prota/abajo/0": (rojo, 0, 4), "furgo": (azul, 0, 0)})
                d = json.loads((Path(tmp) / "propios.json").read_text(encoding="utf-8"))
                self.assertEqual(d["marcos"]["persona/prota/prota/abajo/0"][2:], [16, 21, 0, 4])
                leidos = juego_sprites.leer_propios()
                self.assertEqual(leidos["furgo"][0].getpixel((5, 5)), (0, 0, 200, 128))
                juego_sprites.guardar_propios({})
                self.assertFalse((Path(tmp) / "propios.json").exists())
            finally:
                juego_sprites.PROPIOS = antes

    def test_se_cargan_en_2d_y_3d(self):
        self.assertIn("nucleo/sprites.js", ARCHIVOS)
        for html in (SRC / "index.html", SRC_3D / "index.html"):
            texto = html.read_text(encoding="utf-8")
            self.assertIn("__SPRITES_V__", texto, html)
            self.assertLess(texto.index("nucleo/personas.js"), texto.index("nucleo/sprites.js"), html)

    @unittest.skipUnless(HAY_PIL, "sin Pillow")
    def test_reducir_detecta_solo_lo_dibujado(self):
        import juego_sprites
        from PIL import Image

        original = Image.new("RGBA", (16 * 8, 16 * 8), (0, 0, 0, 0))
        original.paste((50, 120, 30, 255), (32, 32, 96, 96))
        igual = juego_sprites._reducir(original, 8, False)
        self.assertEqual(juego_sprites._distinto(igual, juego_sprites._reducir(original.copy(), 8, False), 24), 0)
        tocado = original.copy()
        tocado.paste((250, 250, 0, 255), (0, 0, 40, 40))
        self.assertGreater(juego_sprites._distinto(juego_sprites._reducir(tocado, 8, False), igual, 24), 2)
