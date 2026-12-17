import { useEffect, useState } from 'react';
import { api } from '../api.js';
import CourseCard from '../components/CourseCard.jsx';
import { ErrorBanner, Loading } from '../components/Status.jsx';

export default function Catalog() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api('/courses/categories', { token: null })
      .then((data) => {
        if (!cancelled) setCategories(data.categories);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (category) params.set('category', category);
      const qs = params.toString();
      api(`/courses${qs ? `?${qs}` : ''}`, { token: null })
        .then((data) => {
          if (!cancelled) setCourses(data.courses);
        })
        .catch((err) => {
          if (!cancelled) setError(err.message);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, category, reloadKey]);

  return (
    <div className="container page" data-testid="catalog-page">
      <div className="page-head">
        <div>
          <h1>Course catalog</h1>
          <p className="muted">Find the right course for you. Search by keyword or filter by category.</p>
        </div>
      </div>

      <div className="card filter-bar">
        <div className="field field-grow">
          <label htmlFor="catalog-search">Search courses</label>
          <input
            id="catalog-search"
            type="search"
            placeholder="Search by title, description or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="catalog-search"
          />
        </div>
        <div className="field">
          <label htmlFor="catalog-category">Category</label>
          <select
            id="catalog-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            data-testid="catalog-category"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.category} value={cat.category}>
                {cat.category} ({cat.count})
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && <Loading label="Loading courses..." />}
      {!loading && error && <ErrorBanner message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {!loading && !error && (
        <>
          <p className="muted result-count" data-testid="catalog-count">
            {courses.length} course{courses.length === 1 ? '' : 's'} found
          </p>
          {courses.length === 0 ? (
            <div className="card empty-state" data-testid="catalog-empty">
              <h3>No courses found</h3>
              <p>Try a different search term or clear the category filter.</p>
            </div>
          ) : (
            <div className="grid grid-3">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
