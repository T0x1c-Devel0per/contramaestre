// Música y sonidos del ejemplo. Devuelve las dos pistas por separado, para que la mezcla las suba o las baje.
// Los instrumentos llegan listos: están en motor/instrumentos.mjs.
import path from 'node:path';

const PULSO = 0.5; // ciento veinte pulsos por minuto

export default function sonido({ segundos, carpeta, instrumentos }) {
  const { aire, bajo, bombo, caja, campana, crearPista, cuerda, gota, guardarWav, hojas, madera, platillo, poner, viento } = instrumentos;
  const [musica, efectos] = [crearPista(segundos), crearPista(segundos)];
  const acorde = (notas, t, f = 0.16) => notas.forEach((n, i) => poner(musica, cuerda(n, 0.4, 0.55, 0.99), t + i * 0.008, f, -0.3));
  const ACORDES = [[48, [60, 64, 67]], [45, [60, 64, 69]], [53, [60, 65, 69]], [43, [59, 62, 67]]]; // do, la menor, fa, sol

  // Camina y riega: contrabajo, guitarra y una melodía de campanas
  const melodia = [72, 74, 76, null, 79, 76, 74];
  for (let i = 0; i < 7; i++) {
    const [raiz, notas] = ACORDES[(i >> 1) % 4];
    poner(musica, bajo(raiz - 12 + (i % 2 ? 7 : 0)), i * PULSO, 0.5);
    acorde(notas, (i + 0.5) * PULSO);
    if (melodia[i]) poner(musica, campana(melodia[i]), i * PULSO, 0.2, 0.3);
    poner(musica, platillo(), (i + 0.5) * PULSO, 0.06, 0.4);
  }
  // Espera: solo el pulso, como un reloj
  for (let t = 3.5; t < 5.4; t += PULSO / 2) poner(musica, cuerda(t * 2 % 1 ? 67 : 72, 0.2, 0.5, 0.97), t, 0.16, 0.2);
  // Brota: sube la escala y estalla
  [60, 62, 64, 65, 67, 69, 71, 72, 74, 76].forEach((n, i) => poner(musica, campana(n), 6.56 + i * 0.055, 0.12, -0.5 + i * 0.1));
  for (let i = 0; i < 5; i++) {
    const t = 7.15 + i * PULSO;
    const [raiz, notas] = ACORDES[i % 4];
    poner(musica, bajo(raiz - 12), t, 0.55);
    poner(musica, bombo(), t, 0.5);
    poner(musica, caja(), t + PULSO / 2, 0.2, 0.2);
    acorde(notas, t, 0.18);
    acorde(notas, t + PULSO / 2, 0.14);
    poner(musica, viento([79, 81, 84, 83, 84][i], PULSO * 0.85), t, 0.16, -0.2);
  }
  [48, 60, 64, 67, 72, 76].forEach((n, i) => poner(musica, i ? campana(n + 12, 1.4) : bajo(n - 12, 1.2), 9.65 - 0.35 + i * 0.03, i ? 0.14 : 0.6));

  // Pasos, agua, espera, temblor y flor
  for (let i = 0; i < 4; i++) poner(efectos, madera(1.2), 0.2 + i * 0.33, 0.35, -0.5 + i * 0.15);
  for (let i = 0; i < 22; i++) poner(efectos, gota(560 + ((i * 7) % 5) * 90), 2.15 + i * 0.05, 0.16, 0.2);
  for (const t of [3.55, 4.15, 4.75]) poner(efectos, aire(0.6, 500, 1500), t, 0.4);
  for (let t = 3.63; t < 5.3; t += 0.469) poner(efectos, madera(1.6), t, 0.22, -0.3);
  for (let i = 0; i < 9; i++) poner(efectos, madera(0.7 + 0.04 * i), 5.46 + i * 0.05, 0.1 + 0.03 * i, 0.2);
  poner(efectos, gota(420), 5.92, 0.6, 0.2);
  poner(efectos, aire(0.6, 400, 3400), 6.55, 0.9);
  for (let i = 0; i < 6; i++) poner(efectos, hojas(0.14, 2400 + 300 * i), 6.78 + i * 0.07, 0.4, i % 2 ? 0.4 : -0.4);
  poner(efectos, madera(0.6), 7.15, 0.8, -0.4);
  return { musica: guardarWav(path.join(carpeta, 'musica.wav'), musica), efectos: guardarWav(path.join(carpeta, 'efectos.wav'), efectos) };
}
