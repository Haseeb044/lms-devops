import express from 'express';
import { asyncHandler, forbidden, notFound } from '../errors.js';
import { courseListQuerySchema, courseSchema, idParamSchema } from '../validation.js';

export const COURSE_SELECT = `
  SELECT c.id, c.title, c.description, c.category, c.level, c.is_published, c.teacher_id,
         u.name AS teacher_name, c.created_at, c.updated_at,
         (SELECT COUNT(*)::int FROM lessons l WHERE l.course_id = c.id) AS lesson_count,
         (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id) AS student_count
  FROM courses c
  JOIN users u ON u.id = c.teacher_id`;

const COURSE_RETURNING =
  'id, title, description, category, level, is_published, teacher_id, created_at, updated_at';

export function createCoursesRouter({ pool, authenticate, optionalAuth, requireRole }) {
  const router = express.Router();

  // Public catalog with server-side search + category filter
  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const { search, category } = courseListQuerySchema.parse(req.query);
      const { rows } = await pool.query(
        `${COURSE_SELECT}
         WHERE ($1 = '' OR c.title ILIKE '%' || $1 || '%' OR c.description ILIKE '%' || $1 || '%' OR c.category ILIKE '%' || $1 || '%')
           AND ($2 = '' OR c.category = $2)
         ORDER BY c.created_at DESC`,
        [search, category]
      );
      res.json({ courses: rows });
    })
  );

  router.get(
    '/categories',
    asyncHandler(async (_req, res) => {
      const { rows } = await pool.query(
        'SELECT category, COUNT(*)::int AS count FROM courses WHERE is_published = TRUE GROUP BY category ORDER BY category'
      );
      res.json({ categories: rows });
    })
  );

  // Teacher's own courses (admin sees every course)
  router.get(
    '/mine',
    authenticate,
    requireRole('teacher', 'admin'),
    asyncHandler(async (req, res) => {
      const sql =
        req.user.role === 'admin'
          ? `${COURSE_SELECT} ORDER BY c.created_at DESC`
          : `${COURSE_SELECT} WHERE c.teacher_id = $1 ORDER BY c.created_at DESC`;
      const { rows } = await pool.query(sql, req.user.role === 'admin' ? [] : [req.user.id]);
      res.json({ courses: rows });
    })
  );

  // Public course detail. Lesson content is only returned to the owning
  // teacher, an admin, or a student enrolled in the course.
  router.get(
    '/:id',
    optionalAuth,
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      const { rows } = await pool.query(`${COURSE_SELECT} WHERE c.id = $1`, [id]);
      const course = rows[0];
      if (!course) throw notFound('Course not found');

      let enrollment = null;
      if (req.user) {
        const enrolled = await pool.query(
          'SELECT id FROM enrollments WHERE student_id = $1 AND course_id = $2',
          [req.user.id, id]
        );
        enrollment = enrolled.rows[0] || null;
      }
      const isOwner = Boolean(req.user && (req.user.role === 'admin' || course.teacher_id === req.user.id));
      const canViewContent = isOwner || Boolean(enrollment);
      const lessons = await pool.query(
        `SELECT id, title, position, duration_minutes, ${canViewContent ? 'content' : "''::text AS content"}, created_at, updated_at
         FROM lessons WHERE course_id = $1 ORDER BY position ASC, created_at ASC`,
        [id]
      );
      res.json({
        course: {
          ...course,
          is_owner: isOwner,
          can_view_content: canViewContent,
          enrolled: Boolean(enrollment),
          enrollment_id: enrollment ? enrollment.id : null,
          lessons: lessons.rows,
        },
      });
    })
  );

  router.post(
    '/',
    authenticate,
    requireRole('teacher', 'admin'),
    asyncHandler(async (req, res) => {
      const data = courseSchema.parse(req.body);
      const { rows } = await pool.query(
        `INSERT INTO courses (title, description, category, level, teacher_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${COURSE_RETURNING}`,
        [data.title, data.description, data.category, data.level, req.user.id]
      );
      res.status(201).json({
        course: { ...rows[0], teacher_name: req.user.name, lesson_count: 0, student_count: 0 },
      });
    })
  );

  router.put(
    '/:id',
    authenticate,
    requireRole('teacher', 'admin'),
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      const existing = await pool.query('SELECT id, teacher_id FROM courses WHERE id = $1', [id]);
      const course = existing.rows[0];
      if (!course) throw notFound('Course not found');
      if (req.user.role !== 'admin' && course.teacher_id !== req.user.id) {
        throw forbidden('You can only edit your own courses');
      }
      const data = courseSchema.parse(req.body);
      const { rows } = await pool.query(
        `UPDATE courses SET title = $1, description = $2, category = $3, level = $4, updated_at = now()
         WHERE id = $5 RETURNING ${COURSE_RETURNING}`,
        [data.title, data.description, data.category, data.level, id]
      );
      res.json({ course: { ...rows[0], teacher_name: req.user.name } });
    })
  );

  router.delete(
    '/:id',
    authenticate,
    requireRole('teacher', 'admin'),
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      const existing = await pool.query('SELECT id, teacher_id FROM courses WHERE id = $1', [id]);
      const course = existing.rows[0];
      if (!course) throw notFound('Course not found');
      if (req.user.role !== 'admin' && course.teacher_id !== req.user.id) {
        throw forbidden('You can only delete your own courses');
      }
      await pool.query('DELETE FROM courses WHERE id = $1', [id]);
      res.status(204).end();
    })
  );

  // Enrolled students with progress + grade (owning teacher or admin only)
  router.get(
    '/:id/students',
    authenticate,
    requireRole('teacher', 'admin'),
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      const existing = await pool.query('SELECT id, teacher_id FROM courses WHERE id = $1', [id]);
      const course = existing.rows[0];
      if (!course) throw notFound('Course not found');
      if (req.user.role !== 'admin' && course.teacher_id !== req.user.id) {
        throw forbidden('You can only view students of your own courses');
      }
      const { rows } = await pool.query(
        `SELECT e.id AS enrollment_id, e.enrolled_at, u.id AS student_id, u.name, u.email,
                (SELECT COUNT(*)::int FROM lessons l WHERE l.course_id = e.course_id) AS lesson_count,
                (SELECT COUNT(*)::int FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id
                   WHERE lp.enrollment_id = e.id AND l.course_id = e.course_id) AS completed_count,
                g.score::float8 AS score, g.feedback, g.updated_at AS grade_updated_at
         FROM enrollments e
         JOIN users u ON u.id = e.student_id
         LEFT JOIN grades g ON g.enrollment_id = e.id
         WHERE e.course_id = $1
         ORDER BY e.enrolled_at DESC`,
        [id]
      );
      res.json({ students: rows });
    })
  );

  return router;
}
