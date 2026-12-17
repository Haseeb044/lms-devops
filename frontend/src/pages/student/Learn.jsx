import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBanner, Loading } from '../../components/Status.jsx';
import { formatScore, progressPercent } from '../../utils.js';

export default function Learn() {
  const { courseId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyLessonId, setBusyLessonId] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await api(`/enrollments/me/${courseId}`);
      setData(result);
    } catch (err) {
      setError(err.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  async function markComplete(lessonId) {
    setActionError('');
    setBusyLessonId(lessonId);
    try {
      await api(`/enrollments/${data.enrollment.id}/lessons/${lessonId}/complete`, { method: 'POST' });
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyLessonId(null);
    }
  }

  if (loading) {
    return (
      <div className="container page">
        <Loading label="Loading course content..." />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="container page">
        <ErrorBanner message={error || 'Unable to load course'} onRetry={load} />
        <Link to="/my-courses" className="btn btn-secondary">
          Back to my courses
        </Link>
      </div>
    );
  }

  const { course, lessons, grade, enrollment } = data;
  const completed = lessons.filter((lesson) => lesson.completed).length;
  const percent = progressPercent(completed, lessons.length);

  return (
    <div className="container page" data-testid="course-content">
      <Link to="/my-courses" className="back-link">
        &larr; Back to my courses
      </Link>
      <div className="card detail-hero">
        <div className="course-card-top">
          <span className="badge badge-category">{course.category}</span>
          <span className="badge badge-level">{course.level}</span>
        </div>
        <h1 data-testid="learn-course-title">{course.title}</h1>
        <p className="detail-desc">{course.description}</p>
        <div className="detail-meta">
          <span>
            <strong>Instructor:</strong> {course.teacher_name}
          </span>
          <span>
            <strong>Enrolled:</strong> {new Date(enrollment.enrolled_at).toLocaleDateString()}
          </span>
          <span data-testid="learn-grade">
            <strong>Grade:</strong> {grade ? formatScore(grade.score) : 'Not graded yet'}
          </span>
        </div>
        <div className="progress-row">
          <div className="progress-track" aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </div>
          <span className="progress-value" data-testid="progress-percent">
            {percent}%
          </span>
        </div>
        {grade && grade.feedback && (
          <p className="grade-feedback">
            <strong>Teacher feedback:</strong> {grade.feedback}
          </p>
        )}
      </div>

      {actionError && (
        <div className="alert alert-error" data-testid="action-error" role="alert">
          {actionError}
        </div>
      )}

      <section className="stack">
        {lessons.length === 0 && (
          <div className="card empty-state">
            <h3>No lessons yet</h3>
            <p>Your teacher has not added lessons to this course yet.</p>
          </div>
        )}
        {lessons.map((lesson, index) => (
          <article
            key={lesson.id}
            className={`card lesson-card ${lesson.completed ? 'lesson-done' : ''}`}
            data-testid="lesson-row"
            data-lesson-id={lesson.id}
          >
            <div className="lesson-card-head">
              <div className="lesson-item-head">
                <span className="lesson-index">{index + 1}</span>
                <div>
                  <h3>{lesson.title}</h3>
                  <small className="muted">{lesson.duration_minutes} min</small>
                </div>
              </div>
              {lesson.completed ? (
                <span className="badge badge-success" data-testid="lesson-completed">
                  Completed
                </span>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => markComplete(lesson.id)}
                  disabled={busyLessonId === lesson.id}
                  data-testid="lesson-complete"
                >
                  {busyLessonId === lesson.id ? 'Saving...' : 'Mark lesson complete'}
                </button>
              )}
            </div>
            <p className="lesson-body">{lesson.content}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
