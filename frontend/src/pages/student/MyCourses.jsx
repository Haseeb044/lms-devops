import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBanner, Loading } from '../../components/Status.jsx';
import { formatScore, progressPercent } from '../../utils.js';

export default function MyCourses() {
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/enrollments/me');
      setEnrollments(data.enrollments);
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
    <div className="container page" data-testid="my-courses-page">
      <div className="page-head">
        <div>
          <h1>My courses</h1>
          <p className="muted">All courses you are enrolled in.</p>
        </div>
        <Link to="/courses" className="btn btn-primary">
          Find more courses
        </Link>
      </div>

      {loading && <Loading label="Loading your courses..." />}
      {!loading && error && <ErrorBanner message={error} onRetry={load} />}
      {!loading && !error && enrollments.length === 0 && (
        <div className="card empty-state" data-testid="my-courses-empty">
          <h3>No enrollments yet</h3>
          <p>You have not enrolled in any courses. Explore the catalog to get started.</p>
          <Link to="/courses" className="btn btn-primary">
            Browse catalog
          </Link>
        </div>
      )}
      {!loading && !error && enrollments.length > 0 && (
        <div className="grid grid-3">
          {enrollments.map((enrollment) => {
            const percent = progressPercent(enrollment.completed_count, enrollment.lesson_count);
            return (
              <article
                key={enrollment.enrollment_id}
                className="card course-card"
                data-testid="my-course-card"
                data-course-id={enrollment.course_id}
              >
                <div className="course-card-top">
                  <span className="badge badge-category">{enrollment.category}</span>
                  <span className="badge badge-level">{enrollment.level}</span>
                </div>
                <h3 className="course-card-title">{enrollment.title}</h3>
                <p className="course-card-desc">{enrollment.description}</p>
                <div className="progress-row">
                  <div className="progress-track" aria-hidden="true">
                    <span style={{ width: `${percent}%` }} />
                  </div>
                  <span className="progress-value" data-testid="progress-percent">
                    {percent}%
                  </span>
                </div>
                <div className="course-card-meta">
                  <span>
                    {enrollment.completed_count}/{enrollment.lesson_count} lessons
                  </span>
                  <span>{enrollment.score !== null && enrollment.score !== undefined ? `Grade ${formatScore(enrollment.score)}` : 'Not graded'}</span>
                </div>
                <Link to={`/learn/${enrollment.course_id}`} className="btn btn-primary btn-sm" data-testid="my-course-open">
                  Open course
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
