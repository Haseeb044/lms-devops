import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Landing from '../pages/Landing.jsx';
import Catalog from '../pages/Catalog.jsx';
import CourseDetail from '../pages/CourseDetail.jsx';
import NotFound from '../pages/NotFound.jsx';

const { mockApi, mockAuth } = vi.hoisted(() => ({
  mockApi: vi.fn(),
  mockAuth: {
    user: null,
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
  getToken: () => null,
  setToken: vi.fn(),
  ApiError: class ApiError extends Error {},
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => mockAuth,
}));

const course = {
  id: 'c1',
  title: 'DevOps Foundations',
  description: 'Learn DevOps practices, containers and CI/CD pipelines.',
  category: 'DevOps',
  level: 'Beginner',
  teacher_name: 'Sarah Teacher',
  lesson_count: 2,
  student_count: 4,
};

function renderInRouter(element, { path = '/', routes = [] } = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={element} />
        <Route path="/courses" element={<div data-testid="courses-stub">catalog</div>} />
        <Route path="/login" element={<div data-testid="login-stub">login</div>} />
        <Route path="/signup" element={<div data-testid="signup-stub">signup</div>} />
        <Route path="/dashboard" element={<div data-testid="dashboard-stub">dashboard</div>} />
        <Route path="/teacher" element={<div data-testid="teacher-stub">teacher</div>} />
        <Route path="/admin" element={<div data-testid="admin-stub">admin</div>} />
        <Route path="/learn/:courseId" element={<div data-testid="learn-stub">learn</div>} />
        {routes}
      </Routes>
    </MemoryRouter>
  );
}

describe('Landing page', () => {
  beforeEach(() => {
    mockApi.mockReset();
    mockAuth.user = null;
  });

  it('shows hero, featured courses and how it works for guests', async () => {
    mockApi.mockResolvedValue({ courses: [course] });
    renderInRouter(<Landing />);
    expect(screen.getByTestId('landing-hero')).toBeInTheDocument();
    expect(screen.getByTestId('how-it-works')).toBeInTheDocument();
    expect(await screen.findByTestId('course-card')).toBeInTheDocument();
    expect(screen.getByTestId('cta-signup')).toHaveAttribute('href', '/signup');
    expect(screen.getByTestId('cta-login')).toHaveAttribute('href', '/login');
    expect(screen.getByTestId('cta-browse')).toHaveAttribute('href', '/courses');
  });

  it('shows the dashboard call-to-action for authenticated users', async () => {
    mockAuth.user = { id: 'u1', name: 'Sam Student', role: 'student' };
    mockApi.mockResolvedValue({ courses: [] });
    renderInRouter(<Landing />);
    expect(await screen.findByTestId('featured-empty')).toBeInTheDocument();
    expect(screen.getByTestId('cta-dashboard')).toHaveAttribute('href', '/dashboard');
    expect(screen.queryByTestId('cta-signup')).not.toBeInTheDocument();
  });

  it('shows an error banner and retries loading featured courses', async () => {
    mockApi.mockRejectedValueOnce(new Error('Network down')).mockResolvedValueOnce({ courses: [course] });
    const user = userEvent.setup();
    renderInRouter(<Landing />);
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Network down');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('course-card')).toBeInTheDocument();
  });
});

describe('Catalog page', () => {
  beforeEach(() => {
    mockApi.mockReset();
    mockAuth.user = null;
    mockApi.mockImplementation((path) => {
      if (path === '/courses/categories') {
        return Promise.resolve({ categories: [{ category: 'DevOps', count: 1 }] });
      }
      if (path.includes('search=zzzz')) return Promise.resolve({ courses: [] });
      return Promise.resolve({ courses: [course] });
    });
  });

  it('searches, filters by category and shows the empty state', async () => {
    const user = userEvent.setup();
    renderInRouter(<Catalog />);
    expect(await screen.findByTestId('course-card')).toBeInTheDocument();
    expect(screen.getByTestId('catalog-count')).toHaveTextContent('1 course found');

    await user.type(screen.getByTestId('catalog-search'), 'DevOps');
    await waitFor(() =>
      expect(mockApi).toHaveBeenCalledWith('/courses?search=DevOps', { token: null })
    );

    await user.selectOptions(screen.getByTestId('catalog-category'), 'DevOps');
    await waitFor(() =>
      expect(mockApi).toHaveBeenCalledWith('/courses?search=DevOps&category=DevOps', { token: null })
    );

    await user.clear(screen.getByTestId('catalog-search'));
    await user.selectOptions(screen.getByTestId('catalog-category'), '');
    await user.type(screen.getByTestId('catalog-search'), 'zzzz');
    expect(await screen.findByTestId('catalog-empty')).toBeInTheDocument();
  });

  it('shows an error with retry when the catalog request fails', async () => {
    mockApi.mockImplementation((path) => {
      if (path === '/courses/categories') return Promise.resolve({ categories: [] });
      return Promise.reject(new Error('Catalog unavailable'));
    });
    const user = userEvent.setup();
    renderInRouter(<Catalog />);
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Catalog unavailable');
    mockApi.mockImplementation(() => Promise.resolve({ courses: [course] }));
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('course-card')).toBeInTheDocument();
  });
});

describe('CourseDetail page', () => {
  beforeEach(() => {
    mockApi.mockReset();
    mockAuth.user = { id: 's1', role: 'student', name: 'Sam Student' };
  });

  function detailCourse(overrides = {}) {
    return {
      course: {
        ...course,
        teacher_id: 't1',
        is_owner: false,
        can_view_content: false,
        enrolled: false,
        enrollment_id: null,
        lessons: [
          { id: 'l1', title: 'Lesson One', position: 1, duration_minutes: 10, content: '' },
          { id: 'l2', title: 'Lesson Two', position: 2, duration_minutes: 12, content: '' },
        ],
        ...overrides,
      },
    };
  }

  it('lets a student enroll and redirects to the course content', async () => {
    mockApi.mockImplementation((path, options) => {
      if (path === '/enrollments' && options && options.method === 'POST') {
        return Promise.resolve({ enrollment: { id: 'e1' } });
      }
      return Promise.resolve(detailCourse());
    });
    const user = userEvent.setup();
    renderInRouter(<CourseDetail />, {
      path: '/courses/c1',
      routes: [<Route key="detail" path="/courses/:id" element={<CourseDetail />} />],
    });
    expect(await screen.findByTestId('course-title')).toHaveTextContent('DevOps Foundations');
    expect(screen.getByTestId('course-description')).toHaveTextContent('Learn DevOps practices');
    expect(screen.getAllByTestId('lesson-item')).toHaveLength(2);
    await user.click(screen.getByTestId('enroll-button'));
    expect(await screen.findByTestId('learn-stub')).toBeInTheDocument();
    expect(mockApi).toHaveBeenCalledWith('/enrollments', { method: 'POST', body: { courseId: 'c1' } });
  });

  it('shows continue-learning for an enrolled student and handles enroll errors', async () => {
    mockApi.mockResolvedValue(detailCourse({ enrolled: true, enrollment_id: 'e1', can_view_content: true }));
    renderInRouter(<div />, {
      path: '/courses/c1',
      routes: [<Route key="detail" path="/courses/:id" element={<CourseDetail />} />],
    });
    expect(await screen.findByTestId('go-to-course')).toHaveAttribute('href', '/learn/c1');
    expect(screen.getByTestId('enrolled-badge')).toBeInTheDocument();
  });

  it('shows an enroll error when the enrollment request fails', async () => {
    mockApi.mockImplementation((path, options) => {
      if (path === '/enrollments' && options && options.method === 'POST') {
        return Promise.reject(new Error('Enrollment closed'));
      }
      return Promise.resolve(detailCourse());
    });
    const user = userEvent.setup();
    renderInRouter(<div />, {
      path: '/courses/c1',
      routes: [<Route key="detail" path="/courses/:id" element={<CourseDetail />} />],
    });
    await user.click(await screen.findByTestId('enroll-button'));
    expect(await screen.findByTestId('enroll-error')).toHaveTextContent('Enrollment closed');
  });

  it('shows login prompt for guests, manage link for the owner, and not-found errors', async () => {
    mockAuth.user = null;
    mockApi.mockResolvedValue(detailCourse());
    const first = renderInRouter(<div />, {
      path: '/courses/c1',
      routes: [<Route key="detail" path="/courses/:id" element={<CourseDetail />} />],
    });
    expect(await screen.findByTestId('enroll-login-link')).toHaveAttribute('href', '/login');
    first.unmount();

    mockAuth.user = { id: 't1', role: 'teacher' };
    mockApi.mockResolvedValue(detailCourse({ is_owner: true, can_view_content: true }));
    const second = renderInRouter(<div />, {
      path: '/courses/c1',
      routes: [<Route key="detail" path="/courses/:id" element={<CourseDetail />} />],
    });
    expect(await screen.findByRole('link', { name: 'Manage this course' })).toBeInTheDocument();
    expect(screen.queryByTestId('enroll-login-link')).not.toBeInTheDocument();
    second.unmount();

    mockApi.mockRejectedValue(new Error('Course not found'));
    renderInRouter(<div />, {
      path: '/courses/missing',
      routes: [<Route key="detail" path="/courses/:id" element={<CourseDetail />} />],
    });
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Course not found');
    expect(screen.getByRole('link', { name: 'Back to catalog' })).toBeInTheDocument();
  });
});

describe('NotFound page', () => {
  it('renders a 404 message with a link home', () => {
    renderInRouter(<NotFound />);
    expect(screen.getByTestId('not-found')).toBeInTheDocument();
    expect(screen.getByText('404')).toBeInTheDocument();
  });
});
