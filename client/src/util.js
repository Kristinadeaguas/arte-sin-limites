// Fechas como texto 'YYYY-MM-DD' (hora de Colombia, sin conversiones de zona).
const d = (f) => new Date(`${f}T12:00:00Z`);

export const sumaDias = (f, n) => { const x = d(f); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const diaSemana = (f) => d(f).getUTCDay();
export const lunesDe = (f) => { const s = diaSemana(f); return sumaDias(f, s === 0 ? -6 : 1 - s); };

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const fechaLarga = (f) => cap(new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d(f)));
export const fechaCompleta = (f) => cap(new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d(f)));
export const mesAnio = (f) => cap(new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d(f)));
export const diaCorto = (f) => cap(new Intl.DateTimeFormat('es-CO', { weekday: 'short', timeZone: 'UTC' }).format(d(f)).replace('.', ''));
export const diaNumero = (f) => d(f).getUTCDate();
export const diaNombre = (n) => ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][n];

export function horaLarga(h) {
  if (!h) return '';
  const [H, M] = h.split(':').map(Number);
  return `${H % 12 === 0 ? 12 : H % 12}:${String(M).padStart(2, '0')} ${H < 12 ? 'a. m.' : 'p. m.'}`;
}
export const pesos = (n) => '$' + Number(n).toLocaleString('es-CO');
export const primerNombre = (s) => (s || '').trim().split(/\s+/)[0] || '';
export const formatoWhatsapp = (w) => (w || '').replace(/^\+57(\d{3})(\d{3})(\d{4})$/, '+57 $1 $2 $3');
