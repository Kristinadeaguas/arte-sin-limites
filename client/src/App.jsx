import { Navigate, Route, Routes } from 'react-router-dom';
import { getToken } from './api.js';
import Home from './pages/Home.jsx';
import Booking from './pages/Booking.jsx';
import Cita from './pages/Cita.jsx';
import Login from './pages/admin/Login.jsx';
import Layout from './pages/admin/Layout.jsx';
import Agenda from './pages/admin/Agenda.jsx';
import Horarios from './pages/admin/Horarios.jsx';
import Stats from './pages/admin/Stats.jsx';

function Privada({ children }) {
  return getToken() ? children : <Navigate to="/admin/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/reservar" element={<Booking />} />
      <Route path="/cita/:codigo" element={<Cita />} />
      <Route path="/admin/login" element={<Login />} />
      <Route path="/admin" element={<Privada><Layout /></Privada>}>
        <Route index element={<Agenda />} />
        <Route path="horarios" element={<Horarios />} />
        <Route path="estadisticas" element={<Stats />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
