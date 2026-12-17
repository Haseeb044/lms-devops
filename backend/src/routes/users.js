import express from 'express';
import bcrypt from 'bcrypt';
import { asyncHandler, badRequest, conflict, notFound } from '../errors.js';
import { courseListQuerySchema, createUserSchema, idParamSchema, statusSchema } from '../validation.js';
import { isUniqueViolation, publicUser } from '../utils.js';
import { USER_COLUMNS } from '../middleware/auth.js';

export function createUsersRouter({ pool, cfg, authenticate, requireRole }) {
  const router = express.Router();
  router.use(authenticate, requireRole('admin'));

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const { role, search } = courseListQuerySchema.parse(req.query);
      const { rows } = await pool.query(
        `SELECT ${USER_COLUMNS} FROM users
         WHERE ($1 = '' OR role = $1)
           AND ($2 = '' OR name ILIKE '%' || $2 || '%' OR email ILIKE '%' || $2 || '%')
         ORDER BY created_at DESC`,
        [role, search]
      );
      res.json({ users: rows.map(publicUser) });
    })
  );

  // Admin can create teachers (or other roles)
  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const data = createUserSchema.parse(req.body);
      const passwordHash = await bcrypt.hash(data.password, cfg.bcryptRounds);
      let rows;
      try {
        ({ rows } = await pool.query(
          `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING ${USER_COLUMNS}`,
          [data.name, data.email, passwordHash, data.role]
        ));
      } catch (err) {
        if (isUniqueViolation(err)) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
        throw err;
      }
      res.status(201).json({ user: publicUser(rows[0]) });
    })
  );

  // Deactivate / reactivate a user
  router.patch(
    '/:id/status',
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      const { isActive } = statusSchema.parse(req.body);
      if (id === req.user.id) throw badRequest('CANNOT_MODIFY_SELF', 'You cannot deactivate your own account');
      const { rows } = await pool.query(
        `UPDATE users SET is_active = $1, updated_at = now() WHERE id = $2 RETURNING ${USER_COLUMNS}`,
        [isActive, id]
      );
      if (!rows[0]) throw notFound('User not found');
      res.json({ user: publicUser(rows[0]) });
    })
  );

  return router;
}
