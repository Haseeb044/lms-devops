export function roleHome(role) {
  if (role === 'admin') return '/admin';
  if (role === 'teacher') return '/teacher';
  return '/dashboard';
}

export function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function progressPercent(completed, total) {
  const totalNum = Number(total) || 0;
  const completedNum = Number(completed) || 0;
  if (totalNum <= 0) return 0;
  const pct = Math.round((Math.min(completedNum, totalNum) / totalNum) * 100);
  return Math.max(0, Math.min(100, pct));
}

export function formatScore(score) {
  if (score === null || score === undefined || score === '') return 'Not graded';
  const num = Number(score);
  if (Number.isNaN(num)) return 'Not graded';
  return `${Math.round(num)}%`;
}

export function validateEmail(email) {
  // Dot-separated domain labels keep this regex linear (no nested quantifiers)
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(String(email || '').trim());
}

export function validatePassword(password) {
  const value = String(password || '');
  if (value.length < 8) return 'Password must be at least 8 characters';
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) return 'Password must contain a letter and a number';
  return '';
}
