import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env, assertEnv } from './config/env.js';
import { requireAuth, requireVerified, requireAdmin } from './middleware/auth.js';
import { csrfGuard, rateLimit, errorHandler } from './middleware/security.js';
import { HttpError } from './utils/errors.js';
import authRoutes from './routes/auth.js';
import txRoutes from './routes/transactions.js';
import budgetRoutes from './routes/budgets.js';
import dashboardRoutes from './routes/dashboard.js';
import aiRoutes from './routes/ai.js';
import adminRoutes from './routes/admin.js';
import { importRouter, exportRouter } from './routes/csv.js';

export function createApp() {
  assertEnv();
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.clientOrigin, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: '1.2mb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.use('/api', csrfGuard);
  app.use('/api', rateLimit('api', { windowMs: 15 * 60_000, max: 600 })); // generous global per-IP ceiling

  app.use('/api/auth', authRoutes);

  // Signed in is enough (so people can verify their email, manage 2FA or export their data)
  app.use('/api/export', requireAuth, exportRouter);

  // Everything with financial data needs a signed-in user with a CONFIRMED email
  app.use('/api/transactions', requireAuth, requireVerified, txRoutes);
  app.use('/api/budgets', requireAuth, requireVerified, budgetRoutes);
  app.use('/api/dashboard', requireAuth, requireVerified, dashboardRoutes);
  app.use('/api/import', requireAuth, requireVerified, importRouter);
  app.use('/api/ai', requireAuth, requireVerified, aiRoutes);

  // Admin: 404 for everyone who is not an admin; admins also need 2FA in this session
  app.use('/api/admin', requireAuth, requireAdmin, rateLimit('admin', { windowMs: 60_000, max: 120, keyFn: (r) => `u${r.user.id}` }), adminRoutes);

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found', 'NOT_FOUND')));
  app.use(errorHandler);
  return app;
}
