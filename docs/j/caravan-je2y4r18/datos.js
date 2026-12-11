// CAR(A)VAN · datos de la fase de prueba (movimiento por el mapa).
// Cada mapa es una rejilla de caracteres: una fila por línea, todas del mismo ancho. Leyenda en `tiles`.
// {nombre} y {corto} en los diálogos se cambian por el nombre del protagonista.
window.CARAVAN = {
  // El protagonista sale al azar de esta lista (pendiente: la lista definitiva).
  nombres: ["Tocarlos el Niño Rave"],

  tiles: {
    ".": "hierba", "F": "flores", "T": "árbol", "-": "acera", "=": "carretera", "X": "barrera",
    "#": "edificio", "R": "casa arcoíris", "D": "puerta", "S": "cartel", "~": "río", "O": "fuente",
    "W": "pared", "_": "suelo", "P": "escritorio", "E": "salida",
  },
  pasable: ".F-=_",      // a pie
  furgoPasable: "=",     // en furgo, solo carretera

  // Lo que se dice al mirar un tile que no tiene cartel propio.
  textoTile: {
    "T": "Un árbol. Tiene las hojas grises de polvo.",
    "~": "El Guadiana. Huele raro.",
    "#": "Ventanas y más ventanas.",
    "P": "Un ordenador de 2009 con pegatinas de «NO TOCAR».",
    "O": "La fuente está seca. Alguien ha tirado una mascarilla dentro.",
    "W": "Un póster: «La Diputación, contigo». Está torcido.",
  },

  inicio: { mapa: "badajoz", x: 23, y: 6, dir: "abajo" },

  furgo: { mapa: "badajoz", x: 6, y: 8, dir: "derecha" },

  mapas: {
    badajoz: {
      nombre: "Badajoz",
      tinte: "rgba(190,150,60,0.13)",   // el aire contaminado del pitch
      filas: [
        "TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT",
        "T............F..........F......T",
        "T.RRRRR...........############.T",
        "T.RRRRR...........############.T",
        "T.RRDRR...........#####D######.T",
        "T...-................S.-.......T",
        "T...-..................-.......T",
        "T------------------------------T",
        "T==============================X",
        "T------------------------------T",
        "T........-=-...................T",
        "T........-=-.-----------.......T",
        "T..F.....-=-.-----------..F....T",
        "T........-=-.-----O-----.......T",
        "T........-=-.-----------..S....T",
        "T........-=-.-----------.......T",
        "T..T.....-=-...................T",
        "T........-=-...F...............T",
        "T........-=-...................T",
        "T~~~~~~~~~=~~~~~~~~~~~~~~~~~~~~T",
        "T~~~~~~~~~=~~~~~~~~~~~~~~~~~~~~T",
        "T.........=S...TT.....F........T",
        "T.........=....................T",
        "TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT",
      ],
      puertas: [
        { x: 23, y: 4, a: "diputacion", ax: 5, ay: 7, dir: "arriba" },
      ],
      carteles: [
        { x: 21, y: 5, texto: "DIPUTACIÓN DE BADAJOZ\nServicio de Informática.\nHorario: hasta que se cuelgue el servidor." },
        { x: 26, y: 14, texto: "Kiosco. Una radio vieja suena muy bajito.\nLa aguja marca el 27… un dial que no existe." },
        { x: 11, y: 21, texto: "Hacia la Ciudad Cúpula.\nCERRADO: aire no apto sin protección." },
        { x: 31, y: 8, texto: "Carretera a InventRolla.\nLa barrera está bajada. (Próximamente)" },
        { x: 4, y: 4, texto: "Casa del tío Pedro.\nEstá cerrada: él está ahí fuera." },
      ],
      npcs: [
        {
          id: "tio-pedro", nombre: "Tío Pedro", x: 5, y: 6, dir: "abajo",
          aspecto: { pelo: "#d9792b", largo: true, piel: "#f1c79a", camisa: "arcoiris", pantalon: "#3b4a8c", cinta: "#2d5bd3", parche: true },
          dialogos: [
            { si: "!llaves", hace: "llaves", lineas: [
              "¿Eres tú, {corto}? Te oigo pero no te veo.",
              "Ya era tuerto… y me he quedado ciego.",
              "Así no puedo seguir viajando con la furgo.",
              "Tendrás que heredarla tú. Toma las llaves.",
              "Está aparcada en la carretera. Cuídala… y escucha su radio.",
            ] },
            { lineas: ["Dicen que por ahí hay un sitio que el ser humano no ha estropeado.", "Ve a buscarlo, {corto}."] },
          ],
        },
        {
          id: "paseante", nombre: "Paseante", x: 16, y: 12, dir: "izquierda",
          aspecto: { pelo: "#3a2a1a", piel: "#c98e62", camisa: "#8e3b46", pantalon: "#2e2e36", gorra: "#e0b030" },
          dialogos: [{ lineas: [
            "Dicen que en InventRolla fabrican hidrógeno…",
            "…y que a quien pillan dentro lo ponen a limpiar residuos.",
          ] }],
        },
        {
          id: "conejo", nombre: "Conejo blanco", x: 20, y: 16, dir: "izquierda", conejo: true, vaga: 3,
          dialogos: [{ lineas: ["El conejo te mira, mueve la nariz y sigue a lo suyo."] }],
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
        { x: 5, y: 8, a: "badajoz", ax: 23, ay: 5, dir: "abajo" },
      ],
      carteles: [
        { x: 2, y: 2, texto: "Tu puesto.\nEl ordenador quiere actualizarse. Otra vez." },
      ],
      npcs: [
        {
          id: "companera", nombre: "Compañera", x: 9, y: 3, dir: "izquierda",
          aspecto: { pelo: "#5a3320", largo: true, piel: "#e9b58c", camisa: "#3c78b4", pantalon: "#2e2e36" },
          dialogos: [{ lineas: [
            "¿Ya te vas? Son las 14:59.",
            "Por cierto, el servidor huele a humo otra vez. Tú sabrás.",
          ] }],
        },
      ],
    },
  },
};
