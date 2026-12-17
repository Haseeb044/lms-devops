import { config, assertConfig } from './config.js';
import { createPool } from './db.js';
import { createApp } from './app.js';

assertConfig(config);

const pool = createPool(config.databaseUrl);
const app = createApp({ pool, cfg: config });
const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`LearnHub API listening on port ${config.port}`);
});

function shutdown(signal) {
  console.log(`${signal} received - shutting down gracefully`);
  server.close(async () => {
    try {
      await pool.end();
    } catch (err) {
      console.error('Error closing database pool', err);
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
