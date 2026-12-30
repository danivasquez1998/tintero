# Tintero

App web de dibujo para iPad y Apple Pencil, en español. Se publica con GitHub Pages desde `main`, carpeta raíz, y funciona sin internet una vez instalada.

- Sin compilación ni dependencias: scripts clásicos que comparten ámbito global. El orden de carga está en `index.html`.
- `motor.js` WebGL2, capas e historial · `pinceles.js` biblioteca de pinceles · `trazo.js` trazos y formas · `herramientas.js` herramientas y gestos · `archivo.js` guardado y exportación · `interfaz.js` paneles, galería y arranque · `instalar.js` y `sw.js` uso sin internet · `muestra.js` dibujo de muestra.
- `nube.js` solo actúa dentro de un artefacto de Claude (`window.claude`). Aquí todo se guarda en el dispositivo.

## Al cambiar algo

1. Ejecuta siempre `python3 actualizar.py` antes de subir. Sin eso los dispositivos siguen con la versión anterior.
2. No cambies el nombre ni el formato de la base `tintero` de IndexedDB sin migrarla: ahí están los dibujos de la persona, y no hay otra copia.
3. No guardes ni leas la pantalla de forma síncrona mientras se dibuja: frena el pincel. Se guarda con el botón, al volver a la galería y al salir de la app.
4. No cargues nada de otros sitios: rompería el uso sin internet.
5. Prueba en Chromium con WebGL: abrir, dibujar, guardar, recargar y abrir con el servidor apagado.
