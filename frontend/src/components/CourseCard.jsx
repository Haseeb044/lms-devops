import { Link } from 'react-router-dom';

export default function CourseCard({ course }) {
  return (
    <article className="card course-card" data-testid="course-card" data-course-id={course.id}>
      <div className="course-card-top">
        <span className="badge badge-category">{course.category}</span>
        <span className="badge badge-level">{course.level}</span>
      </div>
      <h3 className="course-card-title">
        <Link to={`/courses/${course.id}`} data-testid="course-card-link">
          {course.title}
        </Link>
      </h3>
      <p className="course-card-desc">{course.description}</p>
      <div className="course-card-meta">
        <span>By {course.teacher_name}</span>
        <span>
          {course.lesson_count} lesson{course.lesson_count === 1 ? '' : 's'}
        </span>
        {course.student_count !== undefined && (
          <span>
            {course.student_count} student{course.student_count === 1 ? '' : 's'}
          </span>
        )}
      </div>
      <Link to={`/courses/${course.id}`} className="btn btn-secondary btn-sm" data-testid="course-card-view">
        View course
      </Link>
    </article>
  );
}
