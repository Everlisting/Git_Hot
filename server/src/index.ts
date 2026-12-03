import { createApp } from './app.js';
import { SERVER_PORT } from './config.js';

const ctx = createApp({
  startScheduler: true,
  autoBootstrap: true,
});

const server = ctx.app.listen(SERVER_PORT, () => {
  console.log(`[GitHot] Server listening on http://localhost:${SERVER_PORT}`);
});

let shuttingDown = false;

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('[GitHot] Shutting down gracefully...');
  ctx.close();
  const forceTimer = setTimeout(() => {
    process.exit(0);
  }, 5000);
  forceTimer.unref();
  server.close(() => {
    clearTimeout(forceTimer);
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
