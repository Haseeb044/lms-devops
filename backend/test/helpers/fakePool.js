/**
 * In-memory stand-in for the pg Pool, used by unit tests so they can run
 * without a database. It understands only the SQL issued by the LearnHub API.
 */
import { randomUUID } from 'node:crypto';

export function createFakePool() {
  const db = {
    users: [],
    courses: [],
    lessons: [],
    enrollments: [],
    progress: [],
    grades: [],
  };
  const now = () => new Date().toISOString();

  const userRow = (u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    bio: u.bio,
    is_active: u.is_active,
    created_at: u.created_at,
  });
  const courseRow = (c) => ({
    id: c.id,
    title: c.title,
    description: c.description,
    category: c.category,
    level: c.level,
    is_published: c.is_published,
    teacher_id: c.teacher_id,
    created_at: c.created_at,
    updated_at: c.updated_at,
  });
  const lessonRow = (l) => ({
    id: l.id,
    course_id: l.course_id,
    title: l.title,
    content: l.content,
    position: l.position,
    duration_minutes: l.duration_minutes,
    created_at: l.created_at,
    updated_at: l.updated_at,
  });
  const summary = (c) => ({
    ...courseRow(c),
    teacher_name: (db.users.find((u) => u.id === c.teacher_id) || {}).name || 'Unknown',
    lesson_count: db.lessons.filter((l) => l.course_id === c.id).length,
    student_count: db.enrollments.filter((e) => e.course_id === c.id).length,
  });
  const uniqueEmail = (email) => db.users.some((u) => u.email === email);

  function addUser({ name, email, password_hash = 'x', role = 'student', bio = '', is_active = true }) {
    const u = {
      id: randomUUID(),
      name,
      email: email.toLowerCase(),
      password_hash,
      role,
      bio,
      is_active,
      created_at: now(),
    };
    db.users.push(u);
    return u;
  }
  function addCourse({ title, description = 'A course description', category = 'General', level = 'Beginner', teacher_id, is_published = true }) {
    const c = {
      id: randomUUID(),
      title,
      description,
      category,
      level,
      is_published,
      teacher_id,
      created_at: now(),
      updated_at: now(),
    };
    db.courses.push(c);
    return c;
  }
  function addLesson({ course_id, title, content = 'Lesson content', duration_minutes = 10, position }) {
    const pos = position ?? db.lessons.filter((l) => l.course_id === course_id).length + 1;
    const l = {
      id: randomUUID(),
      course_id,
      title,
      content,
      position: pos,
      duration_minutes,
      created_at: now(),
      updated_at: now(),
    };
    db.lessons.push(l);
    return l;
  }
  function addEnrollment(student_id, course_id) {
    if (db.enrollments.some((e) => e.student_id === student_id && e.course_id === course_id)) return null;
    const e = { id: randomUUID(), student_id, course_id, enrolled_at: now() };
    db.enrollments.push(e);
    return e;
  }

  function deleteCourse(courseId) {
    const lessonIds = db.lessons.filter((l) => l.course_id === courseId).map((l) => l.id);
    const enrollmentIds = db.enrollments.filter((e) => e.course_id === courseId).map((e) => e.id);
    db.grades = db.grades.filter((g) => !enrollmentIds.includes(g.enrollment_id));
    db.progress = db.progress.filter((p) => !enrollmentIds.includes(p.enrollment_id) && !lessonIds.includes(p.lesson_id));
    db.enrollments = db.enrollments.filter((e) => e.course_id !== courseId);
    db.lessons = db.lessons.filter((l) => l.course_id !== courseId);
    db.courses = db.courses.filter((c) => c.id !== courseId);
  }

  async function query(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    // ---------- health ----------
    if (q === 'SELECT 1') return { rows: [{ '?column?': 1 }] };

    // ---------- users / auth ----------
    if (q.startsWith('SELECT id, name, email, role, bio, is_active, created_at FROM users WHERE id = $1')) {
      const u = db.users.find((x) => x.id === params[0]);
      return { rows: u ? [userRow(u)] : [] };
    }
    if (q.includes("INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'student')")) {
      if (uniqueEmail(params[1])) throw Object.assign(new Error('duplicate email'), { code: '23505' });
      const u = addUser({ name: params[0], email: params[1], password_hash: params[2], role: 'student' });
      return { rows: [userRow(u)] };
    }
    if (q.startsWith('SELECT id, name, email, role, bio, is_active, created_at, password_hash FROM users WHERE email = $1')) {
      const u = db.users.find((x) => x.email === params[0]);
      return { rows: u ? [{ ...userRow(u), password_hash: u.password_hash }] : [] };
    }
    if (q.startsWith('UPDATE users SET name = $1, bio = $2, updated_at = now() WHERE id = $3')) {
      const u = db.users.find((x) => x.id === params[2]);
      if (!u) return { rows: [] };
      u.name = params[0];
      u.bio = params[1];
      return { rows: [userRow(u)] };
    }
    if (q === 'SELECT password_hash FROM users WHERE id = $1') {
      const u = db.users.find((x) => x.id === params[0]);
      return { rows: u ? [{ password_hash: u.password_hash }] : [] };
    }
    if (q.startsWith('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2')) {
      const u = db.users.find((x) => x.id === params[1]);
      if (u) u.password_hash = params[0];
      return { rows: [] };
    }
    if (q.startsWith("SELECT id, name, email, role, bio, is_active, created_at FROM users WHERE ($1 = '' OR role = $1)")) {
      const [role, search] = params;
      const rows = db.users
        .filter((u) => (role === '' || u.role === role) && (search === '' || u.name.includes(search) || u.email.includes(search)))
        .map(userRow);
      return { rows };
    }
    if (q.includes('INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)')) {
      if (uniqueEmail(params[1])) throw Object.assign(new Error('duplicate email'), { code: '23505' });
      const u = addUser({ name: params[0], email: params[1], password_hash: params[2], role: params[3] });
      return { rows: [userRow(u)] };
    }
    if (q.startsWith('UPDATE users SET is_active = $1, updated_at = now() WHERE id = $2')) {
      const u = db.users.find((x) => x.id === params[1]);
      if (!u) return { rows: [] };
      u.is_active = params[0];
      return { rows: [userRow(u)] };
    }

    // ---------- courses ----------
    if (q.includes("FROM courses c JOIN users u ON u.id = c.teacher_id WHERE ($1 = ''")) {
      const [search, category] = params;
      const s = (search || '').toLowerCase();
      const rows = db.courses
        .filter((c) => {
          const matchesSearch =
            s === '' ||
            c.title.toLowerCase().includes(s) ||
            c.description.toLowerCase().includes(s) ||
            c.category.toLowerCase().includes(s);
          const matchesCategory = category === '' || c.category === category;
          return matchesSearch && matchesCategory;
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map(summary);
      return { rows };
    }
    if (q.startsWith('SELECT category, COUNT(*)::int AS count FROM courses')) {
      const map = new Map();
      for (const c of db.courses.filter((x) => x.is_published)) map.set(c.category, (map.get(c.category) || 0) + 1);
      return {
        rows: [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([category, count]) => ({ category, count })),
      };
    }
    if (q.includes('WHERE c.teacher_id = $1 ORDER BY c.created_at DESC')) {
      return { rows: db.courses.filter((c) => c.teacher_id === params[0]).map(summary) };
    }
    if (q.includes('FROM courses c JOIN users u ON u.id = c.teacher_id ORDER BY c.created_at DESC')) {
      return { rows: db.courses.map(summary) };
    }
    if (q.includes('c.is_published, c.teacher_id') && q.includes('WHERE c.id = $1')) {
      const c = db.courses.find((x) => x.id === params[0]);
      return { rows: c ? [summary(c)] : [] };
    }
    if (q.startsWith('SELECT id FROM enrollments WHERE student_id = $1 AND course_id = $2')) {
      const e = db.enrollments.find((x) => x.student_id === params[0] && x.course_id === params[1]);
      return { rows: e ? [{ id: e.id }] : [] };
    }
    if (q.includes('FROM lessons WHERE course_id = $1 ORDER BY position ASC')) {
      const hideContent = q.includes("''::text AS content");
      const rows = db.lessons
        .filter((l) => l.course_id === params[0])
        .sort((a, b) => a.position - b.position)
        .map((l) => ({
          id: l.id,
          title: l.title,
          position: l.position,
          duration_minutes: l.duration_minutes,
          content: hideContent ? '' : l.content,
          created_at: l.created_at,
          updated_at: l.updated_at,
        }));
      return { rows };
    }
    if (q.startsWith('INSERT INTO courses (title, description, category, level, teacher_id)')) {
      const c = addCourse({
        title: params[0],
        description: params[1],
        category: params[2],
        level: params[3],
        teacher_id: params[4],
      });
      return { rows: [courseRow(c)] };
    }
    if (q.startsWith('SELECT id, teacher_id FROM courses WHERE id = $1')) {
      const c = db.courses.find((x) => x.id === params[0]);
      return { rows: c ? [{ id: c.id, teacher_id: c.teacher_id }] : [] };
    }
    if (q.startsWith('UPDATE courses SET title = $1, description = $2, category = $3, level = $4, updated_at = now() WHERE id = $5')) {
      const c = db.courses.find((x) => x.id === params[4]);
      if (!c) return { rows: [] };
      Object.assign(c, { title: params[0], description: params[1], category: params[2], level: params[3] });
      return { rows: [courseRow(c)] };
    }
    if (q === 'DELETE FROM courses WHERE id = $1') {
      deleteCourse(params[0]);
      return { rows: [] };
    }
    if (q.includes('g.score::float8 AS score, g.feedback, g.updated_at AS grade_updated_at')) {
      const rows = db.enrollments
        .filter((e) => e.course_id === params[0])
        .map((e) => {
          const u = db.users.find((x) => x.id === e.student_id) || {};
          const g = db.grades.find((x) => x.enrollment_id === e.id);
          const lessonIds = db.lessons.filter((l) => l.course_id === e.course_id).map((l) => l.id);
          return {
            enrollment_id: e.id,
            enrolled_at: e.enrolled_at,
            student_id: u.id,
            name: u.name,
            email: u.email,
            lesson_count: lessonIds.length,
            completed_count: db.progress.filter((p) => p.enrollment_id === e.id && lessonIds.includes(p.lesson_id)).length,
            score: g ? g.score : null,
            feedback: g ? g.feedback : null,
            grade_updated_at: g ? g.updated_at : null,
          };
        })
        .sort((a, b) => b.enrolled_at.localeCompare(a.enrolled_at));
      return { rows };
    }

    // ---------- lessons ----------
    if (q.startsWith('SELECT COALESCE(MAX(position), 0) + 1 AS next FROM lessons WHERE course_id = $1')) {
      const max = db.lessons.filter((l) => l.course_id === params[0]).reduce((m, l) => Math.max(m, l.position), 0);
      return { rows: [{ next: max + 1 }] };
    }
    if (q.startsWith('INSERT INTO lessons (course_id, title, content, position, duration_minutes)')) {
      const l = addLesson({
        course_id: params[0],
        title: params[1],
        content: params[2],
        position: params[3],
        duration_minutes: params[4],
      });
      return { rows: [lessonRow(l)] };
    }
    if (q.startsWith('SELECT l.id, l.course_id, c.teacher_id FROM lessons l JOIN courses c')) {
      const l = db.lessons.find((x) => x.id === params[0]);
      const c = l ? db.courses.find((x) => x.id === l.course_id) : null;
      return { rows: l && c ? [{ id: l.id, course_id: l.course_id, teacher_id: c.teacher_id }] : [] };
    }
    if (q.startsWith('UPDATE lessons SET title = $1, content = $2, duration_minutes = $3, updated_at = now() WHERE id = $4')) {
      const l = db.lessons.find((x) => x.id === params[3]);
      if (!l) return { rows: [] };
      Object.assign(l, { title: params[0], content: params[1], duration_minutes: params[2] });
      return { rows: [lessonRow(l)] };
    }
    if (q === 'DELETE FROM lessons WHERE id = $1') {
      db.progress = db.progress.filter((p) => p.lesson_id !== params[0]);
      db.lessons = db.lessons.filter((l) => l.id !== params[0]);
      return { rows: [] };
    }

    // ---------- enrollments ----------
    if (q === 'SELECT id FROM courses WHERE id = $1 AND is_published = TRUE') {
      const c = db.courses.find((x) => x.id === params[0] && x.is_published);
      return { rows: c ? [{ id: c.id }] : [] };
    }
    if (q.startsWith('INSERT INTO enrollments (student_id, course_id) VALUES ($1, $2) ON CONFLICT (student_id, course_id) DO NOTHING')) {
      const e = addEnrollment(params[0], params[1]);
      return { rows: e ? [e] : [] };
    }
    if (q.includes('g.score::float8 AS score, g.feedback FROM enrollments e')) {
      const rows = db.enrollments
        .filter((e) => e.student_id === params[0])
        .map((e) => {
          const c = db.courses.find((x) => x.id === e.course_id) || {};
          const t = db.users.find((x) => x.id === c.teacher_id) || {};
          const g = db.grades.find((x) => x.enrollment_id === e.id);
          const lessonIds = db.lessons.filter((l) => l.course_id === c.id).map((l) => l.id);
          return {
            enrollment_id: e.id,
            enrolled_at: e.enrolled_at,
            course_id: c.id,
            title: c.title,
            description: c.description,
            category: c.category,
            level: c.level,
            teacher_name: t.name,
            lesson_count: lessonIds.length,
            completed_count: db.progress.filter((p) => p.enrollment_id === e.id && lessonIds.includes(p.lesson_id)).length,
            score: g ? g.score : null,
            feedback: g ? g.feedback : null,
          };
        })
        .sort((a, b) => b.enrolled_at.localeCompare(a.enrolled_at));
      return { rows };
    }
    if (q.startsWith('SELECT id, enrolled_at FROM enrollments WHERE student_id = $1 AND course_id = $2')) {
      const e = db.enrollments.find((x) => x.student_id === params[0] && x.course_id === params[1]);
      return { rows: e ? [{ id: e.id, enrolled_at: e.enrolled_at }] : [] };
    }
    if (q.startsWith('SELECT c.id, c.title, c.description, c.category, c.level, c.teacher_id, u.name AS teacher_name FROM courses c')) {
      const c = db.courses.find((x) => x.id === params[0]);
      const t = c ? db.users.find((x) => x.id === c.teacher_id) : null;
      return {
        rows: c
          ? [{ id: c.id, title: c.title, description: c.description, category: c.category, level: c.level, teacher_id: c.teacher_id, teacher_name: t ? t.name : 'Unknown' }]
          : [],
      };
    }
    if (q.includes('(lp.id IS NOT NULL) AS completed')) {
      const rows = db.lessons
        .filter((l) => l.course_id === params[0])
        .sort((a, b) => a.position - b.position)
        .map((l) => {
          const p = db.progress.find((x) => x.enrollment_id === params[1] && x.lesson_id === l.id);
          return {
            id: l.id,
            title: l.title,
            content: l.content,
            position: l.position,
            duration_minutes: l.duration_minutes,
            completed: Boolean(p),
            completed_at: p ? p.completed_at : null,
          };
        });
      return { rows };
    }
    if (q.startsWith('SELECT score::float8 AS score, feedback, updated_at FROM grades WHERE enrollment_id = $1')) {
      const g = db.grades.find((x) => x.enrollment_id === params[0]);
      return { rows: g ? [{ score: g.score, feedback: g.feedback, updated_at: g.updated_at }] : [] };
    }
    if (q.startsWith('SELECT id, student_id, course_id FROM enrollments WHERE id = $1')) {
      const e = db.enrollments.find((x) => x.id === params[0]);
      return { rows: e ? [{ id: e.id, student_id: e.student_id, course_id: e.course_id }] : [] };
    }
    if (q.startsWith('SELECT id FROM lessons WHERE id = $1 AND course_id = $2')) {
      const l = db.lessons.find((x) => x.id === params[0] && x.course_id === params[1]);
      return { rows: l ? [{ id: l.id }] : [] };
    }
    if (q.startsWith('INSERT INTO lesson_progress (enrollment_id, lesson_id) VALUES ($1, $2) ON CONFLICT (enrollment_id, lesson_id) DO NOTHING')) {
      const exists = db.progress.some((p) => p.enrollment_id === params[0] && p.lesson_id === params[1]);
      if (exists) return { rows: [] };
      const p = { id: randomUUID(), enrollment_id: params[0], lesson_id: params[1], completed_at: now() };
      db.progress.push(p);
      return { rows: [{ id: p.id }] };
    }
    if (q.startsWith('SELECT e.id, e.course_id, c.teacher_id FROM enrollments e JOIN courses c')) {
      const e = db.enrollments.find((x) => x.id === params[0]);
      const c = e ? db.courses.find((x) => x.id === e.course_id) : null;
      return { rows: e && c ? [{ id: e.id, course_id: e.course_id, teacher_id: c.teacher_id }] : [] };
    }
    if (q.startsWith('INSERT INTO grades (enrollment_id, score, feedback, graded_by)')) {
      let g = db.grades.find((x) => x.enrollment_id === params[0]);
      if (g) {
        Object.assign(g, { score: params[1], feedback: params[2], graded_by: params[3], updated_at: now() });
      } else {
        g = {
          id: randomUUID(),
          enrollment_id: params[0],
          score: params[1],
          feedback: params[2],
          graded_by: params[3],
          created_at: now(),
          updated_at: now(),
        };
        db.grades.push(g);
      }
      return { rows: [{ id: g.id, score: g.score, feedback: g.feedback, updated_at: g.updated_at }] };
    }

    // ---------- grades ----------
    if (q.startsWith('SELECT g.id, g.score::float8 AS score, g.feedback, g.created_at, g.updated_at,')) {
      const rows = db.grades
        .map((g) => {
          const e = db.enrollments.find((x) => x.id === g.enrollment_id);
          if (!e || e.student_id !== params[0]) return null;
          const c = db.courses.find((x) => x.id === e.course_id) || {};
          const t = db.users.find((x) => x.id === c.teacher_id) || {};
          return {
            id: g.id,
            score: g.score,
            feedback: g.feedback,
            created_at: g.created_at,
            updated_at: g.updated_at,
            course_id: c.id,
            course_title: c.title,
            category: c.category,
            teacher_name: t.name,
            enrollment_id: e.id,
          };
        })
        .filter(Boolean)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      return { rows };
    }

    // ---------- admin ----------
    if (q.includes('AS inactive_users')) {
      return {
        rows: [
          {
            users: db.users.length,
            teachers: db.users.filter((u) => u.role === 'teacher').length,
            students: db.users.filter((u) => u.role === 'student').length,
            admins: db.users.filter((u) => u.role === 'admin').length,
            inactive_users: db.users.filter((u) => !u.is_active).length,
            courses: db.courses.length,
            lessons: db.lessons.length,
            enrollments: db.enrollments.length,
            grades: db.grades.length,
          },
        ],
      };
    }

    throw new Error(`Unhandled SQL in fake pool: ${q}`);
  }

  return { query, db, addUser, addCourse, addLesson, addEnrollment };
}
