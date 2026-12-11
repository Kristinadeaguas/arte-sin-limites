import { useState } from 'react';

export function Tijeras({ size = 20, color = '#E9AB3C' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="7" cy="18" r="2.6" /><circle cx="17" cy="18" r="2.6" /><path d="M8.6 16 17 3.5M15.4 16 7 3.5" />
    </svg>
  );
}

export function Marca({ oscuro = false }) {
  return (
    <div className="marca">
      <span className="marca-icono"><Tijeras size={18} /></span>
      <span>
        <b>Arte Sin Límites</b>
        <small>BARBERÍA · LA SIERRITA</small>
      </span>
      {oscuro && null}
    </div>
  );
}

/** Foto con respaldo: si el archivo no existe, muestra un diseño en su lugar. */
export function Foto({ src, alt, className = '', inicial }) {
  const [falla, setFalla] = useState(false);
  if (falla) {
    return (
      <div className={`foto-resp ${className}`} role="img" aria-label={alt}>
        {inicial ? <span>{inicial}</span> : <Tijeras size={44} />}
      </div>
    );
  }
  return <img className={className} src={src} alt={alt} onError={() => setFalla(true)} loading="lazy" />;
}

export function Aviso({ tipo = 'info', titulo, children }) {
  return (
    <div className={`aviso ${tipo}`} role={tipo === 'error' ? 'alert' : undefined}>
      <span className="aviso-i" aria-hidden="true">{tipo === 'ok' ? '✓' : tipo === 'error' ? '!' : 'i'}</span>
      <div>{titulo && <b>{titulo}</b>}<div>{children}</div></div>
    </div>
  );
}

export function Pasos({ paso }) {
  const etiquetas = ['Barbero', 'Horario', 'Datos', 'Confirmación'];
  return (
    <div className="pasos" aria-label={`Paso ${paso} de 4`}>
      {etiquetas.map((e, i) => (
        <div key={e} className={i + 1 <= paso ? 'hecho' : ''}>
          <span />
          <small className={i + 1 === paso ? 'act' : ''}>{e}</small>
        </div>
      ))}
    </div>
  );
}
