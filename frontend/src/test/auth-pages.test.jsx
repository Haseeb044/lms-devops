import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Login from '../pages/Login.jsx';
import Signup from '../pages/Signup.jsx';

const mockAuth = {
  user: null,
  loading: false,
  login: vi.fn(),
  signup: vi.fn(),
};

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => mockAuth,
}));

describe('Login page', () => {
  beforeEach(() => {
    mockAuth.user = null;
    mockAuth.login.mockReset();
  });

  it('renders the login form', () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );
    expect(screen.getByTestId('login-email')).toBeInTheDocument();
    expect(screen.getByTestId('login-password')).toBeInTheDocument();
    expect(screen.getByTestId('login-submit')).toBeInTheDocument();
  });

  it('shows a validation error when fields are empty', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );
    await user.click(screen.getByTestId('login-submit'));
    expect(screen.getByTestId('login-error')).toHaveTextContent('Email and password are required');
    expect(mockAuth.login).not.toHaveBeenCalled();
  });

  it('shows the API error message when login fails', async () => {
    mockAuth.login.mockRejectedValue(new Error('Invalid email or password'));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );
    await user.type(screen.getByTestId('login-email'), 'student@example.com');
    await user.type(screen.getByTestId('login-password'), 'WrongPass1');
    await user.click(screen.getByTestId('login-submit'));
    await waitFor(() => expect(screen.getByTestId('login-error')).toHaveTextContent('Invalid email or password'));
    expect(mockAuth.login).toHaveBeenCalledWith('student@example.com', 'WrongPass1');
  });

  it('redirects to the role home when a user is already authenticated', () => {
    mockAuth.user = { id: '1', name: 'Admin', role: 'admin' };
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Login />
      </MemoryRouter>
    );
    expect(screen.queryByTestId('login-submit')).not.toBeInTheDocument();
  });
});

describe('Signup page', () => {
  beforeEach(() => {
    mockAuth.user = null;
    mockAuth.signup.mockReset();
  });

  it('validates email format before calling the API', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    );
    await user.type(screen.getByTestId('signup-name'), 'New Student');
    await user.type(screen.getByTestId('signup-email'), 'not-an-email');
    await user.type(screen.getByTestId('signup-password'), 'Password123');
    await user.click(screen.getByTestId('signup-submit'));
    expect(screen.getByTestId('signup-error')).toHaveTextContent('valid email');
    expect(mockAuth.signup).not.toHaveBeenCalled();
  });

  it('validates password strength before calling the API', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    );
    await user.type(screen.getByTestId('signup-name'), 'New Student');
    await user.type(screen.getByTestId('signup-email'), 'new@example.com');
    await user.type(screen.getByTestId('signup-password'), 'weak');
    await user.click(screen.getByTestId('signup-submit'));
    expect(screen.getByTestId('signup-error')).toHaveTextContent('at least 8 characters');
  });

  it('submits trimmed values and shows server errors', async () => {
    mockAuth.signup.mockRejectedValue(new Error('An account with this email already exists'));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    );
    await user.type(screen.getByTestId('signup-name'), '  New Student  ');
    await user.type(screen.getByTestId('signup-email'), 'new@example.com');
    await user.type(screen.getByTestId('signup-password'), 'Password123');
    await user.click(screen.getByTestId('signup-submit'));
    await waitFor(() => expect(screen.getByTestId('signup-error')).toHaveTextContent('already exists'));
    expect(mockAuth.signup).toHaveBeenCalledWith('New Student', 'new@example.com', 'Password123');
  });
});
