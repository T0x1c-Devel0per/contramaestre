// Abre Chrome sin ventana y le habla por su protocolo de depuración, con lo que Node ya trae.
// La página sale de un servidor que solo existe mientras corre, en este equipo y en un puerto al azar.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chrome } from './herramientas.mjs';

const TIPOS = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

// Nada de red propia, extensiones ni avisos de fallas: solo la página del motor.
const SIN_EXTRAS = ['--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update', '--disable-breakpad', '--disable-crash-reporter'];
const PERFIL = 'video-chrome-';

/** Borra los perfiles que dejó una corrida anterior. El nombre lleva el proceso que lo creó: si sigue vivo, no se toca. */
export function limpiarPerfiles(carpeta = os.tmpdir(), vivo = estaVivo) {
  for (const n of fs.readdirSync(carpeta)) {
    const [, id] = n.match(new RegExp(`^${PERFIL}(\\d+)-`)) ?? [];
    if (!id || vivo(Number(id))) continue;
    try {
      fs.rmSync(path.join(carpeta, n), { recursive: true, force: true });
    } catch {} // lo usa todavía un Chrome que se está cerrando: queda para la próxima
  }
}
function estaVivo(id) {
  try {
    process.kill(id, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/** Windows tarda en soltar los archivos de Chrome. Insiste un poco y, si no puede, lo deja para la próxima corrida. */
async function borrarPerfil(perfil) {
  for (let i = 0; i < 12; i++) {
    try {
      return await fs.promises.rm(perfil, { recursive: true, force: true });
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
}

/** Convierte la dirección pedida en un archivo, o null si se sale de las dos carpetas o no es de un tipo conocido. */
export function archivoDe(url, carpetas) {
  let ruta;
  try {
    ruta = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return null;
  }
  const [, zona, ...resto] = ruta.split('/');
  if (!Object.hasOwn(carpetas, zona) || !TIPOS[path.extname(ruta)] || resto.some((r) => r.startsWith('.') || r.includes('\\'))) return null;
  const base = path.resolve(carpetas[zona]);
  const f = path.resolve(base, ...resto);
  return f.startsWith(base + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
}

export async function servir(carpetas) {
  const s = http.createServer((q, r) => {
    const f = q.method === 'GET' && q.headers.host === `127.0.0.1:${s.address().port}` ? archivoDe(q.url, carpetas) : null;
    if (!f) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TIPOS[path.extname(f)], 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((bien, mal) => s.once('error', mal).listen(0, '127.0.0.1', bien));
  return s;
}

/** Abre la página del motor con un proyecto. Devuelve { evaluar, cerrar }. */
export async function abrir({ raiz, alto, segundos }, escala = 1) {
  const programa = chrome();
  const servidor = await servir({ motor: path.join(import.meta.dirname, 'motor'), proyecto: raiz });
  limpiarPerfiles();
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), `${PERFIL}${process.pid}-`));
  const proceso = spawn(programa, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, ...SIN_EXTRAS, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  const termino = new Promise((r) => proceso.once('exit', r));
  let ws;
  const cerrar = async () => {
    try {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id: 0, method: 'Browser.close' }));
      else proceso.kill();
    } catch {
      proceso.kill();
    }
    const plazo = setTimeout(() => proceso.kill('SIGKILL'), 5000);
    await termino;
    clearTimeout(plazo);
    servidor.closeAllConnections();
    servidor.close();
    await borrarPerfil(perfil);
  };

  try {
    const direccion = await new Promise((bien, mal) => {
      let texto = '';
      const plazo = setTimeout(() => mal(new Error('Chrome no contestó en 30 segundos.')), 30000);
      const deja = (f) => (v) => (clearTimeout(plazo), f(v));
      proceso.once('error', deja(() => mal(new Error('No pude abrir Chrome.'))));
      proceso.once('exit', deja(() => mal(new Error(`Chrome se cerró al abrir. ${texto.trim().split('\n').at(-1) ?? ''}`))));
      proceso.stderr.on('data', (d) => {
        texto = (texto + d).slice(-4000);
        const m = texto.match(/ws:\/\/127\.0\.0\.1:\d+\/\S+/);
        if (m) deja(bien)(m[0]);
      });
    });
    ws = new WebSocket(direccion);
    await new Promise((bien, mal) => {
      ws.addEventListener('open', bien, { once: true });
      ws.addEventListener('error', () => mal(new Error('No pude hablar con Chrome.')), { once: true });
    });

    const esperan = new Map();
    let n = 0;
    ws.addEventListener('message', ({ data }) => {
      const { id, result, error } = JSON.parse(data);
      const e = esperan.get(id);
      if (!e) return;
      esperan.delete(id);
      if (error) e.mal(new Error(`Chrome: ${error.message}`));
      else e.bien(result);
    });
    ws.addEventListener('close', () => {
      for (const { mal } of esperan.values()) mal(new Error('Chrome se cerró antes de terminar.'));
      esperan.clear();
    });
    const pedir = (method, params = {}, sessionId) => new Promise((bien, mal) => {
      esperan.set(++n, { bien, mal });
      ws.send(JSON.stringify({ id: n, method, params, sessionId }));
    });

    const { targetId } = await pedir('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await pedir('Target.attachToTarget', { targetId, flatten: true });
    const evaluar = async (expression) => {
      const r = await pedir('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (r.exceptionDetails) throw new Error(`Error en tus escenas: ${r.exceptionDetails.exception?.description?.split('\n').slice(0, 2).join(' ') ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    await pedir('Page.navigate', { url: `http://127.0.0.1:${servidor.address().port}/motor/pagina.html?alto=${alto}&segundos=${segundos}&escala=${escala}` }, sessionId);
    for (let i = 0; ; i++) {
      const estado = await evaluar('window.estado ?? ""').catch(() => '');
      if (estado === 'listo') break;
      if (estado) throw new Error(estado);
      if (i > 300) throw new Error('El motor no terminó de cargar en 30 segundos.');
      await new Promise((r) => setTimeout(r, 100));
    }
    return { evaluar, cerrar };
  } catch (e) {
    await cerrar();
    throw e;
  }
}
