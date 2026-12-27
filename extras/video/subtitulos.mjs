// Hace los subtítulos (.srt) con los tiempos reales de la voz.
//   node extras/video/subtitulos.mjs <carpeta>
import fs from 'node:fs';
import path from 'node:path';
import { leerProyecto, principal } from './herramientas.mjs';

const RENGLON = 42;

/** Parte el guion en trozos que caben en dos renglones, cortando donde se respira. */
export function trozos(texto) {
  const salida = [];
  const frases = texto.replace(/\s+/g, ' ').trim().match(/.+?(?:[.!?…]+["»”)]*(?=\s|$)|$)/g) ?? [];
  for (const frase of frases) {
    let resto = frase.trim();
    while (resto.length > RENGLON * 2) {
      const zona = resto.slice(0, RENGLON * 2 + 1);
      const coma = Math.max(...[', ', '; ', ': '].map((s) => zona.lastIndexOf(s))) + 1;
      const corte = coma > RENGLON * 0.6 ? coma : Math.max(1, zona.lastIndexOf(' '));
      salida.push(resto.slice(0, corte).trim());
      resto = resto.slice(corte).trim();
    }
    if (resto) salida.push(resto);
  }
  return salida;
}

/** Un trozo largo queda en dos renglones parecidos. */
export function enRenglones(t) {
  if (t.length <= RENGLON) return t;
  const cortes = [...t.matchAll(/ /g)].map((m) => m.index).filter((i) => i <= RENGLON && t.length - i - 1 <= RENGLON);
  if (!cortes.length) return t;
  const i = cortes.reduce((a, b) => (Math.abs(b - t.length / 2) < Math.abs(a - t.length / 2) ? b : a));
  return `${t.slice(0, i)}\n${t.slice(i + 1)}`;
}

const reloj = (s) => {
  const ms = Math.round(s * 1000);
  const dos = (n) => String(Math.floor(n)).padStart(2, '0');
  return `${dos(ms / 3600e3)}:${dos((ms / 60e3) % 60)}:${dos((ms / 1000) % 60)},${String(ms % 1000).padStart(3, '0')}`;
};

/** `tiempos` es lo que entrega ElevenLabs: cada letra con su principio y su final. */
export function srt(tiempos, { inicio = 0, segundos = Infinity } = {}) {
  const { characters: letras, character_start_times_seconds: a, character_end_times_seconds: b } = tiempos;
  // Se comparan sin espacios, porque el guion puede traer saltos de línea donde el subtítulo no.
  const lugares = letras.flatMap((c, i) => (/\s/.test(c) ? [] : [i]));
  let n = 0;
  const lista = trozos(letras.join('')).map((texto) => {
    const desde = lugares[n];
    n += [...texto.replace(/\s/g, '')].length;
    return { texto, a: a[desde] + inicio, b: b[lugares[n - 1]] + inicio };
  });
  return lista.map((x, i) => {
    const tope = Math.min(lista[i + 1] ? lista[i + 1].a - 0.04 : segundos, x.b + 0.3); // un respiro, sin pisar al siguiente
    return `${i + 1}\n${reloj(x.a)} --> ${reloj(Math.max(x.a + 0.1, tope))}\n${enRenglones(x.texto)}\n`;
  }).join('\n');
}

await principal(import.meta, ([carpeta]) => {
  const p = leerProyecto(carpeta);
  const f = path.join(p.raiz, 'voz', 'voz.json');
  if (!fs.existsSync(f)) throw new Error(p.voz ? 'Tu voz no tiene los tiempos de cada letra, así que no se pueden hacer los subtítulos. Graba otra toma.' : 'Todavía no hay voz escogida. Graba una toma y úsala con voz.mjs.');
  fs.mkdirSync(p.salida, { recursive: true });
  const destino = path.join(p.salida, `${p.nombre}.srt`);
  fs.writeFileSync(destino, srt(JSON.parse(fs.readFileSync(f, 'utf8')), { inicio: p.inicioVoz, segundos: p.segundos }));
  console.log(`Subtítulos: ${path.relative(process.cwd(), destino)}`);
});
