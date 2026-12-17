import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBanner, Loading } from '../../components/Status.jsx';
import { formatDate, formatScore } from '../../utils.js';

export default function Grades() {
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/grades/me');
      setGrades(data.grades);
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
    <div className="container page" data-testid="grades-page">
      <div className="page-head">
        <div>
          <h1>My grades</h1>
          <p className="muted">Grades entered by your teachers for each enrolled course.</p>
        </div>
      </div>

      {loading && <Loading label="Loading grades..." />}
      {!loading && error && <ErrorBanner message={error} onRetry={load} />}
      {!loading && !error && grades.length === 0 && (
        <div className="card empty-state" data-testid="grades-empty">
          <h3>No grades yet</h3>
          <p>Once your teacher grades your work, it will appear here.</p>
          <Link to="/my-courses" className="btn btn-secondary">
            Go to my courses
          </Link>
        </div>
      )}
      {!loading && !error && grades.length > 0 && (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Course</th>
                <th>Teacher</th>
                <th>Score</th>
                <th>Feedback</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((grade) => (
                <tr key={grade.id} data-testid="grade-row">
                  <td>
                    <strong>{grade.course_title}</strong>
                    <br />
                    <small className="muted">{grade.category}</small>
                  </td>
                  <td>{grade.teacher_name}</td>
                  <td>
                    <span className="score-pill" data-testid="grade-score">
                      {formatScore(grade.score)}
                    </span>
                  </td>
                  <td>{grade.feedback || <span className="muted">No feedback</span>}</td>
                  <td>{formatDate(grade.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
