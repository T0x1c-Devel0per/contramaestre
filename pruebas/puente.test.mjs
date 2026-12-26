import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { conCandado, escribirJson, leerJson } from '../equipo/puente/candado.mjs';
import { chocan, crearCoordinacion, rutaLimpia, vigentes } from '../equipo/puente/coordinacion.mjs';
import { HERRAMIENTAS, crearManejador } from '../equipo/puente/servidor.mjs';

const ANA = 'editor#aaa111';
const LUZ = 'editor#bbb222';
const REV = 'revisor#ccc333';
const ENCARGO = 'encargos/2030-01-15-hoja.md';

function proyecto(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'puente-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5 }));
  fs.mkdirSync(path.join(raiz, 'encargos'));
  fs.writeFileSync(path.join(raiz, ENCARGO), '# Encargo');
  return raiz;
}
const entrega = { encargo: ENCARGO, resumen: 'Quedó la hoja.', archivos: ['hojas/entrada.md'], evidencia: 'Comparé la tabla con la hoja y son iguales.' };

test('coordinacion: dos empleados del mismo cargo no toman la misma carpeta, ni una de adentro ni la de afuera', async (t) => {
  const c = crearCoordinacion({ raiz: proyecto(t) });
  assert.equal((await c.reservar({ carpeta: 'hojas/textos', motivo: 'x', quien: ANA })).ok, true);
  for (const carpeta of ['hojas/textos', 'Hojas/Textos/a', 'hojas']) {
    const r = await c.reservar({ carpeta, motivo: 'x', quien: LUZ });
    assert.equal(r.conflicto, true, carpeta);
  }
  assert.equal((await c.reservar({ carpeta: 'hojas/textos-2', motivo: 'x', quien: LUZ })).ok, true);
  assert.equal((await c.reservar({ carpeta: 'hojas/textos', motivo: 'x', quien: ANA })).ok, true, 'el dueño renueva');
});

test('coordinacion: ocho procesos a la vez: gana uno solo', async (t) => {
  const raiz = proyecto(t);
  const ayudante = path.join(import.meta.dirname, 'ayudante-proceso.mjs');
  const salidas = await Promise.all(Array.from({ length: 8 }, (_, i) => new Promise((ok, no) => {
    const p = spawn(process.execPath, [ayudante, raiz, 'hojas', `editor#pro00${i}`]);
    let s = '';
    p.stdout.on('data', (d) => { s += d; });
    p.on('error', no);
    p.on('close', () => ok(JSON.parse(s)));
  })));
  assert.equal(salidas.filter((r) => r.ok).length, 1);
  assert.equal(salidas.filter((r) => r.conflicto).length, 7);
});

test('candado: veinte pedidos en el mismo instante: gana uno solo, cinco veces seguidas', async (t) => {
  for (let v = 0; v < 5; v++) {
    const raiz = proyecto(t);
    const r = await Promise.all(Array.from({ length: 20 }, (_, i) => crearCoordinacion({ raiz }).reservar({ carpeta: 'hojas', motivo: 'x', quien: `editor#ins${100 + i}` })));
    assert.equal(r.filter((x) => x.ok).length, 1);
  }
});

test('coordinacion: una reserva vence sola y el gerente puede soltar la de otro', async (t) => {
  let hora = 1_000_000;
  const c = crearCoordinacion({ raiz: proyecto(t), ahora: () => hora });
  await c.reservar({ carpeta: 'a', motivo: 'x', minutos: 10, quien: ANA });
  assert.equal((await c.liberar({ carpeta: 'a', quien: LUZ })).ok, false);
  assert.equal((await c.liberar({ carpeta: 'a', quien: 'gerente#ddd444' })).liberada, true);
  await c.reservar({ carpeta: 'a', motivo: 'x', minutos: 10, quien: ANA });
  hora += 10 * 60_000 + 1;
  assert.equal((await c.reservar({ carpeta: 'a', motivo: 'x', quien: LUZ })).ok, true);
});

test('coordinacion: la entrega se archiva solo si la aprueba el revisor, y una sola vez', async (t) => {
  const raiz = proyecto(t);
  const c = crearCoordinacion({ raiz, ahora: () => Date.UTC(2030, 0, 15) });
  await c.reservar({ carpeta: 'hojas', motivo: 'x', quien: ANA });
  const { id } = await c.entregar({ ...entrega, quien: ANA });
  assert.equal((await c.pulso()).reservas.length, 0, 'entregar suelta la reserva');
  assert.equal((await c.revisar({ id, aprobada: true, nota: 'bien', quien: ANA })).ok, false, 'el autor no se aprueba');
  assert.equal((await c.revisar({ id, aprobada: true, nota: 'bien', quien: LUZ })).ok, false, 'otro empleado tampoco');
  assert.equal(fs.existsSync(path.join(raiz, 'archivo')), false);
  const r = await c.revisar({ id, aprobada: true, nota: 'Los tres puntos se cumplen.', quien: REV });
  assert.equal(r.archivo, `archivo/2030-01-15-hoja-${id}.md`);
  assert.match(fs.readFileSync(path.join(raiz, r.archivo), 'utf8'), /Reservó: hojas\n- Revisó: revisor#ccc333/);
  assert.equal((await c.revisar({ id, aprobada: false, nota: 'mal', quien: REV })).ok, false, 'ya está cerrada');
});

test('coordinacion: una entrega devuelta no se archiva', async (t) => {
  const raiz = proyecto(t);
  const c = crearCoordinacion({ raiz });
  const { id } = await c.entregar({ ...entrega, quien: ANA });
  assert.equal((await c.revisar({ id, aprobada: false, nota: 'Falta el domingo.', quien: REV })).estado, 'devuelta');
  assert.equal(fs.existsSync(path.join(raiz, 'archivo')), false);
  assert.equal((await c.pulso()).ultimas[0].nota, 'Falta el domingo.');
});

test('coordinacion: sin firma, sin encargo, sin evidencia o con una llave en el texto, no pasa', async (t) => {
  const c = crearCoordinacion({ raiz: proyecto(t) });
  assert.equal((await c.reservar({ carpeta: 'a', motivo: 'x' })).ok, false);
  assert.equal((await c.entregar({ ...entrega, encargo: 'encargos/otro.md', quien: ANA })).ok, false);
  assert.equal((await c.entregar({ ...entrega, evidencia: '', quien: ANA })).ok, false);
  const llave = ['sk', 'x'.repeat(30)].join('-');
  const r = await c.entregar({ ...entrega, resumen: `usé ${llave}`, quien: ANA });
  assert.equal(r.ok, false);
  assert.equal(r.error.includes(llave), false, 'no repite la llave');
});

test('coordinacion: rutas: acepta tildes, eñes y espacios; rechaza salirse, absolutas y archivos de llaves', () => {
  for (const r of ['diseño/mis documentos', 'año 2030', 'a/b.md', './a/']) assert.ok(rutaLimpia(r), r);
  for (const r of ['..', 'a/../b', '/etc', 'C:/x', '.', '', '.env', 'a/.env.local', 'a\n b']) assert.equal(rutaLimpia(r), null, r);
  assert.equal(chocan('Año', 'an\u0303o'), true);
  assert.equal(chocan('ab', 'a'), false);
});

test('coordinacion: si el archivo de reservas está dañado, no reserva como si estuviera vacío', async (t) => {
  const raiz = proyecto(t);
  fs.mkdirSync(path.join(raiz, '.contramaestre', 'datos'), { recursive: true });
  fs.writeFileSync(path.join(raiz, '.contramaestre', 'datos', 'reservas.json'), '[{"carp');
  await assert.rejects(crearCoordinacion({ raiz }).reservar({ carpeta: 'a', motivo: 'x', quien: ANA }));
});

test('coordinacion: respeta los límites y dice qué falta', async (t) => {
  const c = crearCoordinacion({ raiz: proyecto(t) });
  for (const minutos of [0, 241, 'mucho']) assert.equal((await c.reservar({ carpeta: 'a', motivo: 'x', minutos, quien: ANA })).ok, false, String(minutos));
  assert.match((await c.reservar({ carpeta: 'a', motivo: '  ', quien: ANA })).error, /motivo/);
  assert.match((await c.reservar({ carpeta: 'a', motivo: 'x'.repeat(121), quien: ANA })).error, /120/);
  assert.equal((await c.entregar({ ...entrega, archivos: Array(51).fill('a.md'), quien: ANA })).ok, false);
  assert.equal((await c.entregar({ ...entrega, archivos: ['../afuera.md'], quien: ANA })).ok, false);
  assert.equal((await c.entregar({ ...entrega, encargo: 'estado/estado.md', quien: ANA })).ok, false);
  assert.match((await c.revisar({ id: 'nada', aprobada: true, nota: 'x', quien: REV })).error, /No hay ninguna/);
  assert.equal((await c.revisar({ id: 'nada', aprobada: 'sí', nota: 'x', quien: REV })).ok, false);
  assert.deepEqual(await c.liberar({ carpeta: 'nunca', quien: ANA }), { ok: true, liberada: false });
});

test('coordinacion: pulso cuenta lo reservado, lo que espera revisión y lo pendiente', async (t) => {
  const c = crearCoordinacion({ raiz: proyecto(t) });
  assert.deepEqual(await c.pulso(), { ok: true, reservas: [], porRevisar: [], ultimas: [] });
  await c.reservar({ carpeta: 'hojas', motivo: 'la hoja', quien: ANA });
  await c.reservar({ carpeta: 'otra', motivo: 'otra', quien: LUZ });
  await c.entregar({ ...entrega, pendiente: 'Falta el precio.', quien: ANA });
  const p = await c.pulso();
  assert.deepEqual(p.reservas.map((r) => [r.carpeta, r.quien, r.minutos]), [['otra', LUZ, 30]]);
  assert.deepEqual([p.porRevisar[0].reservado, p.porRevisar[0].pendiente], [['hojas'], 'Falta el precio.']);
  assert.deepEqual(vigentes([{ carpeta: 'a', venceMs: 5 }, { carpeta: 'b', venceMs: 15 }, null, { venceMs: 99 }], 10).map((r) => r.carpeta), ['b']);
});

test('candado: se suelta aunque el trabajo falle, y aparta uno abandonado', async (t) => {
  const f = path.join(proyecto(t), 'x.json');
  await assert.rejects(conCandado(f, async () => { throw new Error('falló'); }), /falló/);
  assert.equal(fs.existsSync(`${f}.lock`), false);
  fs.writeFileSync(`${f}.lock`, '');
  const hace = new Date(Date.now() - 60_000);
  fs.utimesSync(`${f}.lock`, hace, hace);
  assert.equal(await conCandado(f, async () => 'pasó'), 'pasó');
});

test('candado: lee, guarda y no deja archivos a medias', async (t) => {
  const d = proyecto(t);
  const f = path.join(d, 'sub', 'x.json');
  assert.equal(await leerJson(f, 'nada'), 'nada');
  await escribirJson(f, { a: 1 });
  await escribirJson(f, { a: 2 });
  assert.deepEqual(await leerJson(f), { a: 2 });
  assert.deepEqual(fs.readdirSync(path.dirname(f)), ['x.json']);
  fs.writeFileSync(f, '');
  await assert.rejects(leerJson(f, 'nada'), SyntaxError);
});

test('servidor: contesta el protocolo y no se cae con pedidos raros', async (t) => {
  const raiz = proyecto(t);
  const coordinacion = crearCoordinacion({ raiz });
  const m = crearManejador(coordinacion);
  const pide = (method, params) => m({ jsonrpc: '2.0', id: 1, method, params });
  for (const h of HERRAMIENTAS) assert.equal(typeof coordinacion[h.name], 'function', h.name);
  assert.equal((await pide('initialize', { protocolVersion: '2025-03-26' })).result.protocolVersion, '2025-03-26');
  assert.equal((await pide('initialize', { protocolVersion: 'otra' })).result.protocolVersion, '2025-06-18');
  assert.deepEqual((await pide('ping')).result, {});
  assert.equal((await pide('nada')).error.code, -32601);
  assert.equal((await pide('tools/call', { name: 'constructor' })).error.code, -32602);
  assert.equal(await m({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  for (const raro of [null, 5, [], {}, { jsonrpc: '1.0', id: 1, method: 'ping' }]) assert.equal((await m(raro)).error.code, -32600);
  assert.equal((await pide('tools/call', { name: 'reservar' })).result.isError, true);
  fs.mkdirSync(path.join(raiz, '.contramaestre', 'datos'), { recursive: true });
  fs.writeFileSync(path.join(raiz, '.contramaestre', 'datos', 'reservas.json'), '[{');
  const r = await pide('tools/call', { name: 'pulso', arguments: {} });
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /dañado/);
});

test('coordinacion: si no se puede guardar la entrega, la reserva no se pierde', async (t) => {
  const raiz = proyecto(t);
  const c = crearCoordinacion({ raiz });
  await c.reservar({ carpeta: 'hojas', motivo: 'x', quien: ANA });
  const f = path.join(raiz, '.contramaestre', 'datos', 'entregas.json');
  fs.writeFileSync(f, '[{');
  await assert.rejects(c.entregar({ encargo: 'encargos/2030-01-15-hoja.md', resumen: 'r', evidencia: 'e', quien: ANA }));
  fs.writeFileSync(f, '[]');
  assert.equal((await c.pulso()).reservas.length, 1);
});

test('coordinacion: reservar otra carpeta no borra las reservas que ya había', async (t) => {
  const c = crearCoordinacion({ raiz: proyecto(t) });
  await c.reservar({ carpeta: 'a', motivo: 'x', quien: LUZ });
  await c.reservar({ carpeta: 'b', motivo: 'x', quien: ANA });
  await c.reservar({ carpeta: 'c', motivo: 'x', quien: ANA });
  await c.reservar({ carpeta: 'c', motivo: 'otra vez', quien: ANA });
  assert.deepEqual((await c.pulso()).reservas.map((r) => `${r.quien} ${r.carpeta}`).sort(), [`${ANA} b`, `${ANA} c`, `${LUZ} a`]);
});

test('coordinacion: una entrega buena dice que sí y devuelve su id', async (t) => {
  const c = crearCoordinacion({ raiz: proyecto(t) });
  const r = await c.entregar({ encargo: 'encargos/2030-01-15-hoja.md', resumen: 'r', evidencia: 'e', quien: ANA });
  assert.equal(r.ok, true);
  assert.match(r.id, /^e[0-9a-f]{6}$/);
  assert.match((await c.entregar({ encargo: '../a.md', resumen: 'r', evidencia: 'e', quien: ANA })).error, /ruta del encargo/);
});

test('coordinacion: si la entrega se guardó pero no se pudo soltar la reserva, lo dice y no pide repetirla', async (t) => {
  const raiz = proyecto(t);
  const c = crearCoordinacion({ raiz });
  await c.reservar({ carpeta: 'hojas', motivo: 'x', quien: ANA });
  // Mientras se guarda la entrega, el archivo de reservas se daña.
  const f = path.join(raiz, '.contramaestre', 'datos', 'reservas.json');
  const escribir = fsp.writeFile;
  t.mock.method(fsp, 'writeFile', async (...a) => {
    if (String(a[0]).includes('entregas.json')) await escribir.call(fsp, f, '[{');
    return escribir.apply(fsp, a);
  });
  const r = await c.entregar({ ...entrega, quien: ANA });
  assert.equal(r.ok, true);
  assert.match(r.aviso, /No la repitas/);
});

test('coordinacion: si no se puede cerrar la revisión, no queda una ficha suelta en archivo/', async (t) => {
  const raiz = proyecto(t);
  const c = crearCoordinacion({ raiz });
  const { id } = await c.entregar({ ...entrega, quien: ANA });
  const escribir = fsp.writeFile;
  const m = t.mock.method(fsp, 'writeFile', async (...a) => {
    if (String(a[0]).includes('entregas.json')) throw Object.assign(new Error('lleno'), { code: 'ENOSPC' });
    return escribir.apply(fsp, a);
  });
  await assert.rejects(c.revisar({ id, aprobada: true, nota: 'bien', quien: REV }), /lleno/);
  assert.deepEqual(fs.readdirSync(path.join(raiz, 'archivo')), []);
  m.mock.restore();
  assert.equal((await c.revisar({ id, aprobada: true, nota: 'bien', quien: REV })).ok, true);
});
