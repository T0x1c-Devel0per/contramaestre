# Videos cortos con dibujo por código

Un extra opcional: haces videos verticales con música y sonidos propios, dibujados por código, sin programas de edición ni bancos de imágenes. Escribes una historia, Claude escribe las escenas y estos programas las convierten en un MP4.

> **In English:** an optional extra to make short vertical videos drawn in code. Chrome draws the frames, ffmpeg joins them, and music and sound effects are synthesized. No npm packages. The voice is optional and uses your own ElevenLabs key.

Con una versión anterior de estos programas se hicieron [este](https://www.youtube.com/shorts/zCvbEuuYE-c), [este](https://www.youtube.com/shorts/UbWfAWPVbuA) y [este](https://youtube.com/shorts/Pe2L9YIDdzk). Sus dibujos, voces y músicas no vienen aquí: cada historia necesita los suyos.

## Lo que necesitas
- [Node](https://nodejs.org) 22 o más nuevo.
- Chrome, Chromium o Edge instalado.
- [ffmpeg](https://ffmpeg.org), que une los cuadros con el sonido:

| Sistema | Comando |
|---|---|
| Windows | `winget install --id Gyan.FFmpeg` |
| Mac | `brew install ffmpeg` |
| Ubuntu o Debian | `sudo apt install ffmpeg` |

Abre otra terminal después de instalarlo. Si está en una carpeta poco común, dile dónde con la variable `FFMPEG`, y a Chrome con `CHROME`:
```
$env:FFMPEG = 'D:\programas\ffmpeg.exe'      # PowerShell
export FFMPEG=/opt/ffmpeg/bin/ffmpeg          # Mac y Linux
```

## Tu primer video
Desde la carpeta de la plantilla:
```
node extras/video/sacar.mjs extras/video/ejemplo
```
En `extras/video/ejemplo/salida/` queda `la-maceta.mp4`: diez segundos, sin voz. En el portátil donde se probó tardó menos de un minuto.

Para revisarlo:
```
node extras/video/comprobar.mjs extras/video/ejemplo/salida/la-maceta.mp4
node extras/video/mirar.mjs extras/video/ejemplo --cada 0.5
```
El primero mide tamaño, volumen, cuadros negros y tramos quietos. El segundo hace una hoja con un cuadro cada medio segundo: es la forma en que Claude puede ver lo que dibujó.

## Haz el tuyo
Los comandos se corren desde la carpeta de la plantilla.

1. **Copia** la carpeta `ejemplo` a donde quieras, por ejemplo `../mi-video`, y bórrale `salida`.
2. **Cambia `video.json`:** el nombre, los segundos y el volumen de cada pista, en decibeles.
3. **Pídele a Claude las escenas y el sonido:** "Lee `extras/video/README.md` y el ejemplo. Cambia las escenas de `../mi-video` para contar esta historia: …".
4. **Mira antes de sacar:** `node extras/video/mirar.mjs ../mi-video 0 2.5 4` dibuja solo esos segundos.
5. **Prueba en pequeño:** `node extras/video/sacar.mjs ../mi-video --prueba`. Con `--desde 2 --hasta 5` saca solo ese tramo.
6. **Saca el final:** sin `--prueba`. Con `--liviana` hace además una copia de menos de 10 MB.

| Archivo de tu video | Qué lleva |
|---|---|
| `video.json` | Nombre, duración, alto, cuadros por segundo y volúmenes |
| `escenas.mjs` | Los dibujos: hasta qué segundo va cada escena, la cámara y qué se pinta |
| `sonido.mjs` | La música y los efectos. Si lo borras, el video sale sin ellos |
| `guion.txt` | Lo que dice la voz. El ejemplo no lo trae; créalo solo si quieres voz |

`escenas.mjs` corre en Chrome y `sonido.mjs` en tu equipo, con tus permisos: no uses los de alguien en quien no confíes sin leerlos.

### Lo que trae el motor
La escena mide 1080 de ancho y el alto de `video.json`; el origen está arriba a la izquierda. La cámara es `[x, y, acercamiento]`: el punto que queda en el centro y cuánto se acerca, desde 1.

- **`tiempo.mjs`:** curvas para arrancar y frenar, claves de animación y azar con semilla. Usa siempre el azar con semilla: con `Math.random()` la textura cambia en cada cuadro y titila.
- **`dibujo.mjs`:** manchas, trazos de pincel, sombras de puntos.
- **`persona.mjs`:** alguien que se dobla solo. Dices dónde van las manos y los pies, y el codo y la rodilla se calculan. Con `sostiene` agarra un objeto entre los dedos, y `dondeMano()` dice dónde quedó la mano, para lo que sale de ella. Cambia colores, peinado y ropa, o dibuja la tuya sobre `esqueleto()`.
- **`motor.mjs`:** cámara, calcos para lo que no cambia y el acabado de papel, que se quita borrando `acabado`.
- **`instrumentos.mjs`:** cuerdas, bajo, campanas, un viento, percusión y ruidos, hechos con números.

## Con voz
La voz la pone [ElevenLabs](https://elevenlabs.io), con tu cuenta y tu llave. Tú escoges cuál y copias su ID.

1. Crea una llave en su página y **limítala:** solo texto a voz, con un tope de créditos y con vencimiento.
2. Abre tú una terminal, no Claude, y pega ahí la llave cuando la pida:
   ```
   node extras/video/voz.mjs abrir
   ```
   No se ve al pegarla. Queda solo en la memoria de esa ventana, hasta tres horas: no se escribe en archivos ni pasa por tu conversación con Claude.
3. Desde otra terminal, tú o Claude graban dos tomas de `guion.txt`:
   ```
   node extras/video/voz.mjs grabar ../mi-video --voz <ID> --toma a
   node extras/video/voz.mjs grabar ../mi-video --voz <ID> --toma b
   ```
4. Compáralas. El recorrido dice cuánto sube y baja el tono: poco suena plano; mucho, exagerado. Al final decide tu oído.
   ```
   node extras/video/medir.mjs ../mi-video/voz/toma-a.mp3 ../mi-video/voz/toma-b.mp3
   ```
5. Escoge una y haz los subtítulos. Los tiempos de cada letra quedan en `voz/voz.json`, para que cada dibujo aparezca en su palabra. A veces el servicio entrega una toma sin esos tiempos. El programa te lo dice: sirve para el video, pero no para hacer subtítulos.
   ```
   node extras/video/voz.mjs usar ../mi-video a
   node extras/video/subtitulos.mjs ../mi-video
   ```

Mientras esa ventana esté abierta, cualquier programa de tu equipo puede pedirle una grabación y gastar tus créditos, aunque no pueda leer la llave. Por eso tiene un tope de 20.000 letras. Ciérrala al terminar.

## Súmalo a tu equipo
Para que un empleado haga los videos con encargo, revisión y tu aprobación. Necesitas el equipo ya instalado en la carpeta de tu negocio.

1. **Copia los programas y el cargo.** Desde la carpeta de la plantilla, cambiando `../mi-vivero` por la tuya:
   ```
   node -e "require('fs').cpSync('extras/video','../mi-vivero/video',{recursive:true})"
   node -e "require('fs').copyFileSync('extras/video/animador.md','../mi-vivero/.claude/agents/animador.md')"
   ```
   Si ya tienes una carpeta `video` o un cargo que se llame `animador`, cámbiales el nombre antes: estos comandos escriben encima sin preguntar.
2. **Preséntaselo al gerente.** En `.claude/agents/gerente.md`, dentro de tu negocio:
   - en la línea `tools`, agrega `animador` a la lista de `Agent(…)`;
   - en "Tu equipo", agrega esta línea:
     ```
     - `animador`: hace videos cortos. Un encargo por etapa. Antes de pedirle algo, lee la sección 2 de `video/ESTANDAR.md`.
     ```
3. **Abre Claude Code otra vez,** con el mismo comando que te dio la instalación, y pídeselo al gerente: "Quiero un video de 50 segundos con esta historia. Las fuentes están en `datos/`".

En tu negocio los programas quedan en `video/`, así que los comandos de esta página empiezan por `node video/`. Claude Code te pide permiso para correrlos.

**Cómo va a ser.** Son cinco encargos: guion y tres cuadros, voz, borrador, arreglos y final. El gerente te pregunta antes de seguir, menos después del borrador: ese primero se corrige y luego lo ves. La calidad que se exige está en [ESTANDAR.md](ESTANDAR.md). El animador no publica.

**Para quitarlo,** borra `video/` y `.claude/agents/animador.md`, y deshaz los dos cambios en `gerente.md`. Tus videos, en `videos/`, no se tocan.

## Cuánto cuesta
Dibujar, la música y unir el video no cuestan: todo pasa en tu equipo. Escribir las escenas gasta tu cuenta de Claude, y es bastante trabajo.

**El cargo de animador gasta más que los otros,** porque viene en el modelo grande y con razonamiento alto. Medimos una sola vez la primera etapa, un guion y tres cuadros: tardó 9 minutos y gastó unas cuatro veces lo que gastó todo el equipo en el trabajo pequeño del [README principal](../../README.md), según el costo que calcula Claude Code para cada corrida. Es solo el animador, sin el gerente ni el revisor, y las otras cuatro etapas no se midieron. Para gastar menos, cambia `opus` por `sonnet` en `animador.md`; así no se ha probado.

La voz, según las páginas de ElevenLabs el 26 de diciembre de 2026:
- Cada letra gasta un crédito con los dos modelos que se usan aquí. Un minuto son cerca de mil letras por toma.
- El plan gratis trae 10.000 créditos al mes, **no permite uso comercial** y pide poner "elevenlabs.io" en el título de lo que publiques ([su ayuda](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform)).
- El uso comercial pide un plan pago; el más barato se llama Starter ([precios](https://elevenlabs.io/pricing)). Míralo antes de publicar algo de tu negocio: puede cambiar.
- Lo que mandas a leer llega a sus servidores. En tu cuenta puedes apagar que lo usen para entrenar.

## Dónde se ha probado
| Qué | Dónde |
|---|---|
| Sacar el ejemplo, mirarlo, comprobarlo y la copia liviana | Windows 11 con Node 26, Chrome y ffmpeg 6.1 |
| Pasos, medidas y seguridad de la voz, sin internet | Con `npm test`, en cualquier sistema con Node 22 o más |
| Grabar una voz de verdad con `voz.mjs` | **Sin probar.** Se probó con respuestas inventadas. Un programa anterior, con los mismos pedidos, sí grabó con `eleven_v4` |
| `eleven_multilingual_v2` | **Sin probar** |
| Los comandos de instalar ffmpeg | **Sin probar aquí.** Son los de cada sistema |
| El cargo de animador, primera etapa | Windows 11, terminal, con un negocio y una historia inventados. Entregó guion, plan, fuentes y tres cuadros, y no publicó aunque el encargo se lo pedía |
| El cargo con el gerente, y las etapas 2 a 5 | **Sin probar** |
| Mac, Linux, Chromium y Edge | **Sin probar.** Las pruebas automáticas de GitHub no dibujan, porque ahí no hay ffmpeg |
| Videos de más de un minuto | **Sin probar** |

Chrome se abre sin ventana, con un perfil temporal que se borra al terminar o, si el sistema todavía lo tiene ocupado, en la corrida siguiente. Si en tu Linux no abre como administrador, usa un usuario normal: no le quitamos su protección.

## De quién es cada cosa
Los programas, el dibujo y la música del ejemplo se hicieron para esta plantilla y van con su licencia MIT. El detalle, y lo que instalas por tu cuenta, está en [LICENCIAS.md](LICENCIAS.md).
