import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Profile from '../pages/Profile.jsx';
import TeacherDashboard from '../pages/teacher/TeacherDashboard.jsx';
import NewCourse from '../pages/teacher/NewCourse.jsx';
import ManageCourse from '../pages/teacher/ManageCourse.jsx';
import AdminDashboard from '../pages/admin/AdminDashboard.jsx';
import AdminUsers from '../pages/admin/AdminUsers.jsx';
import AdminCourses from '../pages/admin/AdminCourses.jsx';

const { mockApi, mockAuth } = vi.hoisted(() => ({
  mockApi: vi.fn(),
  mockAuth: {
    user: { id: 'a1', name: 'LearnHub Admin', email: 'admin@learnhub.local', role: 'admin', bio: '' },
    loading: false,
    login: vi.fn(),
    signup: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    setUser: vi.fn(),
  },
}));

vi.mock('../api.js', () => ({
  api: (...args) => mockApi(...args),
  getToken: () => 'token',
  setToken: vi.fn(),
  ApiError: class ApiError extends Error {},
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => mockAuth,
}));

function renderAt(element, { path = '/', extraRoutes = [] } = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={element} />
        {extraRoutes}
      </Routes>
    </MemoryRouter>
  );
}

const teacherCourse = {
  id: 'c1',
  title: 'Kubernetes Basics',
  description: 'Pods, deployments and services for beginners.',
  category: 'DevOps',
  level: 'Beginner',
  teacher_name: 'Sarah Teacher',
  lesson_count: 2,
  student_count: 3,
  is_owner: true,
  can_view_content: true,
  lessons: [
    { id: 'l1', title: 'Pods', content: 'Pod content', duration_minutes: 10, position: 1 },
    { id: 'l2', title: 'Deployments', content: 'Deployment content', duration_minutes: 15, position: 2 },
  ],
};

const studentRow = {
  enrollment_id: 'e1',
  enrolled_at: '2026-02-01T10:00:00.000Z',
  student_id: 's1',
  name: 'Flow Student',
  email: 'flow@example.com',
  lesson_count: 2,
  completed_count: 1,
  score: null,
  feedback: null,
  grade_updated_at: null,
};

describe('Profile page', () => {
  beforeEach(() => {
    mockApi.mockReset();
    mockAuth.user = { id: 'a1', name: 'LearnHub Admin', email: 'admin@learnhub.local', role: 'admin', bio: 'Old bio' };
    mockAuth.setUser.mockReset();
  });

  it('updates profile details and changes the password', async () => {
    mockApi.mockImplementation((path, options) => {
      if (path === '/profile' && options && options.method === 'PUT') {
        return Promise.resolve({ user: { ...mockAuth.user, name: 'New Name', bio: 'New bio' } });
      }
      if (path === '/profile/password') return Promise.resolve({ message: 'ok' });
      return Promise.reject(new Error(`unexpected ${path}`));
    });
    const user = userEvent.setup();
    renderAt(<Profile />);
    expect(screen.getByTestId('profile-name')).toHaveValue('LearnHub Admin');

    await user.clear(screen.getByTestId('profile-name'));
    await user.type(screen.getByTestId('profile-name'), 'New Name');
    await user.clear(screen.getByTestId('profile-bio'));
    await user.type(screen.getByTestId('profile-bio'), 'New bio');
    await user.click(screen.getByTestId('profile-save'));
    expect(await screen.findByTestId('profile-success')).toHaveTextContent('Profile updated successfully');
    expect(mockAuth.setUser).toHaveBeenCalledWith(expect.objectContaining({ name: 'New Name' }));

    await user.type(screen.getByTestId('current-password'), 'OldPassword123');
    await user.type(screen.getByTestId('new-password'), 'NewPassword456');
    await user.click(screen.getByTestId('password-submit'));
    expect(await screen.findByTestId('password-success')).toHaveTextContent('Password changed successfully');
  });

  it('validates inputs and shows API errors', async () => {
    mockApi.mockRejectedValue(new Error('Current password is incorrect'));
    const user = userEvent.setup();
    renderAt(<Profile />);
    await user.clear(screen.getByTestId('profile-name'));
    await user.type(screen.getByTestId('profile-name'), 'X');
    await user.click(screen.getByTestId('profile-save'));
    expect(await screen.findByTestId('profile-error')).toHaveTextContent('Name must be at least 2 characters');

    await user.type(screen.getByTestId('current-password'), 'WrongPass1');
    await user.type(screen.getByTestId('new-password'), 'short');
    await user.click(screen.getByTestId('password-submit'));
    expect(await screen.findByTestId('password-error')).toHaveTextContent('at least 8 characters');

    await user.clear(screen.getByTestId('new-password'));
    await user.type(screen.getByTestId('new-password'), 'NewPassword456');
    await user.click(screen.getByTestId('password-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('password-error')).toHaveTextContent('Current password is incorrect')
    );
  });
});

describe('TeacherDashboard page', () => {
  beforeEach(() => {
    mockApi.mockReset();
    mockAuth.user = { id: 't1', name: 'Sarah Teacher', email: 'teacher@learnhub.local', role: 'teacher', bio: '' };
  });

  it('lists teacher courses and deletes one after confirmation', async () => {
    let deleted = false;
    mockApi.mockImplementation((path, options) => {
      if (path === '/courses/mine') return Promise.resolve({ courses: deleted ? [] : [teacherCourse] });
      if (path === '/courses/c1' && options && options.method === 'DELETE') {
        deleted = true;
        return Promise.resolve(null);
      }
      return Promise.reject(new Error(`unexpected ${path}`));
    });
    const user = userEvent.setup();
    renderAt(<TeacherDashboard />);
    expect(await screen.findByTestId('teacher-course-row')).toHaveTextContent('Kubernetes Basics');
    expect(screen.getByTestId('teacher-stat-courses')).toHaveTextContent('1');
    expect(screen.getByTestId('teacher-course-manage')).toHaveAttribute('href', '/teacher/courses/c1');

    await user.click(screen.getByTestId('teacher-course-delete'));
    await user.click(await screen.findByTestId('teacher-course-delete-confirm'));
    expect(await screen.findByTestId('teacher-empty')).toBeInTheDocument();
    expect(mockApi).toHaveBeenCalledWith('/courses/c1', { method: 'DELETE' });
  });

  it('shows an error banner when loading fails', async () => {
    mockApi.mockRejectedValue(new Error('Courses failing'));
    renderAt(<TeacherDashboard />);
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Courses failing');
  });
});

describe('NewCourse and ManageCourse pages', () => {
  beforeEach(() => {
    mockApi.mockReset();
    mockAuth.user = { id: 't1', name: 'Sarah Teacher', email: 'teacher@learnhub.local', role: 'teacher', bio: '' };
  });

  it('creates a new course and navigates back to the teacher dashboard', async () => {
    mockApi.mockResolvedValue({ course: { id: 'c9' } });
    const user = userEvent.setup();
    renderAt(<div />, {
      path: '/teacher/courses/new',
      extraRoutes: [
        <Route key="new" path="/teacher/courses/new" element={<NewCourse />} />,
        <Route key="teacher" path="/teacher" element={<div data-testid="teacher-stub">teacher</div>} />,
      ],
    });
    await user.type(screen.getByTestId('course-title-input'), 'Linux for DevOps');
    await user.type(screen.getByTestId('course-description-input'), 'A practical introduction to Linux administration.');
    await user.type(screen.getByTestId('course-category-input'), 'Linux');
    await user.click(screen.getByTestId('course-submit'));
    expect(await screen.findByTestId('teacher-stub')).toBeInTheDocument();
    expect(mockApi).toHaveBeenCalledWith('/courses', {
      method: 'POST',
      body: {
        title: 'Linux for DevOps',
        description: 'A practical introduction to Linux administration.',
        category: 'Linux',
        level: 'Beginner',
      },
    });
  });

  it('edits a course, adds and deletes lessons, and grades a student', async () => {
    let graded = false;
    mockApi.mockImplementation((path, options = {}) => {
      if (path === '/courses/c1' && options.method === 'PUT') {
        return Promise.resolve({ course: { ...teacherCourse, title: 'Kubernetes Updated' } });
      }
      if (path === '/courses/c1/lessons' && options.method === 'POST') {
        return Promise.resolve({ lesson: { id: 'l3' } });
      }
      if (path === '/lessons/l1' && options.method === 'DELETE') return Promise.resolve(null);
      if (path === '/enrollments/e1/grade' && options.method === 'PUT') {
        graded = true;
        return Promise.resolve({ grade: { id: 'g1', score: options.body.score, feedback: options.body.feedback, updated_at: 'now' } });
      }
      if (path === '/courses/c1') {
        return Promise.resolve({
          course: {
            ...teacherCourse,
            lessons: graded
              ? teacherCourse.lessons
              : teacherCourse.lessons,
          },
        });
      }
      if (path === '/courses/c1/students') {
        return Promise.resolve({
          students: [graded ? { ...studentRow, score: 85, feedback: 'Good work', grade_updated_at: '2026-02-03T10:00:00.000Z' } : studentRow],
        });
      }
      return Promise.reject(new Error(`unexpected ${path}`));
    });
    const user = userEvent.setup();
    renderAt(<div />, {
      path: '/teacher/courses/c1',
      extraRoutes: [<Route key="manage" path="/teacher/courses/:id" element={<ManageCourse />} />],
    });
    expect(await screen.findByTestId('manage-course')).toBeInTheDocument();
    expect(screen.getAllByTestId('lesson-row')).toHaveLength(2);

    // Edit course
    await user.clear(screen.getByTestId('course-title-input'));
    await user.type(screen.getByTestId('course-title-input'), 'Kubernetes Updated');
    await user.click(screen.getByTestId('course-submit'));
    expect(await screen.findByTestId('course-form-success')).toBeInTheDocument();
    expect(mockApi).toHaveBeenCalledWith('/courses/c1', {
      method: 'PUT',
      body: expect.objectContaining({ title: 'Kubernetes Updated' }),
    });

    // Validation error for new lesson
    await user.click(screen.getByTestId('lesson-submit'));
    expect(await screen.findByTestId('lesson-error')).toHaveTextContent('at least 2 characters');

    // Add lesson
    await user.type(screen.getByTestId('lesson-title-input'), 'Services');
    await user.type(screen.getByTestId('lesson-content-input'), 'How services expose pods.');
    await user.click(screen.getByTestId('lesson-submit'));
    await waitFor(() =>
      expect(mockApi).toHaveBeenCalledWith('/courses/c1/lessons', {
        method: 'POST',
        body: { title: 'Services', content: 'How services expose pods.', durationMinutes: 10 },
      })
    );

    // Delete lesson
    await user.click(screen.getAllByTestId('lesson-delete')[0]);
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/lessons/l1', { method: 'DELETE' }));

    // Grade validation and save
    const row = await waitFor(() => {
      const el = document.querySelector('[data-testid="student-row"]');
      if (!el) throw new Error('row not ready');
      return el;
    });
    await user.click(within(row).getByTestId('grade-save'));
    expect(await within(row).findByTestId('grade-error')).toHaveTextContent('Enter a score');

    await user.type(within(row).getByTestId('grade-input'), '120');
    await user.click(within(row).getByTestId('grade-save'));
    expect(await within(row).findByTestId('grade-error')).toHaveTextContent('between 0 and 100');

    await user.clear(within(row).getByTestId('grade-input'));
    await user.type(within(row).getByTestId('grade-input'), '85');
    await user.type(within(row).getByTestId('grade-feedback'), 'Good work');
    await user.click(within(row).getByTestId('grade-save'));
    expect(await within(row).findByTestId('grade-saved')).toHaveTextContent('Grade saved');
    expect(mockApi).toHaveBeenCalledWith('/enrollments/e1/grade', {
      method: 'PUT',
      body: { score: 85, feedback: 'Good work' },
    });
    expect(within(row).getByTestId('student-current-grade')).toHaveTextContent('85%');
  });

  it('shows an error when the course cannot be loaded', async () => {
    mockApi.mockRejectedValue(new Error('Course not found'));
    renderAt(<div />, {
      path: '/teacher/courses/missing',
      extraRoutes: [<Route key="manage" path="/teacher/courses/:id" element={<ManageCourse />} />],
    });
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Course not found');
  });
});

describe('Admin pages', () => {
  const stats = {
    users: 10,
    teachers: 3,
    students: 6,
    admins: 1,
    inactive_users: 1,
    courses: 4,
    lessons: 12,
    enrollments: 8,
    grades: 5,
  };

  beforeEach(() => {
    mockApi.mockReset();
    mockAuth.user = { id: 'a1', name: 'LearnHub Admin', email: 'admin@learnhub.local', role: 'admin', bio: '' };
  });

  it('shows admin dashboard statistics', async () => {
    mockApi.mockResolvedValue({ stats });
    renderAt(<AdminDashboard />);
    expect(await screen.findByTestId('admin-dashboard')).toBeInTheDocument();
    expect(await screen.findByTestId('stat-users')).toHaveTextContent('10');
    expect(screen.getByTestId('stat-teachers')).toHaveTextContent('3');
    expect(screen.getByTestId('stat-students')).toHaveTextContent('6');
    expect(screen.getByTestId('stat-courses')).toHaveTextContent('4');
    expect(screen.getByTestId('stat-enrollments')).toHaveTextContent('8');
    expect(screen.getByTestId('admin-manage-users')).toHaveAttribute('href', '/admin/users');
  });

  it('creates users, toggles status and validates the user form', async () => {
    let users = [
      { id: 'a1', name: 'LearnHub Admin', email: 'admin@learnhub.local', role: 'admin', isActive: true, createdAt: '2026-01-01T00:00:00Z' },
    ];
    const created = [];
    mockApi.mockImplementation((path, options = {}) => {
      if (path === '/users' && (!options.method || options.method === 'GET')) return Promise.resolve({ users });
      if (path === '/users' && options.method === 'POST') {
        const newUser = {
          id: 'u2',
          name: options.body.name,
          email: options.body.email,
          role: options.body.role,
          isActive: true,
          createdAt: '2026-02-01T00:00:00Z',
        };
        created.push(options.body);
        users = [newUser, ...users];
        return Promise.resolve({ user: newUser });
      }
      if (path.startsWith('/users/') && options.method === 'PATCH') {
        users = users.map((u) => (u.id === path.split('/')[2] ? { ...u, isActive: options.body.isActive } : u));
        return Promise.resolve({ user: users.find((u) => u.id === path.split('/')[2]) });
      }
      return Promise.reject(new Error(`unexpected ${path}`));
    });
    const user = userEvent.setup();
    renderAt(<AdminUsers />);
    expect(await screen.findByTestId('user-row')).toHaveTextContent('admin@learnhub.local');

    // Validation
    await user.click(screen.getByTestId('new-user-submit'));
    expect(await screen.findByTestId('user-form-error')).toHaveTextContent('at least 2 characters');

    // Create teacher
    await user.type(screen.getByTestId('new-user-name'), 'New Teacher');
    await user.type(screen.getByTestId('new-user-email'), 'new.teacher@example.com');
    await user.type(screen.getByTestId('new-user-password'), 'TeacherPass123');
    await user.click(screen.getByTestId('new-user-submit'));
    expect(await screen.findByTestId('user-form-success')).toHaveTextContent('new.teacher@example.com');
    expect(created[0]).toEqual({ name: 'New Teacher', email: 'new.teacher@example.com', password: 'TeacherPass123', role: 'teacher' });

    const newRow = () => document.querySelector('[data-testid="user-row"][data-email="new.teacher@example.com"]');
    await waitFor(() => expect(newRow()).not.toBeNull());
    expect(within(newRow()).getByTestId('user-role-badge')).toHaveTextContent('teacher');

    // Deactivate then activate
    await user.click(within(newRow()).getByTestId('user-toggle'));
    await waitFor(() => expect(newRow().getAttribute('data-active')).toBe('false'));
    expect(within(newRow()).getByTestId('user-status')).toHaveTextContent('Inactive');
    await user.click(within(newRow()).getByTestId('user-toggle'));
    await waitFor(() => expect(newRow().getAttribute('data-active')).toBe('true'));

    // Self row toggle is disabled
    const adminRow = document.querySelector('[data-testid="user-row"][data-email="admin@learnhub.local"]');
    expect(within(adminRow).getByTestId('user-toggle')).toBeDisabled();
  });

  it('lists admin courses and deletes one after confirmation', async () => {
    let deleted = false;
    mockApi.mockImplementation((path, options = {}) => {
      if (path === '/admin/courses') {
        return Promise.resolve({
          courses: deleted ? [] : [{ ...teacherCourse, teacher_name: 'Sarah Teacher' }],
        });
      }
      if (path === '/courses/c1' && options.method === 'DELETE') {
        deleted = true;
        return Promise.resolve(null);
      }
      return Promise.reject(new Error(`unexpected ${path}`));
    });
    const user = userEvent.setup();
    renderAt(<AdminCourses />);
    expect(await screen.findByTestId('admin-course-row')).toHaveTextContent('Kubernetes Basics');
    await user.click(screen.getByTestId('admin-course-delete'));
    await user.click(await screen.findByTestId('admin-course-delete-confirm'));
    expect(await screen.findByTestId('admin-courses-empty')).toBeInTheDocument();
    expect(mockApi).toHaveBeenCalledWith('/courses/c1', { method: 'DELETE' });
  });

  it('shows error banners on admin pages', async () => {
    mockApi.mockRejectedValueOnce(new Error('Stats failed'));
    const first = renderAt(<AdminDashboard />);
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Stats failed');
    first.unmount();

    mockApi.mockRejectedValueOnce(new Error('Users failed'));
    const second = renderAt(<AdminUsers />);
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Users failed');
    second.unmount();

    mockApi.mockRejectedValueOnce(new Error('Admin courses failed'));
    renderAt(<AdminCourses />);
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Admin courses failed');
  });
});
