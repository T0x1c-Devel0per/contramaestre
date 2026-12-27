// Tiempo y azar. Nada de esto toca la pantalla, así que sirve igual en Chrome y en las pruebas.

export const lim = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** Qué tanto va de un tramo: 0 antes de `a`, 1 después de `b`. */
export const tramo = (t, a, b) => lim((t - a) / (b - a));

// Curvas: reciben 0 a 1 y devuelven 0 a 1.
export const suave = (k) => lim(k) ** 2 * (3 - 2 * lim(k)); // arranca y frena
export const frena = (k) => 1 - (1 - lim(k)) ** 3; // sale rápido
export const arranca = (k) => lim(k) ** 3; // cae
/** Se pasa un poco y vuelve una sola vez. Con más vueltas parece un resorte. */
export const llega = (k, sobra = 0.09) => (lim(k) >= 1 ? 1 : frena(k) + sobra * Math.sin(Math.PI * lim((lim(k) - 0.35) / 0.65)));

/** Mezcla números o listas de números, por dentro también. Lo que no sea número pasa del primero al segundo en la mitad. */
export function mezcla(a, b, k) {
  if (Array.isArray(a)) return a.map((v, i) => mezcla(v, b[i], k));
  return typeof a === 'number' ? a + (b - a) * k : k < 0.5 ? a : b;
}

/** Claves de animación: [[segundo, valor, curva?], ...]. La curva es la del tramo que termina en esa clave. */
export function claves(t, lista) {
  if (t <= lista[0][0]) return lista[0][1];
  for (let i = 1; i < lista.length; i++) {
    const [fin, valor, curva = suave] = lista[i];
    if (t < fin) return mezcla(lista[i - 1][1], valor, curva(tramo(t, lista[i - 1][0], fin)));
  }
  return lista.at(-1)[1];
}

const PRIMO = 2 ** 31 - 1;
/** Azar con semilla: la misma semilla da siempre lo mismo. Sin esto, la textura cambia en cada cuadro y titila. */
export function azar(semilla) {
  let s = (Math.imul(semilla | 0, 48271) & 0x7fffffff) || 1;
  const r = () => (s = (s * 16807) % PRIMO) / PRIMO;
  r();
  r.campana = () => (r() + r() + r() - 1.5) / 1.5; // entre -1 y 1, casi siempre cerca de 0
  return r;
}
