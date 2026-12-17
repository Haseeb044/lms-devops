import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { createTestContext, startTestServer } from './helpers/testServer.js';

async function setup() {
  const ctx = createTestContext();
  const server = await startTestServer(ctx.app);
  const { pool, request } = { ...ctx, ...server };
  const hash = bcrypt.hashSync('Password123', 4);
  const teacherA = pool.addUser({ name: 'Teacher A', email: 'teachera@example.com', password_hash: hash, role: 'teacher' });
  const teacherB = pool.addUser({ name: 'Teacher B', email: 'teacherb@example.com', password_hash: hash, role: 'teacher' });
  const student = pool.addUser({ name: 'Student One', email: 'student1@example.com', password_hash: hash, role: 'student' });
  const login = async (email) =>
    (await request('/api/auth/login', { method: 'POST', body: { email, password: 'Password123' } })).body.token;
  const tokens = {
    teacherA: await login('teachera@example.com'),
    teacherB: await login('teacherb@example.com'),
    student: await login('student1@example.com'),
  };
  return { ctx, server, pool, request, teacherA, teacherB, student, tokens };
}

test('teacher creates a course, adds lessons, and the public catalog exposes them', async () => {
  const { server, request, tokens } = await setup();
  try {
    const created = await request('/api/courses', {
      method: 'POST',
      token: tokens.teacherA,
      body: {
        title: 'Kubernetes Basics',
        description: 'Pods, deployments and services explained for beginners.',
        category: 'DevOps',
        level: 'Beginner',
      },
    });
    assert.equal(created.status, 201);
    const courseId = created.body.course.id;
    assert.equal(created.body.course.teacher_name, 'Teacher A');

    const second = await request('/api/courses', {
      method: 'POST',
      token: tokens.teacherA,
      body: { title: 'Python for Ops', description: 'Automate daily operations with Python scripts.', category: 'Programming', level: 'Intermediate' },
    });
    assert.equal(second.status, 201);

    const lesson = await request(`/api/courses/${courseId}/lessons`, {
      method: 'POST',
      token: tokens.teacherA,
      body: { title: 'What is a Pod?', content: 'A Pod is the smallest deployable unit.', durationMinutes: 15 },
    });
    assert.equal(lesson.status, 201);
    assert.equal(lesson.body.lesson.position, 1);

    const secondLesson = await request(`/api/courses/${courseId}/lessons`, {
      method: 'POST',
      token: tokens.teacherA,
      body: { title: 'Deployments', content: 'Deployments manage ReplicaSets.', durationMinutes: 20 },
    });
    assert.equal(secondLesson.body.lesson.position, 2);

    const list = await request('/api/courses');
    assert.equal(list.status, 200);
    assert.equal(list.body.courses.length, 2);
    const found = await request('/api/courses?search=kubernetes');
    assert.equal(found.body.courses.length, 1);
    assert.equal(found.body.courses[0].lesson_count, 2);
    const filtered = await request('/api/courses?category=Programming');
    assert.equal(filtered.body.courses.length, 1);
    const none = await request('/api/courses?search=zzzz');
    assert.equal(none.body.courses.length, 0);

    const categories = await request('/api/courses/categories');
    assert.deepEqual(
      categories.body.categories.map((c) => c.category),
      ['DevOps', 'Programming']
    );

    const mine = await request('/api/courses/mine', { token: tokens.teacherA });
    assert.equal(mine.body.courses.length, 2);
    const mineB = await request('/api/courses/mine', { token: tokens.teacherB });
    assert.equal(mineB.body.courses.length, 0);

    // Anonymous course detail hides lesson content
    const anon = await request(`/api/courses/${courseId}`);
    assert.equal(anon.status, 200);
    assert.equal(anon.body.course.can_view_content, false);
    assert.equal(anon.body.course.lessons.length, 2);
    assert.equal(anon.body.course.lessons[0].content, '');

    // The owning teacher sees lesson content
    const owner = await request(`/api/courses/${courseId}`, { token: tokens.teacherA });
    assert.equal(owner.body.course.can_view_content, true);
    assert.equal(owner.body.course.is_owner, true);
    assert.equal(owner.body.course.lessons[0].content, 'A Pod is the smallest deployable unit.');

    // A student who is not enrolled does not see lesson content
    const studentView = await request(`/api/courses/${courseId}`, { token: tokens.student });
    assert.equal(studentView.body.course.can_view_content, false);
    assert.equal(studentView.body.course.lessons[0].content, '');
  } finally {
    await server.close();
  }
});

test('course and lesson ownership is enforced for other teachers', async () => {
  const { server, request, tokens } = await setup();
  try {
    const created = await request('/api/courses', {
      method: 'POST',
      token: tokens.teacherA,
      body: { title: 'Owned Course', description: 'This course belongs to teacher A only.', category: 'Security', level: 'Beginner' },
    });
    const courseId = created.body.course.id;
    const lesson = await request(`/api/courses/${courseId}/lessons`, {
      method: 'POST',
      token: tokens.teacherA,
      body: { title: 'Lesson One', content: 'Content one', durationMinutes: 10 },
    });
    const lessonId = lesson.body.lesson.id;

    const editByB = await request(`/api/courses/${courseId}`, {
      method: 'PUT',
      token: tokens.teacherB,
      body: { title: 'Hijacked', description: 'Teacher B should not be able to edit this.', category: 'Security', level: 'Beginner' },
    });
    assert.equal(editByB.status, 403);
    assert.equal(editByB.body.error.code, 'FORBIDDEN');

    const deleteByB = await request(`/api/courses/${courseId}`, { method: 'DELETE', token: tokens.teacherB });
    assert.equal(deleteByB.status, 403);

    const lessonByB = await request(`/api/courses/${courseId}/lessons`, {
      method: 'POST',
      token: tokens.teacherB,
      body: { title: 'Injected', content: 'Nope', durationMinutes: 5 },
    });
    assert.equal(lessonByB.status, 403);

    const updateLessonByB = await request(`/api/lessons/${lessonId}`, {
      method: 'PUT',
      token: tokens.teacherB,
      body: { title: 'Changed', content: 'Nope', durationMinutes: 5 },
    });
    assert.equal(updateLessonByB.status, 403);

    const deleteLessonByB = await request(`/api/lessons/${lessonId}`, { method: 'DELETE', token: tokens.teacherB });
    assert.equal(deleteLessonByB.status, 403);

    const studentsByB = await request(`/api/courses/${courseId}/students`, { token: tokens.teacherB });
    assert.equal(studentsByB.status, 403);

    // Owner can edit and update lessons
    const update = await request(`/api/courses/${courseId}`, {
      method: 'PUT',
      token: tokens.teacherA,
      body: { title: 'Owned Course Updated', description: 'Updated description by the owner teacher.', category: 'Security', level: 'Advanced' },
    });
    assert.equal(update.status, 200);
    assert.equal(update.body.course.title, 'Owned Course Updated');

    const updateLesson = await request(`/api/lessons/${lessonId}`, {
      method: 'PUT',
      token: tokens.teacherA,
      body: { title: 'Lesson One Updated', content: 'Updated content', durationMinutes: 12 },
    });
    assert.equal(updateLesson.status, 200);
    assert.equal(updateLesson.body.lesson.title, 'Lesson One Updated');

    const students = await request(`/api/courses/${courseId}/students`, { token: tokens.teacherA });
    assert.equal(students.status, 200);
    assert.deepEqual(students.body.students, []);

    const deleteLesson = await request(`/api/lessons/${lessonId}`, { method: 'DELETE', token: tokens.teacherA });
    assert.equal(deleteLesson.status, 204);

    const deleteCourse = await request(`/api/courses/${courseId}`, { method: 'DELETE', token: tokens.teacherA });
    assert.equal(deleteCourse.status, 204);
    const missing = await request(`/api/courses/${courseId}`);
    assert.equal(missing.status, 404);
  } finally {
    await server.close();
  }
});

test('course validation rejects bad ids and payloads', async () => {
  const { server, request, tokens } = await setup();
  try {
    const badId = await request('/api/courses/not-a-uuid');
    assert.equal(badId.status, 400);
    assert.equal(badId.body.error.code, 'VALIDATION_ERROR');

    const badBody = await request('/api/courses', {
      method: 'POST',
      token: tokens.teacherA,
      body: { title: 'ab', description: 'short' },
    });
    assert.equal(badBody.status, 400);

    const missing = await request('/api/courses/11111111-1111-4111-8111-111111111111');
    assert.equal(missing.status, 404);
  } finally {
    await server.close();
  }
});
