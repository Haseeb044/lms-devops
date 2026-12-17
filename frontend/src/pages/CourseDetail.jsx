import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { ErrorBanner, Loading } from '../components/Status.jsx';

export default function CourseDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [enrollError, setEnrollError] = useState('');
  const [enrolling, setEnrolling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api(`/courses/${id}`);
      setCourse(data.course);
    } catch (err) {
      setError(err.message);
      setCourse(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load, user]);

  async function handleEnroll() {
    setEnrollError('');
    setEnrolling(true);
    try {
      await api('/enrollments', { method: 'POST', body: { courseId: id } });
      navigate(`/learn/${id}`);
    } catch (err) {
      if (err.code === 'ALREADY_ENROLLED') {
        navigate(`/learn/${id}`);
      } else {
        setEnrollError(err.message);
      }
    } finally {
      setEnrolling(false);
    }
  }

  if (loading) {
    return (
      <div className="container page">
        <Loading label="Loading course..." />
      </div>
    );
  }
  if (error || !course) {
    return (
      <div className="container page">
        <ErrorBanner message={error || 'Course not found'} onRetry={load} />
        <Link to="/courses" className="btn btn-secondary">
          Back to catalog
        </Link>
      </div>
    );
  }

  const isStudent = user && user.role === 'student';
  const isOwnerOrAdmin = user && (user.role === 'admin' || (user.role === 'teacher' && course.is_owner));

  return (
    <div className="container page" data-testid="course-detail">
      <Link to="/courses" className="back-link">
        &larr; Back to catalog
      </Link>
      <div className="card detail-hero">
        <div className="course-card-top">
          <span className="badge badge-category">{course.category}</span>
          <span className="badge badge-level">{course.level}</span>
        </div>
        <h1 data-testid="course-title">{course.title}</h1>
        <p className="detail-desc" data-testid="course-description">
          {course.description}
        </p>
        <div className="detail-meta">
          <span>
            <strong>Instructor:</strong> {course.teacher_name}
          </span>
          <span>
            <strong>Lessons:</strong> {course.lessons.length}
          </span>
          <span>
            <strong>Students:</strong> {course.student_count}
          </span>
        </div>

        {enrollError && (
          <div className="alert alert-error" data-testid="enroll-error" role="alert">
            {enrollError}
          </div>
        )}

        <div className="detail-actions">
          {isStudent && course.enrolled && (
            <Link to={`/learn/${course.id}`} className="btn btn-primary btn-lg" data-testid="go-to-course">
              Continue learning
            </Link>
          )}
          {isStudent && !course.enrolled && (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={handleEnroll}
              disabled={enrolling}
              data-testid="enroll-button"
            >
              {enrolling ? 'Enrolling...' : 'Enroll in this course'}
            </button>
          )}
          {isStudent && course.enrolled && (
            <span className="badge badge-success" data-testid="enrolled-badge">
              Enrolled
            </span>
          )}
          {!user && (
            <Link to="/login" className="btn btn-primary btn-lg" data-testid="enroll-login-link">
              Login to enroll
            </Link>
          )}
          {isOwnerOrAdmin && (
            <Link to={user.role === 'admin' ? '/admin/courses' : `/teacher/courses/${course.id}`} className="btn btn-secondary">
              {user.role === 'admin' ? 'Manage courses' : 'Manage this course'}
            </Link>
          )}
        </div>
      </div>

      <section className="card detail-lessons" data-testid="course-lessons">
        <h2>Course content</h2>
        {course.lessons.length === 0 && <p className="muted">No lessons have been added yet.</p>}
        <ol className="lesson-list">
          {course.lessons.map((lesson, index) => (
            <li key={lesson.id} className="lesson-item" data-testid="lesson-item">
              <div className="lesson-item-head">
                <span className="lesson-index">{index + 1}</span>
                <div>
                  <strong>{lesson.title}</strong>
                  <small className="muted"> {lesson.duration_minutes} min</small>
                </div>
              </div>
              {course.can_view_content && lesson.content ? (
                <p className="lesson-preview">{lesson.content}</p>
              ) : (
                <p className="lesson-preview muted">
                  {isStudent ? 'Enroll to unlock this lesson.' : 'Lesson content is visible to enrolled students.'}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
