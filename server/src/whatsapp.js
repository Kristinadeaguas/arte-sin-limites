import { query } from './db.js';
import { fechaLarga, horaLarga, pesos } from './util.js';

const sid = process.env.TWILIO_ACCOUNT_SID;
const token = process.env.TWILIO_AUTH_TOKEN;
const from = process.env.TWILIO_WHATSAPP_FROM; // p. ej. whatsapp:+14155238886 (sandbox)

export const whatsappReal = Boolean(sid && token && from);
const DIRECCION = process.env.BARBERIA_DIRECCION || 'La Sierrita, Barranquilla';
const BASE_URL = (process.env.BASE_URL || '').replace(/\/$/, '');

/** Envía por Twilio si está configurado; si no, solo queda el mensaje simulado. */
async function enviar(para, cuerpo) {
  if (!whatsappReal) return { estado: 'simulado' };
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ From: from, To: `whatsapp:${para}`, Body: cuerpo }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { estado: 'error', error: data.message || `HTTP ${res.status}` };
    return { estado: 'enviado' };
  } catch (e) {
    return { estado: 'error', error: e.message };
  }
}

/** Texto del mensaje de cada tipo. `c` es una cita con datos unidos (ver citas.js). */
export function textoMensaje(tipo, c) {
  const nombre = c.cliente_nombre.split(' ')[0];
  const detalle =
    `${fechaLarga(c.fecha)}\n${horaLarga(c.hora)} · ${c.duracion_min} min\n` +
    `Barbero: ${c.barbero}\nServicio: ${c.servicio} · ${pesos(c.precio)}`;
  const enlace = BASE_URL ? `\n\nVer o cancelar tu cita: ${BASE_URL}/cita/${c.codigo}` : '';
  if (tipo === 'confirmacion')
    return `¡Hola, ${nombre}! Tu cita está confirmada.\n\n${detalle}\n\nArte Sin Límites · ${DIRECCION}.${enlace || '\nPara modificar o cancelar, responde a este chat.'}`;
  if (tipo === 'recordatorio')
    return `¡Hola, ${nombre}! Te recordamos tu cita de mañana en Arte Sin Límites.\n\n${detalle}\n\n${DIRECCION}.${enlace}`;
  return `Hola, ${nombre}. Tu cita fue cancelada.\n\n${detalle}\n\nCuando quieras, agenda una nueva${BASE_URL ? ` en ${BASE_URL}` : ' escribiéndonos por este chat'}. Arte Sin Límites.`;
}

/** Envía y guarda el mensaje. Nunca lanza: un fallo de WhatsApp no debe tumbar la cita. */
export async function notificar(tipo, cita) {
  const cuerpo = textoMensaje(tipo, cita);
  const r = await enviar(cita.whatsapp, cuerpo);
  await query(
    'INSERT INTO mensajes (cita_id, tipo, cuerpo, estado, error) VALUES ($1,$2,$3,$4,$5)',
    [cita.id, tipo, cuerpo, r.estado, r.error ?? null]
  ).catch(() => {});
  return { cuerpo, ...r };
}
