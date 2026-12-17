import express from 'express';
import { asyncHandler } from '../errors.js';

export function createGradesRouter({ pool, authenticate, requireRole }) {
  const router = express.Router();
  router.use(authenticate, requireRole('student'));

  router.get(
    '/me',
    asyncHandler(async (req, res) => {
      const { rows } = await pool.query(
        `SELECT g.id, g.score::float8 AS score, g.feedback, g.created_at, g.updated_at,
                c.id AS course_id, c.title AS course_title, c.category,
                u.name AS teacher_name, e.id AS enrollment_id
         FROM grades g
         JOIN enrollments e ON e.id = g.enrollment_id
         JOIN courses c ON c.id = e.course_id
         JOIN users u ON u.id = c.teacher_id
         WHERE e.student_id = $1
         ORDER BY g.updated_at DESC`,
        [req.user.id]
      );
      res.json({ grades: rows });
    })
  );

  return router;
}
