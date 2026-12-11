import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Aviso } from '../../components/Bits.jsx';
import { fechaCompleta, formatoWhatsapp, horaLarga, pesos } from '../../util.js';

function Modal({ titulo, sub, onClose, children }) {
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onClose]);
  return (
    <div className="velo" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo}>
        <header><div><h2>{titulo}</h2>{sub && <small>{sub}</small>}</div><button className="icono" aria-label="Cerrar" onClick={onClose}>✕</button></header>
        {children}
      </div>
    </div>
  );
}

/** Campo hora con solo las horas libres del barbero ese día (incluye la actual al editar). */
function useHoras({ barbero_id, servicio_id, fecha, excluir, actual }) {
  const [info, setInfo] = useState({ horas: [], estado: 'cargando' });
  useEffect(() => {
    if (!barbero_id || !servicio_id || !fecha) return;
    let vigente = true;
    setInfo((i) => ({ ...i, estado: 'cargando' }));
    api.admin.disponibilidad({ barbero_id, servicio_id, fecha, excluir })
      .then((d) => {
        if (!vigente) return;
        const horas = d.slots.filter((s) => s.estado === 'libre').map((s) => s.hora);
        if (actual && !horas.includes(actual)) horas.push(actual);
        setInfo({ horas: horas.sort(), estado: d.estado });
      })
      .catch(() => vigente && setInfo({ horas: [], estado: 'error' }));
    return () => { vigente = false; };
  }, [barbero_id, servicio_id, fecha, excluir, actual]);
  return info;
}

const textoEstado = { descanso: 'Ese día el barbero descansa.', cerrado: 'Ese día la barbería está cerrada.', pasado: 'Esa fecha ya pasó.', error: 'No se pudo consultar la agenda.' };

function Campos({ f, set, barberos, servicios, excluir, actual }) {
  const { horas, estado } = useHoras({ barbero_id: f.barbero_id, servicio_id: f.servicio_id, fecha: f.fecha, excluir, actual });
  useEffect(() => { if (estado === 'abierto' && horas.length && !horas.includes(f.hora)) set({ hora: horas[0] }); }, [horas, estado]); // eslint-disable-line
  return (
    <>
      <div className="dos">
        <label className="campo">Nombre completo<input value={f.nombre} onChange={(e) => set({ nombre: e.target.value })} maxLength={80} required /></label>
        <label className="campo">WhatsApp (+57)<input value={f.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} inputMode="tel" placeholder="300 555 0182" required /></label>
      </div>
      <div className="dos">
        <label className="campo">Servicio
          <select value={f.servicio_id} onChange={(e) => set({ servicio_id: Number(e.target.value) })}>
            {servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre} · {s.duracion_min} min · {pesos(s.precio)}</option>)}
          </select>
        </label>
        <label className="campo">Barbero
          <select value={f.barbero_id} onChange={(e) => set({ barbero_id: Number(e.target.value) })}>
            {barberos.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
          </select>
        </label>
      </div>
      <div className="dos">
        <label className="campo">Fecha<input type="date" value={f.fecha} onChange={(e) => set({ fecha: e.target.value })} required /></label>
        <label className="campo">Hora
          <select value={f.hora} onChange={(e) => set({ hora: e.target.value })} disabled={estado !== 'abierto'}>
            {horas.map((h) => <option key={h} value={h}>{horaLarga(h)}</option>)}
            {horas.length === 0 && <option value="">—</option>}
          </select>
        </label>
      </div>
      {estado === 'abierto' && f.hora && <Aviso tipo="ok" titulo="Disponibilidad confirmada">{fechaCompleta(f.fecha)} · {horaLarga(f.hora)} libre.</Aviso>}
      {estado === 'abierto' && horas.length === 0 && <Aviso tipo="error">No quedan horas libres ese día para este servicio.</Aviso>}
      {textoEstado[estado] && <Aviso tipo="error">{textoEstado[estado]}</Aviso>}
    </>
  );
}

export function ModalManual({ fecha, barberos, servicios, onClose, onHecho }) {
  const [f, setF] = useState({ nombre: '', whatsapp: '', servicio_id: servicios[0]?.id, barbero_id: barberos[0]?.id, fecha, hora: '' });
  const [autoriza, setAutoriza] = useState(false);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const sv = servicios.find((s) => s.id === f.servicio_id);

  async function guardar(e) {
    e.preventDefault();
    setError(''); setTrabajando(true);
    try { await api.admin.crear({ ...f, autoriza }); onHecho(); } catch (err) { setError(err.message); } finally { setTrabajando(false); }
  }
  return (
    <Modal titulo="Agendar manualmente" sub="Para quien llega al local o llama por teléfono." onClose={onClose}>
      <form onSubmit={guardar}>
        <Campos f={f} set={set} barberos={barberos} servicios={servicios} />
        <label className="check">
          <input type="checkbox" checked={autoriza} onChange={(e) => setAutoriza(e.target.checked)} />
          <span>El cliente autorizó el tratamiento de sus datos y recibir mensajes por WhatsApp (Ley 1581 de 2012).</span>
        </label>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <footer>
          <b>Total: {sv ? pesos(sv.precio) : ''}</b>
          <span>
            <button type="button" className="btn sec" onClick={onClose}>Cancelar</button>
            <button className="btn" disabled={trabajando || !autoriza || !f.hora}>{trabajando ? 'Guardando…' : 'Guardar cita confirmada'}</button>
          </span>
        </footer>
      </form>
    </Modal>
  );
}

export function ModalDetalle({ cita, barberos, servicios, onClose, onHecho }) {
  const [f, setF] = useState({
    nombre: cita.cliente_nombre, whatsapp: formatoWhatsapp(cita.whatsapp), servicio_id: cita.servicio_id, barbero_id: cita.barbero_id, fecha: cita.fecha, hora: cita.hora,
  });
  const [estado, setEstado] = useState(cita.estado);
  const [avisar, setAvisar] = useState(true);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const set = (p) => setF((x) => ({ ...x, ...p }));

  async function guardar(nuevoEstado = estado) {
    setError(''); setTrabajando(true);
    try { await api.admin.editar(cita.id, { ...f, estado: nuevoEstado, notificar: avisar }); onHecho(); } catch (err) { setError(err.message); } finally { setTrabajando(false); }
  }
  const cancelar = () => window.confirm('¿Cancelar esta cita? El horario quedará libre.') && guardar('cancelada');
  const bloqueada = cita.estado === 'cancelada';

  return (
    <Modal titulo="Detalle de la cita" sub={`${fechaCompleta(cita.fecha)} · ${horaLarga(cita.hora)} · ${cita.origen === 'manual' ? 'agendada por el local' : 'agendada por la web'}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); guardar(); }}>
        <fieldset disabled={bloqueada} className="sin-borde">
          <Campos f={f} set={set} barberos={barberos} servicios={servicios} excluir={cita.id} actual={cita.hora} />
        </fieldset>
        <div className="campo">Estado de la cita
          <div className="segmentado" role="group">
            {[['confirmada', 'Confirmada'], ['atendida', 'Atendida'], ['cancelada', 'Cancelada']].map(([v, t]) => (
              <button type="button" key={v} className={estado === v ? 'on' : ''} onClick={() => setEstado(v)}>{t}</button>
            ))}
          </div>
        </div>
        <label className="check"><input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} /><span>Avisar al cliente por WhatsApp si cambio la hora o cancelo.</span></label>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <footer>
          {!bloqueada ? <button type="button" className="btn peligro" disabled={trabajando} onClick={cancelar}>Cancelar cita</button> : <span />}
          <span>
            <button type="button" className="btn sec" onClick={onClose}>Cerrar</button>
            <button className="btn" disabled={trabajando}>{trabajando ? 'Guardando…' : 'Guardar cambios'}</button>
          </span>
        </footer>
      </form>
    </Modal>
  );
}
