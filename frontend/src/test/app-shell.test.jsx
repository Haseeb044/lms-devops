import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App.jsx';
import { AuthProvider, useAuth } from '../auth/AuthContext.jsx';
import { api, ApiError, getToken, setToken } from '../api.js';

const student = { id: 's1', name: 'Sam Student', email: 'student@learnhub.local', role: 'student', bio: '' };
const admin = { id: 'a1', name: 'LearnHub Admin', email: 'admin@learnhub.local', role: 'admin', bio: '' };
const teacher = { id: 't1', name: 'Sarah Teacher', email: 'teacher@learnhub.local', role: 'teacher', bio: '' };

function jsonResponse(data, status = 200) {
  return Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(data) });
}

function makeFetchMock(handlers) {
  return vi.fn((url, options = {}) => {
    const path = String(url).replace(/^\/api/, '');
    const method = (options.method || 'GET').toUpperCase();
    const key = `${method} ${path}`;
    for (const [pattern, handler] of handlers) {
      if (key.startsWith(pattern) || path.startsWith(pattern)) {
        return typeof handler === 'function' ? handler(options, path) : jsonResponse(handler);
      }
    }
    return jsonResponse({ error: { code: 'NOT_FOUND', message: `No mock for ${key}` } }, 404);
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('stores and clears the token', () => {
    expect(getToken()).toBeNull();
    setToken('abc');
    expect(getToken()).toBe('abc');
    setToken(null);
    expect(getToken()).toBeNull();
  });

  it('returns parsed JSON and handles 204 responses', async () => {
    vi.stubGlobal('fetch', makeFetchMock([['GET /courses', { courses: [] }], ['DELETE /courses/1', () => Promise.resolve({ ok: true, status: 204 })]]));
    await expect(api('/courses')).resolves.toEqual({ courses: [] });
    await expect(api('/courses/1', { method: 'DELETE' })).resolves.toBeNull();
  });

  it('throws ApiError with server code and message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: false, status: 409, json: () => Promise.resolve({ error: { code: 'EMAIL_TAKEN', message: 'Already exists' } }) }))
    );
    await expect(api('/auth/register', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 409,
      code: 'EMAIL_TAKEN',
      message: 'Already exists',
    });
  });

  it('throws a network ApiError when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const error = await api('/courses').catch((err) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('NETWORK_ERROR');
  });

  it('rejects unsafe API paths before calling fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (const unsafe of ['//evil.example/steal', 'https://evil.example/x', '/courses/../admin', '']) {
      await expect(api(unsafe)).rejects.toMatchObject({ code: 'INVALID_PATH' });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts query strings with encoded characters', async () => {
    vi.stubGlobal('fetch', makeFetchMock([['GET /courses', { courses: [] }]]));
    await expect(api('/courses?search=Smoke+Course&category=DevOps')).resolves.toEqual({ courses: [] });
  });
});

function AuthProbe() {
  const { user, loading, login, signup, logout, refreshUser } = useAuth();
  return (
    <div>
      <span data-testid="probe-loading">{String(loading)}</span>
      <span data-testid="probe-user">{user ? `${user.name}:${user.role}` : 'guest'}</span>
      <button type="button" data-testid="probe-login" onClick={() => login('student@learnhub.local', 'Password123').catch(() => {})}>
        login
      </button>
      <button type="button" data-testid="probe-signup" onClick={() => signup('New Student', 'new@example.com', 'Password123').catch(() => {})}>
        signup
      </button>
      <button type="button" data-testid="probe-refresh" onClick={() => refreshUser().catch(() => {})}>
        refresh
      </button>
      <button type="button" data-testid="probe-logout" onClick={() => logout()}>
        logout
      </button>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('logs in, refreshes and logs out', async () => {
    vi.stubGlobal(
      'fetch',
      makeFetchMock([
        ['POST /auth/login', { user: student, token: 'jwt-token' }],
        ['GET /auth/me', { user: { ...student, name: 'Sam Updated' } }],
      ])
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByTestId('probe-user')).toHaveTextContent('guest');
    await user.click(screen.getByTestId('probe-login'));
    await waitFor(() => expect(screen.getByTestId('probe-user')).toHaveTextContent('Sam Student:student'));
    expect(getToken()).toBe('jwt-token');

    await user.click(screen.getByTestId('probe-refresh'));
    await waitFor(() => expect(screen.getByTestId('probe-user')).toHaveTextContent('Sam Updated:student'));

    await user.click(screen.getByTestId('probe-logout'));
    expect(screen.getByTestId('probe-user')).toHaveTextContent('guest');
    expect(getToken()).toBeNull();
  });

  it('signs up a new student', async () => {
    vi.stubGlobal('fetch', makeFetchMock([['POST /auth/register', { user: { ...student, name: 'New Student' }, token: 'new-token' }]]));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </MemoryRouter>
    );
    await user.click(screen.getByTestId('probe-signup'));
    await waitFor(() => expect(screen.getByTestId('probe-user')).toHaveTextContent('New Student:student'));
  });

  it('restores the session from a stored token and clears invalid tokens', async () => {
    localStorage.setItem('learnhub_token', 'stored-token');
    vi.stubGlobal('fetch', makeFetchMock([['GET /auth/me', { user: teacher }]]));
    const first = render(
      <MemoryRouter>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('probe-user')).toHaveTextContent('Sarah Teacher:teacher'));
    first.unmount();

    localStorage.setItem('learnhub_token', 'expired-token');
    vi.stubGlobal(
      'fetch',
      makeFetchMock([['GET /auth/me', () => jsonResponse({ error: { code: 'INVALID_TOKEN', message: 'expired' } }, 401)]])
    );
    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('probe-user')).toHaveTextContent('guest'));
    expect(getToken()).toBeNull();
  });
});

describe('App shell and navigation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const publicHandlers = [
    ['GET /courses', { courses: [] }],
  ];

  it('renders the landing page with guest navigation', async () => {
    vi.stubGlobal('fetch', makeFetchMock(publicHandlers));
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByTestId('landing-hero')).toBeInTheDocument();
    expect(screen.getByTestId('nav-login')).toBeInTheDocument();
    expect(screen.getByTestId('nav-signup')).toBeInTheDocument();
    expect(screen.queryByTestId('nav-logout')).not.toBeInTheDocument();
  });

  it('shows the 404 page for unknown routes', async () => {
    vi.stubGlobal('fetch', makeFetchMock(publicHandlers));
    render(
      <MemoryRouter initialEntries={['/does-not-exist']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByTestId('not-found')).toBeInTheDocument();
  });

  it('logs a student in through the UI and shows the student navigation', async () => {
    vi.stubGlobal(
      'fetch',
      makeFetchMock([
        ['POST /auth/login', { user: student, token: 'student-jwt' }],
        ['GET /enrollments/me', { enrollments: [] }],
        ['GET /grades/me', { grades: [] }],
        ['GET /courses', { courses: [] }],
      ])
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );
    await user.type(screen.getByTestId('login-email'), 'student@learnhub.local');
    await user.type(screen.getByTestId('login-password'), 'Password123');
    await user.click(screen.getByTestId('login-submit'));
    expect(await screen.findByTestId('student-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('nav-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('nav-my-courses')).toBeInTheDocument();
    expect(screen.getByTestId('nav-grades')).toBeInTheDocument();
    expect(screen.getByTestId('nav-role')).toHaveTextContent('student');
    expect(screen.getByTestId('nav-user-name')).toHaveTextContent('Sam Student');

    // Logging out returns to the public landing page
    await user.click(screen.getByTestId('nav-logout'));
    expect(await screen.findByTestId('landing-hero')).toBeInTheDocument();
    expect(screen.getByTestId('nav-login')).toBeInTheDocument();
  });

  it('shows admin navigation and redirects non-admin users away from admin routes', async () => {
    localStorage.setItem('learnhub_token', 'admin-jwt');
    vi.stubGlobal(
      'fetch',
      makeFetchMock([
        ['GET /auth/me', { user: admin }],
        [
          'GET /admin/stats',
          {
            stats: {
              users: 3,
              teachers: 1,
              students: 1,
              admins: 1,
              inactive_users: 0,
              courses: 3,
              lessons: 9,
              enrollments: 2,
              grades: 1,
            },
          },
        ],
      ])
    );
    const first = render(
      <MemoryRouter initialEntries={['/admin']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(await screen.findByTestId('admin-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('nav-admin')).toBeInTheDocument();
    expect(screen.getByTestId('nav-users')).toBeInTheDocument();
    expect(screen.getByTestId('nav-admin-courses')).toBeInTheDocument();
    expect(screen.getByTestId('nav-role')).toHaveTextContent('admin');
    first.unmount();

    // A student visiting /admin is redirected to the student dashboard
    localStorage.setItem('learnhub_token', 'student-jwt');
    vi.stubGlobal(
      'fetch',
      makeFetchMock([
        ['GET /auth/me', { user: student }],
        ['GET /enrollments/me', { enrollments: [] }],
        ['GET /grades/me', { grades: [] }],
      ])
    );
    render(
      <MemoryRouter initialEntries={['/admin/users']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(await screen.findByTestId('student-dashboard')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-users')).not.toBeInTheDocument();
  });

  it('shows teacher navigation and an anonymous user is redirected to login from /teacher', async () => {
    localStorage.setItem('learnhub_token', 'teacher-jwt');
    vi.stubGlobal(
      'fetch',
      makeFetchMock([
        ['GET /auth/me', { user: teacher }],
        ['GET /courses/mine', { courses: [] }],
      ])
    );
    const first = render(
      <MemoryRouter initialEntries={['/teacher']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(await screen.findByTestId('teacher-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('nav-teacher')).toBeInTheDocument();
    expect(screen.getByTestId('nav-role')).toHaveTextContent('teacher');
    first.unmount();

    localStorage.clear();
    vi.stubGlobal('fetch', makeFetchMock(publicHandlers));
    render(
      <MemoryRouter initialEntries={['/teacher']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(await screen.findByTestId('login-submit')).toBeInTheDocument();
  });
});
