// Antes de poner a trabajar a un empleado: tiene que existir un encargo escrito, y el empleado recibe ese texto tal cual.
// Lo que el gerente haya escrito de más no llega.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, cambiar, leerEntrada, negar } from './comun.mjs';

// Quien escribe los encargos, quien revisa y el buscador de Claude Code no necesitan uno.
const SIN_ENCARGO = new Set(['redactor-de-encargos', 'revisor', 'Explore']);

const e = await leerEntrada();
const pedido = e.tool_input ?? {};
const cargo = String(pedido.subagent_type ?? '');
const ruta = /encargos[\\/]([\p{L}\p{N}_-]+\.md)/u.exec(String(pedido.prompt ?? ''))?.[1];
const archivo = ruta && ruta !== 'LEEME.md' ? path.join(RAIZ, 'encargos', ruta) : null;

if (SIN_ENCARGO.has(cargo)) process.exit(0);
else if (!archivo || !fs.existsSync(archivo)) negar('Falta el encargo escrito. Pídeselo a redactor-de-encargos y después llama al empleado con la ruta, por ejemplo "encargos/2030-01-15-textos.md".');
else {
  const texto = fs.readFileSync(archivo, 'utf8').trim();
  const para = /^Cargo:\s*(\S+)\s*$/m.exec(texto)?.[1];
  const faltan = ['Resultado', 'Fuentes', 'Qué no tocar', 'Listo cuando'].filter((t) => !new RegExp(`^##\\s+${t}`, 'mi').test(texto));
  if (faltan.length) negar(`A ese encargo le falta: ${faltan.join(', ')}. Pídele a redactor-de-encargos que lo complete.`);
  else if (para !== cargo) negar(`Ese encargo es para "${para ?? 'nadie'}" y llamaste a "${cargo}".`);
  else cambiar({ ...pedido, prompt: `${texto}\n\n---\nEste encargo está en encargos/${ruta}. Reserva antes de editar y, al terminar, entrega con esa ruta.` });
}
