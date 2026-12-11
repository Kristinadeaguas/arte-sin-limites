import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Aviso } from '../../components/Bits.jsx';
import { diaNombre } from '../../util.js';

const ORDEN = [1, 2, 3, 4, 5, 6, 0]; // lunes a domingo

export default function Horarios() {
  const [barberos, setBarberos] = useState([]);
  const [filas, setFilas] = useState([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api.admin.horarios().then((d) => { setBarberos(d.barberos); setFilas(d.horarios); }).catch((e) => setError(e.message));
  }, []);

  const get = (b, dia) => filas.find((h) => h.barbero_id === b && h.dia === dia);
  const cambia = (b, dia, p) => { setOk(false); setFilas((fs) => fs.map((h) => (h.barbero_id === b && h.dia === dia ? { ...h, ...p } : h))); };

  async function guardar() {
    setError(''); setOk(false); setGuardando(true);
    try { await api.admin.guardarHorarios(filas); setOk(true); } catch (e) { setError(e.message); } finally { setGuardando(false); }
  }

  return (
    <div className="pagina">
      <header className="pag-cab">
        <div>
          <h1>Horarios que se adaptan al equipo</h1>
          <p className="suave">Define la jornada, la pausa y el descanso de cada barbero. Los clientes solo verán horas libres dentro de estos horarios.</p>
        </div>
        <button className="btn auto" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar horarios'}</button>
      </header>
      {ok && <Aviso tipo="ok">Horarios guardados. Ya se aplican a las nuevas reservas.</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      <div className="tabla-scroll">
        <table className="tabla-h">
          <thead>
            <tr><th>Día</th>{barberos.map((b) => <th key={b.id}>{b.nombre}</th>)}</tr>
          </thead>
          <tbody>
            {ORDEN.map((dia) => (
              <tr key={dia}>
                <th scope="row">{diaNombre(dia)}</th>
                {barberos.map((b) => {
                  const h = get(b.id, dia);
                  if (!h) return <td key={b.id} />;
                  return (
                    <td key={b.id} className={h.activo ? '' : 'inactivo'}>
                      <label className="interruptor">
                        <input type="checkbox" checked={h.activo} onChange={(e) => cambia(b.id, dia, { activo: e.target.checked })} />
                        <span>{h.activo ? 'Trabaja' : 'Descanso'}</span>
                      </label>
                      {h.activo && (
                        <div className="horas">
                          <label>Abre<input type="time" value={h.abre} onChange={(e) => cambia(b.id, dia, { abre: e.target.value })} /></label>
                          <label>Cierra<input type="time" value={h.cierra} onChange={(e) => cambia(b.id, dia, { cierra: e.target.value })} /></label>
                          <label>Pausa desde<input type="time" value={h.pausa_ini || ''} onChange={(e) => cambia(b.id, dia, { pausa_ini: e.target.value })} /></label>
                          <label>Hasta<input type="time" value={h.pausa_fin || ''} onChange={(e) => cambia(b.id, dia, { pausa_fin: e.target.value })} /></label>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="nota izq">Un día en que ningún barbero trabaja se muestra a los clientes como «cerrado»; si solo descansa uno, como «descanso rotativo».</p>
    </div>
  );
}
