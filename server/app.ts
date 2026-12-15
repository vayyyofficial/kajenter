import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { CONFIG } from './config.js';

import authRouter from './routes/auth.js';
import membersRouter from './routes/members.js';
import galleryRouter from './routes/gallery.js';
import socialRouter from './routes/social.js';
import adminRouter from './routes/admin.js';
import syncRouter from './routes/sync.js';
import uploadRouter from './routes/upload.js';


const app = express();

const uploadsDir = path.join(CONFIG.PUBLIC_DIR, 'uploads');

// Ensure local public directories exist if running locally
try {
  if (!fs.existsSync(CONFIG.PUBLIC_DIR)) {
    fs.mkdirSync(CONFIG.PUBLIC_DIR, { recursive: true });
  }
  if (!fs.existsSync(CONFIG.FOTO_ANGGOTA_DIR)) {
    fs.mkdirSync(CONFIG.FOTO_ANGGOTA_DIR, { recursive: true });
  }
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
} catch {
  // Silent fail if in read-only environment (e.g. Vercel Serverless)
}

// Global Middlewares
app.use(
  cors({
    origin: CONFIG.CORS_ORIGINS.length ? CONFIG.CORS_ORIGINS : false,
    credentials: true,
  })
);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Serve static assets when available locally
app.use('/foto-anggota', express.static(CONFIG.FOTO_ANGGOTA_DIR));
app.use('/uploads', express.static(uploadsDir));
app.use('/assets', express.static(path.join(CONFIG.PUBLIC_DIR, 'assets')));
app.use('/audio', express.static(path.join(CONFIG.PUBLIC_DIR, 'audio')));
app.use('/public', express.static(CONFIG.PUBLIC_DIR));

// Create combined API Router
const apiRouter = express.Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'Website Kelas X ICP TKJ API',
    database: CONFIG.IS_SUPABASE_CONFIGURED ? 'Supabase PostgreSQL (Persistent)' : 'Local SQLite',
    storage: CONFIG.IS_SUPABASE_CONFIGURED ? 'Supabase Cloud Storage' : 'Local Disk',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/members', membersRouter);
apiRouter.use('/gallery', galleryRouter);
apiRouter.use('/social', socialRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/sync', syncRouter);
apiRouter.use('/upload', uploadRouter);
apiRouter.use('/portal', (_req, res) => res.status(410).json({ success: false, error: 'Class Portal sudah tidak tersedia.' }));
apiRouter.use('/stories', (_req, res) => res.status(410).json({ success: false, error: 'Fitur Story sudah tidak tersedia.' }));

// Built frontend (SPA) location for standalone production server mode
const distPath = path.join(process.cwd(), 'dist');
// Vercel serves the Vite output as static files; Express handles API requests only.
// Keep this fallback for a standalone Node deployment used outside Vercel.
const hasBuiltFrontend = !process.env.VERCEL && fs.existsSync(distPath);

// Browser page loads (Accept: text/html) for client-side routes such as /admin
// must receive the SPA shell. They would otherwise be captured by the API router that is
// also mounted at the root path below (e.g. GET /admin -> 401 JSON on refresh / deep link).
if (hasBuiltFrontend) {
  app.use((req, res, next) => {
    if ((req.path.startsWith('/api/portal') || req.path.startsWith('/api/stories') || req.path.startsWith('/portal') || req.path.startsWith('/stories')) && req.method !== 'OPTIONS') {
      return res.status(410).json({ success: false, error: 'Class Portal dan Story sudah tidak tersedia.' });
    }
    if (
      req.method === 'GET' &&
      !req.path.startsWith('/api') &&
      !path.extname(req.path) &&
      req.accepts(['json', 'html']) === 'html'
    ) {
      return res.sendFile(path.join(distPath, 'index.html'));
    }
    next();
  });
}

// Mount router on BOTH /api and root / to support both standalone Express and Vercel serverless rewrites
app.use('/api', apiRouter);
app.use('/', apiRouter);

// Serve Built Frontend (SPA) if dist exists (standalone production server mode)
if (hasBuiltFrontend) {
  app.use(express.static(distPath));
  app.use((req, res, next) => {
    if (
      req.method === 'GET' &&
      !req.path.startsWith('/api') &&
      !req.path.startsWith('/foto-anggota') &&
      !req.path.startsWith('/uploads') &&
      !req.path.startsWith('/assets') &&
      !req.path.startsWith('/public')
    ) {
      return res.sendFile(path.join(distPath, 'index.html'));
    }
    next();
  });
}

// Global Error Handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({
    success: false,
    error: 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.',
  });
});

export default app;
