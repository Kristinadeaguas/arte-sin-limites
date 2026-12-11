import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { api } from './api.js';
import { enviarRecordatorios } from './citas.js';
import { initDb, pool } from './db.js';
import { whatsappReal } from './whatsapp.js';

const produccion = process.env.NODE_ENV === 'production';
if (!process.env.DATABASE_URL) {
  console.error('Falta DATABASE_URL (cadena de conexión de PostgreSQL).');
  process.exit(1);
}
if (produccion && (!process.env.JWT_SECRET || !process.env.ADMIN_PASSWORD)) {
  console.error('En producción debes definir JWT_SECRET y ADMIN_PASSWORD.');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
  next();
});
app.use(express.json({ limit: '50kb' }));
app.use('/api', api);

// Frontend compilado (React) servido por el mismo servidor.
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const port = Number(process.env.PORT) || 3000;
await initDb();
const server = app.listen(port, () => {
  console.log(`Arte Sin Límites en el puerto ${port} · WhatsApp: ${whatsappReal ? 'Twilio' : 'simulado'}`);
});

const timer = setInterval(() => enviarRecordatorios().catch((e) => console.error('recordatorios', e.message)), 10 * 60000);
timer.unref();

for (const s of ['SIGINT', 'SIGTERM']) {
  process.on(s, () => server.close(() => pool.end().then(() => process.exit(0))));
}
