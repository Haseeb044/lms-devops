import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import StudentDashboard from '../pages/student/Dashboard.jsx';
import MyCourses from '../pages/student/MyCourses.jsx';
import Learn from '../pages/student/Learn.jsx';
import Grades from '../pages/student/Grades.jsx';

const { mockApi, mockAuth } = vi.hoisted(() => ({
  mockApi: vi.fn(),
  mockAuth: {
    user: { id: 's1', name: 'Sam Student', role: 'student' },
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

const enrollment = {
  enrollment_id: 'e1',
  course_id: 'c1',
  title: 'DevOps Foundations',
  description: 'Containers, CI/CD and observability for beginners.',
  category: 'DevOps',
  level: 'Beginner',
  teacher_name: 'Sarah Teacher',
  lesson_count: 4,
  completed_count: 1,
  score: 92,
  feedback: 'Excellent start',
  enrolled_at: '2026-01-10T10:00:00.000Z',
};

function renderWithRouter(element, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={element} />
        <Route path="/learn/:courseId" element={element} />
        <Route path="/my-courses" element={<div data-testid="my-courses-stub">my courses</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('StudentDashboard', () => {
  beforeEach(() => {
    mockApi.mockReset();
  });

  it('shows enrolled courses, progress and recent grades', async () => {
    mockApi.mockImplementation((path) => {
      if (path === '/enrollments/me') return Promise.resolve({ enrollments: [enrollment] });
      if (path === '/grades/me') {
        return Promise.resolve({
          grades: [
            { id: 'g1', course_title: 'DevOps Foundations', teacher_name: 'Sarah Teacher', score: 92, feedback: 'Great' },
          ],
        });
      }
      return Promise.reject(new Error(`unexpected ${path}`));
    });
    renderWithRouter(<StudentDashboard />);
    expect(await screen.findByTestId('student-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('stat-enrolled')).toHaveTextContent('1');
    expect(screen.getByTestId('stat-completed-lessons')).toHaveTextContent('1');
    expect(screen.getByTestId('stat-avg-grade')).toHaveTextContent('92%');
    expect(screen.getByTestId('stat-grades')).toHaveTextContent('1');
    expect(screen.getByTestId('enrolled-course-card')).toHaveTextContent('DevOps Foundations');
    expect(screen.getByTestId('progress-percent')).toHaveTextContent('25%');
    expect(screen.getByTestId('recent-grade-row')).toHaveTextContent('DevOps Foundations');
  });

  it('shows empty states and handles errors', async () => {
    mockApi.mockImplementation((path) => {
      if (path === '/enrollments/me') return Promise.resolve({ enrollments: [] });
      return Promise.resolve({ grades: [] });
    });
    const first = renderWithRouter(<StudentDashboard />);
    expect(await screen.findByTestId('dashboard-empty')).toBeInTheDocument();
    expect(screen.getByText('No grades yet. Complete a course to receive a grade.')).toBeInTheDocument();
    first.unmount();

    mockApi.mockRejectedValue(new Error('Dashboard unavailable'));
    renderWithRouter(<StudentDashboard />);
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Dashboard unavailable');
  });
});

describe('MyCourses page', () => {
  beforeEach(() => {
    mockApi.mockReset();
  });

  it('lists enrolled courses with progress', async () => {
    mockApi.mockResolvedValue({ enrollments: [enrollment] });
    renderWithRouter(<MyCourses />);
    expect(await screen.findByTestId('my-course-card')).toHaveTextContent('DevOps Foundations');
    expect(screen.getByTestId('progress-percent')).toHaveTextContent('25%');
    expect(screen.getByTestId('my-course-open')).toHaveAttribute('href', '/learn/c1');
  });

  it('shows the empty state and error state', async () => {
    mockApi.mockResolvedValueOnce({ enrollments: [] });
    const first = renderWithRouter(<MyCourses />);
    expect(await screen.findByTestId('my-courses-empty')).toBeInTheDocument();
    first.unmount();

    mockApi.mockRejectedValueOnce(new Error('My courses failed'));
    renderWithRouter(<MyCourses />);
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('My courses failed');
  });
});

describe('Learn page', () => {
  beforeEach(() => {
    mockApi.mockReset();
  });

  function contentData(allCompleted = false) {
    return {
      enrollment: { id: 'e1', enrolled_at: '2026-01-10T10:00:00.000Z' },
      course: {
        id: 'c1',
        title: 'DevOps Foundations',
        description: 'Containers, CI/CD and observability.',
        category: 'DevOps',
        level: 'Beginner',
        teacher_name: 'Sarah Teacher',
      },
      lessons: [
        { id: 'l1', title: 'Lesson One', duration_minutes: 10, content: 'First lesson body', completed: allCompleted ? false : false },
        { id: 'l2', title: 'Lesson Two', duration_minutes: 12, content: 'Second lesson body', completed: true },
      ],
      grade: { score: 88, feedback: 'Nice work' },
    };
  }

  it('shows lessons, progress and grade, and marks a lesson complete', async () => {
    let completed = false;
    mockApi.mockImplementation((path, options) => {
      if (path === '/enrollments/e1/lessons/l1/complete' && options && options.method === 'POST') {
        completed = true;
        return Promise.resolve({ completed: true });
      }
      if (path === '/enrollments/me/c1') {
        const data = contentData();
        data.lessons[0].completed = completed;
        return Promise.resolve(data);
      }
      return Promise.reject(new Error(`unexpected ${path}`));
    });
    const user = userEvent.setup();
    renderWithRouter(<Learn />, '/learn/c1');
    expect(await screen.findByTestId('learn-course-title')).toHaveTextContent('DevOps Foundations');
    expect(screen.getByTestId('learn-grade')).toHaveTextContent('88%');
    expect(screen.getByTestId('progress-percent')).toHaveTextContent('50%');
    expect(screen.getAllByTestId('lesson-row')).toHaveLength(2);
    expect(screen.getAllByTestId('lesson-completed')).toHaveLength(1);
    expect(screen.getByText('Teacher feedback:')).toBeInTheDocument();

    await user.click(screen.getByTestId('lesson-complete'));
    await waitFor(() => expect(screen.getByTestId('progress-percent')).toHaveTextContent('100%'));
    expect(screen.getAllByTestId('lesson-completed')).toHaveLength(2);
    expect(mockApi).toHaveBeenCalledWith('/enrollments/e1/lessons/l1/complete', { method: 'POST' });
  });

  it('shows an action error when completing a lesson fails', async () => {
    mockApi.mockImplementation((path, options) => {
      if (options && options.method === 'POST') return Promise.reject(new Error('Progress update failed'));
      return Promise.resolve({ ...contentData(), grade: null });
    });
    const user = userEvent.setup();
    renderWithRouter(<Learn />, '/learn/c1');
    await user.click(await screen.findByTestId('lesson-complete'));
    expect(await screen.findByTestId('action-error')).toHaveTextContent('Progress update failed');
  });

  it('shows an error state when the course content cannot be loaded', async () => {
    mockApi.mockRejectedValue(new Error('You are not enrolled in this course'));
    renderWithRouter(<Learn />, '/learn/c1');
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('not enrolled');
    expect(screen.getByRole('link', { name: 'Back to my courses' })).toBeInTheDocument();
  });

  it('handles a course without lessons', async () => {
    mockApi.mockResolvedValue({
      enrollment: { id: 'e1', enrolled_at: '2026-01-10T10:00:00.000Z' },
      course: { id: 'c2', title: 'Empty Course', description: 'No lessons yet.', category: 'General', level: 'Beginner', teacher_name: 'Sarah Teacher' },
      lessons: [],
      grade: null,
    });
    renderWithRouter(<Learn />, '/learn/c2');
    expect(await screen.findByText('No lessons yet')).toBeInTheDocument();
    expect(screen.getByTestId('learn-grade')).toHaveTextContent('Not graded yet');
  });
});

describe('Grades page', () => {
  beforeEach(() => {
    mockApi.mockReset();
  });

  it('lists grades with score and feedback', async () => {
    mockApi.mockResolvedValue({
      grades: [
        {
          id: 'g1',
          course_title: 'DevOps Foundations',
          category: 'DevOps',
          teacher_name: 'Sarah Teacher',
          score: 92,
          feedback: 'Excellent work',
          updated_at: '2026-02-01T10:00:00.000Z',
        },
        { id: 'g2', course_title: 'Cloud Computing', category: 'Cloud', teacher_name: 'Sarah Teacher', score: 70, feedback: '', updated_at: '2026-02-02T10:00:00.000Z' },
      ],
    });
    renderWithRouter(<Grades />);
    expect(await screen.findByTestId('grades-page')).toBeInTheDocument();
    expect(screen.getAllByTestId('grade-row')).toHaveLength(2);
    expect(screen.getAllByTestId('grade-score')[0]).toHaveTextContent('92%');
    expect(screen.getByText('Excellent work')).toBeInTheDocument();
    expect(screen.getByText('No feedback')).toBeInTheDocument();
  });

  it('shows the empty state and error state', async () => {
    mockApi.mockResolvedValueOnce({ grades: [] });
    const first = renderWithRouter(<Grades />);
    expect(await screen.findByTestId('grades-empty')).toBeInTheDocument();
    first.unmount();

    mockApi.mockRejectedValueOnce(new Error('Grades unavailable'));
    renderWithRouter(<Grades />);
    expect(await screen.findByTestId('error-banner')).toHaveTextContent('Grades unavailable');
  });
});
