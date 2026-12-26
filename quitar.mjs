// Quita el equipo de una carpeta: borra solo lo que instaló y nadie cambió.
//   node .contramaestre/quitar.mjs            (desde la carpeta del proyecto)
//   node quitar.mjs <carpeta> [--si]
// No borra tus encargos, lo que hay en archivo/, la memoria del gerente ni un archivo que hayas cambiado.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const args = process.argv.slice(2);
const pedida = args.find((a) => !a.startsWith('--'));
const instaladoAqui = path.basename(import.meta.dirname) === '.contramaestre';
const carpeta = path.resolve(pedida ?? (instaladoAqui ? path.join(import.meta.dirname, '..') : '.'));
const en = (r) => path.join(carpeta, r);
const huella = (f) => crypto.createHash('sha256').update(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')).digest('hex'); // git puede cambiar los saltos de línea
const segura = (r) => typeof r === 'string' && r && !path.isAbsolute(r) && !/^[A-Za-z]:/.test(r) && !r.split(/[\\/]/).includes('..');
const fin = (texto, codigo) => new Promise(() => process.stdout.write(`${texto}\n`, () => process.exit(codigo)));

let registro;
try {
  registro = JSON.parse(fs.readFileSync(en('.contramaestre/instalado.json'), 'utf8'));
} catch {
  await fin(`No encontré un equipo instalado en ${carpeta}. No borré nada.`, 1);
}
const rutas = [...(registro.archivos ?? []).map((a) => a.ruta), ...(registro.carpetas ?? [])];
if (!rutas.length || !rutas.every(segura)) await fin('El registro de lo instalado está dañado. No borré nada.', 1);

const borrar = [];
const dejar = [];
for (const a of registro.archivos) {
  if (!fs.existsSync(en(a.ruta))) continue;
  (huella(en(a.ruta)) === a.huella ? borrar : dejar).push(a.ruta);
}
console.log(`Voy a borrar ${borrar.length + 1} archivos de ${carpeta}, y las reservas y entregas en curso:`);
for (const r of borrar) console.log(`  ${r}`);
console.log('  .contramaestre/instalado.json');

if (!args.includes('--si')) {
  const rl = readline.createInterface({ input: process.stdin });
  process.stdout.write('\n¿Los borro? (sí / no)\n > ');
  const r = await new Promise((ok) => {
    rl.once('line', ok);
    rl.once('close', () => ok(''));
  });
  rl.close();
  if (!/^(s|si|sí|y|yes)$/i.test(r.trim())) await fin('No borré nada.', 1);
}

for (const r of borrar) fs.rmSync(en(r));
fs.rmSync(en('.contramaestre/datos'), { recursive: true, force: true });
fs.rmSync(en('.contramaestre/instalado.json'));
// Las carpetas que creó la instalación se borran solo si quedaron vacías, de la más honda a la de arriba.
for (const c of [...registro.carpetas].sort((a, b) => b.split('/').length - a.split('/').length)) {
  try {
    fs.rmdirSync(en(c));
  } catch {
    // No existe o todavía tiene algo tuyo.
  }
}

console.log('\nListo. El equipo ya no está.');
if (dejar.length) console.log(`Dejé esto porque lo cambiaste:\n${dejar.map((r) => `  ${r}`).join('\n')}`);
const tuyo = ['encargos', 'archivo', 'estado', '.claude/agent-memory'].filter((c) => fs.existsSync(en(c)) && fs.readdirSync(en(c)).length);
if (tuyo.length) console.log(`Tu trabajo sigue en: ${tuyo.map((c) => `${c}/`).join(', ')}.`);
console.log('Tus conversaciones las guarda Claude Code en tu carpeta personal. Esas no las toco.');
