// Deja escribir un archivo JSON a un solo proceso a la vez.
// Para modificar X.json se crea X.json.lock en modo exclusivo, se lee, se cambia, se guarda con un renombrado y se
// borra el .lock. Uno de más de 10 segundos es de un proceso que murió: se aparta con otro renombrado, que solo gana uno.
import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';

const VIEJO_MS = 10_000;
const ESPERA_MAX_MS = 10_000;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const OCUPADO = new Set(['EEXIST', 'EPERM', 'EBUSY', 'EACCES']);

async function romperSiViejo(lock) {
  try {
    const st = await fsp.stat(lock);
    if (Date.now() - st.mtimeMs < VIEJO_MS) return;
    const aparte = `${lock}.${process.pid}.${crypto.randomUUID().slice(0, 6)}.viejo`;
    await fsp.rename(lock, aparte);
    await fsp.unlink(aparte).catch(() => {});
  } catch {
    // Lo apartó antes un segundo proceso, o ya se liberó.
  }
}

export async function conCandado(archivo, fn) {
  const lock = `${archivo}.lock`;
  await fsp.mkdir(path.dirname(lock), { recursive: true });
  const inicio = Date.now();
  let pausa = 4;
  for (;;) {
    try {
      const fh = await fsp.open(lock, 'wx');
      await fh.close();
      break;
    } catch (err) {
      // En Windows, un .lock que se está borrando puede responder EPERM o EBUSY.
      if (!OCUPADO.has(err.code)) throw err;
      await romperSiViejo(lock);
      if (Date.now() - inicio > ESPERA_MAX_MS) throw new Error('El archivo de reservas está ocupado. Intenta otra vez.');
      await dormir(pausa + Math.random() * pausa);
      pausa = Math.min(pausa * 2, 80);
    }
  }
  try {
    return await fn();
  } finally {
    for (let i = 0; i < 5; i++) {
      try {
        await fsp.unlink(lock);
        break;
      } catch (err) {
        if (err.code === 'ENOENT') break;
        await dormir(10 * (i + 1));
      }
    }
  }
}

/** Si el archivo no existe devuelve el valor por defecto. Si existe y está dañado, lanza un error. */
export async function leerJson(ruta, defecto) {
  try {
    return JSON.parse(await fsp.readFile(ruta, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return defecto;
    throw err;
  }
}

export async function escribirJson(ruta, datos) {
  await fsp.mkdir(path.dirname(ruta), { recursive: true });
  const tmp = `${ruta}.${process.pid}.${crypto.randomUUID().slice(0, 6)}.tmp`;
  await fsp.writeFile(tmp, `${JSON.stringify(datos, null, 2)}\n`, 'utf8');
  for (let intento = 0; ; intento++) {
    try {
      await fsp.rename(tmp, ruta);
      return;
    } catch (err) {
      // En Windows, quien lee puede tener abierto el archivo un instante.
      if (OCUPADO.has(err.code) && intento < 5) {
        await dormir(15 * (intento + 1));
        continue;
      }
      await fsp.unlink(tmp).catch(() => {});
      throw err;
    }
  }
}
