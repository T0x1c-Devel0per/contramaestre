// Los datos de estas pruebas se inventan al correr: así el archivo no trae nada con forma de llave ni de teléfono.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { motivoDeBloqueo, tiposSensibles } from '../equipo/puente/privacidad.mjs';
import { esLlavero, revisarCarpeta, valoresDelEquipo } from '../equipo/revisar.mjs';

const azar = (n, abc = 'abcdefghjkmnpqrstuvwxyz23456789') => Array.from({ length: n }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
const num = (n) => `6${azar(n - 1, [...Array(10).keys()].join(''))}`;
const correo = () => [azar(8), `${azar(6)}.com`].join('@');
const grupos = (d, partes, sep) => { let i = 0; return partes.map((k) => d.slice(i, (i += k))).join(sep); };

function repo(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'revisar-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }));
  const env = { ...process.env, GIT_AUTHOR_NAME: 'x', GIT_COMMITTER_NAME: 'x', GIT_AUTHOR_EMAIL: 'x@example.com', GIT_COMMITTER_EMAIL: 'x@example.com' };
  const git = (...a) => execFileSync('git', a, { cwd: d, env, stdio: 'pipe' });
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
