import { query } from './db.js';
import { HttpError, diaSemana, hm, hoyBogota, instante, recorta, sumaDias, toMin } from './util.js';

export const SLOT_MIN = 30; // los horarios se ofrecen cada 30 minutos
export const MAX_DIAS = 60; // hasta cuántos días adelante se puede reservar
const MARGEN_MIN = 15; // no se ofrecen horas que empiezan en menos de 15 minutos

/**
 * Horarios de un barbero para una fecha y un servicio.
 * Cada horario es 'libre' u 'ocupado'. Las horas de pausa y las ya pasadas no se listan.
 * `excluirCita` permite mover una cita sin que choque consigo misma.
 */
export async function getDisponibilidad({ barbero_id, servicio_id, fecha, excluirCita = null }) {
  const { rows: sv } = await query('SELECT * FROM servicios WHERE id = $1 AND activo', [servicio_id]);
  if (!sv[0]) throw new HttpError(404, 'El servicio no existe.');
  const { rows: bb } = await query('SELECT id FROM barberos WHERE id = $1 AND activo', [barbero_id]);
  if (!bb[0]) throw new HttpError(404, 'El barbero no existe.');

  const hoy = hoyBogota();
  if (fecha < hoy) return { fecha, estado: 'pasado', slots: [] };
  if (fecha > sumaDias(hoy, MAX_DIAS)) return { fecha, estado: 'lejano', slots: [] };

  const dia = diaSemana(fecha);
  const { rows: hs } = await query(
    `SELECT h.* FROM horarios h JOIN barberos b ON b.id = h.barbero_id WHERE h.dia = $1 AND b.activo`,
    [dia]
  );
  const mio = hs.find((h) => h.barbero_id === Number(barbero_id));
  if (!mio || !mio.activo) {
    const alguienAbre = hs.some((h) => h.activo);
    return { fecha, estado: alguienAbre ? 'descanso' : 'cerrado', slots: [] };
  }

  const abre = toMin(recorta(mio.abre));
  const cierra = toMin(recorta(mio.cierra));
  const pIni = mio.pausa_ini ? toMin(recorta(mio.pausa_ini)) : null;
  const pFin = mio.pausa_fin ? toMin(recorta(mio.pausa_fin)) : null;
  const dur = sv[0].duracion_min;

  const { rows: cs } = await query(
    `SELECT inicio, fin FROM citas
      WHERE barbero_id = $1 AND estado <> 'cancelada'
        AND inicio < $3 AND fin > $2 AND ($4::int IS NULL OR id <> $4)`,
    [barbero_id, instante(fecha, '00:00'), instante(sumaDias(fecha, 1), '00:00'), excluirCita]
  );

  const limite = Date.now() + MARGEN_MIN * 60000;
  const slots = [];
  for (let m = abre; m + dur <= cierra; m += SLOT_MIN) {
    if (pIni != null && pFin != null && m < pFin && m + dur > pIni) continue; // cae en la pausa
    const inicio = instante(fecha, hm(m));
    if (inicio.getTime() < limite) continue;
    const fin = new Date(inicio.getTime() + dur * 60000);
    const ocupado = cs.some((c) => c.inicio < fin && c.fin > inicio);
    slots.push({ hora: hm(m), estado: ocupado ? 'ocupado' : 'libre' });
  }
  return {
    fecha,
    estado: 'abierto',
    jornada: { abre: recorta(mio.abre), cierra: recorta(mio.cierra) },
    pausa: pIni != null ? { ini: recorta(mio.pausa_ini), fin: recorta(mio.pausa_fin) } : null,
    slots,
  };
}

/** Estado de cada día (abierto, descanso, cerrado) para pintar la tira de fechas. */
export async function getDias({ barbero_id, desde, n = 7 }) {
  const { rows: hs } = await query(
    `SELECT h.* FROM horarios h JOIN barberos b ON b.id = h.barbero_id WHERE b.activo`
  );
  const hoy = hoyBogota();
  const out = [];
  for (let i = 0; i < n; i++) {
    const fecha = sumaDias(desde, i);
    const dia = diaSemana(fecha);
    const delDia = hs.filter((h) => h.dia === dia);
    const mio = delDia.find((h) => h.barbero_id === Number(barbero_id));
    let estado = 'abierto';
    if (fecha < hoy) estado = 'pasado';
    else if (fecha > sumaDias(hoy, MAX_DIAS)) estado = 'lejano';
    else if (!mio || !mio.activo) estado = delDia.some((h) => h.activo) ? 'descanso' : 'cerrado';
    out.push({ fecha, dia, estado });
  }
  return out;
}
