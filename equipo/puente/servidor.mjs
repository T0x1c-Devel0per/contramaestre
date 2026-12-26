// Servidor MCP local por entrada y salida estándar. Le da al equipo cinco herramientas: pulso, reservar, liberar,
// entregar y revisar. Guarda todo en .contramaestre/datos y archivo/. No abre puertos ni usa la red.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { crearCoordinacion } from './coordinacion.mjs';

const VERSIONES = new Set(['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25']);
const str = (description) => ({ type: 'string', description });
const objeto = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const QUIEN = str('No lo llenes: lo firma el proyecto.');

export const HERRAMIENTAS = [
  { name: 'pulso', description: 'Qué carpetas están reservadas y por quién, qué entregas esperan revisión y las últimas revisadas.', inputSchema: objeto({ quien: QUIEN }) },
  {
    name: 'reservar',
    description: 'Reserva una carpeta o un archivo antes de editarlo. Si otro lo tiene, da conflicto: no lo edites. Repetirla renueva el plazo.',
    inputSchema: objeto({ carpeta: str('Ruta relativa al proyecto, por ejemplo "sitio/textos".'), motivo: str('Qué vas a hacer, en una línea.'), minutos: { type: 'integer', minimum: 1, maximum: 240, description: 'Plazo. Por defecto, 30.' }, quien: QUIEN }, ['carpeta', 'motivo']),
  },
  { name: 'liberar', description: 'Suelta una reserva sin entregar. El gerente puede soltar la de otro si ese empleado se cayó.', inputSchema: objeto({ carpeta: str('La misma ruta que se reservó.'), quien: QUIEN }, ['carpeta']) },
  {
    name: 'entregar',
    description: 'Deja tu trabajo listo para revisión y suelta tus reservas.',
    inputSchema: objeto({
      encargo: str('Ruta del encargo, por ejemplo "encargos/2030-01-15-textos.md".'),
      resumen: str('Qué quedó hecho, para alguien que no vio el trabajo.'),
      archivos: { type: 'array', items: { type: 'string' }, maxItems: 50, description: 'Rutas que creaste o cambiaste.' },
      evidencia: str('Qué comprobaste contra cada punto de "Listo cuando", cómo y qué salió.'),
      pendiente: str('Opcional. Lo que no quedó, o lo que tiene que decidir el dueño.'),
      quien: QUIEN,
    }, ['encargo', 'resumen', 'evidencia']),
  },
  { name: 'revisar', description: 'Solo el revisor: aprueba o devuelve una entrega. Si aprueba, queda en archivo/.', inputSchema: objeto({ id: str('El id de la entrega, que sale en pulso.'), aprobada: { type: 'boolean' }, nota: str('Qué comprobaste. Si la devuelves, qué falla y dónde.'), quien: QUIEN }, ['id', 'aprobada', 'nota']) },
];

export function crearManejador(coordinacion) {
  return async function manejar(msg) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Solicitud inválida.' } };
    if (msg.id === undefined) return null; // Los avisos no llevan respuesta.
    const bien = (result) => ({ jsonrpc: '2.0', id: msg.id, result });
    const { method, params } = msg;
    if (method === 'initialize') {
      return bien({
        protocolVersion: VERSIONES.has(params?.protocolVersion) ? params.protocolVersion : '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'puente', version: '0.1.0' },
        instructions: 'Antes de editar, reservar. Al terminar, entregar. Si hay conflicto, no edites.',
      });
    }
    if (method === 'ping') return bien({});
    if (method === 'tools/list') return bien({ tools: HERRAMIENTAS });
    if (method === 'tools/call') {
      if (!HERRAMIENTAS.some((h) => h.name === params?.name)) return { jsonrpc: '2.0', id: msg.id, error: { code: -32602, message: 'Herramienta desconocida.' } };
      let r;
      try {
        r = await coordinacion[params.name](params.arguments ?? {});
      } catch (err) {
        r = { ok: false, error: err instanceof SyntaxError ? 'El archivo de datos está dañado. Pídele al dueño que lo revise en .contramaestre/datos.' : `No se pudo: ${err.code ?? err.message}` };
      }
      return bien({ content: [{ type: 'text', text: JSON.stringify(r) }], isError: !r.ok });
    }
    return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Método no soportado.' } };
  };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(import.meta.filename)) {
  const raiz = path.resolve(import.meta.dirname, '..', '..');
  const manejar = crearManejador(crearCoordinacion({ raiz }));
  readline.createInterface({ input: process.stdin }).on('line', async (linea) => {
    if (!linea.trim()) return;
    let msg;
    try {
      msg = JSON.parse(linea);
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido.' } })}\n`);
      return;
    }
    const r = await manejar(msg);
    if (r) process.stdout.write(`${JSON.stringify(r)}\n`);
  });
}
