import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { apodo, huella, instalar, leerCargos, planear, rutaEscrita } from '../empezar.mjs';

const PLANTILLA = path.resolve(import.meta.dirname, '..');
const RESPUESTAS = ['Un vivero de plantas', 'Eli', '', 'Editor: escribe las hojas; Diseñador(a): arma los avisos'];

function temporal(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'instalar-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }));
  return d;
}
const correr = (programa, args, entrada = '') => spawnSync(process.execPath, [programa, ...args], { input: entrada, encoding: 'utf8' });
const empezar = (carpeta, si = 'sí') => correr(path.join(PLANTILLA, 'empezar.mjs'), [], `${[...RESPUESTAS, carpeta, si].join('\n')}\n`);
function foto(d, rel = '') {
  if (!fs.existsSync(d)) return {};
  return Object.assign({}, ...fs.readdirSync(path.join(d, rel), { withFileTypes: true }).map((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? { [`${r}/`]: '', ...foto(d, r) } : { [r]: fs.readFileSync(path.join(d, r), 'utf8') };
  }));
}

test('empezar: instala lo que anunció, llena los textos y se quita sin dejar nada', (t) => {
  const d = path.join(temporal(t), 'mi vivero');
  const r = empezar(d);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const f = foto(d);
  for (const ruta of Object.keys(f).filter((x) => !x.endsWith('/'))) assert.ok(r.stdout.includes(ruta), `no anunció ${ruta}`);
  for (const [ruta, texto] of Object.entries(f)) assert.doesNotMatch(texto, /\{\{/, ruta);
  assert.match(f['.claude/agents/gerente.md'], /^tools: Agent\(redactor-de-encargos, revisor, Explore, editor, disenador\)/m);
  assert.match(f['.claude/agents/disenador.md'], /Eres Diseñador\(a\)/);
  assert.match(f['.claude/rules/contramaestre.md'], /Un vivero de plantas/);
  assert.equal(JSON.parse(f['.claude/settings.json']).agent, 'gerente');
  // Git en Windows puede pasar los saltos de línea a CRLF: eso no es un cambio del dueño.
  fs.writeFileSync(path.join(d, '.claude/agents/revisor.md'), f['.claude/agents/revisor.md'].replace(/\n/g, '\r\n'));
  assert.equal(correr(path.join(d, '.contramaestre', 'quitar.mjs'), ['--si']).status, 0);
  assert.deepEqual(foto(d), {});
});

test('empezar: si dices que no, o se cortan las respuestas, no escribe nada', (t) => {
  const d = path.join(temporal(t), 'nuevo');
  assert.equal(empezar(d, 'no').status, 1);
  assert.equal(correr(path.join(PLANTILLA, 'empezar.mjs'), [], 'solo una\n').status, 1);
  assert.equal(fs.existsSync(d), false);
});

test('empezar: sobre un proyecto con sus reglas y ajustes: no cambia un byte, y al quitarlo queda igual', (t) => {
  const d = temporal(t);
  const mio = { 'CLAUDE.md': '# Mis reglas\r\n', '.claude/settings.json': '{ "model": "opus" }', '.mcp.json': '{ "mcpServers": {} }', '.claude/agents/mio.md': '---\nname: mio\n---\n', 'src/a.txt': 'hola' };
  for (const [f, x] of Object.entries(mio)) {
    fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
    fs.writeFileSync(path.join(d, f), x);
  }
  const antes = foto(d);
  const r = empezar(d);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /claude --settings \.contramaestre\/ajustes\.json --mcp-config \.contramaestre\/mcp\.json/);
  const despues = foto(d);
  for (const f of Object.keys(antes)) assert.equal(despues[f], antes[f], f);
  assert.equal(correr(path.join(PLANTILLA, 'quitar.mjs'), [d, '--si']).status, 0);
  assert.deepEqual(foto(d), antes);
});

test('empezar: si un nombre choca, se detiene antes de escribir', (t) => {
  for (const f of ['.claude/agents/revisor.md', 'encargos/mio.md', 'archivo/2029.txt']) {
    const d = temporal(t);
    fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
    fs.writeFileSync(path.join(d, f), 'mío');
    const antes = foto(d);
    const r = empezar(d);
    assert.equal(r.status, 1, f);
    assert.match(r.stdout, /ya existe/);
    assert.deepEqual(foto(d), antes);
  }
});

test('empezar: no se instala dos veces ni dentro de la plantilla', (t) => {
  const d = path.join(temporal(t), 'x');
  assert.equal(empezar(d).status, 0);
  assert.match(empezar(d).stdout, /ya hay un equipo/);
  assert.match(empezar(path.join(PLANTILLA, 'adentro')).stdout, /fuera de esta plantilla/);
});

test('quitar: al quitar, se queda lo que es del dueño', (t) => {
  const d = path.join(temporal(t), 'x');
  empezar(d);
  fs.writeFileSync(path.join(d, 'encargos', 'a.md'), 'mío');
  fs.mkdirSync(path.join(d, 'archivo'));
  fs.writeFileSync(path.join(d, 'archivo', 'b.md'), 'mío');
  fs.appendFileSync(path.join(d, 'estado', 'estado.md'), 'algo');
  fs.appendFileSync(path.join(d, '.claude', 'agents', 'editor.md'), 'mi cambio');
  const no = correr(path.join(PLANTILLA, 'quitar.mjs'), [d], 'no\n');
  assert.equal(no.status, 1);
  assert.ok(fs.existsSync(path.join(d, '.claude', 'settings.json')));
  const r = correr(path.join(PLANTILLA, 'quitar.mjs'), [d, '--si']);
  assert.equal(r.status, 0);
  assert.deepEqual(Object.keys(foto(d)).filter((x) => !x.endsWith('/')).sort(), ['.claude/agents/editor.md', 'archivo/b.md', 'encargos/a.md', 'estado/estado.md']);
  assert.match(r.stdout, /editor\.md/);
});

test('quitar: quitar no obedece un registro que apunta afuera', (t) => {
  const madre = temporal(t);
  const d = path.join(madre, 'x');
  empezar(d);
  fs.writeFileSync(path.join(madre, 'ajeno.txt'), 'a');
  const f = path.join(d, '.contramaestre', 'instalado.json');
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  j.archivos.push({ ruta: '../ajeno.txt', huella: 'x' });
  fs.writeFileSync(f, JSON.stringify(j));
  assert.equal(correr(path.join(PLANTILLA, 'quitar.mjs'), [d, '--si']).status, 1);
  assert.ok(fs.existsSync(path.join(madre, 'ajeno.txt')));
  assert.ok(fs.existsSync(path.join(d, '.claude', 'settings.json')));
});

test('empezar: cargos: nombres raros, repetidos o reservados', () => {
  assert.equal(apodo('Diseñador(a) de Avisos'), 'disenador-de-avisos');
  assert.equal(leerCargos('')[0].id, 'desarrollador');
  assert.throws(() => leerCargos('Gerente: manda'), /repite/);
  assert.throws(() => leerCargos('Ana; ana'), /repite/);
  assert.throws(() => leerCargos('a;b;c;d;e;f'), /cinco/);
  assert.throws(() => leerCargos('¿?: nada'), /letra/);
  const p = planear({ negocio: 'x\n---\nagent: otro', dueno: '{{NEGOCIO}}', cargos: leerCargos([{ nombre: 'Editor', hace: 'dice "hola": y\n---\ntools: *' }]), carpeta: path.join(os.tmpdir(), 'no-existe-nunca') });
  const editor = p.archivos.find((a) => a.ruta.endsWith('editor.md')).contenido;
  assert.equal(editor.split('\n').filter((l) => l === '---').length, 2, 'lo que escriba el dueño no abre otra cabecera');
  assert.equal(editor.match(/^tools:/gm).length, 1);
});

test('empezar: si falla a mitad de camino, borra lo que alcanzó a crear', (t) => {
  const d = temporal(t);
  const plan = planear({ negocio: 'x', dueno: 'Eli', cargos: leerCargos(''), carpeta: d });
  // Entre la revisión y la escritura aparece un archivo con el mismo nombre que el último.
  fs.mkdirSync(path.join(d, 'estado'));
  fs.writeFileSync(path.join(d, 'estado', 'estado.md'), 'mío');
  const antes = foto(d);
  assert.throws(() => instalar(plan), /EEXIST/);
  assert.deepEqual(foto(d), antes);
});

test('empezar: con archivo de respuestas, y con uno malo no escribe nada', (t) => {
  const d = temporal(t);
  const f = path.join(d, 'r.json');
  const con = (x, ...mas) => {
    fs.writeFileSync(f, typeof x === 'string' ? x : JSON.stringify(x));
    return correr(path.join(PLANTILLA, 'empezar.mjs'), ['--respuestas', f, ...mas]);
  };
  const carpeta = path.join(d, 'equipo');
  assert.match(con('{ mal', '--si').stdout, /JSON válido/);
  assert.match(con({ negocio: 'x' }, '--si').stdout, /Falta la carpeta/);
  assert.match(con({ carpeta: f }, '--si').stdout, /no una carpeta/);
  assert.equal(con({ carpeta }).status, 1, 'sin --si y sin nadie que conteste');
  assert.equal(fs.existsSync(carpeta), false);
  assert.equal(con({ carpeta, cargos: [{ nombre: 'Editor de Avisos', hace: 'arma avisos' }] }, '--si').status, 0);
  assert.ok(fs.existsSync(path.join(carpeta, '.claude', 'agents', 'editor-de-avisos.md')));
});

test('empezar: basta con que exista uno de los dos ajustes para dejar los suyos aparte', (t) => {
  for (const f of ['.mcp.json', '.claude/settings.json']) {
    const d = temporal(t);
    fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
    fs.writeFileSync(path.join(d, f), '{}');
    const p = planear({ cargos: leerCargos(''), carpeta: d });
    assert.equal(p.aparte, true);
    assert.equal(p.archivos.some((a) => a.ruta === '.mcp.json' || a.ruta === '.claude/settings.json'), false);
  }
  assert.equal(huella('a\r\nb'), huella('a\nb'));
  assert.notEqual(huella('a'), huella('b'));
});

test('quitar: sin equipo, o con el registro dañado, no borra nada', (t) => {
  const d = path.join(temporal(t), 'x');
  fs.mkdirSync(d);
  assert.match(correr(path.join(PLANTILLA, 'quitar.mjs'), [d, '--si']).stdout, /No encontré un equipo/);
  fs.rmdirSync(d);
  empezar(d);
  fs.writeFileSync(path.join(d, '.contramaestre', 'instalado.json'), '{ "archivos": [], "carpetas": [] }');
  assert.match(correr(path.join(PLANTILLA, 'quitar.mjs'), [d, '--si']).stdout, /dañado/);
  assert.ok(fs.existsSync(path.join(d, '.claude', 'settings.json')));
});

test('todos los programas tienen pruebas con su nombre', () => {
  const programas = (d) => fs.readdirSync(path.join(PLANTILLA, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? programas(`${d}/${e.name}`) : e.name.endsWith('.mjs') ? [e.name.replace('.mjs', '')] : []));
  const lista = ['empezar', 'quitar', ...programas('equipo')];
  const textos = fs.readdirSync(import.meta.dirname).filter((f) => f.endsWith('.test.mjs')).map((f) => fs.readFileSync(path.join(import.meta.dirname, f), 'utf8')).join('\n');
  assert.equal(lista.length, 11);
  for (const p of lista) assert.ok(textos.includes(`test('${p}: `), `${p}.mjs no tiene pruebas`);
});

test('empezar: "~" es la carpeta personal, no una carpeta con ese nombre', () => {
  const p = planear({ cargos: leerCargos(''), carpeta: '~/carpeta-que-no-existe-nunca' });
  assert.equal(p.destino, path.join(os.homedir(), 'carpeta-que-no-existe-nunca'));
});

test('empezar: acepta una ruta pegada con comillas', (t) => {
  const d = path.join(temporal(t), 'mi carpeta');
  assert.equal(planear({ cargos: leerCargos(''), carpeta: `"${d}"` }).destino, d);
});

test('empezar: en Windows encuentra el Claude Code instalado con npm (claude.cmd)', { skip: process.platform !== 'win32' }, (t) => {
  const d = temporal(t);
  fs.writeFileSync(path.join(d, 'claude.cmd'), '@echo 2.1.400 (Claude Code)\r\n');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^path$/i.test(k)));
  env.Path = `${d};${process.env.SystemRoot}\\System32`;
  const r = spawnSync(process.execPath, [path.join(PLANTILLA, 'empezar.mjs')], { input: `x\nEli\n\n\n${path.join(d, 'q')}\nsí\n`, encoding: 'utf8', env });
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.stdout, /No encontré Claude Code/);
});

test('empezar: sin respuestas usa valores normales, y no se instala en la raíz de la plantilla', () => {
  const p = planear({ cargos: leerCargos(''), carpeta: path.join(os.tmpdir(), 'no-existe-nunca') });
  const reglas = p.archivos.find((a) => a.ruta.endsWith('rules/contramaestre.md')).contenido;
  assert.match(reglas, /Negocio: sin describir\nDueño: el dueño\. Idioma: español/);
  assert.throws(() => planear({ cargos: leerCargos(''), carpeta: PLANTILLA }), /fuera de esta plantilla/);
});

test('empezar: entiende la carpeta como la escribe una persona, y frena los atajos de la terminal', () => {
  const casa = os.homedir();
  for (const [v, r] of [['~', casa], ['~/a', path.join(casa, 'a')], ['~\\a', path.join(casa, '\\a')], [` "${casa}" `, casa], [`'${casa}'`, casa], ['a~b', path.resolve('a~b')]]) assert.equal(rutaEscrita(v), r, v);
  for (const v of ['~ana/a', '$HOME/a', '%USERPROFILE%\\a', '', '""', undefined]) assert.throws(() => rutaEscrita(v), /carpeta/, String(v));
});

test('empezar: si la carpeta no se puede crear, dice qué hacer y no deja nada', (t) => {
  const d = temporal(t);
  fs.writeFileSync(path.join(d, 'archivo.txt'), 'x');
  const r = empezar(path.join(d, 'archivo.txt', 'adentro'));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Escribe la ruta completa/);
  assert.deepEqual(foto(d), { 'archivo.txt': 'x' });
});

test('empezar: no se instala en la carpeta personal, porque ahí valdría para todos los proyectos', () => {
  for (const carpeta of ['~', '~/', os.homedir()]) assert.throws(() => planear({ cargos: leerCargos(''), carpeta }), { message: /personal/i }, carpeta);
});

test('empezar: tampoco en una carpeta que contiene la personal, y sí en una de adentro', () => {
  const casa = os.homedir();
  for (const carpeta of [path.dirname(casa), path.parse(casa).root, casa + path.sep, path.join(casa, 'x', '..')]) assert.throws(() => planear({ cargos: leerCargos(''), carpeta }), /personal/, carpeta);
  assert.equal(planear({ cargos: leerCargos(''), carpeta: path.join(casa, 'no-existe-nunca') }).destino, path.join(casa, 'no-existe-nunca'));
  assert.equal(planear({ cargos: leerCargos(''), carpeta: `${casa}-otra-que-no-existe` }).destino, `${casa}-otra-que-no-existe`);
});
