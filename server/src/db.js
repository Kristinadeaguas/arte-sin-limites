import fs from 'node:fs';
import pg from 'pg';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
  max: 10,
});

export const query = (text, params) => pool.query(text, params);

export async function initDb() {
  const sql = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
  await seed();
}

// Datos iniciales (solo si la base está vacía). Todo se puede editar desde el panel.
async function seed() {
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM barberos');
  if (rows[0].n > 0) return;

  const b = await pool.query(
    `INSERT INTO barberos (nombre, especialidad) VALUES
       ('Andrés Mendoza', 'Degradados y diseño'),
       ('Luis Herrera', 'Corte clásico y barba')
     RETURNING id`
  );
  await pool.query(
    `INSERT INTO servicios (nombre, duracion_min, precio) VALUES
       ('Corte', 30, 25000),
       ('Diseño', 45, 30000),
       ('Barba', 30, 18000)`
  );
  // Lunes a sábado 9:00–19:00 con pausa 13:00–14:00. Domingo cerrado.
  // Descanso rotativo: Andrés los jueves, Luis los martes (editable en el panel).
  const descanso = { [b.rows[0].id]: 4, [b.rows[1].id]: 2 };
  for (const { id } of b.rows) {
    for (let dia = 0; dia <= 6; dia++) {
      const activo = dia !== 0 && descanso[id] !== dia;
      await pool.query(
        `INSERT INTO horarios (barbero_id, dia, activo, abre, cierra, pausa_ini, pausa_fin)
         VALUES ($1, $2, $3, '09:00', '19:00', '13:00', '14:00')`,
        [id, dia, activo]
      );
    }
  }
}
