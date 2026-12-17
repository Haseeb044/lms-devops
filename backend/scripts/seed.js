/**
 * Idempotent LearnHub seed script.
 *
 * Creates one admin, one teacher, one student and sample courses with lessons.
 * All credentials come from the environment (Vault / Kubernetes Secret / .env).
 * No passwords are hardcoded in this file.
 */
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db.js';

const SAMPLE_COURSES = [
  {
    title: 'Web Development Fundamentals',
    description:
      'Start your web journey with HTML, CSS and JavaScript. Build responsive pages and learn how the browser renders them.',
    category: 'Web Development',
    level: 'Beginner',
    lessons: [
      { title: 'How the Web Works', content: 'Clients send HTTP requests, servers respond, and browsers render HTML, CSS and JavaScript into pages.', durationMinutes: 15 },
      { title: 'HTML Structure', content: 'Semantic HTML gives meaning to content. Use headings, lists, forms and landmarks to structure pages.', durationMinutes: 20 },
      { title: 'CSS Layouts with Flexbox', content: 'Flexbox aligns items along a main and cross axis. Use gap, justify-content and align-items for responsive layouts.', durationMinutes: 25 },
      { title: 'JavaScript Essentials', content: 'Variables, functions, arrays, objects and events are the building blocks of interactive web pages.', durationMinutes: 30 },
    ],
  },
  {
    title: 'DevOps Foundations',
    description:
      'Understand the culture and practices behind DevOps: automation, continuous integration, containers and observability.',
    category: 'DevOps',
    level: 'Beginner',
    lessons: [
      { title: 'What is DevOps?', content: 'DevOps is a set of practices that shorten the feedback loop between development and operations.', durationMinutes: 12 },
      { title: 'Containers and Images', content: 'Containers package an application with its dependencies so it runs the same everywhere.', durationMinutes: 20 },
      { title: 'CI/CD Pipelines', content: 'Continuous integration merges and tests code often; continuous delivery deploys every verified change.', durationMinutes: 18 },
    ],
  },
  {
    title: 'Cloud Computing with AWS',
    description:
      'Learn core AWS building blocks: IAM, VPC networking, EC2 compute, EBS storage and Elastic IP addresses.',
    category: 'Cloud',
    level: 'Intermediate',
    lessons: [
      { title: 'AWS Global Infrastructure', content: 'Regions contain isolated Availability Zones connected by low-latency networks.', durationMinutes: 15 },
      { title: 'Virtual Private Clouds', content: 'A VPC is your isolated network. Public subnets route to an Internet Gateway.', durationMinutes: 22 },
      { title: 'EC2 and Security Groups', content: 'EC2 provides virtual servers; security groups act as stateful virtual firewalls.', durationMinutes: 25 },
    ],
  },
];

function requireEnv(env, names) {
  const missing = names.filter((n) => !env[n] || env[n].trim() === '');
  if (missing.length > 0) {
    throw new Error(`Missing seed environment variables: ${missing.join(', ')}`);
  }
}

async function upsertUser(client, { name, email, password, role, rounds }) {
  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, rounds);
  const { rows } = await client.query(
    `INSERT INTO users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, TRUE)
     ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, is_active = TRUE, updated_at = now()
     RETURNING id, email, role`,
    [name.trim(), normalizedEmail, passwordHash, role]
  );
  return rows[0];
}

async function upsertCourse(client, teacherId, course) {
  const existing = await client.query('SELECT id FROM courses WHERE teacher_id = $1 AND title = $2', [
    teacherId,
    course.title,
  ]);
  let courseId;
  if (existing.rows[0]) {
    courseId = existing.rows[0].id;
    await client.query(
      'UPDATE courses SET description = $1, category = $2, level = $3, is_published = TRUE, updated_at = now() WHERE id = $4',
      [course.description, course.category, course.level, courseId]
    );
  } else {
    const inserted = await client.query(
      `INSERT INTO courses (title, description, category, level, teacher_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [course.title, course.description, course.category, course.level, teacherId]
    );
    courseId = inserted.rows[0].id;
  }
  for (let i = 0; i < course.lessons.length; i += 1) {
    const lesson = course.lessons[i];
    const found = await client.query('SELECT id FROM lessons WHERE course_id = $1 AND title = $2', [courseId, lesson.title]);
    if (found.rows[0]) {
      await client.query('UPDATE lessons SET content = $1, duration_minutes = $2, updated_at = now() WHERE id = $3', [
        lesson.content,
        lesson.durationMinutes,
        found.rows[0].id,
      ]);
    } else {
      await client.query(
        `INSERT INTO lessons (course_id, title, content, position, duration_minutes)
         VALUES ($1, $2, $3, $4, $5)`,
        [courseId, lesson.title, lesson.content, i + 1, lesson.durationMinutes]
      );
    }
  }
  return courseId;
}

async function main() {
  const env = process.env;
  const cfg = loadConfig(env);
  requireEnv(env, [
    'DATABASE_URL',
    'SEED_ADMIN_EMAIL',
    'SEED_ADMIN_PASSWORD',
    'SEED_TEACHER_EMAIL',
    'SEED_TEACHER_PASSWORD',
    'SEED_STUDENT_EMAIL',
    'SEED_STUDENT_PASSWORD',
  ]);
  const pool = createPool(cfg.databaseUrl);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const admin = await upsertUser(client, {
      name: env.SEED_ADMIN_NAME || 'LearnHub Admin',
      email: env.SEED_ADMIN_EMAIL,
      password: env.SEED_ADMIN_PASSWORD,
      role: 'admin',
      rounds: cfg.bcryptRounds,
    });
    const teacher = await upsertUser(client, {
      name: env.SEED_TEACHER_NAME || 'LearnHub Teacher',
      email: env.SEED_TEACHER_EMAIL,
      password: env.SEED_TEACHER_PASSWORD,
      role: 'teacher',
      rounds: cfg.bcryptRounds,
    });
    const student = await upsertUser(client, {
      name: env.SEED_STUDENT_NAME || 'LearnHub Student',
      email: env.SEED_STUDENT_EMAIL,
      password: env.SEED_STUDENT_PASSWORD,
      role: 'student',
      rounds: cfg.bcryptRounds,
    });

    const courseIds = [];
    for (const course of SAMPLE_COURSES) {
      courseIds.push(await upsertCourse(client, teacher.id, course));
    }

    // Enroll the demo student in the first two courses (idempotent)
    const enrollments = [];
    for (const courseId of courseIds.slice(0, 2)) {
      const inserted = await client.query(
        `INSERT INTO enrollments (student_id, course_id) VALUES ($1, $2)
         ON CONFLICT (student_id, course_id) DO UPDATE SET student_id = EXCLUDED.student_id
         RETURNING id, course_id`,
        [student.id, courseId]
      );
      enrollments.push(inserted.rows[0]);
    }

    // Mark the first lesson of the first course complete and add a sample grade
    const firstLesson = await client.query(
      'SELECT id FROM lessons WHERE course_id = $1 ORDER BY position ASC LIMIT 1',
      [courseIds[0]]
    );
    if (firstLesson.rows[0]) {
      await client.query(
        `INSERT INTO lesson_progress (enrollment_id, lesson_id) VALUES ($1, $2)
         ON CONFLICT (enrollment_id, lesson_id) DO NOTHING`,
        [enrollments[0].id, firstLesson.rows[0].id]
      );
    }
    await client.query(
      `INSERT INTO grades (enrollment_id, score, feedback, graded_by) VALUES ($1, $2, $3, $4)
       ON CONFLICT (enrollment_id) DO UPDATE SET score = EXCLUDED.score, feedback = EXCLUDED.feedback, graded_by = EXCLUDED.graded_by`,
      [enrollments[0].id, 92, 'Excellent start - keep up the good work!', teacher.id]
    );

    await client.query('COMMIT');
    console.log(
      `Seed complete: admin=${admin.email} teacher=${teacher.email} student=${student.email} courses=${courseIds.length}`
    );
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
