// Antes de escribir un archivo: cada cargo escribe solo donde le toca, y nadie edita una carpeta sin reservarla.
// Mira los editores de archivos de Claude Code. Un comando de consola no pasa por aquí.
import fs from 'node:fs';
import path from 'node:path';
import { chocan, vigentes } from '../puente/coordinacion.mjs';
import { RAIZ, cargo, dentroDe, firma, leerEntrada, negar } from './comun.mjs';

const e = await leerEntrada();
const pedida = e.tool_input?.file_path ?? e.tool_input?.notebook_path;

function razon() {
  if (!pedida) return 'La escritura no dice en qué archivo.';
  const destino = path.resolve(e.cwd ?? RAIZ, String(pedida));
  const rel = dentroDe(RAIZ, destino);
  const quien = cargo(e);
  const en = (carpeta) => rel !== null && rel.toLowerCase().startsWith(`${carpeta}/`);

  if (quien === 'gerente' && (en('estado') || en('.claude/agent-memory/gerente'))) return null;
  if (en('.contramaestre') || en('.claude') || rel?.toLowerCase() === '.mcp.json') return 'Las reglas y los candados del equipo los cambia el dueño, a mano.';
  if (quien === 'gerente') return 'El gerente no ejecuta: solo escribe en estado/ y en su memoria. Pídele a redactor-de-encargos un encargo y pásaselo al cargo que corresponde.';
  if (en('encargos')) return quien === 'redactor-de-encargos' ? null : 'Los encargos los escribe solo redactor-de-encargos.';
  if (quien === 'redactor-de-encargos') return 'Tú solo escribes en encargos/.';
  if (quien === 'revisor') return 'El revisor no edita: aprueba o devuelve.';
  if (en('archivo')) return 'Lo que va en archivo/ lo guarda el puente cuando el revisor aprueba.';
  if (en('estado')) return 'La página de estado la lleva el gerente.';
  if (rel === null) return null; // Fuera del proyecto decide el permiso normal de Claude Code.

  const f = path.join(RAIZ, '.contramaestre', 'datos', 'reservas.json');
  const lista = fs.existsSync(f) ? vigentes(JSON.parse(fs.readFileSync(f, 'utf8')), Date.now()) : [];
  const yo = firma(e);
  const otro = lista.find((r) => r.quien !== yo && chocan(r.carpeta, rel));
  if (otro) return `"${otro.carpeta}" la tiene ${otro.quien} (${otro.motivo}). No la edites: termina tu turno y dilo.`;
  const mia = lista.some((r) => r.quien === yo && (r.carpeta.toLowerCase() === rel.toLowerCase() || rel.toLowerCase().startsWith(`${r.carpeta.toLowerCase()}/`)));
  return mia ? null : `Reserva primero la carpeta de "${rel}" con la herramienta reservar.`;
}

const r = razon();
if (r) negar(r);
