// Pruebas de integración. Requieren el servidor corriendo (npm run dev) sobre una base de prueba:
//   TEST_URL=http://localhost:3100 npm test
import test from 'node:test';
import assert from 'node:assert/strict';

const URL_BASE = process.env.TEST_URL || 'http://localhost:3100';
const api = async (ruta, opts = {}) => {
  const r = await fetch(URL_BASE + '/api' + ruta, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

// Próximo miércoles a partir de dentro de 3 días (ambos barberos trabajan).
function miercolesProximo() {
  const d = new Date(Date.now() + 3 * 86400000);
  while (new Date(d.getTime() - 5 * 3600000).getUTCDay() !== 3) d.setTime(d.getTime() + 86400000);
  return new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 10);
}
const fecha = miercolesProximo();
const dato = (n, extra = {}) => ({
  barbero_id: 1, servicio_id: 1, fecha, hora: '10:00',
  nombre: `Cliente Prueba ${n}`, whatsapp: `30000000${String(n).padStart(2, '0')}`, autoriza: true, ...extra,
});

test('no ofrece horas de pausa y marca descansos y domingos', async () => {
  const { body } = await api(`/disponibilidad?barbero_id=1&servicio_id=1&fecha=${fecha}`);
  assert.equal(body.estado, 'abierto');
  const horas = body.slots.map((s) => s.hora);
  assert.ok(horas.includes('12:30'));
  assert.ok(!horas.includes('13:00') && !horas.includes('13:30'));
  assert.ok(horas.includes('14:00'));
  const dias = await api(`/dias?barbero_id=1&desde=${fecha}&n=7`);
  assert.ok(dias.body.some((d) => d.estado === 'descanso')); // jueves de Andrés
  assert.ok(dias.body.some((d) => d.estado === 'cerrado')); // domingo
});

test('10 reservas simultáneas del mismo horario: solo una gana', async () => {
  const res = await Promise.all(Array.from({ length: 10 }, (_, i) => api('/citas', { method: 'POST', body: dato(i + 1) })));
  const ok = res.filter((r) => r.status === 201);
  const choque = res.filter((r) => r.status === 409);
  assert.equal(ok.length, 1);
  assert.equal(choque.length, 9);
});

test('un servicio largo no puede pisar una cita vecina', async () => {
  // 10:00–10:30 ya está ocupado. Un "Diseño" (45 min) a las 9:30 terminaría 10:15: debe rechazarse.
  const r = await api('/citas', { method: 'POST', body: dato(20, { servicio_id: 2, hora: '09:30' }) });
  assert.equal(r.status, 409);
  const libre = await api('/citas', { method: 'POST', body: dato(21, { servicio_id: 2, hora: '09:00' }) });
  assert.equal(libre.status, 201); // 9:00–9:45 no toca la de 10:00
});

test('valida datos del cliente y la autorización', async () => {
  assert.equal((await api('/citas', { method: 'POST', body: dato(30, { whatsapp: '12345' }) })).status, 400);
  assert.equal((await api('/citas', { method: 'POST', body: dato(31, { autoriza: false, hora: '11:00' }) })).status, 400);
  assert.equal((await api('/citas', { method: 'POST', body: dato(32, { hora: '13:00' }) })).status, 409); // pausa
});

test('el cliente cancela con su código y el horario se libera', async () => {
  const c = await api('/citas', { method: 'POST', body: dato(40, { hora: '16:00' }) });
  assert.equal(c.status, 201);
  assert.match(c.body.mensaje.cuerpo, /confirmada/);
  const antes = await api(`/disponibilidad?barbero_id=1&servicio_id=1&fecha=${fecha}`);
  assert.equal(antes.body.slots.find((s) => s.hora === '16:00').estado, 'ocupado');
  const x = await api(`/citas/${c.body.cita.codigo}/cancelar`, { method: 'POST' });
  assert.equal(x.body.estado, 'cancelada');
  const despues = await api(`/disponibilidad?barbero_id=1&servicio_id=1&fecha=${fecha}`);
  assert.equal(despues.body.slots.find((s) => s.hora === '16:00').estado, 'libre');
});

test('el panel admin exige sesión, edita y evita cruces al mover', async () => {
  assert.equal((await api(`/admin/citas?desde=${fecha}&hasta=${fecha}`)).status, 401);
  assert.equal((await api('/admin/login', { method: 'POST', body: { usuario: 'carlos', clave: 'mal' } })).status, 401);
  const login = await api('/admin/login', { method: 'POST', body: { usuario: 'carlos', clave: process.env.ADMIN_PASSWORD || 'barberia2026' } });
  const h = { Authorization: `Bearer ${login.body.token}` };
  const lista = await api(`/admin/citas?desde=${fecha}&hasta=${fecha}`, { headers: h });
  assert.ok(lista.body.length >= 2);
  const de10 = lista.body.find((c) => c.hora === '10:00');
  const de9 = lista.body.find((c) => c.hora === '09:00');
  const choque = await api(`/admin/citas/${de9.id}`, { method: 'PATCH', headers: h, body: { hora: '10:00' } });
  assert.equal(choque.status, 409);
  const mover = await api(`/admin/citas/${de10.id}`, { method: 'PATCH', headers: h, body: { hora: '11:00' } });
  assert.equal(mover.status, 200);
  assert.equal(mover.body.cita.hora, '11:00');
  const manual = await api('/admin/citas', { method: 'POST', headers: h, body: dato(50, { hora: '10:00' }) });
  assert.equal(manual.status, 201);
  const st = await api(`/admin/estadisticas?fecha=${fecha}`, { headers: h });
  assert.ok(st.body.total >= 3);
});
