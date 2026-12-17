import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorBanner, Loading } from '../../components/Status.jsx';
import { formatScore, progressPercent } from '../../utils.js';

export default function StudentDashboard() {
  const { user } = useAuth();
  const [enrollments, setEnrollments] = useState([]);
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [enrollmentData, gradeData] = await Promise.all([api('/enrollments/me'), api('/grades/me')]);
      setEnrollments(enrollmentData.enrollments);
      setGrades(gradeData.grades);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="container page">
        <Loading label="Loading dashboard..." />
      </div>
    );
  }

  const completedLessons = enrollments.reduce((sum, e) => sum + Number(e.completed_count || 0), 0);
  const gradedScores = grades.map((g) => Number(g.score));
  const averageGrade = gradedScores.length
    ? `${Math.round(gradedScores.reduce((a, b) => a + b, 0) / gradedScores.length)}%`
    : 'N/A';

  return (
    <div className="container page" data-testid="student-dashboard">
      <div className="page-head">
        <div>
          <h1>Welcome back, {user.name.split(' ')[0]}!</h1>
          <p className="muted">Here is an overview of your learning progress.</p>
        </div>
        <Link to="/courses" className="btn btn-primary" data-testid="dashboard-browse">
          Browse courses
        </Link>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <div className="grid grid-4 stats-grid">
        <div className="card stat-card">
          <span className="stat-label">Enrolled courses</span>
          <strong className="stat-value" data-testid="stat-enrolled">
            {enrollments.length}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="stat-label">Lessons completed</span>
          <strong className="stat-value" data-testid="stat-completed-lessons">
            {completedLessons}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="stat-label">Average grade</span>
          <strong className="stat-value" data-testid="stat-avg-grade">
            {averageGrade}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="stat-label">Grades received</span>
          <strong className="stat-value" data-testid="stat-grades">
            {grades.length}
          </strong>
        </div>
      </div>

      <div className="dashboard-columns">
        <section>
          <div className="section-head">
            <h2>My courses</h2>
            <Link to="/my-courses" className="btn btn-ghost btn-sm">
              View all
            </Link>
          </div>
          {enrollments.length === 0 ? (
            <div className="card empty-state" data-testid="dashboard-empty">
              <h3>You are not enrolled in any courses yet</h3>
              <p>Browse the catalog and enroll in your first course.</p>
              <Link to="/courses" className="btn btn-primary">
                Explore courses
              </Link>
            </div>
          ) : (
            <div className="stack">
              {enrollments.map((enrollment) => {
                const percent = progressPercent(enrollment.completed_count, enrollment.lesson_count);
                return (
                  <article
                    key={enrollment.enrollment_id}
                    className="card enrolled-card"
                    data-testid="enrolled-course-card"
                    data-course-id={enrollment.course_id}
                  >
                    <div className="enrolled-card-head">
                      <div>
                        <h3>{enrollment.title}</h3>
                        <small className="muted">
                          {enrollment.category} &middot; {enrollment.teacher_name}
                        </small>
                      </div>
                      <Link to={`/learn/${enrollment.course_id}`} className="btn btn-secondary btn-sm">
                        Continue
                      </Link>
                    </div>
                    <div className="progress-row">
                      <div className="progress-track" aria-hidden="true">
                        <span style={{ width: `${percent}%` }} />
                      </div>
                      <span className="progress-value" data-testid="progress-percent">
                        {percent}%
                      </span>
                    </div>
                    <small className="muted">
                      {enrollment.completed_count} of {enrollment.lesson_count} lessons completed
                      {enrollment.score !== null && enrollment.score !== undefined
                        ? ` - Grade: ${formatScore(enrollment.score)}`
                        : ''}
                    </small>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <div className="section-head">
            <h2>Recent grades</h2>
            <Link to="/grades" className="btn btn-ghost btn-sm">
              View all
            </Link>
          </div>
          <div className="card" data-testid="recent-grades">
            {grades.length === 0 ? (
              <p className="muted">No grades yet. Complete a course to receive a grade.</p>
            ) : (
              <ul className="grade-list">
                {grades.slice(0, 5).map((grade) => (
                  <li key={grade.id} className="grade-list-row" data-testid="recent-grade-row">
                    <div>
                      <strong>{grade.course_title}</strong>
                      <small className="muted"> {grade.teacher_name}</small>
                    </div>
                    <span className="score-pill">{formatScore(grade.score)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
