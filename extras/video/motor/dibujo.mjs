// Trazos y manchas sobre un lienzo de Chrome. Una lista de puntos es [[x, y], ...]; en un miembro, [[x, y, radio], ...].
import { azar, lim } from './tiempo.mjs';

/** Curva que pasa por todos los puntos (Catmull-Rom). Conserva el radio si lo traen. */
export function curva(puntos, { cerrada = false, partes = 12 } = {}) {
  const n = puntos.length;
  const en = (i) => (cerrada ? puntos[(i + n) % n] : puntos[lim(i, 0, n - 1)]);
  const salida = [];
  for (let i = 0; i < (cerrada ? n : n - 1); i++) {
    const [a, b, c, d] = [en(i - 1), en(i), en(i + 1), en(i + 2)];
    for (let j = 0; j < partes; j++) {
      const t = j / partes;
      salida.push(b.map((_, e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3)));
    }
  }
  if (!cerrada) salida.push([...puntos[n - 1]]);
  return salida;
}

export function ruta(g, puntos, cerrada = true) {
  g.beginPath();
  puntos.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
  if (cerrada) g.closePath();
}

/** Mancha de bordes redondos. */
export function mancha(g, puntos, color) {
  ruta(g, curva(puntos, { cerrada: true }));
  g.fillStyle = color;
  g.fill();
}

/** Forma con esquinas. */
export function forma(g, puntos, color) {
  ruta(g, puntos);
  g.fillStyle = color;
  g.fill();
}

export function circulo(g, x, y, r, color) {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
}

/** Brazo, pierna o tallo: sigue los puntos con el ancho de cada uno. */
export function miembro(g, puntos, color) {
  const q = curva(puntos, { partes: 10 });
  const lado = (s) => q.map(([x, y, r], i) => {
    const [a, b] = [q[Math.max(0, i - 1)], q[Math.min(q.length - 1, i + 1)]];
    const giro = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return [x - Math.sin(giro) * r * s, y + Math.cos(giro) * r * s];
  });
  forma(g, [...lado(1), ...lado(-1).reverse()], color);
  for (const [x, y, r] of [q[0], q.at(-1)]) circulo(g, x, y, r, color);
}

/** Línea de pincel: gruesa en la mitad y fina en las puntas. `punta` va de 0 a 1. */
export function trazo(g, puntos, ancho, color, punta = 0.3) {
  const q = curva(puntos, { partes: 8 });
  const n = q.length - 1;
  miembro(g, q.filter((_, i) => i % 3 === 0 || i === n).map(([x, y], i, l) => [x, y, (ancho / 2) * (punta + (1 - punta) * Math.sin(Math.PI * (0.1 + (0.8 * i) / (l.length - 1))))]), color);
}

/** Línea pareja y recta entre puntos. */
export function linea(g, puntos, ancho, color, cerrada = false) {
  ruta(g, puntos, cerrada);
  Object.assign(g, { lineWidth: ancho, strokeStyle: color, lineCap: 'round', lineJoin: 'round' });
  g.stroke();
}

/** Solo pinta adentro de una silueta. */
export function dentro(g, puntos, pinta) {
  g.save();
  ruta(g, puntos);
  g.clip();
  pinta(g);
  g.restore();
}

const caja = (p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];

/** Rayones de pincel seco dentro de una silueta. */
export function rayones(g, puntos, color, { cantidad = 60, largo = 120, giro = 0, fuerza = 0.4, semilla = 1 } = {}) {
  const r = azar(semilla);
  const [x0, y0, x1, y1] = caja(puntos);
  dentro(g, puntos, () => {
    Object.assign(g, { strokeStyle: color, lineCap: 'round' });
    for (let i = 0; i < cantidad; i++) {
      const [x, y, l, q] = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), largo * (0.3 + r()), giro + r.campana() * 0.05];
      g.globalAlpha = fuerza * (0.3 + 0.7 * r());
      g.lineWidth = 0.8 + 2.4 * r();
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l);
      g.stroke();
    }
  });
}

/** Sombra de puntos que crece desde `desde` hasta `hasta`, como en un impreso viejo. */
export function puntos(g, silueta, color, desde, hasta, paso = 14) {
  const [x0, y0, x1, y1] = caja(silueta);
  const [dx, dy] = [hasta[0] - desde[0], hasta[1] - desde[1]];
  dentro(g, silueta, () => {
    for (let y = y0, fila = 0; y < y1; y += paso * 0.87, fila++) {
      for (let x = x0 + (fila % 2) * (paso / 2); x < x1; x += paso) {
        const k = lim(((x - desde[0]) * dx + (y - desde[1]) * dy) / (dx * dx + dy * dy));
        if (k > 0.04) circulo(g, x, y, paso * 0.6 * k, color);
      }
    }
  });
}

/** Mueve, gira y estira lo que pinte la función. */
export function en(g, x, y, { giro = 0, escala = 1, ancho = 1, alto = 1 }, pinta) {
  g.save();
  g.translate(x, y);
  g.rotate(giro);
  g.scale(escala * ancho, escala * alto);
  pinta(g);
  g.restore();
}
