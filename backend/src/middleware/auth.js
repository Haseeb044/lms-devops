import jwt from 'jsonwebtoken';
import { asyncHandler, forbidden, unauthorized } from '../errors.js';

export const USER_COLUMNS = 'id, name, email, role, bio, is_active, created_at';

export function createAuth({ pool, cfg }) {
  async function resolveUser(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    if (!token) return null;
    let payload;
    try {
      payload = jwt.verify(token, cfg.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      return null;
    }
    const { rows } = await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [payload.sub]);
    const user = rows[0];
    if (!user || !user.is_active) return null;
    return user;
  }

  const authenticate = asyncHandler(async (req, _res, next) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) throw unauthorized();
    const user = await resolveUser(req);
    if (!user) throw unauthorized('INVALID_TOKEN', 'Invalid, expired, or deactivated session');
    req.user = user;
    next();
  });

  const optionalAuth = asyncHandler(async (req, _res, next) => {
    req.user = await resolveUser(req);
    next();
  });

  function requireRole(...roles) {
    return (req, _res, next) => {
      if (!req.user) return next(unauthorized());
      if (!roles.includes(req.user.role)) return next(forbidden());
      return next();
    };
  }

  return { authenticate, optionalAuth, requireRole };
}
