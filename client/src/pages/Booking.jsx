import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Aviso, Foto, Marca, Pasos } from '../components/Bits.jsx';
import {
  diaCorto, diaNumero, fechaLarga, fechaCompleta, horaLarga, lunesDe, mesAnio, pesos, primerNombre, sumaDias,
} from '../util.js';

const FOTOS = { 'Andrés Mendoza': 'andres', 'Luis Herrera': 'luis' };

export default function Booking() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [paso, setPaso] = useState(1);
  const [config, setConfig] = useState(null);
  const [barberos, setBarberos] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [cargaError, setCargaError] = useState('');

  const [barbero, setBarbero] = useState(null);
  const [servicioId, setServicioId] = useState(Number(params.get('servicio')) || null);
  const [semana, setSemana] = useState(null);
  const [dias, setDias] = useState([]);
  const [fecha, setFecha] = useState(null);
  const [disp, setDisp] = useState(null);
  const [cargandoDisp, setCargandoDisp] = useState(false);
  const [hora, setHora] = useState(null);

  const [nombre, setNombre] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [autoriza, setAutoriza] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [choque, setChoque] = useState(false);
  const [resultado, setResultado] = useState(null);

  useEffect(() => {
    Promise.all([api.config(), api.barberos(), api.servicios()])
      .then(([c, b, s]) => {
        setConfig(c); setBarberos(b); setServicios(s);
        setSemana(lunesDe(c.hoy));
        setServicioId((id) => (s.some((x) => x.id === id) ? id : s[0]?.id));
      })
      .catch((e) => setCargaError(e.message));
  }, []);

  const servicio = servicios.find((s) => s.id === servicioId);

  // Estado de los 7 días de la semana mostrada.
  useEffect(() => {
    if (!barbero || !semana) return;
    api.dias({ barbero_id: barbero.id, desde: semana, n: 7 }).then((d) => {
      setDias(d);
      setFecha((actual) => (actual && d.some((x) => x.fecha === actual && x.estado === 'abierto') ? actual : d.find((x) => x.estado === 'abierto')?.fecha ?? null));
    }).catch((e) => setError(e.message));
  }, [barbero, semana]);

  // Horarios del día elegido.
  useEffect(() => {
    if (!barbero || !servicioId || !fecha) { setDisp(null); return; }
    let vigente = true;
    setCargandoDisp(true);
    api.disponibilidad({ barbero_id: barbero.id, servicio_id: servicioId, fecha })
      .then((d) => { if (!vigente) return; setDisp(d); setHora((h) => (d.slots.some((s) => s.hora === h && s.estado === 'libre') ? h : null)); })
      .catch((e) => vigente && setError(e.message))
      .finally(() => vigente && setCargandoDisp(false));
    return () => { vigente = false; };
  }, [barbero, servicioId, fecha, choque]);

  const notas = useMemo(() => {
    const frases = dias
      .filter((d) => d.estado === 'descanso' || d.estado === 'cerrado')
      .map((d) => `${diaCorto(d.fecha)}. ${diaNumero(d.fecha)}: ${d.estado === 'cerrado' ? 'cerrado' : `descanso rotativo de ${primerNombre(barbero?.nombre)}`}`);
    return frases.length ? frases.join('. ') + '. No se ofrecen citas esos días.' : '';
  }, [dias, barbero]);

  const atras = () => (paso === 1 ? nav('/') : setPaso(paso - 1));

  async function confirmar(e) {
    e.preventDefault();
    setError(''); setChoque(false); setEnviando(true);
    try {
      const r = await api.crearCita({ barbero_id: barbero.id, servicio_id: servicioId, fecha, hora, nombre, whatsapp, autoriza });
      setResultado(r); setPaso(4);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) setChoque(true);
    } finally { setEnviando(false); }
  }

  if (cargaError) return <div className="movil"><main className="pad"><Aviso tipo="error">{cargaError}</Aviso></main></div>;
  if (!config) return <div className="movil"><main className="pad"><p className="suave">Cargando…</p></main></div>;

  const minSemana = lunesDe(config.hoy);
  const puedeAtras = semana > minSemana;
  const puedeAdelante = sumaDias(semana, 7) <= sumaDias(config.hoy, 60);

  return (
    <div className="movil">
      <header className="barra"><Marca /></header>
      <main className="pad">
        {paso < 4 && (
          <>
            <button className="volver" onClick={atras}>← Paso {paso} de 4</button>
            <Pasos paso={paso} />
          </>
        )}

        {paso === 1 && (
          <section>
            <h1 className="tit">¿Con quién te quieres cortar?</h1>
            <p className="suave">Dos estilos, el mismo cuidado. Elige a tu barbero de confianza.</p>
            <div className="barberos">
              {barberos.map((b) => {
                const sel = barbero?.id === b.id;
                return (
                  <div key={b.id} className={`tarjeta-barbero ${sel ? 'sel' : ''}`}>
                    <Foto src={`/img/${FOTOS[b.nombre] || 'barbero'}.jpg`} alt={b.nombre} className="avatar" inicial={b.nombre[0]} />
                    <div className="info">
                      <b>{b.nombre}</b>
                      <small>{b.especialidad}</small>
                      <button className={sel ? 'btn' : 'btn sec'} onClick={() => setBarbero(b)}>{sel ? 'Elegido' : 'Elegir'}</button>
                    </div>
                  </div>
                );
              })}
            </div>
            <Aviso titulo="Elige con tranquilidad">En el siguiente paso verás los horarios libres y el descanso de cada barbero.</Aviso>
            <button className="btn fijo" disabled={!barbero} onClick={() => setPaso(2)}>
              {barbero ? `Continuar con ${primerNombre(barbero.nombre)}` : 'Elige un barbero'}
            </button>
          </section>
        )}

        {paso === 2 && (
          <section>
            <h1 className="tit">Busca tu momento</h1>
            <p className="suave">Con {barbero.nombre} · {servicio?.nombre} · {servicio?.duracion_min} min</p>
            <div className="pildoras" role="group" aria-label="Servicio">
              {servicios.map((s) => (
                <button key={s.id} className={s.id === servicioId ? 'on' : ''} onClick={() => setServicioId(s.id)}>{s.nombre}</button>
              ))}
            </div>

            <div className="mes">
              <button className="icono" aria-label="Semana anterior" disabled={!puedeAtras} onClick={() => setSemana(sumaDias(semana, -7))}>‹</button>
              <b>{mesAnio(sumaDias(semana, 3))}</b>
              <button className="icono" aria-label="Semana siguiente" disabled={!puedeAdelante} onClick={() => setSemana(sumaDias(semana, 7))}>›</button>
            </div>
            <div className="semana">
              {dias.map((d) => (
                <button key={d.fecha} disabled={d.estado !== 'abierto'} className={`dia ${d.fecha === fecha ? 'sel' : ''}`} onClick={() => { setFecha(d.fecha); setHora(null); }}>
                  <small>{diaCorto(d.fecha)}</small><b>{diaNumero(d.fecha)}</b>
                </button>
              ))}
            </div>
            {notas && <p className="nota izq">{notas}</p>}

            {fecha ? (
              <>
                <h2 className="h2">{fechaLarga(fecha)}</h2>
                {disp?.jornada && (
                  <p className="nota izq">
                    Jornada: {horaLarga(disp.jornada.abre)}–{horaLarga(disp.jornada.cierra)}
                    {disp.pausa && ` Pausa: ${horaLarga(disp.pausa.ini).replace(/ [ap]\. m\./, '')}–${horaLarga(disp.pausa.fin)}`}
                  </p>
                )}
                <div className="leyenda">
                  <span className="libre">Libre</span><span className="ocup">Gris: ocupado</span><span className="eleg">Oscuro: elegido</span>
                </div>
                {cargandoDisp && !disp ? <p className="suave">Buscando horarios…</p> : (
                  <div className="slots">
                    {disp?.slots.map((s) => (
                      <button key={s.hora} disabled={s.estado !== 'libre'} className={`slot ${s.estado} ${hora === s.hora ? 'sel' : ''}`} onClick={() => setHora(s.hora)}>
                        {horaLarga(s.hora)}
                      </button>
                    ))}
                  </div>
                )}
                {disp && disp.slots.length === 0 && <p className="suave">Ya no quedan horarios para este día. Prueba con otro.</p>}
              </>
            ) : (
              <p className="suave">No hay días con atención en esta semana. Avanza a la siguiente.</p>
            )}
            {error && <p className="error-txt">{error}</p>}
            <button className="btn fijo" disabled={!hora} onClick={() => { setError(''); setPaso(3); }}>
              {hora ? `Continuar · ${horaLarga(hora)}` : 'Elige una hora'}
            </button>
          </section>
        )}

        {paso === 3 && (
          <form onSubmit={confirmar} noValidate>
            <h1 className="tit">Ya casi{primerNombre(nombre).length > 1 ? `, ${primerNombre(nombre)}` : ''}.</h1>
            <p className="suave">Déjanos tus datos para confirmar por WhatsApp. Revisa tu cita antes de seguir.</p>

            <label className="campo">Nombre completo
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" placeholder="Ej. Juan David Pérez" maxLength={80} required />
            </label>
            <label className="campo">WhatsApp · Colombia (+57)
              <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" autoComplete="tel-national" placeholder="300 555 0182" maxLength={16} required />
            </label>
            <label className="campo">Servicio
              <select value={servicioId} onChange={(e) => { setServicioId(Number(e.target.value)); setPaso(2); }}>
                {servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre} · {pesos(s.precio)} · {s.duracion_min} min</option>)}
              </select>
            </label>

            <div className="resumen">
              <div className="fila"><b>{servicio.nombre}</b><b>{pesos(servicio.precio)}</b></div>
              <p>📅 {fechaCompleta(fecha)}</p>
              <p>🕒 {horaLarga(hora)} · {servicio.duracion_min} min</p>
              <p>✂️ {barbero.nombre}</p>
            </div>

            <label className="check">
              <input type="checkbox" checked={autoriza} onChange={(e) => setAutoriza(e.target.checked)} />
              <span>Autorizo el tratamiento de mis datos para gestionar mi cita y recibir mensajes por WhatsApp, según la Ley 1581 de 2012.</span>
            </label>

            {error && (
              <Aviso tipo="error">
                {error}
                {choque && <button type="button" className="enlace" onClick={() => { setError(''); setChoque(false); setPaso(2); }}>Elegir otro horario</button>}
              </Aviso>
            )}
            <button className="btn fijo" disabled={enviando || !nombre.trim() || !whatsapp.trim() || !autoriza}>{enviando ? 'Confirmando…' : 'Confirmar cita'}</button>
            <p className="nota">Sin anticipos ni pagos en línea.</p>
          </form>
        )}

        {paso === 4 && resultado && (
          <section className="centro">
            <div className="sello">✓</div>
            <span className="chip-ok">Cita confirmada</span>
            <h1 className="tit">¡Listo, {primerNombre(resultado.cita.cliente_nombre)}!<br />Te esperamos.</h1>
            <p className="suave">
              {config.whatsappSimulado ? 'Así se vería la confirmación por WhatsApp.' : 'Te enviamos la confirmación por WhatsApp.'}
            </p>
            <div className="resumen izq">
              <div className="fila"><b>{resultado.cita.servicio}</b><b>{pesos(resultado.cita.precio)}</b></div>
              <p>📅 {fechaCompleta(resultado.cita.fecha)}</p>
              <p>🕒 {horaLarga(resultado.cita.hora)} · {resultado.cita.duracion_min} min</p>
              <p>✂️ {resultado.cita.barbero}</p>
            </div>
            <p className="suave"><b>{resultado.cita.cliente_nombre}</b><br />WhatsApp: {resultado.cita.whatsapp}</p>
            <Aviso titulo="Nos vemos en La Sierrita">Recibirás un recordatorio 24 horas antes. Si necesitas cambiar tu cita, escríbenos por WhatsApp o <Link to={`/cita/${resultado.cita.codigo}`}>ábrela aquí</Link>.</Aviso>
            {config.whatsappSimulado && (
              <div className="wa">
                <div className="wa-cab">Arte Sin Límites <small>Confirmaciones de citas · simulado</small></div>
                <div className="wa-burbuja">{resultado.mensaje.cuerpo}</div>
              </div>
            )}
            <button className="btn" onClick={() => nav('/')}>Volver al inicio</button>
            <p className="nota">{config.whatsappSimulado ? 'El envío de WhatsApp está en modo simulado: tu cita sí quedó registrada.' : 'Guarda el enlace de tu cita por si necesitas cancelarla.'}</p>
          </section>
        )}
      </main>
    </div>
  );
}
