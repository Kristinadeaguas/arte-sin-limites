import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setToken } from '../../api.js';
import { Aviso, Foto, Tijeras } from '../../components/Bits.jsx';

export default function Login() {
  const nav = useNavigate();
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setError(''); setCargando(true);
    try {
      const r = await api.login({ usuario: usuario.trim(), clave });
      setToken(r.token);
      nav('/admin', { replace: true });
    } catch (err) { setError(err.message); } finally { setCargando(false); }
  }

  return (
    <div className="login">
      <aside className="login-foto">
        <Foto src="/img/portada.jpg" alt="Interior de la barbería" className="login-img" />
        <div className="login-texto">
          <span className="eyebrow">PANEL DE LA BARBERÍA</span>
          <h2>Menos llamadas.<br />Más tiempo para crear.</h2>
          <p>Una sola agenda para toda la barbería: citas, horarios y descansos en un solo lugar.</p>
        </div>
      </aside>
      <main className="login-form">
        <form onSubmit={entrar}>
          <span className="marca-icono grande"><Tijeras size={26} /></span>
          <h1>Hola, Carlos.<br />Tu agenda te espera.</h1>
          <p className="suave">Ingresa con tu usuario para ver las citas de hoy.</p>
          <label className="campo">Usuario
            <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoCapitalize="none" required />
          </label>
          <label className="campo">Contraseña
            <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" required />
          </label>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <button className="btn" disabled={cargando}>{cargando ? 'Ingresando…' : 'Ingresar'}</button>
          <p className="nota izq">¿Eres cliente? <a href="/reservar">Agenda tu cita aquí</a>.</p>
        </form>
      </main>
    </div>
  );
}
