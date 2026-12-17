import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorBanner, Loading } from '../../components/Status.jsx';
import { formatDate } from '../../utils.js';

export default function AdminUsers() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('teacher');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [creating, setCreating] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/users');
      setUsers(data.users);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(event) {
    event.preventDefault();
    setFormError('');
    setFormSuccess('');
    if (name.trim().length < 2) {
      setFormError('Name must be at least 2 characters');
      return;
    }
    if (!email.trim() || !password) {
      setFormError('Email and password are required');
      return;
    }
    setCreating(true);
    try {
      const data = await api('/users', {
        method: 'POST',
        body: { name: name.trim(), email: email.trim(), password, role },
      });
      setFormSuccess(`User ${data.user.email} created as ${data.user.role}`);
      setName('');
      setEmail('');
      setPassword('');
      setRole('teacher');
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(target) {
    setError('');
    setTogglingId(target.id);
    try {
      await api(`/users/${target.id}/status`, {
        method: 'PATCH',
        body: { isActive: !target.isActive },
      });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="container page" data-testid="admin-users">
      <div className="page-head">
        <div>
          <h1>Manage users</h1>
          <p className="muted">Create teacher accounts and deactivate or reactivate users.</p>
        </div>
      </div>

      <section className="card">
        <h2>Create a new user</h2>
        <form onSubmit={handleCreate} noValidate className="user-form">
          <div className="field-row">
            <div className="field field-grow">
              <label htmlFor="new-user-name">Full name</label>
              <input
                id="new-user-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Grace Hopper"
                data-testid="new-user-name"
              />
            </div>
            <div className="field field-grow">
              <label htmlFor="new-user-email">Email</label>
              <input
                id="new-user-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teacher@example.com"
                data-testid="new-user-email"
              />
            </div>
          </div>
          <div className="field-row">
            <div className="field field-grow">
              <label htmlFor="new-user-password">Temporary password</label>
              <input
                id="new-user-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters with a number"
                data-testid="new-user-password"
              />
            </div>
            <div className="field">
              <label htmlFor="new-user-role">Role</label>
              <select id="new-user-role" value={role} onChange={(e) => setRole(e.target.value)} data-testid="new-user-role">
                <option value="teacher">Teacher</option>
                <option value="student">Student</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          {formError && (
            <div className="alert alert-error" data-testid="user-form-error" role="alert">
              {formError}
            </div>
          )}
          {formSuccess && (
            <div className="alert alert-success" data-testid="user-form-success" role="status">
              {formSuccess}
            </div>
          )}
          <button type="submit" className="btn btn-primary" disabled={creating} data-testid="new-user-submit">
            {creating ? 'Creating...' : 'Create user'}
          </button>
        </form>
      </section>

      {loading && <Loading label="Loading users..." />}
      {!loading && error && <ErrorBanner message={error} onRetry={load} />}
      {!loading && !error && (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} data-testid="user-row" data-email={u.email} data-active={String(u.isActive)}>
                  <td>
                    <strong>{u.name}</strong>
                  </td>
                  <td>{u.email}</td>
                  <td>
                    <span className={`badge badge-${u.role}`} data-testid="user-role-badge">
                      {u.role}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${u.isActive ? 'badge-success' : 'badge-danger'}`} data-testid="user-status">
                      {u.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>{formatDate(u.createdAt)}</td>
                  <td>
                    <button
                      type="button"
                      className={`btn btn-sm ${u.isActive ? 'btn-danger-outline' : 'btn-secondary'}`}
                      onClick={() => handleToggle(u)}
                      disabled={togglingId === u.id || u.email === currentUser.email}
                      title={u.email === currentUser.email ? 'You cannot deactivate your own account' : ''}
                      data-testid="user-toggle"
                    >
                      {togglingId === u.id ? 'Updating...' : u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
