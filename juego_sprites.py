#!/usr/bin/env python3
"""Sprites de CAR(A)VAN dibujados a mano: rejilla para Procreate y vuelta al juego.

    python3 juego_sprites.py exportar [--escala 8] [--salida DIR]
        Abre el juego (juego_src/caravan) en Chrome sin ventana y saca TODOS los fotogramas que hoy pinta por código
        (personas, animales, vehículos, objetos, casillas, fauna, basura y fondos de aventura) en páginas PNG de como
        mucho 4096 px, ampliados `escala` veces sin suavizar, más rejilla.json con dónde está cada uno. El interior de
        cada fotograma es transparente: es lo único que se lee al volver.

    python3 juego_sprites.py importar CARPETA [--nitido] [--rejilla DIR]
        Lee las páginas dibujadas (PNG exportados de Procreate con el fondo oculto, que se llamen pagina-01…), reduce
        cada fotograma al tamaño del juego y se queda solo con los que han cambiado respecto a la rejilla original.
        Los añade a juego_src/caravan/sprites/propios.png + propios.json (lo que ya hubiera se conserva). El juego los
        usa en lugar de los de rectángulos; build_site.py los copia a docs/.

    python3 juego_sprites.py lista            lo que hay en propios.json
    python3 juego_sprites.py quitar CLAVE…    vuelve a los de rectángulos (acepta prefijos: persona/barrio/)

Lo que se anima (sombras, brillos, sirenas, aspas, el rabo del perro, el destello de la basura) lo sigue poniendo el
juego encima. Con Pillow (python3 del sistema).
"""
import argparse
import base64
import http.server
import json
import os
import re
import socket
import socketserver
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from functools import partial
from pathlib import Path

ROOT = Path(__file__).resolve().parent
JUEGO = ROOT / "juego_src" / "caravan"
PROPIOS = JUEGO / "sprites"
REJILLA = ROOT.parents[1] / "RESOURCES" / "caravan_sprites"      # fuera del repo público: es material de trabajo
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")


# ------------------------------------------------------------------ Chrome sin ventana (protocolo DevTools, sin librerías)
class _WS:
    def __init__(self, url):
        host, ruta = url[5:].split("/", 1)
        h, p = host.split(":")
        self.s = socket.create_connection((h, int(p)))
        clave = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET /{ruta} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                        f"Sec-WebSocket-Key: {clave}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        b = b""
        while b"\r\n\r\n" not in b:
            b += self.s.recv(1)
        self.n = 0

    def _leer(self, n):
        b = bytearray()
        while len(b) < n:
            trozo = self.s.recv(min(1 << 20, n - len(b)))
            if not trozo:
                raise ConnectionError("Chrome cerró la conexión")
            b += trozo
        return bytes(b)

    def _recibir(self):
        datos = b""
        while True:
            h = self._leer(2)
            n = h[1] & 127
            if n == 126:
                n = struct.unpack(">H", self._leer(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._leer(8))[0]
            datos += self._leer(n)
            if h[0] & 0x80:
                return json.loads(datos)

    def llamar(self, metodo, **params):
        self.n += 1
        d = json.dumps({"id": self.n, "method": metodo, "params": params}).encode()
        n, mascara = len(d), os.urandom(4)
        cab = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n)
                               if n < 65536 else bytes([0x80 | 127]) + struct.pack(">Q", n))
        self.s.sendall(cab + mascara + bytes(b ^ mascara[i % 4] for i, b in enumerate(d)))
        while True:
            m = self._recibir()
            if m.get("id") == self.n:
                if "error" in m:
                    raise RuntimeError(m["error"])
                return m.get("result", {})


class _Callado(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def _puerto():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _evaluar(tab, js):
    r = tab.llamar("Runtime.evaluate", expression=js, awaitPromise=True, returnByValue=True)
    if r.get("exceptionDetails"):
        raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description") or r["exceptionDetails"])
    return r.get("result", {}).get("value")


def exportar(escala, salida: Path):
    from PIL import Image  # noqa: F401  (solo para avisar pronto si falta)

    web = _puerto()
    manejador = partial(_Callado, directory=str(JUEGO))
    servidor = socketserver.ThreadingTCPServer(("127.0.0.1", web), manejador)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    dev = _puerto()
    perfil = tempfile.mkdtemp(prefix="caravan-sprites-")
    chrome = subprocess.Popen([CHROME, "--headless=new", "--disable-gpu", f"--remote-debugging-port={dev}",
                               f"--user-data-dir={perfil}", "about:blank"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try:
                pestanas = json.load(urllib.request.urlopen(f"http://127.0.0.1:{dev}/json"))
                break
            except OSError:
                time.sleep(0.1)
        else:
            raise SystemExit("Chrome no arranca (¿está en CHROME?)")
        tab = _WS([p for p in pestanas if p["type"] == "page"][0]["webSocketDebuggerUrl"])
        tab.llamar("Page.navigate", url=f"http://127.0.0.1:{web}/index.html")
        for _ in range(150):
            time.sleep(0.1)
            try:
                if _evaluar(tab, "!!(window.__caravan && window.__caravan.sprites)"):
                    break
            except RuntimeError:
                pass
        else:
            raise SystemExit("El juego no ha cargado en Chrome (mira la consola abriendo juego_src/caravan/index.html)")
        datos = _evaluar(tab, f"window.CaravanSprites.listo.then(() => JSON.stringify(window.__caravan.sprites({{escala: {escala}}})))")
    finally:
        chrome.terminate()
        servidor.shutdown()
    d = json.loads(datos)
    salida.mkdir(parents=True, exist_ok=True)
    for viejo in salida.glob("pagina-*.png"):
        viejo.unlink()
    for pag, url in zip(d["json"]["paginas"], d["paginas"]):
        (salida / pag["archivo"]).write_bytes(base64.b64decode(url.split(",", 1)[1]))
    (salida / "rejilla.json").write_text(json.dumps(d["json"], ensure_ascii=False, indent=1), encoding="utf-8")
    grupos = {}
    for m in d["json"]["marcos"].values():
        grupos[m["grupo"]] = grupos.get(m["grupo"], 0) + 1
    print(f"{len(d['json']['marcos'])} fotogramas en {len(d['paginas'])} páginas → {salida}")
    print("  " + " · ".join(f"{g} {n}" for g, n in grupos.items()))
    for p in d["json"]["paginas"]:
        print(f"  {p['archivo']}: {p['w']} × {p['h']} px")


# ------------------------------------------------------------------ propios.png + propios.json
def leer_propios():
    from PIL import Image

    js, png = PROPIOS / "propios.json", PROPIOS / "propios.png"
    if not js.is_file() or not png.is_file():
        return {}
    d = json.loads(js.read_text(encoding="utf-8"))
    hoja = Image.open(png).convert("RGBA")
    return {k: (hoja.crop((x, y, x + w, y + h)), ox, oy) for k, (x, y, w, h, ox, oy) in d.get("marcos", {}).items()}


def guardar_propios(marcos):
    from PIL import Image

    PROPIOS.mkdir(parents=True, exist_ok=True)
    js, png = PROPIOS / "propios.json", PROPIOS / "propios.png"
    if not marcos:
        for f in (js, png):
            if f.exists():
                f.unlink()
        return
    # estantes: de más alto a más bajo, filas de como mucho 1024 px
    orden = sorted(marcos, key=lambda k: (-marcos[k][0].height, k))
    ancho_max = max(1024, max(im.width for im, _, _ in marcos.values()))
    x = y = alto_fila = 0
    sitio = {}
    for k in orden:
        im = marcos[k][0]
        if x + im.width > ancho_max:
            x, y, alto_fila = 0, y + alto_fila + 1, 0
        sitio[k] = (x, y)
        x += im.width + 1
        alto_fila = max(alto_fila, im.height)
    hoja = Image.new("RGBA", (ancho_max, y + alto_fila), (0, 0, 0, 0))
    salida = {}
    for k in sorted(marcos):
        im, ox, oy = marcos[k]
        hoja.paste(im, sitio[k])
        salida[k] = [*sitio[k], im.width, im.height, ox, oy]
    hoja.save(png, optimize=True)
    js.write_text(json.dumps({"version": 1, "imagen": "propios.png", "marcos": salida}, ensure_ascii=False, indent=0) + "\n",
                  encoding="utf-8")


def _reducir(im, escala, nitido):
    from PIL import Image

    w, h = im.width // escala, im.height // escala
    if nitido:                                   # el píxel del centro de cada bloque
        return im.resize((w, h), Image.NEAREST, box=(escala / 2 - .5, escala / 2 - .5, im.width - escala / 2 + .5, im.height - escala / 2 + .5))
    return im.convert("RGBa").reduce(escala).convert("RGBA")     # media con alfa premultiplicado: sin bordes sucios


def _distinto(a, b, umbral):
    pa, pb = a.load(), b.load()
    n = 0
    for y in range(a.height):
        for x in range(a.width):
            p, q = pa[x, y], pb[x, y]
            if p[3] < 8 and q[3] < 8:
                continue
            if max(abs(p[i] - q[i]) for i in range(4)) > umbral:
                n += 1
    return n


def importar(carpeta: Path, rejilla: Path, nitido: bool, umbral: int, con_fondo: bool):
    from PIL import Image

    d = json.loads((rejilla / "rejilla.json").read_text(encoding="utf-8"))
    esc = d["escala"]
    dibujadas = {}
    for f in sorted(carpeta.glob("*.png")):
        m = re.search(r"pagina-?(\d+)", f.name, re.I)
        if m:
            dibujadas[int(m.group(1)) - 1] = f
    if not dibujadas:
        raise SystemExit(f"No hay PNG que se llamen pagina-01… en {carpeta}")
    propios = leer_propios()
    nuevos, sin_cambio = [], 0
    for n, ruta in sorted(dibujadas.items()):
        if n >= len(d["paginas"]):
            print(f"  {ruta.name}: la rejilla solo tiene {len(d['paginas'])} páginas, la salto")
            continue
        pag = d["paginas"][n]
        original = Image.open(rejilla / pag["archivo"]).convert("RGBA")
        suya = Image.open(ruta).convert("RGBA")
        if suya.size != original.size:
            print(f"  {ruta.name}: {suya.width} × {suya.height}, la rejilla es {original.width} × {original.height}: la ajusto")
            suya = suya.resize(original.size, Image.LANCZOS)
        marcos = [(k, m) for k, m in d["marcos"].items() if m["pagina"] == n]
        if not con_fondo and suya.getextrema()[3][0] == 255:
            raise SystemExit(f"  {ruta.name} no tiene nada transparente: en Procreate oculta la capa «Fondo» antes de "
                             f"exportar (o usa --con-fondo si de verdad quieres fondo en todos los sprites)")
        for k, m in marcos:
            caja = (m["x"], m["y"], m["x"] + m["w"] * esc, m["y"] + m["h"] * esc)
            nuevo = _reducir(suya.crop(caja), esc, nitido)
            viejo = _reducir(original.crop(caja), esc, nitido)
            if _distinto(nuevo, viejo, umbral) >= 2:
                propios[k] = (nuevo, m["ox"], m["oy"])
                nuevos.append(k)
            else:
                sin_cambio += 1
        print(f"  {ruta.name}: {len(marcos)} fotogramas")
    guardar_propios(propios)
    print(f"{len(nuevos)} fotogramas dibujados a mano importados, {sin_cambio} sin cambios. "
          f"En el juego hay ahora {len(propios)} propios → {PROPIOS / 'propios.png'}")
    for k in nuevos:
        print("   +", k)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="orden", required=True)
    e = sub.add_parser("exportar")
    e.add_argument("--escala", type=int, default=8, help="píxeles de la rejilla por píxel del juego (8)")
    e.add_argument("--salida", type=Path, default=REJILLA)
    i = sub.add_parser("importar")
    i.add_argument("carpeta", type=Path)
    i.add_argument("--rejilla", type=Path, default=REJILLA)
    i.add_argument("--nitido", action="store_true", help="coger el píxel del centro en vez de la media (pixel art)")
    i.add_argument("--umbral", type=int, default=24, help="diferencia de color (0–255) que cuenta como cambio")
    i.add_argument("--con-fondo", action="store_true")
    sub.add_parser("lista")
    q = sub.add_parser("quitar")
    q.add_argument("claves", nargs="+")
    a = ap.parse_args()
    if a.orden == "exportar":
        exportar(a.escala, a.salida)
    elif a.orden == "importar":
        importar(a.carpeta, a.rejilla, a.nitido, a.umbral, a.con_fondo)
    elif a.orden == "lista":
        p = leer_propios()
        print(f"{len(p)} fotogramas propios")
        for k, (im, ox, oy) in sorted(p.items()):
            print(f"  {k}  {im.width} × {im.height}")
    else:
        p = leer_propios()
        fuera = [k for k in p if any(k == c or k.startswith(c) for c in a.claves)]
        for k in fuera:
            del p[k]
        guardar_propios(p)
        print(f"Quitados {len(fuera)}; quedan {len(p)}")


if __name__ == "__main__":
    sys.exit(main())
