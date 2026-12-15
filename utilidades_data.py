"""Utilidades de Radio Micelio.

Perspectiva 3D recoge las vistas con las que se define un volumen en el
modelado industrial: las ortográficas (alzado, perfil, planta y zaga) y las
de volumen (isométrica y perspectiva cónica). El vocabulario vale para
cualquier sólido; el ejemplo visible es un coche porque en esas cuatro
vistas se distingue de un vistazo.

Las páginas y el JSON-LD salen de estas listas. Un id que no exista es un
error de generación, no un enlace roto en producción.
"""

from entities import SITE_URL, abs_url

SCHEME_ID = f"{SITE_URL}/id/utilidad/perspectiva-3d#esquema"
TOOL_ID = f"{SITE_URL}/id/utilidad/perspectiva-3d"
TOOL_PATH = "/utilidades/perspectiva-3d/"
ONTOLOGY_PATH = "/utilidades/perspectiva-3d/ontologia/"

# Vistas del lateral, en el orden en que se apilan. El ancla es el id del
# recuadro en la utilidad.
SIDE_VIEWS = ("alzado", "planta", "perfil", "zaga")  # en la columna, la planta justo debajo del alzado (diédrico europeo)


def term_id(slug):
    return f"{SITE_URL}/id/utilidad/perspectiva-3d/{slug}"


def term_path(slug):
    return f"{TOOL_PATH}{slug}/"


TERMS = [
    {
        "id": "vistas-ortograficas",
        "label": "Vistas ortográficas",
        "en": "Orthographic views",
        "also": ["Proyección ortogonal", "Vistas diédricas"],
        "definition": (
            "Proyecciones paralelas sobre los planos del triedro. Cada una conserva "
            "las medidas del plano que mira y no tiene punto de fuga. Cruzadas, "
            "fijan el volumen: lo que cambia en una vista tiene que seguir midiendo "
            "lo mismo en las otras."
        ),
        "props": (
            ("Proyección", "Paralela, sin punto de fuga"),
            ("Planos", "Frontal, de perfil y horizontal"),
            ("Para qué sirve", "Medir y construir el sólido"),
        ),
        "related": ["blueprint", "vistas-tridimensionales", "cubo"],
    },
    {
        "id": "alzado",
        "label": "Alzado",
        "en": "Front view",
        "also": ["Vista frontal"],
        "definition": (
            "Vista ortográfica desde delante. Fija el ancho y el alto: en un "
            "vehículo, los faros, la parrilla y el parabrisas. No muestra la longitud."
        ),
        "props": (
            ("Proyección", "Ortográfica"),
            ("Qué fija", "Ancho y alto"),
            ("Qué no muestra", "La longitud"),
            ("Desde", "Delante del volumen, mirando hacia atrás"),
        ),
        "broader": "vistas-ortograficas",
        "related": ["zaga", "perfil", "blueprint", "ejes"],
        "anchor": "alzado",
        "caption": "ancho × alto",
    },
    {
        "id": "perfil",
        "label": "Perfil",
        "en": "Side view",
        "also": ["Vista lateral", "Alzado lateral"],
        "definition": (
            "Vista ortográfica desde la izquierda de quien mira el alzado; en el plano va a "
            "la derecha del alzado, como en el sistema diédrico europeo. En un vehículo que da "
            "el morro al alzado, es su costado derecho. Fija la longitud y el alto: la línea de "
            "techo, la batalla y los voladizos. No muestra el ancho."
        ),
        "props": (
            ("Proyección", "Ortográfica"),
            ("Qué fija", "Longitud y alto"),
            ("Qué no muestra", "El ancho"),
            ("Desde", "La izquierda de quien mira el alzado"),
        ),
        "broader": "vistas-ortograficas",
        "related": ["planta", "alzado", "blueprint", "ejes"],
        "anchor": "perfil",
        "caption": "largo × alto",
    },
    {
        "id": "planta",
        "label": "Planta",
        "en": "Top view",
        "also": ["Vista superior", "Planta superior"],
        "definition": (
            "Vista ortográfica desde arriba. Va debajo del alzado y alineada con él: el "
            "ancho en horizontal y el lado del alzado abajo. Fija la longitud y el ancho: la "
            "conicidad del morro, la vía y la caída del techo. No muestra el alto."
        ),
        "props": (
            ("Proyección", "Ortográfica"),
            ("Qué fija", "Longitud y ancho"),
            ("Qué no muestra", "El alto"),
            ("Desde", "Encima del volumen"),
        ),
        "broader": "vistas-ortograficas",
        "related": ["perfil", "blueprint", "ejes"],
        "anchor": "planta",
        "caption": "ancho × largo",
    },
    {
        "id": "zaga",
        "label": "Zaga",
        "en": "Rear view",
        "also": ["Vista posterior", "Alzado posterior"],
        "definition": (
            "Vista ortográfica desde atrás. Repite el ancho y el alto desde el otro "
            "extremo: el cierre del volumen y, en un vehículo, el maletero, los "
            "pilotos y el difusor."
        ),
        "props": (
            ("Proyección", "Ortográfica"),
            ("Qué fija", "Ancho y alto, vistos desde atrás"),
            ("Qué no muestra", "La longitud"),
            ("Desde", "Detrás del volumen, mirando hacia delante"),
        ),
        "broader": "vistas-ortograficas",
        "related": ["alzado", "blueprint", "ejes"],
        "anchor": "zaga",
        "caption": "ancho × alto",
    },
    {
        "id": "vistas-tridimensionales",
        "label": "Vistas de volumen",
        "en": "3D views",
        "also": ["Proyección tridimensional"],
        "definition": (
            "Las vistas que enseñan el sólido ya cruzado en los tres ejes. La "
            "isométrica lo hace sin punto de fuga; la perspectiva cónica, con el "
            "recorte de una cámara o del ojo."
        ),
        "props": (
            ("Depende de", "Las vistas ortográficas, que fijan las medidas"),
            ("Sirve para", "Juzgar el volumen, no para acotar un plano"),
        ),
        "related": ["vistas-ortograficas", "blueprint"],
    },
    {
        "id": "vista-isometrica",
        "label": "Vista isométrica",
        "en": "Isometric view",
        "also": ["Vista axonométrica"],
        "definition": (
            "Proyección en la que los tres ejes se ven con la misma escala. "
            "Muestra el volumen sin la deformación del punto de fuga, así que "
            "sirve para reconocer piezas y comprobar que las vistas no se contradicen."
        ),
        "props": (
            ("Proyección", "Axonométrica, escala igual en los tres ejes"),
            ("Punto de fuga", "No tiene"),
            ("Sirve para", "Ver el sólido entero sin perder la relación entre medidas"),
        ),
        "broader": "vistas-tridimensionales",
        "related": ["perspectiva-conica", "blueprint"],
        "anchor": "isometrica",
    },
    {
        "id": "perspectiva-conica",
        "label": "Perspectiva cónica",
        "en": "Perspective view",
        "also": ["Perspectiva"],
        "definition": (
            "Proyección con punto de fuga. Lo que está más lejos se ve más pequeño, "
            "como en una cámara o en el ojo. Es la vista con la que se juzgan las "
            "proporciones percibidas, no las cotas del plano."
        ),
        "props": (
            ("Proyección", "Cónica, con punto de fuga"),
            ("Sirve para", "Juzgar proporción y superficie tal como se perciben"),
            ("No sustituye a", "Las vistas ortográficas, que son las que miden"),
        ),
        "broader": "vistas-tridimensionales",
        "related": ["vista-isometrica", "blueprint"],
        "anchor": "perspectiva-conica",
    },
    {
        "id": "blueprint",
        "label": "Blueprint",
        "en": "Reference box",
        "also": ["Caja de referencia", "Planos de fondo"],
        "definition": (
            "Las vistas ortográficas colocadas como planos perpendiculares entre sí. "
            "Al ajustar el sólido en una, el cambio se lee en las demás y en la "
            "vista de volumen. Así el modelo mantiene las proporciones desde "
            "cualquier ángulo."
        ),
        "props": (
            ("Reúne", "Alzado, perfil, planta y zaga"),
            ("Se comprueba en", "La isométrica y la perspectiva cónica"),
            ("No es", "Un plano de taller homologado para fabricar"),
        ),
        "related": ["vistas-ortograficas", "vistas-tridimensionales", "alzado", "perfil", "planta", "zaga", "cubo"],
    },
    {
        "id": "ejes",
        "grupo": "solido",
        "label": "Ejes",
        "en": "Axes",
        "also": ["Triedro", "Ejes del cubo"],
        "definition": (
            "Triedro del cubo. X es la longitud, con el morro hacia el positivo. "
            "Y es la izquierda. Z es el alto. El alzado mira Y y Z, el perfil mira "
            "X y Z, y la planta mira X e Y."
        ),
        "props": (
            ("X", "Longitud, morro hacia +X"),
            ("Y", "Izquierda hacia +Y"),
            ("Z", "Alto hacia +Z"),
        ),
        "broader": "cubo",
        "related": ["alzado", "perfil", "planta", "zaga"],
    },
    {
        "id": "cubo",
        "grupo": "solido",
        "label": "Cubo",
        "en": "Cube",
        "also": ["Sólido de partida", "Metro cúbico"],
        "definition": (
            "Sólido de partida de la utilidad. Mide un metro cúbico, está centrado "
            "en el origen y tiene los vértices en ±0,5: ocho esquinas, doce aristas "
            "y seis caras de cuatro esquinas. Alargar una arista mueve sus dos "
            "extremos a lo largo de esa arista y deja el punto medio quieto; los "
            "índices no cambian."
        ),
        "props": (
            ("Medida", "1 m³, centrado"),
            ("Vértices", "8, en ±0,5"),
            ("Aristas", "12"),
            ("Caras", "6, de cuatro esquinas"),
        ),
        "related": ["vistas-ortograficas"],
    },
    {
        "id": "vertice",
        "grupo": "solido",
        "label": "Vértice",
        "en": "Vertex",
        "also": ["Esquina", "Punto estructural"],
        "definition": (
            "Esquina del cubo. Hay ocho, y son los únicos puntos estructurales: "
            "cada cara usa cuatro, y la grilla se tiende entre ellos."
        ),
        "props": (
            ("Cuántos", "8"),
            ("Papel", "Punto estructural de la cara y de la grilla"),
        ),
        "broader": "cubo",
        "related": ["arista", "grilla"],
    },
    {
        "id": "arista",
        "grupo": "solido",
        "label": "Arista",
        "en": "Edge",
        "also": ["Lado del cubo"],
        "definition": (
            "Segmento que une dos vértices del cubo. Hay doce. Se arrastra en las "
            "vistas o se escribe su medida en metros. La medida nueva conserva la "
            "dirección y el punto medio."
        ),
        "props": (
            ("Cuántas", "12"),
            ("Une", "Dos vértices"),
            ("Al cambiar la medida", "Conserva dirección y punto medio"),
        ),
        "broader": "cubo",
        "related": ["vertice"],
    },
    {
        "id": "arista-de-pliegue",
        "grupo": "solido",
        "label": "Arista de pliegue",
        "en": "Fold edge",
        "also": ["Diagonal de la cara", "Arista inventada"],
        "definition": (
            "Diagonal que el dibujo inventa cuando una cara deja de ser plana: "
            "va de la primera esquina de esa cara a la tercera, y parte la cara "
            "en dos triángulos para poder pintarla. La grilla no la sigue. Cruza "
            "esa diagonal y sigue uniendo las cuatro esquinas."
        ),
        "props": (
            ("Une", "La primera esquina de la cara con la tercera"),
            ("Para qué se inventa", "Pintar la cara doblada con dos triángulos"),
            ("La grilla", "No la usa"),
        ),
        "broader": "arista",
        "related": ["grilla", "vertice"],
    },
    {
        "id": "grilla",
        "grupo": "solido",
        "label": "Grilla",
        "en": "Grid",
        "also": ["Retícula", "Cuadrícula"],
        "definition": (
            "Retícula tendida entre las cuatro esquinas de cada cara. El paso es "
            "fijo según la unidad: un kilómetro, un metro, diez centímetros o un "
            "milímetro. De cada par de lados opuestos manda el más largo. No "
            "recorre la arista de pliegue."
        ),
        "props": (
            ("Se tiende entre", "Las cuatro esquinas de la cara"),
            ("Paso", "1 km, 1 m, 10 cm o 1 mm"),
            ("Quién manda el número de líneas", "El lado largo de cada par opuesto"),
            ("Arista de pliegue", "No la sigue"),
        ),
        "broader": "cubo",
        "related": ["vertice", "arista-de-pliegue", "arista"],
    },
]

FAQ = [
    {
        "q": "¿Qué vistas definen el volumen de un sólido?",
        "a": (
            "El ancho, el alto y la longitud quedan fijados por las vistas "
            "ortográficas: alzado, perfil, planta y zaga. La isométrica y la "
            "perspectiva cónica enseñan ese mismo volumen ya cruzado, una sin "
            "punto de fuga y la otra como lo vería una cámara."
        ),
    },
    {
        "q": "¿Qué muestra el alzado?",
        "a": (
            "El alzado es la vista de frente. Muestra el ancho y el alto, y no "
            "la longitud. En un vehículo sirve para colocar faros, parrilla y "
            "parabrisas."
        ),
    },
    {
        "q": "¿Qué muestra el perfil?",
        "a": (
            "El perfil es el costado, aquí el izquierdo. Muestra la longitud y "
            "el alto: la línea de techo, la batalla entre ejes y los voladizos. "
            "No muestra el ancho."
        ),
    },
    {
        "q": "¿Qué muestra la planta?",
        "a": (
            "La planta es la vista desde arriba. Muestra la longitud y el ancho: "
            "la conicidad del morro, la vía y la caída del techo. No muestra el alto."
        ),
    },
    {
        "q": "¿En qué se diferencian la isométrica y la perspectiva cónica?",
        "a": (
            "En la isométrica los tres ejes tienen la misma escala y no hay punto "
            "de fuga. En la perspectiva cónica lo lejano se reduce, como en el ojo "
            "o en una cámara. La primera comprueba el volumen; la segunda, la "
            "proporción percibida."
        ),
    },
    {
        "q": "¿Qué es un blueprint en el modelado 3D?",
        "a": (
            "Es la caja de referencia: alzado, perfil, planta y zaga puestos como "
            "planos perpendiculares. Lo que se ajusta en una vista se lee en las "
            "otras y en la vista de volumen. No es un plano de fabricación homologado."
        ),
    },
    {
        "q": "¿De qué está hecho el cubo de partida?",
        "a": (
            "El cubo de partida mide un metro cúbico y está centrado en el origen: "
            "ocho vértices en ±0,5, doce aristas y seis caras de cuatro esquinas. "
            "Cambiar la medida de una arista mueve sus dos extremos y no cambia "
            "qué vértices están unidos."
        ),
    },
    {
        "q": "¿Qué es la arista de pliegue?",
        "a": (
            "La arista de pliegue es una diagonal que el dibujo inventa cuando una "
            "cara deja de ser plana, desde su primera esquina hasta la tercera, "
            "para poder pintarla con dos triángulos. La grilla no la usa: tiende "
            "la retícula entre las cuatro esquinas."
        ),
    },
    {
        "q": "¿Cómo se apoya la grilla en el cubo?",
        "a": (
            "La grilla se tiende entre las cuatro esquinas de cada cara. El paso "
            "es una regla fija —un metro, diez centímetros, un milímetro o un "
            "kilómetro— y, de cada par de lados opuestos, manda el más largo. "
            "No recorre la arista de pliegue."
        ),
    },
    {
        "q": "¿Qué fijan los ejes del cubo?",
        "a": (
            "El eje X es la longitud, con el morro hacia el positivo. El eje Y es "
            "la izquierda. El eje Z es el alto. El alzado mira el ancho y el alto; "
            "el perfil, la longitud y el alto; la planta, la longitud y el ancho."
        ),
    },
]


def terms_by_id():
    found = {term["id"]: term for term in TERMS}
    if len(found) != len(TERMS):
        raise ValueError("Hay ids repetidos en las vistas de Perspectiva 3D")
    for term in TERMS:
        broader = term.get("broader")
        if broader and broader not in found:
            raise ValueError(f"{term['id']} apunta a un padre que no existe: {broader}")
        for rel in term.get("related", ()):
            if rel not in found:
                raise ValueError(f"{term['id']} apunta a una vista que no existe: {rel}")
            if rel == term["id"]:
                raise ValueError(f"{term['id']} no puede relacionarse consigo misma")
    return found


def children_of(slug):
    return [term for term in TERMS if term.get("broader") == slug]


def tool_href(term):
    anchor = term.get("anchor")
    return TOOL_PATH + (f"#{anchor}" if anchor else "")


def cache_urls():
    """Rutas que la utilidad guarda en la caché del navegador."""
    pages = ["/utilidades/", TOOL_PATH, ONTOLOGY_PATH, ONTOLOGY_PATH + "ontology.jsonld"]
    pages += [term_path(term["id"]) for term in TERMS]
    assets = [
        "/assets/perspectiva-3d.js",
        "/assets/style.css",
        "/assets/app.js",
        "/assets/persistence.js",
    ]
    return [abs_url(path).replace(SITE_URL, "") for path in pages] + assets
