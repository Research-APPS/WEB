"""CAR(A)VAN: fases jugables del videojuego, en una ruta oculta con clave.

El juego es 100 % JS de cliente (canvas), como el Arcade y el Chess Lab. Las fuentes están en `juego_src/caravan/` y se
copian tal cual a `docs/<RUTA>/`. La página no lleva `<link rel="canonical">` (así `build_sitemap` no la lista),
lleva `noindex` y no se enlaza desde ninguna otra página: solo se llega por el QR del cómic.

Ojo: el repositorio es público, así que la ruta y la huella de la clave se pueden leer en el código. Es una «clave
tonta» para que no entre cualquiera que pase por ahí, no una protección de verdad.
"""
from __future__ import annotations

import hashlib
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "juego_src" / "caravan"

RUTA = "j/caravan-je2y4r18"     # lo que lleva el QR: https://www.radiomicelio.es/j/caravan-je2y4r18/
CLAVE = "furgo"                  # se compara sin mayúsculas ni espacios a los lados

ARCHIVOS = ("index.html", "caravan.css", "datos.js", "terminal.js", "aventura.js", "pelea.js", "ajedrez.js", "musica.js", "motor.js")


def huella(texto: str) -> str:
    return hashlib.sha256(texto.strip().lower().encode("utf-8")).hexdigest()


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
    html = (SRC / "index.html").read_text(encoding="utf-8").replace("__CLAVE_SHA256__", huella(CLAVE))
    html = html.replace("__MUSICA_V__", musica.hexdigest()[:10])
    for nombre, v in versiones.items():
        html = html.replace(f'"{nombre}"', f'"{nombre}?v={v}"')
    return write_text(dst / "index.html", html)
