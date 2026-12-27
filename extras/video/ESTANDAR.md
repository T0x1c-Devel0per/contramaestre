# Estándar de video

Para videos cortos y verticales que cuentan una historia real con una voz, animados con código. Dice qué se le exige a uno y en qué orden se hace. Lo leen el gerente, quien escribe los encargos, el animador y quien revisa.

Está pensado para que una persona apruebe temprano y barato: corregir una frase en el guion toma un minuto; corregirla en el video terminado obliga a grabar y animar otra vez.

Los comandos se corren desde la carpeta del negocio, con los programas en `video/`. Cada video vive en su carpeta, `videos/<nombre>/`. Qué hace cada programa está en `video/README.md`, que los nombra con `extras/video/`.

## 1. Qué se exige
Cada punto se ve en un cuadro o se mide. Si uno falla, el video no sale.

| Punto | Se cumple cuando |
|---|---|
| **Arranque** | El primer cuadro ya muestra algo raro o en problemas, y la primera frase deja una pregunta abierta. Sin saludo, sin logo |
| **Material** | Todo parece hecho de lo mismo (papel, hilo, tinta, arcilla) y se reconoce de cerca. Nada importante se confunde con el fondo |
| **Personas** | Cabeza, brazos y piernas están unidos y se doblan donde deben. Las manos agarran y los pies pisan. Cada personaje se ve igual en todas sus escenas |
| **Movimiento** | Hay una sola regla, escrita en el plan antes de animar. Ejemplo: "todo entra como un sello". Nada queda quieto más de un segundo antes del cierre: lo mide `comprobar.mjs` |
| **Imagen y voz** | Cada cosa aparece con la palabra que la nombra, no antes: los tiempos están en `voz/voz.json`. Sin sonido, alguien que no conoce la historia dice de qué trata |
| **Texto en pantalla** | Ninguno, salvo que el dueño lo pida. Los subtítulos van en un archivo aparte |
| **Sonido** | -15 LUFS, con 1 de margen, y picos de -1 dBFS o menos: los mide `comprobar.mjs`. La voz se entiende siempre, y la música se calla cuando pasa algo importante |
| **Cierre** | Sale de la historia, le habla a quien mira y ofrece algo que el negocio vende hoy. Nadie puede creer que el negocio participó en la historia |
| **Datos** | Cada frase tiene dos fuentes leídas. Cada dibujo también afirma algo: si la fuente no lo dice, no se dibuja |
| **Respeto** | Ningún rasgo, oficio o gesto puede leerse como una burla a un grupo de personas |

## 2. Las cinco etapas
**Un encargo, una etapa.** El dueño aprueba la 1, la 2, la 4 y la 5. La 3 no la ve: pasa a la 4 cuando la aprueba el revisor y ya se hizo la mirada a ciegas. Cada encargo, desde el segundo, dice qué entrega anterior se aprobó, quién la aprobó y cuándo.

| Etapa | Qué se entrega | Listo cuando | Qué mira el dueño |
|---|---|---|---|
| **1. Guion y estilo** | `PLAN.md` con el guion, la regla de movimiento y qué se ve en cada frase; `FUENTES.md`; tres cuadros terminados: inicio, mitad y final, en `cuadros/` | Cada frase tiene sus dos fuentes, y los cuadros son como se vería el video, no bocetos | El guion y los cuadros |
| **2. Voz** | Dos tomas de `guion.txt`, con lo que dio `medir.mjs` | Se grabaron con el `guion.txt` aprobado, sin cambios | Las oye y escoge una |
| **3. Borrador completo** | El video entero en pequeño (`sacar.mjs --prueba`), con voz, música y sonidos, y sus hojas de cuadros | Cumple los puntos de la sección 1 que se miden o se ven en las hojas | Nada: todavía falta corregirlo |
| **4. Arreglos y aprobación** | El borrador corregido con lo que dijo la mirada a ciegas | Cada observación está corregida, o dice por qué no | El borrador, con sonido |
| **5. Final** | Video en alta y copia liviana (`sacar.mjs --liviana`), subtítulos, portada y hojas de cuadros sacadas del archivo final | `comprobar.mjs` da bien en todo, y cumple la sección 5 | La copia liviana, y qué cambió desde que aprobó |

Si el dueño pide un cambio en una etapa ya aprobada, se vuelve a esa etapa. Publicar no es una etapa: es otro encargo, para otro cargo, con el permiso del dueño.

**La mirada a ciegas.** En las etapas 1, 3 y 4, cuando el revisor ya aprobó y antes de mostrarle algo al dueño, el gerente llama a `Explore`. Le da solo la ruta de los cuadros, sin el guion ni la explicación, y estas preguntas:
1. ¿Seguirías mirando después del primer cuadro? ¿Por qué?
2. ¿Qué historia entiendes?
3. ¿En qué cuadro te irías?
4. ¿Parece una plantilla o algo hecho sin cuidado? ¿Qué parte?
5. ¿Algo podría ofender a alguien? Mira cada persona dibujada.

En la 1 y la 4, lo que haya que corregir va en un encargo `-v2` de la misma etapa, antes de que el dueño lo vea. En la 3, va en el encargo de la 4. Esta mirada no reemplaza al revisor, que compara la entrega con el encargo.

**Nadie del equipo puede oír.** Los agentes miden el volumen y el tono, pero si la voz convence y la música gusta lo dice el dueño.

## 3. Fuentes y derechos
- **Dos fuentes por dato,** abiertas y leídas. Si no coinciden, la voz no lo dice.
- **Lo que se dibuja con código no necesita permiso de nadie.** Es lo primero que se intenta.
- **Una imagen ajena** se usa si su licencia permite uso comercial. Se lee en la página del archivo, y también se mira qué pide el museo o la biblioteca que guarda el original. Una foto vieja también puede tener dueño.
- **Descargar algo se propone antes:** archivo, enlace, licencia, peso y costo.
- **A una persona real no se le inventa** lo que dijo ni lo que hizo.
- **Un chiste visual** que no es un dato se le avisa al dueño.

## 4. Voz
- El dueño escoge la voz, y el encargo de la etapa 2 lleva su ID. El plan del servicio tiene que permitir uso comercial: se comprueba antes de grabar.
- **Cada toma gasta créditos.** El encargo dice cuántas se graban; lo usual son dos.
- **La llave del servicio la maneja solo el dueño.** La escribe en su terminal, cuando el programa de grabar se la pide sin mostrarla. No se la pasa a un agente, ni se anota en encargos o archivos.
- **Para grabar tiene que estar abierta esa terminal.** El gerente le pide al dueño que corra `node video/voz.mjs abrir` antes de encargar la etapa 2, y que la cierre al terminar: mientras siga abierta, otros programas del equipo podrían gastar sus créditos.
- Una toma puede sonar plana o exagerada. `medir.mjs` dice cuánto sube y baja el tono. Con una sola voz y un solo oído, cerca de 13 semitonos sonó viva, 8 sonó triste y 18, demasiado: sirve para empezar, no como regla. Cuando el dueño aprueba una, su medida queda en el `PLAN.md` como referencia para las que siguen.
- **De 130 a 160 palabras** dieron entre 50 y 58 segundos en los videos con que se probó esta forma de trabajar.

## 5. Medidas de la entrega final
- 1080×1920, 30 cuadros por segundo. Es lo que trae `video.json`.
- Una copia de menos de 10 MB, para las páginas que no reciben archivos grandes. Se compara con la final al tamaño de un celular.
- Subtítulos en `.srt`, con `subtitulos.mjs`.
- Portada: un cuadro a tamaño real, con `mirar.mjs <carpeta> <segundo> --ancho 1080 --columnas 1 --nombre portada`. Así se sacan también los tres cuadros de la etapa 1.
- **Un solo proceso pesado a la vez.** Exportar ocupa casi todo el computador, y se le avisa al dueño.

## 6. Qué lo devuelve
| Lo que suele fallar | Cómo se descubre |
|---|---|
| Un dibujo cuenta algo que ninguna fuente dice | Leer las fuentes con el cuadro al frente |
| La marca aparece dentro de la historia | Preguntarle a quien mira a ciegas qué tuvo que ver el negocio |
| Un rasgo recuerda una caricatura ofensiva | La pregunta 5, dos veces: con los cuadros y con el borrador |
| Unos segundos casi iguales en la mitad | La pregunta 3 |
| Manos sueltas, objetos que atraviesan otros, destellos | Sacar un tramo de hasta 4 segundos con `sacar.mjs --prueba --desde 2 --hasta 5`, y mirar ese archivo con `mirar.mjs <video.mp4> --cada 0.07` |
| Se cambió un estilo que ya le había gustado al dueño | Mostrarle los dos, uno al lado del otro |
| La música desafina | Revisar las notas antes de mezclar |

## 7. Qué es fijo y qué cambia
- **Fijo:** las exigencias, las etapas y las medidas.
- **Cambia en cada historia:** el material, los colores, la regla de movimiento, los personajes, la música y lo que ofrece el cierre. Si al ponerlo junto a los anteriores parece de la misma serie, se cambia.

## Lo que no sabemos
Esto cuida la calidad, no el alcance. No hay prueba de que un video hecho así traiga más vistas ni más clientes.
