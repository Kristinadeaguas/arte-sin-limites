import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api.js';
import { Aviso } from '../../components/Bits.jsx';
import { diaCorto, diaNombre, diaNumero, diaSemana, fechaCompleta, fechaLarga, formatoWhatsapp, horaLarga, lunesDe, sumaDias } from '../../util.js';
import { ModalDetalle, ModalManual } from './Modales.jsx';

const ETIQUETA = { confirmada: 'Confirmada', cancelada: 'Cancelada', atendida: 'Atendida' };

export default function Agenda() {
  const [hoy, setHoy] = useState(null);
  const [fecha, setFecha] = useState(null);
  const [vista, setVista] = useState('dia');
  const [citas, setCitas] = useState([]);
  const [barberos, setBarberos] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [horarios, setHorarios] = useState([]);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState(null);
  const [manual, setManual] = useState(false);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    Promise.all([api.config(), api.admin.horarios(), api.servicios()]).then(([c, h, s]) => {
      setHoy(c.hoy); setFecha(c.hoy); setBarberos(h.barberos); setHorarios(h.horarios); setServicios(s);
    }).catch((e) => setError(e.message));
  }, []);

  const rango = useMemo(() => {
    if (!fecha) return null;
    return vista === 'dia' ? { desde: fecha, hasta: fecha } : { desde: lunesDe(fecha), hasta: sumaDias(lunesDe(fecha), 6) };
  }, [fecha, vista]);

  const cargar = useCallback(() => {
    if (!rango) return;
    api.admin.citas(rango).then((c) => { setCitas(c); setError(''); }).catch((e) => setError(e.message));
  }, [rango]);
  useEffect(cargar, [cargar]);

  if (!fecha) return <div className="pagina">{error ? <Aviso tipo="error">{error}</Aviso> : <p className="suave">Cargando…</p>}</div>;

  const activas = citas.filter((c) => c.estado !== 'cancelada');
  const canceladas = citas.length - activas.length;
  const resumen = `${activas.length} ${activas.length === 1 ? 'cita activa' : 'citas activas'}` +
    (barberos.length ? ' · ' + barberos.map((b) => `${activas.filter((c) => c.barbero_id === b.id).length} con ${b.nombre.split(' ')[0]}`).join(' y ') : '') +
    (canceladas ? ` · ${canceladas} cancelada${canceladas > 1 ? 's' : ''} fuera del total` : '');

  const mover = (n) => setFecha(sumaDias(fecha, vista === 'dia' ? n : n * 7));
  const hecho = (txt) => { setDetalle(null); setManual(false); setAviso(txt); cargar(); setTimeout(() => setAviso(''), 4000); };

  return (
    <div className="pagina">
      <header className="pag-cab">
        <div>
          <h1>{vista === 'dia' ? (fecha === hoy ? 'La agenda de hoy' : 'La agenda del día') : 'Una semana bien organizada'}</h1>
          <p className="suave">{vista === 'dia' ? fechaCompleta(fecha) : `${fechaLarga(rango.desde)} – ${fechaLarga(rango.hasta)}`}</p>
          <p className="resumen-linea">{resumen}</p>
        </div>
        <button className="btn auto" onClick={() => setManual(true)}>Agendar manualmente</button>
      </header>

      <div className="barra-ctrl">
        <div className="nav-fecha">
          <button className="icono" aria-label="Anterior" onClick={() => mover(-1)}>‹</button>
          <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} aria-label="Fecha" />
          <button className="icono" aria-label="Siguiente" onClick={() => mover(1)}>›</button>
          <button className="btn sec auto peq" onClick={() => setFecha(hoy)}>Hoy</button>
        </div>
        <div className="segmentado">
          <button className={vista === 'dia' ? 'on' : ''} onClick={() => setVista('dia')}>Día</button>
          <button className={vista === 'semana' ? 'on' : ''} onClick={() => setVista('semana')}>Semana</button>
        </div>
      </div>

      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      {vista === 'dia' ? (
        <div className="columnas">
          {barberos.map((b) => {
            const h = horarios.find((x) => x.barbero_id === b.id && x.dia === diaSemana(fecha));
            const delBarbero = citas.filter((c) => c.barbero_id === b.id);
            return (
              <section key={b.id} className="col-barbero">
                <h2>{b.nombre}<small>{b.especialidad}</small></h2>
                {h && !h.activo && <p className="descanso">{diaSemana(fecha) === 0 || horarios.filter((x) => x.dia === diaSemana(fecha)).every((x) => !x.activo) ? 'Barbería cerrada' : 'Día de descanso'}</p>}
                {h?.activo && h.pausa_ini && <p className="pausa">Pausa · {horaLarga(h.pausa_ini)} – {horaLarga(h.pausa_fin)}</p>}
                {delBarbero.length === 0 && h?.activo && <p className="vacio">Sin citas este día. <button className="enlace" onClick={() => setManual(true)}>Agendar manualmente</button></p>}
                <ul>
                  {delBarbero.map((c) => <FilaCita key={c.id} c={c} onVer={() => setDetalle(c)} />)}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="semana-adm">
          {Array.from({ length: 7 }, (_, i) => sumaDias(rango.desde, i)).map((f) => {
            const delDia = citas.filter((c) => c.fecha === f);
            const act = delDia.filter((c) => c.estado !== 'cancelada');
            return (
              <div key={f} className={`dia-fila ${f === hoy ? 'hoy' : ''}`}>
                <button className="dia-eti" onClick={() => { setFecha(f); setVista('dia'); }}>
                  <small>{diaCorto(f)}</small><b>{diaNumero(f)}</b><span>{act.length} citas</span>
                </button>
                <div className="chips-dia">
                  {delDia.length === 0 && <span className="vacio">{diaSemana(f) === 0 ? 'Cerrado' : 'Sin citas'}</span>}
                  {delDia.map((c) => (
                    <button key={c.id} className={`chip-cita ${c.estado}`} onClick={() => setDetalle(c)} title={`${c.servicio} con ${c.barbero}`}>
                      <b>{c.hora}</b> {c.cliente_nombre.split(' ')[0]} <small>· {c.barbero.split(' ')[0]}</small>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {manual && <ModalManual fecha={fecha < hoy ? hoy : fecha} barberos={barberos} servicios={servicios} onClose={() => setManual(false)} onHecho={() => hecho('Cita agendada y confirmada al cliente.')} />}
      {detalle && <ModalDetalle cita={detalle} barberos={barberos} servicios={servicios} onClose={() => setDetalle(null)} onHecho={() => hecho('Cambios guardados.')} />}
    </div>
  );
}

function FilaCita({ c, onVer }) {
  return (
    <li className={`cita ${c.estado}`}>
      <time>{horaLarga(c.hora)}</time>
      <div className="cita-cuerpo">
        <b>{c.cliente_nombre}</b>
        <small>{c.servicio} · {c.duracion_min} min · {formatoWhatsapp(c.whatsapp)}</small>
        <span className={`estado ${c.estado}`}>{ETIQUETA[c.estado]}{c.origen === 'manual' ? ' · local' : ''}</span>
      </div>
      <div className="acciones">
        <button className="enlace" onClick={onVer}>Ver</button>
        {c.estado === 'confirmada' && <><span>·</span><button className="enlace" onClick={onVer}>Modificar</button><span>·</span><button className="enlace rojo" onClick={onVer}>Cancelar</button></>}
      </div>
    </li>
  );
}
