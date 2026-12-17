import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import CourseForm from '../../components/CourseForm.jsx';
import { ErrorBanner, Loading } from '../../components/Status.jsx';
import StudentGradeRow from './StudentGradeRow.jsx';

export default function ManageCourse() {
  const { id } = useParams();
  const [course, setCourse] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContent, setLessonContent] = useState('');
  const [lessonDuration, setLessonDuration] = useState('10');
  const [lessonError, setLessonError] = useState('');
  const [addingLesson, setAddingLesson] = useState(false);
  const [deletingLessonId, setDeletingLessonId] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const [courseData, studentData] = await Promise.all([
        api(`/courses/${id}`),
        api(`/courses/${id}/students`),
      ]);
      setCourse(courseData.course);
      setStudents(studentData.students);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  async function handleUpdateCourse(payload) {
    const data = await api(`/courses/${id}`, { method: 'PUT', body: payload });
    setCourse((prev) => ({ ...prev, ...data.course }));
  }

  async function handleAddLesson(event) {
    event.preventDefault();
    setLessonError('');
    if (lessonTitle.trim().length < 2) {
      setLessonError('Lesson title must be at least 2 characters');
      return;
    }
    if (!lessonContent.trim()) {
      setLessonError('Lesson content is required');
      return;
    }
    setAddingLesson(true);
    try {
      await api(`/courses/${id}/lessons`, {
        method: 'POST',
        body: {
          title: lessonTitle.trim(),
          content: lessonContent.trim(),
          durationMinutes: Number(lessonDuration) || 10,
        },
      });
      setLessonTitle('');
      setLessonContent('');
      setLessonDuration('10');
      await load();
    } catch (err) {
      setLessonError(err.message);
    } finally {
      setAddingLesson(false);
    }
  }

  async function handleDeleteLesson(lessonId) {
    setLessonError('');
    setDeletingLessonId(lessonId);
    try {
      await api(`/lessons/${lessonId}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setLessonError(err.message);
    } finally {
      setDeletingLessonId(null);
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
        <Link to="/teacher" className="btn btn-secondary">
          Back to teacher dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="container page" data-testid="manage-course">
      <Link to="/teacher" className="back-link">
        &larr; Back to teacher dashboard
      </Link>
      <div className="page-head">
        <div>
          <h1>{course.title}</h1>
          <p className="muted">
            {course.category} &middot; {course.level} &middot; {course.lessons.length} lessons &middot; {course.student_count} students
          </p>
        </div>
      </div>

      <div className="manage-grid">
        <section className="card">
          <h2>Edit course details</h2>
          <CourseForm
            initial={{ title: course.title, description: course.description, category: course.category, level: course.level }}
            submitLabel="Save changes"
            onSubmit={handleUpdateCourse}
          />
        </section>

        <section className="card">
          <h2>Add a lesson</h2>
          <form onSubmit={handleAddLesson} noValidate>
            <div className="field">
              <label htmlFor="lesson-title-input">Lesson title</label>
              <input
                id="lesson-title-input"
                type="text"
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="e.g. Getting started"
                maxLength={150}
                data-testid="lesson-title-input"
              />
            </div>
            <div className="field">
              <label htmlFor="lesson-content-input">Lesson content</label>
              <textarea
                id="lesson-content-input"
                rows={4}
                value={lessonContent}
                onChange={(e) => setLessonContent(e.target.value)}
                placeholder="Write the lesson material..."
                maxLength={20000}
                data-testid="lesson-content-input"
              />
            </div>
            <div className="field">
              <label htmlFor="lesson-duration-input">Duration (minutes)</label>
              <input
                id="lesson-duration-input"
                type="number"
                min="1"
                max="600"
                value={lessonDuration}
                onChange={(e) => setLessonDuration(e.target.value)}
                data-testid="lesson-duration-input"
              />
            </div>
            {lessonError && (
              <div className="alert alert-error" data-testid="lesson-error" role="alert">
                {lessonError}
              </div>
            )}
            <button type="submit" className="btn btn-primary" disabled={addingLesson} data-testid="lesson-submit">
              {addingLesson ? 'Adding...' : 'Add lesson'}
            </button>
          </form>
        </section>
      </div>

      <section className="card">
        <h2>Lessons ({course.lessons.length})</h2>
        {course.lessons.length === 0 && <p className="muted">No lessons yet. Add your first lesson above.</p>}
        <div className="stack" data-testid="manage-lessons">
          {course.lessons.map((lesson, index) => (
            <article key={lesson.id} className="lesson-manage-row" data-testid="lesson-row" data-lesson-id={lesson.id}>
              <div className="lesson-item-head">
                <span className="lesson-index">{index + 1}</span>
                <div>
                  <strong>{lesson.title}</strong>
                  <small className="muted"> {lesson.duration_minutes} min</small>
                  <p className="lesson-preview">{lesson.content}</p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                onClick={() => handleDeleteLesson(lesson.id)}
                disabled={deletingLessonId === lesson.id}
                data-testid="lesson-delete"
              >
                {deletingLessonId === lesson.id ? 'Deleting...' : 'Delete'}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="card table-card">
        <h2>Enrolled students &amp; grades</h2>
        {students.length === 0 ? (
          <p className="muted" data-testid="no-students">
            No students have enrolled in this course yet.
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Progress</th>
                <th>Current grade</th>
                <th>Enter / edit grade</th>
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <StudentGradeRow
                  key={student.enrollment_id}
                  student={student}
                  onGradeSaved={(enrollmentId, grade) =>
                    setStudents((prev) =>
                      prev.map((item) =>
                        item.enrollment_id === enrollmentId
                          ? { ...item, score: grade.score, feedback: grade.feedback, grade_updated_at: grade.updated_at }
                          : item
                      )
                    )
                  }
                />
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
