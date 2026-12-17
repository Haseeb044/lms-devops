import { useNavigate } from 'react-router-dom';
import { api } from '../../api.js';
import CourseForm from '../../components/CourseForm.jsx';

export default function NewCourse() {
  const navigate = useNavigate();

  async function handleCreate(payload) {
    await api('/courses', { method: 'POST', body: payload });
    navigate('/teacher');
  }

  return (
    <div className="container page narrow" data-testid="new-course-page">
      <div className="page-head">
        <div>
          <h1>Create a new course</h1>
          <p className="muted">Give your course a clear title and description. You can add lessons next.</p>
        </div>
      </div>
      <div className="card">
        <CourseForm
          submitLabel="Create course"
          onSubmit={handleCreate}
          onCancel={() => navigate('/teacher')}
        />
      </div>
    </div>
  );
}
