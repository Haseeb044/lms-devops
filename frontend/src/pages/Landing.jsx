import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import CourseCard from '../components/CourseCard.jsx';
import { ErrorBanner, Loading } from '../components/Status.jsx';
import { roleHome } from '../utils.js';

const STEPS = [
  {
    title: 'Create your free account',
    text: 'Sign up in seconds as a student and get your own learning dashboard.',
  },
  {
    title: 'Enroll in a course',
    text: 'Browse the catalog, filter by category, and enroll in the courses that match your goals.',
  },
  {
    title: 'Learn and track progress',
    text: 'Complete lessons at your own pace, track progress and review your grades.',
  },
];

export default function Landing() {
  const { user } = useAuth();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadFeatured() {
    setLoading(true);
    setError('');
    try {
      const data = await api('/courses', { token: null });
      setCourses(data.courses.slice(0, 3));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadFeatured();
  }, []);

  return (
    <div className="landing">
      <section className="hero" data-testid="landing-hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="eyebrow">LearnHub LMS</span>
            <h1>Learn new skills. Teach what you love.</h1>
            <p className="hero-lead">
              A simple, modern learning management system for students, teachers and administrators. Enroll in
              courses, follow structured lessons and track your progress in one place.
            </p>
            <div className="hero-actions">
              {user ? (
                <Link to={roleHome(user.role)} className="btn btn-primary btn-lg" data-testid="cta-dashboard">
                  Go to dashboard
                </Link>
              ) : (
                <>
                  <Link to="/signup" className="btn btn-primary btn-lg" data-testid="cta-signup">
                    Sign up free
                  </Link>
                  <Link to="/login" className="btn btn-secondary btn-lg" data-testid="cta-login">
                    Login
                  </Link>
                </>
              )}
              <Link to="/courses" className="btn btn-ghost btn-lg" data-testid="cta-browse">
                Browse courses
              </Link>
            </div>
          </div>
          <div className="hero-card" aria-hidden="true">
            <div className="hero-card-row">
              <span className="dot dot-a" />
              <div>
                <strong>Web Development Fundamentals</strong>
                <small>4 lessons - Beginner</small>
              </div>
            </div>
            <div className="hero-progress">
              <span style={{ width: '75%' }} />
            </div>
            <div className="hero-card-row">
              <span className="dot dot-b" />
              <div>
                <strong>DevOps Foundations</strong>
                <small>3 lessons - Beginner</small>
              </div>
            </div>
            <div className="hero-progress">
              <span style={{ width: '40%' }} />
            </div>
            <div className="hero-card-row">
              <span className="dot dot-c" />
              <div>
                <strong>Cloud Computing with AWS</strong>
                <small>3 lessons - Intermediate</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" data-testid="featured-courses">
        <div className="container">
          <div className="section-head">
            <div>
              <h2>Featured courses</h2>
              <p>Hand-picked courses to get you started.</p>
            </div>
            <Link to="/courses" className="btn btn-secondary btn-sm">
              View all courses
            </Link>
          </div>
          {loading && <Loading label="Loading featured courses..." />}
          {!loading && error && <ErrorBanner message={error} onRetry={loadFeatured} />}
          {!loading && !error && courses.length === 0 && (
            <p className="muted" data-testid="featured-empty">
              No courses have been published yet. Check back soon!
            </p>
          )}
          {!loading && !error && courses.length > 0 && (
            <div className="grid grid-3">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section section-alt" data-testid="how-it-works">
        <div className="container">
          <div className="section-head">
            <div>
              <h2>How it works</h2>
              <p>Three simple steps from signup to your first completed lesson.</p>
            </div>
          </div>
          <div className="grid grid-3">
            {STEPS.map((step, index) => (
              <div className="card step-card" key={step.title}>
                <span className="step-number">{index + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container cta-band">
          <div>
            <h2>Ready to start learning?</h2>
            <p>Join LearnHub today and take control of your learning journey.</p>
          </div>
          <div className="cta-band-actions">
            {user ? (
              <Link to={roleHome(user.role)} className="btn btn-primary btn-lg">
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/signup" className="btn btn-primary btn-lg">
                  Create account
                </Link>
                <Link to="/courses" className="btn btn-secondary btn-lg">
                  Explore courses
                </Link>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
