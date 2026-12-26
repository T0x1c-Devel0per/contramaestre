// Reservas de carpetas, entregas y revisión. Todo queda en archivos dentro del proyecto: no usa la red.
// Quien reserva o entrega se identifica como "cargo#código". Esa firma la pone candados/quien.mjs, no el agente.
import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { conCandado, escribirJson, leerJson } from './candado.mjs';
import { motivoDeBloqueo } from './privacidad.mjs';

const MIN_DEFECTO = 30;
const MIN_MAX = 240;
const RUTA_SIMPLE = /^[\p{L}\p{N}_.()\/ -]{1,200}$/u;

const mal = (error, extra = {}) => ({ ok: false, error, ...extra });
const cargoDe = (quien) => String(quien).split('#')[0];

/** Ruta relativa al proyecto, sin "..", sin absolutas y sin archivos de llaves. Devuelve null si no sirve. */
export function rutaLimpia(valor) {
  const r = String(valor ?? '').trim().normalize('NFC').replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  if (!r || !RUTA_SIMPLE.test(r) || r.startsWith('/') || r.split('/').some((p) => p === '..' || p === '.' || /^\.env(\.|$)/i.test(p))) return null;
  return r;
}

/** Dos rutas chocan si son la misma o una contiene a la otra. No distingue mayúsculas: en Windows y Mac son la misma carpeta. */
export function chocan(a, b) {
  const [x, y] = [a, b].map((s) => s.normalize('NFC').toLowerCase());
  return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
}

export const vigentes = (reservas, ahora) => (reservas ?? []).filter((r) => r && typeof r.carpeta === 'string' && r.venceMs > ahora);

function texto(valor, campo, max) {
  const t = String(valor ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return mal(`Falta "${campo}".`);
  if (t.length > max) return mal(`"${campo}" pasa de ${max} caracteres. Resúmelo.`);
  const motivo = motivoDeBloqueo(t);
  return motivo ? mal(motivo) : { ok: true, valor: t };
}

export function crearCoordinacion({ raiz, ahora = () => Date.now() }) {
  const datos = path.join(raiz, '.contramaestre', 'datos');
  const fReservas = path.join(datos, 'reservas.json');
  const fEntregas = path.join(datos, 'entregas.json');
  const minutos = (r) => Math.max(1, Math.ceil((r.venceMs - ahora()) / 60_000));

  const firma = (quien) => (/^[\p{L}\p{N}_-]{2,60}#[\w-]{2,12}$/u.test(String(quien ?? '')) ? null : mal('No sé quién llama: falta la firma que pone el candado del proyecto. Revisa que los candados estén activos.'));

  async function reservar({ carpeta, motivo, minutos: pedidos = MIN_DEFECTO, quien } = {}) {
    const f = firma(quien);
    if (f) return f;
    const c = rutaLimpia(carpeta);
    if (!c) return mal('La carpeta va relativa al proyecto, sin ".." y sin archivos de llaves. Ejemplo: "sitio/textos".');
    const m = texto(motivo, 'motivo', 120);
    if (!m.ok) return m;
    const min = Number(pedidos);
    if (!Number.isFinite(min) || min < 1 || min > MIN_MAX) return mal(`"minutos" va de 1 a ${MIN_MAX}.`);
    return conCandado(fReservas, async () => {
      const lista = vigentes(await leerJson(fReservas, []), ahora());
      const otro = lista.find((r) => r.quien !== quien && chocan(r.carpeta, c));
      if (otro) return mal(`"${otro.carpeta}" la tiene ${otro.quien} (${otro.motivo}) y vence en ${minutos(otro)} min. No la edites: termina tu turno y dilo.`, { conflicto: true });
      const nueva = { carpeta: c, quien, motivo: m.valor, venceMs: ahora() + min * 60_000 };
      await escribirJson(fReservas, [nueva, ...lista.filter((r) => !(r.quien === quien && r.carpeta === c))]);
      return { ok: true, carpeta: c, quien, minutos: min };
    });
  }

  async function liberar({ carpeta, quien } = {}) {
    const f = firma(quien);
    if (f) return f;
    const c = rutaLimpia(carpeta);
    if (!c) return mal('Esa carpeta no es válida.');
    return conCandado(fReservas, async () => {
      const lista = vigentes(await leerJson(fReservas, []), ahora());
      const r = lista.find((x) => x.carpeta.toLowerCase() === c.toLowerCase());
      if (!r) return { ok: true, liberada: false };
      // El gerente puede soltar la de un empleado que se cayó.
      if (r.quien !== quien && cargoDe(quien) !== 'gerente') return mal(`Solo ${r.quien} o el gerente pueden liberar "${r.carpeta}".`);
      await escribirJson(fReservas, lista.filter((x) => x !== r));
      return { ok: true, liberada: true, carpeta: r.carpeta };
    });
  }

  async function entregar({ encargo, resumen, archivos = [], evidencia, pendiente, quien } = {}) {
    const f = firma(quien);
    if (f) return f;
    const e = rutaLimpia(encargo);
    if (!e || !/^encargos\/[^/]+\.md$/.test(e)) return mal('"encargo" es la ruta del encargo, por ejemplo "encargos/2030-01-15-textos.md".');
    try {
      await fsp.access(path.join(raiz, e));
    } catch {
      return mal(`No existe ${e}.`);
    }
    const r = texto(resumen, 'resumen', 600);
    if (!r.ok) return r;
    const v = texto(evidencia, 'evidencia', 1500);
    if (!v.ok) return mal(`${v.error} La evidencia dice qué comprobaste, cómo y qué salió.`);
    const p = pendiente ? texto(pendiente, 'pendiente', 600) : { ok: true, valor: '' };
    if (!p.ok) return p;
    if (!Array.isArray(archivos) || archivos.length > 50) return mal('"archivos" es una lista de hasta 50 rutas.');
    const rutas = archivos.map(rutaLimpia);
    if (rutas.includes(null)) return mal('Hay una ruta que no es válida en "archivos". Van relativas al proyecto.');
    const id = `e${crypto.randomUUID().slice(0, 6)}`;
    // Se anota qué tenía reservado, para que el revisor lo vea.
    const reservado = vigentes(await leerJson(fReservas, []), ahora()).filter((x) => x.quien === quien).map((x) => x.carpeta);
    await conCandado(fEntregas, async () => {
      const lista = await leerJson(fEntregas, []);
      lista.unshift({ id, encargo: e, quien, resumen: r.valor, archivos: rutas, reservado, evidencia: v.valor, pendiente: p.valor, estado: 'por revisar', fecha: new Date(ahora()).toISOString() });
      await escribirJson(fEntregas, lista.slice(0, 200));
    });
    // Las reservas se sueltan solo cuando la entrega ya quedó guardada. Si esto falla, vencen solas.
    try {
      await conCandado(fReservas, async () => {
        const lista = vigentes(await leerJson(fReservas, []), ahora());
        await escribirJson(fReservas, lista.filter((x) => x.quien !== quien));
      });
    } catch {
      return { ok: true, id, estado: 'por revisar', aviso: 'La entrega quedó guardada, pero no pude soltar tus reservas. No la repitas: vencen solas.' };
    }
    return { ok: true, id, estado: 'por revisar' };
  }

  async function revisar({ id, aprobada, nota, quien } = {}) {
    const f = firma(quien);
    if (f) return f;
    if (cargoDe(quien) !== 'revisor') return mal('Solo el revisor aprueba o devuelve una entrega.');
    if (typeof aprobada !== 'boolean') return mal('"aprobada" es true o false.');
    const n = texto(nota, 'nota', 1500);
    if (!n.ok) return n;
    return conCandado(fEntregas, async () => {
      const lista = await leerJson(fEntregas, []);
      const e = lista.find((x) => x.id === id);
      if (!e) return mal(`No hay ninguna entrega "${id}". Mira pulso.`);
      if (e.estado !== 'por revisar') return mal(`Esa entrega ya está ${e.estado}.`);
      if (e.quien === quien) return mal('Nadie revisa su propio trabajo.');
      let archivo = null;
      if (aprobada) {
        const dia = new Date(ahora()).toISOString().slice(0, 10);
        const nombre = path.posix.basename(e.encargo, '.md').replace(/^\d{4}-\d{2}-\d{2}-/, '');
        archivo = `archivo/${dia}-${nombre}-${id}.md`;
        await fsp.mkdir(path.join(raiz, 'archivo'), { recursive: true });
        const ficha = [
          `# ${nombre}`, '', `- Encargo: ${e.encargo}`, `- Hizo: ${e.quien}`, `- Reservó: ${e.reservado.join(', ') || 'nada'}`, `- Revisó: ${quien}`, `- Entregado: ${e.fecha}`, '',
          '## Qué quedó', e.resumen, '', '## Archivos', ...(e.archivos.length ? e.archivos.map((a) => `- ${a}`) : ['Ninguno.']), '',
          '## Evidencia', e.evidencia, '', '## Revisión', n.valor, ...(e.pendiente ? ['', '## Pendiente', e.pendiente] : []), '',
        ].join('\n');
        await fsp.writeFile(path.join(raiz, archivo), ficha, { encoding: 'utf8', flag: 'wx' });
      }
      Object.assign(e, { estado: aprobada ? 'aprobada' : 'devuelta', reviso: quien, nota: n.valor, archivo });
      try {
        await escribirJson(fEntregas, lista);
      } catch (err) {
        // Sin esto quedaría una ficha en archivo/ de una entrega que nadie cerró.
        if (archivo) await fsp.unlink(path.join(raiz, archivo)).catch(() => {});
        throw err;
      }
      return { ok: true, id, estado: e.estado, ...(archivo ? { archivo } : {}) };
    });
  }

  async function pulso() {
    const [reservas, entregas] = await Promise.all([leerJson(fReservas, []), leerJson(fEntregas, [])]);
    const porRevisar = entregas.filter((e) => e.estado === 'por revisar');
    return {
      ok: true,
      reservas: vigentes(reservas, ahora()).map((r) => ({ carpeta: r.carpeta, quien: r.quien, motivo: r.motivo, minutos: minutos(r) })),
      porRevisar: porRevisar.map(({ id, encargo, quien, resumen, archivos, reservado, evidencia, pendiente }) => ({ id, encargo, quien, resumen, archivos, reservado, evidencia, ...(pendiente ? { pendiente } : {}) })),
      ultimas: entregas.filter((e) => e.estado !== 'por revisar').slice(0, 5).map(({ id, encargo, estado, nota, archivo }) => ({ id, encargo, estado, nota, ...(archivo ? { archivo } : {}) })),
    };
  }

  return { pulso, reservar, liberar, entregar, revisar };
}
