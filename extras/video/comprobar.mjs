// Mide un video terminado: tamaño, volumen, cuadros negros y tramos quietos. No juzga si es bueno: eso lo mira alguien.
//   node extras/video/comprobar.mjs <video.mp4> [--final 1.5]
//   --final  segundos del cierre que pueden quedarse quietos
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { correrFfmpeg, principal } from './herramientas.mjs';

/** Saca las medidas de lo que escribe ffmpeg. */
export function leerMedidas(texto) {
  const numero = (r) => {
    const m = [...texto.matchAll(r)].at(-1);
    return m ? Number(m[1]) : null;
  };
  const [, h, m, s] = texto.match(/Duration: (\d+):(\d+):([\d.]+)/) ?? [];
  const [, ancho, alto] = texto.match(/Video:.*?(\d{3,4})x(\d{3,4})/) ?? [];
  const duracion = h * 3600 + m * 60 + Number(s);
  const quietos = [...texto.matchAll(/freeze_start: ([\d.]+)/g)].map((x) => ({ desde: Number(x[1]), dura: null }));
  [...texto.matchAll(/freeze_duration: ([\d.]+)/g)].forEach((x, i) => (quietos[i].dura = Number(x[1])));
  for (const q of quietos) q.dura ??= duracion - q.desde; // sigue quieto hasta el final
  return { duracion, ancho: Number(ancho), alto: Number(alto), volumen: numero(/^\s+I:\s+(-?[\d.]+) LUFS/gm), pico: numero(/^\s+Peak:\s+(-?[\d.]+) dBFS/gm), negros: [...texto.matchAll(/black_start:([\d.]+)/g)].map((x) => Number(x[1])), quietos };
}

/**
 * Lista de [qué, está bien, detalle]. Solo se exige el ancho, porque el alto lo escoge cada quien en video.json; por eso
 * el detalle dice qué forma quedó, para que una equivocación se vea.
 */
export function juzgar(m, final = 1.5, prueba = false) {
  const quietos = m.quietos.filter((q) => q.dura > 1 && q.desde < m.duracion - final - 0.1);
  const figura = m.alto > m.ancho ? 'vertical' : m.alto === m.ancho ? 'cuadrado' : 'horizontal';
  return [
    ['Tamaño', m.ancho === (prueba ? 540 : 1080), `${m.ancho}x${m.alto}, ${figura}, ${m.duracion.toFixed(1)} segundos${prueba ? '; es una prueba: el final mide 1080 de ancho' : ''}`],
    ['Volumen', m.volumen !== null && Math.abs(m.volumen + 15) <= 1, m.volumen === null ? 'no tiene sonido' : `${m.volumen} LUFS; se busca -15, con 1 de margen`],
    ['Pico', m.pico !== null && m.pico <= -1, m.pico === null ? 'no tiene sonido' : `${m.pico} dBFS; no debe pasar de -1`],
    ['Cuadros negros', !m.negros.length, m.negros.length ? `en ${m.negros.join(', ')}` : 'ninguno'],
    ['Tramos quietos', !quietos.length, quietos.length ? quietos.map((q) => `${q.dura.toFixed(1)} s desde el segundo ${q.desde.toFixed(1)}`).join(', ') : 'ninguno de más de un segundo antes del cierre'],
  ];
}

export async function comprobar(args) {
  const { values: o, positionals: [video] } = parseArgs({ args, allowPositionals: true, options: { final: { type: 'string', default: '1.5' } } });
  if (!video) throw new Error('Di qué video compruebo.');
  if (!fs.existsSync(video)) throw new Error(`No encontré ${video}.`);
  const texto = await correrFfmpeg(['-i', video, '-vf', 'scale=270:-2,blackdetect=d=0.1,freezedetect=n=0.001:d=1', '-f', 'null', '-']);
  const sonido = /Audio:/.test(texto) ? await correrFfmpeg(['-i', video, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-']) : '';
  const lista = juzgar(leerMedidas(`${texto}\n${sonido}`), Number(o.final), /-prueba/.test(path.basename(video)));
  for (const [que, bien, detalle] of lista) console.log(`${bien ? 'Bien ' : 'Ojo  '} ${que}: ${detalle}`);
  if (lista.some(([, bien]) => !bien)) process.exitCode = 1;
  return lista;
}

await principal(import.meta, comprobar);
