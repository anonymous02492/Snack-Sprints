import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import healthHandler from './api/health.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Local development bridge ONLY (for previewing in AI Studio / localhost).
 * On Vercel, dist/ is served statically and api/health.ts runs as a serverless function.
 * All multiplayer state and real-time sync run directly over Firebase Auth + Cloud Firestore.
 */
async function startDevServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  app.all('/api/health', (req, res) => {
    void healthHandler(req, res);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Snack Sprint local dev server listening on http://localhost:${port}`);
  });
}

startDevServer().catch((err) => {
  console.error('Failed to start local dev server:', err);
  process.exit(1);
});
