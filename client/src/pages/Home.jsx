import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Foto, Marca } from '../components/Bits.jsx';
import { pesos } from '../util.js';

export default function Home() {
  const nav = useNavigate();
  const [servicios, setServicios] = useState([]);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { api.servicios().then(setServicios).catch((e) => setError(e.message)); }, []);

  return (
    <div className="movil">
      <header className="barra">
        <Marca />
        <button className="icono" aria-label="Menú" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <span className="hamb" />
        </button>
        {menu && (
          <nav className="menu-flot">
            <Link to="/reservar">Agendar cita</Link>
            <Link to="/admin">Panel de la barbería</Link>
          </nav>
        )}
      </header>

      <main className="pad">
        <p className="eyebrow">TU BARBERÍA EN LA SIERRITA</p>
        <h1 className="gran">Tu estilo,<br />sin límites.</h1>
        <p className="suave">Buen corte, buena charla y tu tiempo bien cuidado. Elige tu barbero y agenda sin llamar.</p>
        <button className="btn" onClick={() => nav('/reservar')}>Agendar cita</button>

        <Foto src="/img/hero.jpg" alt="Barbero atendiendo a un cliente" className="hero" />

        <h2 className="h2">Un corte a tu medida</h2>
        {error && <p className="error-txt">{error}</p>}
        <ul className="lista-serv">
          {servicios.map((s) => (
            <li key={s.id}>
              <Link to={`/reservar?servicio=${s.id}`}>
                <span><b>{s.nombre}</b><small>{s.duracion_min} min</small></span>
                <b>{pesos(s.precio)}</b>
              </Link>
            </li>
          ))}
        </ul>
        <button className="btn" onClick={() => nav('/reservar')}>Agendar cita</button>
        <p className="nota">Precios a modo de ejemplo. Sin pagos en línea.</p>
      </main>
    </div>
  );
}
