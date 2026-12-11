import { query } from './db.js';
import { lunesDe, sumaDias } from './util.js';

const FRANJAS = [
  { label: '9–11 a. m.', desde: 9, hasta: 11 },
  { label: '11 a. m.–1 p. m.', desde: 11, hasta: 13 },
  { label: '2–4 p. m.', desde: 14, hasta: 16 },
  { label: '4–7 p. m.', desde: 16, hasta: 19 },
];

const h12 = (h) => (h === 12 ? '12 m.' : h < 12 ? `${h} a. m.` : `${h - 12} p. m.`);

/** Resumen de la semana (lunes a domingo) que contiene `fecha`. */
export async function estadisticasSemana(fecha) {
  const desde = lunesDe(fecha);
  const hasta = sumaDias(desde, 6);
  const { rows } = await query(
    `SELECT to_char(c.inicio AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD') AS fecha,
            extract(hour FROM c.inicio AT TIME ZONE 'America/Bogota')::int AS h,
            b.nombre AS barbero, c.estado
       FROM citas c JOIN barberos b ON b.id = c.barbero_id
      WHERE (c.inicio AT TIME ZONE 'America/Bogota')::date BETWEEN $1::date AND $2::date`,
    [desde, hasta]
  );
  const activas = rows.filter((r) => r.estado !== 'cancelada');

  const porDia = Array.from({ length: 7 }, (_, i) => {
    const f = sumaDias(desde, i);
    return { fecha: f, total: activas.filter((r) => r.fecha === f).length };
  });
  const franjas = FRANJAS.map((f) => ({
    label: f.label,
    total: activas.filter((r) => r.h >= f.desde && r.h < f.hasta).length,
  }));
  const conteo = {};
  for (const r of activas) conteo[r.barbero] = (conteo[r.barbero] || 0) + 1;
  const porBarbero = Object.entries(conteo).map(([nombre, total]) => ({ nombre, total })).sort((a, b) => b.total - a.total);

  // Hora pico: la ventana de 2 horas con más citas.
  let pico = null;
  for (let h = 9; h <= 17; h++) {
    const total = activas.filter((r) => r.h >= h && r.h < h + 2).length;
    if (total > 0 && (!pico || total > pico.total)) pico = { label: `${h12(h)}–${h12(h + 2)}`, total };
  }

  return {
    desde, hasta,
    total: activas.length,
    canceladas: rows.length - activas.length,
    porDia, franjas, porBarbero,
    horaPico: pico?.label ?? null,
    barberoTop: porBarbero[0]?.nombre ?? null,
  };
}
