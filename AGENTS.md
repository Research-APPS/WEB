# Instrucciones para agentes (IA que programa en este repositorio)

Radio Micelio tiene dos entornos que comparten herramientas:

- **rm_web** (este repositorio): sitio estático en GitHub Pages. No ejecuta Python en el servidor: `build_site.py`
  genera `docs/` en local y se publica tal cual.
- **rm_prod** (`../../teatro-comic/comic-stage`): estudio local en Django. Ahí sí corre Python.

## Perspectiva 3D: una sola fuente, aquí

La utilidad **Perspectiva 3D** (`/utilidades/perspectiva-3d/`) se desarrolla solo en este repositorio. Rm_prod la
muestra copiando la página ya generada; no tiene una versión propia.

| Qué | Dónde está el original |
|---|---|
| Comportamiento en el navegador | `assets_src/perspectiva-3d.js` |
| Estilos | `assets_src/utilidades.css` (entra en `docs/assets/style.css`) |
| Ontología: términos, definiciones, preguntas | `utilidades_data.py` → `docs/utilidades/perspectiva-3d/ontologia/ontology.jsonld` |
| Estudio del cubo y la grilla | `content/perspectiva-3d/cubo-grilla.json` → `docs/utilidades/perspectiva-3d/cubo-grilla.json` |
| Marcado de la página | `utilidades_pages.py` |

Al cambiar cualquiera de ellos:

1. Haz el cambio aquí, nunca en la copia de rm_prod (`stage/static/stage/utilidades/`, `stage/utilidades_web/`).
2. `python3 build_site.py` y `python3 -m unittest discover -s tests`.
3. En rm_prod: `python manage.py traer_utilidades` (copia la página, el JS, la hoja de estilo, la ontología y el estudio
   del cubo). `manage.py check` avisa (stage.W004) mientras la copia de rm_prod esté desfasada respecto a `docs/`.
4. Si cambias los vértices, las aristas o las caras del cubo en el JS, actualiza también `cubo-grilla.json`:
   rm_prod comprueba que coinciden (stage.W005).

La ontología usa los identificadores `https://www.radiomicelio.es/id/utilidad/perspectiva-3d/<término>`. No se
renombran: rm_prod y los buscadores los citan. Un término nuevo se añade en `utilidades_data.py`.

Lo que solo tenga sentido con Python (calcular, guardar, exportar desde el servidor) va en rm_prod
(`stage/perspective3d.py`), leyendo la ontología copiada; si necesita un cambio en el navegador, ese cambio se hace
primero aquí.

## Otras reglas

- Autoría pública: **Sísmico**. Nunca el nombre civil, ni DNI, teléfono o códigos CSV de certificados.
- `content/comic/` y `assets_src/comic/` los escribe rm_prod (Volcar a WEB); no se editan a mano.


<!-- airam-atlas-dominios -->

# Flag AIRAM ATLAS — dominios sin asignar

Decisión del usuario el 2026-12-14: la asignación de dominios se hace al entrar en el proyecto, y la propone el agente. No está hecha.

Al empezar a trabajar en esta carpeta, propone al usuario qué dominios de los 26 alimenta, usa o valida el proyecto en curso. No los des por asignados y no edites el atlas hasta que lo confirme.

Proyectos en esta carpeta:

- Radio Micelio: Universo narrativo, divulgación, cultura y experimentación
- Inventrolla / INABA / WTF: Tecnología, sociedad, medioambiente y simulación
  - **Asignados el 2026-12-16** (confirmado por el usuario): d24 Geografía, d17 Automoción y movilidad, d05 Ecología, d18 Energía, d25 Sociedad/economía/política, d21 Literatura y narrativa, d13 Informática. Radio Micelio sigue pendiente.

Esas frases dicen qué aporta cada uno según el texto de origen. No son la lista de dominios.

Atlas: `/Users/ivansimo/Documents/AIRAM_STUDIO/ontology/atlas/atlas.json` (`proyectos_fuente`).
