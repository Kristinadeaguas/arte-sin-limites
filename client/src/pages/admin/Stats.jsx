import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Aviso } from '../../components/Bits.jsx';
import { diaCorto, diaNumero, fechaLarga, sumaDias } from '../../util.js';

function Barras({ datos, etiqueta, valor }) {
  const max = Math.max(1, ...datos.map(valor));
  return (
    <ul className="barras-h">
      {datos.map((d) => (
        <li key={etiqueta(d)}>
          <span>{etiqueta(d)}</span>
          <div><i style={{ width: `${(valor(d) / max) * 100}%` }} /></div>
          <b>{valor(d)}</b>
        </li>
      ))}
    </ul>
  );
}

export default function Stats() {
  const [fecha, setFecha] = useState(null);
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api.config().then((c) => setFecha(c.hoy)).catch((e) => setError(e.message)); }, []);
  useEffect(() => {
    if (!fecha) return;
    api.admin.estadisticas(fecha).then(setD).catch((e) => setError(e.message));
  }, [fecha]);

  if (error) return <div className="pagina"><Aviso tipo="error">{error}</Aviso></div>;
  if (!d) return <div className="pagina"><p className="suave">Cargando…</p></div>;
  const max = Math.max(1, ...d.porDia.map((x) => x.total));

  return (
    <div className="pagina">
      <header className="pag-cab">
        <div>
          <h1>Lo esencial de tu semana</h1>
          <p className="suave">{fechaLarga(d.desde)} – {fechaLarga(d.hasta)}</p>
        </div>
        <div className="nav-fecha">
          <button className="icono" aria-label="Semana anterior" onClick={() => setFecha(sumaDias(d.desde, -7))}>‹</button>
          <button className="btn sec auto peq" onClick={() => api.config().then((c) => setFecha(c.hoy))}>Esta semana</button>
          <button className="icono" aria-label="Semana siguiente" onClick={() => setFecha(sumaDias(d.desde, 7))}>›</button>
        </div>
      </header>

      <div className="kpis">
        <div className="kpi"><small>Citas de la semana</small><b>{d.total}</b><span>{d.canceladas ? `${d.canceladas} cancelada${d.canceladas > 1 ? 's' : ''} aparte` : 'Sin cancelaciones'}</span></div>
        <div className="kpi"><small>Hora pico</small><b>{d.horaPico ?? '—'}</b><span>Franja de 2 horas con más citas</span></div>
        <div className="kpi"><small>Barbero más solicitado</small><b>{d.barberoTop ? d.barberoTop.split(' ')[0] : '—'}</b><span>{d.porBarbero[0] ? `${d.porBarbero[0].total} citas` : 'Aún sin citas'}</span></div>
      </div>

      <section className="panel">
        <h2>Citas por día</h2>
        <div className="barras-v">
          {d.porDia.map((x) => (
            <div key={x.fecha}>
              <b>{x.total}</b>
              <i style={{ height: `${(x.total / max) * 100}%` }} className={x.total === Math.max(...d.porDia.map((y) => y.total)) && x.total > 0 ? 'pico' : ''} />
              <small>{diaCorto(x.fecha)} {diaNumero(x.fecha)}</small>
            </div>
          ))}
        </div>
      </section>

      <div className="dos-paneles">
        <section className="panel"><h2>¿Cuándo hay más?</h2><Barras datos={d.franjas} etiqueta={(x) => x.label} valor={(x) => x.total} /></section>
        <section className="panel"><h2>Barbero más solicitado</h2>
          {d.porBarbero.length ? <Barras datos={d.porBarbero} etiqueta={(x) => x.nombre} valor={(x) => x.total} /> : <p className="suave">Aún no hay citas esta semana.</p>}
        </section>
      </div>
    </div>
  );
}
