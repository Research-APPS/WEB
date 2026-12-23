"""CAR(A)VAN: fases jugables del videojuego, en una ruta oculta con clave.

El juego es 100 % JS de cliente (canvas), como el Arcade y el Chess Lab. Las fuentes están en `juego_src/caravan/` y se
copian tal cual a `docs/<RUTA>/`. La página no lleva `<link rel="canonical">` (así `build_sitemap` no la lista),
lleva `noindex` (no sale en buscadores). Se llega por el QR del cómic y por el enlace de Lore (`juego_html`), que avisa
de que la contraseña viene con el cómic.

Ojo: el repositorio es público, así que la ruta y la huella de la clave se pueden leer en el código. Es una «clave
tonta» para que no entre cualquiera que pase por ahí, no una protección de verdad.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "juego_src" / "caravan"
COMPETENCIAS = ROOT / "content" / "competencias" / "competencias.json"
# Niveles diseñados en Comic Stage (🎮 Niveles) y volcados aquí con «Volcar a WEB»: un JSON por nivel.
NIVELES = ROOT / "content" / "juego" / "niveles"

RUTA = "j/caravan-je2y4r18"     # lo que lleva el QR: https://www.radiomicelio.es/j/caravan-je2y4r18/
CLAVE = "furgo"                  # se compara sin mayúsculas ni espacios a los lados

ARCHIVOS = ("index.html", "caravan.css", "datos.js", "nucleo/portada.js", "nucleo/partida.js", "nucleo/personas.js", "nucleo/sprites.js", "terminal.js", "aventura.js", "pelea.js", "ajedrez.js", "musica.js", "mando_ps3.js", "ecosim.js", "viaje.js", "sensores.js", "competencias.js", "cielo.js", "pantallas.js", "recados.js", "subsuelo.js", "motor.js", "tren.js")
# Demo de conducción 3D (vista trasera): un apartado aparte en <RUTA>/3d/, con la misma clave. No comparte código ni
# partida con el juego; lee el mapa de carreteras que ya publica el juego (../mundo/). three.js va en vendor/, en un solo
# archivo minificado con su licencia dentro (esbuild 0.25: export * from three/build/three.module.js, --bundle --minify
# --format=esm --legal-comments=inline).
SRC_3D = ROOT / "juego_src" / "caravan3d"
ARCHIVOS_3D = ("index.html", "conduce3d.css", "conduce3d.js", "vendor/three-0.187.0/three.min.js",
               "vendor/three-0.187.0/LICENSE")
MUNDO_3D = "mundo/a5.json"
RELIEVE = "mundo/a5_relieve.png"     # MDT del IGN (CC BY 4.0), lo genera juego_relieve.py
# El cómic publicado (lo vuelca Comic Stage): de él salen los sueños de la furgo.
COMIC = ROOT / "content" / "comic"


def huella(texto: str) -> str:
    return hashlib.sha256(texto.strip().lower().encode("utf-8")).hexdigest()


def juego_html() -> str:
    """El enlace al juego en la portada de Lore (/comic/). El texto es el del autor."""
    return (f'<section class="roster-section" id="videojuego"><div class="section-heading"><h2>Videojuego</h2></div>'
            f'<a class="spotlight" href="/{RUTA}/"><div><h2>CAR(A)VAN</h2>'
            f'<p>La contraseña la tendrás si compras el cómic.</p></div><span aria-hidden="true">↗</span></a></section>')


def suenos() -> list[dict]:
    """Lo que te cuentan los personajes cuando duermes en la furgo (recados.js): una página del cómic publicado cada
    vez, con su texto tal cual. La cuenta un personaje que sale en esa página (el que menos ha hablado hasta ahí)."""
    out, usos = [], {}
    for f in sorted(COMIC.glob("*.json")) if COMIC.is_dir() else []:
        d = json.loads(f.read_text(encoding="utf-8"))
        obra, ruta = d["work"]["title"], d["work"]["canonical_path"]
        personajes = {e["id"]: e["name"] for e in d.get("entities", []) if e.get("type") == "personajes"}
        for pagina in d.get("pages", []):
            lineas = [" ".join(s["text"] for s in t.get("spans", [])).strip() for t in pagina.get("text", [])]
            lineas = [l for l in lineas if l]
            quienes = list(dict.fromkeys(z["entity"] for z in pagina.get("zones", []) if z.get("entity") in personajes))
            if not lineas or not quienes:
                continue
            quien = min(quienes, key=lambda q: (usos.get(q, 0), quienes.index(q)))
            usos[quien] = usos.get(quien, 0) + 1
            out.append({"personaje": personajes[quien], "id": quien, "obra": obra, "pagina": pagina["number"],
                        "ruta": ruta, "lineas": lineas})
    return out


def build_juego(docs: Path, write_text) -> Path:
    """Copia el juego a docs/<RUTA>/ con la huella de la clave y versiones para no servir JS viejo de caché."""
    dst = docs / RUTA
    versiones = {}
    for nombre in ARCHIVOS:
        if nombre == "index.html":
            continue
        texto = (SRC / nombre).read_text(encoding="utf-8")
        versiones[nombre] = hashlib.sha256(texto.encode("utf-8")).hexdigest()[:10]
        write_text(dst / nombre, texto)
    # Música: un JSON por tema (lo genera juego_musica.py); musica.js los pide con ?v=<huella de todos>.
    musica = hashlib.sha256()
    for tema in sorted((SRC / "musica").glob("*.json")):
        texto = tema.read_text(encoding="utf-8")
        musica.update(tema.name.encode() + texto.encode("utf-8"))
        write_text(dst / "musica" / tema.name, texto)
    # Textos descargados para el tren de los sueños.
    obras = SRC / "obras"
    if obras.is_dir():
        for f in sorted(obras.glob("*.txt")):
            write_text(dst / "obras" / f.name, f.read_text(encoding="utf-8"))
    # Mapa de España para el viaje (lo genera AIRAM: manage.py mapas_carreteras).
    mundo = hashlib.sha256()
    for tramo in sorted((SRC / "mundo").glob("*.json")):
        texto = tramo.read_text(encoding="utf-8")
        mundo.update(tramo.name.encode() + texto.encode("utf-8"))
        write_text(dst / "mundo" / tramo.name, texto)
    # Portadas de carga (nucleo/portada.js): recortes de las páginas publicadas del cómic, se copian tal cual.
    for img in sorted((SRC / "portadas").glob("*.webp")):
        destino = dst / "portadas" / img.name
        destino.parent.mkdir(parents=True, exist_ok=True)
        if not destino.exists() or destino.read_bytes() != img.read_bytes():
            destino.write_bytes(img.read_bytes())
    # Competencias (las exporta AIRAM: manage.py competencias exportar): el mismo JSON que publica
    # /tecnologia/competencias/, para que el juego no dependa de otra ruta del sitio.
    competencias = (COMPETENCIAS).read_text(encoding="utf-8")
    write_text(dst / "competencias" / "competencias.json", competencias)
    # Niveles: todos en un solo script (window.CaravanNiveles), en orden de nombre de archivo.
    niveles = [json.loads(f.read_text(encoding="utf-8")) for f in sorted(NIVELES.glob("*.json"))] if NIVELES.is_dir() else []
    texto = ("// Niveles diseñados en Comic Stage (🎮 Niveles). Lo genera build_site.py: no se edita a mano.\n"
             f"window.CaravanNiveles = {json.dumps(niveles, ensure_ascii=False)};\n")
    versiones["niveles.js"] = hashlib.sha256(texto.encode("utf-8")).hexdigest()[:10]
    write_text(dst / "niveles.js", texto)
    # Sueños: el texto del cómic publicado, para que lo cuenten los personajes (window.CaravanSuenos).
    texto = ("// Sueños de la furgo: páginas del cómic publicado (content/comic/). Lo genera build_site.py: no se edita a mano.\n"
             f"window.CaravanSuenos = {json.dumps(suenos(), ensure_ascii=False)};\n")
    versiones["suenos.js"] = hashlib.sha256(texto.encode("utf-8")).hexdigest()[:10]
    write_text(dst / "suenos.js", texto)
    sprites_v = copiar_sprites(dst)
    build_juego_3d(docs, write_text, mundo.hexdigest()[:10], versiones, sprites_v)
    html = (SRC / "index.html").read_text(encoding="utf-8").replace("__CLAVE_SHA256__", huella(CLAVE))
    html = html.replace("__MUSICA_V__", musica.hexdigest()[:10]).replace("__MUNDO_V__", mundo.hexdigest()[:10])
    html = html.replace("__COMPETENCIAS_V__", hashlib.sha256(competencias.encode("utf-8")).hexdigest()[:10])
    html = html.replace("__SPRITES_V__", sprites_v)
    for nombre, v in versiones.items():
        html = html.replace(f'"{nombre}"', f'"{nombre}?v={v}"')
    return write_text(dst / "index.html", html)


def copiar_sprites(dst: Path) -> str:
    """Sprites dibujados a mano (juego_sprites.py importar): sprites/propios.json + propios.png, tal cual.

    Devuelve su versión para la caché, o '' si no hay ninguno (nucleo/sprites.js entonces ni los pide)."""
    origen = SRC / "sprites"
    js, png = origen / "propios.json", origen / "propios.png"
    if not js.is_file() or not png.is_file() or not json.loads(js.read_text(encoding="utf-8")).get("marcos"):
        return ""
    v = hashlib.sha256()
    for f in (js, png):
        datos = f.read_bytes()
        v.update(datos)
        destino = dst / "sprites" / f.name
        destino.parent.mkdir(parents=True, exist_ok=True)
        if not destino.exists() or destino.read_bytes() != datos:
            destino.write_bytes(datos)
    return v.hexdigest()[:10]


def build_juego_3d(docs: Path, write_text, mundo_v: str, versiones_2d: dict | None = None, sprites_v: str = "") -> Path:
    """La demo 3D en docs/<RUTA>/3d/: los archivos tal cual, con la huella de la clave y versiones contra la caché.

    Comparte con el juego datos.js, nucleo/partida.js y cielo.js (la partida y el reloj): los pide con la versión del 2D.
    """
    dst = docs / RUTA / "3d"
    versiones = {}
    for nombre in ARCHIVOS_3D:
        if nombre == "index.html":
            continue
        texto = (SRC_3D / nombre).read_text(encoding="utf-8")
        versiones[nombre] = hashlib.sha256(texto.encode("utf-8")).hexdigest()[:10]
        write_text(dst / nombre, texto)
    html = (SRC_3D / "index.html").read_text(encoding="utf-8").replace("__CLAVE_SHA256__", huella(CLAVE))
    # el relieve (lo genera juego_relieve.py): una imagen, se copia tal cual
    relieve = (SRC / RELIEVE).read_bytes()
    destino = docs / RUTA / RELIEVE
    destino.parent.mkdir(parents=True, exist_ok=True)
    if not destino.exists() or destino.read_bytes() != relieve:
        destino.write_bytes(relieve)
    html = html.replace("__MUNDO_ARCHIVO__", MUNDO_3D).replace("__MUNDO_V__", mundo_v)
    html = html.replace("__RELIEVE_V__", hashlib.sha256(relieve).hexdigest()[:10])
    html = html.replace("__SPRITES_V__", sprites_v)
    for nombre in ("conduce3d.css", "conduce3d.js"):
        html = html.replace(f'"{nombre}"', f'"{nombre}?v={versiones[nombre]}"')
    for nombre, v in (versiones_2d or {}).items():
        html = html.replace(f'"../{nombre}"', f'"../{nombre}?v={v}"')
    return write_text(dst / "index.html", html)
