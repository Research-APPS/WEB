"""Informática de AIRAM: el vocabulario del terminal, los archivos y la red.

Es lo que explica el «informático de AIRAM» cuando un juego de Radio Micelio abre un terminal. Cada término tiene un
id estable (`https://www.radiomicelio.es/id/informatica/<id>`), definición, término general (`broader`, skos:broader)
y relacionados (skos:related). Así lo puede importar AIRAM como un prisma más de conocimiento (Nodo = término,
padre = broader, Relación = related).

Los comandos llevan además `uso`: un ejemplo que funciona en el terminal del juego.
"""

from entities import SITE_URL

SCHEME_ID = f"{SITE_URL}/id/informatica#esquema"
PAGE_PATH = "/tecnologia/informatica/"


def term_id(slug):
    return f"{SITE_URL}/id/informatica/{slug}"


GROUPS = (
    ("sistema", "El sistema"),
    ("archivos", "Archivos"),
    ("cuentas", "Cuentas"),
    ("red", "Red"),
    ("comandos", "Comandos"),
)

TERMS = [
    # ------------------------------------------------------------ el sistema
    {
        "id": "sistema-operativo", "group": "sistema", "label": "Sistema operativo", "en": "Operating system",
        "definition": "Programa que gestiona el hardware del ordenador y reparte sus recursos (procesador, memoria, "
                      "archivos, red) entre los demás programas.",
        "related": ["linux", "sistema-de-archivos"],
    },
    {
        "id": "linux", "group": "sistema", "label": "Linux", "en": "Linux", "broader": "sistema-operativo",
        "definition": "Núcleo (kernel) de sistema operativo libre que Linus Torvalds publicó en 1991. Junto a las "
                      "herramientas GNU forma las distribuciones que funcionan en servidores, móviles Android y "
                      "ordenadores personales.",
        "related": ["shell"],
    },
    {
        "id": "terminal", "group": "sistema", "label": "Terminal", "en": "Terminal", "also": ["Consola"],
        "definition": "Ventana de texto en la que escribes órdenes y lees sus respuestas. Hoy es un programa que imita "
                      "a los terminales físicos (teclado y pantalla) que se conectaban a los ordenadores de antes.",
        "related": ["shell", "prompt"],
    },
    {
        "id": "shell", "group": "sistema", "label": "Intérprete de órdenes", "en": "Shell", "also": ["Shell"],
        "definition": "Programa que lee lo que escribes en el terminal, lo interpreta y lanza los programas que "
                      "correspondan. En Linux el más habitual es Bash.",
        "related": ["terminal", "comando"],
    },
    {
        "id": "autocompletado", "group": "sistema", "label": "Autocompletado", "en": "Tab completion",
        "also": ["Tabulador"], "broader": "shell",
        "definition": "Al pulsar la tecla Tab, la shell termina de escribir la orden o el nombre del archivo. Si hay "
                      "varias opciones las enseña, y al volver a pulsar Tab se pasa de una a otra.",
        "uso": "cat no⇥", "related": ["terminal", "ruta"],
    },
    {
        "id": "prompt", "group": "sistema", "label": "Indicador", "en": "Prompt", "also": ["Prompt"], "broader": "shell",
        "definition": "Texto que la shell enseña cuando espera una orden. Suele decir el usuario, la máquina y el "
                      "directorio actual: usuario@máquina:~$.",
        "related": ["usuario", "host"],
    },
    {
        "id": "comando", "group": "sistema", "label": "Comando", "en": "Command", "also": ["Orden"], "broader": "shell",
        "definition": "Orden que se escribe en la shell: el nombre de un programa seguido de opciones y argumentos, "
                      "separados por espacios. Por ejemplo, ls -a /home.",
        "related": ["man"],
    },
    # ------------------------------------------------------------ archivos
    {
        "id": "sistema-de-archivos", "group": "archivos", "label": "Sistema de archivos", "en": "File system",
        "broader": "sistema-operativo",
        "definition": "Forma en que el sistema operativo organiza los datos en archivos y directorios. En Linux todo "
                      "cuelga de un único directorio raíz, que se escribe /.",
        "related": ["ruta"],
    },
    {
        "id": "directorio", "group": "archivos", "label": "Directorio", "en": "Directory", "also": ["Carpeta"],
        "broader": "sistema-de-archivos",
        "definition": "Carpeta: un archivo especial que contiene otros archivos y directorios.",
        "related": ["ls", "cd"],
    },
    {
        "id": "ruta", "group": "archivos", "label": "Ruta", "en": "Path", "broader": "sistema-de-archivos",
        "definition": "Dirección de un archivo dentro del sistema de archivos. Es absoluta si empieza en la raíz "
                      "(/etc/hosts) y relativa si parte del directorio actual (notas.txt). ~ es tu directorio "
                      "personal y .. el directorio de arriba.",
        "related": ["cd", "pwd"],
    },
    {
        "id": "archivo-oculto", "group": "archivos", "label": "Archivo oculto", "en": "Hidden file", "also": ["Dotfile"],
        "broader": "sistema-de-archivos",
        "definition": "En Linux, archivo cuyo nombre empieza por un punto, como .bash_history. ls no lo enseña salvo "
                      "que se lo pidas con la opción -a.",
        "related": ["ls", "history"],
    },
    {
        "id": "ejecutable", "group": "archivos", "label": "Ejecutable", "en": "Executable", "also": ["Programa", "Binario"],
        "broader": "sistema-de-archivos",
        "definition": "Archivo que el sistema puede ejecutar como un programa porque tiene permiso de ejecución. Si "
                      "está en el directorio actual se lanza con ./ delante del nombre: el punto es «aquí».",
        "uso": "./programa", "related": ["permisos", "ruta"],
    },
    {
        "id": "permisos", "group": "archivos", "label": "Permisos", "en": "File permissions", "also": ["rwx"],
        "broader": "sistema-de-archivos",
        "definition": "Quién puede leer (r), escribir (w) o ejecutar (x) un archivo: su dueño, su grupo y el resto. "
                      "ls -l los enseña al principio de cada línea, como -rwxr-xr-x.",
        "uso": "ls -l", "related": ["ejecutable", "usuario", "ls"],
    },
    # ------------------------------------------------------------ cuentas
    {
        "id": "usuario", "group": "cuentas", "label": "Usuario", "en": "User account", "also": ["Cuenta"],
        "definition": "Cuenta con la que una persona o un programa usa el sistema. Cada usuario tiene su directorio "
                      "personal y sus permisos.",
        "related": ["contrasena", "whoami"],
    },
    {
        "id": "root", "group": "cuentas", "label": "Superusuario", "en": "Root", "also": ["root"], "broader": "usuario",
        "definition": "Usuario con todos los permisos en un sistema Linux. Otros usuarios autorizados pueden ejecutar "
                      "órdenes como root con sudo.",
        "related": ["sudo"],
    },
    {
        "id": "contrasena", "group": "cuentas", "label": "Contraseña", "en": "Password",
        "definition": "Secreto que demuestra que una cuenta es tuya. Al escribirla en un terminal no aparece nada en "
                      "pantalla, ni siquiera asteriscos: es normal.",
        "related": ["usuario", "ssh"],
    },
    # ------------------------------------------------------------ red
    {
        "id": "red", "group": "red", "label": "Red", "en": "Network",
        "definition": "Ordenadores conectados que intercambian datos. Cada máquina tiene una dirección IP y puede tener "
                      "además un nombre.",
        "related": ["host", "servidor"],
    },
    {
        "id": "host", "group": "red", "label": "Máquina", "en": "Host", "also": ["Host"], "broader": "red",
        "definition": "Cualquier ordenador conectado a una red, con su dirección IP y a veces un nombre, como "
                      "imt-torre.musitoxic.net. El archivo /etc/hosts traduce nombres a direcciones a mano.",
        "related": ["ping", "ssh"],
    },
    {
        "id": "servidor", "group": "red", "label": "Servidor", "en": "Server", "broader": "red",
        "definition": "Ordenador o programa que da un servicio a otros (páginas web, correo, archivos, acceso remoto) y "
                      "espera sus peticiones.",
        "related": ["ssh"],
    },
    {
        "id": "ssh", "group": "red", "label": "SSH", "en": "Secure Shell", "also": ["Shell segura"], "broader": "red",
        "definition": "Protocolo para abrir una shell en otra máquina a través de la red, con la conexión cifrada. Se "
                      "escribe ssh usuario@máquina y después la contraseña de esa cuenta.",
        "uso": "ssh usuario@máquina",
        "related": ["shell", "contrasena", "exit"],
    },
    {
        "id": "ping", "group": "red", "label": "ping", "en": "ping", "broader": "red",
        "definition": "Envía paquetes pequeños a una máquina y mide si contesta y cuánto tarda. Sirve para saber si "
                      "está viva en la red.",
        "uso": "ping máquina",
        "related": ["host"],
    },
    # ------------------------------------------------------------ comandos
    {
        "id": "ls", "group": "comandos", "label": "ls", "en": "list", "broader": "comando",
        "definition": "Lista el contenido de un directorio. Con -a enseña también los archivos ocultos.",
        "uso": "ls -a", "related": ["directorio", "archivo-oculto", "permisos"],
    },
    {
        "id": "cd", "group": "comandos", "label": "cd", "en": "change directory", "broader": "comando",
        "definition": "Cambia el directorio actual. cd .. sube un nivel y cd sin nada vuelve a tu directorio personal.",
        "uso": "cd Documentos", "related": ["ruta"],
    },
    {
        "id": "pwd", "group": "comandos", "label": "pwd", "en": "print working directory", "broader": "comando",
        "definition": "Enseña la ruta del directorio en el que estás.",
        "uso": "pwd", "related": ["ruta"],
    },
    {
        "id": "cat", "group": "comandos", "label": "cat", "en": "concatenate", "broader": "comando",
        "definition": "Enseña el contenido de un archivo de texto. Su nombre viene de concatenar: también une varios.",
        "uso": "cat notas.txt",
    },
    {
        "id": "whoami", "group": "comandos", "label": "whoami", "en": "who am I", "broader": "comando",
        "definition": "Dice con qué usuario estás conectado.",
        "uso": "whoami", "related": ["usuario"],
    },
    {
        "id": "history", "group": "comandos", "label": "history", "en": "history", "broader": "comando",
        "definition": "Enseña las últimas órdenes escritas. Bash las guarda en el archivo oculto ~/.bash_history.",
        "uso": "history", "related": ["archivo-oculto"],
    },
    {
        "id": "who", "group": "comandos", "label": "who", "en": "who", "broader": "comando",
        "definition": "Lista los usuarios conectados a la máquina y el terminal de cada uno.",
        "uso": "who", "related": ["write"],
    },
    {
        "id": "write", "group": "comandos", "label": "write", "en": "write", "also": ["talk"], "broader": "comando",
        "definition": "Manda un mensaje al terminal de otro usuario conectado a la misma máquina. talk hace lo mismo "
                      "en forma de conversación.",
        "uso": "write usuario", "related": ["who"],
    },
    {
        "id": "man", "group": "comandos", "label": "man", "en": "manual", "broader": "comando",
        "definition": "Abre el manual de un comando.",
        "uso": "man ls", "related": ["comando"],
    },
    {
        "id": "clear", "group": "comandos", "label": "clear", "en": "clear", "broader": "comando",
        "definition": "Limpia la pantalla del terminal.",
        "uso": "clear",
    },
    {
        "id": "exit", "group": "comandos", "label": "exit", "en": "exit", "broader": "comando",
        "definition": "Cierra la shell. Si estabas conectado por SSH, vuelves a tu máquina.",
        "uso": "exit", "related": ["ssh"],
    },
    {
        "id": "sudo", "group": "comandos", "label": "sudo", "en": "superuser do", "broader": "comando",
        "definition": "Ejecuta una orden como superusuario, si tu usuario tiene permiso para ello en /etc/sudoers.",
        "uso": "sudo orden", "related": ["root"],
    },
]


def terms_by_id():
    return {t["id"]: t for t in TERMS}
