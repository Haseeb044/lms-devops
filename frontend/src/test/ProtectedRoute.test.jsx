import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProtectedRoute from '../components/ProtectedRoute.jsx';

const mockUseAuth = vi.fn();

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => mockUseAuth(),
}));

function renderAt(path, roles) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<div data-testid="login-page">Login page</div>} />
        <Route path="/dashboard" element={<div data-testid="student-home">Student home</div>} />
        <Route path="/teacher" element={<div data-testid="teacher-home">Teacher home</div>} />
        <Route path="/admin" element={<div data-testid="admin-home">Admin home</div>} />
        <Route
          path="/protected"
          element={
            <ProtectedRoute roles={roles}>
              <div data-testid="secret">Secret content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it('shows a loading state while the session is being restored', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: true });
    renderAt('/protected', ['student']);
    expect(screen.getByTestId('loading')).toBeInTheDocument();
  });

  it('redirects unauthenticated users to the login page', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });
    renderAt('/protected', ['student']);
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
  });

  it('redirects a student away from admin and teacher routes to the student dashboard', () => {
    mockUseAuth.mockReturnValue({ user: { id: '1', role: 'student' }, loading: false });
    renderAt('/protected', ['admin']);
    expect(screen.getByTestId('student-home')).toBeInTheDocument();
    expect(screen.queryByTestId('secret')).not.toBeInTheDocument();
  });

  it('redirects a teacher away from admin routes to the teacher dashboard', () => {
    mockUseAuth.mockReturnValue({ user: { id: '2', role: 'teacher' }, loading: false });
    renderAt('/protected', ['admin']);
    expect(screen.getByTestId('teacher-home')).toBeInTheDocument();
  });

  it('renders children when the role is allowed', () => {
    mockUseAuth.mockReturnValue({ user: { id: '3', role: 'admin' }, loading: false });
    renderAt('/protected', ['admin']);
    expect(screen.getByTestId('secret')).toBeInTheDocument();
  });

  it('renders children for any authenticated user when no roles are given', () => {
    mockUseAuth.mockReturnValue({ user: { id: '4', role: 'student' }, loading: false });
    renderAt('/protected');
    expect(screen.getByTestId('secret')).toBeInTheDocument();
  });
});
