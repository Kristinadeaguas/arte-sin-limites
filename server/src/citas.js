import { randomBytes } from 'node:crypto';
import { pool, query } from './db.js';
import { getDisponibilidad } from './availability.js';
import { notificar } from './whatsapp.js';
import { HttpError, instante, normalizaWhatsapp, validaFecha, validaHora } from './util.js';

// Consulta base: una cita con barbero, servicio y cliente, con fecha/hora ya en hora de Bogotá.
export const SELECT_CITA = `
  SELECT c.id, c.codigo, c.estado, c.origen, c.inicio, c.fin,
         to_char(c.inicio AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD') AS fecha,
         to_char(c.inicio AT TIME ZONE 'America/Bogota', 'HH24:MI') AS hora,
         b.id AS barbero_id, b.nombre AS barbero,
         s.id AS servicio_id, s.nombre AS servicio, s.duracion_min, s.precio,
         cl.nombre AS cliente_nombre, cl.whatsapp
    FROM citas c
    JOIN barberos b ON b.id = c.barbero_id
    JOIN servicios s ON s.id = c.servicio_id
    JOIN clientes cl ON cl.id = c.cliente_id`;

export async function getCita(id) {
  const { rows } = await query(`${SELECT_CITA} WHERE c.id = $1`, [id]);
  return rows[0] ?? null;
}

const CONFLICTO = 'Ese horario acaba de ser reservado. Por favor elige otro.';

function validaDatos({ nombre, whatsapp, autoriza }) {
  const n = String(nombre ?? '').trim().replace(/\s+/g, ' ');
  if (n.length < 3 || n.length > 80) throw new HttpError(400, 'Escribe tu nombre completo.');
  const w = normalizaWhatsapp(whatsapp);
  if (!w) throw new HttpError(400, 'Escribe un celular colombiano de 10 dígitos que empiece por 3.');
  if (autoriza !== true) throw new HttpError(400, 'Debes autorizar el tratamiento de tus datos para continuar.');
  return { nombre: n, whatsapp: w };
}

function validaSlot({ barbero_id, servicio_id, fecha, hora }) {
  if (!Number.isInteger(Number(barbero_id)) || !Number.isInteger(Number(servicio_id)))
    throw new HttpError(400, 'Faltan el barbero o el servicio.');
  if (!validaFecha(fecha) || !validaHora(hora)) throw new HttpError(400, 'Fecha u hora no válidas.');
}

async function exigeLibre({ barbero_id, servicio_id, fecha, hora, excluirCita = null }) {
  const d = await getDisponibilidad({ barbero_id, servicio_id, fecha, excluirCita });
  if (d.estado !== 'abierto') throw new HttpError(409, 'Ese día no hay atención con este barbero.');
  const slot = d.slots.find((s) => s.hora === hora);
  if (!slot || slot.estado !== 'libre') throw new HttpError(409, 'Ese horario ya no está disponible. Elige otro.');
}

/** Crea la cita (web o manual). La restricción de la base de datos decide si hay cruce. */
export async function crearCita(input, origen = 'web') {
  const { barbero_id, servicio_id, fecha, hora } = input;
  validaSlot(input);
  const datos = validaDatos(input);
  await exigeLibre({ barbero_id, servicio_id, fecha, hora });

  const { rows: sv } = await query('SELECT duracion_min FROM servicios WHERE id = $1', [servicio_id]);
  const inicio = instante(fecha, hora);
  const fin = new Date(inicio.getTime() + sv[0].duracion_min * 60000);

  const client = await pool.connect();
  let id;
  try {
    await client.query('BEGIN');
    const cl = await client.query(
      `INSERT INTO clientes (nombre, whatsapp, autoriza_datos) VALUES ($1, $2, true)
       ON CONFLICT (whatsapp) DO UPDATE SET nombre = EXCLUDED.nombre, autoriza_datos = true
       RETURNING id`,
      [datos.nombre, datos.whatsapp]
    );
    const ins = await client.query(
      `INSERT INTO citas (codigo, barbero_id, servicio_id, cliente_id, inicio, fin, origen)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [randomBytes(5).toString('hex'), barbero_id, servicio_id, cl.rows[0].id, inicio, fin, origen]
    );
    id = ins.rows[0].id;
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23P01') throw new HttpError(409, CONFLICTO);
    throw e;
  } finally {
    client.release();
  }

  const cita = await getCita(id);
  const mensaje = await notificar('confirmacion', cita);
  return { cita, mensaje };
}

/** Edita una cita (admin): estado, barbero, servicio, fecha/hora y datos del cliente. */
export async function editarCita(id, cambios) {
  const actual = await getCita(id);
  if (!actual) throw new HttpError(404, 'La cita no existe.');

  const barbero_id = Number(cambios.barbero_id ?? actual.barbero_id);
  const servicio_id = Number(cambios.servicio_id ?? actual.servicio_id);
  const fecha = cambios.fecha ?? actual.fecha;
  const hora = cambios.hora ?? actual.hora;
  const estado = cambios.estado ?? actual.estado;
  if (!['confirmada', 'cancelada', 'atendida'].includes(estado)) throw new HttpError(400, 'Estado no válido.');

  const mueve = barbero_id !== actual.barbero_id || servicio_id !== actual.servicio_id || fecha !== actual.fecha || hora !== actual.hora;
  let inicio = actual.inicio, fin = actual.fin;
  if (mueve && estado !== 'cancelada') {
    validaSlot({ barbero_id, servicio_id, fecha, hora });
    await exigeLibre({ barbero_id, servicio_id, fecha, hora, excluirCita: id });
    const { rows: sv } = await query('SELECT duracion_min FROM servicios WHERE id = $1', [servicio_id]);
    inicio = instante(fecha, hora);
    fin = new Date(inicio.getTime() + sv[0].duracion_min * 60000);
  }

  try {
    if (cambios.nombre || cambios.whatsapp) {
      const nombre = String(cambios.nombre ?? actual.cliente_nombre).trim().replace(/\s+/g, ' ');
      const w = cambios.whatsapp ? normalizaWhatsapp(cambios.whatsapp) : actual.whatsapp;
      if (nombre.length < 3) throw new HttpError(400, 'Escribe el nombre completo.');
      if (!w) throw new HttpError(400, 'Celular colombiano no válido.');
      await query(
        `UPDATE clientes SET nombre = $1, whatsapp = $2 WHERE id = (SELECT cliente_id FROM citas WHERE id = $3)`,
        [nombre, w, id]
      );
    }
    await query(
      `UPDATE citas SET barbero_id=$1, servicio_id=$2, inicio=$3, fin=$4, estado=$5,
              recordatorio_enviado = CASE WHEN $6 THEN false ELSE recordatorio_enviado END
        WHERE id=$7`,
      [barbero_id, servicio_id, inicio, fin, estado, mueve, id]
    );
  } catch (e) {
    if (e.code === '23P01') throw new HttpError(409, CONFLICTO);
    if (e.code === '23505') throw new HttpError(409, 'Ese número de WhatsApp ya pertenece a otro cliente.');
    throw e;
  }

  const cita = await getCita(id);
  let mensaje = null;
  if (estado === 'cancelada' && actual.estado !== 'cancelada' && cambios.notificar !== false)
    mensaje = await notificar('cancelacion', cita);
  else if (mueve && estado === 'confirmada' && cambios.notificar !== false)
    mensaje = await notificar('confirmacion', cita);
  return { cita, mensaje };
}

/** Cancelación hecha por el propio cliente con su código. */
export async function cancelarPorCodigo(codigo) {
  const { rows } = await query(`${SELECT_CITA} WHERE c.codigo = $1`, [codigo]);
  const c = rows[0];
  if (!c) throw new HttpError(404, 'No encontramos esa cita.');
  if (c.estado === 'cancelada') return c;
  if (c.estado !== 'confirmada') throw new HttpError(409, 'Esta cita ya no se puede cancelar.');
  if (new Date(c.inicio).getTime() - Date.now() < 2 * 3600 * 1000)
    throw new HttpError(409, 'Faltan menos de 2 horas para tu cita. Escríbenos por WhatsApp para cambiarla.');
  await query(`UPDATE citas SET estado = 'cancelada' WHERE id = $1`, [c.id]);
  const nueva = await getCita(c.id);
  await notificar('cancelacion', nueva);
  return nueva;
}

/** Recordatorio de 24 horas: se revisa cada 10 minutos. */
export async function enviarRecordatorios() {
  const { rows } = await query(
    `${SELECT_CITA}
      WHERE c.estado = 'confirmada' AND NOT c.recordatorio_enviado
        AND c.inicio > now() AND c.inicio <= now() + interval '24 hours'
        AND c.creada < c.inicio - interval '24 hours'`
  );
  for (const c of rows) {
    await query('UPDATE citas SET recordatorio_enviado = true WHERE id = $1', [c.id]);
    await notificar('recordatorio', c);
  }
  return rows.length;
}
