-- Esquema de Arte Sin Límites. Es idempotente: se puede ejecutar en cada arranque.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS barberos (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  especialidad TEXT NOT NULL DEFAULT '',
  activo BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS servicios (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  duracion_min INT NOT NULL CHECK (duracion_min > 0),
  precio INT NOT NULL CHECK (precio >= 0),
  activo BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS clientes (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  whatsapp TEXT NOT NULL UNIQUE,
  autoriza_datos BOOLEAN NOT NULL DEFAULT false,
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Jornada por barbero y día de la semana (0 = domingo ... 6 = sábado).
-- Un día con activo = false es descanso (o cierre si nadie abre ese día).
CREATE TABLE IF NOT EXISTS horarios (
  barbero_id INT NOT NULL REFERENCES barberos(id) ON DELETE CASCADE,
  dia SMALLINT NOT NULL CHECK (dia BETWEEN 0 AND 6),
  activo BOOLEAN NOT NULL DEFAULT true,
  abre TIME NOT NULL DEFAULT '09:00',
  cierra TIME NOT NULL DEFAULT '19:00',
  pausa_ini TIME,
  pausa_fin TIME,
  PRIMARY KEY (barbero_id, dia)
);

-- La restricción de exclusión es la garantía real contra citas cruzadas:
-- la base de datos rechaza dos citas activas que se solapen para el mismo barbero,
-- incluso si dos personas confirman en el mismo instante.
CREATE TABLE IF NOT EXISTS citas (
  id SERIAL PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  barbero_id INT NOT NULL REFERENCES barberos(id),
  servicio_id INT NOT NULL REFERENCES servicios(id),
  cliente_id INT NOT NULL REFERENCES clientes(id),
  inicio TIMESTAMPTZ NOT NULL,
  fin TIMESTAMPTZ NOT NULL,
  estado TEXT NOT NULL DEFAULT 'confirmada' CHECK (estado IN ('confirmada','cancelada','atendida')),
  origen TEXT NOT NULL DEFAULT 'web' CHECK (origen IN ('web','manual')),
  recordatorio_enviado BOOLEAN NOT NULL DEFAULT false,
  creada TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (fin > inicio),
  CONSTRAINT citas_sin_cruces EXCLUDE USING gist (
    barbero_id WITH =,
    tstzrange(inicio, fin) WITH &&
  ) WHERE (estado <> 'cancelada')
);
CREATE INDEX IF NOT EXISTS citas_inicio_idx ON citas (inicio);

CREATE TABLE IF NOT EXISTS mensajes (
  id SERIAL PRIMARY KEY,
  cita_id INT REFERENCES citas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  cuerpo TEXT NOT NULL,
  estado TEXT NOT NULL,
  error TEXT,
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
