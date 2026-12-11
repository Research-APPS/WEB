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
    "l": "ladrillo suelto", "Q": "chimenea", "G": "depósito", "k": "valla",
  },
  pasable: ".Fm-=|+A_z",         // a pie
  // Lo que tapa la vista de los vigilantes (los barrotes, los charcos y las mesas bajas no).
  opaco: "WC#LRDYQGTVPNlkt",
  // Huella de carbono: a partir de este valor viene la policía ambiental.
  limiteHuella: 100,
  // Música (temas de Radio Micelio en musica/<id>.json, generados con juego_musica.py). Manda lo más concreto:
  // pelea > escena > furgo/bici > mapa > interior.
  musica: {
    mapas: { barrio: "magnosfiera", centro: "magnosfiera", inventrolla: "magnosfiera", nave: "kale", carcel: "jhonny" },
    interior: "kale",
    furgo: "vaquero",
    bici: "vaquero",
    pelea: "mdma",
    escenas: { guardia: "jhonny" },
  },

  // En furgo: por dónde se puede ir y a qué fracción de la velocidad máxima.
  furgo: { ".": 0.45, "F": 0.45, "m": 0.45, "-": 0.6, "=": 1, "|": 1, "+": 1, "A": 0.7 },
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

  policia: { nombre: "Policía ambiental", aspecto: { pelo: "#222", piel: "#e9b58c", camisa: "#2a5b3c", pantalon: "#1f3a28", gorra: "#2a5b3c" } },
  prota: { pelo: "#4fd04a", punta: true, piel: "#f1c79a", camisa: "arcoiris", pantalon: "#2f3f8a" },

  inicio: { mapa: "barrio", x: 26, y: 7, dir: "abajo" },

  // La furgo se mueve libre (no por casillas). x, y en píxeles (centro); ang en radianes (0 = derecha).
  furgoInicio: { mapa: "barrio", x: 152, y: 168, ang: 0 },

  mapas: {
    barrio: {
      nombre: "Badajoz · Barrio",
      exterior: true,
      conejos: 16,
      tinte: "rgba(190,150,60,0.13)",   // el aire contaminado del pitch
      filas: [
        "TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT",
        "T..................................T",
        "T.RRRRRR....F.......#############..T",
        "T.RRRRRR............#############..T",
        "T.RRRRRR............#############..T",
        "T.RRDRRR............#############..T",
        "T...-...............######D######..T",
        "T...-...................S.-........T",
        "T----------------------------------T",
        "X==============+++=================X",
        "X==============+++=================X",
        "X==============+++=================X",
        "T--------------|||-----------------T",
        "TS...........S-|||-...............ST",
        "T.........T...-|||-..............T.T",
        "T..T..........-|||-...---------....T",
        "T........F....-|||-...---------....T",
        "T.............-|||-...----O----....T",
        "T.............-|||-...---------....T",
        "T....T........-|||-...-------S-....T",
        "T..........T..-|||-...---------....T",
        "T.............-|||-.............F..T",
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
      ],
      salidas: [
        { lado: "abajo", desde: 15, hasta: 17, a: "centro" },
        { lado: "derecha", desde: 9, hasta: 11, a: "inventrolla" },
      ],
      cambios: [   // con el contrato se levanta la barrera de InventRolla
        { si: "contrato", x: 35, y: 9, ch: "=" }, { si: "contrato", x: 35, y: 10, ch: "=" }, { si: "contrato", x: 35, y: 11, ch: "=" },
      ],
      carteles: [
        { x: 24, y: 7, texto: "DIPUTACIÓN DE BADAJOZ\nServicio de Informática.\nHorario: hasta que se cuelgue el servidor." },
        { x: 29, y: 19, texto: "Kiosco. Una radio vieja suena muy bajito.\nLa aguja marca el 27… un dial que no existe." },
        { x: 13, y: 13, texto: "↓ Badajoz · Centro\nCruza el puente." },
        { x: 1, y: 13, texto: "← Ciudad Cúpula\nCERRADO: aire no apto sin protección." },
        { x: 34, y: 13, texto: "InventRolla →\nSolo personal con contrato." },
        { x: 4, y: 5, texto: "Casa del tío Pedro.\nEstá cerrada: él está ahí fuera." },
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
          id: "conejo", nombre: "Conejo blanco", x: 10, y: 18, dir: "izquierda", conejo: true, vaga: 3,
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
        "T......-......-|||-.....-.........-....T",
        "T--------------|||---------------------T",
        "T==============+++=====================T",
        "T==============+++=====================T",
        "T==============+++=====================T",
        "T--------------|||---------------------T",
        "T.............-|||-...........-........T",
        "T..T..T..T..S.-|||-...........-........T",
        "T.............-|||-.....######D######..T",
        "T...F.........-|||-.....#############..T",
        "T.....T..F.AAAAAAAAAAA..#############..T",
        "T.T........AAAAAAAAAAA..#############..T",
        "T......F...AAAAAAAAAAA..#############..T",
        "T.........FAAAAAAAAAAA..#############..T",
        "T...T...................#############..T",
        "T.......T...............#############..T",
        "T..F.......T...........................T",
        "T.T..F.................................T",
        "T......................................T",
        "TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT",
      ],
      puertas: [
        { x: 7, y: 8, a: "oficina", ax: 5, ay: 7, dir: "arriba" },
        { x: 24, y: 8, a: "bar", ax: 5, ay: 7, dir: "arriba" },
      ],
      salidas: [
        { lado: "arriba", desde: 15, hasta: 17, a: "barrio" },
      ],
      carteles: [
        { x: 9, y: 9, texto: "OFICINA DE EMPLEO\nHoy: InventRolla busca operario/a de mantenimiento." },
        { x: 26, y: 9, texto: "BAR EL ENCHUFE\nDesayunos desde las 5:30. Café con leche y tostada: lo de siempre." },
        { x: 32, y: 9, texto: "ACADEMIA DE OFICIOS\nCursos de prevención de riesgos laborales." },
        { x: 34, y: 8, texto: "La puerta está cerrada. Una nota: «La profe está fuera»." },
        { x: 30, y: 20, texto: "COMISARÍA DE LA POLICÍA AMBIENTAL\n«Su huella, nuestra preocupación.»" },
        { x: 12, y: 19, texto: "PARQUE\nProhibido aparcar en el césped. (Alguien lo ha hecho igual.)" },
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
        { id: "modulo", x: 28, y: 3, sprite: "modulo", hace: "modulo_h2",
          texto: "El módulo de hidrógeno: una pila de combustible y un depósito.\nPesa, pero cabe en la mochila. Ahora todos sospecharán de ti." },
      ],
      npcs: [
        {
          id: "paco", nombre: "Paco", x: 6, y: 3, dir: "izquierda",
          aspecto: { pelo: "#6a4a2a", piel: "#e9b58c", camisa: "#2f4f8a", pantalon: "#2f3f8a", gorra: "#f3c53b" },
          dialogos: [
            { si: "bici", lineas: ["La bici es tuya. Fuera, pulsa B para montarte. No echa humo, ¡y te baja la huella!"] },
            { escena: "ajedrez", op: { rival: "Paco", nivel: 1 }, gana: "bici",
              alGanar: ["Jaque mate… ¿a mí? Vale, vale. Te dejo mi bici: yo ya voy en patinete.", "Fuera, pulsa B para montarte."],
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
          id: "rufo", nombre: "Guardia Rufo", x: 6, y: 3, dir: "izquierda", escena: "guardia",
          aspecto: { pelo: "#222", piel: "#e9b58c", camisa: "#2a5b3c", pantalon: "#1f3a28", gorra: "#2a5b3c" },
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
            "Límpialos. Ponte delante de cada uno y pulsa A. Y no los pises, que luego dejas huellas fluorescentes.",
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
      personaje: { nombre: "Guardia Rufo", x: 168, y: 52,
        aspecto: { pelo: "#222", piel: "#e9b58c", camisa: "#2a5b3c", pantalon: "#1f3a28", gorra: "#2a5b3c" } },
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
  },

  // ------------------------------------------------------------------ red simulada (terminal)
  // Cada máquina: usuario y archivos. Las rutas son absolutas; un directorio es un objeto, un archivo es texto.
  red: {
    "dip-pc07": {
      usuario: "tocarlos",
      fs: {
        "/home/tocarlos/notas.txt": "Cosas pendientes:\n- Reiniciar el servidor viejo (huele a humo).\n- Preguntar qué es eso de imt-torre que sale en /etc/hosts.\n- No decirle nada al jefe.",
        "/home/tocarlos/.bash_history": "ls\ncat notas.txt\nping imt-torre.musitoxic.net\nssh becario@imt-torre.musitoxic.net\nexit\nrm Descargas/foto_postit.txt\nls Descargas",
        "/home/tocarlos/Descargas/foto_postit.txt": "[Foto de un post-it amarillo]\nimt-torre · usuario: becario · clave: molonidad27",
        "/home/tocarlos/Documentos/convenio.txt": "Convenio colectivo del personal de la Diputación.\nArtículo 27: derecho a la desconexión digital.\n(Nadie ha leído el artículo 27.)",
        "/etc/hosts": "127.0.0.1   localhost\n10.0.0.7    dip-pc07\n10.27.0.1   imt-torre.musitoxic.net   # ¿quién ha puesto esto aquí?",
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
      },
      conectados: [["becario", "pts/0", "desde dip-pc07"], ["sismico", "tty27", "celda"]],
      // write sismico
      chat: {
        sismico: {
          hace: "sismico,tema:hidrogeno,tema:imt",
          lineas: [
            "¿Hola? Esta línea no la usa nadie desde que me encerraron aquí.",
            "¿Desde la Diputación de Badajoz? Vale. Escucha rápido, que me vigilan.",
            "La IMT y InventRolla son uña y carne. La Torre funciona con su hidrógeno.",
            "Si entras en InventRolla y te llevas esa tecnología, la Torre se queda sin voz.",
            "Buscan operarios. Consigue un contrato: en el Centro, la Oficina de Empleo.",
            "Y sintoniza el 27. Ahí nos oímos.",
            "— sismico ha cerrado la conexión —",
          ],
        },
      },
    },
  },
};
