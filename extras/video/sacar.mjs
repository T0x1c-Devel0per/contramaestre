// Saca el video de un proyecto: dibuja los cuadros en Chrome, hace el sonido y une todo con ffmpeg.
//   node extras/video/sacar.mjs <carpeta> [--prueba] [--desde 2] [--hasta 5] [--liviana]
//   --prueba   a media escala y más rápido; el archivo termina en -prueba
//   --liviana  suma otra versión que pesa menos de 10 MB, para los sitios que no reciben archivos grandes
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { correrFfmpeg, ffmpeg, leerProyecto, principal } from './herramientas.mjs';
import * as instrumentos from './motor/instrumentos.mjs';
import { abrir } from './navegador.mjs';

const COLOR = ['-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
const megas = (f) => `${(fs.statSync(f).size / 1e6).toFixed(1)} MB`;

/** Filtro de ffmpeg que junta las pistas. La música y los efectos bajan solos mientras hay voz. */
export function filtroDeMezcla({ voz, musica, efectos, segundos, inicioVoz = 0.5, volumen = {} }) {
  const partes = [];
  const suman = [];
  const largo = `apad=whole_dur=${segundos}`;
  const { musica: vm = -8, efectos: ve = -6, voz: vv = 4 } = volumen;
  if (voz !== undefined) {
    const copias = [musica, efectos].filter((x) => x !== undefined).length;
    partes.push(`[${voz}:a]aresample=48000,pan=stereo|c0=c0|c1=c0,adelay=${Math.round(inicioVoz * 1000)}:all=1,${largo},highpass=f=70,volume=${vv}dB,acompressor=threshold=-18dB:ratio=2.2:attack=8:release=140,asplit=${copias + 1}[voz]${copias ? '[guia1]' : ''}${copias > 1 ? '[guia2]' : ''}`);
    suman.push('[voz]');
  }
  let guia = 1;
  for (const [nombre, entrada, db, razon, umbral] of [['efectos', efectos, ve, 2.2, 0.05], ['musica', musica, vm, 3.2, 0.03]]) {
    if (entrada === undefined) continue;
    const sola = `[${entrada}:a]aresample=48000,volume=${db}dB,${largo}`;
    if (voz === undefined) partes.push(`${sola}[${nombre}]`);
    else partes.push(`${sola}[${nombre}0]`, `[${nombre}0][guia${guia++}]sidechaincompress=threshold=${umbral}:ratio=${razon}:attack=20:release=380[${nombre}]`);
    suman.push(`[${nombre}]`);
  }
  if (!suman.length) return null;
  const fin = Math.max(0, segundos - 0.6).toFixed(2);
  partes.push(`${suman.join('')}amix=inputs=${suman.length}:normalize=0,atrim=0:${segundos},afade=t=out:st=${fin}:d=0.6,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000[a]`);
  return partes.join(';');
}

async function dibujar(p, { escala, desde, hasta }, archivo) {
  const navegador = await abrir(p, escala);
  const codec = escala < 1 ? ['-preset', 'veryfast', '-crf', '21'] : ['-preset', 'medium', '-crf', '15', '-maxrate', '20M', '-bufsize', '30M'];
  const f = spawn(ffmpeg(), ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(p.cuadros), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', ...codec, '-g', String(p.cuadros), ...COLOR, archivo], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  let queja = '';
  f.stderr.on('data', (d) => (queja += d));
  f.stdin.on('error', () => {}); // si ffmpeg muere, lo cuenta su código de salida
  const fin = new Promise((r) => f.on('close', r));
  const [n0, n1] = [Math.round(desde * p.cuadros), Math.round(hasta * p.cuadros)];
  let anterior;
  try {
    for (let n = n0; n < n1 && f.exitCode === null; n += 8) {
      const grupo = Array.from({ length: Math.min(8, n1 - n) }, (_, i) => (n + i) / p.cuadros);
      for (const c of await navegador.evaluar(`[${grupo}].map((t) => window.cuadro(t, ${escala < 1 ? 0.92 : 0.95}))`)) {
        if (c) anterior = Buffer.from(c, 'base64');
        if (!f.stdin.write(anterior)) await Promise.race([new Promise((r) => f.stdin.once('drain', r)), fin]);
      }
      if (process.stdout.isTTY) process.stdout.write(`\rDibujando: ${Math.round((100 * Math.min(n + 8 - n0, n1 - n0)) / (n1 - n0))} %`);
    }
  } finally {
    f.stdin.end();
    await navegador.cerrar();
  }
  if (process.stdout.isTTY) process.stdout.write('\r                    \r');
  if (await fin) throw new Error(`ffmpeg falló al guardar los cuadros. ${queja.trim().split('\n').at(-1)}`);
}

export async function sacar(args) {
  const { values: o, positionals } = parseArgs({ args, allowPositionals: true, options: { prueba: { type: 'boolean' }, liviana: { type: 'boolean' }, desde: { type: 'string' }, hasta: { type: 'string' } } });
  const p = leerProyecto(positionals[0]);
  const [desde, hasta] = [Number(o.desde ?? 0), Math.min(Number(o.hasta ?? p.segundos), p.segundos)];
  if (!(desde >= 0 && hasta > desde)) throw new Error('Revisa --desde y --hasta: van en segundos y el primero es menor.');
  ffmpeg(); // antes de dibujar, para no perder el rato
  fs.mkdirSync(p.salida, { recursive: true });
  const tramo = desde > 0 || hasta < p.segundos;
  const nombre = path.join(p.salida, `${p.nombre}${o.prueba ? '-prueba' : ''}${tramo ? `-${desde}-${hasta}` : ''}`);
  const mudo = `${nombre}-mudo.mp4`;

  const pistas = {};
  const entradas = [];
  const suma = (clave, archivo) => {
    entradas.push('-i', archivo);
    pistas[clave] = entradas.length / 2; // la 0 es el video
  };
  if (p.voz) suma('voz', p.voz);
  const programa = path.join(p.raiz, 'sonido.mjs');
  if (fs.existsSync(programa)) {
    const { default: sonido } = await import(pathToFileURL(programa));
    for (const [clave, archivo] of Object.entries(await sonido({ segundos: p.segundos, carpeta: p.salida, instrumentos }))) suma(clave, archivo);
  }

  await dibujar(p, { escala: o.prueba ? 0.5 : 1, desde, hasta }, mudo);
  const final = `${nombre}.mp4`;
  const filtro = filtroDeMezcla({ ...pistas, segundos: p.segundos, inicioVoz: p.inicioVoz, volumen: p.volumen });
  if (filtro) {
    const corte = tramo ? `;[a]atrim=${desde}:${hasta},asetpts=PTS-STARTPTS[b]` : '';
    await correrFfmpeg(['-i', mudo, ...entradas, '-filter_complex', filtro + corte, '-map', '0:v', '-map', tramo ? '[b]' : '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', final]);
    fs.rmSync(mudo);
  } else fs.renameSync(mudo, final);
  console.log(`Listo: ${path.relative(process.cwd(), final)} (${megas(final)})`);
  if (o.liviana) {
    const copia = `${nombre}-liviana.mp4`;
    const [audio, tope] = [128, 9.4e6 * 8]; // en bits, con un margen para no pasar de 10 MB
    const video = Math.min(8000, Math.floor(tope / (hasta - desde) / 1000 - audio));
    if (video < 300) throw new Error('El video es muy largo para una copia de menos de 10 MB.');
    const registro = path.join(p.salida, 'dos-pasadas');
    const comun = ['-c:v', 'libx264', '-preset', 'medium', '-b:v', `${video}k`, '-maxrate', `${video * 2}k`, '-bufsize', `${video * 4}k`, ...COLOR, '-passlogfile', registro];
    await correrFfmpeg(['-i', final, ...comun, '-pass', '1', '-an', '-f', 'null', '-']);
    await correrFfmpeg(['-i', final, ...comun, '-pass', '2', '-c:a', 'aac', '-b:a', `${audio}k`, '-movflags', '+faststart', copia]);
    for (const f of fs.readdirSync(p.salida)) if (f.startsWith('dos-pasadas')) fs.rmSync(path.join(p.salida, f));
    console.log(`Copia liviana: ${path.relative(process.cwd(), copia)} (${megas(copia)})`);
  }
  return final;
}

await principal(import.meta, sacar);
