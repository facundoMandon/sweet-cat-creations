import express from "express";
import cors from 'cors';
import apiRouter from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

const app = express();

// Orígenes permitidos: lista separada por comas en ALLOWED_ORIGINS
// (p. ej. "https://blackcats.com.ar,https://staging.blackcats.com.ar").
// En desarrollo se aceptan los puertos locales de Vite. Sin la variable se
// mantiene el dominio actual del frontend para no cortar producción.
const allowedOrigins = (process.env['ALLOWED_ORIGINS'] || 'https://blackcats.lovable.app')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const devOrigins = ['http://localhost:8080', 'http://localhost:5173'];

const originAllowed = (origin: string) =>
  allowedOrigins.includes(origin) ||
  (process.env['NODE_ENV'] !== 'production' && devOrigins.includes(origin));

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true); // curl / server-to-server
      try {
        return callback(null, originAllowed(origin));
      } catch {
        return callback(null, false);
      }
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Raíz: evita que el servicio parezca caído desde el navegador o el monitor.
app.get('/', (_req, res) => {
  res.json({ success: true, service: 'blackcats-api', docs: '/api/health' });
});

app.use('/api', apiRouter);

// 404 handler (debe ir después de las rutas)
app.use(notFoundHandler);

// error handler global al final
app.use(errorHandler);

export default app;
