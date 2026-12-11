// Utilidades de fechas (Colombia no usa horario de verano: siempre UTC-5) y errores HTTP.
export const TZ = 'America/Bogota';
const OFF = '-05:00';
const pad = (n) => String(n).padStart(2, '0');

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const hm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const toMin = (t) => {
  const [h, m] = String(t).split(':');
  return Number(h) * 60 + Number(m);
};
export const recorta = (t) => (t == null ? null : String(t).slice(0, 5));

export function validaFecha(f) {
  return typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(new Date(`${f}T12:00:00${OFF}`).getTime());
}
export const validaHora = (h) => typeof h === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(h);

export const instante = (fecha, hora) => new Date(`${fecha}T${hora}:00${OFF}`);
export const diaSemana = (fecha) => new Date(`${fecha}T12:00:00${OFF}`).getUTCDay();
export const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

export function sumaDias(fecha, n) {
  const d = new Date(`${fecha}T12:00:00${OFF}`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function lunesDe(fecha) {
  const d = diaSemana(fecha);
  return sumaDias(fecha, d === 0 ? -6 : 1 - d);
}

export function fechaLarga(fecha) {
  const s = new Intl.DateTimeFormat('es-CO', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${fecha}T12:00:00Z`));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function horaLarga(hora) {
  const [h, m] = hora.split(':').map(Number);
  const suf = h < 12 ? 'a. m.' : 'p. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${suf}`;
}

export const pesos = (n) => '$' + Number(n).toLocaleString('es-CO');

// Celular colombiano: 10 dígitos que empiezan por 3 (con o sin +57). Devuelve E.164 o null.
export function normalizaWhatsapp(valor) {
  let d = String(valor ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
  if (!/^3\d{9}$/.test(d)) return null;
  return `+57${d}`;
}
