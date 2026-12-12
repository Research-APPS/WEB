"""Servidor local para probar CAR(A)VAN con hitos y registro de pruebas.

Sirve docs/ como `python3 -m http.server` y además:

- /__pruebas/pruebas.js y /__pruebas/hitos.js: el panel de hitos (desde juego_src/caravan/pruebas/, nunca en docs/).
- /__pruebas/registro: GET devuelve el registro; POST {hito, comprobacion, texto, titulo, estado, nota} lo actualiza
  en juego_src/caravan/pruebas/registro.json, con la fecha y la versión del juego (commit y si había cambios sin subir).

Uso: python3 probar_juego.py [puerto]   →   http://127.0.0.1:8765/j/caravan-je2y4r18/
Solo escucha en 127.0.0.1.
"""

from __future__ import annotations

import json
import subprocess
import sys
import threading
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
DOCS = RAIZ / "docs"
PRUEBAS = RAIZ / "juego_src" / "caravan" / "pruebas"
REGISTRO = PRUEBAS / "registro.json"
ESTADOS = {"ok", "falla", "pendiente"}
MAX_CUERPO = 8_000
cerrojo = threading.Lock()


def version() -> str:
    """Commit actual y «+cambios» si el código del juego tiene cambios sin commit."""
    try:
        commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=RAIZ, capture_output=True, text=True,
                                timeout=5).stdout.strip()
        sucio = subprocess.run(["git", "status", "--porcelain", "--", "juego_src/caravan", ":!juego_src/caravan/pruebas"],
                               cwd=RAIZ, capture_output=True, text=True, timeout=5).stdout.strip()
        return f"{commit}{'+cambios' if sucio else ''}" if commit else ""
    except (OSError, subprocess.SubprocessError):
        return ""


def leer_registro() -> dict:
    try:
        datos = json.loads(REGISTRO.read_text(encoding="utf-8"))
        datos.setdefault("comprobaciones", {})
        datos.setdefault("historial", [])
        return datos
    except FileNotFoundError:
        return {"comprobaciones": {}, "historial": []}
    except json.JSONDecodeError as e:
        return {"comprobaciones": {}, "historial": [], "error": f"registro.json no se puede leer: {e}"}


def anotar(entrada: dict) -> dict:
    hito, comp = str(entrada.get("hito", ""))[:60], str(entrada.get("comprobacion", ""))[:60]
    estado = entrada.get("estado")
    if not hito or not comp or estado not in ESTADOS:
        raise ValueError("faltan hito, comprobacion o un estado válido (ok, falla, pendiente)")
    marca = {
        "hito": hito, "titulo": str(entrada.get("titulo", ""))[:120], "texto": str(entrada.get("texto", ""))[:300],
        "estado": estado, "nota": str(entrada.get("nota", "")).strip()[:1000],
        "fecha": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"), "version": version(),
    }
    with cerrojo:
        datos = leer_registro()
        if "error" in datos:
            raise ValueError(datos["error"])
        datos["comprobaciones"][f"{hito}/{comp}"] = marca
        datos["historial"].append({k: marca[k] for k in ("fecha", "hito", "estado", "nota", "version")} | {"comprobacion": comp})
        datos["historial"] = datos["historial"][-2000:]
        temporal = REGISTRO.with_suffix(".tmp")
        temporal.write_text(json.dumps(datos, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        temporal.replace(REGISTRO)
    return datos


class Manejador(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, datos: dict, codigo: int = 200):
        cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_GET(self):
        ruta = self.path.split("?", 1)[0]
        if ruta == "/__pruebas/registro":
            return self._json(leer_registro())
        if ruta in ("/__pruebas/pruebas.js", "/__pruebas/hitos.js"):
            cuerpo = (PRUEBAS / ruta.rsplit("/", 1)[1]).read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(cuerpo)))
            self.end_headers()
            self.wfile.write(cuerpo)
            return None
        return super().do_GET()

    def do_POST(self):
        if self.path.split("?", 1)[0] != "/__pruebas/registro":
            return self.send_error(404)
        largo = int(self.headers.get("Content-Length") or 0)
        if not 0 < largo <= MAX_CUERPO:
            return self._json({"error": "cuerpo vacío o demasiado grande"}, 413)
        try:
            return self._json(anotar(json.loads(self.rfile.read(largo))))
        except (ValueError, json.JSONDecodeError) as e:
            return self._json({"error": str(e)}, 400)

    def log_message(self, formato, *args):
        if "/__pruebas/registro" in str(args[0] if args else "") or self.command == "POST":
            super().log_message(formato, *args)


def main():
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    servidor = ThreadingHTTPServer(("127.0.0.1", puerto), partial(Manejador, directory=str(DOCS)))
    print(f"CAR(A)VAN con hitos: http://127.0.0.1:{puerto}/j/caravan-je2y4r18/  (Ctrl+C para parar)")
    print(f"Registro de pruebas: {REGISTRO.relative_to(RAIZ)}")
    servidor.serve_forever()


if __name__ == "__main__":
    main()
