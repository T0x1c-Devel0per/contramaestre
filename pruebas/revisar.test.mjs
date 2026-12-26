// Los datos de estas pruebas se inventan al correr: así el archivo no trae nada con forma de llave ni de teléfono.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { motivoDeBloqueo, tiposSensibles } from '../equipo/puente/privacidad.mjs';
import { esLlavero, leerTexto, revisarCarpeta, revisarTexto, tiposDelNombre, valoresDelEquipo } from '../equipo/revisar.mjs';

const azar = (n, abc = 'abcdefghjkmnpqrstuvwxyz23456789') => Array.from({ length: n }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
const num = (n) => `6${azar(n - 1, [...Array(10).keys()].join(''))}`;
const correo = () => [azar(8), `${azar(6)}.com`].join('@');
const llave = () => ['ghp', azar(36)].join('_');
const PLANTILLA = path.resolve(import.meta.dirname, '..');
const NADA = { env: {}, equipo: 'x' };
const encuentra = (d, tipo) => assert.ok(revisarCarpeta(d, NADA).hallazgos.some((x) => x.tipo.includes(tipo)), `no encontró: ${tipo}`);
const grupos = (d, partes, sep) => { let i = 0; return partes.map((k) => d.slice(i, (i += k))).join(sep); };

function temporal(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'revisar-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }));
  return d;
}
function repo(t) {
  const d = temporal(t);
  const env = { ...process.env, GIT_AUTHOR_NAME: 'x', GIT_COMMITTER_NAME: 'x', GIT_AUTHOR_EMAIL: 'x@example.com', GIT_COMMITTER_EMAIL: 'x@example.com' };
  // git('add', '-A') o git(['add', '-A'], { VARIABLE: 'x' })
  const git = (...a) => {
    const [args, mas] = Array.isArray(a[0]) ? a : [a];
    return execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: d, env: { ...env, ...mas }, stdio: 'pipe' });
  };
  git('init', '-q');
  const guarda = (f, x, m = 'cambio') => {
    fs.writeFileSync(path.join(d, f), x);
    git('add', '-A');
    git('commit', '-q', '--no-gpg-sign', '-m', m);
  };
  guarda('LEEME.md', 'Nada raro.\n');
  return { d, git, guarda };
}

test('privacidad: reconoce llaves, correos y teléfonos, y no se confunde con fechas ni versiones', () => {
  for (const s of [`sk-${azar(40)}`, `ghp_${azar(36)}`, `password = "${azar(14)}7"`, ['-----BEGIN', 'PRIVATE KEY-----'].join(' ')]) assert.deepEqual(tiposSensibles(s), ['llave']);
  assert.deepEqual(tiposSensibles(`escribe a ${correo()}`), ['correo']);
  for (const s of [num(10), grupos(num(10), [3, 3, 4], ' '), grupos(num(10), [3, 3, 2, 2], '.'), grupos(num(9), [3, 2, 2, 2], ' '), `+44 ${num(10)}`, `tel:+${num(11)}`]) assert.deepEqual(tiposSensibles(s), ['teléfono'], 'grupo');
  for (const s of ['2030-01-15 10:30', '2.1.295', '192.168.100.200', 'Node 22, 24 y 26', 'nadie@example.com', '1.000.000', 'token: string', 'const clave = process.env.CLAVE_DEL_SERVICIO']) assert.deepEqual(tiposSensibles(s), [], s);
});

test('privacidad: el puente es más estricto: tampoco deja números largos ni archivos de llaves', () => {
  assert.equal(motivoDeBloqueo('Quedó la hoja, 3 de 3 puntos.'), null);
  assert.ok(motivoDeBloqueo(`pedido ${num(8)}`));
  assert.ok(motivoDeBloqueo('leí el .env'));
});

test('revisar: lo encuentra en un archivo, en su nombre, en el historial, en un mensaje y en el autor, sin mostrarlo', (t) => {
  for (const siembra of [
    ({ guarda }, v) => guarda('a.md', v),
    ({ guarda }, v) => guarda(`${v}.md`, 'x'),
    ({ guarda }, v) => { guarda('a.md', v); guarda('a.md', 'limpio'); },
    ({ guarda }, v) => guarda('a.md', 'x', `para ${v}`),
    ({ git }, v) => git('-c', 'user.name=x', '-c', `user.email=${v}`, 'commit', '-q', '--no-gpg-sign', '--allow-empty', `--author=x <${v}>`, '-m', 'y'),
    ({ d }, v) => fs.writeFileSync(path.join(d, 'suelto.md'), v),
  ]) {
    const r = repo(t);
    const v = correo();
    siembra(r, v);
    const { hallazgos } = revisarCarpeta(r.d);
    assert.ok(hallazgos.some((x) => x.tipo.includes('correo')), siembra.toString());
    // Si el dato está en el nombre del archivo, hay que decir cuál es para poder arreglarlo.
    assert.equal(JSON.stringify(hallazgos.map(({ archivo, ...x }) => x)).includes(v), false);
  }
});

test('revisar: un .env que git ignora está bien; uno guardado, no', (t) => {
  const { d, git, guarda } = repo(t);
  guarda('.gitignore', '.env\n');
  fs.writeFileSync(path.join(d, '.env'), `X=${azar(20)}`);
  assert.deepEqual(revisarCarpeta(d).hallazgos, []);
  git('add', '-f', '.env');
  git('commit', '-q', '--no-gpg-sign', '-m', 'z');
  assert.ok(revisarCarpeta(d).hallazgos.some((x) => x.tipo === 'archivo de llaves'));
});

test('revisar: un permiso vale para esa línea; si cambia, se cae. Sin razón, no vale', (t) => {
  const { d } = repo(t);
  const f = path.join(d, 'contacto.md');
  fs.writeFileSync(f, `Escribe a ${correo()}`);
  const [h] = revisarCarpeta(d).hallazgos;
  fs.mkdirSync(path.join(d, '.contramaestre'));
  const permite = (razon) => fs.writeFileSync(path.join(d, '.contramaestre', 'permitidos.json'), JSON.stringify([{ archivo: h.archivo, tipo: h.tipo, huella: h.huella, razon }]));
  permite('Es el correo público del negocio.');
  assert.deepEqual(revisarCarpeta(d).hallazgos, []);
  fs.writeFileSync(f, `Escribe a ${correo()}`);
  assert.equal(revisarCarpeta(d).hallazgos.length, 1);
  permite('');
  assert.throws(() => revisarCarpeta(d), /razon/);
});

test('revisar: una carpeta vacía no se da por buena', (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vacia-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  assert.throws(() => revisarCarpeta(d), /vacía/);
});

test('privacidad: una línea de .env y una dirección con clave son llaves; los ejemplos, no', () => {
  const v = azar(14);
  for (const s of [`SERVICIO_TOKEN=${v}`, `export DB_PASSWORD="${v}"`, `  MI_API_KEY = ${v}`, `texto\nCLAVE_DEL_PAGO=${v}`, `TOKEN=${v}`, `MI_PIN=${v}`, `postgres://ana:${v}@localhost/base`]) assert.deepEqual(tiposSensibles(s), ['llave']);
  for (const s of ['SERVICIO_TOKEN=', 'SERVICIO_TOKEN=valor-de-ejemplo', 'SERVICIO_TOKEN=${OTRA}', 'MAX_TOKENS=4096', 'SHIPPING=direccion-larga', 'https://example.com/a:b', '']) assert.deepEqual(tiposSensibles(s), [], s);
  assert.deepEqual(tiposSensibles(null), []);
});

test('revisar: conoce los archivos de llaves, y deja los de ejemplo', () => {
  for (const f of ['.env', '.env.local', 'servicio.env', '.envrc', '.dev.vars', 'credentials.json', 'secrets.yml', 'id_ed25519', 'x.pem', 'settings.local.json', '.git-credentials']) assert.equal(esLlavero(f), true, f);
  for (const f of ['.env.example', '.env.ejemplo', 'entorno.md', 'environment.ts', 'llaves.md', 'settings.json', 'key.md']) assert.equal(esLlavero(f), false, f);
});

test('revisar: encuentra el valor de una variable de este equipo en archivos, nombres e historial, sin mostrarlo', (t) => {
  const v = azar(12);
  const opciones = { env: { ALGO_TOKEN: v, HOME: '/x', OTRA_KEY: 'corta', CAMINO_AUTH: '/usr/bin/algo' }, equipo: 'equipo-de-eli' };
  assert.deepEqual(valoresDelEquipo(opciones.env, opciones.equipo), [v, 'equipo-de-eli']);
  assert.deepEqual(valoresDelEquipo({}, 'localhost'), []);
  for (const siembra of [
    ({ guarda }) => guarda('a.md', `x ${v.toUpperCase()} y`),
    ({ guarda }) => guarda(`${v}.md`, 'x'),
    ({ guarda }) => { guarda('a.md', v); guarda('a.md', 'limpio'); },
    ({ guarda }) => guarda('a.md', 'x', `usa ${v}`),
    ({ guarda }) => guarda('a.md', 'hecho en equipo-de-eli'),
  ]) {
    const r = repo(t);
    assert.deepEqual(revisarCarpeta(r.d, opciones).hallazgos, []);
    siembra(r);
    const { hallazgos } = revisarCarpeta(r.d, opciones);
    assert.ok(hallazgos.some((x) => x.tipo.includes('valor de una variable')), siembra.toString());
    assert.equal(JSON.stringify(hallazgos.map(({ archivo, ...x }) => x)).includes(v), false);
  }
});

test('revisar: un .env.example pasa si sus valores son inventados, y no pasa con uno de verdad', (t) => {
  const { d, guarda } = repo(t);
  guarda('.env.example', 'SERVICIO_API_KEY=\nOTRO_TOKEN=valor-de-ejemplo\n');
  assert.deepEqual(revisarCarpeta(d).hallazgos, []);
  guarda('.env.example', `SERVICIO_API_KEY=${azar(20)}\n`);
  assert.ok(revisarCarpeta(d).hallazgos.some((x) => x.tipo === 'llave'));
});

test('revisar: por consola sale con 0, 1 o 2, y no muestra el dato', (t) => {
  const programa = path.join(import.meta.dirname, '..', 'equipo', 'revisar.mjs');
  const correr = (d) => spawnSync(process.execPath, [programa, d], { encoding: 'utf8' });
  const { d } = repo(t);
  assert.equal(correr(d).status, 0);
  const v = correo();
  fs.writeFileSync(path.join(d, 'a.md'), v);
  const r = correr(d);
  assert.equal(r.status, 1);
  assert.equal(r.stdout.includes(v), false);
  fs.mkdirSync(path.join(d, '.contramaestre'));
  fs.writeFileSync(path.join(d, '.contramaestre', 'permitidos.json'), '[{');
  assert.equal(correr(d).status, 2);
  assert.equal(correr(path.join(d, 'no-existe')).status, 2);
});

test('revisar: también lee lo escondido en una imagen', (t) => {
  const { d } = repo(t);
  fs.writeFileSync(path.join(d, 'foto.png'), Buffer.concat([Buffer.from([0x89, 0x50, 0, 0, 1]), Buffer.from(`Author ${correo()}`), Buffer.from([0, 0])]));
  assert.ok(revisarCarpeta(d).hallazgos.some((x) => x.archivo === 'foto.png' && x.tipo === 'correo'));
});

test('revisar: lee un archivo UTF-16, que es lo que guarda ">" en Windows PowerShell', (t) => {
  const { d } = repo(t);
  fs.writeFileSync(path.join(d, 'notas.txt'), Buffer.from(`\ufeffla llave es ${llave()}\r\n`, 'utf16le'));
  encuentra(d, 'llave');
});

test('revisar: mira el mensaje y el correo de una etiqueta anotada', (t) => {
  const a = repo(t);
  a.git(['tag', '-a', 'v1', '-m', `con ${llave()}`]);
  encuentra(a.d, 'llave');
  const b = repo(t);
  b.git(['tag', '-a', 'v1', '-m', 'v1'], { GIT_COMMITTER_EMAIL: correo() });
  encuentra(b.d, 'correo');
});

test('revisar: mira los nombres de las ramas y el nombre del autor', (t) => {
  const a = repo(t);
  a.git(['branch', `arreglo-${llave()}`]);
  encuentra(a.d, 'llave');
  const b = repo(t);
  b.git(['commit', '-q', '--allow-empty', '-m', 'dos'], { GIT_AUTHOR_NAME: correo() });
  encuentra(b.d, 'correo');
});

test('revisar: avisa si el historial está recortado', (t) => {
  const { d, git } = repo(t);
  git(['commit', '-q', '--allow-empty', '-m', 'dos']);
  const s = path.join(temporal(t), 's');
  execFileSync('git', ['clone', '-q', '--depth', '1', `file://${d.startsWith('/') ? '' : '/'}${d.replaceAll('\\', '/')}`, s], { stdio: 'pipe' });
  const r = spawnSync(process.execPath, [path.join(PLANTILLA, 'equipo', 'revisar.mjs'), s], { encoding: 'utf8' });
  assert.match(r.stdout, /recortado|incompleto/i);
});

test('privacidad: si la primera clave de la línea es de ejemplo, mira la segunda', () => {
  assert.deepEqual(tiposSensibles(`token=ejemplo-12345, api_key=${azar(16)}7`), ['llave']);
});

test('privacidad: reconoce las llaves de otros servicios comunes', () => {
  const formas = {
    slack: `https://hooks.slack.com/services/T${azar(8).toUpperCase()}/B${azar(8).toUpperCase()}/${azar(24)}`,
    discord: `https://discord.com/api/webhooks/${azar(18, [...Array(10).keys()].slice(1).join(''))}/${azar(60)}`,
    stripe: ['whsec', azar(32)].join('_'),
    sendgrid: ['SG', azar(22), azar(43)].join('.'),
    gitlab: ['glpat', azar(20)].join('-'),
    huggingface: ['hf', azar(34)].join('_'),
    azure: `AccountKey=${crypto.randomBytes(64).toString('base64')}`,
    google: ['ya29', azar(60)].join('.'),
    aws: `aws_secret_access_key: ${azar(40)}`,
    basica: `Authorization: Basic ${Buffer.from(`ana:${azar(14)}`).toString('base64')}`,
  };
  assert.deepEqual(Object.keys(formas).filter((k) => !tiposSensibles(formas[k]).includes('llave')), []);
});

test('revisar: a un permiso no le puede faltar ninguno de sus cuatro datos', (t) => {
  const { d } = repo(t);
  fs.mkdirSync(path.join(d, '.contramaestre'));
  const bueno = { archivo: 'a', tipo: 'b', huella: 'c', razon: 'd' };
  for (const k of Object.keys(bueno)) {
    fs.writeFileSync(path.join(d, '.contramaestre', 'permitidos.json'), JSON.stringify([{ ...bueno, [k]: '' }]));
    assert.throws(() => revisarCarpeta(d, NADA), /permitidos\.json está mal/, k);
  }
});

test('privacidad: una fila de cantidades no es un teléfono', () => {
  assert.deepEqual(tiposSensibles('12000 45000 78000'), []);
});

test('revisar: lee UTF-16 de los dos órdenes, y también si viene sin marca o pegado a otro texto', (t) => {
  const v = correo();
  const le = Buffer.from(`uno\r\ndos ${v}`, 'utf16le');
  const be = Buffer.from(le).swap16();
  assert.deepEqual(leerTexto(Buffer.concat([Buffer.from([0xfe, 0xff]), be])), { texto: `\ufeffuno\r\ndos ${v}`, conLineas: true });
  for (const b of [Buffer.concat([Buffer.from([0xff, 0xfe]), le]), Buffer.concat([Buffer.from([0xfe, 0xff]), be]), le, be, Buffer.concat([Buffer.from('normal\n'), le]), Buffer.concat([Buffer.from([0xfe, 0xff]), be, Buffer.from([0])])]) {
    const d = temporal(t);
    fs.writeFileSync(path.join(d, 'a.txt'), b);
    encuentra(d, 'correo');
  }
});

test('revisar: una etiqueta sencilla o una rama con fecha no dan falsas alarmas, y un nombre con el dato no se muestra', (t) => {
  const { d, git } = repo(t);
  git('tag', 'v1.2.3');
  git('branch', 'arreglos/2030-01-15-hoja');
  git('tag', '-a', 'v2', '-m', 'Segunda versión');
  assert.deepEqual(revisarCarpeta(d, NADA).hallazgos, []);
  const v = llave();
  git('branch', v);
  assert.equal(JSON.stringify(revisarCarpeta(d, NADA).hallazgos).includes(v), false);
});

test('revisar: en un nombre reconoce una llave con guiones, un correo y un teléfono, y no una fecha', () => {
  assert.deepEqual(tiposDelNombre(`notas/${llave()}.md`), ['llave']);
  assert.deepEqual(tiposDelNombre(`arreglo-${['glpat', azar(20)].join('-')}`), ['llave']);
  assert.deepEqual(tiposDelNombre(`${correo()}.txt`), ['correo']);
  assert.deepEqual(tiposDelNombre(`cliente-${grupos(num(10), [3, 3, 4], '-')}.md`), ['teléfono']);
  assert.deepEqual(tiposDelNombre('archivo/2030-01-15-1430-hoja-e4a161a.md'), []);
});

test('revisar: con el historial recortado no da el visto bueno', (t) => {
  const { d, git } = repo(t);
  git('commit', '-q', '--allow-empty', '-m', 'dos');
  const s = path.join(temporal(t), 's');
  execFileSync('git', ['clone', '-q', '--depth', '1', `file://${d.startsWith('/') ? '' : '/'}${d.replaceAll('\\', '/')}`, s], { stdio: 'pipe' });
  const correr = (c) => spawnSync(process.execPath, [path.join(PLANTILLA, 'equipo', 'revisar.mjs'), c], { encoding: 'utf8' });
  assert.equal(correr(s).status, 2);
  assert.equal(correr(d).status, 0);
});

test('privacidad: palabras y códigos corrientes no son llaves', () => {
  for (const s of ['hf_modelo', 'SG.1.2', 'SKU-2030-15', 'basic authorization', 'AccountKey=', 'secret_key: el nombre', 'token de ejemplo: abc', 'https://hooks.slack.com/', `sha256: ${crypto.randomBytes(32).toString('hex')}`]) assert.deepEqual(tiposSensibles(s), [], s);
});

test('revisar: una carpeta "home" o "Users" dentro del proyecto no es la ruta de un equipo', () => {
  for (const r of ['src/home/secciones/Hero.jsx', 'src/Users/lista/index.js', 'feature/home/banner']) assert.deepEqual(tiposDelNombre(r), [], r);
});

test('revisar: una imagen "@2x" no es un correo', () => {
  for (const r of ['img/logo@2x.png', 'icono@3x.webp']) assert.deepEqual(tiposDelNombre(r), [], r);
});

test('privacidad: una línea larga y seguida no lo deja pegado', () => {
  const programa = `import { tiposSensibles } from ${JSON.stringify(pathToFileURL(path.join(import.meta.dirname, '..', 'equipo', 'puente', 'privacidad.mjs')).href)}; tiposSensibles('a1'.repeat(150000));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', programa], { timeout: 10_000 });
  assert.equal(r.status, 0, 'tardó más de 10 segundos con una línea larguísima');
});

test('privacidad: ningún texto repetido lo deja pegado', () => {
  const trozos = ['a1', 'KEY', 'A_', 'a-', 'a.', 'eyJ', '@a.', 'a@', 'a@a.', '1 ', 'token=', '"token":"', 'clave: "', '/home/', '/home/a', ' ', '_', 'SG.', 'x://a:', 'PIN_', 'export ', '+', '(', 'Key=', '\t', 'TOKEN ', '= ', 'https://:', '-I/home/a', '/Volumes/'];
  const url = pathToFileURL(path.join(PLANTILLA, 'equipo', 'revisar.mjs')).href;
  const programa = `import { revisarTexto, tiposDelNombre } from ${JSON.stringify(url)}; for (const t of ${JSON.stringify(trozos)}) { const s = t.repeat(Math.ceil(30000 / t.length)); revisarTexto(s); revisarTexto('x ' + s + ' y'); tiposDelNombre(s); }`;
  assert.equal(spawnSync(process.execPath, ['--input-type=module', '-e', programa], { timeout: 30_000 }).status, 0);
});

test('privacidad: un correo largo o pegado a otro texto sigue siendo un correo; un paquete con versión, no', () => {
  for (const s of [`${'a'.repeat(90)}${correo()}`, `mailto:${correo()}?x=1`, `<${correo()}>`, [azar(6), ['sub', 'dominio-largo', 'com', 'co'].join('.')].join('@'), [azar(6), ['163', 'com'].join('.')].join('@')]) assert.deepEqual(tiposSensibles(s), ['correo'], 'correo');
  for (const s of ['react@18.3.1', 'actions/checkout@v7.0.1', 'paquete@1.2.0-rc.uno', 'fondo@1.5x.jpg', '@media screen']) assert.deepEqual(tiposSensibles(s), [], s);
});

test('revisar: la ruta de un equipo, en todas las formas en que se escribe', (t) => {
  const { d } = repo(t);
  const u = 'ana';
  for (const s of [['C:', 'Users', u, 'x'].join('\\'), ['C:', 'Users', u].join('/'), ['', 'home', u, 'x'].join('/'), ['', 'Users', u, 'x'].join('/'), ['', 'c', 'Users', u, 'x'].join('/'), ['', 'mnt', 'c', 'Users', u, 'x'].join('/'), `file://${['', 'home', u, 'x'].join('/')}`]) {
    fs.writeFileSync(path.join(d, 'a.md'), `está en ${s} hoy`);
    encuentra(d, 'ruta');
  }
  for (const s of ['import x from "src/home/banner/a.js"', 'https://example.com/home/banner/x', './Users/lista/x']) {
    fs.writeFileSync(path.join(d, 'a.md'), s);
    assert.deepEqual(revisarCarpeta(d, NADA).hallazgos, [], s);
  }
});

test('revisar: dice cuáles archivos no pudo abrir', (t) => {
  const { d } = repo(t);
  fs.writeFileSync(path.join(d, 'cuentas.xlsx'), Buffer.from('PK\x03\x04lo de adentro va comprimido', 'latin1'));
  assert.deepEqual(revisarCarpeta(d, NADA).cerrados, ['cuentas.xlsx']);
  const r = spawnSync(process.execPath, [path.join(PLANTILLA, 'equipo', 'revisar.mjs'), d], { encoding: 'utf8' });
  assert.match(r.stdout, /No pude mirar dentro de 1 .*cuentas\.xlsx/);
});

test('privacidad: los topes no dejan pasar una clave alineada en columnas, una larga ni una sin usuario', () => {
  const v = crypto.randomBytes(12).toString('hex');
  const casos = {
    'alineada con 12 espacios': `SERVICIO_TOKEN${' '.repeat(12)}= "${v}"`,
    'nombre de ocho palabras': `A_B_C_D_E_F_G_H_PASS=${v}`,
    'clave temporal de 530 letras': `postgres://ana:${crypto.randomBytes(400).toString('base64url')}@servidor/base`,
    'sin usuario': `redis://:${v}@servidor:6379`,
  };
  assert.deepEqual(Object.keys(casos).filter((k) => !tiposSensibles(casos[k]).includes('llave')), []);
});

test('revisar: la ruta de un equipo también se ve en una opción de compilador, en Cygwin y en un disco de Mac', () => {
  const casa = (...antes) => [...antes, 'Users', 'ana', 'x'].join('/');
  const casos = [['gcc -I', 'home', 'ana', 'include', 'x'].join('/'), casa('ver ', 'cygdrive', 'c'), casa('ver ', 'Volumes', 'Disco')];
  assert.deepEqual(casos.filter((s) => !revisarTexto(s).some((x) => x.tipo.includes('ruta'))), []);
  assert.deepEqual(revisarTexto('import x from "src/home/banner/a.js"'), []);
});

test('privacidad: cualquier cantidad de espacios alrededor del igual', () => {
  const v = azar(16);
  for (const n of [0, 1, 45, 500]) for (const e of [' ', '\t']) assert.deepEqual(tiposSensibles(`${e.repeat(n)}export ${e.repeat(n)}SERVICIO_TOKEN${e.repeat(n)}=${e.repeat(n)}${v}`), ['llave'], `${n}`);
});
