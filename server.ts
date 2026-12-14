import compression from 'compression';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { adminRoutes } from './server/routes/admin';
import { authRoutes } from './server/routes/authRoutes';
import { organizationRoutes } from './server/routes/organizationRoutes';
import { payledgerRoutes } from './server/routes/payledgerRoutes';
import { portalRoutes } from './server/routes/portalRoutes';
import { publicRoutes } from './server/routes/publicRoutes';

dotenv.config();

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // HTTP gzip/deflate compression for HTML, JSON, JS, CSS, XML, and text
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (req.path.endsWith('/download')) return false;
        return compression.filter(req, res);
      },
    }),
  );

  // Baseline Security & Crawler Headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api/') || req.path === '/superadmin' || req.path.startsWith('/superadmin/')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );

  // Scoped CORS policy for /api/v1/* (no wildcard on authenticated endpoints)
  const extraCorsOrigins = new Set(
    (process.env.CORS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  const primaryOrigin = (process.env.PRIMARY_DOMAIN?.trim() || 'dhroon.digital').toLowerCase();
  const adminOrigin = (process.env.SUPER_ADMIN_DOMAIN?.trim() || 'superadmin.dhroon.digital').toLowerCase();

  const isAllowedCorsOrigin = (origin: string): boolean => {
    const normalized = origin.trim().toLowerCase();
    if (!normalized) return false;
    if (extraCorsOrigins.has(normalized)) return true;
    if (
      normalized === `https://${primaryOrigin}` ||
      normalized === `https://www.${primaryOrigin}` ||
      normalized === `https://${adminOrigin}` ||
      normalized === 'https://tauri.localhost' ||
      normalized === 'http://tauri.localhost'
    ) {
      return true;
    }
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(normalized)) {
      return true;
    }
    if (/^(app|tauri|capacitor):\/\/[a-z0-9._-]+$/i.test(normalized)) {
      return true;
    }
    return false;
  };

  app.use('/api/v1', (req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && isAllowedCorsOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-File-Name, X-Media-Role, X-Upload-Id, X-Chunk-Index, X-Total-Chunks, X-Total-Size, X-Version, X-Mobile, X-Mobile-Verification-Token',
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Modular API Route Handlers
  app.use(publicRoutes);
  app.use(payledgerRoutes);
  app.use(authRoutes);
  app.use(portalRoutes);
  app.use(organizationRoutes);
  app.use(adminRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global JSON & API error guard (never leak stack traces or filesystem paths)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    if (req.path.startsWith('/api/')) {
      res.status(500).json({ error: 'Internal server error.' });
      return;
    }
    res.status(500).send('Internal server error');
  });

  // Vite Dev Middleware or Static Production Build Serving on Port 3000
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const assetsSeparator = `${path.sep}src${path.sep}assets${path.sep}`;
    app.use(
      express.static(distDir, {
        maxAge: '1y',
        immutable: true,
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(assetsSeparator)) {
            res.setHeader('Cache-Control', 'public, max-age=2592000');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Vektor Systems platform listening on http://0.0.0.0:${port}`);
  });
}

startServer();
