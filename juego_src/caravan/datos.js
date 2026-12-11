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
    "N": "tablón",
  },
  pasable: ".Fm-=|+A_",          // a pie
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
  },

  inicio: { mapa: "barrio", x: 26, y: 7, dir: "abajo" },

  // La furgo se mueve libre (no por casillas). x, y en píxeles (centro); ang en radianes (0 = derecha).
  furgoInicio: { mapa: "barrio", x: 152, y: 168, ang: 0 },

  mapas: {
    barrio: {
      nombre: "Badajoz · Barrio",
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
        { lado: "derecha", desde: 9, hasta: 11, texto: "InventRolla: la infiltración llega en la próxima fase." },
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
        { x: 30, y: 20, texto: "Portal 2. Nadie abre. Huele a cocido." },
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
          ] }],
        },
        {
          id: "skater", nombre: "Chaval", x: 13, y: 26, dir: "derecha", vaga: 3,
          aspecto: { pelo: "#c0392b", piel: "#c98e62", camisa: "#f3c53b", pantalon: "#2e2e36", gorra: "#2d5bd3" },
          dialogos: [{ lineas: ["¿Esa furgo arcoíris es tuya? Qué antigua. Me encanta."] }],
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
          ] }],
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
          hace: "sismico",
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
