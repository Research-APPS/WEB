"""CAR(A)VAN: convierte las partituras de Radio Micelio en música de consola portátil de 1999.

Lee los MusicXML y Guitar Pro 5 de `RADIO_MICELIO/MUSIC/` y los arregla para los cuatro canales del chip de sonido
de aquellas consolas, que `juego_src/caravan/musica.js` toca con Web Audio:

- p1: onda cuadrada, la melodía (voz, o la línea de arriba de la guitarra, subida una octava).
- p2: onda cuadrada más fina, los acordes en arpegio rápido (el truco de la época para tocar acordes con un canal).
- w: canal de onda, el bajo.
- n: ruido, la batería (bombo, caja, charles, platillo).

Escribe un JSON pequeño por tema en `juego_src/caravan/musica/`. No se ejecuta en `build_site.py`: se lanza a mano
cuando cambian las partituras (`python3 juego_musica.py`). Los .gp5 necesitan PyGuitarPro (`pip install pyguitarpro`).

Formato de cada JSON (tiempos en milisegundos, notas en MIDI):
  p1, w: [Δinicio, duración, nota, Δinicio, duración, nota, …]   (Δinicio: desde el inicio de la nota anterior)
  p2:    [Δinicio, duración, k, nota1 … notak, …]
  n:     [Δinicio, golpe, …]   golpe: 0 bombo · 1 caja · 2 charles · 3 platillo
"""
from __future__ import annotations

import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).parent
MUSIC = ROOT.parent.parent / "MUSIC"
DST = ROOT / "juego_src" / "caravan" / "musica"

# id → archivo, y qué parte hace cada papel en los MusicXML de banda.
TEMAS = {
    "magnosfiera": {"titulo": "Magnosfiera Local", "archivo": "Magnosfiera Local (2).xml",
                    "partes": {"guitarra": "P1", "bajo": "P2", "bateria": "P3", "voz": "P5"}},
    "vaquero": {"titulo": "El Vaquero Atómico", "archivo": "El Vaquero Atómico (1).gp5"},
    "jhonny": {"titulo": "Jhonny Eres un Mierdas", "archivo": "Jhonny Eres un Mierdas (1).gp5"},
    "kale": {"titulo": "Kale Barroko", "archivo": "KALE BARROKO (1).gp5"},
    "mdma": {"titulo": "MDMA", "archivo": "MDMA.gp5"},
}

# Batería del MusicXML exportado de Guitar Pro: posición en el pentagrama → golpe.
BATERIA = {"C3": 0, "E3": 1, "F3": 2, "D4": 2, "G4": 3, "A4": 3, "A3": 3}


# ------------------------------------------------------------------ lectura: compases con eventos en negras

class Compas:
    def __init__(self, largo):
        self.largo = largo          # en negras
        self.eventos = {}           # papel → [(inicio, duración, [notas], ligada)]
        self.tempo = None           # bpm que empieza en este compás
        self.abre = False
        self.cierra = 0             # veces que se toca en total al cerrar la repetición (0 = no cierra)


def leer_xml(ruta, partes):
    raiz = ET.parse(ruta).getroot()
    por_id = {p.get("id"): p for p in raiz.findall("part")}
    principal = por_id[partes.get("guitarra", next(iter(por_id)))]
    compases = []
    for m in principal.findall("measure"):
        c = Compas(0)
        for r in m.iter("repeat"):
            if r.get("direction") == "forward":
                c.abre = True
            else:
                c.cierra = int(r.get("times") or 2)
        for s in m.iter("sound"):
            if s.get("tempo"):
                c.tempo = float(s.get("tempo"))
                break
        compases.append(c)
    for papel, pid in partes.items():
        divisiones = 1
        for i, m in enumerate(por_id[pid].findall("measure")):
            t, ultimo, evs = 0, 0, []
            for a in m.findall("attributes"):
                if a.findtext("divisions"):
                    divisiones = int(a.findtext("divisions"))
            for el in m:
                if el.tag == "backup":
                    t -= int(el.findtext("duration"))
                elif el.tag == "forward":
                    t += int(el.findtext("duration"))
                elif el.tag == "note":
                    if el.find("grace") is not None:
                        continue
                    d = int(el.findtext("duration") or 0)
                    if el.find("chord") is not None:
                        inicio = ultimo
                    else:
                        inicio = t
                        t += d
                    ultimo = inicio
                    nota = None
                    if el.find("pitch") is not None:
                        nota = midi(el.findtext("pitch/step"), int(el.findtext("pitch/octave")), float(el.findtext("pitch/alter") or 0))
                    elif el.find("unpitched") is not None:
                        nota = BATERIA.get(el.findtext("unpitched/display-step") + el.findtext("unpitched/display-octave"))
                    if nota is None:
                        continue
                    ligada = any(x.get("type") == "stop" for x in el.findall("tie"))
                    if evs and el.find("chord") is not None and evs[-1][0] == inicio / divisiones:
                        evs[-1][2].append(nota)
                    else:
                        evs.append((inicio / divisiones, d / divisiones, [nota], ligada))
            compases[i].eventos[papel] = evs
            compases[i].largo = max(compases[i].largo, t / divisiones)
    return compases


def midi(paso, octava, alter=0):
    return 12 * (octava + 1) + {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[paso] + int(alter)


def leer_gp5(ruta):
    try:
        import guitarpro
    except ImportError:
        sys.exit("Para los .gp5 hace falta PyGuitarPro: pip install pyguitarpro")
    cancion = guitarpro.parse(str(ruta))
    pista = next(t for t in cancion.tracks if not t.isPercussionTrack)
    cuerdas = {s.number: s.value for s in pista.strings}
    compases = []
    tempo_inicial = float(cancion.tempo)
    for m in pista.measures:
        h = m.header
        c = Compas(h.length / 960)
        c.abre = h.isRepeatOpen
        c.cierra = h.repeatClose + 1 if h.repeatClose >= 0 else 0
        evs = []
        for voz in m.voices:
            for b in voz.beats:
                mix = b.effect.mixTableChange
                if mix and mix.tempo and c.tempo is None:
                    c.tempo = float(mix.tempo.value)
                notas = [cuerdas[n.string] + n.value for n in b.notes if n.type.name in ("normal", "tie")]
                if not notas:
                    continue
                ligada = all(n.type.name == "tie" for n in b.notes if n.type.name in ("normal", "tie"))
                evs.append(((b.start - h.start) / 960, b.duration.time / 960, sorted(notas), ligada))
        c.eventos["guitarra"] = sorted(evs)
        compases.append(c)
    if compases and compases[0].tempo is None:
        compases[0].tempo = tempo_inicial
    return compases


# ------------------------------------------------------------------ repeticiones y tiempo

def desplegar(compases):
    """Orden en que suenan los compases, con las repeticiones (sin casillas de 1.ª/2.ª, que estos temas no usan).
    Una repetición sin inicio marcado vuelve al principio o al compás siguiente a la repetición anterior."""
    orden, i, inicio, hechas = [], 0, 0, {}
    while i < len(compases):
        c = compases[i]
        if c.abre:
            inicio = i
        orden.append(i)
        if c.cierra:
            k = hechas.get(i, 1)
            if k < c.cierra:
                hechas[i] = k + 1
                i = inicio
                continue
            hechas[i] = 1
            inicio = i + 1
        i += 1
    return orden


def linea_de_tiempo(compases):
    """Devuelve [(compás, inicio_ms, ms_por_negra)] en el orden en que suenan, y la duración total."""
    bpm, t, out = compases[0].tempo or 120.0, 0.0, []
    for i in desplegar(compases):
        c = compases[i]
        if c.tempo:
            bpm = c.tempo
        negra = 60000.0 / bpm
        out.append((c, t, negra))
        t += c.largo * negra
    return out, t


# ------------------------------------------------------------------ arreglo para los cuatro canales

def subir(nota, minimo, maximo):
    while nota < minimo:
        nota += 12
    while nota > maximo:
        nota -= 12
    return nota


def arreglar(compases, banda):
    linea, total = linea_de_tiempo(compases)
    p1, p2, w, n = [], [], [], []

    def poner(lista, ini, dur, valor, ligada):
        if ligada and lista and lista[-1][2] == valor and abs(lista[-1][0] + lista[-1][1] - ini) < 30:
            lista[-1][1] += dur                       # nota ligada: se alarga la anterior
        else:
            lista.append([ini, dur, valor])

    for c, t0, negra in linea:
        ms = lambda q: t0 + q * negra   # noqa: E731
        voz = c.eventos.get("voz") or []
        for ini, dur, notas, lig in voz:
            poner(p1, ms(ini), dur * negra, subir(notas[-1], 62, 86), lig)
        for ini, dur, notas, lig in c.eventos.get("guitarra") or []:
            a, d = ms(ini), dur * negra
            distintas = sorted(set(notas))
            if len(distintas) >= 2:
                acorde = sorted({subir(x, 55, 79) for x in distintas})
                if len(acorde) == 1:
                    acorde.append(acorde[0] + 12)
                poner(p2, a, d, tuple(acorde), lig)
            elif not banda:
                poner(p2, a, d, (subir(distintas[0], 55, 79),), lig)
            if not voz:                               # sin voz, la guitarra lleva la melodía
                poner(p1, a, d, subir(distintas[-1], 64 if len(distintas) > 1 else 60, 86), lig)
            if not banda:
                poner(w, a, d, subir(distintas[0], 36, 52), lig)
        for ini, dur, notas, lig in c.eventos.get("bajo") or []:
            poner(w, ms(ini), dur * negra, subir(notas[0], 36, 55), lig)
        golpes = c.eventos.get("bateria")
        if golpes:
            for ini, _dur, notas, _lig in golpes:
                for g in sorted(set(notas)):
                    n.append([ms(ini), g])
        elif not banda and c.eventos.get("guitarra"):
            # Los temas de solo guitarra no traen batería: se le pone un ritmo básico (bombo, caja y charles).
            pulsos = int(round(c.largo))
            for b in range(pulsos):
                n.append([ms(b), 0 if b % 2 == 0 else 1])
                n.append([ms(b + 0.5), 2])
    return {"p1": p1, "p2": p2, "w": w, "n": n}, total


def comprimir(canales, total, titulo):
    def plano(lista, conv):
        out, previo = [], 0
        for ev in sorted(lista, key=lambda e: e[0]):
            ini = int(round(ev[0]))
            out.append(ini - previo)
            previo = ini
            out.extend(conv(ev))
        return out

    return {
        "titulo": titulo,
        "dur": int(round(total)),
        "p1": plano(canales["p1"], lambda e: [max(30, int(round(e[1]))), e[2]]),
        "p2": plano(canales["p2"], lambda e: [max(30, int(round(e[1]))), len(e[2]), *e[2]]),
        "w": plano(canales["w"], lambda e: [max(30, int(round(e[1]))), e[2]]),
        "n": plano(canales["n"], lambda e: [e[1]]),
    }


def convertir(id_, tema):
    ruta = MUSIC / tema["archivo"]
    banda = "partes" in tema
    compases = leer_xml(ruta, tema["partes"]) if banda else leer_gp5(ruta)
    canales, total = arreglar(compases, banda)
    datos = comprimir(canales, total, tema["titulo"])
    DST.mkdir(parents=True, exist_ok=True)
    salida = DST / f"{id_}.json"
    salida.write_text(json.dumps(datos, separators=(",", ":")), encoding="utf-8")
    print(f"{id_}: {total / 1000:.0f} s, {salida.stat().st_size // 1024} KB "
          f"(p1 {len(canales['p1'])}, p2 {len(canales['p2'])}, w {len(canales['w'])}, n {len(canales['n'])})")


if __name__ == "__main__":
    for id_, tema in TEMAS.items():
        if len(sys.argv) > 1 and id_ not in sys.argv[1:]:
            continue
        convertir(id_, tema)
