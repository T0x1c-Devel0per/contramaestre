// Los datos se inventan aquí mismo. Nada de esto usa internet ni gasta créditos.
// Las pruebas que dibujan piden Chrome y ffmpeg: si falta alguno, se saltan y lo dicen.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { comprobar, juzgar, leerMedidas } from '../comprobar.mjs';
import { buscarChrome, buscarFfmpeg, enElPath, leerProyecto } from '../herramientas.mjs';
import { medir } from '../medir.mjs';
import { mirar, momentos } from '../mirar.mjs';
import { curva, miembro } from '../motor/dibujo.mjs';
import { campana, crearPista, cuerda, guardarWav, hacer, hercios, MUESTRAS, poner } from '../motor/instrumentos.mjs';
import { encuadre } from '../motor/motor.mjs';
import { doblar, donde, dondeMano, esqueleto, MEDIDAS, oscurecer, paso, persona } from '../motor/persona.mjs';
import { azar, claves, llega, mezcla, suave, tramo } from '../motor/tiempo.mjs';
import { archivoDe, limpiarPerfiles, servir } from '../navegador.mjs';
import { filtroDeMezcla, sacar } from '../sacar.mjs';
import { enRenglones, srt, trozos } from '../subtitulos.mjs';
import { crearEstudio, guardarToma, leerOculto, pedidoMalo, pedirAElevenLabs, tiemposUtiles, usarToma } from '../voz.mjs';

const AQUI = path.resolve(import.meta.dirname, '..');
const SIN_EQUIPO = !buscarChrome() ? 'no hay Chrome' : !buscarFfmpeg() ? 'no hay ffmpeg' : false;
const cerca = (a, b, margen, que = '') => assert.ok(Math.abs(a - b) <= margen, `${que} ${a} no está a ${margen} de ${b}`);
const largo = ([a, b], [c, d]) => Math.hypot(a - c, b - d);
const callado = async (t, f) => {
  t.mock.method(console, 'log', () => {});
  return f();
};
function temporal(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'video-prueba-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }));
  return d;
}
const proyecto = (t, hoja = { segundos: 2 }) => {
  const d = temporal(t);
  fs.writeFileSync(path.join(d, 'video.json'), typeof hoja === 'string' ? hoja : JSON.stringify(hoja));
  return d;
};

test('todos los programas de video tienen pruebas con su nombre', () => {
  const lista = ['', 'motor'].flatMap((d) => fs.readdirSync(path.join(AQUI, d)).filter((f) => f.endsWith('.mjs')).map((f) => f.replace('.mjs', '')));
  const texto = fs.readFileSync(import.meta.filename, 'utf8');
  assert.equal(lista.length, 13);
  for (const p of lista) assert.ok(texto.includes(`test('${p}: `), `${p}.mjs no tiene pruebas`);
});

test('ningún programa de video usa paquetes de otros', () => {
  const archivos = ['', 'motor', 'ejemplo'].flatMap((d) => fs.readdirSync(path.join(AQUI, d)).filter((f) => /\.(mjs|html)$/.test(f)).map((f) => path.join(AQUI, d, f)));
  for (const f of archivos) {
    for (const [, de] of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import\()\s*'([^']+)'/g)) assert.match(de, /^(node:|\.{1,2}\/|\/motor\/|\/proyecto\/)/, `${path.basename(f)} trae ${de}`);
  }
});

test('tiempo: las curvas van de 0 a 1 y las claves mezclan listas', () => {
  for (const f of [suave, llega]) assert.deepEqual([f(-1), f(0), f(1), f(2)], [0, 0, 1, 1]);
  assert.ok(Math.max(...Array.from({ length: 50 }, (_, i) => llega(i / 50))) > 1.02, 'llega debe pasarse un poco');
  assert.equal(tramo(3, 2, 4), 0.5);
  assert.deepEqual(mezcla([0, [10, 20]], [10, [20, 40]], 0.5), [5, [15, 30]]);
  const k = [[1, [0, 0]], [2, [10, 4]], [3, [0, 0]]];
  assert.deepEqual([claves(0, k), claves(1.5, k), claves(2, k), claves(9, k)], [[0, 0], [5, 2], [10, 4], [0, 0]]);
});

test('tiempo: la misma semilla da siempre el mismo azar', () => {
  const serie = (s) => Array.from({ length: 5 }, azar(s));
  assert.deepEqual(serie(8), serie(8));
  assert.notDeepEqual(serie(8), serie(9));
  for (const s of [0, -3, 2 ** 31 - 1, 1e12]) assert.ok(serie(s).every((v) => v > 0 && v < 1), `semilla ${s}`);
});

test('dibujo: la curva pasa por los puntos, y un miembro deja su silueta cerrada', () => {
  const p = [[0, 0, 5], [10, 20, 8], [30, 5, 2]];
  const q = curva(p, { partes: 4 });
  for (const [i, punto] of p.entries()) q[i * 4].forEach((v, j) => cerca(v, punto[j], 1e-9));
  assert.equal(curva(p, { cerrada: true, partes: 4 }).length, 12);
  const pasos = [];
  miembro(new Proxy({}, { get: (_, k) => (...a) => pasos.push([k, ...a]), set: () => true }), p, '#000');
  assert.equal(pasos.filter(([k]) => k === 'fill').length, 3); // silueta y dos puntas
  assert.ok(pasos.flat().every((v) => typeof v !== 'number' || Number.isFinite(v)));
});

test('persona: brazos y piernas conservan su largo y llegan a donde les dicen', () => {
  for (const hasta of [[60, 40], [-90, 10], [5, 5], [0, 160]]) {
    const { medio, punta } = doblar([0, 0], hasta, 84, 84);
    cerca(largo([0, 0], medio), 84, 0.01);
    cerca(largo(medio, punta), 84, 0.01);
    assert.ok(largo(punta, hasta) < 0.02, `no llegó a ${hasta}`);
  }
});

test('persona: si algo queda lejos, el miembro se estira hacia allá sin despegarse', () => {
  const { medio, punta } = doblar([0, 0], [500, 0], 84, 84);
  cerca(punta[0], 168, 0.1);
  cerca(largo(medio, punta), 84, 0.01);
  for (const v of Object.values(doblar([0, 0], [0, 0], 84, 84))) assert.ok(v.every(Number.isFinite));
});

test('persona: al caminar siempre hay un pie en el piso y ninguno salta de lugar', () => {
  let antes = paso(0);
  for (let f = 0.01; f <= 2; f += 0.01) {
    const pies = paso(f);
    assert.ok(pies.some(([, alto]) => alto === 0), `los dos en el aire en ${f}`);
    pies.forEach(([x], i) => assert.ok(Math.abs(x - antes[i][0]) < 8, `el pie ${i} saltó en ${f.toFixed(2)}`));
    antes = pies;
  }
  for (const f of [0.1, 0.3, 0.7, 1.9]) paso(f - 2).flat().forEach((v, i) => cerca(v, paso(f).flat()[i], 1e-9, `caminar hacia atrás, fase ${f - 2}:`));
});

test('persona: parada, casi estira las piernas; y dice dónde quedó la mano, también al revés', () => {
  const e = esqueleto();
  for (const [i, { punta }] of e.piernas.entries()) assert.ok(largo(punta, [e.pies[i][0], -14]) < 0.02, 'el pie se despegó del piso');
  assert.ok(MEDIDAS.pierna * 2 > -MEDIDAS.cadera - 14);
  assert.deepEqual(donde({ x: 100, y: 500, escala: 2 }, [10, -50]), [120, 400]);
  assert.deepEqual(donde({ x: 100, y: 500, escala: 2, mira: -1 }, [10, -50]), [80, 400]);
  assert.equal(oscurecer('#FF8000', 0.5), '#804000');
});

test('persona: la mano dice dónde quedó de verdad, y el codo se dobla para el lado que pidas', () => {
  const lejos = { x: 0, y: 0, pose: { manos: [[-58, -226], [900, MEDIDAS.hombro]] } };
  const [x] = dondeMano(lejos);
  cerca(x, 30 + 2 * MEDIDAS.brazo, 0.1);
  const codo = (lado) => esqueleto({ manos: [[0, -300], [100, -300]], codos: [lado, 1] }).brazos[0].medio;
  assert.ok(largo(codo(1), codo(-1)) > 40);
});

test('persona: lo que agarra se pinta después de la palma y antes de los dedos', () => {
  const pintar = (sostiene) => {
    const pasos = [];
    persona(new Proxy({}, { get: (_, k) => () => pasos.push(k), set: () => true }), { x: 0, y: 0, sostiene: [null, sostiene && (() => pasos.push('objeto'))] });
    return pasos;
  };
  const pasos = pintar(true);
  const i = pasos.indexOf('objeto');
  assert.equal(pasos.filter((p) => p === 'objeto').length, 1);
  assert.equal(pasos.slice(i).filter((p) => p === 'fill').length, 9, 'faltan los tres dedos encima'); // cada dedo: silueta y dos puntas
  assert.ok(!pintar(false).includes('objeto'));
});

test('motor: la cámara nunca muestra el borde de la escena', () => {
  assert.deepEqual(encuadre([0, 0, 2], 1080, 1920), [270, 480, 2]);
  assert.deepEqual(encuadre([9999, 9999, 2], 1080, 1920), [810, 1440, 2]);
  assert.deepEqual(encuadre([100, 100, 0.5], 1080, 1920), [540, 960, 1]);
});

/** Frecuencia real de un sonido, contando vueltas completas con el parecido consigo mismo. */
function afinacion(x, nota) {
  const espera = MUESTRAS / hercios(nota);
  const vueltas = Math.min(30, Math.max(4, Math.floor(6000 / espera))); // con más, se confunde con la vuelta vecina
  const parecido = (d) => {
    let s = 0;
    for (let i = 4000; i < 14000; i++) s += x[i] * x[i + d];
    return s;
  };
  let mejor = 0;
  let donde_ = 0;
  for (let d = Math.floor(espera * vueltas * 0.988); d <= espera * vueltas * 1.012; d++) {
    const v = parecido(d);
    if (v > mejor) [mejor, donde_] = [v, d];
  }
  const [a, b, c] = [-1, 0, 1].map((k) => parecido(donde_ + k));
  return 1200 * Math.log2((espera * vueltas) / (donde_ + (a - c) / (2 * (a - 2 * b + c))));
}

test('instrumentos: las cuerdas y las campanas salen afinadas', () => {
  for (const nota of [40, 48, 57, 64, 69, 76, 84]) {
    cerca(afinacion(cuerda(nota, 0.8, 0.5, 0.999), nota), 0, 4, `cuerda ${nota}, en centésimas de semitono:`);
    cerca(afinacion(campana(nota), nota), 0, 4, `campana ${nota}:`);
  }
});

test('instrumentos: el WAV queda bien escrito, no se satura y lo que se sale de la pista no daña nada', (t) => {
  const p = crearPista(0.5);
  const fuerte = hacer(0.2, () => 1);
  for (const s of [-0.1, 0, 0.45, 9]) poner(p, fuerte, s, 3, 1);
  assert.ok(Math.max(...p[0]) < 1e-6, 'lo de la derecha no suena a la izquierda');
  const b = fs.readFileSync(guardarWav(path.join(temporal(t), 'a.wav'), p));
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 15), 'RIFFWAVEfmt');
  assert.equal(b.length, 44 + 0.5 * MUESTRAS * 4);
  assert.equal(b.readUInt32LE(4), b.length - 8);
  const valores = Array.from({ length: (b.length - 44) / 2 }, (_, i) => b.readInt16LE(44 + i * 2));
  cerca(Math.max(...valores), 0.89 * 32767, 2);
});

test('herramientas: busca en el PATH y respeta la ruta que tú le digas', (t) => {
  const d = temporal(t);
  const f = path.join(d, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  fs.writeFileSync(f, '');
  assert.equal(enElPath(['ffmpeg'], { Path: `no-existe${path.delimiter}${d}` }), f);
  assert.equal(enElPath(['ffmpeg'], { PATH: '' }), null);
  assert.equal(buscarFfmpeg({ PATH: '', FFMPEG: f }), f);
  assert.equal(buscarFfmpeg({ PATH: d, FFMPEG: path.join(d, 'no') }), null, 'una ruta mala no se cambia por otra en silencio');
  assert.equal(buscarChrome({ CHROME: f }), f);
  const chromium = path.join(d, 'Chromium/Application/chrome.exe');
  fs.mkdirSync(path.dirname(chromium), { recursive: true });
  fs.writeFileSync(chromium, '');
  assert.equal(buscarChrome({ LOCALAPPDATA: d }, 'win32'), chromium);
});

test('herramientas: completa video.json y explica lo que está mal', (t) => {
  assert.throws(() => leerProyecto(temporal(t)), /no hay video\.json/);
  assert.throws(() => leerProyecto(proyecto(t, '{ "segundos": 3, }')), /comas/);
  for (const [hoja, motivo] of [[{}, /segundos/], [{ segundos: 0 }, /segundos/], [{ segundos: 601 }, /entre 1 y 600/], [{ segundos: 3, nombre: '../x' }, /nombre/], [{ segundos: 3, alto: 1921 }, /alto/], [{ segundos: 3, cuadros: 7 }, /cuadros/]]) assert.throws(() => leerProyecto(proyecto(t, hoja)), motivo);
  const p = leerProyecto(proyecto(t));
  assert.deepEqual([p.cuadros, p.alto, p.voz, p.inicioVoz], [30, 1920, null, 0.5]);
});

test('navegador: solo entrega archivos de las dos carpetas', async (t) => {
  const d = temporal(t);
  fs.mkdirSync(path.join(d, 'a', 'b'), { recursive: true });
  for (const f of ['a/si.mjs', 'a/b/si.json', 'a/.oculto.json', 'a/no.txt', 'fuera.json']) fs.writeFileSync(path.join(d, f), '1');
  const c = { proyecto: path.join(d, 'a') };
  assert.ok(archivoDe('/proyecto/si.mjs?x=1', c) && archivoDe('/proyecto/b/si.json', c));
  for (const u of ['/proyecto/../fuera.json', '/proyecto/%2e%2e/fuera.json', '/proyecto/..%2ffuera.json', '/proyecto/..%5cfuera.json', '/proyecto/.oculto.json', '/proyecto/no.txt', '/proyecto', '/otra/si.mjs', '/toString/si.mjs', '/%', '//']) assert.equal(archivoDe(u, c), null, u);
  const s = await servir(c);
  t.after(() => s.close());
  const { port } = s.address();
  const pide = (host, method = 'GET') => new Promise((r) => http.request({ port, host: '127.0.0.1', path: '/proyecto/si.mjs', method, headers: { host }, agent: false }, (x) => x.resume().on('end', () => r(x.statusCode))).end());
  assert.deepEqual([await pide(`127.0.0.1:${port}`), await pide('example.com'), await pide(`127.0.0.1:${port}`, 'POST')], [200, 404, 404]);
});

test('navegador: limpia los perfiles que quedaron, sin tocar los que están en uso ni otras carpetas', (t) => {
  const d = temporal(t);
  for (const n of ['video-chrome-11-abc', 'video-chrome-22-abc', 'video-chrome-viejo', 'otra-11-cosa']) fs.mkdirSync(path.join(d, n, 'x'), { recursive: true });
  limpiarPerfiles(d, (id) => id === 22);
  assert.deepEqual(fs.readdirSync(d).sort(), ['otra-11-cosa', 'video-chrome-22-abc', 'video-chrome-viejo']);
});

test('sacar: arma la mezcla según lo que haya', () => {
  assert.equal(filtroDeMezcla({ segundos: 5 }), null);
  const todo = filtroDeMezcla({ voz: 1, musica: 2, efectos: 3, segundos: 5, inicioVoz: 0.25 });
  assert.match(todo, /\[1:a\].*adelay=250:all=1.*asplit=3\[voz\]\[guia1\]\[guia2\]/);
  assert.equal(todo.match(/sidechaincompress/g).length, 2);
  assert.match(todo, /amix=inputs=3/);
  assert.match(filtroDeMezcla({ voz: 1, musica: 2, segundos: 5 }), /asplit=2\[voz\]\[guia1\];/);
  assert.match(filtroDeMezcla({ voz: 1, segundos: 5 }), /asplit=1\[voz\];/);
  const sin = filtroDeMezcla({ musica: 1, efectos: 2, segundos: 5, volumen: { musica: -12 } });
  assert.doesNotMatch(sin, /sidechain/);
  assert.match(sin, /volume=-12dB/);
});

test('mirar: escoge los momentos y frena los que no existen', () => {
  assert.deepEqual(momentos(['1', '2.5'], 1, 10), [1, 2.5]);
  assert.deepEqual(momentos([], 0.5, 2), [0, 0.5, 1, 1.5]);
  assert.throws(() => momentos(['11'], 1, 10), /entre 0 y 10/);
  assert.throws(() => momentos(['hola'], 1, 10), /entre 0 y 10/);
  assert.throws(() => momentos([], 0.1, 10), /más de 60/);
});

const tiemposDe = (texto) => ({ characters: [...texto], character_start_times_seconds: [...texto].map((_, i) => i * 0.1), character_end_times_seconds: [...texto].map((_, i) => i * 0.1 + 0.1) });
const LLAVE = 'inventada'.repeat(4);
const PEDIDO = { texto: 'Hola.', voz: 'abcdefghij1234567890', modelo: 'eleven_v4', ajustes: { stability: 0.5 } };
async function estudio(t, opciones) {
  const s = crearEstudio({ llave: LLAVE, pedir: async () => ({ audio: 'QQ==', tiempos: {} }), ...opciones });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  t.after(() => (s.closeAllConnections(), s.close())); // si una prueba falla a mitad de un pedido, que no se quede esperando
  return async (cuerpo, headers = {}, ruta = '/grabar') => {
    const r = await fetch(`http://127.0.0.1:${s.address().port}${ruta}`, { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), headers });
    const texto = await r.text();
    assert.ok(!texto.includes(LLAVE), 'la llave salió en una respuesta');
    return { estado: r.status, ...JSON.parse(texto) };
  };
}

test('voz: el estudio graba sin entregar la llave, y no atiende a una página web', async (t) => {
  const avisos = [];
  let recibida;
  const pide = await estudio(t, { avisa: (m) => avisos.push(m), pedir: async (llave) => ((recibida = llave), { audio: 'QQ==', tiempos: {} }) });
  assert.equal((await pide(PEDIDO)).audio, 'QQ==');
  assert.equal(recibida, LLAVE);
  assert.equal((await pide(PEDIDO, { origin: 'https://example.com' })).estado, 403);
  assert.equal((await pide(PEDIDO, {}, '/otra')).estado, 404);
  assert.equal((await pide('{')).estado, 400);
  recibida = undefined;
  for (const malo of ['null', '7', '[]', '"hola"', { ...PEDIDO, voz: '../otra' }, { ...PEDIDO, texto: '' }]) assert.equal((await pide(malo)).estado, 400, JSON.stringify(malo));
  assert.equal(recibida, undefined, 'un pedido malo no debe llegar a ElevenLabs');
  assert.equal((await pide(PEDIDO)).estado, 200, 'el estudio sigue abierto');
  assert.ok(!avisos.join().includes(LLAVE));
  const fragil = await estudio(t, { avisa: () => { throw new Error(LLAVE); } });
  for (let i = 0; i < 2; i++) assert.equal((await fragil(PEDIDO)).estado, 500, 'un error inesperado no debe cerrar el estudio');
});

test('voz: el tope de letras vale aunque lleguen dos pedidos a la vez, y un rechazo no gasta', async (t) => {
  const pide = await estudio(t, { tope: 8 });
  assert.deepEqual((await Promise.all([pide(PEDIDO), pide(PEDIDO)])).map((r) => r.estado).sort(), [200, 429]);
  let falla = true;
  const avisos = [];
  const otro = await estudio(t, { tope: 8, avisa: (m) => avisos.push(m), pedir: async () => { if (falla) throw Object.assign(new Error(LLAVE), { estado: 401 }); return { audio: 'QQ==', tiempos: {} }; } });
  assert.match((await otro(PEDIDO)).error, /llave no sirve/);
  assert.match(avisos.join(), /No se grabó/);
  assert.ok(!avisos.join().includes(LLAVE), 'la llave salió en un aviso');
  falla = false;
  assert.equal((await otro(PEDIDO)).estado, 200);
});

test('voz: revisa el pedido antes de gastar', () => {
  assert.equal(pedidoMalo(PEDIDO), null);
  for (const cambio of [{ texto: ' ' }, { texto: 'a'.repeat(5001) }, { voz: '../otra' }, { voz: undefined }, { modelo: 'otro' }, { modelo: 'toString' }, { ajustes: { stability: NaN } }, { ajustes: { speed: 3 } }, { ajustes: null }]) assert.ok(pedidoMalo({ ...PEDIDO, ...cambio }), JSON.stringify(cambio));
  for (const nada of [undefined, null, 7, 'hola', []]) assert.ok(pedidoMalo(nada));
});

test('voz: si ElevenLabs no manda los tiempos, guarda el audio que ya pagaste y lo dice', (t) => {
  const p = leerProyecto(proyecto(t));
  const hay = (f) => fs.existsSync(path.join(p.raiz, 'voz', f));
  assert.match(guardarToma(p, 'a', { audio: 'QQ==', tiempos: tiemposDe('Hola.') }, 5), /^Toma a: 0\.5 segundos, 5 letras\.$/);
  assert.match(usarToma(p, 'a'), /Termina en el segundo 1\.0\.$/);
  assert.ok(hay('voz.json'));
  for (const tiempos of [null, undefined, {}, { ...tiemposDe('Hola.'), characters: [] }]) {
    assert.equal(tiemposUtiles(tiempos), null);
    assert.match(guardarToma(p, 'a', { audio: 'QQ==', tiempos }, 5), /no mandó los tiempos.*no para hacer subtítulos/);
    assert.ok(hay('toma-a.mp3') && !hay('toma-a.json'), 'quedaron los tiempos de otra toma');
  }
  assert.match(usarToma(p, 'a'), /no mandó los tiempos/);
  assert.ok(hay('voz.mp3') && !hay('voz.json'));
  assert.throws(() => usarToma(p, 'b'), /No está la toma b/);
});

test('voz: no pisa una toma que ya existe, porque grabarla otra vez cuesta', (t) => {
  const d = proyecto(t);
  fs.mkdirSync(path.join(d, 'voz'));
  fs.writeFileSync(path.join(d, 'voz', 'toma-a.mp3'), 'la de antes');
  // No hay guion.txt, así que ninguna de estas corridas llega a pedir una grabación
  const queja = (...args) => {
    try {
      execFileSync(process.execPath, [path.join(AQUI, 'voz.mjs'), 'grabar', d, ...args], { stdio: 'pipe' });
    } catch (e) {
      return e.stderr.toString();
    }
    return 'no se quejó';
  };
  assert.match(queja('--toma', 'a'), /Ya existe la toma a/);
  for (const args of [['--toma', 'b'], ['--toma', 'a', '--reemplazar']]) assert.match(queja(...args), /Falta guion\.txt/);
  assert.equal(fs.readFileSync(path.join(d, 'voz', 'toma-a.mp3'), 'utf8'), 'la de antes');
});

test('voz: entiende la respuesta de ElevenLabs, también cuando viene incompleta', async (t) => {
  let cuerpo = { audio_base64: 'QQ==', alignment: null };
  const red = t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(cuerpo)));
  assert.deepEqual(await pedirAElevenLabs(LLAVE, PEDIDO), { audio: 'QQ==', tiempos: null });
  const [direccion, { headers, body }] = red.mock.calls[0].arguments;
  assert.ok(direccion.includes(PEDIDO.voz) && !direccion.includes(LLAVE) && !body.includes(LLAVE));
  assert.equal(headers['xi-api-key'], LLAVE);
  cuerpo = { alignment: null };
  await assert.rejects(pedirAElevenLabs(LLAVE, PEDIDO), (e) => /sin audio/.test(e.razon) && !e.estado);
});

test('voz: al pegar la llave no se escribe en la pantalla', async () => {
  const falso = () => Object.assign(new EventEmitter(), { isTTY: true, setRawMode() {}, setEncoding() {}, resume() {}, pause() {} });
  let pantalla = '';
  const salida = { write: (s) => (pantalla += s) };
  const entrada = falso();
  const llave = leerOculto(entrada, salida, (s) => s === LLAVE);
  entrada.emit('data', 'corta\r');
  entrada.emit('data', `\x1b[200~${LLAVE}x\x7f\x1b[201~\r`);
  assert.equal(await llave, LLAVE);
  assert.match(pantalla, /no parece una llave/);
  assert.ok(!pantalla.includes(LLAVE) && !pantalla.includes('corta'));
  await assert.rejects(leerOculto({ isTTY: false }, salida, () => true), /terminal/);
  const otra = falso();
  const cerrada = leerOculto(otra, salida, () => true);
  otra.emit('data', '\x03');
  await assert.rejects(cerrada, /Cerrado/);
});

test('medir: distingue una voz plana de una que sube y baja', () => {
  const tono = (f) => {
    let v = 0;
    return Float32Array.from({ length: 32000 }, (_, i) => {
      v += f(i / 32000) / 16000;
      return 0.3 * Math.sin(2 * Math.PI * v) + 0.15 * Math.sin(4 * Math.PI * v) + 0.1 * Math.sin(6 * Math.PI * v);
    });
  };
  const plana = medir(tono(() => 150));
  cerca(plana.tono, 150, 3, 'tono');
  assert.ok(plana.recorrido < 0.6, `recorrido ${plana.recorrido}`);
  const viva = medir(tono((k) => 100 * 2 ** k)); // sube una octava: 12 semitonos, y se mira el 90 % del medio
  cerca(viva.recorrido, 10.8, 0.8, 'recorrido');
  // En muchas voces suena más el doble del tono que el tono mismo, y no debe confundirse
  const doble = medir(Float32Array.from({ length: 32000 }, (_, i) => 0.2 * Math.sin((2 * Math.PI * 130 * i) / 16000) + 0.3 * Math.sin((4 * Math.PI * 130 * i) / 16000)));
  cerca(doble.tono, 130, 3, 'tono con el doble más fuerte');
  assert.throws(() => medir(new Float32Array(32000)), /voz clara/);
});

test('subtitulos: parte donde se respira, sin perder ni una letra', () => {
  const texto = '…Hoy vale 3.5 y mañana más. ¿Y si no? Una frase bien larga que sigue y sigue, con una coma en la mitad, para que no quepa en dos renglones de ninguna manera posible.\n\nFin';
  const lista = trozos(texto);
  assert.equal(lista.join('').replace(/\s/g, ''), texto.replace(/\s/g, ''));
  assert.ok(lista.includes('…Hoy vale 3.5 y mañana más.') || lista[1]?.startsWith('Hoy vale 3.5'), lista[0]);
  for (const x of lista) assert.ok(enRenglones(x).split('\n').every((r) => r.length <= 42 || !r.includes(' ')), x);
  assert.equal(trozos('a'.repeat(200)).join('').length, 200);
});

test('subtitulos: usa los tiempos de la voz y ninguno pisa al siguiente', () => {
  const s = srt(tiemposDe('Hola a todos.\n\nEsto sigue.'), { inicio: 0.5, segundos: 3.2 });
  assert.match(s, /^1\n00:00:00,500 --> 00:00:01,960\nHola a todos\.\n\n2\n00:00:02,000 --> 00:00:03,200\nEsto sigue\.\n$/);
});

test('comprobar: lee las medidas de ffmpeg y dice qué está mal', () => {
  const texto = '  Duration: 00:00:10.00, start\n  Stream #0:0: Video: h264, yuv420p, 1080x1920, 30 fps\n freeze_start: 3\n freeze_duration: 1.4\n freeze_start: 9\n    I:         -15.2 LUFS\n    Peak:       -1.3 dBFS';
  const m = leerMedidas(texto);
  assert.deepEqual([m.duracion, m.ancho, m.volumen, m.pico, m.quietos], [10, 1080, -15.2, -1.3, [{ desde: 3, dura: 1.4 }, { desde: 9, dura: 1 }]]);
  assert.deepEqual(juzgar(m).filter(([, bien]) => !bien).map(([que]) => que), ['Tramos quietos']);
  assert.deepEqual(juzgar(leerMedidas(`${texto.replace('-15.2', '-21').replace('1080x', '540x').replace('freeze_duration: 1.4', 'freeze_duration: 0.8')}\n black_start:2 `)).filter(([, bien]) => !bien).map(([que]) => que), ['Tamaño', 'Volumen', 'Cuadros negros']);
  assert.deepEqual([-1, -0.9].map((pico) => juzgar({ ...m, pico })[2][1]), [true, false]);
  assert.match(juzgar({ ...m, alto: 1080 })[0][2], /cuadrado/);
  assert.equal(juzgar({ ...m, ancho: 540 }, 1.5, true)[0][1], true, 'una prueba mide la mitad');
  assert.equal(juzgar({ ...m, volumen: null, pico: null })[1][1], false);
});

test('sacar: el ejemplo sale completo desde cualquier carpeta, con imagen y sonido, y se puede mirar y comprobar', { skip: SIN_EQUIPO, timeout: 240000 }, async (t) => {
  const d = path.join(temporal(t), 'ejemplo');
  fs.cpSync(path.join(AQUI, 'ejemplo'), d, { recursive: true, filter: (f) => !/[\\/](salida|voz)$/.test(f) });
  await callado(t, async () => {
    const video = await sacar([d, '--prueba', '--liviana']);
    const medidas = Object.fromEntries((await comprobar([video])).map(([que, bien]) => [que, bien]));
    assert.deepEqual(medidas, { Tamaño: true, Volumen: true, Pico: true, 'Cuadros negros': true, 'Tramos quietos': true });
    assert.ok(fs.existsSync(video.replace('.mp4', '-liviana.mp4')));
    for (const hoja of [await mirar([d, '0', '5', '10', '--nombre', 'antes']), await mirar([video, '--cada', '2'])]) assert.ok(fs.statSync(hoja).size > 5000);
    const corto = await sacar([d, '--prueba', '--desde', '2', '--hasta', '3']);
    assert.match(path.basename(corto), /-2-3\.mp4$/);
  });
  assert.deepEqual(fs.readdirSync(path.join(d, 'salida')).filter((f) => /mudo|pasadas/.test(f)), []);
});

test('sacar: si la escena está mal escrita, lo dice y no deja Chrome abierto', { skip: SIN_EQUIPO, timeout: 60000 }, async (t) => {
  const d = proyecto(t);
  await assert.rejects(sacar([d, '--prueba']), /No pude cargar escenas\.mjs/);
  fs.writeFileSync(path.join(d, 'escenas.mjs'), 'export default { escenas: [{ hasta: 2, pinta() { noExiste(); } }] };');
  await assert.rejects(sacar([d, '--prueba']), /Error en tus escenas.*noExiste/);
});

test('los programas muestran su error en una línea y terminan mal', () => {
  for (const [p, args, motivo] of [['sacar', ['no-hay'], /no hay video\.json/], ['mirar', ['no-hay'], /no hay video\.json/], ['voz', [], /abrir, grabar o usar/], ['medir', [], /qué archivos/], ['subtitulos', ['no-hay'], /no hay video\.json/], ['comprobar', [], /qué video/], ['comprobar', ['no-hay.mp4'], /No encontré no-hay\.mp4/]]) {
    assert.throws(() => execFileSync(process.execPath, [path.join(AQUI, `${p}.mjs`), ...args], { stdio: 'pipe' }), (e) => e.status === 1 && motivo.test(e.stderr) && e.stderr.toString().trim().split('\n').length === 1, p);
  }
});
