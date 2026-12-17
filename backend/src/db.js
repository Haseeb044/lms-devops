import pg from 'pg';

const { Pool } = pg;

export function createPool(databaseUrl) {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  // Without this listener, an idle client losing its connection (for example
  // when PostgreSQL restarts) would crash the Node.js process. Log and let the
  // pool open fresh connections on the next request instead.
  pool.on('error', (err) => {
    console.error('Unexpected error on idle PostgreSQL client:', err.message);
  });

  return pool;
}
