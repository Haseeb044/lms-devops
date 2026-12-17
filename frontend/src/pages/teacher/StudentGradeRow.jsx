import { useState } from 'react';
import { api } from '../../api.js';
import { formatScore } from '../../utils.js';

export default function StudentGradeRow({ student, onGradeSaved }) {
  const [score, setScore] = useState(student.score === null || student.score === undefined ? '' : String(student.score));
  const [feedback, setFeedback] = useState(student.feedback || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function handleSave(event) {
    event.preventDefault();
    setError('');
    setSaved(false);
    if (score === '' || Number.isNaN(Number(score))) {
      setError('Enter a score between 0 and 100');
      return;
    }
    const numeric = Number(score);
    if (numeric < 0 || numeric > 100) {
      setError('Score must be between 0 and 100');
      return;
    }
    setSaving(true);
    try {
      const data = await api(`/enrollments/${student.enrollment_id}/grade`, {
        method: 'PUT',
        body: { score: numeric, feedback: feedback.trim() },
      });
      setSaved(true);
      if (onGradeSaved) onGradeSaved(student.enrollment_id, data.grade);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr data-testid="student-row" data-email={student.email} data-enrollment-id={student.enrollment_id}>
      <td>
        <strong>{student.name}</strong>
        <br />
        <small className="muted">{student.email}</small>
      </td>
      <td>
        {student.completed_count}/{student.lesson_count} lessons
      </td>
      <td>
        <span className="score-pill" data-testid="student-current-grade">
          {student.score === null || student.score === undefined ? 'Not graded' : formatScore(student.score)}
        </span>
      </td>
      <td>
        <form className="grade-form" onSubmit={handleSave} noValidate>
          <input
            type="number"
            min="0"
            max="100"
            step="0.5"
            className="input-sm"
            placeholder="Score"
            value={score}
            onChange={(e) => setScore(e.target.value)}
            aria-label={`Score for ${student.email}`}
            data-testid="grade-input"
          />
          <input
            type="text"
            className="input-sm input-feedback"
            placeholder="Feedback"
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            aria-label={`Feedback for ${student.email}`}
            maxLength={1000}
            data-testid="grade-feedback"
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving} data-testid="grade-save">
            {saving ? 'Saving...' : 'Save grade'}
          </button>
          {error && (
            <span className="inline-error" role="alert" data-testid="grade-error">
              {error}
            </span>
          )}
          {saved && !error && (
            <span className="inline-success" role="status" data-testid="grade-saved">
              Grade saved
            </span>
          )}
        </form>
      </td>
    </tr>
  );
}
