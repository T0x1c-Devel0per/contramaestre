# contramaestre

Un equipo de agentes para [Claude Code](https://code.claude.com/docs/en/overview.md) que trabaja con orden: un gerente que delega y no ejecuta, encargos por escrito, un revisor que no es el autor y permisos que solo da el dueño.

> **In English:** a small, dependency-free setup for Claude Code. A manager agent delegates every task through a written brief, workers reserve folders before editing, a separate reviewer approves each delivery, and only the owner can authorize publishing, sending or deleting. The files are in Spanish; the agents answer in the language you choose. MIT licensed.

## Para qué sirve
Para quien ya usa Claude Code y quiere pedirle trabajos completos sin perder el control: textos, código, documentos, datos.

| Pieza | Qué hace | ¿Quién lo hace cumplir? |
|---|---|---|
| Gerente | Decide, delega, mira el resultado y te cuenta | No tiene consola, y solo escribe en `estado/` y en su memoria: un candado frena lo demás |
| Encargo | Un archivo con el resultado, las fuentes, lo que no se toca y cuándo está listo | Sin encargo, el empleado no arranca. Recibe ese texto tal cual |
| Reserva | Dos empleados no editan la misma carpeta | Un candado frena a quien no la tenga reservada |
| Revisor | Compara la entrega con el encargo | Solo él puede aprobar; el autor no |
| Tu permiso | Subir, publicar, enviar o borrar | Claude Code te muestra un aviso con el nombre del empleado |
| Archivo | Lo entregado y aprobado, con su evidencia | Lo escribe el programa, no un agente |

## Para qué no sirve
- **Para una tarea de un minuto.** Pídesela directo a Claude: aquí pasa por cuatro agentes.
- **Como muro de seguridad.** Los candados frenan los editores de archivos. Los empleados también tienen consola, y con un comando podrían escribir donde no deben; el aviso de permiso reconoce la forma usual de cada comando, no todas. Si un cargo no necesita correr nada, quítale `Bash` y `PowerShell` de la línea `tools` de su archivo.
- **Para vigilar lo que el gerente te dice.** Ningún programa revisa sus respuestas. Si te entrega un trabajo hecho por él, recuérdaselo.

## Lo que necesitas
- [Claude Code](https://code.claude.com/docs/en/overview.md) 2.1.295 o más nuevo, con tu cuenta. Con una versión anterior, un candado que falle no frena.
- [Node](https://nodejs.org) 22 o más nuevo.
- Git, para clonar esta plantilla. Tu equipo funciona sin él, pero `revisar.mjs` lo usa para mirar el historial.

## Instalar
```
git clone https://github.com/T0x1c-Devel0per/contramaestre
cd contramaestre
node empezar.mjs
```
1. Contesta cinco preguntas: qué hace tu negocio, cómo te llaman, el idioma, los cargos y la carpeta.
2. Mira la lista de archivos que va a crear y di que sí.
3. Entra a tu carpeta y abre `claude`, o el comando que te muestre.
4. Claude Code te pregunta si confías en la carpeta y si conectas el programa `puente`. Sin las dos no hay candados completos, reservas ni archivo.
5. Pídele algo pequeño al gerente, por ejemplo: "Quiero una hoja con nuestro horario".

**Si la carpeta ya es de un proyecto,** no cambia ningún archivo tuyo. Tu `CLAUDE.md` se queda como está. Si ya tienes `.claude/settings.json` o `.mcp.json`, los del equipo quedan aparte y se suman con este comando:
```
claude --settings .contramaestre/ajustes.json --mcp-config .contramaestre/mcp.json
```
Úsalo siempre: si abres solo `claude`, no hay gerente ni candados. Si un nombre choca, la instalación se detiene sin escribir nada.

**Sin preguntas,** por ejemplo desde un programa:
```
node empezar.mjs --respuestas respuestas.json --si
```
`respuestas.json` lleva las mismas cinco respuestas:
```json
{
  "negocio": "Un vivero de plantas de interior",
  "dueno": "Eli",
  "idioma": "español",
  "cargos": [{ "nombre": "Editor", "hace": "escribe las hojas y los letreros" }],
  "carpeta": "../mi-vivero"
}
```
El nombre del cargo se guarda en minúsculas, sin tildes y con guiones: "Editor de Avisos" queda como `editor-de-avisos`.

## Usarlo
- Habla siempre con el gerente. Él te pregunta lo que solo tú decides.
- Claude Code te pide permiso para cada archivo nuevo. Si te cansa, cambia al modo que acepta ediciones (Shift+Tab en la terminal): los candados y los avisos de publicar, enviar o borrar siguen iguales.
- Para hablar directo con un empleado: `claude --agent <cargo>`.
- Para agregar un cargo, copia el archivo de otro en `.claude/agents/`, cámbiale el nombre y súmalo a la línea `tools` de `gerente.md`.
- Los empleados nacen sin acceso a tu correo, tu calendario ni otros conectores. Si le das uno a un cargo, revisa qué puede hacer: los avisos cubren las acciones que en su nombre dicen enviar, crear, cambiar, borrar o publicar, en inglés.
- Lo que le corrijas al gerente lo guarda en `.claude/agent-memory/gerente/`, dentro de tu proyecto. Son archivos de texto: puedes leerlos, cambiarlos o borrarlos.
- Antes de publicar una carpeta: `node .contramaestre/revisar.mjs`. Busca llaves, correos, teléfonos, rutas de tu equipo, archivos como `.env` y el valor de tus variables de entorno que parezcan un secreto, también en el historial. No abre los `.env`: solo avisa si uno se va a publicar. Reconoce formas conocidas: que no encuentre nada no garantiza que no haya nada. No ve dentro de archivos comprimidos, de Word, de Excel ni PDF: te dice cuáles son para que los abras tú. Si tu copia tiene el historial recortado, lo dice y no da el visto bueno.

## Qué corre en tu equipo
Cuatro programas de Node, sin paquetes de otros. Están en `.contramaestre/` y se leen en unos minutos.

| Programa | Cuándo corre | Qué hace |
|---|---|---|
| `candados/encargo.mjs` | Antes de llamar a un agente | Exige el encargo y pone su texto |
| `candados/escribir.mjs` | Antes de escribir un archivo | Mira el cargo y la reserva |
| `candados/quien.mjs` | Antes de reservar, entregar o revisar | Firma con el cargo real |
| `puente/servidor.mjs` | Mientras Claude Code está abierto | Guarda reservas y entregas en `.contramaestre/datos` y `archivo/` |

Ninguno usa la red. Tus conversaciones van a Anthropic, como siempre que usas Claude Code. En una corrida con `claude -p`, estos programas corren sin preguntarte si confías en la carpeta: [así funciona Claude Code](https://code.claude.com/docs/en/permissions.md).

## Cuánto gasta
Pasar un trabajo por el equipo cuesta bastante más que pedirlo directo. Lo medimos con una tarea pequeña, una ficha de una página que después se sube a un repositorio, dos veces de cada forma y con el mismo modelo mediano:

| | Uso, comparado | Tiempo |
|---|---|---|
| Una sola sesión de Claude | 1 | 17 y 19 segundos |
| El equipo | cerca de 9 (entre 7 y 12) | 2 y 3 minutos |

La diferencia compra un encargo escrito, otra lectura antes de darlo por bueno y un registro. En una de las pruebas, el revisor devolvió la ficha porque decía algo que no estaba en los datos. Son cuatro corridas de una sola tarea: tómalo como una idea, no como una promesa.

Para gastar menos: empieza con un solo cargo, junta varios cambios en un encargo y deja los empleados en el modelo mediano, como vienen. El modelo del gerente es el que tengas puesto en Claude Code.

## Extra opcional: videos cortos
En [extras/video](extras/video/README.md) hay un motor para hacer videos verticales dibujados por código, con música propia y voz opcional. También trae un cargo de animador, con su estándar de calidad, que puedes sumar a tu equipo. No se instala solo ni hace falta para usar lo demás: su README dice cómo, y pide Chrome y ffmpeg.

## Quitarlo
```
node .contramaestre/quitar.mjs
```
Borra solo lo que instaló y nadie cambió. Deja tus encargos, el archivo, la memoria del gerente y los archivos que hayas cambiado, y te dice dónde están.

## Dónde se ha probado
| Dónde | Qué se probó |
|---|---|
| Windows 11 por consola, con Node 26 y la versión 2.1.303 de Claude Code | Instalar, trabajar de punta a punta, pedir permiso, chocar con una reserva, guardar memoria y quitar. El dueño fue un programa que contestaba los avisos: **no se probó con una persona mirando la pantalla** |
| Windows, Mac y Linux con Node 22, 24 y 26 | Los programas, sin agentes. Se prueban solos con cada cambio: el resultado de hoy está en la pestaña Actions |
| App de escritorio de Claude | **Sin probar** |
| Agentes trabajando en Mac o Linux | **Sin probar** |

## Si lo cambias
`npm test` corre todas las pruebas. Cada programa tiene las suyas, y una falla si agregas un programa sin pruebas. `npm run revisar` busca datos que no deberían salir.

## Licencia
[MIT](LICENSE). Puedes usarlo, cambiarlo y venderlo si conservas el aviso. Lo hizo Axel Labs. Se entrega como está, sin soporte prometido. Funciona con Claude Code, pero no es de Anthropic ni tiene su respaldo.
