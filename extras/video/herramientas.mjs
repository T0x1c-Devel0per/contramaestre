// Encuentra ffmpeg y Chrome, y lee la hoja del proyecto. No instala nada.
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FFMPEG = 'No encontré ffmpeg. Instálalo como dice el README y abre otra terminal, o di dónde está con la variable FFMPEG.';
const CHROME = 'No encontré Chrome, Chromium ni Edge. Instala uno, o di dónde está con la variable CHROME.';

/** Busca un programa en las carpetas del PATH, sin ejecutarlo. */
export function enElPath(nombres, env = process.env, sistema = process.platform) {
  const clave = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
  const finales = sistema === 'win32' ? ['.exe'] : [''];
  for (const carpeta of (env[clave] ?? '').split(path.delimiter).filter(Boolean)) {
    for (const nombre of nombres) for (const fin of finales) {
      const f = path.join(carpeta, nombre + fin);
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
    }
  }
  return null;
}

export function buscarFfmpeg(env = process.env) {
  if (env.FFMPEG) return fs.existsSync(env.FFMPEG) ? env.FFMPEG : null;
  return enElPath(['ffmpeg'], env);
}

export function buscarChrome(env = process.env, sistema = process.platform) {
  if (env.CHROME) return fs.existsSync(env.CHROME) ? env.CHROME : null;
  const casa = os.homedir();
  const sitios = {
    win32: [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [path.join(d, 'Google/Chrome/Application/chrome.exe'), path.join(d, 'Chromium/Application/chrome.exe'), path.join(d, 'Microsoft/Edge/Application/msedge.exe')]),
    darwin: ['/Applications', path.join(casa, 'Applications')].flatMap((d) => ['Google Chrome', 'Chromium', 'Microsoft Edge'].map((n) => `${d}/${n}.app/Contents/MacOS/${n}`)),
  }[sistema] ?? [];
  return sitios.find((f) => fs.existsSync(f)) ?? enElPath(['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'], env, sistema);
}

export function exigir(busca, mensaje) {
  const f = busca();
  if (!f) throw new Error(mensaje);
  return f;
}
export const ffmpeg = () => exigir(buscarFfmpeg, FFMPEG);
export const chrome = () => exigir(buscarChrome, CHROME);

/** Corre ffmpeg y devuelve lo que escribe. Si falla, muestra sus últimas líneas. */
export function correrFfmpeg(args) {
  return new Promise((bien, mal) => {
    execFile(ffmpeg(), ['-hide_banner', '-nostdin', '-y', ...args], { maxBuffer: 1e8, windowsHide: true }, (error, _, texto) => {
      if (error) mal(new Error(`ffmpeg falló: ${texto.trim().split(/\r?\n/).slice(-4).join(' ')}`));
      else bien(texto);
    });
  });
}

/** Sonido de un archivo como números entre -1 y 1, en un solo canal. */
export function muestras(archivo, porSegundo = 16000) {
  const r = spawnSync(ffmpeg(), ['-v', 'error', '-i', archivo, '-ac', '1', '-ar', String(porSegundo), '-f', 's16le', '-'], { maxBuffer: 1e9, windowsHide: true });
  if (r.status !== 0) throw new Error(`No pude leer ${path.basename(archivo)}.`);
  return Float32Array.from({ length: r.stdout.length >> 1 }, (_, i) => r.stdout.readInt16LE(i * 2) / 32768);
}

/** Lee video.json y completa lo que falte. */
export function leerProyecto(carpeta) {
  const raiz = path.resolve(carpeta ?? '.');
  const hoja = path.join(raiz, 'video.json');
  if (!fs.existsSync(hoja)) throw new Error('En esa carpeta no hay video.json. Di la carpeta de tu video, por ejemplo: ejemplo');
  let v;
  try {
    v = JSON.parse(fs.readFileSync(hoja, 'utf8'));
  } catch {
    throw new Error('video.json no se puede leer: revisa las comas y las comillas.');
  }
  const p = { nombre: 'video', alto: 1920, cuadros: 30, inicioVoz: 0.5, volumen: {}, ...v, raiz };
  if (!(p.segundos > 0 && p.segundos <= 600)) throw new Error('video.json necesita "segundos", entre 1 y 600.');
  if (!/^[\p{L}\d_-]{1,60}$/u.test(p.nombre)) throw new Error('"nombre" solo puede llevar letras, números y guiones.');
  if (p.alto % 2 || p.alto < 480 || p.alto > 2400) throw new Error('"alto" tiene que ser par, entre 480 y 2400. El ancho siempre es 1080.');
  if (![24, 25, 30, 60].includes(p.cuadros)) throw new Error('"cuadros" puede ser 24, 25, 30 o 60.');
  const voz = path.join(raiz, 'voz', 'voz.mp3');
  return { ...p, salida: path.join(raiz, 'salida'), voz: fs.existsSync(voz) ? voz : null };
}

/** Muestra el error en una línea, sin la lista interna de Node. */
export async function principal(meta, corre) {
  if (!process.argv[1] || fs.realpathSync(process.argv[1]) !== fs.realpathSync(meta.filename)) return;
  try {
    await corre(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
