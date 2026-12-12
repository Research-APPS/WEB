"""Logo de WTF en pixel art (32×32): panda con pañuelo verde, lengua fuera, peineta y cartel de madera."""
import math, sys
N = 32
g = [['.'] * N for _ in range(N)]
def put(x, y, c):
    if 0 <= x < N and 0 <= y < N: g[y][x] = c
def elipse(cx, cy, rx, ry, c):
    for y in range(N):
        for x in range(N):
            if ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1: put(x, y, c)
# cuerpo (hombros negros)
elipse(16, 27, 12.5, 7, 'B')
# orejas
elipse(6.5, 5, 3.4, 3.4, 'B'); elipse(22.5, 4.5, 3.4, 3.4, 'B')
# cabeza
elipse(14.5, 12.5, 9.8, 8.6, 'W')
for x in range(6, 24): put(x, 19, 'w') if g[19][x] == 'W' else None
# manchas de los ojos (inclinadas: cejas de malote)
elipse(10, 11.6, 2.8, 2.1, 'B'); elipse(19, 11.6, 2.8, 2.1, 'B')
put(10, 11, 'W'); put(9, 11, 'W')                     # ojo abierto
for x in (18, 19, 20): put(x, 12, 'W')                 # guiño
put(18, 11, 'W')
# nariz y boca
for x in (14, 15): put(x, 14, 'K')
put(14, 15, 'K'); put(15, 15, 'K')
for x in (12, 13): put(x, 16, 'K')
for x in (16, 17): put(x, 16, 'K')
put(11, 15, 'K'); put(18, 15, 'K')
for x in (13, 14, 15, 16): put(x, 17, 'P')
for x in (14, 15): put(x, 18, 'P')
put(14, 17, 'p'); put(14, 18, 'p')
# brote en la cabeza
for (x, y) in [(13, 3), (13, 2), (12, 1), (11, 1), (14, 1), (15, 0), (16, 0), (12, 2), (14, 2), (15, 1)]: put(x, y, 'Y')
put(13, 4, 'g'); put(12, 2, 'g')
# pañuelo verde
for y in range(20, 27):
    a = 6 + (y - 20) * 1.55
    for x in range(N):
        if a <= x + .5 <= N - a: put(x, y, 'G')
for x in range(N):
    if g[20][x] == 'G': put(x, 20, 'g')
put(15, 22, 'W'); put(16, 22, 'W'); put(16, 23, 'W'); put(15, 23, 'Y')   # hoja en el pañuelo
# pata con la peineta (a la derecha)
def pata(c):
    for y in range(9, 16): put(26, y, c); put(27, y, c)
    for y in range(15, 22):
        for x in range(24, 30): put(x, y, c)
for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
    orig = [r[:] for r in g]
    for y in range(N):
        for x in range(N):
            pass
# aro negro alrededor de la pata
for y in range(8, 23):
    for x in range(23, 31):
        if (25 <= x <= 28 and 8 <= y <= 16) or (23 <= x <= 30 and 14 <= y <= 22): put(x, y, 'K')
pata('B')
put(24, 15, 'K'); put(29, 15, 'K')
for x in (24, 25): put(x, 16, 'b')
for x in (28, 29): put(x, 16, 'b')
# cartel de madera
for y in range(25, 32):
    for x in range(1, 31): put(x, y, 'R')
for x in range(1, 31): put(x, 25, 'r'); put(x, 31, 'r')
for y in range(25, 32): put(1, y, 'r'); put(30, y, 'r')
LET = {'W': ["X...X", "X...X", "X.X.X", "XX.XX", "X...X"],
       'T': ["XXXXX", "..X..", "..X..", "..X..", "..X.."],
       'F': ["XXXX", "X...", "XXX.", "X...", "X..."]}
x0 = 8
for ch in "WTF":
    for dy, fila in enumerate(LET[ch]):
        for dx, v in enumerate(fila):
            if v == 'X': put(x0 + dx, 26 + dy, 'C')
    x0 += len(LET[ch][0]) + 1
# contorno negro
orig = [r[:] for r in g]
for y in range(N):
    for x in range(N):
        if orig[y][x] != '.': continue
        if any(0 <= x + dx < N and 0 <= y + dy < N and orig[y + dy][x + dx] not in '.K'
               for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            g[y][x] = 'K'
filas = [''.join(r) for r in g]
PAL = {'K': '#16121c', 'W': '#f4efe2', 'w': '#cfc6b4', 'B': '#2a2530', 'b': '#4a4352', 'G': '#4caf3a', 'g': '#2e7d32',
       'P': '#ff7aa2', 'p': '#c94f78', 'Y': '#9ccc4a', 'R': '#9a6431', 'r': '#5d3a1a', 'C': '#f6ead0'}
print('\n'.join(filas))
if len(sys.argv) > 1:
    from PIL import Image
    esc = int(sys.argv[2]) if len(sys.argv) > 2 else 16
    im = Image.new('RGBA', (N * esc, N * esc), (0, 0, 0, 0))
    px = im.load()
    for y, f in enumerate(filas):
        for x, c in enumerate(f):
            if c == '.': continue
            h = PAL[c].lstrip('#'); col = tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
            for yy in range(esc):
                for xx in range(esc): px[x * esc + xx, y * esc + yy] = col
    im.save(sys.argv[1])
