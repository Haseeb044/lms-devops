import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBanner, Loading } from '../../components/Status.jsx';

export default function TeacherDashboard() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/courses/mine');
      setCourses(data.courses);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(courseId) {
    setDeletingId(courseId);
    setError('');
    try {
      await api(`/courses/${courseId}`, { method: 'DELETE' });
      setConfirmId(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  const totalLessons = courses.reduce((sum, c) => sum + Number(c.lesson_count || 0), 0);
  const totalStudents = courses.reduce((sum, c) => sum + Number(c.student_count || 0), 0);

  return (
    <div className="container page" data-testid="teacher-dashboard">
      <div className="page-head">
        <div>
          <h1>Teacher dashboard</h1>
          <p className="muted">Create courses, manage lessons and grade your students.</p>
        </div>
        <Link to="/teacher/courses/new" className="btn btn-primary" data-testid="teacher-new-course">
          + New course
        </Link>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <div className="grid grid-3 stats-grid">
        <div className="card stat-card">
          <span className="stat-label">My courses</span>
          <strong className="stat-value" data-testid="teacher-stat-courses">
            {courses.length}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="stat-label">Total lessons</span>
          <strong className="stat-value" data-testid="teacher-stat-lessons">
            {totalLessons}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="stat-label">Total enrollments</span>
          <strong className="stat-value" data-testid="teacher-stat-students">
            {totalStudents}
          </strong>
        </div>
      </div>

      {loading && <Loading label="Loading your courses..." />}
      {!loading && !error && courses.length === 0 && (
        <div className="card empty-state" data-testid="teacher-empty">
          <h3>You have not created any courses yet</h3>
          <p>Create your first course and start adding lessons.</p>
          <Link to="/teacher/courses/new" className="btn btn-primary">
            Create a course
          </Link>
        </div>
      )}
      {!loading && !error && courses.length > 0 && (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Course</th>
                <th>Category</th>
                <th>Level</th>
                <th>Lessons</th>
                <th>Students</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {courses.map((course) => (
                <tr key={course.id} data-testid="teacher-course-row" data-course-id={course.id}>
                  <td>
                    <strong>{course.title}</strong>
                  </td>
                  <td>{course.category}</td>
                  <td>{course.level}</td>
                  <td>{course.lesson_count}</td>
                  <td>{course.student_count}</td>
                  <td className="table-actions">
                    <Link
                      to={`/teacher/courses/${course.id}`}
                      className="btn btn-secondary btn-sm"
                      data-testid="teacher-course-manage"
                    >
                      Manage
                    </Link>
                    {confirmId === course.id ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(course.id)}
                          disabled={deletingId === course.id}
                          data-testid="teacher-course-delete-confirm"
                        >
                          {deletingId === course.id ? 'Deleting...' : 'Confirm delete'}
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmId(null)}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => setConfirmId(course.id)}
                        data-testid="teacher-course-delete"
                      >
                        Delete
                      </button>
                    )}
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
