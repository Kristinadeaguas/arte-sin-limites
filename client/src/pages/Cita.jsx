import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Aviso, Marca } from '../components/Bits.jsx';
import { fechaCompleta, horaLarga, pesos } from '../util.js';

export default function Cita() {
  const { codigo } = useParams();
  const [cita, setCita] = useState(null);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => { api.cita(codigo).then(setCita).catch((e) => setError(e.message)); }, [codigo]);

  async function cancelar() {
    if (!window.confirm('¿Seguro que quieres cancelar esta cita?')) return;
    setTrabajando(true); setError('');
    try { setCita(await api.cancelarCita(codigo)); } catch (e) { setError(e.message); } finally { setTrabajando(false); }
  }

  return (
    <div className="movil">
      <header className="barra"><Marca /></header>
      <main className="pad centro">
        {!cita && !error && <p className="suave">Buscando tu cita…</p>}
        {cita && (
          <>
            <div className={`sello ${cita.estado === 'cancelada' ? 'rojo' : ''}`}>{cita.estado === 'cancelada' ? '✕' : '✓'}</div>
            <span className={cita.estado === 'cancelada' ? 'chip-no' : 'chip-ok'}>
              {{ confirmada: 'Cita confirmada', cancelada: 'Cita cancelada', atendida: 'Cita atendida' }[cita.estado]}
            </span>
            <h1 className="tit">{cita.estado === 'cancelada' ? 'La cita fue cancelada' : `Hola, ${cita.cliente_nombre.split(' ')[0]}`}</h1>
            <div className="resumen izq">
              <div className="fila"><b>{cita.servicio}</b><b>{pesos(cita.precio)}</b></div>
              <p>📅 {fechaCompleta(cita.fecha)}</p>
              <p>🕒 {horaLarga(cita.hora)} · {cita.duracion_min} min</p>
              <p>✂️ {cita.barbero}</p>
            </div>
            {cita.estado === 'confirmada' && (
              <button className="btn peligro" disabled={trabajando} onClick={cancelar}>{trabajando ? 'Cancelando…' : 'Cancelar mi cita'}</button>
            )}
            <Link className="btn sec enlace-btn" to="/reservar">{cita.estado === 'cancelada' ? 'Agendar nueva cita' : 'Agendar otra cita'}</Link>
          </>
        )}
        {error && <Aviso tipo="error">{error}</Aviso>}
      </main>
    </div>
  );
}
