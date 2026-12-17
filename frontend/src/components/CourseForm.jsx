import { useState } from 'react';

const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

export default function CourseForm({ initial, submitLabel = 'Save course', onSubmit, onCancel }) {
  const [title, setTitle] = useState(initial?.title || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [category, setCategory] = useState(initial?.category || '');
  const [level, setLevel] = useState(initial?.level || 'Beginner');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (title.trim().length < 3) {
      setError('Title must be at least 3 characters');
      return;
    }
    if (description.trim().length < 10) {
      setError('Description must be at least 10 characters');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        category: category.trim() || 'General',
        level,
      });
      setSuccess('Course saved successfully');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate data-testid="course-form">
      <div className="field">
        <label htmlFor="course-title-input">Course title</label>
        <input
          id="course-title-input"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Introduction to Linux"
          maxLength={120}
          data-testid="course-title-input"
        />
      </div>
      <div className="field">
        <label htmlFor="course-description-input">Description</label>
        <textarea
          id="course-description-input"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What will students learn in this course?"
          maxLength={2000}
          data-testid="course-description-input"
        />
      </div>
      <div className="field-row">
        <div className="field field-grow">
          <label htmlFor="course-category-input">Category</label>
          <input
            id="course-category-input"
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="e.g. DevOps"
            maxLength={40}
            data-testid="course-category-input"
          />
        </div>
        <div className="field">
          <label htmlFor="course-level-input">Level</label>
          <select
            id="course-level-input"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            data-testid="course-level-input"
          >
            {LEVELS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error && (
        <div className="alert alert-error" data-testid="course-form-error" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="alert alert-success" data-testid="course-form-success" role="status">
          {success}
        </div>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={saving} data-testid="course-submit">
          {saving ? 'Saving...' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel} data-testid="course-cancel">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
