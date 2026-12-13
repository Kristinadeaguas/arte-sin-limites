import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { query } from './db.js';
import { getDias, getDisponibilidad } from './availability.js';
import { SELECT_CITA, cancelarPorCodigo, crearCita, editarCita } from './citas.js';
import { estadisticasSemana } from './stats.js';
import { whatsappReal, proveedorWhatsapp } from './whatsapp.js';
import { HttpError, hoyBogota, recorta, validaFecha, validaHora } from './util.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-cambia-esto';
const ADMIN_USER = process.env.ADMIN_USER || 'carlos';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'barberia2026';

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const igual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

// Límite simple de intentos de inicio de sesión (por IP, en memoria).
const intentos = new Map();
function limitaLogin(req, _res, next) {
  const ip = req.ip, ahora = Date.now();
  const lista = (intentos.get(ip) || []).filter((t) => ahora - t < 15 * 60000);
  if (lista.length >= 10) throw new HttpError(429, 'Demasiados intentos. Espera unos minutos.');
  lista.push(ahora);
  intentos.set(ip, lista);
  next();
}

function exigeAdmin(req, _res, next) {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '');
  try {
    jwt.verify(t, JWT_SECRET);
    next();
  } catch {
    throw new HttpError(401, 'Tu sesión expiró. Inicia sesión de nuevo.');
  }
}

export const api = Router();

api.get('/health', wrap(async (_req, res) => {
  await query('SELECT 1');
  res.json({ ok: true, whatsapp: proveedorWhatsapp });
}));

// ---------- Público ----------
api.get('/config', (_req, res) => res.json({ whatsappSimulado: !whatsappReal, hoy: hoyBogota() }));

api.get('/servicios', wrap(async (_req, res) => {
  const { rows } = await query('SELECT id, nombre, duracion_min, precio FROM servicios WHERE activo ORDER BY id');
  res.json(rows);
}));

api.get('/barberos', wrap(async (_req, res) => {
  const { rows } = await query('SELECT id, nombre, especialidad FROM barberos WHERE activo ORDER BY id');
  res.json(rows);
}));

api.get('/dias', wrap(async (req, res) => {
  const { barbero_id, desde } = req.query;
  if (!validaFecha(desde)) throw new HttpError(400, 'Fecha no válida.');
  res.json(await getDias({ barbero_id, desde, n: Math.min(Number(req.query.n) || 7, 14) }));
}));

api.get('/disponibilidad', wrap(async (req, res) => {
  const { barbero_id, servicio_id, fecha } = req.query;
  if (!validaFecha(fecha)) throw new HttpError(400, 'Fecha no válida.');
  res.json(await getDisponibilidad({ barbero_id, servicio_id, fecha }));
}));

api.post('/citas', wrap(async (req, res) => {
  const { cita, mensaje } = await crearCita(req.body, 'web');
  res.status(201).json({ cita: publica(cita), mensaje: { cuerpo: mensaje.cuerpo, estado: mensaje.estado } });
}));

api.get('/citas/:codigo', wrap(async (req, res) => {
  const { rows } = await query(`${SELECT_CITA} WHERE c.codigo = $1`, [req.params.codigo]);
  if (!rows[0]) throw new HttpError(404, 'No encontramos esa cita.');
  res.json(publica(rows[0]));
}));

api.post('/citas/:codigo/cancelar', wrap(async (req, res) => {
  res.json(publica(await cancelarPorCodigo(req.params.codigo)));
}));

// Lo que ve el cliente: nunca el teléfono completo.
function publica(c) {
  return {
    codigo: c.codigo, estado: c.estado, fecha: c.fecha, hora: c.hora,
    barbero: c.barbero, servicio: c.servicio, duracion_min: c.duracion_min, precio: c.precio,
    cliente_nombre: c.cliente_nombre, whatsapp: c.whatsapp.replace(/^(\+57)\d{6}(\d{4})$/, '$1 ••• •• $2'),
  };
}

// ---------- Administración ----------
api.post('/admin/login', limitaLogin, wrap(async (req, res) => {
  const { usuario, clave } = req.body || {};
  if (!igual(usuario ?? '', ADMIN_USER) || !igual(clave ?? '', ADMIN_PASSWORD))
    throw new HttpError(401, 'Usuario o contraseña incorrectos.');
  res.json({ token: jwt.sign({ rol: 'admin' }, JWT_SECRET, { expiresIn: '12h' }), usuario: ADMIN_USER });
}));

const admin = Router();
api.use('/admin', exigeAdmin, admin);

admin.get('/citas', wrap(async (req, res) => {
  const { desde, hasta } = req.query;
  if (!validaFecha(desde) || !validaFecha(hasta)) throw new HttpError(400, 'Rango de fechas no válido.');
  const { rows } = await query(
    `${SELECT_CITA}
      WHERE (c.inicio AT TIME ZONE 'America/Bogota')::date BETWEEN $1::date AND $2::date
      ORDER BY c.inicio`,
    [desde, hasta]
  );
  res.json(rows);
}));

admin.post('/citas', wrap(async (req, res) => {
  const { cita, mensaje } = await crearCita(req.body, 'manual');
  res.status(201).json({ cita, mensaje: { cuerpo: mensaje.cuerpo, estado: mensaje.estado } });
}));

admin.patch('/citas/:id', wrap(async (req, res) => {
  res.json(await editarCita(Number(req.params.id), req.body || {}));
}));

admin.get('/disponibilidad', wrap(async (req, res) => {
  const { barbero_id, servicio_id, fecha, excluir } = req.query;
  if (!validaFecha(fecha)) throw new HttpError(400, 'Fecha no válida.');
  res.json(await getDisponibilidad({ barbero_id, servicio_id, fecha, excluirCita: excluir ? Number(excluir) : null }));
}));

admin.get('/horarios', wrap(async (_req, res) => {
  const { rows: barberos } = await query('SELECT id, nombre, especialidad FROM barberos WHERE activo ORDER BY id');
  const { rows } = await query('SELECT * FROM horarios ORDER BY barbero_id, dia');
  res.json({
    barberos,
    horarios: rows.map((h) => ({
      barbero_id: h.barbero_id, dia: h.dia, activo: h.activo,
      abre: recorta(h.abre), cierra: recorta(h.cierra), pausa_ini: recorta(h.pausa_ini), pausa_fin: recorta(h.pausa_fin),
    })),
  });
}));

admin.put('/horarios', wrap(async (req, res) => {
  const lista = req.body?.horarios;
  if (!Array.isArray(lista) || lista.length === 0) throw new HttpError(400, 'No llegaron horarios.');
  for (const h of lista) {
    if (!Number.isInteger(h.barbero_id) || !Number.isInteger(h.dia) || h.dia < 0 || h.dia > 6)
      throw new HttpError(400, 'Horario no válido.');
    if (!validaHora(h.abre) || !validaHora(h.cierra) || h.abre >= h.cierra)
      throw new HttpError(400, 'La hora de apertura debe ser anterior a la de cierre.');
    const conPausa = h.pausa_ini || h.pausa_fin;
    if (conPausa && (!validaHora(h.pausa_ini) || !validaHora(h.pausa_fin) || h.pausa_ini >= h.pausa_fin))
      throw new HttpError(400, 'La pausa no es válida.');
  }
  for (const h of lista) {
    await query(
      `INSERT INTO horarios (barbero_id, dia, activo, abre, cierra, pausa_ini, pausa_fin)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (barbero_id, dia) DO UPDATE SET activo=EXCLUDED.activo, abre=EXCLUDED.abre,
         cierra=EXCLUDED.cierra, pausa_ini=EXCLUDED.pausa_ini, pausa_fin=EXCLUDED.pausa_fin`,
      [h.barbero_id, h.dia, Boolean(h.activo), h.abre, h.cierra, h.pausa_ini || null, h.pausa_fin || null]
    );
  }
  res.json({ ok: true });
}));

admin.get('/estadisticas', wrap(async (req, res) => {
  const fecha = req.query.fecha || hoyBogota();
  if (!validaFecha(fecha)) throw new HttpError(400, 'Fecha no válida.');
  res.json(await estadisticasSemana(fecha));
}));

// ---------- Errores ----------
api.use((_req, _res, next) => next(new HttpError(404, 'Ruta no encontrada.')));
// eslint-disable-next-line no-unused-vars
api.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Datos mal formados.' });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Error interno. Intenta de nuevo.' });
});
