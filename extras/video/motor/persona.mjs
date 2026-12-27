// Una persona que se dobla sola: dices dónde van las manos y los pies, y el codo y la rodilla se calculan.
// Mide unas 500 unidades. El origen está entre los pies, y hacia arriba es negativo. Mira a la derecha; con mira: -1, a la izquierda.
import { curva, dentro, mancha, miembro, trazo, circulo } from './dibujo.mjs';
import { lim, mezcla, suave } from './tiempo.mjs';

export const MEDIDAS = { cadera: -212, hombro: -372, cabeza: -446, brazo: 84, pierna: 102 };

/** Codo o rodilla entre dos puntos. Si el destino queda lejos, el miembro apunta hacia allá hasta donde alcanza, sin despegarse. */
export function doblar(desde, hasta, tramo1, tramo2, lado = 1) {
  const [dx, dy] = [hasta[0] - desde[0], hasta[1] - desde[1]];
  const real = Math.hypot(dx, dy) || 1e-6;
  const d = lim(real, Math.abs(tramo1 - tramo2) + 0.01, tramo1 + tramo2 - 0.01);
  const giro = Math.atan2(dy, dx);
  const abre = Math.acos(lim((tramo1 ** 2 + d ** 2 - tramo2 ** 2) / (2 * tramo1 * d), -1, 1)) * lado;
  return {
    medio: [desde[0] + Math.cos(giro + abre) * tramo1, desde[1] + Math.sin(giro + abre) * tramo1],
    punta: [desde[0] + Math.cos(giro) * d, desde[1] + Math.sin(giro) * d],
  };
}

/** Los dos pies de una caminata. `fase` avanza 1 por cada dos pasos: mientras uno pisa, el otro cruza por el aire. */
export function paso(fase, { largo = 62, alto = 40, separa = 12 } = {}) {
  return [0, 0.5].map((corre, i) => {
    const u = (((fase + corre) % 1) + 1) % 1;
    const base = i ? separa : -separa;
    if (u < 0.55) return [base + mezcla(largo, -largo, u / 0.55), 0, 0];
    const k = (u - 0.55) / 0.45;
    return [base + mezcla(-largo, largo, suave(k)), alto * Math.sin(Math.PI * k), mezcla(0.6, -0.3, k)];
  });
}

const QUIETO = { pies: [[-26, 0, 0], [26, 0, 0]], manos: [[-58, -226], [58, -226]], baja: 0, inclina: 0, ladeo: 0, ojos: 'abiertos', boca: 'sonrisa', mirada: 0, cejas: 0, codos: [-1, 1] };
const ASPECTO = { piel: '#C68642', pelo: '#2B2350', ropa: '#FF8A3D', pantalon: '#2B2350', zapato: '#1A1533', linea: '#1A1533', mejilla: '#E8743B', corte: 'corto', ancho: 1 };

/** El mismo color, más oscuro. Recibe '#RRGGBB'. */
export const oscurecer = (color, k = 0.18) => `#${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('')}`;

const girar = ([x, y], q, [cx, cy]) => [cx + (x - cx) * Math.cos(q) - (y - cy) * Math.sin(q), cy + (x - cx) * Math.sin(q) + (y - cy) * Math.cos(q)];

/** Dónde queda en la escena un punto de la persona. */
export function donde({ x, y, escala = 1, mira = 1, aplasta = 1 }, [px, py]) {
  return [x + px * escala * mira * (2 - aplasta), y + py * escala * aplasta];
}

/** Dónde quedó de verdad la mano en la escena, aunque le hayas pedido llegar más lejos. `cual`: 0 la de atrás, 1 la de adelante. */
export const dondeMano = (quien, cual = 1) => donde(quien, esqueleto(quien.pose).brazos[cual].punta);

/** Articulaciones de una pose, en medidas de la persona. */
export function esqueleto(pose = {}) {
  const p = { ...QUIETO, ...pose };
  const cadera = [0, MEDIDAS.cadera + p.baja];
  const hombros = [-30, 30].map((dx) => girar([dx, MEDIDAS.hombro + p.baja], p.inclina, cadera));
  const cuello = girar([0, MEDIDAS.hombro - 14 + p.baja], p.inclina, cadera);
  const cabeza = girar([0, MEDIDAS.cabeza + p.baja], p.inclina, cadera);
  const brazos = p.manos.map((m, i) => doblar(hombros[i], m, MEDIDAS.brazo, MEDIDAS.brazo, p.codos[i]));
  const piernas = p.pies.map(([px, alto], i) => doblar([i ? 18 : -18, cadera[1]], [px, -14 - alto], MEDIDAS.pierna, MEDIDAS.pierna, -1));
  return { ...p, cadera, hombros, cuello, cabeza, brazos, piernas };
}

/** Lo que sostiene se pinta entre la palma y los dedos, para que se vea agarrado. */
function mano(g, [x, y], giro, color, sostiene) {
  const girada = (pinta) => {
    g.save();
    g.translate(x, y);
    g.rotate(giro);
    pinta();
    g.restore();
  };
  const largo = sostiene ? 0.55 : 1; // cierra los dedos
  girada(() => {
    mancha(g, [[-10, -9], [6, -12], [15, -4], [14, 8], [2, 12], [-10, 9]], color);
    if (!sostiene) miembro(g, [[-2, -7, 4.4], [6, -17, 4], [13, -20, 3]], color);
  });
  if (sostiene) {
    g.save();
    g.translate(x, y);
    sostiene(g);
    g.restore();
  }
  girada(() => {
    for (const dy of [-7, 0, 7]) miembro(g, [[sostiene ? 0 : 8, dy, 4.6], [17 * largo, dy * 1.1, 4.4], [24 * largo, dy * 1.05, 3.6]], color);
  });
}

function cara(g, e, a) {
  g.globalAlpha = 0.55;
  for (const s of [-1, 1]) circulo(g, s * 21 + 5, 11, 8, a.mejilla);
  g.globalAlpha = 1;
  for (const s of [-1, 1]) {
    const x = s * 15 + 6 + e.mirada * 4;
    if (e.ojos === 'cerrados') trazo(g, [[x - 7, -3], [x, 1], [x + 7, -3]], 4, a.linea);
    else mancha(g, [[x - 4, -4], [x, -10], [x + 4, -4], [x, 2]], a.linea);
    trazo(g, [[x - 8, -17 - e.cejas], [x + s, -21 - e.cejas], [x + 8, -17 - e.cejas]], 3.6, a.linea);
  }
  trazo(g, [[7, -1], [11, 6], [5, 8]], 3, a.linea);
  if (e.boca === 'sonrisa') trazo(g, [[-7, 17], [6, 25], [19, 16]], 4.4, a.linea);
  if (e.boca === 'recta') trazo(g, [[-4, 20], [6, 19], [16, 20]], 4, a.linea);
  if (e.boca === 'redonda') mancha(g, [[0, 21], [6, 14], [12, 21], [6, 29]], a.linea);
  if (e.boca === 'abierta') {
    const boca = curva([[-8, 14], [6, 17], [20, 13], [15, 28], [5, 32], [-4, 26]], { cerrada: true });
    dentro(g, boca, () => {
      g.fillStyle = a.linea;
      g.fillRect(-20, 0, 60, 50);
      circulo(g, 6, 34, 10, a.mejilla);
    });
  }
}

function pelo(g, a, atras) {
  if (a.corte === 'largo' && atras) mancha(g, [[-46, -30], [-20, -58], [24, -54], [44, -20], [40, 48], [8, 40], [-30, 60], [-54, 34]], a.pelo);
  if (a.corte === 'moño' && atras) circulo(g, -26, -54, 22, a.pelo);
  if (atras || a.corte === 'nada') return;
  mancha(g, [[-45, 6], [-46, -30], [-22, -54], [14, -56], [40, -34], [43, -12], [22, -30], [-8, -30], [-26, -18], [-32, 8]], a.pelo);
}

/**
 * Pinta a la persona. `quien`: { x, y, escala, mira, aplasta, aspecto, pose, sostiene }.
 * pose: { manos, pies, codos, baja, inclina, ladeo, ojos, boca, mirada, cejas }. En las listas, primero lo de atrás y después lo de adelante.
 *   manos: [[x, y], ...], en medidas de la persona. Un pie es [x, alto, giro].
 *   codos: 1 o -1 para cada brazo: hacia qué lado se dobla.
 * sostiene: [pinta, pinta]. Cada función dibuja lo que agarra esa mano, con el origen en la palma.
 * aplasta: 1 es normal; 0.94 la encoge antes de un salto, 1.05 la estira al saltar.
 */
export function persona(g, quien) {
  const { x, y, escala = 1, mira = 1, aplasta = 1 } = quien;
  const a = { ...ASPECTO, ...quien.aspecto };
  const e = esqueleto(quien.pose);
  g.save();
  g.translate(x, y);
  g.scale(escala * mira * (2 - aplasta), escala * aplasta);
  const brazo = (i) => {
    const { medio, punta } = e.brazos[i];
    // Un borde más oscuro separa el brazo del cuerpo, que es del mismo color
    miembro(g, [[...e.hombros[i], 17], [...medio, 15.5], [...punta, 12]], oscurecer(a.ropa));
    miembro(g, [[...e.hombros[i], 17], [...medio, 12.5], [...punta, 9]], a.ropa);
    mano(g, punta, Math.atan2(punta[1] - medio[1], punta[0] - medio[0]), a.piel, quien.sostiene?.[i]);
  };
  const pierna = (i) => {
    const { medio, punta } = e.piernas[i];
    miembro(g, [[i ? 18 : -18, e.cadera[1], 25], [...medio, 17], [...punta, 11]], a.pantalon);
    g.save();
    g.translate(punta[0], punta[1] + 2);
    g.rotate(e.pies[i][2] ?? 0);
    mancha(g, [[-15, -10], [6, -12], [24, -2], [42, 4], [42, 13], [-15, 13]], a.zapato);
    g.restore();
  };
  brazo(0);
  pierna(0);
  pierna(1);
  const w = a.ancho;
  const torso = [[-36 * w, MEDIDAS.hombro - 14], [0, MEDIDAS.hombro - 24], [36 * w, MEDIDAS.hombro - 14], [46 * w, MEDIDAS.hombro + 60], [48 * w, MEDIDAS.cadera + 4], [0, MEDIDAS.cadera + 22], [-48 * w, MEDIDAS.cadera + 4], [-46 * w, MEDIDAS.hombro + 60]].map(([px, py]) => girar([px, py + e.baja], e.inclina, e.cadera));
  miembro(g, [[...e.cuello, 13], [...mezcla(e.cuello, e.cabeza, 0.5), 12]], a.piel);
  mancha(g, torso, a.ropa);
  g.save();
  g.translate(...e.cabeza);
  g.rotate(e.inclina + e.ladeo);
  pelo(g, a, true);
  mancha(g, [[-38, -14], [-22, -44], [14, -46], [38, -22], [36, 12], [16, 38], [-12, 38], [-34, 16]], a.piel);
  pelo(g, a, false);
  cara(g, e, a);
  g.restore();
  brazo(1);
  g.restore();
}
