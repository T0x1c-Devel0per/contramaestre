// Lo que comparten los tres candados. Claude Code los corre antes de usar una herramienta y les pasa un JSON.
// Si un candado falla o no responde, la acción no se hace: así lo pide "onFailure": "block" en los ajustes.
import fs from 'node:fs';
import path from 'node:path';

export const RAIZ = path.resolve(import.meta.dirname, '..', '..');

export async function leerEntrada() {
  let t = '';
  for await (const trozo of process.stdin) t += trozo;
  return JSON.parse(t.replace(/^\uFEFF/, ''));
}

/** Quién está actuando: "cargo#código". El código cambia con cada empleado, aunque tengan el mismo cargo. */
export function firma(e) {
  const codigo = String(e.agent_id ?? e.session_id ?? '').replace(/[^\w-]/g, '').slice(-6);
  if (codigo.length < 2) throw new Error('La entrada no dice qué agente actúa.');
  return `${cargo(e)}#${codigo}`;
}

export const cargo = (e) => String(e.agent_type || 'principal').replace(/[^\p{L}\p{N}_-]/gu, '-').slice(0, 60);

function responder(campos) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...campos } }));
}
export const negar = (razon) => responder({ permissionDecision: 'deny', permissionDecisionReason: razon });
export const cambiar = (entrada) => responder({ permissionDecision: 'allow', updatedInput: entrada });

/** Ruta real, aunque el archivo todavía no exista: sigue los enlaces de la carpeta que sí existe. */
export function rutaReal(ruta) {
  let base = path.resolve(ruta);
  const resto = [];
  while (!fs.existsSync(base)) {
    resto.unshift(path.basename(base));
    const madre = path.dirname(base);
    if (madre === base) break;
    base = madre;
  }
  return path.join(fs.realpathSync(base), ...resto);
}

/** Ruta relativa a `carpeta`, con barras normales, o null si está fuera. */
export function dentroDe(carpeta, ruta) {
  const r = path.relative(rutaReal(carpeta), rutaReal(ruta));
  if (r === '' || r === '..' || r.startsWith(`..${path.sep}`) || path.isAbsolute(r)) return null;
  return r.split(path.sep).join('/');
}
