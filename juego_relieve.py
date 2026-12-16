"""CAR(A)VAN 3D: el relieve del mapa de España, del Modelo Digital del Terreno del IGN.

Baja el MDT de paso de malla de 200 m (servicio WCS del IGN, `Elevacion4258_200`, ETRS89 geográficas) recortado a la
caja del mapa del juego (`juego_src/caravan/mundo/a5.json` → caja), y lo guarda como una imagen PNG ligera:

    juego_src/caravan/mundo/a5_relieve.png    ancho × alto = metros del mapa / PASO
    cada píxel: R = metros // 256, G = metros % 256, B = 255 si es dato del IGN y 0 si está rellenado

La proyección del mapa del juego es lineal en latitud y longitud (x al este, y al sur desde la esquina noroeste), igual
que la malla del MDT en ETRS89, así que basta con remuestrear. Lo que queda fuera de España (Portugal, al oeste de
Badajoz) no tiene datos: se rellena con la media de los vecinos, y el juego lo dice («relleno inventado»).

Licencia: CC BY 4.0 (Orden FOM/2807/2015). Mención obligatoria: «Obra derivada de MDT CC-BY 4.0 ign.es».

No se ejecuta en `build_site.py`: se lanza a mano cuando cambia la caja del mapa (`python3 juego_relieve.py`). Guarda
la descarga en `.cache/` para no volver a pedirla.
"""
from __future__ import annotations

import json
import struct
import sys
import urllib.request
import zlib
from array import array
from pathlib import Path

ROOT = Path(__file__).parent
MUNDO = ROOT / "juego_src" / "caravan" / "mundo" / "a5.json"
DST = ROOT / "juego_src" / "caravan" / "mundo" / "a5_relieve.png"
CACHE = ROOT / ".cache" / "mdt"
WCS = ("https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage"
       "&COVERAGEID=Elevacion4258_200&SUBSET=Lat({s},{n})&SUBSET=Long({w},{e})&FORMAT=image/tiff")
PASO = 300          # metros por píxel del PNG (a 200 m pesa el doble, 1,9 MB; 300 m bastan para puertos como Miravete)


def leer_tiff(datos: bytes) -> tuple[int, int, array, tuple[float, float, float, float]]:
    """TIFF sin comprimir de una banda de 16 bits (lo que sirve el WCS): ancho, alto, valores y georreferencia."""
    orden = "<" if datos[:2] == b"II" else ">"
    (ifd,) = struct.unpack(orden + "I", datos[4:8])
    (n,) = struct.unpack(orden + "H", datos[ifd:ifd + 2])
    TIPOS = {3: ("H", 2), 4: ("I", 4), 12: ("d", 8), 16: ("Q", 8)}
    etiquetas = {}
    for i in range(n):
        tag, tipo, cuenta, valor = struct.unpack(orden + "HHII", datos[ifd + 2 + i * 12: ifd + 14 + i * 12])
        if tipo not in TIPOS:
            continue
        fmt, tam = TIPOS[tipo]
        if cuenta * tam <= 4:
            crudo = datos[ifd + 10 + i * 12: ifd + 10 + i * 12 + cuenta * tam]
        else:
            crudo = datos[valor: valor + cuenta * tam]
        etiquetas[tag] = struct.unpack(orden + fmt * cuenta, crudo)
    ancho, alto = etiquetas[256][0], etiquetas[257][0]
    if etiquetas.get(259, (1,))[0] != 1 or etiquetas[258][0] != 16:
        sys.exit("El TIFF del IGN viene comprimido o no es de 16 bits: hay que ampliar este lector.")
    con_signo = etiquetas.get(339, (1,))[0] == 2
    valores = array("h" if con_signo else "H")
    for off, tam in zip(etiquetas[273], etiquetas[279]):
        valores.frombytes(datos[off: off + tam])
    if (orden == "<") != (sys.byteorder == "little"):
        valores.byteswap()
    escala, punto = etiquetas[33550], etiquetas[33922]          # ModelPixelScale, ModelTiepoint
    return ancho, alto, valores, (punto[3], punto[4], escala[0], escala[1])


def png(ancho: int, alto: int, filas: list[bytes]) -> bytes:
    """PNG RGB de 8 bits, sin perfiles de color (para que el navegador lea los valores tal cual)."""
    def trozo(tipo: bytes, cuerpo: bytes) -> bytes:
        return struct.pack(">I", len(cuerpo)) + tipo + cuerpo + struct.pack(">I", zlib.crc32(tipo + cuerpo) & 0xFFFFFFFF)
    crudo = b"".join(b"\x01" + f for f in filas)                 # filtro «Sub» en cada fila: comprime mejor
    return (b"\x89PNG\r\n\x1a\n" + trozo(b"IHDR", struct.pack(">IIBBBBB", ancho, alto, 8, 2, 0, 0, 0))
            + trozo(b"IDAT", zlib.compress(crudo, 9)) + trozo(b"IEND", b""))


def main() -> None:
    mundo = json.loads(MUNDO.read_text(encoding="utf-8"))
    s, w, n, e = mundo["caja"]
    mx, my = mundo["metros"]
    CACHE.mkdir(parents=True, exist_ok=True)
    tif = CACHE / f"mdt200_{s}_{w}_{n}_{e}.tif"
    if not tif.exists():
        url = WCS.format(s=s, n=n, w=w, e=e)
        print("Bajando el MDT200 del IGN…", url)
        with urllib.request.urlopen(url, timeout=300) as r:
            tif.write_bytes(r.read())
    ancho, alto, v, (lng0, lat0, dlng, dlat) = leer_tiff(tif.read_bytes())
    print(f"MDT: {ancho}×{alto}, origen {lng0}, {lat0}, paso {dlng:.6f}° × {dlat:.6f}°")

    W, H = round(mx / PASO), round(my / PASO)
    alt = [0.0] * (W * H)
    dato = bytearray(W * H)
    for j in range(H):
        lat = n - (j + 0.5) * PASO / my * (n - s)
        fy = (lat0 - lat) / dlat - 0.5
        y0 = min(alto - 2, max(0, int(fy))); ty = min(1.0, max(0.0, fy - y0))
        for i in range(W):
            lng = w + (i + 0.5) * PASO / mx * (e - w)
            fx = (lng - lng0) / dlng - 0.5
            x0 = min(ancho - 2, max(0, int(fx))); tx = min(1.0, max(0.0, fx - x0))
            a, b = v[y0 * ancho + x0], v[y0 * ancho + x0 + 1]
            c, d = v[(y0 + 1) * ancho + x0], v[(y0 + 1) * ancho + x0 + 1]
            if min(a, b, c, d) <= 0:                            # sin dato (fuera de España): se rellena luego
                continue
            alt[j * W + i] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty
            dato[j * W + i] = 1
    # Relleno: cada hueco toma la media de los vecinos con valor, por capas desde el borde de lo conocido.
    hueco = [k for k in range(W * H) if not dato[k]]
    tiene = bytearray(dato)
    while hueco:
        quedan, nuevos = [], []
        for k in hueco:
            i, j = k % W, k // W
            suma = cuenta = 0
            for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                ii, jj = i + di, j + dj
                if 0 <= ii < W and 0 <= jj < H and tiene[jj * W + ii]:
                    suma += alt[jj * W + ii]; cuenta += 1
            if cuenta:
                nuevos.append((k, suma / cuenta))
            else:
                quedan.append(k)
        if not nuevos:
            break
        for k, h in nuevos:
            alt[k] = h; tiene[k] = 1
        hueco = quedan
    filas = []
    for j in range(H):
        f = bytearray(W * 3)
        antes = (0, 0, 0)
        for i in range(W):
            m = max(0, min(65535, round(alt[j * W + i])))
            px = (m >> 8, m & 255, 255 if dato[j * W + i] else 0)
            # filtro Sub: cada byte menos el del píxel de la izquierda
            f[i * 3: i * 3 + 3] = bytes(((px[q] - antes[q]) & 255) for q in range(3))
            antes = px
        filas.append(bytes(f))
    DST.write_bytes(png(W, H, filas))
    rellenos = W * H - sum(dato)
    print(f"{DST.relative_to(ROOT)}: {W}×{H} px de {PASO} m, {DST.stat().st_size / 1024:.0f} KB; "
          f"{min(alt):.0f}–{max(alt):.0f} m; rellenado (sin dato del IGN): {rellenos / (W * H) * 100:.1f} %")


if __name__ == "__main__":
    main()
