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

ARCHIVOS = ("index.html", "caravan.css", "datos.js", "terminal.js", "aventura.js", "pelea.js", "ajedrez.js", "musica.js", "mando_ps3.js", "ecosim.js", "viaje.js", "sensores.js", "competencias.js", "cielo.js", "pantallas.js", "motor.js")


def huella(texto: str) -> str:
    return hashlib.sha256(texto.strip().lower().encode("utf-8")).hexdigest()


def juego_html() -> str:
    """El enlace al juego en la portada de Lore (/comic/). El texto es el del autor."""
    return (f'<section class="roster-section" id="videojuego"><div class="section-heading"><h2>Videojuego</h2></div>'
            f'<a class="spotlight" href="/{RUTA}/"><div><h2>CAR(A)VAN</h2>'
            f'<p>La contraseña la tendrás si compras el cómic.</p></div><span aria-hidden="true">↗</span></a></section>')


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
    # Mapa de España para el viaje (lo genera AIRAM: manage.py mapas_carreteras).
    mundo = hashlib.sha256()
    for tramo in sorted((SRC / "mundo").glob("*.json")):
        texto = tramo.read_text(encoding="utf-8")
        mundo.update(tramo.name.encode() + texto.encode("utf-8"))
        write_text(dst / "mundo" / tramo.name, texto)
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
    html = (SRC / "index.html").read_text(encoding="utf-8").replace("__CLAVE_SHA256__", huella(CLAVE))
    html = html.replace("__MUSICA_V__", musica.hexdigest()[:10]).replace("__MUNDO_V__", mundo.hexdigest()[:10])
    html = html.replace("__COMPETENCIAS_V__", hashlib.sha256(competencias.encode("utf-8")).hexdigest()[:10])
    for nombre, v in versiones.items():
        html = html.replace(f'"{nombre}"', f'"{nombre}?v={v}"')
    return write_text(dst / "index.html", html)
