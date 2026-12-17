import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { createTestContext, startTestServer } from './helpers/testServer.js';

async function setup() {
  const ctx = createTestContext();
  const server = await startTestServer(ctx.app);
  const { pool, request, metrics } = { ...ctx, ...server };
  const hash = bcrypt.hashSync('Password123', 4);
  const teacher = pool.addUser({ name: 'Course Teacher', email: 'teacher@example.com', password_hash: hash, role: 'teacher' });
  const otherTeacher = pool.addUser({ name: 'Other Teacher', email: 'otherteacher@example.com', password_hash: hash, role: 'teacher' });
  const student = pool.addUser({ name: 'Student A', email: 'studenta@example.com', password_hash: hash, role: 'student' });
  const otherStudent = pool.addUser({ name: 'Student B', email: 'studentb@example.com', password_hash: hash, role: 'student' });
  const course = pool.addCourse({
    title: 'Enrollment 101',
    description: 'A course used to test enrollments and grades.',
    category: 'Testing',
    teacher_id: teacher.id,
  });
  const lesson1 = pool.addLesson({ course_id: course.id, title: 'Lesson One', content: 'First lesson content', position: 1 });
  const lesson2 = pool.addLesson({ course_id: course.id, title: 'Lesson Two', content: 'Second lesson content', position: 2 });
  const otherCourse = pool.addCourse({
    title: 'Another Course',
    description: 'Belongs to the other teacher for ownership tests.',
    category: 'Testing',
    teacher_id: otherTeacher.id,
  });
  const login = async (email) =>
    (await request('/api/auth/login', { method: 'POST', body: { email, password: 'Password123' } })).body.token;
  const tokens = {
    teacher: await login('teacher@example.com'),
    otherTeacher: await login('otherteacher@example.com'),
    student: await login('studenta@example.com'),
    otherStudent: await login('studentb@example.com'),
  };
  return { server, pool, request, metrics, teacher, otherTeacher, student, otherStudent, course, lesson1, lesson2, otherCourse, tokens };
}

test('student enrolls once, sees content, completes lessons and tracks progress', async () => {
  const { server, request, metrics, course, lesson1, lesson2, tokens } = await setup();
  try {
    const enroll = await request('/api/enrollments', { method: 'POST', token: tokens.student, body: { courseId: course.id } });
    assert.equal(enroll.status, 201);
    const enrollmentId = enroll.body.enrollment.id;
    assert.ok(enrollmentId);

    let text = await metrics.register.metrics();
    assert.match(text, /enrollments_total 1/);

    const duplicate = await request('/api/enrollments', { method: 'POST', token: tokens.student, body: { courseId: course.id } });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, 'ALREADY_ENROLLED');

    text = await metrics.register.metrics();
    assert.match(text, /enrollments_total 1/);

    const mine = await request('/api/enrollments/me', { token: tokens.student });
    assert.equal(mine.status, 200);
    assert.equal(mine.body.enrollments.length, 1);
    assert.equal(mine.body.enrollments[0].completed_count, 0);
    assert.equal(mine.body.enrollments[0].lesson_count, 2);
    assert.equal(mine.body.enrollments[0].score, null);

    // Enrolled student now sees lesson content
    const detail = await request(`/api/courses/${course.id}`, { token: tokens.student });
    assert.equal(detail.body.course.enrolled, true);
    assert.equal(detail.body.course.can_view_content, true);
    assert.equal(detail.body.course.lessons[0].content, 'First lesson content');

    const content = await request(`/api/enrollments/me/${course.id}`, { token: tokens.student });
    assert.equal(content.status, 200);
    assert.equal(content.body.lessons.length, 2);
    assert.equal(content.body.lessons[0].completed, false);

    const complete = await request(`/api/enrollments/${enrollmentId}/lessons/${lesson1.id}/complete`, {
      method: 'POST',
      token: tokens.student,
    });
    assert.equal(complete.status, 200);
    assert.equal(complete.body.completed, true);
    assert.equal(complete.body.alreadyCompleted, false);

    const again = await request(`/api/enrollments/${enrollmentId}/lessons/${lesson1.id}/complete`, {
      method: 'POST',
      token: tokens.student,
    });
    assert.equal(again.status, 200);
    assert.equal(again.body.alreadyCompleted, true);

    const afterProgress = await request(`/api/enrollments/me/${course.id}`, { token: tokens.student });
    assert.equal(afterProgress.body.lessons[0].completed, true);
    assert.equal(afterProgress.body.lessons[1].completed, false);

    const mineAfter = await request('/api/enrollments/me', { token: tokens.student });
    assert.equal(mineAfter.body.enrollments[0].completed_count, 1);

    const invalidLesson = await request(`/api/enrollments/${enrollmentId}/lessons/11111111-1111-4111-8111-111111111111/complete`, {
      method: 'POST',
      token: tokens.student,
    });
    assert.equal(invalidLesson.status, 404);

    // Teachers cannot enroll (student-only endpoint)
    const teacherEnroll = await request('/api/enrollments', { method: 'POST', token: tokens.teacher, body: { courseId: course.id } });
    assert.equal(teacherEnroll.status, 403);

    // Unknown course cannot be enrolled
    const missing = await request('/api/enrollments', {
      method: 'POST',
      token: tokens.student,
      body: { courseId: '11111111-1111-4111-8111-111111111111' },
    });
    assert.equal(missing.status, 404);
    assert.ok(lesson2);
  } finally {
    await server.close();
  }
});

test("students cannot access another student's enrollment or progress", async () => {
  const { server, request, course, lesson1, tokens } = await setup();
  try {
    const enroll = await request('/api/enrollments', { method: 'POST', token: tokens.student, body: { courseId: course.id } });
    const enrollmentId = enroll.body.enrollment.id;

    // Other student is not enrolled: no content, no enrollment detail
    const detail = await request(`/api/courses/${course.id}`, { token: tokens.otherStudent });
    assert.equal(detail.body.course.enrolled, false);
    assert.equal(detail.body.course.can_view_content, false);

    const content = await request(`/api/enrollments/me/${course.id}`, { token: tokens.otherStudent });
    assert.equal(content.status, 404);

    const hijack = await request(`/api/enrollments/${enrollmentId}/lessons/${lesson1.id}/complete`, {
      method: 'POST',
      token: tokens.otherStudent,
    });
    assert.equal(hijack.status, 403);
    assert.equal(hijack.body.error.code, 'FORBIDDEN');

    const otherList = await request('/api/enrollments/me', { token: tokens.otherStudent });
    assert.equal(otherList.body.enrollments.length, 0);
  } finally {
    await server.close();
  }
});

test('only the owning teacher or an admin can enter and edit grades; the student sees them', async () => {
  const { server, request, course, lesson1, tokens } = await setup();
  try {
    const enroll = await request('/api/enrollments', { method: 'POST', token: tokens.student, body: { courseId: course.id } });
    const enrollmentId = enroll.body.enrollment.id;

    const grade = await request(`/api/enrollments/${enrollmentId}/grade`, {
      method: 'PUT',
      token: tokens.teacher,
      body: { score: 88, feedback: 'Good work' },
    });
    assert.equal(grade.status, 200);
    assert.equal(grade.body.grade.score, 88);

    // Other teacher cannot grade this enrollment
    const forbidden = await request(`/api/enrollments/${enrollmentId}/grade`, {
      method: 'PUT',
      token: tokens.otherTeacher,
      body: { score: 10, feedback: 'Sabotage' },
    });
    assert.equal(forbidden.status, 403);

    // Student cannot write grades
    const studentWrite = await request(`/api/enrollments/${enrollmentId}/grade`, {
      method: 'PUT',
      token: tokens.student,
      body: { score: 100, feedback: 'Self graded' },
    });
    assert.equal(studentWrite.status, 403);

    // Invalid scores rejected
    const badScore = await request(`/api/enrollments/${enrollmentId}/grade`, {
      method: 'PUT',
      token: tokens.teacher,
      body: { score: 150, feedback: 'Too high' },
    });
    assert.equal(badScore.status, 400);

    // Student sees the grade on the grades page and course content
    const grades = await request('/api/grades/me', { token: tokens.student });
    assert.equal(grades.status, 200);
    assert.equal(grades.body.grades.length, 1);
    assert.equal(grades.body.grades[0].score, 88);
    assert.equal(grades.body.grades[0].course_title, 'Enrollment 101');
    assert.equal(grades.body.grades[0].teacher_name, 'Course Teacher');

    const content = await request(`/api/enrollments/me/${course.id}`, { token: tokens.student });
    assert.equal(content.body.grade.score, 88);

    // Edit the grade
    const edit = await request(`/api/enrollments/${enrollmentId}/grade`, {
      method: 'PUT',
      token: tokens.teacher,
      body: { score: 95, feedback: 'Excellent revision' },
    });
    assert.equal(edit.status, 200);
    const gradesAfter = await request('/api/grades/me', { token: tokens.student });
    assert.equal(gradesAfter.body.grades.length, 1);
    assert.equal(gradesAfter.body.grades[0].score, 95);

    // Other student still sees nothing
    const otherGrades = await request('/api/grades/me', { token: tokens.otherStudent });
    assert.equal(otherGrades.body.grades.length, 0);

    // Teacher sees the enrolled student with progress and grade
    await request(`/api/enrollments/${enrollmentId}/lessons/${lesson1.id}/complete`, { method: 'POST', token: tokens.student });
    const students = await request(`/api/courses/${course.id}/students`, { token: tokens.teacher });
    assert.equal(students.status, 200);
    assert.equal(students.body.students.length, 1);
    assert.equal(students.body.students[0].email, 'studenta@example.com');
    assert.equal(students.body.students[0].completed_count, 1);
    assert.equal(students.body.students[0].lesson_count, 2);
    assert.equal(students.body.students[0].score, 95);

    // Grading a non-existent enrollment returns 404
    const missing = await request('/api/enrollments/11111111-1111-4111-8111-111111111111/grade', {
      method: 'PUT',
      token: tokens.teacher,
      body: { score: 50 },
    });
    assert.equal(missing.status, 404);
  } finally {
    await server.close();
  }
});
