import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBanner, Loading } from '../../components/Status.jsx';

const CARDS = [
  { key: 'users', label: 'Total users', testid: 'stat-users' },
  { key: 'teachers', label: 'Teachers', testid: 'stat-teachers' },
  { key: 'students', label: 'Students', testid: 'stat-students' },
  { key: 'courses', label: 'Courses', testid: 'stat-courses' },
  { key: 'lessons', label: 'Lessons', testid: 'stat-lessons' },
  { key: 'enrollments', label: 'Enrollments', testid: 'stat-enrollments' },
  { key: 'grades', label: 'Grades entered', testid: 'stat-grades' },
  { key: 'inactive_users', label: 'Inactive users', testid: 'stat-inactive' },
];

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/admin/stats');
      setStats(data.stats);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="container page" data-testid="admin-dashboard">
      <div className="page-head">
        <div>
          <h1>Admin dashboard</h1>
          <p className="muted">Platform overview and management shortcuts.</p>
        </div>
        <div className="page-head-actions">
          <Link to="/admin/users" className="btn btn-primary" data-testid="admin-manage-users">
            Manage users
          </Link>
          <Link to="/admin/courses" className="btn btn-secondary" data-testid="admin-manage-courses">
            Manage courses
          </Link>
        </div>
      </div>

      {loading && <Loading label="Loading platform stats..." />}
      {!loading && error && <ErrorBanner message={error} onRetry={load} />}
      {!loading && !error && stats && (
        <>
          <div className="grid grid-4 stats-grid" data-testid="admin-stats">
            {CARDS.map((card) => (
              <div className="card stat-card" key={card.key}>
                <span className="stat-label">{card.label}</span>
                <strong className="stat-value" data-testid={card.testid}>
                  {stats[card.key]}
                </strong>
              </div>
            ))}
          </div>
          <div className="card admin-callout">
            <div>
              <h2>Platform administration</h2>
              <p className="muted">
                Create teacher accounts, deactivate users, and review or remove any course on LearnHub.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
