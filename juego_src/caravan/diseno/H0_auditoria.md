# CAR(A)VAN · H0: auditoría del juego y de AIRAM-Django

Estado a 2026-12-12. Para decidir qué se reutiliza antes de construir competencias, sensores, WTF, cultivo y carbono.
Todo lo que se cita de AIRAM está comprobado en su base de datos local (`airam-app/db.sqlite3`).
Lo que aún no está comprobado está marcado como **pendiente**.

## 1. El juego (rm_web, `juego_src/caravan/`)

| Pieza | Dónde | Sirve para |
|---|---|---|
| Motor: mapas por casillas, diálogos, puertas, objetos, flags con condiciones `si` | `motor.js`, `datos.js` | Misiones, desbloqueos y NPC. Las reglas «Y» y «NO» ya existen; falta «O» (`si: "a,!b"`). |
| Escenas: aventura gráfica, despiece, pelea, ajedrez | `aventura.js`, `pelea.js`, `ajedrez.js` | El despiece ya monta **kits** (hidrógeno y LiDAR). Sirve para todo lo instalable. |
| Partida en localStorage (`caravan-partida-v1`), autoguardado | `motor.js` | Persistencia. Falta guardar experiencia, competencias, reputación y carbono. Hay que versionarla (v2). |
| Huella de carbono (`huella`, `contaminado`) | `motor.js` | Hoy es **un solo número que baja** (bici, fuga). Habrá que separarlo en emisiones, absorciones e historial (H7). |
| Mapa abierto de España con datos reales | `viaje.js` y `mundo/a5.json` (AIRAM: `mapas_carreteras`) | Base para Red Natura y para los sitios de WTF (H5). |
| Reloj, Sol y Luna; menú, mapa pixelado y móvil | `cielo.js`, `pantallas.js` | Hora del juego (1 s real = 1 min) con hora peninsular real; efemérides comparadas con PyEphem en `CieloTests`. |
| Percepción: motores, avisos de choque (CPA) y LiDAR | `sensores.js` | Primer sensor jugable (H1). El radar y la fusión de sensores seguirán el mismo patrón. |
| Terminal y ontología de informática (SKOS) | `terminal.js`, `informatica_data.py` | Antecedente: así se publica en la web un grafo de términos que AIRAM puede importar. |
| Hitos de prueba y registro | `pruebas/`, `probar_juego.py` | Probar cada fase sin jugar desde el principio. |

## 2. AIRAM-Django (repositorio AIRAM, `airam-app`)

### Formaciones: `terminologia_app` (ya existe, no hay que duplicarla)
- `Familia`: 28 familias profesionales de INCUAL, 4 dominios (títulos o cursos) y 5 etapas educativas.
- `Documento`: 2.493 estándares de competencias de INCUAL (ECP), más títulos del BOE y currículos del BOCM.
  - Cada uno guarda su código, nivel, URL oficial del PDF y secciones (competencia, medios…).
- `Termino`: los términos de cada familia con su jerarquía «es un» (`padre`), su evidencia y su estado.
  - Por ejemplo, de «sensor» cuelgan 84 términos («sensor de presión», «sensores de humedad»…).

Estándares comprobados para las primeras competencias del juego:

| Competencia del juego | Estándar (INCUAL) | Por qué |
|---|---|---|
| LiDAR / percepción espacial | ECP2609_3 «Obtener la información de objetos y/o entidades tridimensionales» (Edificación) | Cita el LiDAR |
| LiDAR / vegetación | ECP1472_2 «Realizar trabajos de inventario de especies animales y vegetales del hábitat natural» (Agraria) | Cita el LiDAR |
| Automatización y escáner láser | ECP1577_3 «Realizar la puesta en marcha de sistemas de automatización industrial» (Electricidad) | Cita el escáner láser |
| Instrumentación | ECP2639_3 «Integrar metrología e instrumentación inteligente en procesos productivos» (Mantenimiento) | Por el título |
| Micorrizas (rama Micelio) | ECP1811_2, ECP1812_2, ECP1815_3, ECP1816_3 (Agraria) | Por el título |
| Viveros | ECP0520_1 y otros 18 que citan los viveros (Agraria) | Por el texto |

No hay ningún estándar que cite «lince», «fototrampeo» ni «cámara trampa».
Esas competencias se enlazarán a estándares más generales (inventario de fauna) o quedarán sin formación, marcadas como tales.

### Grafo de conocimiento: `conocimiento_app` (aquí va el árbol de competencias)
- `Prisma`: una «lente» del conocimiento. Hay 11. `micelio` es el universo de Radio Micelio: 74 nodos (personajes, lugares, objetos, fenómenos…).
- `Nodo`: lleva una clave estable, jerarquía (`padre`, equivale a `skos:broader`), alias, propiedades JSON, IRI y estado (canon, candidato o rechazado).
- `Relacion`: une sujeto y objeto con un predicado. Lleva familia, evidencia, confianza, si es inferida y su estado.
- `Ingesta`: la procedencia de cada carga (equivale a `prov:Activity`).
- `Aparicion`: la evidencia de cada nodo en un documento.

Esto cubre lo que pide el plan sin modelos nuevos:
- **Tres capas:**
  - ciencia: un prisma `competencias`;
  - historia documentada: un prisma `historia` (personas, sucesos y fuentes como nodos, con su evidencia);
  - ficción: el prisma `micelio`, que ya existe.
- **Validación:** `estado` candidato o canon, en nodos y en relaciones.
- **Relaciones científicas frente a dependencias jugables:** se distinguen por el predicado y la `familia` de la relación. Por ejemplo, `usa_principio` o `es_un` (ciencia) frente a `requiere` o `desbloquea` (juego).

### Otros modelos que se pueden reutilizar
- `mapas_app.Lugar`: municipios, provincias, comunidades y lugares de OSM e IGN, con su forma.
  - Ya lo usa `mapas_carreteras`. Servirá para los sitios de WTF (H5).
- `radar_app.CompetenciaPerfil` y `FormacionPerfil` son competencias de **personas reales** (currículos): no se mezclan con las del juego.

### Lo que falta
- Un comando que exporte del prisma `competencias` un JSON versionado para el juego (H2).
- Fichas científicas e históricas de sensores (H4). Su estructura cabe en `Nodo.propiedades` más las relaciones.
- La cartografía de Red Natura 2000 (H5).
  - **Pendiente:** confirmar el servicio de descarga del MITECO, su licencia y su formato.

## 3. Contrato JSON propuesto para H2 (`competencias.json`)

AIRAM lo exporta y el juego lo lee igual que `mundo/a5.json`.

```json
{
  "esquema": 1, "version": "2026-12-12.1",
  "fuentes": "INCUAL (estándares de competencias) · AIRAM conocimiento_app",
  "ramas": [{ "id": "percepcion", "nombre": "Presencia y percepción espacial", "grupo": "inventrolla" }],
  "nodos": [{
    "id": "lidar", "etiqueta": "LiDAR", "rama": "percepcion", "nivel": 3, "tipo": "tecnologia",
    "definicion": "…", "estado": "candidato",
    "formaciones": [{ "codigo": "ECP2609_3", "titulo": "…", "url": "https://incual…pdf", "familia": "edificacion" }],
    "aplicacion": { "real": "…", "juego": "Avisos de choque en la furgo" },
    "xp": 120
  }],
  "relaciones": [{ "de": "lidar", "a": "tiempo-de-vuelo", "tipo": "usa_principio", "capa": "ciencia", "estado": "candidato" }],
  "reglas": [{ "nodo": "lidar", "capa": "juego",
               "si": { "y": [{ "flag": "lidar" }, { "o": [{ "nodo": "ultrasonidos" }, { "xp": { "percepcion": 50 } }] }] } }]
}
```

- Los identificadores (`id`) son las claves de `Nodo` en el prisma y no se renombran.
- Las reglas son explícitas y combinan Y, O, flags, nodos, experiencia y reputación. Se pueden consultar en AIRAM y el juego las evalúa sin necesidad de un LLM.
- `nivel` (I a V) es una categoría de juego, no científica.

## 4. Orden propuesto

| Fase | Qué | Estado |
|---|---|---|
| H0 | Esta auditoría | Hecha |
| H1 | Sonido de motores, avisos de choque (CPA, solo con LiDAR) y LiDAR en InventRolla montable por despiece | Hecha (probada en el navegador; falta probarla en un móvil real) |
| H2 | Prisma `competencias` en AIRAM (`manage.py competencias cargar/exportar`, semilla `conocimiento_app/data/competencias/sensores.json`): 74 sensores de las familias A–F, 31 con estándar de INCUAL comprobado por texto | Hecha (sensores). Falta el árbol medioambiental (≥ 150) |
| H3 | Menú de constelaciones (`competencias.js`), experiencia por acciones, partida v2, aviso con enlace a `/tecnologia/competencias/#id` | Hecha |
| H5 (parte) | 7 espacios Red Natura 2000 (Wikidata P3425) con aparcamiento y minería de OSM; campamento WTF por espacio; logo pixelado | Hecha (prueba). Falta el contorno oficial (MITECO) y Andalucía (fuera del tramo) |
| Viaje (extra) | Carriles reales de OSM (`lanes`), tráfico por carril con adelantamientos, roces y derrapes con combo; INABA (drones y patrullas en carretera, coche en ciudad); bici para cruzar ríos; gasolineras de OSM con cabina y grúa de Bill el Púas; lugares descubribles y mapa pixelado; reloj, Sol y Luna (`cielo.js`); móvil con SMS, contactos, reloj y Snake (`pantallas.js`) | Hecha (probada en el navegador, hitos V1–V11). Falta probarla en un móvil real |
| Viaje (extra 2) | Bici con B; pausa (P) con comandos; atropellos (dron del seguro privado con dinero o ambulancia chunga con pinchazo psicodélico); basura en las cunetas que baja la huella y espanta drones; drones que avisan con letreros y SMS; sucursales de InventRolla con nave y grupo electrógeno; análisis de árboles, aves y agua con registros de GBIF y libreta a mano; mapa grande tapado hasta que lo ves; palanca (Q) para apartar coches con una vuelta polvorienta y rebotes | Hecha (probada en el navegador, hitos X1–X9). Estado oficial del agua (DMA): pendiente, la API de la EEA no respondía. Ganar dinero: pendiente |
| Mundo vivo | INABA de arlequines con paleta fija por agente (`datos.agentesINABA`), detención en carretera con paliza y fundido al calabozo; Badajoz con 4 accesos (N, S, E, O) por glorieta, ramales y señal de salida (azul autovía / blanca convencional, Norma 8.1-IC); Red Natura en desvío con glorieta y señal marrón; basura de 6 tipos recogida desde la furgo (24 plazas) y clasificada en el reciclaje de WTF; fauna en la cuneta (8 especies con nombre científico, crías, mutantes; no se atropella; se desmaya con el humo, ficción) y rescate al hospital de WTF con SMS de rehabilitación; simulación ambiental por regiones de 30 km y ciclos de 2 h de juego (`ecosim.js`): riqueza, abundancia, natalidad, mortalidad, éxito reproductor, hábitat, conservación, contaminación, residuos; reputación con WTF e InventRolla y eje emprendedor–ecologista por separado; Observatorio en la pausa | Hecha (probada en el navegador, hitos Y1–Y9; tests `EcoSimTests`, `INABATests`, `CentroWTFTests`). Los valores de la simulación son del juego, no datos reales. Pendiente: vivero, invernadero, laboratorio, aclimatación y observatorio de fauna como instalaciones; accesos de otras ciudades (solo Badajoz tiene mapa) |
| Recados (2026-12-15) | Limpiabajos del tío Pedro al conseguir el contrato (mantener Q o el botón «Q quitar» junto a la furgo: ondas que lanzan los coches); recados del tío Pedro (cerveza en los ultramarinos, el perro a la clínica veterinaria, con el perro siguiéndote) y la furgo a casa (SMS a las 6 h fuera); hartómetro por quien te manda cosas (tío Pedro, InventRolla, WTF); irse de casa (desde los 11 años, ahora 31) tras camperizar la furgo en el taller de Bill el Púas (Mérida, sitio provisional); dormir en la furgo con sueño: un personaje cuenta una página del cómic publicado, con su texto tal cual (`recados.js`, `suenos.js`) | Hecha (probada en el navegador, hitos Z1–Z6; tests `RecadosTests`). Los nombres de la tendera, la veterinaria y el perro, y los textos de los recados, los escribí yo: falta que el autor los valide |
| Calle y sueños (2026-12-15) | La furgo se rompe con los choques (0–100 %: corre menos, humo, abolladuras, se cala; Bill el Púas la arregla a 2 € el punto). Bolsas de basura (contenedores; en carretera, de la basura de la furgo) que, tiradas a la calzada, paran los coches. Robar el coche parado: el conductor sale, un golpe tumba y un golpe te tumba, con reintento inmediato (A) o aceptar la paliza (B, −30 % del dinero); textos grandes y combo de puntos. Mecánicas de los juegos de acción cenitales, sin nada de su nombre, aspecto, personajes ni música. La huella baja sola, despacio, en los campamentos WTF. Dormir en cualquier sitio con N mantenida (botón D en el móvil, L3 en el mando); de día, se espera a la noche. En sueños, al azar, Atómico Vaquero, Sísmico, Tamen o Amethystos, cada uno en su paisaje, piden encargos que cuentan con la experiencia del juego y dan XP extra en su rama | Hecha (probada en el navegador, escritorio y móvil; hitos Z6 y AA1–AA5; tests `RecadosTests`). Los diálogos, aspectos y paisajes de los cuatro personajes, qué rama da cada uno y sus encargos, los escribí yo: falta que el autor los valide |
| Micelio, subsuelo y 40Pop (2026-12-15) | A los conejos mutantes les sale micelio de las patas; molestarlos (A, tres veces) hace que te muerdan: micelio en los pies durante 30 s, más lento y con un rastro verde que se vuelve negro. Con 60 manchas negras a la vez, la tierra te traga: pasillos a oscuras con teles de guerra y catástrofes (escenas genéricas, sin hechos reales) y un hueco al fondo para meditar con un evento rápido de A y B (10 aciertos; 3 fallos = muerte, se borra la partida y el juego empieza de cero). Si sales, vuelves a la casilla donde te tragó. Tamen es de los 40Pop: en cada sueño con él, examen de conducta de cultura popular (3 preguntas de 8; aprobar es contestar lo más conformista); si suspendes, ese sueño no hay encargo ni XP (`subsuelo.js`) | Hecha (probada en el navegador, escritorio y móvil; hitos AA6–AA8; tests `RecadosTests`). Las preguntas y respuestas del examen, los textos de los conejos y de las teles, y las cifras (30 s, 60 manchas, 10 aciertos, 3 fallos), los escribí yo: falta que el autor los valide |
| Mapa con destino (2026-12-15) | El mapa (M, 🗺 de la esquina o 🗺 del minimapa) navega por categorías: misiones (casa del tío Pedro, taller y Bill, tu furgo, InventRolla con contrato), marcas propias (hasta 8, tocando el mapa), ciudades vistas, campamentos WTF, InventRolla, IMT, gasolineras vistas y otros sitios descubiertos, ordenados por cercanía. A fija el destino: ruta más corta por las carreteras de OSM (grafo de cruces y puentes de hasta 3 km entre tramos cortados; Dijkstra), línea magenta en el mapa y el minimapa, y «km · vías · nombre» sobre el minimapa; si no hay carretera que lleve, campo a través. Se guarda en la partida | Hecha (probada en el navegador, escritorio y móvil; hito AB1; tests `CarreterasTests`). La distancia es la del trazado de OSM simplificado: orientativa, no la de un navegador real |
| Demo de conducción 3D (2026-12-15) | Apartado aparte en `3d/` (enlace «🧪 3D» en la esquina del juego; misma clave, sin tocar la partida), con three.js 0.187 (MIT) copiado en `juego_src/caravan3d/vendor/`. Vista trasera (también lejana y desde el capó), física arcade con freno de mano para derrapar y puntos de derrape, y las superficies de la tabla de diseño: autovía 100 %, nacional 85 %, calle/secundaria 70 %, tierra 60 %, campo 40 %, barro 25 % (te hunde si vas despacio; se sale balanceando) y río 15 %. Carreteras de OSM suavizadas con sus carriles, rayas, hitos y bionda; tráfico; pueblos con cartel de entrada y de fin; gasolineras, campamentos WTF y sitios por descubrir; minimapa; teclado, mando y táctil. Salidas: Mérida, Badajoz, Trujillo, Navalmoral, Talavera, Madrid y Monfragüe | Prototipo (probado en el navegador, escritorio y móvil; tests `Demo3DTests`). Inventado, generado al vuelo: relieve plano, edificios, árboles, caminos de tierra, charcos y el ancho de los ríos. Las cifras de la tabla son orientativas: hay que ajustarlas jugando. El navegador de pruebas pinta por software (7 fps): falta medir la fluidez en un móvil de verdad |
| Puente 2D ↔ 3D y calidad (2026-12-15) | `nucleo/partida.js` compartido: la 3D sigue tu partida desde la furgo y al volver deja la furgo donde la dejes, con la hora (`cielo.js`). Calidad baja/media/alta, automática por fps, con la última medida guardada | Probado en el navegador (ida y vuelta, escritorio y móvil); tests `test_puente_con_la_partida`, `test_3d_sigue_tu_partida_y_mide_fps`. Falta la medida en un móvil real |
| Carretera 3D jugable (2026-12-16) | Sin bionda; cambios de sentido con glorieta elevada (inventados, cada 6,5–9,5 km de autovía); relieve del MDT200 del IGN a 300 m (`juego_relieve.py` → `mundo/a5_relieve.png`, CC BY 4.0 citado) con detalle procedimental. Huella con las cifras del 2D, drones y patrullas del INABA, detención (calabozo en el 2D), golpes y furgo rota, bajar y andar, basura de la cuneta (`ecosim.js`), entrada al 2D en Badajoz y en los campamentos de WTF (y vuelta al mismo punto). El 2D salta solo a la 3D al salir al mapa grande (`caravan-carretera`; «2D» lo desactiva). `nucleo/personas.js` compartido. Inventario: `diseno/H3D_inventario.md` | Probado en el navegador (escritorio y móvil, 4–7 fps por software): ida y vuelta 2D↔3D, detención → calabozo, Badajoz → centro, campamento → 2D → vuelta. Tests `Demo3DTests`. Falta: medir en un móvil real; los trayectos a escala real son largos (pendiente de decidir) |
| H4, H6 a H12 | Según el plan | — |

Primero hay que decidir con el usuario:
1. **La dirección pública de AIRAM** para los enlaces «ver formación». Hoy AIRAM corre en local. Mientras tanto, se enlaza el PDF oficial de INCUAL.
2. ~~El logo de WTF~~: decidido (2026-12-12). Versión pixelada simple, propia del juego: `diseno/wtf_pixel.py`.
