import { query } from './db.js';
import { fechaLarga, horaLarga, pesos } from './util.js';

const sid = process.env.TWILIO_ACCOUNT_SID;
const token = process.env.TWILIO_AUTH_TOKEN;
const from = process.env.TWILIO_WHATSAPP_FROM; // p. ej. whatsapp:+14155238886 (sandbox)

// Plantillas (Content Templates de Twilio). WhatsApp las exige para escribir fuera de la
// ventana de 24 h, y las cuentas de prueba nuevas las exigen siempre.
//  - TWILIO_CONTENT_SID_CONFIRMACION / _RECORDATORIO / _CANCELACION: plantilla propia con 5 variables
//    {{1}} nombre · {{2}} fecha · {{3}} hora · {{4}} barbero · {{5}} servicio
//  - TWILIO_CONTENT_SID: plantilla básica con 2 variables {{1}} fecha · {{2}} hora
//    (sirve para la plantilla de ejemplo "Appointment reminders" del sandbox de Twilio)
// Si no hay ninguna, se envía texto libre (solo funciona dentro de la ventana de 24 h).
const SID_POR_TIPO = {
  confirmacion: process.env.TWILIO_CONTENT_SID_CONFIRMACION,
  recordatorio: process.env.TWILIO_CONTENT_SID_RECORDATORIO,
  cancelacion: process.env.TWILIO_CONTENT_SID_CANCELACION,
};
const SID_BASICO = process.env.TWILIO_CONTENT_SID;

// WhatsApp Cloud API de Meta (alternativa a Twilio, con número de prueba gratuito).
//  - META_WA_TOKEN y META_WA_PHONE_ID: credenciales (token y "Phone number ID").
//  - META_TPL_CONFIRMACION / _RECORDATORIO / _CANCELACION: nombres de plantillas aprobadas, con las
//    mismas 5 variables {{1}} nombre · {{2}} fecha · {{3}} hora · {{4}} barbero · {{5}} servicio.
//  - META_TPL_LANG: código de idioma de las plantillas (por defecto "es").
// Sin plantilla se envía texto libre, que Meta solo entrega si el cliente escribió en las últimas 24 h.
const META_TOKEN = process.env.META_WA_TOKEN;
const META_PHONE_ID = process.env.META_WA_PHONE_ID;
const META_VERSION = process.env.META_API_VERSION || 'v23.0';
const META_LANG = process.env.META_TPL_LANG || 'es';
const TPL_META = {
  confirmacion: process.env.META_TPL_CONFIRMACION,
  recordatorio: process.env.META_TPL_RECORDATORIO,
  cancelacion: process.env.META_TPL_CANCELACION,
};

const usaMeta = Boolean(META_TOKEN && META_PHONE_ID) && process.env.WHATSAPP_PROVIDER !== 'twilio';
const usaTwilio = !usaMeta && Boolean(sid && token && from);
export const proveedorWhatsapp = usaMeta ? 'meta' : usaTwilio ? 'twilio' : 'simulado';
export const whatsappReal = proveedorWhatsapp !== 'simulado';
const DIRECCION = process.env.BARBERIA_DIRECCION || 'La Sierrita, Barranquilla';
const BASE_URL = (process.env.BASE_URL || '').replace(/\/$/, '');

/** Arma lo que se manda a Twilio: plantilla (ContentSid + variables) o texto libre. */
export function contenidoTwilio(tipo, c, cuerpo, env = { SID_POR_TIPO, SID_BASICO }) {
  const una = (t) => String(t).replace(/\s+/g, ' ').trim(); // las variables no admiten saltos de línea
  const propio = env.SID_POR_TIPO?.[tipo];
  if (propio)
    return {
      ContentSid: propio,
      ContentVariables: JSON.stringify({
        1: una(c.cliente_nombre.split(' ')[0]),
        2: una(fechaLarga(c.fecha)),
        3: una(horaLarga(c.hora)),
        4: una(c.barbero),
        5: una(c.servicio),
      }),
    };
  if (env.SID_BASICO)
    return {
      ContentSid: env.SID_BASICO,
      ContentVariables: JSON.stringify({ 1: una(fechaLarga(c.fecha)), 2: una(horaLarga(c.hora)) }),
    };
  return { Body: cuerpo };
}

/** Arma el cuerpo de la petición a Meta: plantilla con 5 variables o texto libre. */
export function contenidoMeta(tipo, c, cuerpo, para, plantillas = TPL_META, idioma = META_LANG) {
  const una = (t) => String(t).replace(/\s+/g, ' ').trim();
  const to = String(para).replace(/\D/g, ''); // Meta pide el número sin "+"
  const nombre = plantillas?.[tipo];
  if (nombre)
    return {
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: nombre,
        language: { code: idioma },
        components: [
          {
            type: 'body',
            parameters: [
              c.cliente_nombre.split(' ')[0],
              fechaLarga(c.fecha),
              horaLarga(c.hora),
              c.barbero,
              c.servicio,
            ].map((t) => ({ type: 'text', text: una(t) })),
          },
        ],
      },
    };
  return { messaging_product: 'whatsapp', to, type: 'text', text: { body: cuerpo } };
}

async function enviarMeta(para, cuerpo, tipo, cita) {
  try {
    const res = await fetch(`https://graph.facebook.com/${META_VERSION}/${META_PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${META_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(contenidoMeta(tipo, cita, cuerpo, para)),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = data.error || {};
      const detalle = e.error_data?.details ? ` — ${e.error_data.details}` : '';
      return { estado: 'error', error: `${e.message || `HTTP ${res.status}`}${e.code ? ` (código ${e.code})` : ''}${detalle}` };
    }
    return { estado: 'enviado' };
  } catch (e) {
    return { estado: 'error', error: e.message };
  }
}

/** Envía por el proveedor configurado; si no hay ninguno, solo queda el mensaje simulado. */
async function enviar(para, cuerpo, tipo, cita) {
  if (!whatsappReal) return { estado: 'simulado' };
  if (usaMeta) return enviarMeta(para, cuerpo, tipo, cita);
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ From: from, To: `whatsapp:${para}`, ...contenidoTwilio(tipo, cita, cuerpo) }),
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
  const r = await enviar(cita.whatsapp, cuerpo, tipo, cita);
  await query(
    'INSERT INTO mensajes (cita_id, tipo, cuerpo, estado, error) VALUES ($1,$2,$3,$4,$5)',
    [cita.id, tipo, cuerpo, r.estado, r.error ?? null]
  ).catch(() => {});
  return { cuerpo, ...r };
}
