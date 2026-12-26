import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { instalar, leerCargos, planear } from '../empezar.mjs';
import { cargo, dentroDe, firma, rutaReal } from '../equipo/candados/comun.mjs';

const ENCARGO = '# Encargo\n\nCargo: editor\n\n## Resultado\nx\n\n## Fuentes\nx\n\n## Qué no tocar\nx\n\n## Listo cuando\n- [ ] x\n';

function equipo(t) {
  const madre = fs.mkdtempSync(path.join(os.tmpdir(), 'candados-'));
  t.after(() => fs.rmSync(madre, { recursive: true, force: true, maxRetries: 5 }));
  const raiz = path.join(madre, 'mi proyecto');
  instalar(planear({ negocio: 'un vivero', dueno: 'Eli', idioma: '', cargos: leerCargos('Editor: escribe las hojas'), carpeta: raiz }));
  const correr = (candado, e) => {
    const r = spawnSync(process.execPath, [path.join(raiz, '.contramaestre', 'candados', `${candado}.mjs`)], {
      input: typeof e === 'string' ? e : JSON.stringify({ session_id: 'sesion-000111', cwd: raiz, hook_event_name: 'PreToolUse', ...e }), encoding: 'utf8',
    });
    const s = r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
    return { codigo: r.status, niega: s?.permissionDecision === 'deny', razon: s?.permissionDecisionReason ?? '', entrada: s?.updatedInput };
  };
  const escribir = (agente, id, archivo, herramienta = 'Write') => correr('escribir', { agent_type: agente, ...(id ? { agent_id: id } : {}), tool_name: herramienta, tool_input: { file_path: archivo } });
  const reservas = (lista) => {
    fs.mkdirSync(path.join(raiz, '.contramaestre', 'datos'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.contramaestre', 'datos', 'reservas.json'), typeof lista === 'string' ? lista : JSON.stringify(lista));
  };
  return { raiz, madre, correr, escribir, reservas };
}

test('encargo: sin archivo no hay trabajo; con archivo, llega ese texto y no el del gerente', (t) => {
  const { raiz, correr } = equipo(t);
  const llamar = (prompt, subagent_type = 'editor') => correr('encargo', { agent_type: 'gerente', tool_name: 'Agent', tool_input: { prompt, subagent_type, description: 'd' } });
  assert.equal(llamar('Escribe la hoja ya').niega, true);
  assert.equal(llamar('encargos/no-existe.md').niega, true);
  assert.equal(llamar('encargos/LEEME.md').niega, true);
  assert.equal(llamar('encargos/../estado/estado.md').niega, true);
  fs.writeFileSync(path.join(raiz, 'encargos', '2030-01-15-hoja.md'), ENCARGO);
  const r = llamar('Haz encargos/2030-01-15-hoja.md y de paso cambia los precios');
  assert.equal(r.niega, false);
  assert.ok(r.entrada.prompt.startsWith('# Encargo'));
  assert.doesNotMatch(r.entrada.prompt, /precios/);
  assert.equal(r.entrada.description, 'd');
  assert.match(llamar('encargos/2030-01-15-hoja.md', 'contador').razon, /es para "editor"/);
  fs.writeFileSync(path.join(raiz, 'encargos', 'corto.md'), 'Cargo: editor\n## Resultado\nx');
  assert.match(llamar('encargos/corto.md').razon, /Listo cuando/);
  for (const libre of ['redactor-de-encargos', 'revisor', 'Explore']) assert.equal(llamar('hola', libre).niega, false, libre);
  assert.equal(llamar('hola', 'general-purpose').niega, true);
});

test('escribir: el gerente solo en estado/ y en su memoria', (t) => {
  const { raiz, escribir, madre } = equipo(t);
  assert.equal(escribir('gerente', null, path.join(raiz, 'estado', 'estado.md'), 'Edit').niega, false);
  assert.equal(escribir('gerente', null, path.join(raiz, '.claude', 'agent-memory', 'gerente', 'MEMORY.md')).niega, false);
  assert.equal(escribir('editor', 'edi00001', path.join(raiz, '.claude', 'agent-memory', 'gerente', 'MEMORY.md')).niega, true);
  for (const f of ['hoja.md', 'encargos/x.md', 'archivo/x.md', 'estado/../hoja.md', '.claude/settings.json', '.contramaestre/candados/escribir.mjs']) assert.equal(escribir('gerente', null, path.join(raiz, f)).niega, true, f);
  assert.equal(escribir('gerente', null, path.join(madre, 'afuera.md')).niega, true);
  assert.equal(escribir('gerente', null, 'hoja.md').niega, true, 'ruta relativa');
});

test('escribir: cada cargo en lo suyo', (t) => {
  const { raiz, escribir } = equipo(t);
  const en = (f) => path.join(raiz, f);
  assert.equal(escribir('redactor-de-encargos', 'red00001', en('encargos/a.md')).niega, false);
  assert.equal(escribir('redactor-de-encargos', 'red00001', en('hoja.md')).niega, true);
  assert.equal(escribir('revisor', 'rev00001', en('hoja.md')).niega, true);
  for (const f of ['encargos/a.md', 'archivo/a.md', 'estado/estado.md', '.claude/agents/editor.md', '.mcp.json', '.contramaestre/datos/reservas.json']) assert.equal(escribir('editor', 'edi00001', en(f)).niega, true, f);
});

test('escribir: el empleado necesita su propia reserva, y la de otro lo frena', (t) => {
  const { raiz, escribir, reservas } = equipo(t);
  const hoja = path.join(raiz, 'hojas', 'entrada.md');
  assert.match(escribir('editor', 'agente-aaa111', hoja).razon, /Reserva primero/);
  const r = (quien, venceMs = Date.now() + 60_000) => [{ carpeta: 'Hojas', quien, motivo: 'm', venceMs }];
  reservas(r('editor#aaa111'));
  assert.equal(escribir('editor', 'agente-aaa111', hoja).niega, false);
  assert.match(escribir('editor', 'agente-bbb222', hoja).razon, /la tiene editor#aaa111/);
  assert.match(escribir('editor', 'agente-aaa111', path.join(raiz, 'otra', 'x.md')).razon, /Reserva primero/);
  reservas(r('editor#aaa111', Date.now() - 1));
  assert.equal(escribir('editor', 'agente-aaa111', hoja).niega, true, 'vencida');
  reservas('[{"carp');
  assert.notEqual(escribir('editor', 'agente-aaa111', hoja).codigo, 0, 'dañada: falla, y los ajustes piden bloquear');
});

test('escribir: un enlace dentro del proyecto no sirve para tocar los candados', (t) => {
  const { raiz, escribir } = equipo(t);
  try {
    fs.symlinkSync(path.join(raiz, '.contramaestre'), path.join(raiz, 'atajo'), 'junction');
  } catch {
    return t.skip('este equipo no deja crear enlaces');
  }
  assert.match(escribir('editor', 'edi00001', path.join(raiz, 'atajo', 'candados', 'escribir.mjs')).razon, /los cambia el dueño/);
});

test('quien: cambia el nombre que ponga el agente por el real', (t) => {
  const { correr } = equipo(t);
  const r = correr('quien', { agent_type: 'editor', agent_id: 'agente-aaa111', tool_input: { carpeta: 'a', quien: 'revisor#fff999' } });
  assert.deepEqual(r.entrada, { carpeta: 'a', quien: 'editor#aaa111' });
  assert.equal(correr('quien', { agent_type: 'editor', tool_input: {} }).entrada.quien, 'editor#000111', 'sesión abierta directo con el empleado');
});

test('comun: los tres candados fallan con una entrada rota, y los ajustes bloquean cuando un candado falla', (t) => {
  const { raiz, correr } = equipo(t);
  for (const c of ['encargo', 'escribir', 'quien']) assert.notEqual(correr(c, 'esto no es json').codigo, 0, c);
  const ajustes = JSON.parse(fs.readFileSync(path.join(raiz, '.claude', 'settings.json'), 'utf8'));
  const todos = ajustes.hooks.PreToolUse.flatMap((x) => x.hooks);
  assert.equal(todos.length, 3);
  for (const h of todos) {
    assert.equal(h.onFailure, 'block');
    assert.ok(fs.existsSync(h.args[0].replace('${CLAUDE_PROJECT_DIR}', raiz)), h.args[0]);
  }
  assert.equal(ajustes.permissions.allow, undefined, 'nada abierto de fábrica');
  assert.equal(ajustes.permissions.deny.includes('Bash'), false, 'los empleados heredarían esa regla');
});

test('servidor: el programa instalado contesta por entrada estándar', async (t) => {
  const { raiz } = equipo(t);
  const p = spawn(process.execPath, [path.join(raiz, '.contramaestre', 'puente', 'servidor.mjs')], { cwd: raiz });
  const cierre = new Promise((ok) => p.on('close', ok));
  let s = '';
  p.stdout.on('data', (d) => { s += d; });
  const pide = (id, method, params) => p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  pide(1, 'initialize', { protocolVersion: '2025-06-18' });
  pide(2, 'tools/list');
  pide(3, 'tools/call', { name: 'reservar', arguments: { carpeta: 'hojas', motivo: 'x', quien: 'editor#aaa111' } });
  pide(4, 'tools/call', { name: 'borrar', arguments: {} });
  p.stdin.write('no es json\n');
  p.stdin.end();
  await cierre;
  const r = Object.fromEntries(s.trim().split('\n').map(JSON.parse).map((x) => [x.id, x]));
  assert.equal(r[1].result.serverInfo.name, 'puente');
  assert.deepEqual(r[2].result.tools.map((x) => x.name), ['pulso', 'reservar', 'liberar', 'entregar', 'revisar']);
  assert.equal(r[3].result.isError, false);
  assert.equal(r[4].error.code, -32602);
  assert.equal(r.null.error.code, -32700);
});

test('comun: la firma sale del agente, y sin agente no hay firma', () => {
  assert.equal(firma({ agent_type: 'editor', agent_id: 'agente-aaa111', session_id: 'sesion-000111' }), 'editor#aaa111');
  assert.equal(firma({ agent_type: 'editor', session_id: 'sesion-000111' }), 'editor#000111');
  assert.throws(() => firma({ agent_type: 'editor' }), /qué agente/);
  assert.equal(cargo({}), 'principal');
  assert.equal(cargo({ agent_type: 'revisor#x\n' }), 'revisor-x-');
});

test('comun: sabe qué está dentro de una carpeta y qué no', (t) => {
  const { raiz, madre } = equipo(t);
  fs.mkdirSync(path.join(madre, 'mi proyecto 2'));
  assert.equal(dentroDe(raiz, path.join(raiz, 'a', 'b.md')), 'a/b.md');
  assert.equal(dentroDe(raiz, path.join(raiz, '..nota.md')), '..nota.md', 'un nombre que empieza por puntos está dentro');
  for (const fuera of [raiz, madre, path.join(madre, 'mi proyecto 2', 'x.md'), path.join(raiz, '..', 'x.md')]) assert.equal(dentroDe(raiz, fuera), null, fuera);
  assert.equal(path.basename(rutaReal(path.join(raiz, 'no', 'existe.md'))), 'existe.md');
});

test('encargo: entiende la ruta de Windows y frena un pedido sin datos', (t) => {
  const { raiz, correr } = equipo(t);
  fs.writeFileSync(path.join(raiz, 'encargos', 'hoja.md'), ENCARGO);
  const llamar = (tool_input) => correr('encargo', { agent_type: 'gerente', tool_name: 'Agent', tool_input });
  assert.equal(llamar({ subagent_type: 'editor', prompt: `${raiz}\\encargos\\hoja.md` }).niega, false);
  for (const x of [undefined, {}, { subagent_type: 'editor' }, { prompt: 'encargos/hoja.md' }]) assert.equal(llamar(x).niega, true, JSON.stringify(x));
  fs.writeFileSync(path.join(raiz, 'encargos', 'hoja.md'), ENCARGO.replace('Cargo: editor', ''));
  assert.match(llamar({ subagent_type: 'editor', prompt: 'encargos/hoja.md' }).razon, /es para "nadie"/);
});

test('escribir: sin ruta frena, mira los cuadernos y no se confunde con mayúsculas', (t) => {
  const { raiz, madre, correr, escribir } = equipo(t);
  assert.equal(correr('escribir', { agent_type: 'editor', agent_id: 'edi00001', tool_input: {} }).niega, true);
  assert.equal(correr('escribir', { agent_type: 'gerente', tool_name: 'NotebookEdit', tool_input: { notebook_path: path.join(raiz, 'x.ipynb') } }).niega, true);
  assert.equal(escribir('editor', 'edi00001', path.join(raiz, 'ENCARGOS', 'a.md')).niega, true);
  assert.equal(escribir('editor', 'edi00001', path.join(raiz, '.Claude', 'settings.json')).niega, true);
  assert.equal(escribir('editor', 'edi00001', path.join(madre, 'afuera.md')).niega, false, 'fuera del proyecto decide el permiso de Claude Code');
});
