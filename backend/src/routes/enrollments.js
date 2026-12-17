import express from 'express';
import { asyncHandler, conflict, forbidden, notFound } from '../errors.js';
import {
  courseIdParamSchema,
  enrollSchema,
  enrollmentLessonParamSchema,
  enrollmentParamSchema,
  gradeSchema,
} from '../validation.js';

export function createEnrollmentsRouter({ pool, authenticate, requireRole, metrics }) {
  const router = express.Router();

  // Student enrolls in a published course (one enrollment per student/course)
  router.post(
    '/enrollments',
    authenticate,
    requireRole('student'),
    asyncHandler(async (req, res) => {
      const { courseId } = enrollSchema.parse(req.body);
      const courseQ = await pool.query('SELECT id FROM courses WHERE id = $1 AND is_published = TRUE', [courseId]);
      if (!courseQ.rows[0]) throw notFound('Course not found');
      const { rows } = await pool.query(
        `INSERT INTO enrollments (student_id, course_id) VALUES ($1, $2)
         ON CONFLICT (student_id, course_id) DO NOTHING
         RETURNING id, student_id, course_id, enrolled_at`,
        [req.user.id, courseId]
      );
      if (!rows[0]) throw conflict('ALREADY_ENROLLED', 'You are already enrolled in this course');
      metrics.enrollmentsTotal.inc();
      res.status(201).json({ enrollment: rows[0] });
    })
  );

  // The logged-in student's enrollments with progress + grade
  router.get(
    '/enrollments/me',
    authenticate,
    requireRole('student'),
    asyncHandler(async (req, res) => {
      const { rows } = await pool.query(
        `SELECT e.id AS enrollment_id, e.enrolled_at, c.id AS course_id, c.title, c.description, c.category, c.level,
                u.name AS teacher_name,
                (SELECT COUNT(*)::int FROM lessons l WHERE l.course_id = c.id) AS lesson_count,
                (SELECT COUNT(*)::int FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id
                   WHERE lp.enrollment_id = e.id AND l.course_id = c.id) AS completed_count,
                g.score::float8 AS score, g.feedback
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         JOIN users u ON u.id = c.teacher_id
         LEFT JOIN grades g ON g.enrollment_id = e.id
         WHERE e.student_id = $1
         ORDER BY e.enrolled_at DESC`,
        [req.user.id]
      );
      res.json({ enrollments: rows });
    })
  );

  // Course content for an enrolled student (ownership enforced)
  router.get(
    '/enrollments/me/:courseId',
    authenticate,
    requireRole('student'),
    asyncHandler(async (req, res) => {
      const { courseId } = courseIdParamSchema.parse(req.params);
      const enrollmentQ = await pool.query(
        'SELECT id, enrolled_at FROM enrollments WHERE student_id = $1 AND course_id = $2',
        [req.user.id, courseId]
      );
      const enrollment = enrollmentQ.rows[0];
      if (!enrollment) throw notFound('You are not enrolled in this course');
      const courseQ = await pool.query(
        `SELECT c.id, c.title, c.description, c.category, c.level, c.teacher_id, u.name AS teacher_name
         FROM courses c JOIN users u ON u.id = c.teacher_id WHERE c.id = $1`,
        [courseId]
      );
      if (!courseQ.rows[0]) throw notFound('Course not found');
      const lessonsQ = await pool.query(
        `SELECT l.id, l.title, l.content, l.position, l.duration_minutes,
                (lp.id IS NOT NULL) AS completed, lp.completed_at
         FROM lessons l
         LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.enrollment_id = $2
         WHERE l.course_id = $1
         ORDER BY l.position ASC, l.created_at ASC`,
        [courseId, enrollment.id]
      );
      const gradeQ = await pool.query(
        'SELECT score::float8 AS score, feedback, updated_at FROM grades WHERE enrollment_id = $1',
        [enrollment.id]
      );
      res.json({
        enrollment,
        course: courseQ.rows[0],
        lessons: lessonsQ.rows,
        grade: gradeQ.rows[0] || null,
      });
    })
  );

  // Mark one lesson complete (idempotent, own enrollment only)
  router.post(
    '/enrollments/:enrollmentId/lessons/:lessonId/complete',
    authenticate,
    requireRole('student'),
    asyncHandler(async (req, res) => {
      const { enrollmentId, lessonId } = enrollmentLessonParamSchema.parse(req.params);
      const enrollmentQ = await pool.query('SELECT id, student_id, course_id FROM enrollments WHERE id = $1', [
        enrollmentId,
      ]);
      const enrollment = enrollmentQ.rows[0];
      if (!enrollment) throw notFound('Enrollment not found');
      if (enrollment.student_id !== req.user.id) throw forbidden('You can only update your own progress');
      const lessonQ = await pool.query('SELECT id FROM lessons WHERE id = $1 AND course_id = $2', [
        lessonId,
        enrollment.course_id,
      ]);
      if (!lessonQ.rows[0]) throw notFound('Lesson not found in this course');
      const inserted = await pool.query(
        `INSERT INTO lesson_progress (enrollment_id, lesson_id) VALUES ($1, $2)
         ON CONFLICT (enrollment_id, lesson_id) DO NOTHING RETURNING id`,
        [enrollmentId, lessonId]
      );
      res.json({ completed: true, alreadyCompleted: inserted.rows.length === 0, lessonId });
    })
  );

  // Teacher (course owner) or admin enters/edits a grade
  router.put(
    '/enrollments/:enrollmentId/grade',
    authenticate,
    requireRole('teacher', 'admin'),
    asyncHandler(async (req, res) => {
      const { enrollmentId } = enrollmentParamSchema.parse(req.params);
      const enrollmentQ = await pool.query(
        'SELECT e.id, e.course_id, c.teacher_id FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.id = $1',
        [enrollmentId]
      );
      const enrollment = enrollmentQ.rows[0];
      if (!enrollment) throw notFound('Enrollment not found');
      if (req.user.role !== 'admin' && enrollment.teacher_id !== req.user.id) {
        throw forbidden('You can only grade students in your own courses');
      }
      const { score, feedback } = gradeSchema.parse(req.body);
      const { rows } = await pool.query(
        `INSERT INTO grades (enrollment_id, score, feedback, graded_by) VALUES ($1, $2, $3, $4)
         ON CONFLICT (enrollment_id) DO UPDATE
           SET score = EXCLUDED.score, feedback = EXCLUDED.feedback, graded_by = EXCLUDED.graded_by, updated_at = now()
         RETURNING id, score::float8 AS score, feedback, updated_at`,
        [enrollmentId, score, feedback, req.user.id]
      );
      res.json({ grade: { ...rows[0], enrollment_id: enrollmentId } });
    })
  );

  return router;
}
