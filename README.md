# Arte Sin Límites · Sistema de citas con confirmación por WhatsApp

MVP de la práctica profesional: los clientes reservan en cuatro pasos (barbero, horario, datos, confirmación) y el dueño gestiona todo desde un panel (agenda del día y de la semana, agendamiento manual, edición y cancelación, horarios y descansos, estadísticas).

- **Frontend:** React (Vite) · **API:** Node.js + Express · **Base de datos:** PostgreSQL · **WhatsApp:** Twilio (o modo simulado)
- **Sin cruces por diseño:** la tabla `citas` tiene una restricción de exclusión (`citas_sin_cruces`, ver `server/src/schema.sql`). Aunque dos personas confirmen en el mismo instante, PostgreSQL rechaza la segunda.

## Rutas

| Ruta | Para quién |
|---|---|
| `/` | Inicio con servicios |
| `/reservar` | Reserva en 4 pasos |
| `/cita/:codigo` | El cliente ve o cancela su cita (el enlace va en el WhatsApp) |
| `/admin` | Panel del dueño (usuario `carlos`) |

## Correrlo en tu computador

Necesitas Node 20+ y PostgreSQL (con la extensión `btree_gist`, que viene incluida).

```bash
createdb arte_sin_limites
npm run install:all
export DATABASE_URL=postgres://USUARIO:CLAVE@localhost:5432/arte_sin_limites
export PORT=3100
npm run dev:server        # terminal 1: API (crea las tablas y los datos iniciales)
npm run dev:client        # terminal 2: página en http://localhost:5173
```

En desarrollo la clave del panel es `barberia2026`. Para probar la lógica: con el servidor corriendo, `TEST_URL=http://localhost:3100 npm test`.

## Desplegar (Render, con un clic)

1. Sube esta carpeta a un repositorio de GitHub (`git init`, `git add .`, `git commit`, `git push`).
2. En Render: **New + → Blueprint** y elige el repositorio. Lee `render.yaml`: crea la base PostgreSQL y el servicio web.
3. Cuando Render te lo pida, escribe `ADMIN_PASSWORD` (la clave del panel) y, si ya la conoces, `BASE_URL` (por ejemplo `https://arte-sin-limites.onrender.com`).
4. Al terminar, abre la dirección pública. Las tablas y los barberos de ejemplo se crean solos en el primer arranque.

Antes de entregar, revisa los planes vigentes de Render: los servicios gratuitos se duermen tras un rato sin visitas (el primer ingreso tarda) y la base gratuita puede vencer. Para uso real conviene un plan de pago pequeño. Funciona igual en cualquier hosting con Node 20+ y PostgreSQL: solo necesita `DATABASE_URL`, `JWT_SECRET` y `ADMIN_PASSWORD`, con `npm run build` y `npm start`.

## WhatsApp real con Twilio

Sin configurar nada, los mensajes se **simulan**: se guardan en la tabla `mensajes` y la confirmación muestra cómo se vería el chat. Para enviarlos de verdad define `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` y `TWILIO_WHATSAPP_FROM`.

- En el *sandbox* de Twilio cada cliente debe unirse primero con el código que muestra la consola; sirve para la demo.
- Para producción hace falta un número de WhatsApp Business aprobado y plantillas de mensaje aprobadas por Meta para escribir a clientes que no han hablado en 24 horas. Eso tiene costo y un trámite de aprobación.
- Si Twilio falla, la cita se guarda igual y el error queda registrado en `mensajes`.
- El recordatorio de 24 horas se revisa cada 10 minutos mientras el servidor esté despierto.

## Personalizar

- **Fotos:** copia `hero.jpg`, `andres.jpg`, `luis.jpg` y `portada.jpg` en `client/public/img/` (ver `LEEME.txt`). Sin ellas se ve un diseño de respaldo.
- **Barberos, servicios y precios:** se siembran en `server/src/db.js` (función `seed`) la primera vez. Después se cambian directo en la base de datos; los horarios y descansos se editan desde el panel.
- **Colores y tipografía:** variables al inicio de `client/src/styles.css`.

## Estructura

```
server/src   index.js (arranque) · api.js (rutas) · citas.js (reservar/editar/cancelar)
             availability.js (cálculo de horarios libres) · whatsapp.js · stats.js · schema.sql
client/src   pages/ (Home, Booking, Cita, admin/*) · components/ · styles.css
render.yaml  despliegue en Render
```

## Pendientes conocidos

- Confirmar con el dueño el día de cierre (domingo) y el descanso rotativo de cada barbero.
- Dirección exacta del local (variable `BARBERIA_DIRECCION`).
- Un solo usuario administrador (`ADMIN_USER` / `ADMIN_PASSWORD`).
