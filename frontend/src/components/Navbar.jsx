import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { roleHome } from '../utils.js';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to={user ? roleHome(user.role) : '/'} className="brand" data-testid="nav-brand">
          Learn<span>Hub</span>
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          <NavLink to="/courses" data-testid="nav-courses">
            Courses
          </NavLink>
          {user && user.role === 'student' && (
            <>
              <NavLink to="/dashboard" data-testid="nav-dashboard">
                Dashboard
              </NavLink>
              <NavLink to="/my-courses" data-testid="nav-my-courses">
                My Courses
              </NavLink>
              <NavLink to="/grades" data-testid="nav-grades">
                Grades
              </NavLink>
            </>
          )}
          {user && user.role === 'teacher' && (
            <NavLink to="/teacher" data-testid="nav-teacher">
              Teacher Dashboard
            </NavLink>
          )}
          {user && user.role === 'admin' && (
            <>
              <NavLink to="/admin" end data-testid="nav-admin">
                Admin
              </NavLink>
              <NavLink to="/admin/users" data-testid="nav-users">
                Users
              </NavLink>
              <NavLink to="/admin/courses" data-testid="nav-admin-courses">
                All Courses
              </NavLink>
            </>
          )}
        </nav>
        <div className="nav-actions">
          {user ? (
            <>
              <NavLink to="/profile" className="nav-user" data-testid="nav-profile">
                <span className="nav-user-name" data-testid="nav-user-name">
                  {user.name}
                </span>
                <span className={`badge badge-${user.role}`} data-testid="nav-role">
                  {user.role}
                </span>
              </NavLink>
              <button type="button" className="btn btn-ghost" onClick={handleLogout} data-testid="nav-logout">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost" data-testid="nav-login">
                Login
              </Link>
              <Link to="/signup" className="btn btn-primary" data-testid="nav-signup">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
