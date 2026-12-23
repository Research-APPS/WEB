// CAR(A)VAN · datos de la fase beta: Badajoz (barrio y centro) hasta conseguir trabajo en InventRolla.
// Cada mapa es una rejilla de caracteres: una fila por línea, todas del mismo ancho. Leyenda en `tiles`.
// {nombre} y {corto} en los textos se cambian por el nombre del protagonista.
// Condiciones (`si`): flags separados por comas; «!flag» = que no lo tengas. `hace`: flags que se ganan.
window.CARAVAN = {
  // El protagonista sale al azar de esta lista (pendiente: la lista definitiva).
  nombres: ["Tocarlos el Niño Rave"],

  tiles: {
    ".": "hierba", "F": "flores", "m": "césped muerto", "T": "árbol", "-": "acera",
    "=": "carretera (horizontal)", "|": "carretera (vertical)", "+": "cruce", "A": "aparcamiento", "X": "barrera",
    "#": "edificio", "L": "edificio de ladrillo", "R": "casa arcoíris", "D": "puerta", "S": "cartel", "~": "río",
    "O": "fuente", "W": "pared", "_": "suelo", "P": "escritorio", "E": "salida", "K": "mostrador", "M": "mesa",
    "N": "tablón", "z": "zona roja", "C": "cajas", "r": "charco de residuos", "V": "máquina de café",
    "Y": "puerta del laboratorio", "B": "barrotes", "J": "puerta de la celda", "c": "catre", "t": "taburete",
    "l": "ladrillo suelto", "Q": "chimenea", "G": "depósito", "k": "valla", "v": "tele", "h": "sofá",
    // mapa abierto de España (viaje.js): una casilla = mundo.metrosPorCasilla
    "o": "campo", "a": "autovía", "n": "nacional", "u": "calle", "H": "manzana de casas", "w": "río grande",
    "y": "río que se vadea", "I": "recinto de la IMT", "Z": "sucursal de InventRolla",
    // campamentos de WTF en la Red Natura 2000 (viaje.js → mapaWTF)
    "e": "sendero", "f": "hojarasca", "j": "tienda de campaña", "q": "cantera", "p": "panel de WTF",
    "i": "árbol con cinta de inventario", "s": "observatorio de aves", "d": "pasarela del arroyo",
    "U": "hospital de fauna de WTF", "x": "contenedores de reciclaje", "b": "recepción de WTF", "1": "taller de WTF",
    // naves de InventRolla en el mapa abierto
    "g": "grupo electrógeno",
    // bajo tierra: cuando el micelio negro se acumula, la tierra te traga
    "2": "tierra del túnel", "3": "roca", "4": "tele encendida", "5": "un hueco para sentarse",
  },
  pasable: ".Fm-=|+A_zef2",       // a pie
  // Lo que tapa la vista de los vigilantes (los barrotes, los charcos y las mesas bajas no).
  opaco: "WC#LRDYQGTVPNlktvgsUb1345",
  // Huella de carbono: a partir de este valor viene el INABA (en carretera, drones y patrullas; en ciudad, un coche).
  limiteHuella: 100,
  // Música (temas de Radio Micelio en musica/<id>.json, generados con juego_musica.py). Manda lo más concreto:
  // pelea > escena > furgo/bici > mapa > interior.
  musica: {
    mapas: { barrio: "magnosfiera", centro: "magnosfiera", inventrolla: "magnosfiera", nave: "kale", carcel: "jhonny" },
    interior: "kale",
    furgo: "vaquero",
    // La radio de la furgo (botón 📻, tecla R o L1/R1 del mando): solo temas de Radio Micelio.
    radio: [
      { id: "vaquero", nombre: "El Vaquero Atómico" },
      { id: "magnosfiera", nombre: "Magnosfiera Local" },
      { id: "mdma", nombre: "MDMA" },
      { id: "jhonny", nombre: "Jhonny Eres un Mierdas" },
      { id: "kale", nombre: "Kale Barroko" },
    ],
    bici: "vaquero",
    pelea: "mdma",
    escenas: { guardia: "jhonny" },
  },

  // En furgo: por dónde se puede ir y a qué fracción de la velocidad máxima.
  furgo: { ".": 0.45, "F": 0.45, "m": 0.45, "-": 0.6, "=": 1, "|": 1, "+": 1, "A": 0.7,
    "a": 1.15, "n": 1, "u": 0.75, "o": 0.42, "y": 0.28 },

  // Viaje por España: mapa abierto hecho con datos reales (AIRAM: manage.py mapas_carreteras → mundo/a5.json).
  // Abierto como un GTA, con recintos donde no se entra. Ciudad Cúpula está en Japón: no sale en este mapa y solo se
  // llegará con el teletransporte, que aún no se ha descubierto.
  mundo: {
    id: "espana", archivo: "mundo/a5.json", nombre: "Carretera · Badajoz – Madrid",
    metrosPorCasilla: 500,          // ~1 minuto y medio de Badajoz a Madrid a toda velocidad
    rioGrande: 150000,              // ríos de más de 150 km en el mapa (Tajo, Guadiana): solo se cruzan por los puentes
    huella: 0.5,                    // la huella por píxel recorrido, a la mitad que en ciudad (si no, no llegas)
    casa: "Badajoz",
    borde: "Hasta aquí llega el mapa de prueba. España entera, en la siguiente fase.",
    aPie: "¿A pie hasta Madrid? Vuelve a por la furgo.",
    pasable: "oanuy",               // a pie por el mapa abierto: campo, autovía, nacional, calles y vados (en bici, también ríos)
    // Ciudades con mapa propio: cuatro accesos (norte, sur, este, oeste), cada uno con su glorieta y su desvío en el
    // mapa grande. Entrar por un lado te deja en esa entrada del mapa de la ciudad (furgo: dónde y hacia dónde).
    entradas: [{ pueblo: "Badajoz", hacia: "Mérida", accesos: {
      norte: { a: "barrio", furgo: { x: 264, y: 20, ang: 1.5708 } },
      sur: { a: "centro", furgo: { x: 352, y: 588, ang: -1.5708 } },
      este: { a: "centro", furgo: { x: 620, y: 248, ang: 3.1416 } },
      oeste: { a: "centro", furgo: { x: 20, y: 248, ang: 0 } },
    } }],
    restringidos: [
      { id: "imt", tipo: "imt", sitio: "torres-kio", radio: 900,
        texto: "IMT · Plaza de Castilla, frente a las Torres KIO. Acceso restringido: aquí no se entra… todavía." },
      // Sucursales de InventRolla: provisionales, a la espera de dónde las quiera el guion.
      { id: "ir-merida", pueblo: "Mérida", radio: 650, texto: "InventRolla · Sucursal de Mérida." },
      { id: "ir-navalmoral", pueblo: "Navalmoral de la Mata", radio: 650, texto: "InventRolla · Sucursal de Navalmoral." },
      { id: "ir-talavera", pueblo: "Talavera de la Reina", radio: 650, texto: "InventRolla · Sucursal de Talavera." },
      { id: "ir-getafe", pueblo: "Getafe", radio: 650, texto: "InventRolla · Sucursal de Getafe." },
      // El taller de Bill el Púas (recados.js → taller): en Mérida, la ciudad grande más cercana a Badajoz.
      { id: "taller-bill", tipo: "taller", pueblo: "Mérida", radio: 450, texto: "Taller de Bill el Púas · Mérida. Grúas, chapa y camperizaciones." },
    ],
  },
  // Conducir por la hierba la mata (y sube la huella de carbono).
  hierbaViva: ".F",

  // Lo que se dice al mirar un tile que no tiene cartel propio.
  textoTile: {
    "T": "Un árbol. Tiene las hojas grises de polvo.",
    "~": "El Guadiana. Huele raro.",
    "#": "Ventanas y más ventanas.",
    "L": "Ladrillo visto. Alguien ha escrito «RM 27» con tiza.",
    "P": "Un ordenador de 2009 con pegatinas de «NO TOCAR».",
    "O": "La fuente está seca. Alguien ha tirado una mascarilla dentro.",
    "W": "Un póster: «La Diputación, contigo». Está torcido.",
    "K": "Un mostrador.",
    "M": "Una mesa pegajosa.",
    "X": "Una barrera bajada.",
    "C": "Cajas de InventRolla. Buenas para esconderse detrás.",
    "Q": "Una chimenea. Echa un humo de color que no existe.",
    "G": "Un depósito con calaveras pintadas. Mejor no tocarlo.",
    "k": "Una valla con alambre de espino.",
    "B": "Barrotes. Fríos.",
    "J": "La puerta de la celda. Cerrada.",
    "V": "Una máquina de café.",
    "Y": "La puerta del laboratorio.",
    "z": "Suelo rojo. Zona restringida.",
    "v": "La tele. En esta casa no se apaga nunca.",
    "h": "Un sofá con la forma exacta de alguien.",
    "j": "Una tienda de campaña de WTF. Cerrada con una pinza de tender.",
    "q": "La cantera. Polvo, piedra y silencio de domingo.",
    "p": "El panel de WTF.",
  },

  // Logos en pixel art (una letra por píxel, «.» = transparente). WTF: diseño propio para el juego
  // (diseno/wtf_pixel.py genera estas filas y el PNG de RESOURCES/wtf_pixel.png).
  logos: {
    wtf: {
      paleta: { K: "#16121c", W: "#f4efe2", w: "#cfc6b4", B: "#2a2530", b: "#4a4352", G: "#4caf3a", g: "#2e7d32",
        P: "#ff7aa2", p: "#c94f78", Y: "#9ccc4a", R: "#9a6431", r: "#5d3a1a", C: "#f6ead0" },
      filas: [
        "...........KK.KYYK...KKK........",
        "....KKKKK.KYYKYYK...KBBBK.......",
        "...KBBBBBK.KgYYK...KBBBBBK......",
        "..KBBBBBBBKKKYKKKKKBBBBBBBK.....",
        "..KBBBBBBBKWWgWWWWKBBBBBBBK.....",
        "..KBBBBBBWWWWWWWWWWWBBBBBBK.....",
        "..KBBBBWWWWWWWWWWWWWWWBBBK......",
        "...KBBBWWWWWWWWWWWWWWWBBK.......",
        "....KKWWWWWWWWWWWWWWWWWK.KKKK...",
        "....KWWWWWWWWWWWWWWWWWWWKKBBK...",
        "....KWWWBBBBWWWWWBBBBWWWKKBBK...",
        "....KWWBBWWBBWWWBBWBBBWWKKBBK...",
        "....KWWBBBBBBWWWBBWWWBWWKKBBK...",
        "....KWWWWBBWWWWWWWBBWWWWKKBBK...",
        "....KWWWWWWWWWKKWWWWWWWKKKBBKKK.",
        "....KWWWWWWKWWKKWWKWWWWKKBBBBKK.",
        ".....KWWWWWWKKWWKKWWWWWKbbBBbbK.",
        "......KWWWWWWPpPPWWWWWKKBBBBBBK.",
        "......KWWWWWWWpPWWWWWWKKBBBBBBK.",
        "......KKKwwwwwwwwwwwKKKKBBBBBBK.",
        ".....KgggggggggggggggggKBBBBBBK.",
        "......KKGGGGGGGGGGGGGGGKBBBBBBK.",
        ".....KBBBGGGGGGWWGGGGGGKKKKKKKK.",
        "....KBBBBBBGGGGYWGGGGBBBBBBK....",
        ".KKKBBBBBBBBGGGGGGGGBBBBBBBBKKK.",
        "KrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrK",
        "KrRRRRRRCRRRCRCCCCCRCCCCRRRRRRrK",
        "KrRRRRRRCRRRCRRRCRRRCRRRRRRRRRrK",
        "KrRRRRRRCRCRCRRRCRRRCCCRRRRRRRrK",
        "KrRRRRRRCCRCCRRRCRRRCRRRRRRRRRrK",
        "KrRRRRRRCRRRCRRRCRRRCRRRRRRRRRrK",
        "KrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrK",
      ],
    },
  },

  // Objetivo en pantalla: el primero que se cumple.
  objetivos: [
    { si: "detenido", texto: "Sal de la celda: ajedrez, chantaje… o ingenio" },
    { si: "multa", texto: "Multa: limpia los 3 charcos del patio de InventRolla" },
    { si: "!llaves", texto: "Habla con el tío Pedro" },
    { si: "!oferta", texto: "Busca trabajo en InventRolla: Centro (cruza el puente)" },
    { si: "!curso,!recomendacion", texto: "Consigue: curso (Academia) y recomendación (bar)" },
    { si: "!curso", texto: "Consigue: curso (Academia)" },
    { si: "!recomendacion", texto: "Consigue: recomendación (bar)" },
    { si: "!contrato", texto: "Vuelve a la Oficina de Empleo" },
    { si: "!tarea1", texto: "InventRolla (este del barrio): habla con el encargado" },
    { si: "!tarea1_hecha", texto: "Tarea: limpia los 3 charcos del pasillo B" },
    { si: "!tarea2", texto: "Vuelve al despacho del encargado" },
    { si: "!cafe,!tarea2_hecha", texto: "Tarea: un café solo de la máquina (sala de descanso)" },
    { si: "!tarea2_hecha", texto: "Lleva el café al encargado" },
    { si: "!llave_lab,ausente", texto: "El encargado no está… ¿qué habrá en su cajón?" },
    { si: "!llave_lab", texto: "Vuelve al despacho del encargado" },
    { si: "!modulo_h2,!hidrogeno", texto: "Roba el módulo de hidrógeno del laboratorio (zona roja)" },
    { si: "!hidrogeno", texto: "Sal sin que te vean y monta el hidrógeno en la furgo" },
    { texto: "Próxima fase: la Industria Musitóxica" },
  ],

  // Recados y hartómetro (recados.js). {corto} = nombre del protagonista; {paga} = lo que te da.
  // Vives con el tío Pedro desde los 11 años y ahora tienes 31: te manda recados y te obliga a traerle la furgo para
  // sentirla cerca. Cada encargo de quien te manda cosas sube su hartómetro (0–100). Con el del tío Pedro lleno ya no
  // aguantas más: camperizas la furgo en el taller de Bill el Púas y te vas a vivir en ella. Dormir en ella baja todos.
  // Conejos mutantes: les sale micelio de las patas. Si los molestas mucho (A a su lado), te muerden y te sale micelio de
  // los pies: vas más lento y dejas un rastro verde que se vuelve negro. Demasiado micelio negro a la vez y la tierra te
  // traga (subsuelo). Tiempos en segundos de juego.
  micelio: { molestias: 3, dura: 30, lento: 1.7, verde: 6, negro: 30, limite: 60, aviso: 0.7 },
  subsuelo: { mapa: "subsuelo", x: 1, y: 2, dir: "derecha", rondas: 10, fallos: 3, ventana: 1.25 },
  recados: {
    hartometro: {
      pedro: { nombre: "Tío Pedro", npcs: ["tio-pedro"], baja: 0 },     // no se te pasa mientras vivas con él
      inventrolla: { nombre: "InventRolla", npcs: ["op-ir-"], baja: 1, lleno: "No puedes ni ver a InventRolla. Hoy no: duerme o deja pasar unas horas." },
      wtf: { nombre: "WTF", npcs: [], baja: 1, lleno: "Hoy no puedes ni ver una bolsa de basura. Mañana será otro día." },
    },
    // Lo que sube cada encargo (además de los de cada recado).
    sube: { tarea1: 15, tarea2: 15, tarea3: 15, turno: 20, voluntariado: 10, furgoSms: 5 },
    dormir: { baja: 50, bajaFuera: 25, psico: 25 },
    pedro: [
      {
        id: "cerveza", harto: 20, paga: 8,
        encargo: ["¿{corto}? Ven, ven. Me he quedado sin cerveza.", "Baja a la tienda del barrio, la de al lado del río, y tráeme un pack. Que lo apunten en mi cuenta."],
        objetivo: "Recado del tío Pedro: un pack de cervezas (ultramarinos del barrio)",
        npc: "tendera",
        recoger: ["¿Para Pedro? Lo de siempre: el pack de seis.", "Te lo apunto en su cuenta, que ya va por la tercera página."],
        recordar: ["¿Y mi cerveza? La tienda está bajando, al lado del río."],
        entregar: ["¡Esa es! Fresquita… bueno, del tiempo.", "Toma, {paga} € por las molestias. ¿Ves qué fácil?"],
      },
      {
        id: "veterinario", harto: 25, paga: 15, perro: true,
        encargo: ["Al perro le toca la vacuna. Llévalo a la clínica veterinaria, al lado de la tienda.", "Te sigue solo, no le hace falta correa. Pero no me lo pierdas, ¿eh?"],
        objetivo: "Recado del tío Pedro: lleva al perro a la clínica veterinaria (barrio)",
        npc: "veterinaria",
        sinPerro: ["¿Vienes por el perro de Pedro? Pues tráelo, que por teléfono no le puedo vacunar."],
        recoger: ["A ver, chiquitín… Vacuna puesta. Ni se ha enterado.", "Dile a Pedro que la factura va con lo de la última vez."],
        recordar: ["¿Ya está vacunado? Pues a qué esperas. La clínica, al lado de la tienda."],
        entregar: ["Ven aquí, bonito… Huele a clínica. Bien hecho, {corto}.", "Toma {paga} €. Y no le des cerveza, que luego se pone tonto."],
      },
    ],
    // El tío Pedro no ve, pero siente la furgo: si pasa mucho tiempo lejos de su casa, te obliga a traérsela.
    furgoCasa: {
      horas: 6, cada: 2, harto: 15, paga: 5, radio: 7,
      sms: "{corto}, no siento la furgo. Traemela a casa, que la quiero cerca.",
      insiste: "La furgo. A casa. YA.",
      objetivo: "El tío Pedro quiere sentir la furgo: apárcala junto a su casa y habla con él",
      recordar: ["No la siento, {corto}. Tráela aquí, junto a la casa. Quiero oírla."],
      entregar: ["Shhh… calla. ¿La oyes? Ese ronroneo… Es ella.", "Ay, qué tranquilo me quedo cuando la tengo cerca.", "Toma {paga} € para gasoil. Y vuelve pronto, ¿eh?"],
    },
    harto: [
      "(Vives en esta casa desde los 11 años. Ahora tienes 31.)",
      "(Veinte años de recados, de cervezas y de «cuida la furgo».)",
      "(No puedes más. La furgo podría ser tu casa… si la camperizas.)",
      "(Bill el Púas tiene un taller en Mérida. Ahorra y ve a verle.)",
    ],
    objetivoHarto: "Ya no aguantas más: camperiza la furgo en el taller de Bill el Púas (Mérida)",
    objetivoIrse: "Dile al tío Pedro que te vas a vivir a la furgo",
    pregunta: "¿Le dices al tío Pedro que te vas a vivir a la furgo?",
    noTeVas: ["Nada, tío. Cosas mías."],
    despedida: [
      "…",
      "Me lo veía venir. Llegaste aquí con 11 años y una mochila más grande que tú.",
      "Y ahora tienes 31 y una furgo con cama. Bueno. Es tuya. Ya era tuya.",
      "Duerme dentro con la radio puesta. Esa furgo sueña cosas raras.",
      "Y pásate de vez en cuando… que quiero sentirla cerca.",
    ],
    visita: ["¡{corto}! ¿Has venido con la furgo? Sí, la siento… Qué alegría.", "¿Duermes bien ahí dentro? Yo la echo de menos. A ella, ¿eh? A ti también un poco."],
    descanso: ["Hoy no tengo recados, {corto}. Siéntate un rato… o vete, que ya te veo con prisa."],
    // Taller de Bill el Púas en Mérida (viaje.js → mapaTaller): la camperización.
    taller: {
      precio: 120, minutos: 180,
      saludo: ["¡Hombre, la furgo arcoíris! ¿Qué le hacemos hoy?"],
      oferta: "Camperizarla: cama, cortinas, hornillo y una nevera de camping. {precio} €, y te la dejo como una casa.",
      pregunta: "¿Camperizas la furgo por {precio} €?",
      sinDinero: ["Son {precio} €, y no fío: que yo no soy los ultramarinos.", "Llevas {dinero} €. Vuelve cuando lo tengas."],
      sinFurgo: ["¿Y la furgo? Sin furgo no hay camperización. Déjala en la explanada de fuera."],
      hecho: ["Tres horas de taladro y tapicería.", "Ya tiene cama, cortinas, hornillo y nevera. Ahora es una casa con ruedas.", "Para dormir: menú (C) → 🛏 Dormir en la furgo."],
      yaEsta: ["Tu furgo ya es una casa con ruedas. Si quieres más, vuelve en la próxima fase."],
      noQuiere: ["Tú mismo. Aquí estaré, entre grúas."],
    },
  },

  // Sueños (recados.js): al dormir (N mantenida, botón D en el móvil) te visita al azar uno de estos cuatro de Radio
  // Micelio, cada uno en su paisaje. Te piden encargos que se cumplen con acciones del juego (las de la tabla de
  // experiencia de AIRAM); al volver a soñar con él, te da experiencia extra en su rama del árbol de competencias. Así,
  // a quién haces caso decide hacia dónde crece tu árbol.
  // Rama: la de AIRAM que más se acerca a su descripción pública (/personajes/): Sísmico, sonido y sensores → acústica;
  // Tamen, nuevas redes → comunicaciones; Amethystos, botánica → biología y medioambiente; Atómico → radiación.
  // Aspecto, paisaje y textos: provisionales (los escribí yo; el cómic aún no los tiene), salvo lo que cuenta
  // Sísmico, que es el cómic publicado (suenos.js).
  encuentros: {
    bonus: 15,
    atomico: {
      nombre: "Atómico Vaquero", rama: "radiacion", paisaje: "hielo",
      aspecto: { pelo: "#e8e8e8", piel: "#f1c79a", camisa: "#d8312a", pantalon: "#2d5bd3", gorra: "#8a5a2b" },
      entrar: "Hace un frío que pela. Hielo hasta donde alcanza la vista, y una aurora verde encima.",
      saludo: ["Tranquilo, {corto}. Esto es el Polo Norte. Me están descongelando, poco a poco.", "Mientras tanto, necesito unas piernas que se muevan por ahí abajo."],
      vuelta: ["Ya se me mueven los dedos de los pies. Algo es algo."],
      tareas: [
        { accion: "km_mundo", n: 4, texto: "Haz 20 km de carretera", pide: ["Lo que no se mueve no evoluciona. Sal a la carretera: 20 kilómetros, por lo menos."], hecho: ["Has visto mundo. Se te nota en la cara."] },
        { accion: "rescate_fauna", n: 1, texto: "Rescata un animal y llévalo a WTF", pide: ["Ahí abajo hay bichos que se desmayan con el humo. Salva a uno. Sin ellos no hay evolución que valga."], hecho: ["Uno más que sigue en el juego. Así funciona esto."] },
        { accion: "espacio_natura", n: 2, texto: "Visita 2 espacios de la Red Natura 2000", pide: ["Ve a dos sitios que estén protegidos. Quiero saber qué queda."], hecho: ["Queda más de lo que creía. Y menos de lo que debería."] },
      ],
      final: ["Ya casi estoy fuera del hielo. Cuando salga, te buscaré."],
    },
    sismico: {
      nombre: "Sísmico", rama: "acustica", paisaje: "celda", comic: true,
      aspecto: { pelo: "#1d1b24", punta: true, piel: "#c9b8a8", camisa: "#ffb02e", pantalon: "#3a3a44" },
      entrar: "Una celda oscura, muy abajo. Por la claraboya entra un destello que parpadea.",
      saludo: ["Shhh. Escucha. ¿Lo oyes? Todo vibra, {corto}. Hasta el silencio."],
      vuelta: ["Te oía venir desde lejos. Tus pasos suenan distintos."],
      cuenta: "Te cuento lo que pasó aquí abajo:",
      tareas: [
        { accion: "radio_tema", n: 3, texto: "Pon 3 temas distintos en la radio de la furgo", pide: ["Aprende a escuchar. Pon tres temas distintos en la radio de la furgo."], hecho: ["Ahora sabes cómo suena cada uno. Eso es el principio."] },
        { accion: "vigilante_esquivado", n: 2, texto: "Pasa junto a 2 vigilantes sin que te vean", pide: ["Y ahora, al revés: que no te oigan. Pasa junto a dos vigilantes sin que te vean."], hecho: ["Ni un ruido. Así me gusta."] },
        { accion: "pelea_ganada", n: 1, texto: "Gana una pelea", pide: ["Las vibraciones también se dan con los puños. Gana una pelea."], hecho: ["Ese golpe lo he sentido desde aquí."] },
      ],
      final: ["Ya me queda poco aquí dentro. La señal se hace más fuerte."],
    },
    tamen: {
      nombre: "Tamen", rama: "electromagnetismo", paisaje: "micelio",
      aspecto: { pelo: "#2a1a12", largo: true, piel: "#d9a37a", camisa: "#b388ff", pantalon: "#1d1b24" },
      entrar: "Bajo tierra, hilos de luz que van de un nodo a otro. Laten como si hablaran.",
      saludo: ["Bienvenido a la red, {corto}. Aquí todo está conectado con todo.", "Pero hay que saber engancharse."],
      vuelta: ["Te he visto pasar por la red. Dejas rastro, ¿sabes?"],
      tareas: [
        { accion: "terminal", n: 2, texto: "Usa 2 veces el terminal de la red", pide: ["Busca un ordenador con terminal y conéctate. Dos veces."], hecho: ["Bien. Ya sabes que hay otra red debajo de la red."] },
        { accion: "despiece", n: 1, texto: "Monta un módulo en la furgo", pide: ["Tu furgo también puede ser un nodo. Móntale algo."], hecho: ["Ahora la furgo escucha y habla."] },
        { accion: "lidar_aviso", n: 2, texto: "Que el LiDAR te avise de 2 choques", pide: ["Deja que las máquinas te avisen: que el LiDAR te salve de dos choques."], hecho: ["¿Ves? No estás solo al volante."] },
      ],
      final: ["La red crece cada vez que alguien se engancha. Sigue enganchando."],
      // Tamen es de los 40Pop: antes de nada, examen de conducta. Se aprueba contestando lo más «normal», lo que
      // diría cualquiera que solo escucha lo que suena. Tres preguntas al azar; con dos bien, aprobado.
      examen: {
        intro: ["Antes de nada: soy de los 40Pop. Y en los 40Pop no se habla con cualquiera.", "Examen de conducta. Contesta lo que contestaría una persona normal."],
        preguntas: 3, minimo: 2,          // en cada pregunta, la primera opción es la «buena» (se barajan al mostrarlas)
        bien: ["Correcto. Eso es lo que hace la gente.", "Bien. Muy normal.", "Exacto. Ni se te ocurra pensar otra cosa."],
        mal: ["Mmm. Eso no lo diría nadie normal.", "Raro. Muy raro. Apuntado.", "¿Y eso de dónde lo has sacado?"],
        lista: [
          { p: "Suena una canción que no conoces. ¿Qué haces?", ops: ["La salto: si no está en la lista, no existe", "La busco y escucho el disco entero", "Pregunto quién la ha puesto"] },
          { p: "¿Cuántas veces hay que oír la canción del verano para que te guste?", ops: ["Las que haga falta: al final gusta", "Una, si es buena", "Ninguna, prefiero el silencio"] },
          { p: "Un grupo de tu barrio toca esta noche en un bar. ¿Vas?", ops: ["Si no sale en la radio, no es un grupo", "Claro, y me compro su maqueta", "Depende de lo que toquen"] },
          { p: "¿Qué es la cultura?", ops: ["Lo que está en el número uno", "Lo que hace la gente", "Una pregunta difícil"] },
          { p: "Se acaba tu serie favorita. ¿Ahora qué?", ops: ["Pongo la que todo el mundo comenta", "Leo un libro", "Salgo a la calle"] },
          { p: "En la cola, alguien canta algo en un idioma que no sale en ninguna lista.", ops: ["Subo el volumen de los cascos", "Le pregunto qué canta", "Canto con él"] },
          { p: "¿Para qué sirve un concierto?", ops: ["Para grabarlo con el móvil y subirlo", "Para escuchar música juntos", "Para bailar"] },
          { p: "Si mañana todo el mundo escucha lo mismo…", ops: ["Por fin, paz", "Qué aburrimiento", "Yo me busco otra cosa"] },
        ],
        aprueba: ["Aprobado. Eres lo bastante normal para la red."],
        suspende: ["Suspendido. Vuelve cuando sepas lo que suena.", "Hoy no hay encargo para ti."],
      },
    },
    amethystos: {
      nombre: "Amethystos", rama: "quimica", paisaje: "amatista",
      aspecto: { pelo: "#7bd66b", largo: true, piel: "#e9c8f0", camisa: "#9b59b6", pantalon: "#4a2a5a" },
      entrar: "Un bosque de cristales morados. Entre ellos crecen helechos que brillan.",
      saludo: ["Hola, {corto}. Mira estas plantas: crecen entre piedras y aun así crecen.", "Ahí abajo también podrían, si las dejáis."],
      vuelta: ["Has vuelto. Hueles a tierra mojada."],
      tareas: [
        { accion: "analisis_campo", n: 2, texto: "Analiza 2 veces un espacio natural (árboles, aves o agua)", pide: ["Mira de verdad: árboles, aves o agua en un espacio natural. Dos veces, y apúntalo."], hecho: ["Ahora sabes sus nombres. Eso cambia cómo los miras."] },
        { accion: "reciclaje", n: 1, texto: "Lleva basura clasificada al reciclaje de WTF", pide: ["Lo que tiráis acaba en sus raíces. Recoge basura y llévala al reciclaje de WTF."], hecho: ["Un poco menos de veneno en la tierra."] },
        { accion: "voluntariado_wtf", n: 1, texto: "Haz un voluntariado con WTF", pide: ["Echa una mano a los de WTF. Un turno de voluntariado."], hecho: ["Las manos sucias, el bosque un poco más limpio."] },
      ],
      final: ["Ya sabes cuidar un bosque. Ahora, a ver si te dejan."],
    },
  },

  // Los agentes del INABA: arlequines locos con un chip de la IMT en el cuello.
  // Cada agente tiene su paleta fija (rombos y gorro) y es siempre el mismo en toda la partida: las patrullas los
  // asignan por turno (motor.js → agenteINABA) y el número se guarda.
  agentesINABA: [
    { nombre: "Arlequín Pepín", rombos: ["#7b3fbf", "#ffcc00"] },
    { nombre: "Arlequina Colombina", rombos: ["#d8312a", "#1d1b24"] },
    { nombre: "Arlequín Tartaglia", rombos: ["#2f8fd8", "#f4efe6"] },
    { nombre: "Arlequín Brighella", rombos: ["#2a9d5c", "#ffcc00"] },
    { nombre: "Arlequina Zanni", rombos: ["#f08a24", "#7b3fbf"] },
  ],
  // Tipos de enemigo para los niveles que se diseñan en Comic Stage (🎮 Niveles): cómo son, cuánto ven y qué dicen.
  // El nivel solo dice el tipo, dónde está y su ruta; lo demás sale de aquí.
  enemigos: {
    operario: { nombre: "Operario", vision: 4, frase: "Sigue currando, novato. Aquí no se para.",
      aspecto: { pelo: "#555", piel: "#f1c79a", camisa: "#2f4f8a", pantalon: "#2f3f8a", gorra: "#f3c53b" } },
    vigilante: { nombre: "Vigilante", vision: 5, frase: "Zona roja. Si no tienes autorización, ni la mires.",
      aspecto: { pelo: "#222", piel: "#e9b58c", camisa: "#3a3a44", pantalon: "#2a2a30", gorra: "#d8312a" } },
    inaba: { nombre: "Arlequín del INABA", vision: 6, frase: "Control ambiental. No te muevas.",
      aspecto: { pelo: "#1d1b24", piel: "#f4efe6", camisa: "#7b3fbf", arlequin: ["#7b3fbf", "#ffcc00"], pantalon: "#1d1b24", chip: true, bufon: ["#7b3fbf", "#ffcc00"] } },
  },
  policia: { nombre: "Arlequín del INABA", aspecto: { pelo: "#1d1b24", piel: "#f4efe6", camisa: "#7b3fbf", arlequin: ["#7b3fbf", "#ffcc00"], pantalon: "#1d1b24", chip: true, bufon: ["#7b3fbf", "#ffcc00"] } },
  // Atropellos (a pie): con dinero, el seguro privado manda un dron ambulancia; sin él, la ambulancia chunga y su
  // «vitamina especial». Compartido por el 2D (motor.js) y la carretera 3D.
  atropello: {
    precio: 60,
    seguro: { nombre: "Dron de Salud Privada Plus", aspecto: { pelo: "#e8edf2", piel: "#cfe8ff", camisa: "#e8edf2", pantalon: "#9aa0aa" } },
    sanitario: { nombre: "Sanitario de Ambulancias Chungas S.L.", aspecto: { pelo: "#5a4632", piel: "#d9a37a", camisa: "#c9d36a", pantalon: "#3b4a3b", gorra: "#9aa000" } },
    llamada: (precio) => ["Desde el suelo, sacas la tarjeta del seguro de salud privado. El móvil vibra solo.",
      `«Salud Privada Plus: un dron ambulancia va de camino. Se le cargarán ${precio} € por la atención a domicilio… o a asfalto.»`],
    curado: (dinero) => ["El dron te pasa un láser verde por encima, te pone una tirita con su logo y se va zumbando.",
      `Como nuevo. Te quedan ${dinero} € en la cartera.`],
    sinDinero: (dinero, precio) => [`Buscas la cartera: ${dinero} €. No llega para el médico privado (${precio} €).`,
      "A lo lejos, una sirena desafinada. Viene la ambulancia de la concertada… la chunga."],
    pinchazo: ["Se abre la puerta de atrás con un chirrido. Baja un sanitario con chaleco fosforito… desteñido.",
      "«A ver, a ver… no veo sangre, así que esto se arregla con la vitamina especial de la casa.»",
      "«Un pinchacito y a aguantar. Si ves colores raros, es que funciona. ¡Ánimo, campeón!»",
      "Te pinchan algo en el brazo. La ambulancia se va petardeando."],
    delirios: ["El asfalto respira. Tranquilo, tú también.", "Un conejo te guiña un ojo. ¿O eran dos conejos?",
      "Las nubes forman la cara del tío Pedro.", "Oyes la radio… y la furgo está lejos.", "Los árboles saludan con las ramas."],
  },
  prota: { pelo: "#4fd04a", punta: true, piel: "#f1c79a", camisa: "arcoiris", pantalon: "#2f3f8a" },

  inicio: { mapa: "barrio", x: 26, y: 7, dir: "abajo" },

  // La furgo se mueve libre (no por casillas). x, y en píxeles (centro); ang en radianes (0 = derecha).
  furgoInicio: { mapa: "barrio", x: 152, y: 168, ang: 0 },

  mapas: {
    // Bajo tierra: pasillos a oscuras con teles que solo dan guerra y catástrofes. Al fondo, un hueco para meditar.
    subsuelo: {
      nombre: "Bajo tierra", subsuelo: true, oscuro: true,
      filas: [
        "333333333333333333333333333333",
        "333343333433334333343333333333",
        "322222222222222222222333333333",
        "333333333333333333332333333333",
        "333333333333333333332433333333",
        "333333334333433334332333333333",
        "333333222222222222222333333333",
        "333333233333333333333333333333",
        "333334243333333333333333333333",
        "333333233343333433334333433333",
        "333333222222222222222222222333",
        "333333333333333333333333332433",
        "333333333333333433433343342333",
        "333333333333352222222222222333",
        "333333333333333334333433333333",
        "333333333333333333333333333333",
      ],
      puertas: [],
      carteles: [
        { x: 13, y: 13, meditar: true, texto: "Un hueco en la roca, del tamaño justo para sentarse." },
        ...[[4, 1], [9, 1], [14, 1], [19, 1], [21, 4], [17, 5], [12, 5], [8, 5], [5, 8], [7, 8], [10, 9], [15, 9], [20, 9], [24, 9],
          [27, 11], [25, 12], [22, 12], [18, 12], [15, 12], [17, 14], [21, 14]].map(([x, y], i) => ({ x, y,
          texto: ["Una tele: una ciudad en llamas. Cambias de canal: otra.", "Una tele: el agua se lo lleva todo. El presentador sonríe.",
            "Una tele: humo negro sobre un campo. Nadie dice dónde es.", "Una tele: sirenas, escombros y un rótulo que pone ÚLTIMA HORA.",
            "Una tele: tanques. Luego, un anuncio de yogures."][i % 5] })),
      ],
    },
    barrio: {
      nombre: "Badajoz · Barrio",
      exterior: true,
      conejos: 16,
      tinte: "rgba(190,150,60,0.13)",   // el aire contaminado del pitch
      filas: [
        "TTTTTTTTTTTTTTT|||TTTTTTTTTTTTTTTTTT",
        "T.............-|||-S...............T",
        "T.RRRRRR....F.-|||-.#############..T",
        "T.RRRRRR......-|||-.#############..T",
        "T.RRRRRR......-|||-.#############..T",
        "T.RRDRRR......-|||-.#############..T",
        "T...-.........-|||-.######D######..T",
        "T...-.........-|||-.....S.-........T",
        "T--------------|||-----------------T",
        "X==============+++=================X",
        "X==============+++=================X",
        "X==============+++=================X",
        "T--------------|||-----------------T",
        "TS...........S-|||-...............ST",
        "T.........T...-|||-..............T.T",
        "T.LLLLL.LLLLL.-|||-...---------....T",
        "T.LLLLL.LLLLL.-|||-...---------....T",
        "T.LLDLL.LLDLL.-|||-...----O----....T",
        "T...-.....-...-|||-...---------....T",
        "T....T........-|||-...-------S-....T",
        "T..........T..-|||-...---------....T",
        "T............x-|||-.............F..T",
        "T.............-|||-................T",
        "T~~~~~~~~~~~~~~|||~~~~~~~~~~~~~~~~~T",
        "T~~~~~~~~~~~~~~|||~~~~~~~~~~~~~~~~~T",
        "T.............-|||-................T",
        "T......T......-|||-......F.....T...T",
        "T...F.........-|||-................T",
        "T.............-|||-................T",
        "TTTTTTTTTTTTTTT|||TTTTTTTTTTTTTTTTTT",
      ],
      puertas: [
        { x: 26, y: 6, a: "diputacion", ax: 5, ay: 7, dir: "arriba" },
        { x: 4, y: 17, a: "tienda", ax: 5, ay: 5, dir: "arriba" },
        { x: 10, y: 17, a: "veterinario", ax: 5, ay: 5, dir: "arriba" },
      ],
      salidas: [
        { lado: "abajo", desde: 15, hasta: 17, a: "centro" },
        { lado: "derecha", desde: 9, hasta: 11, a: "inventrolla" },
        { lado: "arriba", desde: 15, hasta: 17, a: "espana", lugar: "acceso:Badajoz:norte" },   // acceso norte
      ],
      cambios: [   // con el contrato se levanta la barrera de InventRolla
        { si: "contrato", x: 35, y: 9, ch: "=" }, { si: "contrato", x: 35, y: 10, ch: "=" }, { si: "contrato", x: 35, y: 11, ch: "=" },
      ],
      carteles: [
        { x: 24, y: 7, texto: "DIPUTACIÓN DE BADAJOZ\nServicio de Informática.\nHorario: hasta que se cuelgue el servidor." },
        { x: 29, y: 19, texto: "Kiosco. Una radio vieja suena muy bajito.\nLa aguja marca el 27… un dial que no existe." },
        { x: 13, y: 13, texto: "↓ Badajoz · Centro\nCruza el puente." },
        { x: 19, y: 1, texto: "↑ SALIDA NORTE\nA la glorieta de Badajoz Norte y a la carretera." },
        { x: 1, y: 13, texto: "← Ciudad Cúpula\nCERRADO: aire no apto sin protección." },
        { x: 34, y: 13, texto: "InventRolla →\nSolo personal con contrato." },
        { x: 4, y: 5, texto: "Casa del tío Pedro.\nEstá cerrada: él está ahí fuera." },
        { x: 3, y: 17, texto: "ULTRAMARINOS DEL BARRIO\nPan, latas, pilas y cerveza. Se fía a los de siempre." },
        { x: 9, y: 17, texto: "CLÍNICA VETERINARIA\nVacunas, chips y lo que haga falta." },
        { x: 13, y: 21, bolsa: true, texto: "Un contenedor de basura." },
        { x: 35, y: 9, texto: "Barrera de InventRolla. Solo personal con contrato." },
        { x: 35, y: 10, texto: "Barrera de InventRolla. Solo personal con contrato." },
        { x: 35, y: 11, texto: "Barrera de InventRolla. Solo personal con contrato." },
      ],
      npcs: [
        {
          id: "tio-pedro", nombre: "Tío Pedro", x: 5, y: 7, dir: "abajo",
          aspecto: { pelo: "#d9792b", largo: true, piel: "#f1c79a", camisa: "arcoiris", pantalon: "#3b4a8c", cinta: "#2d5bd3", parche: true },
          dialogos: [
            { si: "!llaves", hace: "llaves", lineas: [
              "¿Eres tú, {corto}? Te oigo pero no te veo.",
              "Ya era tuerto… y me he quedado ciego.",
              "Así no puedo seguir viajando con la furgo.",
              "Tendrás que heredarla tú. Toma las llaves.",
              "Está aparcada en la carretera. Cuídala… y escucha su radio.",
            ] },
            // El plus por el trabajo: el limpiabajos (motor.js → soplo). Los recados, el hartómetro y la despedida los
            // lleva recados.js; estos diálogos son lo que dice cuando no hay recado de por medio.
            { si: "contrato,!limpiabajos", hace: "limpiabajos", lineas: [
              "¿Trabajo en InventRolla? ¿Tú? Ah, que es para colarte. Eso ya me cuadra más.",
              "Pues toma, un regalo: le instalé a la furgo un limpiabajos. Un petardazo de aire por debajo del chasis.",
              "Era para quitar el barro de los caminos. Pero si te encajonan, mantén la Q junto a la furgo y… ¡fuera coches!",
              "Tranquilo, que a la furgo no le pasa nada. Está hecha a prueba de mí.",
            ] },
            { si: "contrato", lineas: ["¿Trabajo en InventRolla? ¿Tú? Ah, que es para colarte. Eso ya me cuadra más."] },
            { lineas: ["Dicen que por ahí hay un sitio que el ser humano no ha estropeado.", "Ve a buscarlo, {corto}. Y no pises la hierba con la furgo."] },
          ],
        },
        {
          id: "paseante", nombre: "Paseante", x: 24, y: 16, dir: "izquierda",
          aspecto: { pelo: "#3a2a1a", piel: "#c98e62", camisa: "#8e3b46", pantalon: "#2e2e36", gorra: "#e0b030" },
          dialogos: [{ lineas: [
            "Dicen que en InventRolla fabrican hidrógeno…",
            "…y que a quien pillan dentro lo ponen a limpiar residuos.",
            "Para entrar sin que te pillen, mejor con contrato. En el Centro está la Oficina de Empleo.",
          ] }],
        },
        {
          id: "perro", nombre: "Perro del tío Pedro", x: 6, y: 7, dir: "abajo", perro: true,
          dialogos: [{ lineas: ["El perro del tío Pedro te huele los zapatos y mueve el rabo."] }],
        },
        {
          id: "conejo", nombre: "Conejo blanco", x: 8, y: 21, dir: "izquierda", conejo: true, vaga: 3,
          dialogos: [{ lineas: ["El conejo te mira, mueve la nariz y sigue a lo suyo."] }],
        },
      ],
    },

    centro: {
      nombre: "Badajoz · Centro",
      exterior: true,
      conejos: 10,
      tinte: "rgba(190,150,60,0.13)",
      filas: [
        "TTTTTTTTTTTTTTT|||TTTTTTTTTTTTTTTTTTTTTT",
        "T.............-|||-....................T",
        "T.##########..-|||-..LLLLLLLL..LLLLLLL.T",
        "T.##########..-|||-..LLLLLLLL..LLLLLLL.T",
        "T.##########..-|||-..LLLLLLLL..LLLLLLL.T",
        "T.##########..-|||-..LLLLLLLL..LLLLLLL.T",
        "T.##########..-|||-..LLLLLLLL..LLLLLLL.T",
        "T.##########..-|||-..LLLLLLLL..LLLLLLL.T",
        "T.#####D####..-|||-..LLLDLLLL..LLLDLLL.T",
        "T......-.S....-|||-.....-.S.....S.-....T",
        "T......-......-|||-.....-.........-....T",
        "T......-......-|||-.....-.........-....T",
        "TS.....-......-|||-.....-.........-...ST",
        "T--------------|||---------------------T",
        "===============+++======================",
        "===============+++======================",
        "===============+++======================",
        "T--------------|||---||----------------T",
        "T............x-|||-..||.......-........T",
        "T..T..T..T..S.-|||-..||.......-........T",
        "T.............-|||-..||.######D######..T",
        "T...F.........-|||-..||.#############..T",
        "T.....T..F.AAAAAAAAAA||.#############..T",
        "T.T........AAAAAAAAAA||.#############..T",
        "T......F...AAAAAAAAAA||.#############..T",
        "T.........FAAAAAAAAAA||.#############..T",
        "T...T................||.#############..T",
        "T.......T............||.#############..T",
        "T..F.......T.........||................T",
        "T.T..F...............||................T",
        "T....................||................T",
        "T....................||................T",
        "T.LLLLL..#####..LLLLL||#####..LLLLL..S.T",
        "T.LLLLL..#####..LLLLL||#####..LLLLL....T",
        "T.LLDLL..##D##..LLDLL||##D##..LLDLL....T",
        "T--------------------||----------------T",
        "T....................||S...............T",
        "TTTTTTTTTTTTTTTTTTTTT||TTTTTTTTTTTTTTTTT",
      ],
      puertas: [
        { x: 7, y: 8, a: "oficina", ax: 5, ay: 7, dir: "arriba" },
        { x: 24, y: 8, a: "bar", ax: 5, ay: 7, dir: "arriba" },
        // Calle de las casas: tele de la IMT a todas horas y gente que no llega a fin de mes.
        { x: 4, y: 34, a: "casa_maite", ax: 5, ay: 5, dir: "arriba" },
        { x: 11, y: 34, a: "casa_ruben", ax: 5, ay: 5, dir: "arriba" },
        { x: 18, y: 34, a: "casa_quique", ax: 5, ay: 5, dir: "arriba" },
        { x: 25, y: 34, a: "casa_tomas", ax: 5, ay: 5, dir: "arriba" },
        { x: 32, y: 34, texto: "SE ALQUILA · 30 m² · 1.400 €/mes · Sin ventanas.\n«Ideal para jóvenes con ganas de emprender.»" },
      ],
      salidas: [
        { lado: "arriba", desde: 15, hasta: 17, a: "barrio" },
        // los accesos de Badajoz al mapa grande (viaje.js: glorieta y desvío en cada punto cardinal)
        { lado: "derecha", desde: 14, hasta: 16, a: "espana", lugar: "acceso:Badajoz:este" },
        { lado: "izquierda", desde: 14, hasta: 16, a: "espana", lugar: "acceso:Badajoz:oeste" },
        { lado: "abajo", desde: 21, hasta: 22, a: "espana", lugar: "acceso:Badajoz:sur" },
      ],
      carteles: [
        { x: 9, y: 9, texto: "OFICINA DE EMPLEO\nHoy: InventRolla busca operario/a de mantenimiento." },
        { x: 1, y: 12, texto: "← SALIDA OESTE\nA la glorieta de Badajoz Oeste y a la carretera." },
        { x: 38, y: 12, texto: "SALIDA ESTE →\nA la glorieta de Badajoz Este: A-5 hacia Mérida y Madrid." },
        { x: 23, y: 36, texto: "↓ SALIDA SUR\nA la glorieta de Badajoz Sur y a la carretera." },
        { x: 26, y: 9, texto: "BAR EL ENCHUFE\nDesayunos desde las 5:30. Café con leche y tostada: lo de siempre." },
        { x: 32, y: 9, texto: "ACADEMIA DE OFICIOS\nCursos de prevención de riesgos laborales." },
        { x: 37, y: 32, texto: "CONCESIONARIO VOLTIO · ¡Pásate al eléctrico!\nUtilitario: 42.000 €. Financiación a 27 años.\n(Letra pequeña: la batería se paga aparte.)" },
        { x: 34, y: 8, texto: "La puerta está cerrada. Una nota: «La profe está fuera»." },
        { x: 30, y: 20, texto: "COMISARÍA DEL INABA\n«Su huella, nuestra preocupación.»\n\nEn la puerta, un arlequín pintado en la pared te guiña un ojo." },
        { x: 12, y: 19, texto: "PARQUE\nProhibido aparcar en el césped. (Alguien lo ha hecho igual.)" },
        { x: 13, y: 18, bolsa: true, texto: "Un contenedor de basura." },
      ],
      objetos: [
        { id: "tarjeta", x: 5, y: 24, hace: "tarjeta", texto: "Una tarjeta de fichar de InventRolla. Pone «FERMÍN».\nTe la guardas." },
      ],
      npcs: [
        {
          id: "captador", nombre: "Señor de traje", x: 11, y: 11, dir: "abajo",
          aspecto: { pelo: "#222", piel: "#e9b58c", camisa: "#2e2e36", pantalon: "#2e2e36" },
          dialogos: [{ lineas: [
            "InventRolla: energía para un futuro brillante. Muy brillante. Demasiado.",
            "¿Trabajo? Pase por la Oficina de Empleo. Aquí al lado.",
          ] }],
        },
        {
          id: "profe", nombre: "Profe Lola", x: 35, y: 10, dir: "izquierda",
          aspecto: { pelo: "#9a9a9a", largo: true, piel: "#f1c79a", camisa: "#5b8a3c", pantalon: "#3b4a8c" },
          dialogos: [
            { si: "oferta,!curso", hace: "curso", lineas: [
              "¿El curso de prevención para InventRolla? Te lo hago exprés, aquí mismo.",
              "Lección 1: si ves un charco de colores raros, no lo pises.",
              "Lección 2: si suena una alarma, no corras hacia ella.",
              "Lección 3: el casco va en la cabeza, no en la mano.",
              "Aprobado. Aquí tienes el certificado del curso.",
            ] },
            { si: "curso", lineas: ["Con el certificado ya puedes trabajar. O hacer como que trabajas."] },
            { lineas: ["La academia está en obras.", "Si te sale una oferta de trabajo que pida un curso, ven a verme."] },
          ],
        },
        {
          id: "abuela", nombre: "Abuela", x: 8, y: 21, dir: "abajo",
          aspecto: { pelo: "#e8e8e8", piel: "#f1c79a", camisa: "#7a4a8c", pantalon: "#4a3a3a" },
          dialogos: [{ lineas: [
            "Antes este parque olía a azahar. Ahora huele a InventRolla.",
            "Y si metes la furgo en el césped, lo matas. Lo he visto.",
            "¿Y esos conejos con ojos verdes? Alguien los soltó desde la Ciudad Cúpula. Mutantes. Se comen hasta los bancos.",
            "Eso sí: con el humo de las furgos caen como moscas. Pobrecillos, aunque sean invasores.",
          ] }],
        },
        {
          id: "skater", nombre: "Chaval", x: 13, y: 26, dir: "derecha", vaga: 3,
          aspecto: { pelo: "#c0392b", piel: "#c98e62", camisa: "#f3c53b", pantalon: "#2e2e36", gorra: "#2d5bd3" },
          dialogos: [{ lineas: ["¿Esa furgo arcoíris es tuya? Qué antigua. Me encanta."] }],
        },
        {
          id: "vecina-coche", nombre: "Vecina", x: 36, y: 33, dir: "arriba",
          aspecto: { pelo: "#5a3a1c", largo: true, piel: "#e9b58c", camisa: "#3fa9a0", pantalon: "#2e2e36" },
          dialogos: [{ lineas: [
            "En la tele dicen que la contaminación es culpa nuestra, por ir en coche viejo.",
            "Ya me gustaría un eléctrico. Cuarenta y dos mil euros. Gano mil cien.",
            "Y la ayuda del Gobierno llega… cuando ya te has comprado el coche. Si te lo puedes comprar.",
          ] }],
        },
        {
          id: "chaval-piso", nombre: "Chaval", x: 21, y: 31, dir: "abajo", vaga: 2,
          aspecto: { pelo: "#222", piel: "#c98e62", camisa: "#e05a7a", pantalon: "#2f3f8a", gorra: "#2fb6e6" },
          dialogos: [{ lineas: [
            "He visto un piso de 30 metros sin ventanas por 1.400 al mes. Ahí al lado.",
            "Mi sueldo entero. Y piden seis meses de fianza y un aval de mis padres. Que viven de alquiler.",
            "Mientras, la IMT anuncia en la tele sus «Viviendas Premium» con altavoz en cada cuarto.",
          ] }],
        },
      ],
    },

    inventrolla: {
      nombre: "InventRolla",
      exterior: true,
      tinte: "rgba(170,160,120,0.2)",
      conejos: 14,
      filas: [
        "kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk",
        "k..................................k",
        "k.................##Q####Q#####Q###k",
        "k..T........T.....#################k",
        "k........F........#################k",
        "k.....T...........#################k",
        "k.................#################k",
        "k.................#################k",
        "k----------------.#################k",
        "==================#################k",
        "==================#################k",
        "==================####D############k",
        "k---------AAAAAAAA------S------....k",
        "k.........AAAAAAAA........S........k",
        "k.T.......AAAAAAAA.--------------G.k",
        "k.........AAAAAAAA.------------r--.k",
        "k.........AAAAAAAA.---r-----------.k",
        "k...T.....AAAAAAAA.---------------.k",
        "k.........AAAAAAAA.--------r------.k",
        "k....F.............---------------.k",
        "k.......T..........G-------------G.k",
        "k...........F.T....................k",
        "k..................................k",
        "kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk",
      ],
      puertas: [
        { x: 22, y: 11, si: "multa", texto: "El portero: «Primero limpia los charcos del patio. Multa es multa.»" },
        { x: 22, y: 11, si: "!contrato", texto: "El portero: «Sin contrato no se entra.»" },
        { x: 22, y: 11, a: "nave", ax: 16, ay: 20, dir: "arriba" },
      ],
      salidas: [
        { lado: "izquierda", desde: 9, hasta: 11, a: "barrio" },
      ],
      charcos: { tarea: "multa", quita: "multa", suelo: "-" },
      carteles: [
        { x: 24, y: 12, texto: "INVENTROLLA\nEnergía para un futuro brillante.\nPersonal: entrada por aquí. Visitas: no hay visitas." },
        { x: 26, y: 13, texto: "PATIO DE RESIDUOS\nLos operarios multados limpian aquí. Guantes en la caseta (no hay caseta)." },
      ],
      npcs: [
        {
          id: "portero", nombre: "Portero", x: 21, y: 12, dir: "abajo",
          aspecto: { pelo: "#333", piel: "#c98e62", camisa: "#2f4f8a", pantalon: "#2f3f8a", gorra: "#f3c53b" },
          dialogos: [
            { si: "multa", lineas: ["Te han pillado donde no debías. Limpia los tres charcos del patio y te dejo entrar."] },
            { si: "contrato", lineas: ["Contrato… uniforme… Vale, novato. El encargado te espera dentro: puerta del despacho, arriba."] },
            { lineas: ["Sin contrato no se entra. Esto no es un museo."] },
          ],
        },
      ],
    },

    nave: {
      nombre: "InventRolla · Nave",
      filas: [
        "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
        "WV_______W_WWWWW_______WzzzzzzzzzW",
        "W________W_WWWWW_______WzCzzzzzzzW",
        "W___MM___W_WWWWW_______WzzzzzzzzzW",
        "W________W_WWWWW___CC__WzzzzzzzzzW",
        "W________W_WWWWW_______WzzzzzzzzzW",
        "W________W_WWDWW_______WzCzzzzzCzW",
        "WWWWW_WWWW_____________WzzzzzzzzzW",
        "W______________________WWWWWYWWWWW",
        "W_________C____________zzzzzzzzzzW",
        "W__CC________________C_zzzzzzzzzzW",
        "W___________C__________zzzzzzzzzzW",
        "W________________________________W",
        "WWWWWW_WWWWWW_______WWWWW_WWWWWWWW",
        "W____________________r_________r_W",
        "W________________________________W",
        "W_______C_____C___________r______W",
        "W____________________________C___W",
        "W________________________________W",
        "W____C________________C__________W",
        "W________________________________W",
        "WWWWWWWWWWWWWWWWEWWWWWWWWWWWWWWWWW",
      ],
      puertas: [
        { x: 13, y: 6, escena: "encargado" },
        { x: 16, y: 21, a: "inventrolla", ax: 22, ay: 12, dir: "abajo" },
      ],
      cambios: [{ si: "llave_lab", x: 28, y: 8, ch: "z" }],
      charcos: { tarea: "tarea1", hace: "tarea1_hecha", suelo: "_" },
      carteles: [
        { x: 1, y: 1, si: "tarea2,!cafe,!tarea2_hecha", hace: "cafe", texto: "La máquina tose y escupe un café solo, sin azúcar.\nLo coges con cuidado: quema." },
        { x: 1, y: 1, texto: "Máquina de café. «Solo sin azúcar: 0,27 €».\nEstá pegajosa." },
        { x: 28, y: 8, si: "!llave_lab", texto: "LABORATORIO H₂ · SOLO PERSONAL AUTORIZADO.\nCerrado con llave." },
      ],
      objetos: [
        { id: "tornillo-1", x: 2, y: 5, sprite: "tornillo", lanzable: 1, texto: "Un tornillo gordo. Si lo lanzas, hará ruido lejos de ti." },
        { id: "tornillo-2", x: 12, y: 18, sprite: "tornillo", lanzable: 1, texto: "Otro tornillo. A la mochila." },
        { id: "tornillo-3", x: 30, y: 19, sprite: "tornillo", lanzable: 1, texto: "Una tuerca. Hace un ruido estupendo al caer." },
        { id: "tornillo-4", x: 20, y: 2, sprite: "tornillo", lanzable: 1, texto: "Un tornillo olvidado. A la mochila." },
        { id: "lidar", x: 22, y: 1, sprite: "lidar", hace: "modulo_lidar",
          texto: "Un AGV desguazado: el robot que llevaba palés solo por el almacén.\nSu LiDAR aún gira. Mide distancias con pulsos láser: ve lo que se acerca antes de que llegue.\nTe lo llevas para la furgo." },
        { id: "modulo", x: 28, y: 3, sprite: "modulo", hace: "modulo_h2",
          texto: "El módulo de hidrógeno: una pila de combustible y un depósito.\nPesa, pero cabe en la mochila. Ahora todos sospecharán de ti." },
      ],
      npcs: [
        {
          id: "paco", nombre: "Paco", x: 6, y: 3, dir: "izquierda",
          aspecto: { pelo: "#6a4a2a", piel: "#e9b58c", camisa: "#2f4f8a", pantalon: "#2f3f8a", gorra: "#f3c53b" },
          dialogos: [
            { si: "bici", lineas: ["La bici es tuya. Fuera, pulsa {bici} para montarte. No echa humo, ¡y te baja la huella!"] },
            { escena: "ajedrez", op: { rival: "Paco", nivel: 1 }, gana: "bici",
              alGanar: ["Jaque mate… ¿a mí? Vale, vale. Te dejo mi bici: yo ya voy en patinete.", "Fuera, pulsa {bici} para montarte."],
              alPerder: ["¡Ja! Vuelve cuando quieras la revancha."],
              lineas: ["Estoy en mi descanso. ¿Una partida de ajedrez?", "Si me ganas, te dejo mi bici. Yo ya voy en patinete."] },
          ],
        },
        {
          id: "op-1", nombre: "Operaria", x: 2, y: 18, dir: "derecha", vigila: { ruta: [[2, 18], [31, 18]], vision: 4 },
          aspecto: { pelo: "#2a1a10", largo: true, piel: "#c98e62", camisa: "#2f4f8a", pantalon: "#2f3f8a", gorra: "#f3c53b" },
          dialogos: [{ lineas: ["Sigue currando, novato. Aquí no se para."] }],
        },
        {
          id: "op-2", nombre: "Operario", x: 17, y: 3, dir: "abajo", vigila: { ruta: [[17, 3], [17, 17]], vision: 4 },
          aspecto: { pelo: "#555", piel: "#f1c79a", camisa: "#2f4f8a", pantalon: "#2f3f8a", gorra: "#f3c53b" },
          dialogos: [{ lineas: ["¿Nuevo? El encargado está en su despacho, arriba. Llama antes de entrar."] }],
        },
        {
          id: "op-3", nombre: "Vigilante", x: 24, y: 10, dir: "derecha", vigila: { ruta: [[24, 10], [32, 10]], vision: 5 },
          aspecto: { pelo: "#222", piel: "#e9b58c", camisa: "#3a3a44", pantalon: "#2a2a30", gorra: "#d8312a" },
          dialogos: [{ lineas: ["Zona roja. Si no tienes autorización, ni la mires."] }],
        },
        {
          id: "op-4", nombre: "Operario", x: 20, y: 15, dir: "derecha", vigila: { ruta: [[20, 15], [32, 15]], vision: 4 },
          aspecto: { pelo: "#c0392b", piel: "#f1c79a", camisa: "#2f4f8a", pantalon: "#2f3f8a", gorra: "#f3c53b" },
          dialogos: [{ lineas: ["Esos charcos no se limpian solos. Bueno, tú sí los limpias solo."] }],
        },
      ],
    },

    tienda: {
      nombre: "Badajoz · Ultramarinos",
      filas: [
        "WWWWWWWWWWWW",
        "W_CC_CC_CC_W",
        "W__________W",
        "W___KKKK___W",
        "W__________W",
        "W__________W",
        "WWWWWEWWWWWW",
      ],
      puertas: [{ x: 5, y: 6, a: "barrio", ax: 4, ay: 18, dir: "abajo" }],
      carteles: [
        { x: 2, y: 1, texto: "Latas de lentejas, de fabada y de algo que pone «guiso»." },
        { x: 3, y: 1, texto: "Latas de lentejas, de fabada y de algo que pone «guiso»." },
        { x: 5, y: 1, texto: "Pan de molde, pilas y velas. Por si se va la luz, que se va." },
        { x: 6, y: 1, texto: "Pan de molde, pilas y velas. Por si se va la luz, que se va." },
        { x: 8, y: 1, texto: "La nevera de las cervezas. Zumba más que la furgo." },
        { x: 9, y: 1, texto: "La nevera de las cervezas. Zumba más que la furgo." },
      ],
      npcs: [{
        id: "tendera", nombre: "Tendera", x: 5, y: 2, dir: "abajo",
        aspecto: { pelo: "#2a1a12", largo: true, piel: "#d9a37a", camisa: "#c0392b", pantalon: "#2e2e36" },
        dialogos: [{ lineas: ["Pan, latas, pilas y cerveza. Lo de siempre.", "¿Qué tal tu tío? Dile que su cuenta ya va por la tercera página."] }],
      }],
    },

    veterinario: {
      nombre: "Badajoz · Clínica veterinaria",
      filas: [
        "WWWWWWWWWWWW",
        "W_c____MM__W",
        "W______MM__W",
        "W__________W",
        "W_hh_______W",
        "W__________W",
        "WWWWWEWWWWWW",
      ],
      puertas: [{ x: 5, y: 6, a: "barrio", ax: 10, ay: 18, dir: "abajo" }],
      carteles: [
        { x: 2, y: 1, texto: "Una cesta con una manta de cuadros. Huele a perro mojado." },
        { x: 7, y: 1, texto: "La camilla de acero. Fría hasta para los perros." },
        { x: 8, y: 1, texto: "La camilla de acero. Fría hasta para los perros." },
        { x: 7, y: 2, texto: "La camilla de acero. Fría hasta para los perros." },
        { x: 8, y: 2, texto: "La camilla de acero. Fría hasta para los perros." },
      ],
      npcs: [{
        id: "veterinaria", nombre: "Veterinaria", x: 6, y: 2, dir: "abajo",
        aspecto: { pelo: "#c9a26a", largo: true, piel: "#f1c79a", camisa: "#5fb8c9", pantalon: "#e8edf2" },
        dialogos: [{ lineas: ["Consulta abierta. Si traes un bicho, que venga con correa.", "Y si es un conejo de ojos verdes… mejor llévalo a los de WTF."] }],
      }],
    },

    casa_maite: {
      nombre: "Badajoz · Casa de Maite",
      filas: [
        "WWWWWWWWWWWW",
        "W_v______c_W",
        "W__________W",
        "W_hh____MM_W",
        "W__________W",
        "W__________W",
        "WWWWWEWWWWWW",
      ],
      puertas: [{ x: 5, y: 6, a: "centro", ax: 4, ay: 35, dir: "abajo" }],
      carteles: [
        { x: 2, y: 1, texto: "CANAL IMT · NOTICIAS 27 HORAS\n«Musitoxic bate su récord: 27.000 millones de escuchas este mes. La Torre de la IMT, orgullo de Badajoz, ya suena en 140 países.»\n«En otro orden de cosas: el aire de la ciudad empeora. Los expertos lo tienen claro: es culpa de los ciudadanos que no cambian de coche.»" },
      ],
      npcs: [{
        id: "maite", nombre: "Maite", x: 4, y: 4, dir: "arriba",
        aspecto: { pelo: "#8a4a2a", largo: true, piel: "#f1c79a", camisa: "#4cb84a", pantalon: "#2e2e36" },
        dialogos: [{ lineas: [
          "Shhh, que están dando lo de la IMT. Otro récord mundial. Qué orgullo, ¿no?",
          "Luego dicen que la contaminación es culpa nuestra. ¡Pero si yo voy andando a todas partes!",
          "Bueno, a todas no. Al trabajo voy en el coche de 2004. Es el que hay.",
        ] }],
      }],
    },

    casa_ruben: {
      nombre: "Badajoz · Casa de los padres de Rubén",
      filas: [
        "WWWWWWWWWWWW",
        "W_v____c_c_W",
        "W__________W",
        "W_hh_______W",
        "W______MM__W",
        "W__________W",
        "WWWWWEWWWWWW",
      ],
      puertas: [{ x: 5, y: 6, a: "centro", ax: 11, ay: 35, dir: "abajo" }],
      carteles: [
        { x: 2, y: 1, texto: "ANUNCIO · VIVIENDAS IMT PREMIUM\n«Desde solo 900.000 €. Altavoz en cada habitación. Música de la IMT las 24 horas, gratis para siempre (no se puede apagar).»\n«Viviendas IMT: porque tu casa también es nuestra.»" },
      ],
      npcs: [{
        id: "ruben", nombre: "Rubén", x: 8, y: 2, dir: "abajo",
        aspecto: { pelo: "#2a1a10", piel: "#e9b58c", camisa: "#a43cc0", pantalon: "#2f3f8a", punta: true },
        dialogos: [{ lineas: [
          "Treinta y cuatro años y en mi cuarto de cuando era crío. Con los pósters y todo.",
          "Trabajo, ¿eh? A jornada completa. Pero el alquiler más barato del barrio es mi sueldo entero.",
          "Mi novia vive con sus padres en Mérida. Nos vemos los domingos, en la estación de autobuses. Muy romántico.",
        ] }],
      }],
    },

    casa_quique: {
      nombre: "Badajoz · Casa de Quique",
      tinte: "rgba(40,80,140,0.18)",
      filas: [
        "WWWWWWWWWWWW",
        "WPP_P__P_c_W",
        "W__________W",
        "W_P_____CP_W",
        "W__________W",
        "W__________W",
        "WWWWWEWWWWWW",
      ],
      puertas: [{ x: 5, y: 6, a: "centro", ax: 18, ay: 35, dir: "abajo" }],
      carteles: [
        { x: 1, y: 1, texto: "En la pantalla, ecuaciones y ondas: |ψ⟩ = α|0⟩ + β|1⟩.\nAlguien ha escrito encima con rotulador: «ELLOS ESCUCHAN»." },
        { x: 2, y: 1, texto: "Un mapa de Extremadura lleno de chinchetas. Todas las líneas rojas acaban en la sierra.\nUna chincheta dorada: «SierraLAB»." },
        { x: 4, y: 1, texto: "Un osciloscopio. La onda verde dibuja algo que parece una oreja." },
        { x: 7, y: 1, texto: "Un portátil abierto con una lista: «Sensores IMT detectados: farolas (412), altavoces (2.027), tostadoras (3)»." },
        { x: 2, y: 3, texto: "Un ordenador envuelto en papel de aluminio. «Jaula de Faraday casera», dice una pegatina." },
        { x: 9, y: 3, texto: "Un rúter con las antenas dobladas hacia la pared. «Para que no me oigan pensar.»" },
      ],
      npcs: [{
        id: "quique", nombre: "Quique, exinformático", x: 5, y: 2, dir: "abajo",
        aspecto: { pelo: "#c8c8d0", piel: "#f1c79a", camisa: "#6c6f78", pantalon: "#2e2e36", gorra: "#c8c8d0" },
        dialogos: [
          { si: "vaquero_atomico", lineas: [
            "¿El Vaquero Atómico? ¿Has oído su transmisión? ¡Te lo dije! ¡Te dije que la sierra!",
            "SierraLAB existe. Allí no llega ni un sensor. Allí se puede pensar en voz alta.",
            "Si vas, no lleves el móvil. Ni tostadora. Sobre todo tostadora.",
          ] },
          { si: "visto-quique", lineas: [
            "¿Otra vez tú? Habla bajo. Los sensores tienen un retardo de 27 milisegundos: si susurras, no les da tiempo.",
            "SierraLAB. Apúntatelo. Pero en papel.",
          ] },
          { hace: "visto-quique", lineas: [
            "¡Cierra la puerta! Rápido. ¿Te ha seguido alguna farola?",
            "Fui informático de la Diputación veinte años. Hasta que miré dentro de un altavoz de la IMT.",
            "No es un altavoz. Es un micrófono que canta. Hay sensores por toda la ciudad: farolas, papeleras, el parque… Nos escuchan a todos.",
            "Y lo cuántico, chaval. Un cúbit está a la vez en 0 y en 1 hasta que alguien lo mira. Pues nosotros igual: libres hasta que nos escuchan.",
            "Hay un sitio donde no llegan. En la sierra. Lo llaman SierraLAB.",
            "No te digo más, que la tostadora está encendida.",
          ] },
        ],
      }],
    },

    casa_tomas: {
      nombre: "Badajoz · Casa del abuelo Tomás",
      filas: [
        "WWWWWWWWWWWW",
        "W__v_____c_W",
        "W__________W",
        "W__hh___MM_W",
        "W__________W",
        "W__________W",
        "WWWWWEWWWWWW",
      ],
      puertas: [{ x: 5, y: 6, a: "centro", ax: 25, ay: 35, dir: "abajo" }],
      carteles: [
        { x: 3, y: 1, texto: "CANAL IMT · EL TIEMPO\n«Mañana, calima con partículas de InventRolla. Recuerden: si el aire está sucio, revisen su huella de carbono. Los agentes del INABA les ayudarán.»\n«Los conciertos de la IMT quedan exentos de medir su huella, por su interés cultural.»" },
      ],
      npcs: [{
        id: "tomas", nombre: "Abuelo Tomás", x: 3, y: 4, dir: "arriba",
        aspecto: { pelo: "#e8e8e8", piel: "#e9b58c", camisa: "#8a6a3a", pantalon: "#4a3a3a", gorra: "#2e2e36" },
        dialogos: [{ lineas: [
          "Cincuenta años de minero y ahora resulta que el que contamina soy yo, por la estufa de butano.",
          "Me mandan cartas: «cambie su caldera por una bomba de calor». ¿Con qué? ¿Con la pensión?",
          "Y en la tele, la IMT con sus fuegos artificiales. Eso no cuenta, dicen. Es cultura.",
        ] }],
      }],
    },

    carcel: {
      nombre: "Comisaría · Celda",
      filas: [
        "WWWlWWWWWWWW",
        "Wc___B_____W",
        "Wc___B_____W",
        "W____B_____W",
        "W____J_____W",
        "Wt___B_____W",
        "W____B_____W",
        "WWWWWWWWEWWW",
      ],
      carteles: [
        { x: 1, y: 1, si: "!goma", hace: "goma", texto: "Arrancas la goma elástica del colchón.\nSin ella, el catre es todavía peor." },
        { x: 1, y: 1, texto: "Un catre durísimo." },
        { x: 1, y: 2, si: "!goma", hace: "goma", texto: "Arrancas la goma elástica del colchón.\nSin ella, el catre es todavía peor." },
        { x: 1, y: 2, texto: "Un catre durísimo." },
        { x: 1, y: 5, si: "!horquilla", hace: "horquilla", texto: "El taburete está roto.\nTe quedas con una pata con forma de horquilla." },
        { x: 1, y: 5, texto: "Lo que queda de un taburete." },
        { x: 3, y: 0, si: "!foto_guardia", hace: "foto_guardia", texto: "Un ladrillo suelto. Detrás hay una foto:\nel guardia, dormido en su turno… con babero." },
        { x: 3, y: 0, texto: "El hueco del ladrillo suelto. Ya no queda nada." },
        { x: 5, y: 4, texto: "La puerta de la celda. Cerrada a cal y canto." },
      ],
      npcs: [
        {
          id: "rufo", nombre: "Rufo, arlequín del INABA", x: 6, y: 3, dir: "izquierda", escena: "guardia",
          // también es del INABA: arlequín con el chip de la IMT en el cuello
          aspecto: { pelo: "#222", piel: "#f4efe6", camisa: "#7b3fbf", arlequin: ["#7b3fbf", "#ffcc00"], pantalon: "#1d1b24", chip: true, bufon: ["#7b3fbf", "#ffcc00"] },
          dialogos: [{ lineas: ["…"] }],
        },
      ],
    },

    diputacion: {
      nombre: "Diputación · Informática",
      filas: [
        "WWWWWWWWWWWW",
        "W__________W",
        "W_PP__PP___W",
        "W__________W",
        "W_PP__PP___W",
        "W__________W",
        "W__________W",
        "W__________W",
        "WWWWWEWWWWWW",
      ],
      puertas: [
        { x: 5, y: 8, a: "barrio", ax: 26, ay: 7, dir: "abajo" },
      ],
      carteles: [
        { x: 2, y: 2, terminal: "dip-pc07", texto: "Tu puesto. El ordenador está encendido." },
        { x: 3, y: 2, terminal: "dip-pc07", texto: "Tu puesto. El ordenador está encendido." },
        { x: 6, y: 2, texto: "El puesto de la compañera.\nFondo de pantalla: un atardecer en el Guadiana. Del año 2009." },
        { x: 7, y: 2, texto: "El puesto de la compañera.\nFondo de pantalla: un atardecer en el Guadiana. Del año 2009." },
        { x: 2, y: 4, texto: "El ordenador del jefe.\nTiene un solitario abierto desde 2019. Va ganando." },
        { x: 3, y: 4, texto: "El ordenador del jefe.\nTiene un solitario abierto desde 2019. Va ganando." },
        { x: 6, y: 4, texto: "El servidor viejo. Huele a humo.\nEn la pantalla: «1 conexión activa → imt-torre.musitoxic.net»." },
        { x: 7, y: 4, texto: "El servidor viejo. Huele a humo.\nEn la pantalla: «1 conexión activa → imt-torre.musitoxic.net»." },
      ],
      npcs: [
        {
          id: "companera", nombre: "Compañera", x: 9, y: 3, dir: "izquierda",
          aspecto: { pelo: "#5a3320", largo: true, piel: "#e9b58c", camisa: "#3c78b4", pantalon: "#2e2e36" },
          dialogos: [
            { si: "sismico", lineas: ["¿Has estado tecleando en el servidor viejo? Tienes cara de haber visto un fantasma."] },
            { lineas: [
              "¿Ya te vas? Son las 14:59.",
              "Por cierto, el servidor huele a humo otra vez. Tu ordenador está conectado a él. Tú sabrás.",
            ] },
          ],
        },
      ],
    },

    oficina: {
      nombre: "Oficina de Empleo",
      filas: [
        "WWWWWWWWWNWW",
        "W__________W",
        "W_KKKKKKKK_W",
        "W__________W",
        "W__________W",
        "W__________W",
        "W__________W",
        "W__________W",
        "WWWWWEWWWWWW",
      ],
      puertas: [
        { x: 5, y: 8, a: "centro", ax: 7, ay: 9, dir: "abajo" },
      ],
      carteles: [
        { x: 9, y: 0, hace: "oferta", texto: "TABLÓN · OFERTAS\n· InventRolla: operario/a de mantenimiento. Requisitos: curso de prevención de riesgos y recomendación de alguien de dentro.\n· Ciudad Cúpula: no hay ofertas (no se puede respirar)." },
      ],
      npcs: [
        {
          id: "funcionaria", nombre: "Funcionaria", x: 5, y: 1, dir: "abajo",
          aspecto: { pelo: "#2a1a10", largo: true, piel: "#c98e62", camisa: "#b8475a", pantalon: "#2e2e36" },
          dialogos: [
            { si: "curso,recomendacion,!contrato", hace: "contrato,uniforme", lineas: [
              "Certificado del curso… firmado. Recomendación… de un tal Fermín. Vale.",
              "Aquí tiene su contrato con InventRolla. Empieza mañana a las seis.",
              "Incluye uniforme de operario. Con él puesto, allí dentro nadie se fijará en usted.",
              "La barrera de la carretera a InventRolla se abre al enseñar el contrato.",
            ] },
            { si: "contrato", lineas: ["Ya tiene el contrato. Al este del barrio está la carretera a InventRolla."] },
            { si: "!oferta", hace: "oferta", lineas: [
              "Buenos días. ¿Busca trabajo?",
              "InventRolla busca operario/a de mantenimiento. Turno de noche, mucho ruido.",
              "Le pido dos cosas: el curso de prevención de riesgos y que alguien de dentro le recomiende.",
              "Pruebe en la Academia, y en el bar de enfrente: ahí desayunan los de InventRolla.",
            ] },
            { lineas: ["Le falta el curso de prevención (la Academia) o la recomendación de alguien de dentro (el bar)."] },
          ],
        },
      ],
    },

    bar: {
      nombre: "Bar El Enchufe",
      filas: [
        "WWWWWWWWWWWW",
        "W__________W",
        "WKKKKKK____W",
        "W__________W",
        "W______MM__W",
        "W__________W",
        "W_MM_______W",
        "W__________W",
        "WWWWWEWWWWWW",
      ],
      puertas: [
        { x: 5, y: 8, a: "centro", ax: 24, ay: 9, dir: "abajo" },
      ],
      npcs: [
        {
          id: "reme", nombre: "Reme", x: 3, y: 1, dir: "abajo",
          aspecto: { pelo: "#c0392b", largo: true, piel: "#f1c79a", camisa: "#f2f2f2", pantalon: "#2e2e36" },
          dialogos: [{ lineas: [
            "¿Lo de siempre? Ah, que tú no eres de siempre.",
            "Los de InventRolla vienen a las cinco y media. No paran de hablar de un tal hidrógeno.",
          ], hace: "tema:hidrogeno" }],
        },
        {
          id: "fermin", nombre: "Fermín", x: 9, y: 4, dir: "izquierda",
          aspecto: { pelo: "#555", piel: "#e9b58c", camisa: "#2f4f8a", pantalon: "#2f3f8a", gorra: "#f3c53b" },
          dialogos: [
            { si: "!oferta", lineas: ["Yo trabajé en InventRolla. Ahora desayuno aquí. Todos los días. Todo el día."] },
            { si: "tarjeta,!recomendacion", hace: "recomendacion", lineas: [
              "¡Mi tarjeta de fichar! Con esto aún puedo reclamar el finiquito.",
              "Toma, mi recomendación firmada.",
              "Un consejo: ahí dentro, no mires a los ojos al jefe de turno.",
            ] },
            { si: "recomendacion", lineas: ["Suerte ahí dentro. Si encuentras mi taquilla, hay un bocadillo de 2023. No te lo comas."] },
            { lineas: [
              "¿Que te recomiende para InventRolla? Hombre…",
              "Perdí mi tarjeta de fichar en el parque, junto al aparcamiento. Tráemela y hablamos.",
            ] },
          ],
        },
      ],
    },
  },

  // ------------------------------------------------------------------ aventura gráfica (point & click)
  // Temas = palabras clave. Se ven si están en `inicial` o se han aprendido (flag «tema:<id>»), y si cumplen `si`.
  // Cada respuesta: la primera que cumpla `si`. Efectos: hace / quita (flags), aprende (temas), escena (+ gana), sale (cierra la escena).
  escenas: {
    encargado: {
      fondo: "oficina",
      personaje: { nombre: "Encargado Bermúdez", ausenteSi: "ausente", x: 150, y: 34,
        aspecto: { pelo: "#8a8a8a", piel: "#e9b58c", camisa: "#f2f2f2", pantalon: "#2e2e36", gorra: "#f3c53b" } },
      alEntrar: [
        { si: "!visto-encargado", hace: "visto-encargado", lineas: [
          "¿Tú eres el nuevo? El de la recomendación de Fermín. Ya. Siéntate. No, mejor no te sientes.",
          "Aquí se trabaja por tareas. Pregúntame por el TRABAJO cuando estés listo.",
        ] },
        { si: "ausente", lineas: ["El despacho está vacío. Se oye una cisterna a lo lejos."] },
      ],
      inicial: ["trabajo", "hidrogeno", "laboratorio", "imt", "fermin"],
      temas: {
        trabajo: { etiqueta: "Trabajo", respuestas: [
          { si: "ausente", lineas: ["(No hay nadie a quien preguntar.)"] },
          { si: "!tarea1", hace: "tarea1", lineas: [
            "Primera tarea: en el pasillo B hay tres charcos de residuos.",
            "Límpialos. Ponte delante de cada uno y pulsa {A}. Y no los pises, que luego dejas huellas fluorescentes.",
          ] },
          { si: "!tarea1_hecha", lineas: ["¿Los tres charcos del pasillo B? Pues no lo parece."] },
          { si: "!tarea2", hace: "tarea2", lineas: [
            "Bien limpio. Segunda tarea, la más importante del día:",
            "tráeme un café de la máquina de la sala de descanso. Solo. Sin azúcar. Como mi vida.",
          ] },
          { si: "!cafe,!tarea2_hecha", lineas: ["El café. Solo. Sala de descanso, arriba a la izquierda. No es tan difícil."] },
          { si: "!tarea2_hecha", hace: "tarea2_hecha", quita: "cafe", lineas: [
            "Ah… Esto es otra cosa. Muy bien, novato.",
          ] },
          { si: "!llave_lab", hace: "tarea3,ausente", lineas: [
            "Uf. Ese café… me ha sentado regular.",
            "Tercera tarea: vigila el despacho mientras voy al baño. Y no toques NADA.",
            "(El encargado sale corriendo por la puerta.)",
          ] },
          { lineas: ["Por hoy ya está. Mañana, turno doble. Bueno, mañana y siempre."] },
        ] },
        hidrogeno: { etiqueta: "Hidrógeno", si: "tema:hidrogeno,!ausente", respuestas: [
          { aprende: "laboratorio", lineas: [
            "¿Hidrógeno? ¿Quién te ha hablado del hidrógeno?",
            "Aquí fabricamos… energía. Mucha. Lo del hidrógeno es cosa del LABORATORIO, y ahí no entra nadie.",
          ] },
        ] },
        laboratorio: { etiqueta: "Laboratorio", si: "tema:laboratorio,!ausente", respuestas: [
          { lineas: [
            "Zona roja. Ni se te ocurra pisarla: los vigilantes no preguntan.",
            "La única llave la tengo yo. Bien guardada. (Mira de reojo el cajón de su mesa.)",
          ] },
        ] },
        imt: { etiqueta: "IMT", si: "tema:imt,!ausente", respuestas: [
          { lineas: ["¿La Torre de la IMT? Nuestro mejor cliente. Bueno, el único que paga.", "Se lleva todo el hidrógeno que hacemos. Para sus altavoces, dicen."] },
        ] },
        fermin: { etiqueta: "Fermín", si: "recomendacion,!ausente", respuestas: [
          { lineas: ["¿Fermín? Se dejó un bocadillo en la taquilla en 2023. Aún huele.", "Buen operario. Demasiado preguntón. Como tú."] },
        ] },
      },
      hotspots: [
        { id: "cajon", nombre: "Cajón", rect: [86, 92, 42, 12], acciones: [
          { si: "ausente,!llave_lab", hace: "llave_lab,lista_pagos", lineas: [
            "Abres el cajón con cuidado…",
            "Una llave con una etiqueta: «LAB H₂». Debajo, una lista: «Pagos en negro». Te lo llevas todo.",
          ] },
          { si: "llave_lab", lineas: ["El cajón está como lo dejaste. Mejor no volver a tocarlo."] },
          { lineas: ["El encargado te mira por encima de las gafas. Mejor no tocar su cajón."] },
        ] },
        { id: "ordenador", nombre: "Ordenador", rect: [60, 60, 30, 24], acciones: [
          { hace: "tema:imt", lineas: ["Un correo abierto: «Envío semanal: 27 módulos H₂ a la Torre de la IMT. Urgente. Sonrían.»"] },
        ] },
        { id: "foto", nombre: "Foto", rect: [20, 24, 24, 20], acciones: [
          { lineas: ["Una foto del encargado con un señor trajeado delante de una torre llena de altavoces.", "Los dos con casco. Los dos sonriendo demasiado."] },
        ] },
        { id: "cafetera", nombre: "Cafetera", rect: [200, 62, 22, 26], acciones: [
          { lineas: ["Una cafetera vacía y requemada. Por eso te manda a por cafés."] },
        ] },
        { id: "ventana", nombre: "Ventana", rect: [70, 8, 60, 34], acciones: [
          { lineas: ["Por la ventana se ve la nave. Y al fondo, la zona roja del laboratorio."] },
        ] },
        { id: "puerta", nombre: "Salir", rect: [2, 30, 18, 82], salir: true },
      ],
      alSalir: [
        { si: "ausente", quita: "ausente", lineas: [
          "Al salir te cruzas con el encargado, que vuelve secándose las manos en el pantalón.",
          "—¿Todo en orden? Bien. Pues a seguir currando.",
        ] },
      ],
    },

    guardia: {
      fondo: "celda",
      personaje: { nombre: "Rufo, arlequín del INABA", x: 168, y: 52,
        // del INABA, como el de la celda: arlequín con el chip de la IMT (los mismos colores que su sprite)
        aspecto: { pelo: "#222", piel: "#f4efe6", camisa: "#7b3fbf", arlequin: ["#7b3fbf", "#ffcc00"], pantalon: "#1d1b24", chip: true, bufon: ["#7b3fbf", "#ffcc00"] } },
      alEntrar: [{ si: "!visto-rufo", hace: "visto-rufo", lineas: ["—¿Qué quieres? Aquí se viene a reflexionar sobre la huella de carbono."] }],
      inicial: ["hola", "ajedrez", "foto", "pagos", "tirachinas"],
      temas: {
        hola: { etiqueta: "¿Qué tal?", respuestas: [{ lineas: ["Aburrido. Vigilando a gente que contamina. Como tú.", "Si al menos alguien jugara al ajedrez conmigo…"] }] },
        ajedrez: { etiqueta: "Ajedrez", respuestas: [
          { lineas: ["¿Una partida? Venga. Si me ganas… igual se me caen las llaves."],
            escena: "ajedrez", op: { rival: "Guardia Rufo", nivel: 2 }, gana: "fuga",
            alPerder: ["Je. Jaque mate. Sigue reflexionando."] },
        ] },
        foto: { etiqueta: "La foto", si: "foto_guardia", respuestas: [
          { hace: "fuga", sale: true, lineas: ["Le enseñas la foto: él, dormido en su turno, con babero.", "—¡¿De dónde has sacado eso?! Vale, vale… Sal. Y no has visto nada."] },
        ] },
        pagos: { etiqueta: "Pagos en negro", si: "lista_pagos", respuestas: [
          { hace: "fuga", sale: true, lineas: ["Le enseñas la lista del cajón de InventRolla. Ahí está su nombre: «Rufo · 300 € · mirar a otro lado».", "—… La puerta está abierta. Siempre lo ha estado. Adiós."] },
        ] },
        tirachinas: { etiqueta: "Tirachinas", si: "tirachinas", respuestas: [
          { hace: "fuga", sale: true, lineas: ["Apuntas con el tirachinas… ¡PLOF! Una bolita de miga de pan, justo en la gorra.", "Al guardia se le caen las llaves. Las arrastras con el pie y abres la celda."] },
        ] },
      },
      hotspots: [],
    },
  },

  // ------------------------------------------------------------------ despiece de la furgo
  despiece: {
    piezas: [
      { id: "pila", nombre: "Pila de combustible", correcta: "motor",
        bien: "¡Eso! La pila junta el hidrógeno con el oxígeno del aire y da electricidad al motor eléctrico. Por el escape solo sale vapor de agua.",
        mal: { techo: "Arriba quedaría lejos del motor. La pila tiene que darle electricidad de cerca.",
               maletero: "Demasiado lejos del motor. Y te quedas sin sitio para la ropa.",
               asientos: "¿Debajo del asiento? Necesita aire y estar junto al motor.",
               suelo: "Ahí abajo va mejor otra cosa, que necesita estar protegida de golpes." } },
      { id: "deposito", nombre: "Depósito de H₂ (700 bar)", correcta: "suelo",
        bien: "Bien. En los coches de hidrógeno los depósitos van bajo el suelo o detrás, muy reforzados: guardan el gas a unos 700 bar.",
        mal: { techo: "En muchos autobuses de hidrógeno van en el techo, pero en esta furgo el techo es de la franja arcoíris. Busca un sitio bajo y protegido.",
               motor: "Ahí va la pila de combustible. El depósito necesita un sitio protegido de golpes.",
               maletero: "Casi… pero en el maletero se lleva un golpe a la primera. Más protegido.",
               asientos: "¿Viajar sentado encima de un depósito a 700 bar? Mejor no." } },
    ],
    final: "Furgo con hidrógeno: menos humo y casi nada de huella. ¡A la carretera!",
    titulo: "DESPIECE · FURGO H₂", modulo: "modulo_h2", da: "hidrogeno",
    aviso: "Tienes el módulo de hidrógeno. Hora de abrir la furgo y montarlo en su sitio.",
    // Otros kits que se montan con el mismo despiece (en orden: si llevas dos, primero el primero).
    kits: {
      lidar: {
        titulo: "DESPIECE · LiDAR", modulo: "modulo_lidar", da: "lidar",
        aviso: "Llevas el LiDAR del AGV. Vamos a montarlo en la furgo.",
        piezas: [
          { id: "cabezal", nombre: "Cabezal LiDAR (láser y receptor)", correcta: "techo",
            bien: "Arriba, con la vista despejada alrededor. El cabezal lanza pulsos de luz láser y mide cuánto tardan en volver: así sabe a qué distancia está cada cosa.",
            mal: { motor: "Bajo el capó no ve nada: el láser necesita ver lo que tiene alrededor.",
                   asientos: "Dentro de la furgo solo vería los asientos. Tiene que estar fuera y alto.",
                   maletero: "Desde ahí solo vería lo que viene por detrás.",
                   suelo: "Pegado al suelo, el barro y el asfalto le taparían la vista." } },
          { id: "procesador", nombre: "Unidad de proceso (nube de puntos)", correcta: "asientos",
            bien: "Bien: dentro, protegida y cerca de ti. Junta miles de distancias por segundo en una nube de puntos y calcula qué se mueve y hacia dónde.",
            mal: { techo: "La electrónica, a la intemperie no. Arriba va el cabezal; esto va dentro.",
                   motor: "Demasiado calor y vibración para un ordenador.",
                   maletero: "Podría ir, pero mejor cerca del conductor, que es quien recibe los avisos.",
                   suelo: "Bajo el suelo le llegarían el agua y los golpes." } },
        ],
        final: "LiDAR montado. Los vehículos que vengan hacia ti se marcarán en rojo y sonará un aviso, más rápido cuanto más cerca.",
      },
    },
  },

  // ------------------------------------------------------------------ red simulada (terminal)
  // Cada máquina: usuario y archivos. Las rutas son absolutas; un directorio es un objeto, un archivo es texto.
  red: {
    "dip-pc07": {
      usuario: "tocarlos",
      // Máquinas de /etc/hosts que no contestan al ping, y lo que se oye a cambio.
      silenciosas: { sierralab: "…pero, muy lejos, algo ha devuelto un eco: «te oímos»." },
      fs: {
        "/home/tocarlos/notas.txt": "Cosas pendientes:\n- Reiniciar el servidor viejo (huele a humo).\n- Preguntar qué es eso de imt-torre que sale en /etc/hosts.\n- No decirle nada al jefe.",
        "/home/tocarlos/.bash_history": "ls\ncat notas.txt\nping imt-torre.musitoxic.net\nssh becario@imt-torre.musitoxic.net\nexit\nrm Descargas/foto_postit.txt\nls Descargas",
        "/home/tocarlos/Descargas/foto_postit.txt": "[Foto de un post-it amarillo]\nimt-torre · usuario: becario · clave: molonidad27",
        "/home/tocarlos/Documentos/convenio.txt": "Convenio colectivo del personal de la Diputación.\nArtículo 27: derecho a la desconexión digital.\n(Nadie ha leído el artículo 27.)",
        "/etc/hosts": "127.0.0.1   localhost\n10.0.0.7    dip-pc07\n10.27.0.1   imt-torre.musitoxic.net   # ¿quién ha puesto esto aquí?\n0.0.0.0     sierralab   # Quique: NO HACER PING",
        "/var/log/servidor.log": "[03:12] conexión saliente a 10.27.0.1 (imt-torre)\n[03:13] transferidos 27 MB de «molonidad»\n[03:14] el ventilador hace un ruido raro",
      },
    },
    "imt-torre.musitoxic.net": {
      usuario: "becario", clave: "molonidad27",
      banner: "IMT · Industria Musical Tóxica · Torre de Producción\nTodo uso de este sistema se monitoriza. Sonría.",
      fs: {
        "/home/becario/tareas.txt": "1. Subir el volumen.\n2. Bajar la calidad.\n3. No hablar con el preso de la celda (tty27).",
        "/home/becario/proveedores.txt": "Energía: InventRolla (hidrógeno, contrato secreto).\nAltavoces: InventRolla.\nSonrisas: InventRolla.",
        "/srv/celda/LEEME": "Acceso restringido. El usuario sismico está conectado desde la celda.\nPara hablarle: write sismico",
        "/srv/radio/emisiones.txt": "Parrilla de la Torre:\n00:00-24:00 · Éxitos de Musitoxic\n(Frecuencia 27 MHz: SILENCIADA por orden de la dirección.)",
        "/srv/radio/LEEME": "Aquí no hay nada. Y menos aún escondido.",
        "/srv/radio/.vaquero_atomico": "\u007fELF\u0002\u0001\u0001 ··· binario ··· ¤§¶ 27MHz ¶§¤ ··· (esto no se lee: se ejecuta)",
      },
      conectados: [["becario", "pts/0", "desde dip-pc07"], ["sismico", "tty27", "celda"]],
      // write sismico: la primera conversación que cumpla `si`
      chat: {
        sismico: [
          { si: "vaquero_atomico", hace: "sismico_vaquero", lineas: [
            "¿Has ejecutado el programa? ¿Has oído al Vaquero?",
            "…Está vivo. Llevaba años sin saber de él.",
            "Si dice SierraLAB, es que es verdad. Él nunca hablaba de más.",
            "Gracias, {corto}. Ahora sí: sintoniza el 27.",
            "— sismico ha cerrado la conexión —",
          ] },
          { si: "sismico", lineas: [
            "Sigo aquí. No tengo otro sitio.",
            "¿Has encontrado el programa del Vaquero Atómico? Está en /srv/radio, en esta misma torre.",
            "Lo que se esconde empieza por punto: ls -a. Y para ejecutarlo, ./nombre. El tabulador te ayuda.",
            "— sismico ha cerrado la conexión —",
          ] },
          { hace: "sismico,tema:hidrogeno,tema:imt", lineas: [
            "¿Hola? Esta línea no la usa nadie desde que me encerraron aquí.",
            "¿Desde la Diputación de Badajoz? Vale. Escucha rápido, que me vigilan.",
            "La IMT y InventRolla son uña y carne. La Torre funciona con su hidrógeno.",
            "Si entras en InventRolla y te llevas esa tecnología, la Torre se queda sin voz.",
            "Buscan operarios. Consigue un contrato: en el Centro, la Oficina de Empleo.",
            "Otra cosa. Busco al Vaquero Atómico. Antes de desaparecer escondió un programa en esta torre.",
            "Está en /srv/radio. Lo que se esconde empieza por punto. Si lo encuentras, ejecútalo con ./",
            "Y sintoniza el 27. Ahí nos oímos.",
            "— sismico ha cerrado la conexión —",
          ] },
        ],
      },
      // Programas: se ejecutan con ./nombre (o sh nombre). Escriben poco a poco, y pueden sonar y dar flags.
      programas: {
        "/srv/radio/.vaquero_atomico": {
          musica: "vaquero", hace: "vaquero_atomico",
          lineas: [
            "        ___",
            "      _|___|_       TRANSMISIÓN · 27 MHz",
            "       (o o)        EL VAQUERO ATÓMICO",
            "   ~~~~~\\_/~~~~~",
            "",
            "Sísmico: si lees esto, alguien ha encontrado mi rastro.",
            "La Torre no solo emite: escucha. Cada altavoz de la IMT es también un micrófono.",
            "Me he ido donde no llegan sus sensores. A la sierra.",
            "Busca SierraLAB. Allí guardamos lo que la IMT no puede comprar.",
            "Cabalgo en frecuencia baja. Cambio y corto.",
            "— fin de la transmisión —",
          ],
        },
      },
    },
  },
};
