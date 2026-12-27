// El motor corre dentro de Chrome: recibe un segundo del video y deja el cuadro pintado.
// La escena se dibuja siempre en 1080 de ancho; `escala` decide el tamaño real, para probar en pequeño.
import { azar, lim } from './tiempo.mjs';

const lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

export function crearMotor(proyecto, { alto = 1920, segundos, escala = 1 }) {
  const ANCHO = 1080;
  const { escenas, poses = 15, acabado = {} } = proyecto;
  const [w, h] = [ANCHO, alto].map((v) => 2 * Math.round((v * escala) / 2));
  const [salida, hoja, ayuda] = [lienzo(w, h), lienzo(w, h), lienzo(w, h)];
  const g = hoja.getContext('2d', { willReadFrequently: true });
  const s = salida.getContext('2d');
  const guardados = new Map();
  let ultima = -1;

  /** Pinta una vez algo que no cambia y después solo lo copia. Los fondos con textura van aquí. */
  const calco = (nombre, pinta, ancho = ANCHO, altoCalco = alto) => {
    if (!guardados.has(nombre)) {
      const c = lienzo(Math.ceil(ancho * escala * 1.1), Math.ceil(altoCalco * escala * 1.1));
      const q = c.getContext('2d');
      q.scale(escala * 1.1, escala * 1.1);
      pinta(q);
      guardados.set(nombre, c);
    }
    const c = guardados.get(nombre);
    g.drawImage(c, 0, 0, c.width / escala / 1.1, c.height / escala / 1.1);
  };

  /** La silueta de algo en un solo color y corrida, como una plancha de imprenta mal puesta. */
  const plancha = (pinta, color, dx, dy) => {
    const q = ayuda.getContext('2d');
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.globalCompositeOperation = 'source-over';
    q.clearRect(0, 0, w, h);
    q.setTransform(g.getTransform());
    pinta(q);
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.globalCompositeOperation = 'source-in';
    q.fillStyle = color;
    q.fillRect(0, 0, w, h);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(ayuda, dx * escala, dy * escala);
    g.restore();
  };

  // El acabado es fijo: la textura se queda quieta y lo que se mueve pasa por debajo, como en un papel.
  const { temblor = 0, grano = 0, tinte = [255, 255, 255] } = acabado;
  const mapa = temblor ? bordes(w, h, temblor * escala, escala) : null;
  const papel = grano ? textura(w, h, grano, tinte, escala) : null;
  const copia = mapa ? new ImageData(w, h) : null;
  const pixeles = mapa ? new Uint32Array(copia.data.buffer) : null;

  function pinta(t) {
    const pose = Math.floor(lim(t, 0, segundos - 1e-3) * poses + 1e-4);
    if (pose === ultima) return false;
    ultima = pose;
    const u = pose / poses;
    const escena = escenas.find((e) => u < e.hasta - 1e-6) ?? escenas.at(-1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    const [cx, cy, z] = encuadre(escena.camara?.(u) ?? [ANCHO / 2, alto / 2, 1], ANCHO, alto);
    g.setTransform(z * escala, 0, 0, z * escala, (ANCHO / 2 - cx * z) * escala, (alto / 2 - cy * z) * escala);
    g.save();
    escena.pinta(g, u, { calco, plancha, ancho: ANCHO, alto });
    g.restore();
    s.globalCompositeOperation = 'source-over';
    if (mapa) {
      const de = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
      for (let i = 0; i < pixeles.length; i++) pixeles[i] = de[mapa[i]];
      s.putImageData(copia, 0, 0);
    } else s.drawImage(hoja, 0, 0);
    if (papel) {
      s.globalCompositeOperation = 'multiply';
      s.drawImage(papel, 0, 0);
    }
    return true;
  }
  return { salida, pinta, poses };
}

/** La cámara no se sale de la escena: si se acerca a un borde, se detiene ahí. */
export function encuadre([cx, cy, z], ancho, alto) {
  const cerca = Math.max(1, z);
  return [lim(cx, ancho / 2 / cerca, ancho - ancho / 2 / cerca), lim(cy, alto / 2 / cerca, alto - alto / 2 / cerca), cerca];
}

/** Ruido suave entre -1 y 1, con manchas de `celda` puntos. */
function ruido(w, h, celda, semilla) {
  const r = azar(semilla);
  const [a, b] = [Math.ceil(w / celda) + 2, Math.ceil(h / celda) + 2];
  const v = Float32Array.from({ length: a * b }, () => r() * 2 - 1);
  return (x, y) => {
    const [p, q] = [x / celda, y / celda];
    const [i, j] = [p | 0, q | 0];
    const [u, t, k] = [p - i, q - j, j * a + i];
    return (v[k] * (1 - u) + v[k + 1] * u) * (1 - t) + (v[k + a] * (1 - u) + v[k + a + 1] * u) * t;
  };
}

/** Para cada punto, de cuál copia: corre los bordes un poco, como tinta sobre papel. */
function bordes(w, h, fuerza, escala) {
  const [a, b, c, d] = [9, 9, 3.4, 3.4].map((celda, i) => ruido(w, h, Math.max(1.5, celda * escala), 11 + i));
  const m = new Int32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const px = lim(Math.round(x + (a(x, y) + 0.7 * c(x, y)) * fuerza), 0, w - 1);
      const py = lim(Math.round(y + (b(x, y) + 0.7 * d(x, y)) * fuerza), 0, h - 1);
      m[i] = py * w + px;
    }
  }
  return m;
}

function textura(w, h, fuerza, [rojo, verde, azul], escala) {
  const c = lienzo(w, h);
  const q = c.getContext('2d');
  const d = q.createImageData(w, h);
  const [nube, fibra, r] = [ruido(w, h, 150 * escala, 21), ruido(w, h, Math.max(1.5, 2.6 * escala), 22), azar(23)];
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const v = 1 - fuerza * (0.5 + 0.2 * nube(x, y) + 0.35 * fibra(x, y) + 0.35 * (r() - 0.5));
      d.data.set([rojo * v, verde * v, azul * v, 255], i);
    }
  }
  q.putImageData(d, 0, 0);
  return c;
}
