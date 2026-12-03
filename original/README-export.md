# Constructor Express de Micro-Innovación

Exportado del artifact de Claude "Constructor Express de Micro-Innovación (Copy)" (3 dic 2026).

## Contenido

- `project/Main.dc.html` — toda la app: HTML, CSS y lógica (clase `Component` en el `<script type="text/x-dc">` al final).
- `project/canvas.json` — metadatos del lienzo del artifact (título, tamaño 1280×1900).

## Notas para Claude Code

El archivo está escrito para el runtime de los artifacts de tipo Design de Claude, **no es HTML estándar**. No abre tal cual en un navegador. Lo propio del formato:

- `<x-dc>` envuelve la vista; `<helmet>` contiene lo que va en el `<head>` (fuentes de Google y el `<style>`).
- `{{nombre}}` son bindings a lo que devuelve `renderVals()` (texto, clases, atributos y handlers como `onClick="{{fn}}"`).
- `<sc-if value="{{x}}">` = render condicional; `<sc-for list="{{arr}}" as="item">` = bucle. Los atributos `hint-placeholder-*` son solo para el editor y se pueden ignorar.
- `class Component extends DCLogic` funciona como un componente de clase de React: `this.state`, `setState`, `componentDidMount`, y `renderVals()` hace de `render()`.
- `./support.js` lo inyecta la plataforma y no existe fuera de ella.
- El estado se guarda en `localStorage` con la clave `cemi_v1`.
- `window.claude.use('downloads')` es una API de la plataforma; el código ya cae a una descarga normal con `<a download>` si no está.

**Recursos que faltan:** dos imágenes subidas al artifact no se pueden exportar desde aquí:
- `/_blob/a4b4977776dc4153d8ad9038c8b8f7be` — logo de Futuro Rural (cabecera).
- `/_blob/535197fbaa56f8aa0114ac0266eb162b` — el mismo logo en JPG, 260×261 px, que se incrusta en el PDF.

Pon el logo en, por ejemplo, `assets/logo.jpg` y cambia esas dos rutas.

Para convertirlo en una app independiente lo más directo es pasarlo a React (o a JS puro): plantilla → JSX, `sc-if` → `&&`, `sc-for` → `.map()`, y `renderVals()` → los valores y handlers del componente. La lógica (mejorar textos, agente asesor, semáforo, plan 30/60 días, generador de PDF sin librerías) se puede reutilizar sin cambios.
