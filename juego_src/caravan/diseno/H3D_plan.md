# CAR(A)VAN 3D · plan para llevar todo el juego a 3D

Estado a 2026-12-15. Parte de la demo de conducción (`juego_src/caravan3d/`, commit de51ad1) y del inventario de
`H0_auditoria.md`. Las decisiones de la sección 1 y el relieve los decidió el autor el 2026-12-15.

## 0. Principios

1. **Un solo juego, una sola partida.** El 3D no es otro juego: es otra forma de ver y jugar el mismo mundo. La partida
   (`caravan-partida-v1`) pasa a v3 y la leen las dos vistas, así que se puede cambiar de una a otra sin perder nada.
2. **El 2D sigue funcionando hasta que el 3D lo iguala**, fase a fase. Nada se borra del 2D mientras la parte
   equivalente del 3D no esté probada en un móvil de verdad.
3. **Los datos no se duplican.** `datos.js` (mapas, diálogos, flags, recados, encuentros…), `competencias.json`,
   `mundo/*.json` y los niveles de Comic Stage valen para las dos vistas. Se diseña una vez y se ve en 2D y en 3D.
4. **Separar reglas y dibujo.** Hoy `motor.js` (3.900 líneas) mezcla qué pasa con cómo se dibuja. Se parte en un núcleo
   (estado, reglas, flags, partida) y vistas (2D canvas, 3D three.js). Así cada mecánica se escribe una sola vez.
5. **El viaje es el juego.** Del documento de diseño: veinte minutos sin misión principal tienen que ser divertidos.
   Antes de multiplicar sitios, una gasolinera, un campamento WTF y una ciudad muy buenos, que luego sirvan de plantilla.
6. **Lo de siempre.** Solo datos verificados (lo inventado se dice y se marca), nada de recursos de otros juegos,
   autoría pública «Sísmico», y todo probado en el navegador, en escritorio y en móvil, con hitos y tests.

## 1. Decisiones de arte y cámara (decididas el 2026-12-15)

| Tema | Decisión | Por qué | Descartado |
|---|---|---|---|
| Personajes | **Sprites pixelados de cara a la cámara** (billboards), sacados de los dibujos actuales (`dibujarPersona`, perro, conejos…) a textura, con 4 direcciones y paso | Conserva el estilo y el trabajo hecho; barato en el móvil | Modelos low-poly (más trabajo, otro estilo); vóxel |
| Edificios y ciudad | **Bloques low-poly con colores planos** (como la demo), texturas de píxel en fachadas y rótulos | Encaja con los sprites; ligero | Texturas realistas (pesan y chocan con el pixel art) |
| Cámara en coche | Detrás (la de la demo), lejana y capó | Ya probada | — |
| Cámara a pie | **Tercera persona alta, a unos 45°**, que gira con el joystick derecho o arrastrando | El sigilo necesita ver a los vigilantes y sus conos | Detrás del hombro (peor para el sigilo); cenital 3D (casi como el 2D) |
| Escenas (pelea, ajedrez, terminal, despiece, aventura, móvil, mapa, competencias, cielo, sueños, meditación) | **Se quedan en 2D, encima del 3D**, tal cual | Ya funcionan y son minijuegos o pantallas; rehacerlas no mejora el juego | Pelea en 3D más adelante (fase 9, opcional) |

## 2. Mundo: qué es real y qué se genera

| Capa | Hoy | Plan |
|---|---|---|
| Carreteras del Estado (A-, AP-, N-, rondas M-) | OSM simplificado, un eje por autovía | Igual, más los **enlaces** de cada salida |
| Enlaces de autovía (`motorway_link`, `trunk_link`) | No hay (el 2D se inventa los ramales de Badajoz) | **De OSM** |
| Glorietas (`junction=roundabout`) | Inventadas en el 2D | **De OSM** |
| Secundarias (autonómicas y provinciales) | No hay | **De OSM** (`primary`/`secondary`/`tertiary` con ref): el 70 % pasa a ser real |
| Caminos (`track`) | Inventados en la demo | **De OSM**, por trozos; los inventados solo donde OSM no tenga |
| Calles de pueblos y ciudades | Inventadas (manzanas) | **Calles principales de OSM** por trozos; manzanas generadas entre ellas |
| Gasolineras | Punto de OSM, una cada 9 km | Todas las del tramo, con sus **accesos** (`highway=service` que llega al `amenity=fuel`) |
| Relieve | Plano | **Relieve real del MDT del IGN** (decidido). Comprobado el 2026-12-15: los datos del IGN/CNIG son CC BY 4.0 (Orden FOM/2807/2015; [condiciones del IGN](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf)); el MDT05 lleva «CC BY 4.0 SCNE» en su ficha INSPIRE, y hay un servicio WCS del MDT a 1000, 500, 200, 25 y 5 m ([ficha INSPIRE](https://inspire-geoportal.ec.europa.eu/srv/api/records/spaignwcs_mdt)). Mención: «Obra derivada de MDT CC-BY 4.0 ign.es». Antes de publicar, confirmar la ficha del producto elegido (MDT200 o MDT25) en el centro de descargas del CNIG |
| Ríos | Línea de OSM y ancho inventado | Igual; ancho de OSM (`width`) cuando lo tenga |
| Edificios, árboles, charcos | Generados | Generados, salvo **edificios de OSM** (`building`) en la ciudad modelo, si no pesan demasiado |
| Badajoz barrio/centro, InventRolla, nave, interiores | Mapas de casillas diseñados (ficción) | **Se extruyen a 3D** (ver fase 5) y se colocan en su ciudad, entrando por su acceso |

**Cómo se carga.** El mapa base (`a5.json`, 166 KB) se queda igual. Lo nuevo va en **trozos de 10 × 10 km**, del tipo
`mundo/a5/x12_y20.json`. Los genera AIRAM y el juego los pide al acercarse. Así el tramo crece sin hacer más pesada la
primera carga, y más adelante se pueden añadir otros tramos de España (A-4, A-66…) con el mismo formato.

**Dónde se hace.** Se amplía `airam-app/mapas_app/management/commands/mapas_carreteras.py` con un
`--trozos`, usando la caché de Overpass que ya tiene. Las consultas solo llevan coordenadas.

## 3. Arquitectura

```
juego_src/caravan/
  datos.js, recados.js, competencias.js, cielo.js, ecosim.js, musica.js …   ← compartidos (sin cambios de formato)
  nucleo/            ← NUEVO: estado, reglas, flags, partida v3, reloj, huella, dinero, daño, recados, INABA lógico
  vista2d/           ← lo que hoy dibuja motor.js y viaje.js (se mueve, no se reescribe)
  vista3d/           ← la demo crece aquí: mundo3d, furgo, gente (billboards), ciudad (extrusión), cámara, efectos
  escenas/           ← pelea, ajedrez, terminal, aventura, subsuelo, pantallas: capa 2D encima de cualquier vista
```

- **El núcleo no dibuja**: expone el estado y recibe órdenes («acelera», «habla con», «entra por la puerta»).
- **Cada vista lee el estado** y lo pinta; la 3D usa coordenadas del mundo en metros (las del 2D, por la escala k).
- **Elegir vista**: un botón en el menú («Vista 2D / 3D») y `?vista=2d` para las pruebas. Por defecto, 3D cuando
  una fase esté a la par; hasta entonces, 2D.
- **Hitos y tests**: el panel de hitos carga una partida y abre la vista que toque; cada fase añade hitos 3D.
- **three.js** sin minificar pesa 2,1 MB (450 KB comprimido). Hay que permitir una vez el empaquetador (esbuild) para
  dejarlo en unos 600 KB (150 KB comprimido). **Pendiente de permiso** (se bloqueó al intentar descargarlo).

## 4. Fases

Cada fase acaba con: probada en el navegador (escritorio y móvil), hitos, tests, fila en `H0_auditoria.md`, commit
y push cuando lo digas. El número de sesiones es orientativo.

### Fase 0 · Cimientos (1–2 sesiones)
- Partida v3 compartida (migra v1/v2), selector de vista, `?vista=2d|3d`.
- Separar el núcleo: primero lo que comparten carretera y ciudad (reloj, dinero, huella, daño, flags, recados, guardar).
- Medidor de fps y presupuesto: 30 fps en un móvil medio. **Probar la demo en un móvil de verdad** antes de seguir.
- three.js empaquetado (si se permite) y carga por trozos del mundo.

**Estado (2026-12-15).** Hecho:
- `nucleo/partida.js` (`window.CaravanPartida`): una sola partida para las dos vistas. Sigue en formato v1/v2; la v3 se
  hará cuando la 3D tenga que guardar algo más que la furgo y la hora.
- Puente: «🧪 3D» guarda y abre la 3D; «▶ Seguir tu partida» empieza donde está la furgo (o en la carretera de tu
  ciudad si estás a pie); «2D» / «⇦ Volver al 2D» deja la furgo donde estés, con la hora que haya pasado (`cielo.js`
  compartido). Las salidas de prueba no tocan la partida.
- Calidad baja/media/alta (resolución, sombras, distancia de carga y niebla), automática por fps, y la última medida
  guardada en el navegador y visible en el menú.
- three.js empaquetado y minificado con esbuild: 749 KB en un archivo (antes 2,1 MB en dos), con la licencia MIT dentro.

Pendiente:
- La medida en un móvil de verdad.
- La carga del mundo por trozos pasa a F2, con las teselas de OSM.
- La salida de Mérida del 2D cae en el campo en 3D (la carretera 3D va suavizada): se cuadra en F1.

### Fase 1 · Carretera a la par con el 2D (2–3 sesiones)
**Estado (2026-12-16).** Lo que está y lo que falta, punto por punto: `H3D_inventario.md`. Hecho:
- Sin bionda; cambios de sentido con glorieta elevada sobre la autovía; relieve del IGN (adelantado de la F2).
- Huella, drones y patrullas del INABA, detención con fundido al calabozo del 2D.
- Golpes y furgo rota.
- Bajar de la furgo y andar (adelantado de la F3).
- Basura de la cuneta a la furgo.
- Entrada al 2D en Badajoz y en los campamentos de WTF.

Todo lo que hoy pasa en `viaje.js`, en 3D:
- Tráfico por carril con adelantamientos e intermitentes; roces y combo de derrapes (ya hay base en la demo).
- Gasolineras con cabina y grúa de Bill el Púas; repostar y avería.
- Basura en las cunetas recogida desde la furgo (24 plazas) y bolsas a la calzada; robar el coche parado.
- Fauna en la cuneta (8 especies, crías, mutantes; no se atropella) y rescate al hospital de WTF.
- INABA: drones con letreros, patrullas, persecución y detención (con fundido al calabozo); atropellos (dron del seguro,
  ambulancia chunga).
- Palanca (Q) y limpiabajos; daño de la furgo con abolladuras y humo; LiDAR y avisos de choque; radio y música.
- Reloj, Sol y Luna con **día y noche de verdad** (luz del sol según `cielo.js`, faros, farolas, estrellas).
- Destino y ruta del mapa (grafo y Dijkstra de `viaje.js`) en el minimapa 3D y como línea en el suelo.
- Descubrir lugares, análisis GBIF con la libreta, huella y dormir (N/D/L3) en la furgo.

### Fase 2 · Accesos reales (2–3 sesiones)
- AIRAM: enlaces, glorietas, secundarias, caminos y accesos a gasolineras de OSM, por trozos.
- 3D: salidas y entradas de autovía con su carril de deceleración, glorietas, **señales de salida** (azul autovía,
  blanca convencional, marrón para Red Natura, Norma 8.1-IC, como en el 2D), carteles de población y fin.
- Secuencia de entrada a una ciudad (del documento de diseño): cartel → periferia y polígono → glorieta → calles →
  aparcamiento y bajar de la furgo. **Cada acceso te deja en una zona distinta**, como en la realidad.
- Atravesar una ciudad sin entrar en su modo aventura.
- Recintos (IMT, sucursales de InventRolla, taller de Bill) con su entrada y su explanada.

### Fase 3 · A pie y en bici por el mundo abierto (1–2 sesiones)
- Bajar de la furgo (X), andar, correr, bici (B) para cruzar ríos.
- Conejos mutantes con micelio, mordisco, rastro verde que se vuelve negro y el **subsuelo** en 3D (pasillos oscuros con
  teles; la meditación sigue siendo la escena 2D de A y B).
- Lanzar para distraer, palanca a pie.

### Fase 4 · Personajes (1–2 sesiones)
- Billboards de todos los personajes y animales desde los dibujos actuales (prota, tío Pedro, NPC, INABA con su paleta
  de arlequín, perro, conejos), con sombra y 4 direcciones.
- Diálogos: el globo HTML actual, anclado a la cabeza del personaje en pantalla; retrato y hartómetro igual.

### Fase 5 · Ciudades e interiores (3–4 sesiones)
**En pausa (2026-12-16):** las ciudades se siguen jugando en 2D (la conducción en ciudad es divertida y habrá mapas
propios). La 3D es para la carretera y entrega al 2D en cada ciudad con mapa y en los campamentos.
- **Extrusión de los mapas de casillas**: cada letra de `datos.tiles` tiene su pieza 3D (pared, suelo, puerta, mesa,
  máquina, árbol…). Los 15 mapas y los niveles de Comic Stage se ven en 3D **sin rediseñarlos**; si una letra no tiene
  pieza, sale un bloque con su color del 2D y un aviso en las pruebas.
- Barrio y centro de Badajoz colocados en Badajoz, entrando por los accesos de la fase 2.
- Puertas, objetos, NPC con horarios, recados (tienda, veterinario, el perro que te sigue), el bar, la Oficina de Empleo,
  la Diputación (terminal), la cárcel (ajedrez y chantaje).
- **Sigilo** en 3D: vigilantes con cono de visión, sospecha, policía, multas y detención.
- InventRolla y la nave: turnos, tareas, el laboratorio y el despiece de kits (escena 2D).

### Fase 6 · Gasolinera y campamento WTF interactivos (2–3 sesiones)
Del documento de diseño (P1): plantillas que luego se repiten con variaciones.
- **Gasolinera** recorrible: surtidores (repostar a mano y elegir combustible), tienda, taller, aparcamiento para dormir
  y encuentros, tablón de trabajos, empleados con rumores, alrededores con reciclaje y secretos.
- **Campamento WTF**: acceso por camino forestal, aparcamiento, gente trabajando, huerto, vivero, invernadero, refugio de
  fauna, restauración; actividades según la hora y la estación; reputación por persona; **lo que plantas se queda**
  (`ecosim.js` ya simula la región).

### Fase 7 · Carretera viva (2 sesiones)
Acontecimientos con ritmo (tramos tranquilos y picos): autoestopistas, averiados, controles del INABA, carreras,
caravanas de músicos, animales cruzando, tiempo (lluvia, niebla), desvíos y cortes, señales de radio raras, personajes
que vuelven. Primero con reglas en `datos.js`; luego AIRAM elige según territorio, reputación e historia (fase 8).

### Fase 8 · AIRAM narrativo (P3)
Selección de acontecimientos y encargos desde AIRAM, con el prisma `micelio` y el de competencias.

### Fase 9 · Opcional
Pelea en 3D, cámara libre de foto, más tramos de España, multijugador local.

## 5. Orden y dependencias

```
F0 cimientos ─┬─ F1 carretera ── F2 accesos ──┬─ F5 ciudades e interiores ── F6 gasolinera y WTF ── F7 ── F8
              └─ F3 a pie ── F4 personajes ───┘
```

El documento de diseño pone primero las sensaciones de conducción y los accesos (P0): F0 → F1 → F2 van seguidas.
F3 y F4 se pueden hacer en paralelo a F2 porque no dependen de los datos nuevos de OSM.

## 6. Riesgos

| Riesgo | Cómo se controla |
|---|---|
| El móvil no llega a 30 fps (Madrid tiene 16.000 casas) | Probar en un móvil real en F0; niveles de detalle, menos sombras, menos radio de carga |
| Romper el 2D al partir `motor.js` | Se mueve código sin reescribirlo, con los 109 tests y los hitos en cada paso |
| La partida v3 pierde datos de v1/v2 | Migración con test y copia de la partida anterior |
| Los datos nuevos de OSM pesan demasiado | Trozos de 10 km, simplificación, solo lo que se ve |
| Licencias | Solo OSM (ODbL, citado), IGN (CC BY 4.0, con la mención de obra derivada), three.js (MIT); nada de otros juegos |
| Lore sin publicar | Los textos nuevos de ficción se marcan para que el autor los valide antes de publicarlos |

## 7. Decisiones

Decidido el 2026-12-15:
1. Personajes: sprites pixelados de cara a la cámara.
2. Cámara a pie: tercera persona alta.
3. Ciudades: extruir los mapas de casillas en su ciudad.
4. Relieve real del IGN (licencia comprobada; ver sección 2). Va en los trozos del mapa, desde la fase 2; la física
   de la furgo pasa a tener cuestas (pendiente y peralte) y saltos.

Decidido el 2026-12-16:
6. Sin bionda en la mediana (libertad para cruzar). Cambios de sentido a la española: ramal que sube a una glorieta
   sobre las dos calzadas.
7. Relieve: el MDT oficial a 300 m (PNG de 0,9 MB) más detalle procedimental ligero.
8. Las ciudades, en 2D de momento. El 2D salta solo a la carretera 3D (preferencia `caravan-carretera`).
9. Trayectos: el mapa 3D va comprimido (distancias 1/10, alturas 1/5, pueblos 1/4, curvas con radio mínimo). La
   partida y `ecosim.js` siguen en metros reales.

Hecho:
5. Permitir una vez el empaquetador (esbuild) para que three.js pese cuatro veces menos.
