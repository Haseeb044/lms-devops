import 'dotenv/config';

function intFromEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(env = process.env) {
  return {
    nodeEnv: env.NODE_ENV || 'development',
    port: intFromEnv('PORT', 3000),
    databaseUrl: env.DATABASE_URL || '',
    jwtSecret: env.JWT_SECRET || '',
    jwtExpiresIn: env.JWT_EXPIRES_IN || '2h',
    bcryptRounds: intFromEnv('BCRYPT_ROUNDS', 10),
    loginRateLimitMax: intFromEnv('LOGIN_RATE_LIMIT_MAX', 50),
    registerRateLimitMax: intFromEnv('REGISTER_RATE_LIMIT_MAX', 30),
  };
}

export function assertConfig(cfg) {
  const problems = [];
  if (!cfg.databaseUrl) problems.push('DATABASE_URL is required');
  if (!cfg.jwtSecret || cfg.jwtSecret.length < 16) {
    problems.push('JWT_SECRET is required and must be at least 16 characters');
  }
  if (cfg.jwtExpiresIn !== '2h') {
    problems.push('JWT_EXPIRES_IN must be 2h (tokens expire after 2 hours)');
  }
  if (problems.length > 0) {
    throw new Error(`Invalid configuration: ${problems.join('; ')}`);
  }
  return cfg;
}

export const config = loadConfig();
