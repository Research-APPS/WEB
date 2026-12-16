# CAR(A)VAN 3D · inventario de la carretera 2D y su estado en 3D

Lista de lo que existe en las carreteras del 2D (el mapa grande de España: `viaje.js`, la parte del mundo abierto de
`motor.js`, `ecosim.js`, `sensores.js`) y cómo está en la vista 3D (`caravan3d/conduce3d.js`).

Las ciudades se siguen jugando en 2D (decisión del 2026-12-16: la conducción en ciudad es divertida y habrá mapas
propios). La 3D entrega a la 2D al entrar en una ciudad con mapa (Badajoz) o en un campamento de WTF. La 2D devuelve
a la 3D al salir al mapa grande, mientras la preferencia `caravan-carretera` sea `3d` (botón «2D» en la 3D para
volver a la carretera 2D, «🧪 3D» en el juego para volver a la 3D).

Estados: **✅ hecho** · **🟡 parcial** · **⬜ falta** · **➡️ en 2D**: se entra al mapa 2D y se juega allí.

## Mundo y carretera

| Qué (2D) | Dónde en 2D | 3D | Notas |
|---|---|---|---|
| Autovías y nacionales de OSM con carriles | `viaje.js` construir | ✅ | Mapa comprimido (2026-12-16): distancias a 1/10, alturas a 1/5, pueblos a 1/4. Curvas suavizadas a un radio mínimo de 150 m en autovía y 40 m en nacional (se mueven hasta ~80 m en los puertos). Carriles, coches y personas, a tamaño real. Badajoz–Madrid, ~17 min a 140. |
| Mediana de autovía | `viaje.js` (MEDIANA) | ✅ | Sin bionda: se cruza. Antes había muro. |
| Ríos y vados | `viaje.js` (AGUA, VADO) | ✅ | Puentes; el río excava el terreno. |
| Relieve | — (el 2D es plano) | ✅ | MDT 200 del IGN remuestreado a 300 m (`juego_relieve.py`), más ruido fino inventado. |
| Cambios de sentido | — | ✅ | Glorieta elevada sobre la autovía con 4 ramales. Su sitio es inventado (cada 1,5–2,5 km del mapa comprimido). El ramal no sube hasta dejar libre el carril derecho (antes hacía de muro); los terraplenes y las pilas son sólidos. |
| Pueblos con carteles de entrada y salida | `viaje.js` | ✅ | Desde el 2026-12-16, cada pueblo está en su núcleo urbano (nodo `place` de OSM), no en el centro del recuadro de su término: Badajoz estaba 9,5 km al este de la ciudad, Madrid 6,8 km al norte de Sol. Afecta también al 2D. |
| Barrios | — | ✅ | AIRAM `manage.py mapas_barrios` → `mundo/barrios.json`: los de las capitales, de la base de datos de AIRAM (Madrid, con sus 21 distritos y contornos); el resto de pueblos, de OSM (`place=suburb|quarter|neighbourhood`). En 3D: el barrio donde estás en el HUD («Lavapiés · Centro, Madrid»), letreros al acercarte y nombres en el mapa grande con zoom. En el 2D, pendiente (con el nuevo plano de Badajoz). |
| Campo, caminos, barro, atascos | `viaje.js` / `motor.js` | ✅ | Caminos y barro, generados. |
| Lo ya visto (niebla del mapa grande) | `viaje.js` marcarVisto | ⬜ | La 3D no marca lo recorrido en el mapa del 2D. |
| Sitios por descubrir (polígonos, parques, minas, Bar España…) | `viaje.js` descubrir | 🟡 | Se descubren en 3D con su propia lista (`caravan3d-descubiertos`), aparte de la del 2D. |
| Destino y ruta (grafo de carreteras) | `viaje.js` grafo/rutaDesde | 🟡 | Mapa grande (M, Select, 🗺): carreteras, ríos, pueblos, gasolineras, WTF, puestos, talleres y cambios de sentido. Un clic marca el destino, que sale en el minimapa y en el HUD (distancia y flecha). Sin ruta calculada por el grafo. |
| Rasantes en cruces y enlaces | — | ✅ | Donde dos carreteras se juntan, se igualan las alturas a lo largo de 90 m (`unirRasantes`). En un paso a distinto nivel sigues en la tuya (`carreteraEn` con la altura). Quedan escalones en los túneles y viaductos de Guadarrama (AP-6, N-6). |
| Señales de dirección | — | 🟡 | Solo los paneles de «Cambio de sentido». |
| Glorietas de acceso a pueblos | — | ⬜ | |

## Huella, INABA y policía

| Qué (2D) | Dónde en 2D | 3D | Notas |
|---|---|---|---|
| Huella de carbono al conducir (gasóleo / hidrógeno) | `motor.js` (HUELLA_GASOIL, HUELLA_H2) | ✅ | Sube igual por segundo a toda velocidad, ×3 en 3D (`HUELLA_3D`, decisión del 2026-12-16). Barra CO₂ en el HUD. Parado en un campamento o puesto WTF, baja como en el 2D. |
| Aviso de huella alta | `motor.js` | ✅ | |
| Humo del tubo de escape | `motor.js` echarHumo | ✅ | Blanco con hidrógeno. |
| Drones del INABA (1/2/3 según huella), con letrero | `viaje.js` moverINABA | ✅ | Orbitan a +6,5 m. Con la huella por encima del 90 % se te ponen delante, a la altura del parabrisas. |
| SMS del INABA | `pantallas.js` / `viaje.js` | 🟡 | Aviso propio en la 3D, que no pasa por el móvil del juego. |
| Patrullas (huella ≥ 100 %), persecución, embestidas | `viaje.js` moverINABA | ✅ | Salen por la carretera, por detrás (y por delante si > 130 %). |
| Perder a la patrulla, que se retire, calma | `viaje.js` | ✅ | Mismos tiempos: 50 / 30 / 120 s. |
| Detención: paliza, fundido, calabozo | `motor.js` actualizarDetencion | ✅ ➡️ | En 3D: los arlequines, ¡PAF!, fundido. El calabozo, en 2D (`pendiente: carcel`). |
| Coche robado (huella ×1,5) | `motor.js` robo | ⬜ | |

## Golpes y furgo

| Qué (2D) | Dónde en 2D | 3D | Notas |
|---|---|---|---|
| Daño por golpes (fórmula de `romper`) | `motor.js` | ✅ | Avisos al 50/80/100 %. |
| Furgo rota: menos velocidad, se cala | `motor.js` | ✅ | Humo del motor desde el 80 %. |
| Accidentes con el tráfico (siniestro) | `viaje.js` moverCoches | 🟡 | Cajas orientadas (furgo 4,9 × 2 m, turismo 4,6 × 1,9 m) y solo si están a la misma altura. El coche golpeado se queda parado 20 s. Faltan las luces de emergencia. |
| Roces, derrapes y combo | `viaje.js` puntuar | ✅ | Ya estaba en la demo. |
| Bill el Púas: grúa desde la gasolinera | `viaje.js` llamarBill/moverBill | ⬜ | La gasolinera es decorado sin cabina. |
| Talleres de carretera | — | ✅ | **Inventados**: uno cada ~7,5 km de vía, junto a un pueblo («Taller de …»). Arreglan la furgo a 2 € el punto (la tarifa de Bill) y pasa una hora. El mecánico es un personaje inventado, pendiente de validar. |
| LiDAR y sensores (avisos de choque) | `sensores.js` | ⬜ | |
| Radio | `musica.js` | ⬜ | |
| Atropello, dron del seguro o ambulancia | `motor.js` emergencia | ✅ | A pie, los coches te arrollan. Con 60 € o más, el dron del seguro privado te cura y te los cobra; sin ellos, la ambulancia chunga y su pinchazo (colores un rato). Los textos y personajes, compartidos en `datos.js` (`atropello`). |

## A pie y basura

| Qué (2D) | Dónde en 2D | 3D | Notas |
|---|---|---|---|
| Bajar y subir de la furgo | `motor.js` | ✅ | Botón de acción (E, Intro, ○ o ✋ táctil). Sales por la puerta izquierda. Andar, correr (Mayús o tras 1 s andando) y saltar (Espacio, ✕). Cámara más baja y menos inclinada. |
| Personas en pixel art | `motor.js` dibujarPersona | ✅ | Compartido en `nucleo/personas.js`; en 3D son carteles. |
| Basura en la cuneta (huella −2,5, espanta drones) | `viaje.js` basura | ✅ | Desde la ventanilla, despacio, o andando. A la furgo, vía `ecosim.js`. |
| Bolsas de basura (tirarlas a la calzada) | `motor.js` bolsasDeLaFurgo | ⬜ | |
| Bici por el mapa grande | `motor.js` enBici | ⬜ | |
| Robar un coche, palanca, limpiabajos | `motor.js` | ⬜ | |
| Micelio y conejos mutantes | `motor.js` | ⬜ | |

## Sitios

| Qué (2D) | Dónde en 2D | 3D | Notas |
|---|---|---|---|
| Campamentos de WTF (Red Natura 2000) | `viaje.js` mapaWTF | ✅ ➡️ | En 3D se ven y se entra con la acción. Dentro se juega en 2D; al salir, vuelves al sitio de la carretera (`retorno3d`). |
| Centro de reciclaje, análisis de campo, veterinaria | `viaje.js` centro/analizar | ➡️ | Dentro del campamento (2D). |
| Fauna junto a la carretera y rescates | `viaje.js` moverFauna/atenderAnimal | ⬜ | |
| Ecosistema por regiones | `ecosim.js` | ✅ | El mismo módulo: avanza con el reloj y decide dónde hay basura. |
| Gasolineras de OSM | `viaje.js` | 🟡 | Se ven; sin interacción. Donde OSM no tiene ninguna en 26 km de mapa, se pone una **inventada** (`inventada`). Con el mapa actual no hace falta ninguna (la peor distancia en la A-5 es de ~2 km). |
| Puestos WTF de carretera | — | ✅ | **Inventados**: uno donde no hay campamento WTF en 5,5 km. Recogen la basura de la furgo (`Eco.entregarResiduos`) y bajan la huella. No llevan al 2D. |
| InventRolla, IMT, taller (recintos) | `viaje.js` mapaInventRolla/mapaTaller | ⬜ | |
| Badajoz (barrio y centro) | `datos.js` | ➡️ | Entras por el lado por el que llegas (norte → barrio; sur, este y oeste → centro). |

## Partida

La 3D lee y escribe la misma partida (`caravan-partida-v1`), en metros reales (convierte con `aReal`/`aJuego`): furgo, tú si vas a pie, reloj, huella, contaminado,
daño, flags, agentes y ecosistema. Guarda cada 10 s y al ocultar o cerrar la página. Una «prueba suelta» no la toca.

Lo que se guarda solo en la 3D: la basura recogida (`caravan3d-basura`) y los sitios descubiertos.
