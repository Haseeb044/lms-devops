import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { createTestContext, startTestServer } from './helpers/testServer.js';

async function setup() {
  const ctx = createTestContext();
  const server = await startTestServer(ctx.app);
  const { pool, request } = { ...ctx, ...server };
  const hash = bcrypt.hashSync('Password123', 4);
  const admin = pool.addUser({ name: 'Site Admin', email: 'admin@example.com', password_hash: hash, role: 'admin' });
  const teacher = pool.addUser({ name: 'Teacher One', email: 'teacher1@example.com', password_hash: hash, role: 'teacher' });
  pool.addUser({ name: 'Student One', email: 'student1@example.com', password_hash: hash, role: 'student' });
  pool.addCourse({ title: 'Admin Managed Course', description: 'Course for the admin dashboard.', category: 'General', teacher_id: teacher.id });
  const login = async (email, password = 'Password123') =>
    (await request('/api/auth/login', { method: 'POST', body: { email, password } })).body.token;
  return {
    server,
    pool,
    request,
    admin,
    teacher,
    adminToken: await login('admin@example.com'),
    teacherToken: await login('teacher1@example.com'),
    studentToken: await login('student1@example.com'),
    login,
  };
}

test('profile can be viewed and updated by its owner only', async () => {
  const { server, request, studentToken, teacherToken } = await setup();
  try {
    const before = await request('/api/profile', { token: studentToken });
    assert.equal(before.status, 200);
    assert.equal(before.body.user.email, 'student1@example.com');

    const updated = await request('/api/profile', {
      method: 'PUT',
      token: studentToken,
      body: { name: 'Student Renamed', bio: 'Learning DevOps' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.user.name, 'Student Renamed');
    assert.equal(updated.body.user.bio, 'Learning DevOps');

    // The other user is unaffected
    const teacherProfile = await request('/api/profile', { token: teacherToken });
    assert.equal(teacherProfile.body.user.name, 'Teacher One');

    const invalid = await request('/api/profile', { method: 'PUT', token: studentToken, body: { name: 'X' } });
    assert.equal(invalid.status, 400);

    const noAuth = await request('/api/profile');
    assert.equal(noAuth.status, 401);
  } finally {
    await server.close();
  }
});

test('password change verifies the current password and allows login with the new one', async () => {
  const { server, request, studentToken, login } = await setup();
  try {
    const wrong = await request('/api/profile/password', {
      method: 'PUT',
      token: studentToken,
      body: { currentPassword: 'NotMyPassword1', newPassword: 'NewPassword456' },
    });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.body.error.code, 'WRONG_PASSWORD');

    const weak = await request('/api/profile/password', {
      method: 'PUT',
      token: studentToken,
      body: { currentPassword: 'Password123', newPassword: 'weak' },
    });
    assert.equal(weak.status, 400);

    const ok = await request('/api/profile/password', {
      method: 'PUT',
      token: studentToken,
      body: { currentPassword: 'Password123', newPassword: 'NewPassword456' },
    });
    assert.equal(ok.status, 200);

    const oldLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'student1@example.com', password: 'Password123' },
    });
    assert.equal(oldLogin.status, 401);
    assert.ok(await login('student1@example.com', 'NewPassword456'));
  } finally {
    await server.close();
  }
});

test('admin creates teachers, lists users, deactivates users, and views stats/courses', async () => {
  const { server, request, pool, admin, adminToken, login } = await setup();
  try {
    const created = await request('/api/users', {
      method: 'POST',
      token: adminToken,
      body: { name: 'New Teacher', email: 'New.Teacher@example.com', password: 'TeacherPass123', role: 'teacher' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.user.role, 'teacher');
    assert.equal(created.body.user.email, 'new.teacher@example.com');
    const newTeacherId = created.body.user.id;

    const duplicate = await request('/api/users', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Dup Teacher', email: 'new.teacher@example.com', password: 'TeacherPass123', role: 'teacher' },
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, 'EMAIL_TAKEN');

    const list = await request('/api/users', { token: adminToken });
    assert.equal(list.status, 200);
    assert.equal(list.body.users.length, 4);
    assert.ok(list.body.users.every((u) => u.password_hash === undefined));

    const teachers = await request('/api/users?role=teacher', { token: adminToken });
    assert.equal(teachers.body.users.length, 2);

    // Existing tokens stop working once the user is deactivated
    const newTeacherToken = await login('new.teacher@example.com', 'TeacherPass123');
    const deactivate = await request(`/api/users/${newTeacherId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { isActive: false },
    });
    assert.equal(deactivate.status, 200);
    assert.equal(deactivate.body.user.isActive, false);

    const blocked = await request('/api/auth/me', { token: newTeacherToken });
    assert.equal(blocked.status, 401);
    const loginWhileInactive = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'new.teacher@example.com', password: 'TeacherPass123' },
    });
    assert.equal(loginWhileInactive.status, 401);

    const reactivate = await request(`/api/users/${newTeacherId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { isActive: true },
    });
    assert.equal(reactivate.body.user.isActive, true);
    assert.ok(await login('new.teacher@example.com', 'TeacherPass123'));

    // Admin cannot deactivate themselves
    const self = await request(`/api/users/${admin.id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { isActive: false },
    });
    assert.equal(self.status, 400);
    assert.equal(self.body.error.code, 'CANNOT_MODIFY_SELF');

    // Stats
    const stats = await request('/api/admin/stats', { token: adminToken });
    assert.equal(stats.status, 200);
    assert.equal(stats.body.stats.users, 4);
    assert.equal(stats.body.stats.teachers, 2);
    assert.equal(stats.body.stats.students, 1);
    assert.equal(stats.body.stats.admins, 1);
    assert.equal(stats.body.stats.courses, 1);
    assert.equal(stats.body.stats.inactive_users, 0);

    const courses = await request('/api/admin/courses', { token: adminToken });
    assert.equal(courses.status, 200);
    assert.equal(courses.body.courses.length, 1);
    assert.equal(courses.body.courses[0].title, 'Admin Managed Course');
    assert.equal(courses.body.courses[0].teacher_name, 'Teacher One');

    // Unknown user id
    const missing = await request('/api/users/11111111-1111-4111-8111-111111111111/status', {
      method: 'PATCH',
      token: adminToken,
      body: { isActive: false },
    });
    assert.equal(missing.status, 404);
    assert.ok(pool);
  } finally {
    await server.close();
  }
});

test('non-admin users are blocked from user and admin management endpoints', async () => {
  const { server, request, teacherToken, studentToken } = await setup();
  try {
    for (const token of [teacherToken, studentToken]) {
      assert.equal((await request('/api/users', { token })).status, 403);
      assert.equal((await request('/api/admin/stats', { token })).status, 403);
      assert.equal((await request('/api/admin/courses', { token })).status, 403);
      const create = await request('/api/users', {
        method: 'POST',
        token,
        body: { name: 'Rogue Teacher', email: 'rogue@example.com', password: 'Password123', role: 'teacher' },
      });
      assert.equal(create.status, 403);
    }
  } finally {
    await server.close();
  }
});
