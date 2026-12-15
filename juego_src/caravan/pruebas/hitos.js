// CAR(A)VAN · hitos de prueba. Solo en local: los sirve probar_juego.py y nunca se copian a docs/.
// Cada hito es una partida guardada a medias (lo que falte se rellena: furgo en su sitio, huella 0…) y una lista
// de cosas que comprobar. El id de cada comprobación es lo que queda en el registro: si cambias el texto, mantén el id.
// `escena`: se abre sola al cargar el hito ({ tipo, op }), para ir directo a una pelea o una partida de ajedrez.
(() => {
  const TRABAJO = 'llaves,conducido,oferta,curso,tarjeta,recomendacion,contrato,uniforme';
  const NAVE = `${TRABAJO},visto-encargado,tarea1,tarea1_hecha,tarea2`;
  const ROBO = `${NAVE},cafe,tarea2_hecha,tarea3,ausente,llave_lab,lista_pagos`;
  const furgo = (mapa, x, y, ang = 0) => ({ mapa, x, y, ang });

  window.CaravanHitos = [
    {
      id: 'inicio', titulo: '1 · Desde cero', parte: 'Barrio',
      partida: null,
      comprobar: [
        ['nombre', 'Sale «Hoy eres: …» y el nombre del barrio'],
        ['pedro', 'El tío Pedro (a la izquierda) te da las llaves de la furgo'],
        ['objetivo', 'El objetivo de arriba a la derecha cambia tras hablar con Pedro'],
        ['musica', 'Suena la música del barrio (tuya, en chiptune)'],
        ['joystick-andar', 'Móvil: el joystick mueve al personaje en las 4 direcciones'],
        ['guardar', 'Recarga la página: la partida sigue donde estabas'],
      ],
    },
    {
      id: 'furgo', titulo: '2 · Conducir por Badajoz', parte: 'Barrio · furgo',
      partida: { mapa: 'barrio', modo: 'furgo', flags: 'llaves', jugador: { x: 9, y: 9 }, furgo: furgo('barrio', 152, 168) },
      comprobar: [
        ['ayuda', 'Al subir sale la ayuda de controles (la primera vez)'],
        ['acelerar', 'Acelera, frena y marcha atrás'],
        ['joystick-furgo', 'Móvil: la furgo va hacia donde apunta el joystick'],
        ['maniobra', 'Atascada contra algo, hace la maniobra sola'],
        ['derrape', 'B (o X en teclado) en marcha: derrapa y deja marcas'],
        ['choque', 'Choque fuerte: tiembla la pantalla, chispas y rótulo'],
        ['radio', 'R / 📻: cambia de emisora y suena otra canción tuya'],
        ['trafico', 'Hay coches que circulan por su carril y giran en los cruces'],
        ['drones', 'Pasan drones con foco; si te escanean, sale aviso'],
        ['salidas', 'Sales al Centro (abajo) y a InventRolla (derecha)'],
        ['bajar', 'Parado, B te baja de la furgo'],
      ],
    },
    {
      id: 'empleo', titulo: '3 · Buscar trabajo', parte: 'Centro',
      partida: { mapa: 'centro', flags: 'llaves,conducido', jugador: { x: 7, y: 9, dir: 'arriba' } },
      comprobar: [
        ['oferta', 'Oficina de Empleo: el tablón te da la oferta de InventRolla'],
        ['curso', 'La profe Lola (derecha) te da el curso'],
        ['tarjeta', 'Encuentras la tarjeta en el suelo del Centro'],
        ['recomendacion', 'En el bar, Fermín te recomienda (con la tarjeta)'],
        ['contrato', 'De vuelta en la oficina: contrato y uniforme'],
        ['objetivos', 'Los objetivos van cambiando en cada paso'],
      ],
    },
    {
      id: 'casas', titulo: '4 · Las casas de Badajoz', parte: 'Centro · calle de abajo',
      partida: { mapa: 'centro', flags: 'llaves,conducido', jugador: { x: 15, y: 35, dir: 'arriba' } },
      comprobar: [
        ['teles', 'En las 4 casas la tele parpadea y habla de Musitoxic y la IMT'],
        ['maite', 'Maite'],
        ['ruben', 'Los padres de Rubén'],
        ['tomas', 'El abuelo Tomás'],
        ['quique', 'Quique, el informático: cuántica, sensores y SierraLAB'],
        ['vecinos', 'La vecina del coche eléctrico y el chaval que no puede pagar un piso'],
        ['alquila', 'La puerta de «SE ALQUILA» está cerrada'],
        ['concesionario', 'Cartel del concesionario Voltio'],
      ],
    },
    {
      id: 'terminal', titulo: '5 · Terminal y el Vaquero Atómico', parte: 'Diputación',
      partida: { mapa: 'diputacion', flags: 'llaves,conducido', jugador: { x: 3, y: 3, dir: 'arriba' } },
      comprobar: [
        ['abrir', 'A delante del ordenador abre la terminal'],
        ['teclas', 'Móvil: los botones de teclas y órdenes escriben sin teclado'],
        ['tab', 'Tab completa nombres y, pulsándolo otra vez, va pasando por las opciones'],
        ['ls-cat', 'ls, cd y cat recorren los archivos'],
        ['ping', 'ping sierralab: «te oímos»'],
        ['ssh', 'ssh a imt-torre y chat con sismico'],
        ['vaquero', './.vaquero_atomico en /srv/radio: suena El Vaquero Atómico'],
        ['man', 'man con los términos de informática'],
        ['cerrar', 'Cerrar la terminal devuelve al juego sin teclas pegadas'],
      ],
    },
    {
      id: 'quique-vaquero', titulo: '6 · Quique, después del Vaquero', parte: 'Casa de Quique',
      partida: { mapa: 'casa_quique', flags: 'llaves,conducido,sismico,tema:hidrogeno,tema:imt,vaquero_atomico,sismico_vaquero', jugador: { x: 5, y: 4, dir: 'arriba' } },
      comprobar: [
        ['dialogo', 'Quique reacciona a que has encontrado al Vaquero'],
        ['repite', 'Hablarle otra vez da otra respuesta, no la misma'],
      ],
    },
    {
      id: 'encargado', titulo: '7 · Primer día en InventRolla', parte: 'Nave',
      partida: { mapa: 'nave', flags: TRABAJO, jugador: { x: 13, y: 7, dir: 'arriba' } },
      comprobar: [
        ['escena', 'La puerta del despacho abre la escena del encargado'],
        ['tarea1', 'Te manda limpiar los 3 charcos del pasillo B'],
        ['charcos', 'Los charcos se limpian y cuenta la tarea'],
        ['vigilantes', 'Con contrato, los operarios no te persiguen'],
      ],
    },
    {
      id: 'cafe', titulo: '8 · El café y el cajón', parte: 'Nave',
      partida: { mapa: 'nave', flags: NAVE, jugador: { x: 1, y: 2, dir: 'arriba' } },
      comprobar: [
        ['cafe', 'La máquina da un café solo'],
        ['entregar', 'Llevas el café al encargado: tarea hecha'],
        ['ausente', 'Tercera tarea: el encargado desaparece'],
        ['cajon', 'En el cajón: la llave del laboratorio y la lista de pagos'],
      ],
    },
    {
      id: 'ajedrez-paco', titulo: '9 · Ajedrez con Paco y la bici', parte: 'Nave',
      partida: { mapa: 'nave', flags: TRABAJO, jugador: { x: 6, y: 4, dir: 'arriba' } },
      comprobar: [
        ['tablero', 'El tablero se ve entero y los botones quedan a un lado'],
        ['jugadas', 'Las piezas se mueven bien (con dedo, ratón y mando)'],
        ['ganar', 'Al ganar te da la bici'],
        ['bici', 'Fuera, B monta en la bici; no echa humo'],
      ],
    },
    {
      id: 'sigilo', titulo: '10 · Robar el módulo de hidrógeno', parte: 'Nave · zona roja',
      partida: { mapa: 'nave', flags: ROBO, lanzables: 0, jugador: { x: 16, y: 20, dir: 'arriba' } },
      comprobar: [
        ['conos', 'Los operarios vigilan con su cono de visión y les sube la sospecha'],
        ['tornillos', 'Coges tornillos, los lanzas para distraer y los recoges otra vez con A'],
        ['modulo', 'Coges el módulo en el laboratorio'],
        ['pillado', 'Si te pillan: pelea'],
        ['multa', 'Si pierdes: multa y te quitan el módulo'],
      ],
    },
    {
      id: 'pelea', titulo: '11 · Pelea directa', parte: 'Escena de pelea',
      partida: { mapa: 'nave', flags: ROBO, jugador: { x: 16, y: 20, dir: 'arriba' } },
      escena: { tipo: 'pelea', op: { rival: 'Operario', nivel: 1 } },
      comprobar: [
        ['golpes', 'Golpes, bloqueo y salto responden'],
        ['vida', 'Las barras de vida bajan y no tapan las caras'],
        ['ko', 'Ganar deja al rival K.O.'],
        ['musica', 'Suena la música de pelea'],
      ],
    },
    {
      id: 'multa', titulo: '12 · Multa en el patio', parte: 'InventRolla · fuera',
      partida: { mapa: 'inventrolla', flags: `${ROBO},multa`, jugador: { x: 20, y: 15, dir: 'derecha' } },
      comprobar: [
        ['portero', 'El portero no te deja entrar hasta limpiar'],
        ['charcos', 'Limpias los 3 charcos del patio y se va la multa'],
      ],
    },
    {
      id: 'despiece', titulo: '13 · Montar el hidrógeno', parte: 'Barrio · junto a la furgo',
      partida: { mapa: 'barrio', flags: `${ROBO},modulo_h2`, jugador: { x: 9, y: 9, dir: 'abajo' }, furgo: furgo('barrio', 152, 168) },
      comprobar: [
        ['aviso', 'Al subir a la furgo te propone montar el módulo'],
        ['despiece', 'La escena del despiece se entiende y se puede terminar'],
        ['h2', 'Después: pegatina H₂ en la furgo y la huella sube mucho menos'],
        ['objetivo', 'Objetivo final: «Próxima fase: la Industria Musitóxica»'],
      ],
    },
    {
      id: 'huella', titulo: '14 · Huella al límite', parte: 'Barrio · furgo',
      partida: { mapa: 'barrio', modo: 'furgo', flags: 'llaves,conducido', huella: 88, jugador: { x: 9, y: 9 }, furgo: furgo('barrio', 152, 168) },
      comprobar: [
        ['aviso', 'Aviso de huella alta y la barra parpadea'],
        ['conejos', 'El humo mata conejos mutantes'],
        ['cesped', 'Pisar el césped lo mata y sube la huella'],
        ['policia', 'Al pasar el límite te para la policía ambiental'],
      ],
    },
    {
      id: 'celda', titulo: '15 · Escapar de la celda', parte: 'Comisaría',
      partida: { mapa: 'carcel', flags: 'llaves,conducido,detenido', huella: 100, jugador: { x: 3, y: 3, dir: 'derecha' } },
      comprobar: [
        ['rufo', 'Hablas con el guardia Rufo a través de los barrotes'],
        ['objetos', 'Encuentras la goma y la horquilla: tirachinas'],
        ['foto', 'La foto del guardia y la lista de pagos (chantaje)'],
        ['ajedrez', 'Ajedrez con Rufo (nivel 2)'],
        ['fuga', 'Cualquier salida te deja libre en el Centro con la huella más baja'],
      ],
    },
    {
      id: 'a5', titulo: '16 · A-5: de Badajoz a la carretera', parte: 'Centro · salida este',
      partida: { mapa: 'centro', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 30, y: 18 }, furgo: furgo('centro', 560, 248, 0) },
      comprobar: [
        ['salir', 'Saliendo por la derecha del Centro apareces en la A-5, mirando hacia Mérida'],
        ['minimapa', 'El minimapa se abre abajo a la derecha (con rebote) y se cierra al volver a la ciudad'],
        ['etiqueta', 'Encima del minimapa: la carretera (A-5 azul, N- roja), el pueblo o «Campo a través»'],
        ['conducir', 'En la autovía se va más rápido; en el campo, lento; los ríos pequeños se vadean'],
        ['rios', 'El Guadiana y el Tajo solo se cruzan por los puentes'],
        ['trafico', 'Hay coches por las carreteras, por su carril; si te pones delante frenan y pitan'],
        ['choque', 'Chocar con un coche: golpe, temblor y el coche se para'],
        ['pueblos', 'Al entrar en un pueblo sale su nombre y su población'],
        ['merida', 'Sucursal de InventRolla en Mérida: vallada, no se entra'],
        ['bajar', 'En carretera no te deja bajar'],
        ['volver', 'Volviendo hacia Badajoz entras en el Centro con la furgo'],
        ['guardar', 'Recargar en plena carretera: sigues donde estabas'],
        ['movil', 'Móvil: el minimapa no tapa los diálogos ni choca con los controles'],
      ],
    },
    {
      id: 'imt-madrid', titulo: '17 · Madrid y la IMT', parte: 'Madrid · Plaza de Castilla',
      partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 0, y: 0 }, furgo: { mapa: 'espana', lugar: 'imt' } },
      comprobar: [
        ['torres', 'Las Torres KIO, inclinadas, con el edificio de la IMT delante'],
        ['valla', 'La valla roja no deja pasar y explica por qué'],
        ['minimapa-imt', 'En el minimapa, la IMT late en rojo'],
        ['madrid', 'Madrid se siente grande: calles, M-30, M-40, A-1… A-6'],
        ['getafe', 'Sucursal de InventRolla en Getafe'],
        ['casa', 'El icono de casa del minimapa apunta a Badajoz desde el borde'],
      ],
    },
    {
      id: 'lidar-nave', titulo: '18 · El LiDAR del almacén', parte: 'Nave · almacén',
      partida: { mapa: 'nave', flags: TRABAJO, jugador: { x: 18, y: 6, dir: 'arriba' } },
      comprobar: [
        ['objeto', 'En el almacén (arriba a la derecha) hay un AGV desguazado con el LiDAR girando'],
        ['sigilo', 'La operaria del almacén vigila: hay que cogerlo sin que te vea'],
        ['despiece', 'Al subir a la furgo propone montarlo; el cabezal va en el techo y el proceso dentro'],
        ['textos', 'Las explicaciones de cada hueco se entienden y son correctas'],
      ],
    },
    {
      id: 'lidar-carretera', titulo: '19 · LiDAR en carretera', parte: 'A-5 · con LiDAR',
      partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido,lidar', jugador: { x: 0, y: 0 }, furgo: { mapa: 'espana', lugar: 'Mérida' } },
      comprobar: [
        ['motores', 'Se oyen los motores de alrededor, a su lado (izquierda/derecha) y más fuerte cerca'],
        ['marcas', 'Los coches que vienen hacia ti se marcan en rojo, temblando un poco'],
        ['pitidos', 'Pitidos del lado del peligro, cada vez más seguidos al acercarse'],
        ['sin-falsas', 'Coches que se alejan o pasan lejos: ni marca ni pitido'],
        ['obstaculos', 'Ir hacia una valla, edificio o río grande: aviso antes del golpe'],
        ['fuera', 'Si el peligro está fuera de la pantalla, una flecha roja en el borde'],
        ['ciudad', 'También funciona en Badajoz, con el tráfico de la ciudad'],
        ['pista', 'Sin LiDAR, tras el primer choque fuerte sale la pista de dónde conseguirlo'],
      ],
    },
    {
      id: 'mandos', titulo: '20 · Mandos', parte: 'Barrio · furgo',
      partida: { mapa: 'barrio', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 9, y: 9 }, furgo: furgo('barrio', 152, 168) },
      comprobar: [
        ['ps3', 'Mando de PS3 por USB (Chrome, botón «🎮 Mando PS3»)'],
        ['generico', 'Mando genérico tipo Xbox'],
        ['gatillos', 'R2 acelera y L2 frena; la palanca gira'],
        ['vibracion', 'Vibra al chocar'],
        ['menus', 'Con el mando se pasan diálogos y se eligen respuestas'],
      ],
    },
    {
      id: 'competencias', titulo: '21 · Competencias (constelaciones)', parte: 'Barrio · menú ✦',
      partida: { mapa: 'barrio', modo: 'furgo', flags: `${TRABAJO},hidrogeno,lidar`, jugador: { x: 9, y: 9 }, furgo: furgo('barrio', 152, 168),
        competencias: { xp: { percepcion: 14, acustica: 4, electromagnetismo: 2, quimica: 0, radiacion: 0, cuantica: 0 } } },
      comprobar: [
        ['avisos', 'Al cargar salen avisos de competencias nuevas (PIR, barrera, LiDAR…), uno detrás de otro'],
        ['enlace', 'El enlace del aviso abre la ficha en /tecnologia/competencias/#… con su formación de INCUAL'],
        ['abrir', 'C, Select del mando o el botón «✦ Competencias» abren el mapa de constelaciones'],
        ['familias', '← → al pasar del borde, Q / E o ◀ ▶ cambian de familia (A–F)'],
        ['niveles', '↑ ↓ suben y bajan de nivel (I abajo, V arriba)'],
        ['estados', 'Adquiridas brillan, disponibles laten, bloqueadas apagadas'],
        ['lineas', 'Requisitos del juego en línea continua; relaciones científicas en discontinua, también entre familias'],
        ['zoom', 'Zoom con + −, rueda o pellizco sin que el navegador haga zoom; arrastrar mueve el cielo'],
        ['movil', 'Móvil: tocar una estrella la elige; tocarla otra vez abre la ficha'],
        ['xp', 'Cambiar de emisora, ganar peleas, limpiar charcos o esquivar con el LiDAR sube la experiencia'],
        ['guardar', 'Recarga: la experiencia y las competencias siguen ahí'],
      ],
    },
    // Z · recados del tío Pedro, hartómetro, limpiabajos, taller de Bill y sueños (recados.js)
    {
      id: 'limpiabajos', titulo: 'Z1 · Limpiabajos: mantén Q junto a la furgo', parte: 'Recados y hartómetro',
      partida: { mapa: 'barrio', modo: 'pie', flags: TRABAJO, jugador: { x: 5, y: 8, dir: 'arriba' } },
      comprobar: [
        ['regalo', 'Con el contrato, el tío Pedro te regala el limpiabajos (sale el aviso 💥)'],
        ['boton', 'Junto a la furgo (dentro o a pie, a unas 3 casillas) aparece el botón «Q quitar»; lejos, desaparece'],
        ['mantener', 'Mantén Q (o el botón con el ratón): ondas, humo y chispas bajo la furgo cada tercio de segundo'],
        ['coches', 'Los coches de alrededor salen volando, rebotan y vuelven a su carril o quedan tirados'],
        ['movil', 'Móvil: el botón 🔧 pasa a «Q quitar» en naranja junto a la furgo, también a pie'],
        ['mando', 'Mando: △ mantenido hace lo mismo'],
      ],
    },
    {
      id: 'recados', titulo: 'Z2 · Recados del tío Pedro: cerveza y veterinario', parte: 'Recados y hartómetro',
      partida: { mapa: 'barrio', modo: 'pie', flags: 'llaves,conducido', jugador: { x: 5, y: 8, dir: 'arriba' }, dinero: 100 },
      comprobar: [
        ['encargo', 'Hablando con él, te pide cerveza: sale el encargo 📝 debajo del objetivo'],
        ['harto', 'Debajo de su nombre, en el diálogo, el hartómetro 😤 sube un poco'],
        ['tienda', 'Ultramarinos (abajo a la izquierda): la tendera te da el pack; vuelves y te paga 8 €'],
        ['descanso', 'Recién entregado, una hora de juego sin recados («Hoy no tengo recados»)'],
        ['perro', 'El siguiente: el perro te sigue por el barrio, por las puertas y en la furgo'],
        ['vacuna', 'En la clínica veterinaria (al lado de la tienda), sin el perro no; con él, vacuna puesta'],
        ['vuelta', 'Al devolvérselo te paga 15 € y el perro vuelve a su sitio junto al tío'],
      ],
    },
    {
      id: 'furgo-casa', titulo: 'Z3 · El tío Pedro quiere sentir la furgo', parte: 'Recados y hartómetro',
      partida: { mapa: 'centro', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 20, y: 15 }, furgo: furgo('centro', 300, 248),
        recados: { furgo: { activo: true, lejos: 0, sms: 0 } } },
      comprobar: [
        ['objetivo', 'Sale el encargo 📱 «apárcala junto a su casa»'],
        ['sms', 'Cada 2 horas de juego, SMS del tío Pedro («La furgo. A casa. YA.») y el hartómetro sube'],
        ['lejos', 'Si le hablas sin la furgo cerca, te dice que no la siente'],
        ['cerca', 'Aparcada delante de su casa (en la avenida del barrio vale): «¿La oyes?», 5 € y sube el hartómetro'],
        ['solo', 'Si la furgo pasa 6 horas de juego fuera del barrio, el SMS llega solo'],
      ],
    },
    {
      id: 'harto-pedro', titulo: 'Z4 · Hartómetro lleno: irse de casa', parte: 'Recados y hartómetro',
      partida: { mapa: 'barrio', modo: 'pie', flags: 'llaves,conducido', jugador: { x: 5, y: 8, dir: 'arriba' }, dinero: 200,
        recados: { harto: { pedro: 100 } } },
      comprobar: [
        ['pensar', 'Al hablarle, Tocarlos piensa: «desde los 11 años… ahora tienes 31»'],
        ['objetivo', 'Encargo 😤: camperizar la furgo en el taller de Bill (Mérida)'],
        ['menu', 'Menú (C): abajo sale el hartómetro de cada uno'],
        ['bloqueo', 'Con el de InventRolla lleno, en la nave no te dejan hacer turnos (lo mismo con el voluntariado de WTF)'],
      ],
    },
  ];

  // Un hito por cada campamento de WTF (los espacios de la Red Natura 2000 de mundo/a5.json): aparece en el panel
  // en cuanto se ha cargado el mapa de España. Llevan directamente al aparcamiento, con la furgo.
  // Hora del juego para hoy a las hh:mm (hora peninsular), para los hitos de día y de noche.
  const hoyA = (h, m = 0) => {
    const C = window.CaravanCielo, l = C.local(Date.now()), z = l.zona === 'CEST' ? 2 : 1;
    return Date.UTC(l.año, l.mes, l.dia, h, m) - z * 3600000;
  };

  window.CaravanHitosDinamicos = () => {
    const V = window.CaravanViaje && window.CaravanViaje.datos;
    if (!V) return [];
    const T = 16, conBici = 'llaves,conducido,bici';
    // una casilla de río grande con campo a los lados (para cruzar en bici)
    let rio = null;
    for (let y = 100; y < V.filas - 10 && !rio; y++) for (let x = 100; x < V.cols - 10 && !rio; x++) {
      if (V.leer(x, y) === 5 && [-1, -2, -3, 1, 2].every((d) => V.leer(x + d, y) === 0)) rio = { x, y };
    }
    // gasolineras: una sin nada por descubrir cerca (Bill llega tras el fundido) y otra con algo cerca (Bill tarda)
    const lejos = (gs) => V.lugares.every((l) => Math.hypot(l.x - gs.x, l.y - gs.y) > 26000 * V.k);
    const gasRapida = V.gasolineras.find(lejos), gasLenta = V.gasolineras.find((gs) => !lejos(gs));
    const enCabina = (gs) => ({ x: Math.floor(gs.cabina.x / T), y: Math.floor(gs.cabina.y / T) + 1 });
    const todos = V.lugares.map((l) => `poi-${l.id}`).join(',');
    const taller = V.recintos.find((r) => r.tipo === 'taller');
    const viaje = [
      ...(taller ? [{ id: 'taller-bill', titulo: 'Z5 · Taller de Bill el Púas: camperizar la furgo', parte: 'Recados y hartómetro',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido,quiero_irme', dinero: 200, jugador: { x: 1, y: 1 },
          furgo: { mapa: 'espana', lugar: taller.id }, reloj: hoyA(12), recados: { harto: { pedro: 100 } } },
        comprobar: [['nave', 'En las afueras de Mérida, la nave gris con «BILL» y su grúa naranja; B naranja en el minimapa'],
          ['puerta', 'Aparcas y entras a pie por la puerta sur'],
          ['sin-furgo', 'Sin la furgo en la explanada, Bill no la camperiza'],
          ['precio', 'Con menos de 120 €, no fía; con 120 € o más, pregunta (A: sí, B: no)'],
          ['hecho', 'Fundido de 3 horas: cama, cortinas, hornillo y nevera'],
          ['irse', 'De vuelta en el barrio, el tío Pedro te pregunta qué te pasa: si dices que sí, despedida y vives en la furgo']] }] : []),
      { id: 'dormir', titulo: 'Z6 · Dormir en la furgo: el sueño', parte: 'Recados y hartómetro',
        partida: { mapa: 'barrio', modo: 'pie', flags: 'llaves,conducido,camper,independiente', jugador: { x: 9, y: 8 }, reloj: hoyA(23),
          recados: { harto: { pedro: 40, inventrolla: 80, wtf: 0 } } },
        comprobar: [['menu', 'Menú (C) → 🛏 Dormir en la furgo (junto a ella y parada)'],
          ['fundido', 'Fundido «Zzz…» hasta las 8 de la mañana (de día, siesta de 4 horas)'],
          ['sueno', 'Colores que giran, setas, y un personaje del cómic que cuenta una página, con su texto tal cual y la página al final'],
          ['otro', 'La siguiente vez que duermes, cuenta otra página (otro personaje)'],
          ['despertar', 'Al despertar: los hartómetros bajan y la pantalla sigue psicodélica un rato'],
          ['sin-camper', 'Sin camperizar o sin haberte ido de casa del tío, no deja dormir (lo dice un rótulo)']] },
      { id: 'carriles-autovia', titulo: 'V1 · Autovía de 3 carriles (A-5 en Madrid)', parte: 'Carriles y tráfico',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:3' }, reloj: hoyA(12) },
        comprobar: [
          ['carriles', 'Tres carriles por sentido, con mediana verde y rayas discontinuas; el minimapa dice «3+3»'],
          ['trafico', 'Los coches van por su carril, se ponen detrás del lento y adelantan por la izquierda (intermitente naranja)'],
          ['derecha', 'Tras adelantar vuelven al carril derecho'],
          ['parado', 'Si te paras en un carril, los de detrás frenan, pitan y te esquivan por otro carril'],
          ['roce', 'Pasar rozando a un coche a mucha velocidad da puntos («ROCE +…») y encadena el combo'],
          ['derrape', 'Un derrape largo da puntos («DERRAPE +…»); si chocas, se pierde'],
          ['choque', 'Chocar rompe el combo'],
        ] },
      { id: 'carriles-autovia2', titulo: 'V2 · Autovía de 2 carriles (A-5)', parte: 'Carriles y tráfico',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:2' }, reloj: hoyA(12) },
        comprobar: [['carriles', 'Dos carriles por sentido («2+2»)'], ['gasolinera', 'Gasolineras junto a la autovía, con su cabina azul'], ['senal', 'Señal azul A-5 en el arcén']] },
      { id: 'carriles-nacional', titulo: 'V3 · Nacional de doble sentido (N-430)', parte: 'Carriles y tráfico',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:N-430:1' }, reloj: hoyA(12) },
        comprobar: [['carriles', 'Un carril por sentido con raya central («1+1»)'], ['adelanta', 'Algún coche adelanta por el carril contrario si no viene nadie (¡ojo si vas de frente!)']] },
      { id: 'noche', titulo: 'V4 · De noche en la A-5', parte: 'Reloj y cielo',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:2' }, reloj: hoyA(22, 30) },
        comprobar: [['oscuro', 'Es de noche: todo oscuro salvo los faros (los tuyos y los de los coches)'], ['hora', 'La hora (arriba a la derecha) avanza un minuto por segundo'],
          ['cielo', 'V: mirar al cielo; se ve la Luna con su fase y los datos de salida y puesta']] },
      { id: 'inaba-carretera', titulo: 'V5 · INABA en carretera', parte: 'Huella e INABA',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', huella: 80, jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:2' }, reloj: hoyA(12) },
        comprobar: [
          ['dron', 'Se te pegan drones del INABA (luz rosa) y avisan de la huella; llega un SMS del INABA'],
          ['aviso', 'Al seguir conduciendo (huella > 80 %), el dron avisa de que manda una patrulla'],
          ['patrulla', 'Con la huella al 100 %, sale una patrulla del INABA (rombos morados y amarillos) que te persigue'],
          ['escapar', 'Si te alejas mucho, la despistas; si te pilla, diálogo con el arlequín del chip IMT y a la celda'],
        ] },
      { id: 'inaba-ciudad', titulo: 'V6 · INABA en la ciudad', parte: 'Huella e INABA',
        partida: { mapa: 'barrio', modo: 'furgo', flags: 'llaves,conducido', huella: 101, jugador: { x: 9, y: 9 }, furgo: furgo('barrio', 152, 168), reloj: hoyA(12) },
        comprobar: [['coche', 'Un coche del INABA entra por una calle y va directo a por ti'], ['bici', 'En bici la huella baja y el coche se va'],
          ['arlequin', 'Si te pilla: el arlequín con gorro de bufón y el chip IMT parpadeando en el cuello']] },
      ...(rio ? [{ id: 'bici-rio', titulo: 'V7 · En bici cruzando un río', parte: 'Bici y Bill',
        partida: { mapa: 'espana', modo: 'pie', bici: true, flags: conBici, jugador: { x: rio.x - 2, y: rio.y, dir: 'derecha' }, furgo: { mapa: 'espana', x: (rio.x - 5) * T + 8, y: rio.y * T + 8, ang: 0 }, reloj: hoyA(12) },
        comprobar: [['cruzar', 'En bici cruzas el río (→); a pie (B para bajarte de la bici) no'], ['furgo', 'La furgo se queda al otro lado: F roja en el minimapa'],
          ['coches', 'Por la carretera, los coches te pitan y frenan si te pones delante']] }] : []),
      ...(gasRapida ? [{ id: 'bill-rapido', titulo: `V8 · Bill el Púas (fundido) · ${gasRapida.nombre || 'gasolinera'}`, parte: 'Bici y Bill',
        partida: { mapa: 'espana', modo: 'pie', bici: true, flags: conBici, jugador: { ...enCabina(gasRapida), dir: 'arriba' }, furgo: { mapa: 'barrio', x: 152, y: 168, ang: 0 }, reloj: hoyA(12) },
        comprobar: [['cabina', 'Junto a la cabina azul, A: llamas al seguro y contesta Bill el Púas'], ['fundido', 'Fundido a negro, la hora corre (de 30 min a 4 h) y aparece la furgo'],
          ['sms', 'Llega un SMS de Bill (T para leerlo)']] }] : []),
      ...(gasLenta ? [{ id: 'bill-lento', titulo: `V9 · Bill tarda (cerca de algo) · ${gasLenta.nombre || 'gasolinera'}`, parte: 'Bici y Bill',
        partida: { mapa: 'espana', modo: 'pie', bici: true, flags: conBici, jugador: { ...enCabina(gasLenta), dir: 'arriba' }, furgo: { mapa: 'barrio', x: 152, y: 168, ang: 0 }, reloj: hoyA(12) },
        comprobar: [['intuyes', '«Intuyes que Bill va a tardar…» y te aconseja explorar la zona'], ['minimapa', 'La grúa (B naranja) sale en el minimapa y en el mapa (M), camino de la gasolinera'],
          ['descubrir', 'Cerca hay algo por descubrir: al acercarte, «📍 Descubierto…»'], ['llega', 'Cuando llega (unos minutos reales), deja la furgo en la gasolinera y manda un SMS']] }] : []),
      { id: 'mapa-todo', titulo: 'V10 · Mapa con todo descubierto', parte: 'Mapa, móvil y cielo',
        partida: { mapa: 'espana', modo: 'furgo', flags: `llaves,conducido,${todos}`, jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:2' }, reloj: hoyA(12) },
        comprobar: [['mapa', 'M: mapa pixelado con los iconos de todo lo descubierto'], ['lista', 'La lista de la derecha centra el mapa en cada sitio y dice de dónde sale (OSM…)'],
          ['ficcion', 'Basscolgado, SierraLAB e InventRolla llevan la etiqueta «ficción»'], ['zoom', 'A / ＋ acerca; con el ratón o el dedo se arrastra'],
          ['iconos', 'En el mundo y en el minimapa salen los iconos de lo descubierto']] },
      { id: 'movil', titulo: 'V11 · Móvil y cielo', parte: 'Mapa, móvil y cielo',
        partida: { mapa: 'barrio', modo: 'pie', flags: 'llaves', jugador: { x: 9, y: 9 }, reloj: hoyA(19, 30),
          movil: { sms: [{ de: 'Tio Pedro', texto: 'Cuida la furgo, que es lo unico que tengo de valor.', t: hoyA(9), leido: false }], record: 0 } },
        comprobar: [['inicio', 'T: el móvil enseña la hora, la fecha, la cobertura y un sobre (SMS sin leer)'], ['sms', 'Menú → Mensajes: se lee el SMS del tío Pedro'],
          ['llamar', 'Contactos → Bill: «solo coge llamadas de cabina»'], ['snake', 'Snake: se juega con las flechas y guarda el récord'],
          ['cielo', 'V: el Sol se está poniendo; ↑↓ mueven la hora de la vista; el calendario de la Luna del mes'], ['terminal', 'En la terminal de la oficina, «sol» y «luna» dan lo mismo en texto']] },
      // X: atropellos, basura, bici con B, pausa, InventRolla por dentro, análisis de campo y mapa por descubrir
      { id: 'pausa-comandos', titulo: 'X1 · Pausa y comandos', parte: 'Pausa, bici y atropellos',
        partida: { mapa: 'barrio', modo: 'pie', flags: 'llaves', jugador: { x: 9, y: 9 }, reloj: hoyA(12) },
        comprobar: [['pausa', 'P (Start en el mando): menú «PAUSA»; el juego se para'], ['comandos', 'Pausa → Comandos: tabla de teclado, mando y táctil'],
          ['volver', '«Volver» regresa a la pausa; B o P cierran']] },
      { id: 'bici-b', titulo: 'X2 · Bici con B', parte: 'Pausa, bici y atropellos',
        partida: { mapa: 'barrio', modo: 'furgo', flags: 'llaves,conducido,bici', jugador: { x: 9, y: 9 }, furgo: furgo('barrio', 152, 168), reloj: hoyA(12) },
        comprobar: [['furgo', 'Parado en la furgo, B: te bajas ya montado en la bici'], ['pie', 'A pie, B monta y desmonta (X también)'],
          ['sin', 'Sin la bici ganada a Paco, B te dice que aún no la tienes']] },
      { id: 'atropello-dinero', titulo: 'X3 · Atropello con dinero: dron ambulancia', parte: 'Pausa, bici y atropellos',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido,bici', dinero: 100, jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:2' }, reloj: hoyA(12) },
        comprobar: [['cruzar', 'Bájate (X) y métete en un carril justo delante de un coche: te atropella (temblor, «¡Un coche te ha arrollado!»)'],
          ['frenan', 'Si estás en el carril con tiempo, los coches frenan y pitan; los de atrás no te pasan por encima'],
          ['dron', 'Con 60 € o más: baja el dron blanco de la cruz verde, te cura en el sitio y te cobra 60 €'],
          ['ciudad', 'En el barrio pasa lo mismo si te cruzas sin mirar']] },
      { id: 'atropello-sin', titulo: 'X4 · Atropello sin dinero: ambulancia chunga', parte: 'Pausa, bici y atropellos',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido,bici', dinero: 0, jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:2' }, reloj: hoyA(12) },
        comprobar: [['ambulancia', 'Sin dinero: llega una ambulancia oxidada echando humo y baja un sanitario'],
          ['pinchazo', 'Te pinchan «la vitamina especial»: colores que giran y la pantalla que respira ~75 s'],
          ['delirios', 'Salen frases raras de vez en cuando; al acabar, «Se te pasa el colocón»']] },
      { id: 'basura', titulo: 'X5 · Basura y drones del INABA', parte: 'Huella e INABA',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido,bici', huella: 90, jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:N-430:1' }, reloj: hoyA(12) },
        comprobar: [['avisos', 'Los drones avisan bajito: un letrero rosa encima («HUELLA 90%», «PATRULLA AVISADA») y un SMS; sin carteles que paren el juego'],
          ['ver', 'En las cunetas hay botellas, latas, bolsas, neumáticos y cartones; brillan de vez en cuando'],
          ['recoger', 'A pie o en bici, al pasar por encima se recogen: «-2,5 HUELLA» y 🗑 en el inventario'],
          ['drones', 'El dron dice «CONDUCTA CIVICA» y se va; durante un rato no vuelven']] },
      ...((V.recintos.find((r) => r.puerta) || null) ? [(() => {
        const r = V.recintos.find((q) => q.puerta);
        return { id: 'inventrolla-nave', titulo: `X6 · Dentro de InventRolla (${r.texto.split('·')[1].split('.')[0].trim()})`, parte: 'InventRolla',
          partida: { mapa: 'espana', modo: 'pie', flags: 'llaves,conducido,bici', jugador: { x: r.puerta.x, y: r.puerta.y + 1, dir: 'arriba' }, furgo: { mapa: 'espana', lugar: r.id }, reloj: hoyA(12) },
          comprobar: [['puerta', 'La nave tiene una puerta al sur con luz verde; ↑ para entrar'], ['grupo', 'Dentro, un grupo electrógeno enorme que vibra y echa humo'],
            ['textos', 'A en el grupo, el depósito y el cuadro: cómo funciona (motor diésel + alternador)'], ['operaria', 'La operaria explica que la sucursal no está en la red'],
            ['salir', 'Por la puerta de abajo vuelves a la calle, junto a la valla']] };
      })()] : []),
      ...(V.espacios[0] ? [(() => {
        const e = V.espacios[0], m = V.extra[`wtf-${e.id}`], c = m.carteles.find((q) => q.analisis === 'arboles');
        return { id: 'campo-libreta', titulo: `X7 · Analizar el bosque (${e.nombre})`, parte: 'Red Natura 2000 · campo',
          partida: { mapa: `wtf-${e.id}`, modo: 'pie', flags: `llaves,conducido,bici,wtf-charla-${e.id},wtf-conocido`, jugador: { x: c.x, y: c.y + 1, dir: 'arriba' }, furgo: furgo(`wtf-${e.id}`, 48, 168), reloj: hoyA(12) },
          comprobar: [['arbol', 'A en el árbol con cinta: especies de árboles registradas en GBIF (científico y común)'],
            ['aves', 'Observatorio (arriba): un avistamiento del juego entre las aves más registradas'],
            ['agua', 'Pasarela del arroyo: efímeras, plecópteros y tricópteros de GBIF; el estado oficial, «pendiente»'],
            ['libreta', 'C → Libreta: todo apuntado a mano, con fecha, sitio y fuente; al final, «Pendiente: el robot explorador»'],
            ['hora', 'Cada análisis gasta su tiempo (el reloj avanza)']] };
      })()] : []),
      { id: 'mapa-niebla', titulo: 'X8 · Mapa por descubrir', parte: 'Mapa, móvil y cielo',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'Badajoz' }, reloj: hoyA(12), viaje: null },
        comprobar: [['badajoz', 'M: solo se ve Badajoz; lo demás, tapado («Tocarlos nunca ha salido de Badajoz»)'],
          ['estela', 'Conduce un rato y vuelve a abrirlo: se destapa lo que has visto (unos 9 km alrededor)'],
          ['nombres', 'Los nombres de las ciudades solo salen si ya las has visto'], ['guardar', 'Al recargar la página, lo visto sigue visto']] },
      { id: 'palanca', titulo: 'X9 · Palanca: apartar coches', parte: 'Pausa, bici y atropellos',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:2' }, reloj: hoyA(12) },
        comprobar: [['encajonada', 'Para la furgo pegada a otros coches (espera a que te alcancen) y pulsa Q (△ en el mando, 🔧 en táctil)'],
          ['vuelta', 'Tocarlos sale del maletero con la palanca y da una vuelta rápida a la furgo levantando polvo'],
          ['rebote', 'Los coches cercanos salen despedidos girando, rebotan en la furgo y entre ellos («¡CLONK!», «¡CATAPUM!»)'],
          ['vuelven', 'Si caen en su misma carretera vuelven al carril; si caen fuera (o en otra vía), quedan siniestrados un rato echando humo'],
          ['lejos', 'Sin coches a menos de unos 60 px, o en marcha, la palanca no sale (lo dice un rótulo)'],
          ['ciudad', 'En el barrio pasa lo mismo con el tráfico de la avenida']] },
      // Y · mundo vivo: INABA, accesos a las ciudades, Natura en desvío, basura, fauna y simulación ambiental
      { id: 'detencion', titulo: 'Y1 · Detención en carretera', parte: 'Mundo vivo',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', huella: 95, jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:2' }, reloj: hoyA(12) },
        comprobar: [['patrulla', 'Con la huella alta llega una patrulla del INABA y te alcanza'],
          ['arlequines', 'Bajan arlequines del INABA; cada agente conserva su paleta (no cambian de color)'],
          ['paliza', 'Paliza corta («¡PAF!», «¡ZAS!»), fundido lento a negro y apareces en el calabozo'],
          ['carcelero', 'El carcelero del diálogo es un arlequín del INABA, con el mismo retrato que el sprite'],
          ['una-vez', 'La detención no se repite en bucle; la furgo, el inventario y el mundo siguen como estaban']] },
      ...['norte', 'sur', 'este', 'oeste'].map((lado, i) => {
        const q = (V.accesos || []).find((a) => a.pueblo === 'Badajoz' && a.lado === lado);
        const sg = q && V.senalesSalida.find((x) => x.texto === q.nombre);
        return { id: `acceso-${lado}`, titulo: `Y${i + 2} · Entrar en Badajoz por el ${lado}`, parte: 'Accesos a las ciudades',
          partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 },
            furgo: { mapa: 'espana', lugar: sg ? `senal:${q.nombre}` : `acceso:Badajoz:${lado}` }, reloj: hoyA(12) },
          comprobar: [
            ...(sg ? [['senal', `Señal «SALIDA · ${q.nombre}» en el arcén derecho, con flecha en diagonal`],
              ['desvio', 'Ramal de salida a la derecha hasta la glorieta (sin cruzar la autovía)']] : [['sin-senal', 'Este acceso sale directo de una carretera cercana: no lleva ramal']]),
            ['glorieta', `En la glorieta, rótulo «${q ? q.nombre : 'Badajoz'}»; tomas el acceso a la ciudad`],
            ['entra', `Entras por el ${lado}: apareces en el lado ${lado} del mapa de la ciudad`],
            ['sale', 'Puedes volver a salir por cualquiera de los cuatro lados y apareces en su acceso'],
          ] };
      }),
      ...(() => {
        const sg = V.senalesSalida.find((x) => x.color === 'marron');
        const e = sg && V.espacios.find((x) => x.nombre === sg.texto);
        return e ? [{ id: 'natura-desvio', titulo: `Y6 · Desvío a ${e.nombre}`, parte: 'Accesos a las ciudades',
          partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: `senal:${e.nombre}` }, reloj: hoyA(12) },
          comprobar: [['marron', 'Señal marrón (destino natural) antes de la salida'],
            ['fuera', 'La reserva no está en la carretera: ramal → glorieta → acceso → aparcamiento P'],
            ['panel', 'En el aparcamiento, el panel de WTF; entras como siempre'],
            ['vuelta', 'Al salir, vuelves a la glorieta y a la carretera por el ramal de incorporación']] }] : [];
      })(),
      { id: 'basura-furgo', titulo: 'Y7 · Recoger basura desde la furgo', parte: 'Mundo vivo',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:N-430:1' }, reloj: hoyA(12) },
        comprobar: [['caja', 'Despacio junto a un residuo sale la caja «A»; al pulsar A vuela a la furgo con sonido («+1 …»)'],
          ['tipos', 'Hay plástico, vidrio, metal, papel, electrónico e industrial (bidones cerca de las naves)'],
          ['hud', 'El HUD cuenta 🗑 n/24; con 24 avisa de que está lleno'],
          ['no-vuelve', 'Lo recogido no reaparece al momento (tarda horas de juego, más si la zona está sucia)'],
          ['reciclaje', 'En el punto de reciclaje de un campamento WTF se clasifica por contenedores']] },
      { id: 'fauna', titulo: 'Y8 · Fauna y rescate', parte: 'Mundo vivo',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', huella: 60, jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:N-430:1' }, reloj: hoyA(12) },
        comprobar: [['especies', 'Junto a la carretera aparecen conejos (algunos mutantes), liebres, zorros, jabalíes, erizos, aves…; el lince, muy rara vez'],
          ['conducta', 'Se mueven, comen, descansan, huyen de la furgo; a veces hay crías'],
          ['no-atropello', 'No se les puede atropellar: se apartan'],
          ['desmayo', 'Con el humo de la furgo alguno se queda desmayado (ficción del juego)'],
          ['coger', 'A pie, A lo coge en brazos; al subir va al transportín (2 plazas; 4 con la mejora del taller)'],
          ['protegida', 'Con el jabalí o el lince hace falta experiencia o ayuda de WTF'],
          ['hospital', 'En el hospital del campamento WTF lo entregas; luego llegan SMS: recuperado y liberado'],
          ['efectos', 'Sube la reputación con WTF y el eje va hacia ecologista; la huella no baja']] },
      { id: 'mundo-vivo', titulo: 'Y9 · Turnos, voluntariado y Observatorio', parte: 'Mundo vivo',
        partida: { mapa: 'espana', modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 1, y: 1 }, furgo: { mapa: 'espana', lugar: 'via:A-5:2' }, reloj: hoyA(12) },
        comprobar: [['turno', 'En la nave de InventRolla, turno de 4 h: +45 €, sube la reputación con InventRolla, el eje va a emprendedor'],
          ['voluntariado', 'En la recepción de WTF, voluntariado de 3 h: sube la reputación con WTF'],
          ['ciclos', 'Pasan los ciclos (cada 2 h de juego): con mucha industria, más basura, campo más pardo y bruma'],
          ['observatorio', 'Pausa → 🌿 Observatorio: riqueza, abundancia, natalidad, mortalidad, éxito reproductor, hábitat, estado de conservación, contaminación'],
          ['extinta', 'Una especie que desaparece de la región no vuelve aunque trabajes para WTF'],
          ['persistencia', 'Recarga la página: el estado del mundo, la carga y los animales en rehabilitación siguen igual']] },
    ];
    return [...viaje, ...V.espacios.map((e, i) => ({
      id: `wtf-${e.id}`, titulo: `W${i + 1} · WTF en ${e.nombre}`, parte: `Red Natura 2000 · ${e.codigo}`,
      partida: { mapa: `wtf-${e.id}`, modo: 'furgo', flags: 'llaves,conducido', jugador: { x: 3, y: 10 }, furgo: furgo(`wtf-${e.id}`, 48, 168) },
      comprobar: [
        ['logo', 'El panel con el panda pixelado de WTF junto al aparcamiento'],
        ['cartel', 'El cartel dice el código Natura 2000, el nombre y de dónde sale el aparcamiento (OSM, Wikidata)'],
        ['bajar', 'Bajas de la furgo (X) y sigues el sendero a pie hasta el campamento'],
        ['activista', 'La activista de WTF habla del espacio (y de la mina, si la hay)'],
        ...(e.minas && e.minas.length ? [['mina', `Al fondo, tras la valla, la explotación: ${e.minas[0].nombre || 'cantera'} (cartel con los km reales)`]] : []),
        ['volver', 'Con la furgo, por la izquierda, de vuelta a la carretera junto al aparcamiento'],
        ['mundo', 'En el mapa de España: P verde y panda sobre el aparcamiento; punto verde W en el minimapa'],
      ],
    }))];
  };
})();
