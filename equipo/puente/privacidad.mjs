// Filtro de datos sensibles. Lo comparten el puente (textos entre agentes) y revisar.mjs (archivos e historial).
// Reconoce formas conocidas. Un dato escrito de otra manera puede pasar: es una ayuda, no una garantía.

const LLAVES = [
  /\bsk-[A-Za-z0-9_-]{16,}/,
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
  /\bAIza[0-9A-Za-z_-]{20,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bEAA[A-Za-z0-9]{20,}/,
  /\bxkeysib-[a-f0-9]{30,}/,
  /\bGOCSPX-[A-Za-z0-9_-]{16,}/,
  /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{8,}/,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/i,
  /\bnpm_[A-Za-z0-9]{30,}/,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:[^\s:@/${}<>]{4,}@/i, // usuario y clave dentro de una dirección
];
const ASIGNACION = /(?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|secret|token|passw(?:or)?d|contrase[nñ]a|clave)["'\s]{0,3}[:=]\s*(["'`]?)([^\s"'`${}<>()[\],;]{10,})\1/i;
// Una línea como las de un archivo .env, con un nombre que suena a secreto y un valor puesto.
const LINEA_ENV = /^\s*(?:export\s+|set\s+|\$env:)?(?:[A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD|CLAVE|CREDENTIAL)[A-Z0-9_]*|(?:[A-Z0-9]+_)*(?:PIN|PASS|DSN)(?:_[A-Z0-9]+)*)\s*=\s*["']?([^\s"'${}<>]{8,})/m;
const DE_MENTIRA = /ejemplo|example|xxxx|placeholder|process\.env|import\.meta|tu[_-]|your[_-]/i;
const CORREO = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const CORREO_LIBRE = /@(?:example\.(?:com|org|net)|users\.noreply\.github\.com)$|^git@/i;
const ENLACE = /(?:wa\.me\/|phone=|tel:)\+?\d{8,15}/i;
const NUMERO = /(?<![\w.#]|\d[:/-])\+?\(?\d[\d ().-]{5,20}\d(?![\w-])/g;

/** ¿Este grupo de dígitos parece un teléfono? Deja pasar fechas, versiones y direcciones IP. */
function esTelefono(v) {
  const digitos = v.replace(/\D/g, '');
  if (digitos.length < 8 || digitos.length > 15) return false;
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return false;
  const grupos = v.replace(/^\+/, '').split(/[ ().-]+/).filter(Boolean);
  if (/^\d+(\.\d+){3}$/.test(v) && grupos.every((g) => Number(g) <= 255)) return false;
  if (v.startsWith('+')) return true;
  if (digitos.length < 9) return false;
  if (grupos.length >= 3) return grupos.every((g) => g.length <= 4);
  if (grupos.length === 2) return grupos[0].length === 3;
  return digitos.length <= 11;
}

/** Tipos de dato sensible que hay en un texto: 'llave', 'correo' o 'teléfono'. */
export function tiposSensibles(texto) {
  const t = String(texto ?? '');
  const tipos = new Set();
  const a = ASIGNACION.exec(t);
  const v = LINEA_ENV.exec(t);
  if (LLAVES.some((r) => r.test(t)) || (a && !DE_MENTIRA.test(a[0]) && /\d/.test(a[2])) || (v && !DE_MENTIRA.test(v[0]))) tipos.add('llave');
  if ((t.match(CORREO) ?? []).some((m) => !CORREO_LIBRE.test(m))) tipos.add('correo');
  if (ENLACE.test(t) || (t.match(NUMERO) ?? []).some(esTelefono)) tipos.add('teléfono');
  return [...tipos];
}

/** Regla más estricta para lo que se escriben los agentes. Devuelve el motivo, o null si el texto puede pasar. */
export function motivoDeBloqueo(texto) {
  const t = String(texto ?? '');
  const tipos = tiposSensibles(t);
  if (/\b\d{7,15}\b/.test(t) && !tipos.includes('teléfono')) tipos.push('número largo');
  if (/\b[a-f0-9]{32,}\b/i.test(t) && !tipos.includes('llave')) tipos.push('llave');
  if (/(?:^|[\s/\\"'`(,=:])\.env(?:\.[\w-]+)?(?=$|[\s"'`),:;/\\])/i.test(t)) tipos.push('archivo de llaves');
  return tipos.length ? `Bloqueado por privacidad: el texto trae ${tipos.join(' y ')}. Quítalo y vuelve a intentar.` : null;
}
