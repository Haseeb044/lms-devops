import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CourseForm from '../components/CourseForm.jsx';

describe('CourseForm', () => {
  it('renders prefilled values for editing', () => {
    render(
      <CourseForm
        initial={{ title: 'Existing title', description: 'Existing description text', category: 'DevOps', level: 'Advanced' }}
        onSubmit={vi.fn()}
      />
    );
    expect(screen.getByTestId('course-title-input')).toHaveValue('Existing title');
    expect(screen.getByTestId('course-category-input')).toHaveValue('DevOps');
    expect(screen.getByTestId('course-level-input')).toHaveValue('Advanced');
  });

  it('validates short titles and descriptions', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<CourseForm onSubmit={onSubmit} />);
    await user.type(screen.getByTestId('course-title-input'), 'ab');
    await user.click(screen.getByTestId('course-submit'));
    expect(screen.getByTestId('course-form-error')).toHaveTextContent('at least 3 characters');

    await user.type(screen.getByTestId('course-title-input'), 'c');
    await user.type(screen.getByTestId('course-description-input'), 'short');
    await user.click(screen.getByTestId('course-submit'));
    expect(screen.getByTestId('course-form-error')).toHaveTextContent('at least 10 characters');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits trimmed data with a default category and shows success', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<CourseForm onSubmit={onSubmit} submitLabel="Create course" />);
    await user.type(screen.getByTestId('course-title-input'), '  Docker Deep Dive  ');
    await user.type(screen.getByTestId('course-description-input'), '  Learn containers from scratch.  ');
    await user.selectOptions(screen.getByTestId('course-level-input'), 'Intermediate');
    await user.click(screen.getByTestId('course-submit'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        title: 'Docker Deep Dive',
        description: 'Learn containers from scratch.',
        category: 'General',
        level: 'Intermediate',
      })
    );
    expect(await screen.findByTestId('course-form-success')).toBeInTheDocument();
  });

  it('surfaces errors returned by the API', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Title is too long'));
    const user = userEvent.setup();
    render(<CourseForm onSubmit={onSubmit} />);
    await user.type(screen.getByTestId('course-title-input'), 'Valid title');
    await user.type(screen.getByTestId('course-description-input'), 'A long enough description');
    await user.click(screen.getByTestId('course-submit'));
    await waitFor(() => expect(screen.getByTestId('course-form-error')).toHaveTextContent('Title is too long'));
  });
});
