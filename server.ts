import express from 'express';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { createApiApp, registerErrorHandler } from './server/createApp.ts';
import { closeDatabase } from './server/mongo.ts';

dotenv.config({ path: '.env.local' });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;

async function startServer(): Promise<void> {
  const { app, stopBackgroundRefresh } = createApiApp({ backgroundRefresh: true });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  registerErrorHandler(app);

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `meridian server listening on http://localhost:${PORT} (24/7 global + 15-country refresh every 30m)`
    );
  });

  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    stopBackgroundRefresh();
    console.log(`Received ${signal}, shutting down meridian gracefully…`);
    server.close(() => {
      void closeDatabase()
        .then(() => process.exit(0))
        .catch((err: unknown) => {
          console.error(
            'MongoDB shutdown failed:',
            err instanceof Error ? err.name : 'Error'
          );
          process.exit(1);
        });
    });
    const forceTimer = setTimeout(() => {
      process.exit(1);
    }, 8000);
    forceTimer.unref?.();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  const name = reason instanceof Error ? reason.name : 'UnhandledRejection';
  console.error(`Recovered from unhandled rejection (${name})`);
});

process.on('uncaughtException', (err) => {
  console.error(`Unexpected server error (${err?.name || 'Error'})`);
});

startServer().catch((err) => {
  console.error('Failed to start meridian server:', err instanceof Error ? err.name : 'Error');
  process.exit(1);
});
