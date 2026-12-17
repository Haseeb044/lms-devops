import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorBanner, Loading } from '../../components/Status.jsx';

export default function AdminCourses() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/admin/courses');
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

  return (
    <div className="container page" data-testid="admin-courses">
      <div className="page-head">
        <div>
          <h1>Manage all courses</h1>
          <p className="muted">Review every course on the platform and remove inappropriate content.</p>
        </div>
      </div>

      {loading && <Loading label="Loading courses..." />}
      {!loading && error && <ErrorBanner message={error} onRetry={load} />}
      {!loading && !error && courses.length === 0 && (
        <div className="card empty-state" data-testid="admin-courses-empty">
          <h3>No courses on the platform yet</h3>
          <p>Courses created by teachers will appear here.</p>
        </div>
      )}
      {!loading && !error && courses.length > 0 && (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Course</th>
                <th>Teacher</th>
                <th>Category</th>
                <th>Lessons</th>
                <th>Students</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {courses.map((course) => (
                <tr key={course.id} data-testid="admin-course-row" data-course-id={course.id}>
                  <td>
                    <Link to={`/courses/${course.id}`}>
                      <strong>{course.title}</strong>
                    </Link>
                  </td>
                  <td>{course.teacher_name}</td>
                  <td>{course.category}</td>
                  <td>{course.lesson_count}</td>
                  <td>{course.student_count}</td>
                  <td className="table-actions">
                    {confirmId === course.id ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(course.id)}
                          disabled={deletingId === course.id}
                          data-testid="admin-course-delete-confirm"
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
                        data-testid="admin-course-delete"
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
