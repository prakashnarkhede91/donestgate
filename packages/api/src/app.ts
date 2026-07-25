import express, { Application } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { env } from './config/env';
import { logger } from './config/logger';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';

// Route imports
import authRoutes      from './modules/auth/auth.routes';
import societyRoutes   from './modules/society/society.routes';
import residentRoutes  from './modules/residents/resident.routes';
import guardRoutes     from './modules/guards/guard.routes';
import visitorRoutes   from './modules/visitors/visitor.routes';
import noticeRoutes    from './modules/notices/notice.routes';
import ticketRoutes    from './modules/tickets/ticket.routes';
import notifRoutes     from './modules/notifications/notification.routes';

const app: Application = express();

// ── Security ────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: env.corsOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}));

// ── Global Rate Limit ────────────────────────────────────────────
app.use(rateLimit({
  windowMs: env.rateLimit.windowMs,
  max:      env.rateLimit.max,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { success: false, message: 'Too many requests, please try again later.' },
}));

// ── Parsers & Compression ────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(compression());

// ── Logging ──────────────────────────────────────────────────────
app.use(
  morgan('combined', {
    stream: { write: (msg) => logger.http(msg.trim()) },
    skip: (req) => req.url === '/health',
  })
);

// ── Health Check ─────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', app: env.appName, env: env.nodeEnv, ts: new Date().toISOString() });
});

// ── API Routes ───────────────────────────────────────────────────
const BASE = `/api/${env.apiVersion}`;
app.use(`${BASE}/auth`,          authRoutes);
app.use(`${BASE}/society`,       societyRoutes);
app.use(`${BASE}/residents`,     residentRoutes);
app.use(`${BASE}/guards`,        guardRoutes);
app.use(`${BASE}/visitors`,      visitorRoutes);
app.use(`${BASE}/notices`,       noticeRoutes);
app.use(`${BASE}/tickets`,       ticketRoutes);
app.use(`${BASE}/notifications`, notifRoutes);

// ── Error Handling ───────────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
