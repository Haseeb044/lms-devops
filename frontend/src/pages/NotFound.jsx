import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="container page" data-testid="not-found">
      <div className="card not-found-card">
        <span className="not-found-code">404</span>
        <h1>Page not found</h1>
        <p className="muted">The page you are looking for does not exist or has been moved.</p>
        <Link to="/" className="btn btn-primary">
          Back to home
        </Link>
      </div>
    </div>
  );
}
