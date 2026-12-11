import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { setToken } from '../../api.js';
import { Tijeras } from '../../components/Bits.jsx';

const ENLACES = [
  { to: '/admin', etiqueta: 'Agenda', fin: true, icono: '▦' },
  { to: '/admin/horarios', etiqueta: 'Horarios', icono: '◷' },
  { to: '/admin/estadisticas', etiqueta: 'Estadísticas', icono: '▤' },
];

export default function Layout() {
  const nav = useNavigate();
  const salir = () => { setToken(null); nav('/admin/login', { replace: true }); };
  return (
    <div className="adm">
      <aside className="lateral">
        <div className="lateral-marca">
          <span className="marca-icono"><Tijeras size={18} /></span>
          <span><b>Arte Sin Límites</b><small>Administración</small></span>
        </div>
        <nav>
          {ENLACES.map((e) => (
            <NavLink key={e.to} to={e.to} end={e.fin} className={({ isActive }) => (isActive ? 'activo' : '')}>
              <i aria-hidden="true">{e.icono}</i>{e.etiqueta}
            </NavLink>
          ))}
        </nav>
        <div className="lateral-pie">
          <span><b>Carlos</b><small>Dueño</small></span>
          <button onClick={salir}>Cerrar sesión</button>
        </div>
      </aside>
      <section className="contenido"><Outlet /></section>
    </div>
  );
}
