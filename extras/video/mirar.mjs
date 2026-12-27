// Hoja de cuadros: varios momentos en una sola imagen, para revisar sin ver el video.
//   node extras/video/mirar.mjs <carpeta> 0.5 2 3.4          los segundos que digas, dibujados al momento
//   node extras/video/mirar.mjs <carpeta> --cada 0.5         de principio a fin
//   node extras/video/mirar.mjs <video.mp4> --cada 0.5       de un video ya hecho
//   --columnas 6 --ancho 300, y --nombre antes para no pisar la hoja anterior
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { correrFfmpeg, leerProyecto, principal } from './herramientas.mjs';
import { abrir } from './navegador.mjs';

/** Segundos de la hoja: los pedidos, o uno cada tanto, hasta 60. */
export function momentos(pedidos, cada, segundos) {
  const t = pedidos.length ? pedidos.map(Number) : Array.from({ length: Math.ceil(segundos / cada - 1e-9) }, (_, i) => Number((i * cada).toFixed(3)));
  if (t.some((x) => !(x >= 0 && x <= segundos))) throw new Error(`Los momentos van en segundos, entre 0 y ${segundos}.`);
  if (t.length > 60) throw new Error('Son más de 60 cuadros. Sube el valor de --cada o pide menos.');
  return t;
}

export async function mirar(args) {
  const { values: o, positionals: [origen, ...pedidos] } = parseArgs({ args, allowPositionals: true, options: { cada: { type: 'string', default: '1' }, columnas: { type: 'string', default: '6' }, ancho: { type: 'string', default: '300' }, nombre: { type: 'string', default: 'hoja' } } });
  const [cada, columnas, ancho] = [o.cada, o.columnas, o.ancho].map(Number);
  if (!(cada > 0 && columnas >= 1 && ancho >= 60)) throw new Error('Revisa --cada, --columnas y --ancho.');
  if (!/^[\p{L}\d_-]{1,40}$/u.test(o.nombre)) throw new Error('--nombre solo puede llevar letras, números y guiones.');
  const mosaico = (n) => `scale=${ancho}:-2,tile=${columnas}x${Math.ceil(n / columnas)}:padding=4`;
  if (/\.(mp4|mov|webm)$/i.test(origen ?? '')) {
    if (!fs.existsSync(origen)) throw new Error('No encontré ese video.');
    const [, h, m, s] = (await correrFfmpeg(['-i', origen, '-t', '0.01', '-f', 'null', '-'])).match(/Duration: (\d+):(\d+):([\d.]+)/) ?? [];
    const lista = momentos([], cada, h * 3600 + m * 60 + Number(s));
    const hoja = origen.replace(/\.\w+$/, `-${o.nombre}.jpg`);
    await correrFfmpeg(['-i', origen, '-vf', `fps=1/${cada}:start_time=0:round=down,${mosaico(lista.length)}`, '-frames:v', '1', '-q:v', '3', hoja]);
    console.log(`Hoja: ${path.relative(process.cwd(), hoja)}`);
    return hoja;
  }
  const p = leerProyecto(origen);
  const lista = momentos(pedidos, cada, p.segundos);
  const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'video-hoja-'));
  const navegador = await abrir(p, Math.min(1, (ancho * 1.5) / 1080));
  try {
    let anterior;
    for (const [i, t] of lista.entries()) {
      anterior = (await navegador.evaluar(`window.cuadro(${t}, 0.92)`)) ?? anterior;
      fs.writeFileSync(path.join(temporal, `${String(i).padStart(3, '0')}.jpg`), Buffer.from(anterior, 'base64'));
    }
    fs.mkdirSync(p.salida, { recursive: true });
    const hoja = path.join(p.salida, `${p.nombre}-${o.nombre}.jpg`);
    await correrFfmpeg(['-i', path.join(temporal, '%03d.jpg'), '-vf', mosaico(lista.length), '-frames:v', '1', '-q:v', '3', hoja]);
    console.log(`Hoja: ${path.relative(process.cwd(), hoja)}`);
    return hoja;
  } finally {
    await navegador.cerrar();
    fs.rmSync(temporal, { recursive: true, force: true });
  }
}

await principal(import.meta, mirar);
