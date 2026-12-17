import express from 'express';
import bcrypt from 'bcrypt';
import { asyncHandler, badRequest, notFound } from '../errors.js';
import { passwordChangeSchema, profileUpdateSchema } from '../validation.js';
import { publicUser } from '../utils.js';
import { USER_COLUMNS } from '../middleware/auth.js';

export function createProfileRouter({ pool, cfg, authenticate }) {
  const router = express.Router();
  router.use(authenticate);

  router.get('/', (req, res) => {
    res.json({ user: publicUser(req.user) });
  });

  router.put(
    '/',
    asyncHandler(async (req, res) => {
      const { name, bio } = profileUpdateSchema.parse(req.body);
      const { rows } = await pool.query(
        `UPDATE users SET name = $1, bio = $2, updated_at = now() WHERE id = $3 RETURNING ${USER_COLUMNS}`,
        [name, bio, req.user.id]
      );
      if (!rows[0]) throw notFound('User not found');
      res.json({ user: publicUser(rows[0]) });
    })
  );

  router.put(
    '/password',
    asyncHandler(async (req, res) => {
      const { currentPassword, newPassword } = passwordChangeSchema.parse(req.body);
      const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
      const row = rows[0];
      if (!row) throw notFound('User not found');
      const matches = await bcrypt.compare(currentPassword, row.password_hash);
      if (!matches) throw badRequest('WRONG_PASSWORD', 'Current password is incorrect');
      const passwordHash = await bcrypt.hash(newPassword, cfg.bcryptRounds);
      await pool.query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [
        passwordHash,
        req.user.id,
      ]);
      res.json({ message: 'Password updated successfully' });
    })
  );

  return router;
}
