import express from 'express';
import { asyncHandler, forbidden, notFound } from '../errors.js';
import { courseIdParamSchema, idParamSchema, lessonSchema } from '../validation.js';

const LESSON_RETURNING =
  'id, course_id, title, content, position, duration_minutes, created_at, updated_at';

async function loadOwnedLesson(pool, lessonId, user) {
  const { rows } = await pool.query(
    'SELECT l.id, l.course_id, c.teacher_id FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = $1',
    [lessonId]
  );
  const lesson = rows[0];
  if (!lesson) throw notFound('Lesson not found');
  if (user.role !== 'admin' && lesson.teacher_id !== user.id) {
    throw forbidden('You can only manage lessons in your own courses');
  }
  return lesson;
}

export function createLessonsRouter({ pool, authenticate, requireRole }) {
  const router = express.Router();

  router.post(
    '/courses/:courseId/lessons',
    authenticate,
    requireRole('teacher', 'admin'),
    asyncHandler(async (req, res) => {
      const { courseId } = courseIdParamSchema.parse(req.params);
      const courseQ = await pool.query('SELECT id, teacher_id FROM courses WHERE id = $1', [courseId]);
      const course = courseQ.rows[0];
      if (!course) throw notFound('Course not found');
      if (req.user.role !== 'admin' && course.teacher_id !== req.user.id) {
        throw forbidden('You can only add lessons to your own courses');
      }
      const data = lessonSchema.parse(req.body);
      const nextQ = await pool.query('SELECT COALESCE(MAX(position), 0) + 1 AS next FROM lessons WHERE course_id = $1', [
        courseId,
      ]);
      const position = Number(nextQ.rows[0].next);
      const { rows } = await pool.query(
        `INSERT INTO lessons (course_id, title, content, position, duration_minutes)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${LESSON_RETURNING}`,
        [courseId, data.title, data.content, position, data.durationMinutes]
      );
      res.status(201).json({ lesson: rows[0] });
    })
  );

  router.put(
    '/lessons/:id',
    authenticate,
    requireRole('teacher', 'admin'),
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      await loadOwnedLesson(pool, id, req.user);
      const data = lessonSchema.parse(req.body);
      const { rows } = await pool.query(
        `UPDATE lessons SET title = $1, content = $2, duration_minutes = $3, updated_at = now()
         WHERE id = $4 RETURNING ${LESSON_RETURNING}`,
        [data.title, data.content, data.durationMinutes, id]
      );
      res.json({ lesson: rows[0] });
    })
  );

  router.delete(
    '/lessons/:id',
    authenticate,
    requireRole('teacher', 'admin'),
    asyncHandler(async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      await loadOwnedLesson(pool, id, req.user);
      await pool.query('DELETE FROM lessons WHERE id = $1', [id]);
      res.status(204).end();
    })
  );

  return router;
}
