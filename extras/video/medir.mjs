// Mide qué tan viva suena una voz, para comparar tomas antes de escogerlas de oído.
//   node extras/video/medir.mjs toma-a.mp3 toma-b.mp3
// El recorrido dice cuánto sube y baja el tono, en semitonos. Poco suena plano; mucho, exagerado.
import path from 'node:path';
import { muestras, principal } from './herramientas.mjs';

const POR_SEGUNDO = 16000;
const VENTANA = 640;
const SALTO = 320;

/** Tono de un pedacito de sonido, en hercios, o 0 si no hay una voz clara. Busca entre 70 y 400. */
export function tonoDe(x, desde) {
  let energia = 0;
  for (let i = 0; i < VENTANA; i++) energia += x[desde + i] ** 2;
  if (Math.sqrt(energia / VENTANA) < 0.02) return 0;
  const parecido = (corre) => {
    let [cruce, otra] = [0, 0];
    for (let i = 0; i < VENTANA; i += 2) {
      cruce += x[desde + i] * x[desde + i + corre];
      otra += x[desde + i + corre] ** 2;
    }
    return cruce / Math.sqrt((energia / 2) * otra + 1e-9);
  };
  const [minimo, maximo] = [Math.floor(POR_SEGUNDO / 400), Math.ceil(POR_SEGUNDO / 70)];
  const notas = Array.from({ length: maximo - minimo + 1 }, (_, i) => parecido(minimo + i));
  const mejor = Math.max(...notas);
  if (mejor < 0.62) return 0;
  // El doble de la distancia también se parece: se queda con el primer pico casi tan bueno como el mejor.
  const i = notas.findIndex((v, j) => v > mejor * 0.96 && v >= (notas[j - 1] ?? -1) && v >= (notas[j + 1] ?? -1));
  return POR_SEGUNDO / (minimo + i);
}

export function medir(x) {
  const [tonos, fuerza] = [[], []];
  const largo = VENTANA + Math.ceil(POR_SEGUNDO / 70) + 1;
  for (let i = 0; i + largo < x.length; i += SALTO) {
    let e = 0;
    for (let j = 0; j < VENTANA; j++) e += x[i + j] ** 2;
    fuerza.push(Math.sqrt(e / VENTANA));
    const t = tonoDe(x, i);
    if (t) tonos.push(t);
  }
  if (tonos.length < 10) throw new Error('No encontré una voz clara en ese archivo.');
  tonos.sort((a, b) => a - b);
  const en = (p) => tonos[Math.floor((tonos.length - 1) * p)];
  return { segundos: x.length / POR_SEGUNDO, tono: en(0.5), recorrido: 12 * Math.log2(en(0.95) / en(0.05)), silencio: fuerza.filter((f) => f < 0.012).length / fuerza.length };
}

await principal(import.meta, (archivos) => {
  if (!archivos.length) throw new Error('Di qué archivos de sonido mido.');
  for (const f of archivos) {
    const m = medir(muestras(f, POR_SEGUNDO));
    console.log(`${path.basename(f)}: ${m.segundos.toFixed(1)} s · tono ${m.tono.toFixed(0)} Hz · recorrido ${m.recorrido.toFixed(1)} semitonos · silencio ${(100 * m.silencio).toFixed(0)} %`);
  }
});
