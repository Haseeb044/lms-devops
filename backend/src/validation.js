import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Invalid email address')
  .max(254, 'Email is too long');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const uuidSchema = z.string().uuid('Invalid identifier');

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long'),
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Password is required').max(72),
  })
  .strict();

export const profileUpdateSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long'),
    bio: z.string().trim().max(500, 'Bio must be at most 500 characters').optional().default(''),
  })
  .strict();

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(72),
    newPassword: passwordSchema,
  })
  .strict();

export const courseSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120, 'Title is too long'),
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(2000, 'Description is too long'),
    category: z
      .string()
      .trim()
      .min(2, 'Category must be at least 2 characters')
      .max(40, 'Category is too long')
      .optional()
      .default('General'),
    level: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional().default('Beginner'),
  })
  .strict();

export const lessonSchema = z
  .object({
    title: z.string().trim().min(2, 'Title must be at least 2 characters').max(150, 'Title is too long'),
    content: z
      .string()
      .trim()
      .min(1, 'Content is required')
      .max(20000, 'Content is too long'),
    durationMinutes: z.coerce
      .number()
      .int('Duration must be a whole number')
      .min(1, 'Duration must be at least 1 minute')
      .max(600, 'Duration must be at most 600 minutes')
      .optional()
      .default(10),
  })
  .strict();

export const gradeSchema = z
  .object({
    score: z.coerce
      .number()
      .min(0, 'Score must be between 0 and 100')
      .max(100, 'Score must be between 0 and 100'),
    feedback: z.string().trim().max(1000, 'Feedback must be at most 1000 characters').optional().default(''),
  })
  .strict();

export const enrollSchema = z.object({ courseId: uuidSchema }).strict();

export const createUserSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long'),
    email: emailSchema,
    password: passwordSchema,
    role: z.enum(['student', 'teacher', 'admin']).optional().default('teacher'),
  })
  .strict();

export const statusSchema = z.object({ isActive: z.boolean() }).strict();

export const idParamSchema = z.object({ id: uuidSchema });
export const courseIdParamSchema = z.object({ courseId: uuidSchema });
export const enrollmentLessonParamSchema = z.object({
  enrollmentId: uuidSchema,
  lessonId: uuidSchema,
});
export const enrollmentParamSchema = z.object({ enrollmentId: uuidSchema });
export const courseListQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  category: z.string().trim().max(40).optional().default(''),
  role: z.string().trim().max(20).optional().default(''),
});
