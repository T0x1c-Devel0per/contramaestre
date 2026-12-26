// Busca datos que no deberían publicarse: llaves, correos, teléfonos, rutas de un equipo, archivos de llaves como .env
// y el valor de las variables de entorno de este equipo que parezcan un secreto.
//   node .contramaestre/revisar.mjs [carpeta]
// Mira los archivos y todo el historial de git. No usa la red y nunca muestra el valor: dice archivo, línea y tipo.
// Lo que sea a propósito se permite uno por uno en .contramaestre/permitidos.json:
//   [{ "archivo": "...", "tipo": "...", "huella": "...", "razon": "..." }]
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tiposSensibles } from './puente/privacidad.mjs';

const RUTAS = [/[A-Za-z]:[\\/]+Users[\\/]+(?![<{$%])[\w.-]+/i, /(?:(?<![\w.~-])|(?<![\w-])-[A-Za-z]|(?<![\w.~-])(?:\/(?:mnt|cygdrive|host_mnt))?\/[a-z]|(?<![\w.~-])\/Volumes\/[^/\n]{1,60})\/(?:home|Users)\/(?![<{$])[A-Za-z][\w.-]{0,60}\//]; // no "src/home/..."
// Comprimidos, Word, Excel, PDF: por dentro van apretados y aquí no se abren.
const CERRADO = /^(PK\x03\x04|\x1f\x8b|%PDF|7z\xbc\xaf|Rar!|BZh|\xfd7zXZ|\x28\xb5\x2f\xfd|\xd0\xcf\x11\xe0)/;
const SALTA = new Set(['.git', 'node_modules']);
const huella = (s) => crypto.createHash('sha256').update(s.trim()).digest('hex').slice(0, 12);
// Un archivo de ejemplo sí se publica, y por eso se lee como cualquier otro: sus valores tienen que ser inventados.
const LLAVERO = /^(\.env(\..+)?|.+\.env|env\.(local|prod\w*|dev\w*)|\.envrc|\.dev\.vars(\..+)?|\.netrc|\.pgpass|\.git-credentials|credentials(\.json)?|secrets?\.(json|ya?ml|toml)|service-account.*\.json|id_(rsa|dsa|ecdsa|ed25519)|settings\.local\.json|.+\.(pem|key|p12|pfx|jks|keystore))$/i;
export const esLlavero = (n) => LLAVERO.test(n) && !/\.(example|ejemplo|sample)$/i.test(n);

/** Valores de este equipo que no deben salir: variables con nombre de secreto y el nombre del equipo. No se muestran. */
export function valoresDelEquipo(env = process.env, equipo = os.hostname()) {
  const s = Object.entries(env).filter(([k, v]) => /KEY|TOKEN|SECRET|PASS|CLAVE|CREDENTIAL|AUTH/i.test(k) && String(v).length >= 8 && !/^(true|false)$/i.test(v) && !/[\\/]/.test(v)).map(([, v]) => v);
  if (equipo.length >= 6 && !/^localhost/i.test(equipo)) s.push(equipo);
  return [...new Set(s.map((v) => v.toLowerCase()))];
}

/**
 * Lo que se puede leer de un archivo. Windows PowerShell guarda en UTF-16 lo que se manda con ">".
 * De un binario se saca el texto suelto, donde suelen ir los datos escondidos, con los ceros y sin ellos.
 */
export function leerTexto(bytes) {
  const [a, b] = bytes;
  if (a === 0xff && b === 0xfe) return { texto: bytes.toString('utf16le'), conLineas: true };
  if (a === 0xfe && b === 0xff) return { texto: Buffer.from(bytes.subarray(0, bytes.length - (bytes.length % 2))).swap16().toString('utf16le'), conLineas: true };
  if (!bytes.includes(0)) return { texto: bytes.toString('utf8'), conLineas: true };
  const suelto = (s) => s.replace(/[^\x20-\x7e]+/g, '\n');
  const crudo = bytes.toString('latin1');
  return { texto: `${suelto(crudo)}\n${suelto(crudo.replace(/\0/g, ''))}`, conLineas: false };
}

/**
 * Un nombre de archivo, rama o etiqueta se mira de dos formas: tal cual, para no partir una llave, y con los guiones
 * como espacios, para reconocer un teléfono. Una fecha no es un teléfono.
 */
export function tiposDelNombre(nombre, valores = []) {
  const tal = revisarTexto(nombre, valores).map((x) => x.tipo).filter((x) => x !== 'teléfono');
  const suelto = revisarTexto(nombre.replace(/\d{4}-\d{2}-\d{2}(-\d{4})?/g, ' ').replace(/[/_-]+/g, ' '), valores).map((x) => x.tipo);
  return [...new Set([...tal, ...suelto])];
}

export function revisarTexto(texto, valores = []) {
  const s = [];
  String(texto).split(/\r?\n/).forEach((l, i) => {
    const tipos = tiposSensibles(l);
    if (RUTAS.some((r) => r.test(l))) tipos.push('ruta de un equipo');
    if (valores.length && valores.some((v) => l.toLowerCase().includes(v))) tipos.push('valor de una variable de este equipo');
    for (const tipo of tipos) s.push({ linea: i + 1, tipo, huella: huella(l) });
  });
  return s;
}

function permisos(carpeta) {
  const f = path.join(carpeta, '.contramaestre', 'permitidos.json');
  if (!fs.existsSync(f)) return [];
  const p = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (!Array.isArray(p) || p.some((x) => !x.archivo || !x.tipo || !x.huella || !x.razon)) {
    throw new Error('permitidos.json está mal: cada permiso lleva archivo, tipo, huella y razon.');
  }
  return p;
}

export function revisarCarpeta(carpeta, { env = process.env, equipo = os.hostname() } = {}) {
  const valores = valoresDelEquipo(env, equipo);
  const libres = new Set(permisos(carpeta).map((p) => `${p.archivo}|${p.tipo}|${p.huella}`));
  const hallazgos = [];
  const cerrados = new Set();
  const pon = (donde, archivo, linea, tipo, h) => {
    if (!libres.has(`${archivo}|${tipo}|${h}`)) hallazgos.push({ donde, archivo, linea, tipo, huella: h });
  };
  const unArchivo = (donde, rel, bytes) => {
    for (const tipo of tiposDelNombre(rel, valores)) pon(donde, rel, 0, `en el nombre: ${tipo}`, huella(rel));
    if (esLlavero(path.posix.basename(rel))) return pon(donde, rel, 0, 'archivo de llaves', huella(rel));
    if (CERRADO.test(bytes.subarray(0, 8).toString('latin1'))) cerrados.add(rel);
    const { texto, conLineas } = leerTexto(bytes);
    for (const x of revisarTexto(texto, valores)) pon(donde, rel, conLineas ? x.linea : 0, x.tipo, x.huella);
  };

  const git = (args, extra = {}) => execFileSync('git', args, { cwd: carpeta, maxBuffer: 1e9, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }, ...extra }); // sin red
  let conGit = true;
  try {
    git(['rev-parse', '--git-dir']);
  } catch (e) {
    if (e.code === 'ENOENT') throw new Error('No encontré git, así que no puedo mirar el historial.');
    conGit = false;
  }

  // Un archivo de llaves que git ignora no se publica: es donde deben estar las llaves.
  const ignorado = (rel) => {
    if (!conGit) return false;
    try {
      git(['check-ignore', '-q', '--', rel]);
      return true;
    } catch {
      return false;
    }
  };
  let nArchivos = 0;
  const andar = (rel) => {
    for (const e of fs.readdirSync(path.join(carpeta, rel), { withFileTypes: true })) {
      if (SALTA.has(e.name)) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) andar(r);
      else if (e.isSymbolicLink()) unArchivo('enlace', r, Buffer.from(fs.readlinkSync(path.join(carpeta, r))));
      else if (e.isFile()) {
        nArchivos++;
        if (esLlavero(e.name)) {
          if (!ignorado(r)) pon('archivo', r, 0, 'archivo de llaves', huella(r));
        } else unArchivo('archivo', r, fs.readFileSync(path.join(carpeta, r)));
      }
    }
  };
  andar('');
  if (!nArchivos) throw new Error('La carpeta está vacía.');

  let nCommits = 0;
  let nVersiones = 0;
  let recortado = false;
  if (conGit) {
    recortado = git(['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim() === 'true';
    const commits = git(['log', '--all', '--format=%h%x00%an%x00%cn%x00%ae%x00%ce%x00%B%x01'], { encoding: 'utf8' }).split('\x01').map((x) => x.trim()).filter(Boolean);
    nCommits = commits.length;
    for (const c of commits) {
      const [h, autor, guardo, correoAutor, correoGuardo, mensaje] = c.split('\0');
      for (const v of new Set([autor, guardo, correoAutor, correoGuardo])) for (const x of revisarTexto(v, valores)) pon(`commit ${h}`, '(autor)', 0, x.tipo, x.huella);
      for (const x of revisarTexto(mensaje, valores)) pon(`commit ${h}`, '(mensaje)', x.linea, x.tipo, x.huella);
    }
    // Los nombres de ramas y etiquetas también se suben, y una etiqueta anotada trae autor y mensaje.
    const refs = git(['for-each-ref', '--format=%(refname)%00%(objecttype)%00%(taggername)%00%(taggeremail)%00%(contents)%01'], { encoding: 'utf8' }).split('\x01').map((x) => x.trim()).filter(Boolean);
    for (const r of refs) {
      const [ref, clase, autor, correo, mensaje] = r.split('\0');
      const nombre = ref.replace(/^refs\/(heads|tags|remotes)\//, '');
      for (const tipo of tiposDelNombre(nombre, valores)) pon('rama o etiqueta', '(nombre)', 0, tipo, huella(nombre));
      if (clase !== 'tag') continue;
      for (const v of [autor, correo.replace(/^<|>$/g, '')]) for (const x of revisarTexto(v, valores)) pon('etiqueta', '(autor)', 0, x.tipo, x.huella);
      for (const x of revisarTexto(mensaje, valores)) pon('etiqueta', '(mensaje)', x.linea, x.tipo, x.huella);
    }
    const lista = git(['rev-list', '--all', '--objects'], { encoding: 'utf8' }).trim().split('\n').filter((l) => l.length > 41);
    if (lista.length) {
      const lote = git(['cat-file', '--batch'], { input: `${lista.map((l) => l.slice(0, 40)).join('\n')}\n` });
      let i = 0;
      for (const l of lista) {
        const fin = lote.indexOf(10, i);
        const [, tipo, tam] = lote.subarray(i, fin).toString().split(' ');
        if (!tam) throw new Error('git no entregó una versión del historial.');
        if (tipo === 'blob') {
          nVersiones++;
          unArchivo(`historial ${l.slice(0, 7)}`, l.slice(41), lote.subarray(fin + 1, fin + 1 + Number(tam)));
        }
        i = fin + 2 + Number(tam);
      }
    }
  }
  return { hallazgos, nArchivos, nCommits, nVersiones, conGit, recortado, cerrados: [...cerrados] };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(import.meta.filename)) {
  try {
    const r = revisarCarpeta(path.resolve(process.argv[2] ?? '.'));
    for (const x of r.hallazgos.slice(0, 50)) console.log(`${x.donde} · ${x.archivo}${x.linea ? `:${x.linea}` : ''} · ${x.tipo} · huella ${x.huella}`);
    if (r.hallazgos.length > 50) console.log(`… y ${r.hallazgos.length - 50} más.`);
    console.log(`Miré ${r.nArchivos} archivos${r.conGit ? `, ${r.nVersiones} versiones del historial y ${r.nCommits} commits` : '. No hay git, así que no hay historial'}.`);
    if (r.cerrados.length) console.log(`No pude mirar dentro de ${r.cerrados.length} archivos comprimidos, de Office o PDF. Ábrelos tú: ${r.cerrados.slice(0, 10).join(', ')}${r.cerrados.length > 10 ? '…' : ''}`);
    if (r.recortado) console.log('Ojo: este historial está recortado, así que hay versiones que no pude mirar. Tráelo completo con "git fetch --unshallow" y repite.');
    console.log(r.hallazgos.length ? `No publiques todavía: ${r.hallazgos.length} datos por revisar.` : r.recortado ? 'En lo que pude mirar no encontré nada, pero no lo des por bueno.' : 'No encontré datos de los tipos que reconozco.');
    process.exitCode = r.hallazgos.length ? 1 : r.recortado ? 2 : 0;
  } catch (e) {
    console.log(`No pude revisar, así que no lo des por bueno. ${e instanceof SyntaxError ? 'permitidos.json no se puede leer.' : e.message}`);
    process.exitCode = 2;
  }
}
