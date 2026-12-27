// Música y sonidos hechos con números: no hay grabaciones de nadie, así que no hay a quién pedirle permiso.
// Una nota va en número MIDI: 60 es el do del centro y 69 el la de 440. Un sonido es una lista de muestras entre -1 y 1.
import fs from 'node:fs';
import { azar } from './tiempo.mjs';

export const MUESTRAS = 48000;
const DOS_PI = Math.PI * 2;
export const hercios = (nota) => 440 * 2 ** ((nota - 69) / 12);
export const hacer = (segundos, f) => Float32Array.from({ length: Math.round(segundos * MUESTRAS) }, (_, i) => f(i / MUESTRAS, i));
const r = azar(77);
const soplo = () => r() * 2 - 1;

export const crearPista = (segundos) => [0, 1].map(() => new Float32Array(Math.round(segundos * MUESTRAS)));

/** Suma un sonido a la pista. `lado`: -1 izquierda, 1 derecha. */
export function poner(pista, sonido, segundo, fuerza = 1, lado = 0) {
  const desde = Math.round(segundo * MUESTRAS);
  const giro = ((lado + 1) * Math.PI) / 4;
  const canales = [Math.cos(giro), Math.sin(giro)].map((v) => v * Math.SQRT2 * fuerza);
  for (let i = Math.max(0, -desde); i < sonido.length && desde + i < pista[0].length; i++) {
    pista[0][desde + i] += sonido[i] * canales[0];
    pista[1][desde + i] += sonido[i] * canales[1];
  }
}

/** Filtro sencillo. tipo: 'bajo', 'medio' o 'alto'. `corte` es un número o una función del tiempo. */
export function filtrar(x, corte, ancho = 1, tipo = 'medio') {
  let [bajo, medio] = [0, 0];
  return x.map((v, i) => {
    const c = Math.min(typeof corte === 'function' ? corte(i / MUESTRAS) : corte, MUESTRAS / 6.5);
    const f = 2 * Math.sin((Math.PI * c) / MUESTRAS);
    bajo += f * medio;
    const alto = v - bajo - medio / ancho;
    medio += f * alto;
    return { bajo, medio, alto }[tipo];
  });
}

/** Cuerda pulsada (Karplus-Strong). `brillo` de 0 a 1; `dura`, cuánto tarda en apagarse, cerca de 1. */
export function cuerda(nota, segundos = 0.8, brillo = 0.5, dura = 0.996) {
  const vuelta = MUESTRAS / hercios(nota) - 0.5; // el promedio de abajo ya atrasa media muestra
  let n = Math.floor(vuelta);
  let falta = vuelta - n;
  if (falta < 0.3) {
    n -= 1;
    falta += 1;
  }
  const c = (1 - falta) / (1 + falta); // atrasa la fracción que falta; sin esto, las notas altas quedan desafinadas
  const caja = Float32Array.from({ length: n }, soplo);
  for (let k = 0; k < 2; k++) for (let i = 1; i < n; i++) caja[i] = caja[i] * brillo + caja[i - 1] * (1 - brillo);
  let [p, x0, y0, previa] = [0, 0, 0, 0];
  const largo = Math.round(segundos * MUESTRAS);
  return Float32Array.from({ length: largo }, (_, i) => {
    const v = caja[p];
    const x = (v + previa) * 0.5 * dura;
    previa = v;
    const y = c * x + x0 - c * y0;
    [x0, y0] = [x, y];
    caja[p] = y;
    p = (p + 1) % n;
    return v * Math.min(1, (largo - i) / 1200);
  });
}

export const bajo = (nota, s = 0.6) => {
  const a = cuerda(nota, s, 0.14, 0.998);
  return a.map((v, i) => v * 1.4 + 0.6 * Math.sin((DOS_PI * hercios(nota) * i) / MUESTRAS) * Math.exp((-5 * i) / MUESTRAS));
};
export const campana = (nota, s = 1.2) => hacer(s, (t) => {
  const f = DOS_PI * hercios(nota) * t;
  return (Math.sin(f) * Math.exp(-2.6 * t) + 0.25 * Math.sin(4 * f) * Math.exp(-7 * t) + 0.06 * Math.sin(9.9 * f) * Math.exp(-24 * t)) * Math.min(1, t * 700) * Math.min(1, (s - t) * 20);
});
/** Nota sostenida, parecida a un viento de madera. */
export const viento = (nota, s) => hacer(s + 0.06, (t) => {
  const f = DOS_PI * (hercios(nota) * t + (t > 0.16 ? 0.0004 * hercios(nota) * Math.sin(DOS_PI * 5 * t) : 0));
  return 0.5 * Math.min(1, t / 0.03) * Math.min(1, (s + 0.06 - t) / 0.06) * (Math.sin(f) + 0.4 * Math.sin(3 * f) + 0.18 * Math.sin(5 * f) + 0.08 * Math.sin(7 * f));
});
export const bombo = () => {
  let f = 0;
  return hacer(0.3, (t) => {
    f += (56 + 60 * Math.exp(-38 * t)) / MUESTRAS;
    return Math.sin(DOS_PI * f) * Math.exp(-13 * t);
  });
};
export const caja = () => filtrar(hacer(0.13, (t) => soplo() * Math.exp(-32 * t)), 2300, 0.8);
export const platillo = () => filtrar(hacer(0.3, (t) => soplo() * Math.exp(-16 * t)), 7000, 1, 'alto');
export const madera = (tono = 1) => hacer(0.3, (t) => Math.sin(DOS_PI * 115 * tono * t) * Math.exp(-24 * t) + 0.6 * Math.sin(DOS_PI * 245 * tono * t) * Math.exp(-38 * t) + 0.35 * soplo() * Math.exp(-190 * t));
export const gota = (tono = 700) => hacer(0.12, (t) => Math.sin(DOS_PI * (tono * t + 2600 * t * t)) * Math.exp(-34 * t) * Math.min(1, t * 400));
/** Algo que pasa por el aire: de un tono de soplo a otro. */
export const aire = (s = 0.35, desde = 600, hasta = 2400) => filtrar(hacer(s, (t) => soplo() * Math.sin((Math.PI * t) / s) ** 1.5), (t) => desde + ((hasta - desde) * t) / s, 1.3);
export const hojas = (s = 0.16, corte = 3400) => filtrar(hacer(s, (t) => soplo() * Math.min(1, t * 60) * Math.exp(-20 * t) * (0.5 + 0.5 * Math.sin(310 * t) ** 2)), corte, 0.9);

/** Guarda la pista en un WAV. Si algo se pasa de volumen, baja todo parejo. */
export function guardarWav(archivo, pista) {
  const n = pista[0].length;
  let tope = 1e-6;
  for (const canal of pista) for (const v of canal) tope = Math.max(tope, Math.abs(v));
  const k = Math.min(1, 0.89 / tope) * 32767;
  const b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 4, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); // sin comprimir
  b.writeUInt16LE(2, 22); // dos canales
  b.writeUInt32LE(MUESTRAS, 24);
  b.writeUInt32LE(MUESTRAS * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    b.writeInt16LE(Math.round(pista[0][i] * k), 44 + i * 4);
    b.writeInt16LE(Math.round(pista[1][i] * k), 46 + i * 4);
  }
  fs.writeFileSync(archivo, b);
  return archivo;
}
