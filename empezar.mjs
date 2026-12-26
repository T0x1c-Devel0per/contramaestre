// Arma el equipo en una carpeta: pregunta, muestra lo que va a crear y solo escribe si dices que sí.
//   node empezar.mjs
//   node empezar.mjs --respuestas respuestas.json [--si]     (sin preguntas; --si acepta la lista)
// No instala paquetes, no usa la red y no cambia ningún archivo que ya exista.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const AQUI = import.meta.dirname;
const EQUIPO = path.join(AQUI, 'equipo');
const VERSION_MINIMA = [2, 1, 295];
const RESERVADOS = new Set(['gerente', 'revisor', 'redactor-de-encargos', 'explore', 'principal', 'plan', 'general-purpose', 'claude']);
// Git puede cambiar los saltos de línea al guardar. Eso no cuenta como un cambio del dueño.
export const huella = (t) => crypto.createHash('sha256').update(String(t).replace(/\r\n/g, '\n')).digest('hex');
class Aviso extends Error {}

const limpia = (s, max = 300) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[{}`]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
export const apodo = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** "Editor: escribe las hojas; Contador: lleva las cuentas" → lista de cargos. */
export function leerCargos(valor) {
  const lista = (Array.isArray(valor) ? valor : String(valor ?? '').split(';')).map((x) => {
    const [nombre, ...que] = typeof x === 'string' ? x.split(':') : [x.nombre, x.hace];
    return { nombre: limpia(nombre, 60), hace: limpia(que.join(':')) };
  }).filter((c) => c.nombre);
  if (!lista.length) lista.push({ nombre: 'Desarrollador(a)', hace: 'escribe, prueba y documenta código.' });
  if (lista.length > 5) throw new Aviso('Empieza con cinco cargos o menos. Cada uno gasta su propio cupo.');
  const vistos = new Set();
  for (const c of lista) {
    c.id = apodo(c.nombre);
    c.hace ||= `hace el trabajo de ${c.nombre}`;
    if (!/[.!?…]$/.test(c.hace)) c.hace += '.';
    if (!c.id) throw new Aviso(`El cargo "${c.nombre}" necesita al menos una letra o un número.`);
    if (RESERVADOS.has(c.id) || vistos.has(c.id)) throw new Aviso(`El cargo "${c.nombre}" repite un nombre que ya usa el equipo. Ponle otro.`);
    vistos.add(c.id);
  }
  return lista;
}

const hayAlgo = (r) => fs.existsSync(r) && (!fs.statSync(r).isDirectory() || fs.readdirSync(r).length > 0);

/** La carpeta como la escribe una persona: con comillas pegadas o con "~", que es su carpeta personal. */
export function rutaEscrita(valor) {
  const r = String(valor ?? '').trim().replace(/^(["'])(.*)\1$/, (_, comilla, adentro) => adentro).trim();
  if (/^~(?=$|[\\/])/.test(r)) return path.join(os.homedir(), r.slice(1));
  // La terminal cambia estas formas por una ruta; un programa no. Tomarlas al pie de la letra crearía una carpeta con ese nombre.
  if (/^~|^\$|%\w+%/.test(r)) throw new Aviso('Escribe la ruta completa de la carpeta, sin atajos como $HOME o %USERPROFILE%.');
  if (!r) throw new Aviso('Falta la carpeta. No escribí nada.');
  return path.resolve(r);
}

/** Decide qué se crea y dónde. No escribe nada. */
export function planear({ negocio, dueno, idioma, cargos, carpeta }) {
  const destino = rutaEscrita(carpeta);
  if (destino === AQUI || destino.startsWith(AQUI + path.sep)) throw new Aviso('Escoge una carpeta fuera de esta plantilla.');
  // Lo que hay en la carpeta personal de Claude Code vale para todos los proyectos de la persona, y las de más arriba también se heredan.
  const real = (d) => (fs.existsSync(d) ? fs.realpathSync.native(d) : d).toLowerCase();
  const casa = real(os.homedir());
  if (casa === real(destino) || casa.startsWith(real(destino).replace(/[\\/]+$/, '') + path.sep)) throw new Aviso('Esa es tu carpeta personal, o una que la contiene: ahí el equipo valdría para todos tus proyectos. Escoge una carpeta adentro, por ejemplo ~/mi-equipo.');
  if (fs.existsSync(destino) && !fs.statSync(destino).isDirectory()) throw new Aviso('Eso es un archivo, no una carpeta.');
  const en = (r) => path.join(destino, r);
  if (fs.existsSync(en('.contramaestre'))) throw new Aviso('En esa carpeta ya hay un equipo instalado. Quítalo primero con quitar.mjs.');

  const datos = { NEGOCIO: limpia(negocio) || 'sin describir', DUENO: limpia(dueno, 80) || 'el dueño', IDIOMA: limpia(idioma, 40) || 'español', CARGOS: cargos.map((c) => c.id).join(', '), LISTA_CARGOS: cargos.map((c) => `- \`${c.id}\` (${c.nombre}): ${c.hace}`).join('\n') };
  const lee = (f) => fs.readFileSync(path.join(EQUIPO, f), 'utf8').replace(/\r\n/g, '\n');
  const llena = (t, extra = {}) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => ({ ...datos, ...extra })[k] ?? '');
  const archivos = [];
  const pon = (ruta, contenido) => archivos.push({ ruta, contenido });

  pon('.claude/rules/contramaestre.md', llena(lee('reglas.md')));
  for (const a of ['gerente', 'redactor-de-encargos', 'revisor']) pon(`.claude/agents/${a}.md`, llena(lee(`agentes/${a}.md`)));
  for (const c of cargos) {
    pon(`.claude/agents/${c.id}.md`, llena(lee('agentes/cargo.md'), { CARGO: c.id, CARGO_NOMBRE: c.nombre, CARGO_QUE_HACE: c.hace, CARGO_DESCRIPCION: JSON.stringify(`${c.nombre}: ${c.hace} Trabaja con un encargo de encargos/.`) }));
  }
  // Los ajustes que ya existan no se tocan: los del equipo quedan aparte y se suman con un comando.
  const aparte = fs.existsSync(en('.claude/settings.json')) || fs.existsSync(en('.mcp.json'));
  pon(aparte ? '.contramaestre/ajustes.json' : '.claude/settings.json', lee('ajustes.json'));
  pon(aparte ? '.contramaestre/mcp.json' : '.mcp.json', lee('mcp.json'));
  for (const f of ['candados/comun.mjs', 'candados/encargo.mjs', 'candados/escribir.mjs', 'candados/quien.mjs', 'puente/servidor.mjs', 'puente/coordinacion.mjs', 'puente/candado.mjs', 'puente/privacidad.mjs', 'revisar.mjs']) pon(`.contramaestre/${f}`, lee(f));
  pon('.contramaestre/quitar.mjs', fs.readFileSync(path.join(AQUI, 'quitar.mjs'), 'utf8').replace(/\r\n/g, '\n'));
  pon('.contramaestre/.gitignore', 'datos/\n');
  pon('encargos/LEEME.md', lee('encargos/LEEME.md'));
  pon('estado/estado.md', lee('estado/estado.md'));

  const choques = [...archivos.map((a) => a.ruta).filter((r) => fs.existsSync(en(r))), ...['encargos', 'estado', 'archivo'].filter((r) => hayAlgo(en(r))).map((r) => `${r}/`)];
  if (choques.length) throw new Aviso(`No escribí nada, porque ya existe: ${[...new Set(choques)].join(', ')}. Cámbiale el nombre o escoge otra carpeta.`);
  return { destino, archivos, aparte, comando: aparte ? 'claude --settings .contramaestre/ajustes.json --mcp-config .contramaestre/mcp.json' : 'claude' };
}

/** Escribe lo planeado. Si algo falla a mitad de camino, borra lo que alcanzó a crear. */
export function instalar({ destino, archivos }) {
  const creados = [];
  const carpetas = [];
  const madre = (d) => {
    if (fs.existsSync(d)) return;
    madre(path.dirname(d));
    fs.mkdirSync(d);
    carpetas.push(d);
  };
  try {
    for (const a of archivos) {
      const f = path.join(destino, a.ruta);
      madre(path.dirname(f));
      fs.writeFileSync(f, a.contenido, { encoding: 'utf8', flag: 'wx' });
      creados.push(f);
    }
    const dentro = carpetas.map((d) => path.relative(destino, d).split(path.sep).join('/')).filter((d) => d && !d.startsWith('..'));
    const registro = { version: 1, archivos: archivos.map((a) => ({ ruta: a.ruta, huella: huella(a.contenido) })), carpetas: dentro };
    const f = path.join(destino, '.contramaestre', 'instalado.json');
    fs.writeFileSync(f, `${JSON.stringify(registro, null, 2)}\n`, { flag: 'wx' });
  } catch (e) {
    for (const f of creados.reverse()) fs.rmSync(f, { force: true });
    for (const d of carpetas.reverse()) try { fs.rmdirSync(d); } catch { /* no quedó vacía */ }
    throw e;
  }
}

function revisarVersion() {
  // En Windows, el que se instala con npm es un claude.cmd, y ese solo se encuentra pasando por la consola.
  const r = spawnSync('claude --version', { shell: true, cwd: os.homedir(), encoding: 'utf8', timeout: 15_000 });
  const v = /(\d+)\.(\d+)\.(\d+)/.exec(r.stdout ?? '')?.slice(1).map(Number);
  if (!v) return `No encontré Claude Code en la terminal. Necesitas la versión ${VERSION_MINIMA.join('.')} o una más nueva.`;
  const vieja = v.reduce((d, n, i) => d || n - VERSION_MINIMA[i], 0) < 0;
  return vieja ? `Tienes Claude Code ${v.join('.')}. Actualízalo: con una versión anterior a la ${VERSION_MINIMA.join('.')}, los candados no frenan si fallan.` : null;
}

async function principal() {
  const args = process.argv.slice(2);
  const iR = args.indexOf('--respuestas');
  const lineas = [];
  let avisar = null;
  let cerrado = false;
  let rl = null;
  const pregunta = async (texto) => {
    if (!rl) {
      rl = readline.createInterface({ input: process.stdin });
      rl.on('line', (l) => { lineas.push(l); avisar?.(); });
      rl.on('close', () => { cerrado = true; avisar?.(); });
    }
    process.stdout.write(`${texto} `);
    while (!lineas.length && !cerrado) await new Promise((r) => { avisar = r; });
    if (!lineas.length) throw new Aviso('Se acabaron las respuestas. No escribí nada.');
    return lineas.shift().trim();
  };

  try {
    let r;
    if (iR >= 0) r = JSON.parse(fs.readFileSync(args[iR + 1], 'utf8'));
    else {
      console.log('Cinco preguntas. Las respuestas se quedan en este equipo.\n');
      r = {
        negocio: await pregunta('1. ¿Qué hace tu negocio o proyecto? (una frase)\n >'),
        dueno: await pregunta('2. ¿Cómo quieres que te llamen?\n >'),
        idioma: await pregunta('3. ¿En qué idioma te hablan? (Enter: español)\n >'),
        cargos: await pregunta('4. ¿Qué cargos necesitas? Uno alcanza para empezar.\n    Así: Editor: escribe las hojas; Contador: lleva las cuentas   (Enter: Desarrollador(a))\n >'),
        carpeta: await pregunta('5. ¿En qué carpeta? Puede ser nueva o de un proyecto que ya tengas.\n >'),
      };
    }
    const plan = planear({ ...r, cargos: leerCargos(r.cargos) });

    console.log(`\nVoy a crear ${plan.archivos.length + 1} archivos en ${plan.destino}:`);
    for (const a of plan.archivos) console.log(`  ${a.ruta}`);
    console.log('  .contramaestre/instalado.json');
    if (plan.aparte) console.log('\nYa tienes ajustes de Claude Code ahí. No los toco: los del equipo quedan aparte.');
    console.log('\nEn tu equipo van a correr cuatro programas, todos locales y sin red: tres candados (encargo, escribir y quien) y el puente de reservas.');
    const aviso = revisarVersion();
    if (aviso) console.log(`\nOjo: ${aviso}`);
    if (!args.includes('--si')) {
      const si = await pregunta('\n¿Los creo? (sí / no)\n >');
      if (!/^(s|si|sí|y|yes)$/i.test(si)) throw new Aviso('No escribí nada.');
    }
    instalar(plan);
    console.log(`\nListo. Ahora:\n  1. Entra a la carpeta:  cd "${plan.destino}"\n  2. Abre el equipo:      ${plan.comando}\n  3. Claude Code te hace dos preguntas: si confías en la carpeta y si conectas "puente". Sin las dos no hay reservas ni archivo.\n  4. Pídele algo pequeño al gerente.`);
    if (plan.aparte) console.log('\nUsa siempre ese comando. Si abres solo "claude", no hay gerente ni candados.');
    console.log('\nPara quitarlo:  node .contramaestre/quitar.mjs');
  } catch (e) {
    console.log(`\n${e instanceof Aviso ? e.message : e instanceof SyntaxError ? 'El archivo de respuestas no es un JSON válido. No escribí nada.' : ['EINVAL', 'ENOENT', 'EACCES', 'EPERM', 'ENOTDIR'].includes(e.code) ? `No pude crear esa carpeta o leer el archivo (${e.code}). Escribe la ruta completa, sin símbolos raros, de un sitio donde puedas guardar.` : `No se pudo: ${e.message}`}`);
    process.exitCode = 1;
  } finally {
    rl?.close();
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(import.meta.filename)) await principal();
