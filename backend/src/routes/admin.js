import express from 'express';
import { asyncHandler } from '../errors.js';
import { COURSE_SELECT } from './courses.js';

export function createAdminRouter({ pool, authenticate, requireRole }) {
  const router = express.Router();
  router.use(authenticate, requireRole('admin'));

  router.get(
    '/stats',
    asyncHandler(async (_req, res) => {
      const { rows } = await pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM users) AS users,
           (SELECT COUNT(*)::int FROM users WHERE role = 'teacher') AS teachers,
           (SELECT COUNT(*)::int FROM users WHERE role = 'student') AS students,
           (SELECT COUNT(*)::int FROM users WHERE role = 'admin') AS admins,
           (SELECT COUNT(*)::int FROM users WHERE is_active = FALSE) AS inactive_users,
           (SELECT COUNT(*)::int FROM courses) AS courses,
           (SELECT COUNT(*)::int FROM lessons) AS lessons,
           (SELECT COUNT(*)::int FROM enrollments) AS enrollments,
           (SELECT COUNT(*)::int FROM grades) AS grades`
      );
      res.json({ stats: rows[0] });
    })
  );

  router.get(
    '/courses',
    asyncHandler(async (_req, res) => {
      const { rows } = await pool.query(`${COURSE_SELECT} ORDER BY c.created_at DESC`);
      res.json({ courses: rows });
    })
  );

  return router;
}
