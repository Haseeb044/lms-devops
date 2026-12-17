import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { asyncHandler, conflict, unauthorized } from '../errors.js';
import { loginSchema, registerSchema } from '../validation.js';
import { isUniqueViolation, publicUser, signToken } from '../utils.js';
import { USER_COLUMNS } from '../middleware/auth.js';

export function createAuthRouter({ pool, cfg, metrics, authenticate }) {
  const router = express.Router();

  // Public signup ALWAYS creates a STUDENT. The schema is strict, so any
  // attempt to send a "role" field is rejected with 400 VALIDATION_ERROR.
  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const { name, email, password } = registerSchema.parse(req.body);
      const passwordHash = await bcrypt.hash(password, cfg.bcryptRounds);
      let rows;
      try {
        ({ rows } = await pool.query(
          `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'student') RETURNING ${USER_COLUMNS}`,
          [name, email, passwordHash]
        ));
      } catch (err) {
        if (isUniqueViolation(err)) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
        throw err;
      }
      const user = rows[0];
      res.status(201).json({ user: publicUser(user), token: signToken(jwt, cfg, user) });
    })
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const { email, password } = loginSchema.parse(req.body);
      const { rows } = await pool.query(`SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = $1`, [email]);
      const user = rows[0];
      const passwordOk = user ? await bcrypt.compare(password, user.password_hash) : false;
      if (!passwordOk || !user.is_active) {
        metrics.loginsTotal.inc({ status: 'failure' });
        throw unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');
      }
      metrics.loginsTotal.inc({ status: 'success' });
      res.json({ user: publicUser(user), token: signToken(jwt, cfg, user) });
    })
  );

  router.get('/me', authenticate, (req, res) => {
    res.json({ user: publicUser(req.user) });
  });

  return router;
}
