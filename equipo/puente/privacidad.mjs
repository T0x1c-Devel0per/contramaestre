// Filtro de datos sensibles. Lo comparten el puente (textos entre agentes) y revisar.mjs (archivos e historial).
// Reconoce formas conocidas. Un dato escrito de otra manera puede pasar: es una ayuda, no una garantía.
// Las repeticiones que podrían leerse de varias maneras llevan tope: sin él, una línea muy larga lo deja pegado. Los
// espacios no lo necesitan. Un tope corto esconde claves: antes de bajar uno, corre las pruebas.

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
  /\bwhsec_[A-Za-z0-9+/=]{20,}/,
  /\bSG\.[\w-]{16,}\.[\w-]{16,}/,
  /\bgl(?:pat|ptt|dt|rt)-[\w-]{18,}/,
  /\bhf_[A-Za-z0-9]{30,}/,
  /\bya29\.[\w-]{20,}/,
  /\bdop_v1_[a-f0-9]{40,}/,
  /\bshp(?:at|ss|ca|pa)_[a-fA-F0-9]{30,}/,
  /\bSK[0-9a-f]{32}\b/,
  /hooks\.slack\.com\/(?:services|workflows|triggers)\/[\w/]{20,}/i,
  /discord(?:app)?\.com\/api\/webhooks\/\d{15,}\/[\w-]{20,}/i,
  /\b(?:Account|SharedAccess)Key=[A-Za-z0-9+/]{30,}/i,
  /\bAuthorization["']?\s*[:=]\s*["']?Basic\s+[A-Za-z0-9+/=]{12,}/i,
  /\b[a-z][a-z0-9+.-]{0,20}:\/\/[^\s:@/]{0,200}:[^\s:@/${}<>]{4,4000}@/i, // usuario y clave dentro de una dirección
];
const ASIGNACION = /(?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|(?:secret|private|account)[_-]?(?:access[_-]?)?key|secret|token|passw(?:or)?d|contrase[nñ]a|clave)["'\s]{0,3}[:=]\s*(["'`]?)([^\s"'`${}<>()[\],;]{10,})\1/gi;
// Una línea como las de un archivo .env, con un nombre que suena a secreto y un valor puesto.
const LINEA_ENV = /^[ \t]*(?:export[ \t]+|set[ \t]+|\$env:)?(?:[A-Z0-9_]{0,60}(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD|CLAVE|CREDENTIAL)[A-Z0-9_]{0,60}|(?:[A-Z0-9]{1,30}_){0,12}(?:PIN|PASS|DSN)(?:_[A-Z0-9]{1,30}){0,12})[ \t]*=[ \t]*["']?([^\s"'${}<>]{8,})/gm;
const DE_MENTIRA = /ejemplo|example|xxxx|placeholder|process\.env|import\.meta|tu[_-]|your[_-]/i;
const CORREO = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){0,8}\.[a-z]{2,24}/gi;
// También se parecen a un correo una imagen "logo@2x.png" y un paquete con su versión, "paquete@1.2.0-rc.uno".
const CORREO_LIBRE = /@(?:example\.(?:com|org|net)|users\.noreply\.github\.com)$|^git@|@\d(?:\.\d)?x\.|@v?\d{1,4}\.\d/i;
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
  // Se miran todas: que la primera clave de una línea sea de ejemplo no dice nada de la segunda.
  const asignada = [...t.matchAll(ASIGNACION)].some((m) => !DE_MENTIRA.test(m[0]) && /\d/.test(m[2]));
  const deEnv = [...t.matchAll(LINEA_ENV)].some((m) => !DE_MENTIRA.test(m[0]));
  if (LLAVES.some((r) => r.test(t)) || asignada || deEnv) tipos.add('llave');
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
