const KEY = 'asl_token';
export const getToken = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const setToken = (t) => { try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch { /* sin almacenamiento */ } };

async function req(ruta, { method = 'GET', body, auth = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;
  let r;
  try {
    r = await fetch('/api' + ruta, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && auth) { setToken(null); window.location.href = '/admin/login'; }
    throw Object.assign(new Error(data.error || 'Algo salió mal. Intenta de nuevo.'), { status: r.status });
  }
  return data;
}

const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '')).toString();

let configP;
export const api = {
  config: () => (configP ??= req('/config')),
  servicios: () => req('/servicios'),
  barberos: () => req('/barberos'),
  dias: (p) => req('/dias?' + qs(p)),
  disponibilidad: (p) => req('/disponibilidad?' + qs(p)),
  crearCita: (b) => req('/citas', { method: 'POST', body: b }),
  cita: (codigo) => req(`/citas/${codigo}`),
  cancelarCita: (codigo) => req(`/citas/${codigo}/cancelar`, { method: 'POST' }),
  login: (b) => req('/admin/login', { method: 'POST', body: b }),
  admin: {
    citas: (p) => req('/admin/citas?' + qs(p), { auth: true }),
    crear: (b) => req('/admin/citas', { method: 'POST', body: b, auth: true }),
    editar: (id, b) => req(`/admin/citas/${id}`, { method: 'PATCH', body: b, auth: true }),
    disponibilidad: (p) => req('/admin/disponibilidad?' + qs(p), { auth: true }),
    horarios: () => req('/admin/horarios', { auth: true }),
    guardarHorarios: (horarios) => req('/admin/horarios', { method: 'PUT', body: { horarios }, auth: true }),
    estadisticas: (fecha) => req('/admin/estadisticas?' + qs({ fecha }), { auth: true }),
  },
};
