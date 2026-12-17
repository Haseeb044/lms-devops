import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { validatePassword } from '../utils.js';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio || '');
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  async function handleProfileSave(event) {
    event.preventDefault();
    setProfileError('');
    setProfileSuccess('');
    if (name.trim().length < 2) {
      setProfileError('Name must be at least 2 characters');
      return;
    }
    setSavingProfile(true);
    try {
      const data = await api('/profile', { method: 'PUT', body: { name: name.trim(), bio: bio.trim() } });
      setUser(data.user);
      setName(data.user.name);
      setBio(data.user.bio || '');
      setProfileSuccess('Profile updated successfully');
    } catch (err) {
      setProfileError(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordChange(event) {
    event.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');
    if (!currentPassword) {
      setPasswordError('Current password is required');
      return;
    }
    const passwordErrorText = validatePassword(newPassword);
    if (passwordErrorText) {
      setPasswordError(passwordErrorText);
      return;
    }
    setSavingPassword(true);
    try {
      await api('/profile/password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordSuccess('Password changed successfully');
    } catch (err) {
      setPasswordError(err.message);
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="container page" data-testid="profile-page">
      <div className="page-head">
        <div>
          <h1>My profile</h1>
          <p className="muted">Manage your account details and password.</p>
        </div>
      </div>

      <div className="profile-grid">
        <section className="card">
          <h2>Account details</h2>
          <p className="muted">
            Signed in as <strong>{user.email}</strong> ({user.role})
          </p>
          <form onSubmit={handleProfileSave} noValidate>
            <div className="field">
              <label htmlFor="profile-name">Full name</label>
              <input
                id="profile-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                data-testid="profile-name"
                maxLength={80}
              />
            </div>
            <div className="field">
              <label htmlFor="profile-bio">Bio</label>
              <textarea
                id="profile-bio"
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell others a little about yourself"
                data-testid="profile-bio"
                maxLength={500}
              />
            </div>
            {profileError && (
              <div className="alert alert-error" data-testid="profile-error" role="alert">
                {profileError}
              </div>
            )}
            {profileSuccess && (
              <div className="alert alert-success" data-testid="profile-success" role="status">
                {profileSuccess}
              </div>
            )}
            <button type="submit" className="btn btn-primary" disabled={savingProfile} data-testid="profile-save">
              {savingProfile ? 'Saving...' : 'Save changes'}
            </button>
          </form>
        </section>

        <section className="card">
          <h2>Change password</h2>
          <p className="muted">Choose a strong password with at least 8 characters, a letter and a number.</p>
          <form onSubmit={handlePasswordChange} noValidate>
            <div className="field">
              <label htmlFor="current-password">Current password</label>
              <input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                data-testid="current-password"
              />
            </div>
            <div className="field">
              <label htmlFor="new-password">New password</label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                data-testid="new-password"
              />
            </div>
            {passwordError && (
              <div className="alert alert-error" data-testid="password-error" role="alert">
                {passwordError}
              </div>
            )}
            {passwordSuccess && (
              <div className="alert alert-success" data-testid="password-success" role="status">
                {passwordSuccess}
              </div>
            )}
            <button type="submit" className="btn btn-primary" disabled={savingPassword} data-testid="password-submit">
              {savingPassword ? 'Updating...' : 'Change password'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
