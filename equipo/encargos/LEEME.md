# Encargos

Un archivo por trabajo, escrito por `redactor-de-encargos`. El empleado recibe el archivo completo, tal cual. Un candado comprueba que exista, que sea para ese cargo y que tenga las cuatro secciones.

Nombre: `<AAAA-MM-DD>-<tarea-corta>.md`, sin tildes ni espacios. Una corrección va en un archivo nuevo, con `-v2`.

## Formato y ejemplo

El negocio del ejemplo es inventado.

```markdown
# Encargo: horario de temporada en la hoja de la entrada

Cargo: editor

## Resultado
`hojas/entrada.md` muestra el horario de temporada del vivero, para que quien llegue sepa a qué hora puede entrar.

## Fuentes
- `datos/horarios.md`: el horario nuevo, en la tabla "Temporada".
- `hojas/entrada.md`: la hoja de hoy.

## Qué no tocar
- El resto de la hoja: ya está impresa en otros tamaños y tiene que coincidir.
- No la mandes a imprimir: eso cuesta y lo aprueba el dueño.

## Listo cuando
- [ ] Los días y horas de la hoja son los mismos de la tabla "Temporada".
- [ ] El horario anterior ya no aparece.
- [ ] Solo cambió la sección del horario.
```
