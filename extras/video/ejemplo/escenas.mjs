// Ejemplo de diez segundos: alguien riega una maceta, espera, y la flor le sale más grande de lo que pensaba.
// Cada escena dice hasta qué segundo va y cómo se pinta. `t` siempre es el segundo del video, no el de la escena.
import { circulo, en, forma, mancha, miembro, rayones, trazo } from '/motor/dibujo.mjs';
import { dondeMano, paso, persona } from '/motor/persona.mjs';
import { arranca, azar, claves, frena, llega, mezcla, suave, tramo } from '/motor/tiempo.mjs';

const C = { cielo: '#CDBDF2', cielo2: '#BBA6EC', noche: '#2B2350', piso: '#FFB86B', piso2: '#F29F4B', maceta: '#E4572E', borde: '#C2431F', tierra: '#4A2C2A', tallo: '#2F9E5B', hoja: '#3FBF72', petalo: '#FF5D8F', petalo2: '#FFD166', crema: '#FFF6E5', agua: '#3A86FF', lata: '#17A398', linea: '#1A1533' };
const SUELO = 1560;
const MATA = 700; // dónde está la maceta
const ASPECTO = { ropa: '#FFD166', pantalon: '#3D348B', pelo: '#1A1533', zapato: '#E4572E', piel: '#B97A56', mejilla: '#E4572E', corte: 'moño' };

function fondo(g, { calco, ancho, alto }) {
  calco('fondo', (q) => {
    const todo = [[-20, -20], [ancho + 20, -20], [ancho + 20, alto + 20], [-20, alto + 20]];
    forma(q, todo, C.cielo);
    rayones(q, todo, C.cielo2, { cantidad: 500, largo: 300, fuerza: 0.5, semilla: 3 });
    const piso = [[-20, SUELO - 60], [ancho + 20, SUELO - 90], [ancho + 20, alto + 20], [-20, alto + 20]];
    forma(q, piso, C.piso);
    rayones(q, piso, C.piso2, { cantidad: 260, largo: 240, giro: -0.03, fuerza: 0.6, semilla: 4 });
  });
}

const sombra = (g, x, ancho) => {
  g.fillStyle = C.piso2;
  g.beginPath();
  g.ellipse(x, SUELO + 8, ancho, ancho * 0.12, 0, 0, Math.PI * 2);
  g.fill();
};

function maceta(g, golpe = 0) {
  sombra(g, MATA, 130);
  en(g, MATA, SUELO, { ancho: 1 + golpe, alto: 1 - golpe }, () => {
    forma(g, [[-92, -150], [92, -150], [68, 0], [-68, 0]], C.maceta);
    rayones(g, [[20, -150], [92, -150], [68, 0], [20, 0]], C.borde, { cantidad: 40, largo: 90, giro: 1.5, semilla: 5 });
    forma(g, [[-108, -190], [108, -190], [102, -140], [-102, -140]], C.borde);
    mancha(g, [[-92, -190], [-40, -204], [40, -204], [92, -190], [40, -182], [-40, -182]], C.tierra);
  });
}

function regadera(g, x, y, giro) {
  en(g, x, y, { giro, escala: 0.8 }, () => {
    trazo(g, [[-52, 40], [-86, 0], [-30, -40]], 15, C.linea, 0.8);
    miembro(g, [[40, 50, 13], [92, 14, 10], [128, -26, 8]], C.lata);
    forma(g, [[112, -46], [146, -22], [134, -8], [104, -28]], C.linea);
    forma(g, [[-54, -8], [54, -8], [62, 84], [-62, 84]], C.lata);
    trazo(g, [[-34, -8], [0, -62], [34, -8]], 14, C.linea, 0.8);
  });
}

// 1. Llega caminando, riega y se endereza
function regar(g, t, ayuda) {
  fondo(g, ayuda);
  const andando = 1 - tramo(t, 1.25, 1.5);
  const x = claves(t, [[0, 190], [1.5, 400, frena]]);
  const fase = x / 250; // el pie avanza lo mismo que el cuerpo, así que no patina
  const riega = suave(tramo(t, 1.55, 1.95)) - suave(tramo(t, 3.1, 3.45));
  const mano = mezcla([84, -270], [118, -352], riega);
  const quien = {
    sostiene: [null, (q) => regadera(q, 3, 37, 0.02 + 0.5 * riega)],
    x, y: SUELO, escala: 1.25, aspecto: ASPECTO,
    pose: {
      pies: mezcla([[-26, 0, 0], [26, 0, 0]], paso(fase, { largo: 58 }), andando),
      codos: [1, 1], // los dos hacia abajo
      baja: -7 * Math.abs(Math.sin(fase * Math.PI * 2)) * andando + 12 * riega,
      inclina: 0.04 + 0.12 * riega,
      manos: [mezcla([-50 + 46 * Math.sin(fase * Math.PI * 2) * andando, -236], [96, -318], riega), mano],
      ladeo: 0.1 * riega, mirada: 1, boca: riega > 0.5 ? 'sonrisa' : 'recta', ojos: t > 0.7 && t < 0.83 ? 'cerrados' : 'abiertos',
    },
  };
  maceta(g, 0.03 * Math.sin(t * 22) * (riega > 0.95));
  sombra(g, x, 105);
  persona(g, quien);
  const [mx, my] = dondeMano(quien);
  if (t > 1.95 && t < 3.25) {
    const r = azar(9);
    for (let i = 0; i < 26; i++) {
      const u = (t - 1.95 - i * 0.045) / 0.32;
      const dx = r.campana() * 26;
      if (u > 0 && u < 1) trazo(g, [[mx + 128 + dx * u * 0.5, my + 88 + 150 * u * u], [mx + 134 + dx * u, my + 112 + 158 * u * u]], 11, C.agua, 0.6);
    }
  }
}

// 2. Espera: pasan el sol y la luna, y no sale nada
function esperar(g, t, ayuda) {
  fondo(g, ayuda);
  for (const [i, desde] of [3.55, 4.15, 4.75].entries()) {
    const u = tramo(t, desde, desde + 0.7);
    if (u <= 0 || u >= 1) continue;
    const [x, y] = [-20 + 1120 * u, 940 - 400 * Math.sin(Math.PI * u)];
    circulo(g, x, y, 96, i % 2 ? C.noche : C.petalo2);
    if (i % 2) circulo(g, x + 40, y - 22, 80, C.cielo);
  }
  maceta(g);
  const golpea = Math.max(0, Math.sin(t * 13.4));
  sombra(g, 400, 105);
  persona(g, {
    x: 400, y: SUELO, escala: 1.25, aspecto: ASPECTO,
    pose: {
      pies: [[-26, 0, 0], [30, 10 * golpea, -0.3 * golpea]],
      manos: [[44, -262], [-34, -290]], // brazos cruzados
      ladeo: 0.12 + 0.03 * Math.sin(t * 6.7), mirada: 1, boca: 'recta', cejas: 4,
      ojos: t > 4.6 && t < 4.95 ? 'cerrados' : 'abiertos',
    },
  });
}

/** Camino del tallo: sube ondeando. */
const tallo = (k) => Array.from({ length: 9 }, (_, i) => {
  const u = (i / 8) * k;
  return [MATA + Math.sin(u * 5.4) * 70 * u, SUELO - 196 - 900 * u, 24 - 9 * u];
});

function flor(g, x, y, k, giro) {
  en(g, x, y, { giro, escala: k }, () => {
    for (const [n, largo, ancho, color, corre] of [[11, 290, 84, C.petalo, 0], [11, 205, 62, C.petalo2, 0.28]]) {
      for (let i = 0; i < n; i++) {
        en(g, 0, 0, { giro: corre + (i / n) * Math.PI * 2 }, () => {
          mancha(g, [[40, -20], [largo * 0.6, -ancho], [largo, 0], [largo * 0.6, ancho], [40, 20]], color);
          trazo(g, [[96, 0], [largo * 0.82, 0]], 7, color === C.petalo ? '#D93D70' : '#E8AE2E');
        });
      }
    }
    circulo(g, 0, 0, 84, C.tierra);
    const r = azar(14);
    for (let i = 0; i < 40; i++) {
      const [q, d] = [i * 2.4, 74 * Math.sqrt(i / 40)];
      circulo(g, Math.cos(q) * d, Math.sin(q) * d, 5 + 2 * r(), C.petalo2);
    }
  });
}

// 3. La maceta tiembla, asoma un brote y la flor se dispara
function brotar(g, t, ayuda) {
  fondo(g, ayuda);
  const tiembla = tramo(t, 5.45, 5.9) * (t < 6.55);
  const sube = 0.09 * llega(tramo(t, 5.9, 6.1)) + 0.91 * llega(tramo(t, 6.55, 7.15), 0.07);
  const abre = llega(tramo(t, 6.98, 7.5), 0.16);
  const camino = tallo(sube);
  if (sube > 0.01) {
    miembro(g, camino, C.tallo);
    for (const [cuando, i, lado] of [[6.8, 3, -1], [6.9, 5, 1], [7.0, 6, -1]]) {
      const k = llega(tramo(t, cuando, cuando + 0.3), 0.15);
      if (k > 0) en(g, camino[i][0], camino[i][1], { giro: lado > 0 ? -0.5 : Math.PI + 0.5, escala: k }, () => {
        mancha(g, [[0, 0], [70, -52], [178, -30], [90, 30]], C.hoja);
        trazo(g, [[16, -4], [90, -16], [150, -24]], 6, C.tallo);
      });
    }
    const [px, py] = camino.at(-1);
    if (abre > 0) flor(g, px, py, abre, 0.05 * Math.sin((t - 7.5) * 3.2));
    else mancha(g, [[px - 24, py + 14], [px - 18, py - 34], [px, py - 58], [px + 18, py - 34], [px + 24, py + 14]], C.hoja);
  }
  maceta(g, tiembla * 0.05 * Math.sin(t * 46) + 0.1 * Math.sin(Math.PI * tramo(t, 6.5, 6.75)));

  // Primero se asoma, después salta del susto y al final celebra
  const asoma = suave(tramo(t, 5.9, 6.2)) - frena(tramo(t, 6.55, 6.7));
  const susto = tramo(t, 6.58, 7.15);
  const fiesta = suave(tramo(t, 7.5, 7.85));
  const brinca = Math.abs(Math.sin((t - 7.85) * 5.6)) * (t > 7.85 && t < 9.1);
  const x = 400 - 130 * frena(susto);
  const vuela = 90 * Math.sin(Math.PI * susto) + 46 * brinca;
  sombra(g, x, 105 - vuela * 0.35);
  persona(g, {
    x, y: SUELO - vuela, escala: 1.25, aspecto: ASPECTO,
    aplasta: 1 + 0.05 * Math.sin(Math.PI * susto) - 0.05 * Math.sin(Math.PI * tramo(t, 7.15, 7.35)) + 0.02 * brinca,
    pose: {
      pies: [[-26 - 10 * Math.sin(Math.PI * susto), 26 * Math.sin(Math.PI * susto) + 14 * brinca, 0.4 * Math.sin(Math.PI * susto)], [26 + 14 * Math.sin(Math.PI * susto), 12 * brinca, 0]],
      baja: 16 * asoma, inclina: 0.2 * asoma - 0.14 * Math.sin(Math.PI * tramo(t, 6.55, 7.4)),
      manos: [mezcla(mezcla([-40, -236], [-110, -420], frena(susto)), [-92, -520], fiesta), mezcla(mezcla([60, -250], [120, -400], frena(susto)), [92, -524], fiesta)],
      ladeo: -0.22 * frena(tramo(t, 6.6, 7.1)), mirada: 1, cejas: 6 * tramo(t, 5.9, 6),
      boca: t < 5.9 ? 'recta' : t < 7.5 ? 'redonda' : 'abierta', ojos: t > 8.7 ? 'cerrados' : 'abiertos',
    },
  });

  // Pétalos que caen
  const r = azar(31);
  for (let i = 0; i < 26; i++) {
    const [x0, sale, cae, gira] = [r() * 1080, 7.35 + r() * 1.2, 420 + r() * 260, r() * 6];
    const u = t - sale;
    if (u > 0) en(g, x0 + 40 * Math.sin(u * 3 + gira), -60 + cae * u, { giro: gira + u * 2.4 }, () => mancha(g, [[-20, 0], [0, -11], [22, 0], [0, 11]], i % 3 ? C.petalo : C.petalo2));
  }
}

export default {
  poses: 15, // dibujos por segundo; el video sale a los que diga video.json
  acabado: { temblor: 1.3, grano: 0.09, tinte: [255, 252, 244] },
  escenas: [
    { hasta: 3.5, camara: (t) => claves(t, [[0, [430, 1190, 1.5]], [1.6, [560, 1190, 1.5]], [3.5, [570, 1200, 1.56]]]), pinta: regar },
    { hasta: 5.4, camara: (t) => claves(t, [[3.5, [540, 1130, 1.24]], [5.4, [540, 1140, 1.28]]]), pinta: esperar },
    { hasta: 10, camara: (t) => claves(t, [[5.4, [580, 1270, 1.5]], [6.5, [590, 1270, 1.56]], [7.1, [540, 960, 1], frena], [10, [540, 940, 1.03]]]), pinta: brotar },
  ],
};
