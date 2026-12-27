// Graba la voz con ElevenLabs y tu propia llave, sin mostrarla ni guardarla.
//   node extras/video/voz.mjs abrir                                    ábrelo tú en una terminal y pega ahí la llave
//   node extras/video/voz.mjs grabar <carpeta> --voz <ID> [--toma a]   lo puede pedir Claude desde otra terminal.
//                                                                    No pisa una toma que ya existe, salvo con --reemplazar
//   node extras/video/voz.mjs usar <carpeta> <toma>                    deja esa toma como la voz del video
// "abrir" guarda la llave en su memoria mientras la ventana siga abierta, hasta tres horas. Quien pide una grabación
// recibe el audio, nunca la llave. Solo atiende a este equipo y tiene un tope de letras, porque cada letra cuesta.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { leerProyecto, principal } from './herramientas.mjs';

const PUERTO = 4417;
const HORAS = 3;
export const MODELOS = { eleven_v4: 5000, eleven_multilingual_v2: 10000 }; // letras por pedido; el de v4 es un tope nuestro

/** Lee la llave sin escribirla en la pantalla. */
export function leerOculto(entrada, salida, valida) {
  return new Promise((bien, mal) => {
    if (!entrada.isTTY) return mal(new Error('Ábrelo tú en una terminal: así la llave no queda en ningún comando ni archivo.'));
    salida.write('Pega tu llave de ElevenLabs (no se ve) y oprime Enter: ');
    entrada.setRawMode(true);
    entrada.setEncoding('utf8');
    entrada.resume();
    let texto = '';
    const oye = (trozo) => {
      for (const c of trozo.replace(/\x1b\[20[01]~/g, '')) { // algunas terminales marcan lo pegado
        if (c === '\x03') return termina(() => mal(new Error('Cerrado.')));
        if (c === '\r' || c === '\n') {
          if (!texto.trim()) continue;
          if (valida(texto.trim())) return termina(() => bien(texto.trim()));
          texto = '';
          salida.write('\nEso no parece una llave. Cópiala completa y pégala otra vez: ');
        } else if (c === '\x7f' || c === '\b') texto = texto.slice(0, -1);
        else if (c >= ' ') texto += c;
      }
    };
    const termina = (f) => {
      entrada.off('data', oye);
      entrada.setRawMode(false);
      entrada.pause();
      salida.write('\n');
      f();
    };
    entrada.on('data', oye);
  });
}

/** ElevenLabs puede entregar el audio sin los tiempos de cada letra. Devuelve los tiempos si sirven, o null. */
export function tiemposUtiles(t) {
  const listas = [t?.characters, t?.character_start_times_seconds, t?.character_end_times_seconds];
  return listas.every((l) => Array.isArray(l) && l.length && l.length === listas[0].length) ? t : null;
}

/** Revisa un pedido. Devuelve el motivo si está mal, o null. */
export function pedidoMalo(pedido) {
  const { texto, voz, modelo, ajustes } = pedido ?? {}; // JSON también deja mandar un null
  if (typeof texto !== 'string' || !texto.trim()) return 'falta el texto';
  if (typeof voz !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(voz)) return 'falta el ID de la voz, o no tiene la forma de uno';
  if (!Object.hasOwn(MODELOS, modelo)) return `el modelo tiene que ser ${Object.keys(MODELOS).join(' o ')}`;
  if (texto.length > MODELOS[modelo]) return `el texto pasa de ${MODELOS[modelo]} letras`;
  if (!ajustes || typeof ajustes !== 'object' || Object.values(ajustes).some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1.2)) return 'los ajustes van entre 0 y 1.2';
  return null;
}

export async function pedirAElevenLabs(llave, { texto, voz, modelo, ajustes, idioma }) {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voz}/with-timestamps?output_format=mp3_44100_128`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(120000),
    headers: { 'xi-api-key': llave, 'content-type': 'application/json' },
    body: JSON.stringify({ text: texto, model_id: modelo, voice_settings: ajustes, ...(modelo === 'eleven_v4' && idioma ? { language_code: idioma } : {}) }),
  });
  if (!r.ok) throw Object.assign(new Error('ElevenLabs no grabó'), { estado: r.status });
  const { audio_base64: audio, alignment } = await r.json();
  if (typeof audio !== 'string' || !audio) throw Object.assign(new Error('sin audio'), { razon: 'ElevenLabs contestó sin audio. Mira en tu cuenta si te cobró' });
  return { audio, tiempos: tiemposUtiles(alignment) };
}

/** El servidor que guarda la llave. `pedir` se puede cambiar para probarlo sin internet ni gasto. */
export function crearEstudio({ llave, tope = 20000, pedir = pedirAElevenLabs, avisa = () => {} }) {
  let usadas = 0;
  const servidor = http.createServer((q, r) => {
    const responde = (estado, cuerpo) => r.writeHead(estado, { 'content-type': 'application/json' }).end(JSON.stringify(cuerpo));
    // Una página web abierta en tu navegador no puede usarlo: el navegador siempre manda "origin".
    if (q.headers.host !== `127.0.0.1:${servidor.address().port}` || q.headers.origin) return responde(403, { error: 'solo atiende a este equipo' });
    if (q.method !== 'POST' || q.url !== '/grabar') return responde(404, { error: 'no existe' });
    let cuerpo = '';
    q.setEncoding('utf8');
    q.on('data', (d) => {
      cuerpo += d;
      if (cuerpo.length > 60000) q.destroy();
    });
    const atender = async () => {
      let pedido;
      try {
        pedido = JSON.parse(cuerpo);
      } catch {
        return responde(400, { error: 'el pedido no se entiende' });
      }
      const motivo = pedidoMalo(pedido);
      if (motivo) return responde(400, { error: motivo });
      const letras = pedido.texto.length;
      if (usadas + letras > tope) return responde(429, { error: `se llegó al tope de ${tope} letras de esta ventana` });
      usadas += letras; // se cuenta antes: dos pedidos a la vez no pasan el tope
      try {
        const grabado = await pedir(llave, pedido);
        avisa(`Grabé ${letras} letras. Van ${usadas} de ${tope}.`);
        responde(200, grabado);
      } catch (e) {
        if (e.estado) usadas -= letras; // contestó que no: no se cobró
        const razon = { 401: 'la llave no sirve, venció o no tiene permiso', 402: 'tu plan no alcanza para esta voz', 404: 'no existe esa voz', 429: 'demasiados pedidos seguidos o sin créditos' }[e.estado] ?? e.razon;
        avisa(`No se grabó: ${razon ?? (e.estado ? `ElevenLabs contestó ${e.estado}` : 'no hubo conexión')}.`);
        responde(502, { error: razon ?? 'ElevenLabs no grabó', estado: e.estado });
      }
    };
    // Pase lo que pase, la ventana sigue abierta: si se cierra, hay que volver a pegar la llave.
    q.on('end', () => atender().catch(() => {
      if (!r.headersSent) responde(500, { error: 'el estudio no pudo con ese pedido' });
    }));
  });
  return servidor;
}

async function abrir() {
  const llave = await leerOculto(process.stdin, process.stdout, (s) => /^(sk_)?[0-9a-z]{20,100}$/i.test(s));
  const servidor = crearEstudio({ llave, avisa: (m) => console.log(m) });
  await new Promise((bien, mal) => servidor.once('error', (e) => mal(new Error(e.code === 'EADDRINUSE' ? 'Ya hay otra ventana de voz abierta.' : 'No pude abrir el estudio.'))).listen(PUERTO, '127.0.0.1', bien));
  console.log(`Estudio abierto. Deja esta ventana así y pide las tomas desde otra. Se cierra en ${HORAS} horas, o con Ctrl+C.`);
  setTimeout(() => {
    console.log('Pasaron las horas. Estudio cerrado.');
    process.exit(0);
  }, HORAS * 3600e3);
}

const nombreDeToma = (n) => {
  if (!/^[a-z0-9-]{1,30}$/.test(n ?? '')) throw new Error('El nombre de la toma va en minúsculas, con números o guiones.');
  return n;
};

async function grabar([carpeta, ...resto]) {
  const { values: o } = parseArgs({ args: resto, options: { voz: { type: 'string' }, toma: { type: 'string', default: 'a' }, modelo: { type: 'string', default: 'eleven_v4' }, idioma: { type: 'string', default: 'es' }, estabilidad: { type: 'string', default: '0.55' }, parecido: { type: 'string', default: '0.85' }, estilo: { type: 'string' }, velocidad: { type: 'string' }, reemplazar: { type: 'boolean' } } });
  const p = leerProyecto(carpeta);
  const toma = nombreDeToma(o.toma);
  // Antes de pedir nada: volver a grabar gasta créditos, y la toma anterior no se puede repetir igual.
  if (!o.reemplazar && fs.existsSync(path.join(p.raiz, 'voz', `toma-${toma}.mp3`))) throw new Error(`Ya existe la toma ${toma}. Usa otro nombre con --toma, o --reemplazar si de verdad quieres perderla.`);
  const guion = path.join(p.raiz, 'guion.txt');
  if (!fs.existsSync(guion)) throw new Error('Falta guion.txt en la carpeta del video.');
  const extra = Object.fromEntries([['style', o.estilo], ['speed', o.velocidad]].filter(([, v]) => v !== undefined).map(([c, v]) => [c, Number(v)]));
  if (o.modelo === 'eleven_v4' && Object.keys(extra).length) throw new Error('eleven_v4 no usa --estilo ni --velocidad. Quítalos o usa --modelo eleven_multilingual_v2.');
  const pedido = { texto: fs.readFileSync(guion, 'utf8').trim(), voz: o.voz, modelo: o.modelo, idioma: o.idioma, ajustes: { stability: Number(o.estabilidad), similarity_boost: Number(o.parecido), ...extra } };
  const motivo = pedidoMalo(pedido);
  if (motivo) throw new Error(`No pedí nada: ${motivo}.`);
  const r = await fetch(`http://127.0.0.1:${PUERTO}/grabar`, { method: 'POST', body: JSON.stringify(pedido), signal: AbortSignal.timeout(130000) }).catch(() => {
    throw new Error('El estudio está cerrado. El dueño de la llave lo abre con: node extras/video/voz.mjs abrir');
  });
  const { audio, tiempos, error } = await r.json();
  if (error) throw new Error(`No se grabó: ${error}.`);
  console.log(guardarToma(p, toma, { audio, tiempos }, pedido.texto.length));
}

const SIN_TIEMPOS = 'ElevenLabs no mandó los tiempos: sirve para el video, pero no para hacer subtítulos';

/** Guarda una toma y devuelve lo que se le cuenta al dueño. El audio ya se pagó, así que se guarda aunque falten los tiempos. */
export function guardarToma(p, toma, { audio, tiempos }, letras) {
  const d = path.join(p.raiz, 'voz');
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, `toma-${toma}.mp3`), Buffer.from(audio, 'base64'));
  const hoja = path.join(d, `toma-${toma}.json`);
  if (!tiemposUtiles(tiempos)) {
    fs.rmSync(hoja, { force: true }); // los de una toma anterior con el mismo nombre ya no corresponden
    return `Toma ${toma}: ${letras} letras. ${SIN_TIEMPOS}.`;
  }
  fs.writeFileSync(hoja, JSON.stringify(tiempos));
  return `Toma ${toma}: ${tiempos.character_end_times_seconds.at(-1).toFixed(1)} segundos, ${letras} letras.`;
}

/** Deja una toma como la voz del video y devuelve lo que se le cuenta al dueño. */
export function usarToma(p, toma) {
  const d = path.join(p.raiz, 'voz');
  const [audio, hoja] = ['mp3', 'json'].map((x) => path.join(d, `toma-${nombreDeToma(toma)}.${x}`));
  if (!fs.existsSync(audio)) throw new Error(`No está la toma ${toma}.`);
  fs.copyFileSync(audio, path.join(d, 'voz.mp3'));
  fs.rmSync(path.join(d, 'voz.json'), { force: true });
  const inicio = `La toma ${toma} es la voz del video.`;
  if (!fs.existsSync(hoja)) return `${inicio} ${SIN_TIEMPOS}.`;
  fs.copyFileSync(hoja, path.join(d, 'voz.json'));
  const dura = JSON.parse(fs.readFileSync(hoja, 'utf8')).character_end_times_seconds.at(-1) + p.inicioVoz;
  return `${inicio} Termina en el segundo ${dura.toFixed(1)}${dura > p.segundos ? `, y el video dura ${p.segundos}: sube "segundos" en video.json` : ''}.`;
}

function usar([carpeta, toma]) {
  console.log(usarToma(leerProyecto(carpeta), toma));
}

await principal(import.meta, ([orden, ...resto]) => {
  const corre = { abrir, grabar, usar }[orden];
  if (!corre) throw new Error('Di qué hacer: abrir, grabar o usar.');
  return corre(resto);
});
