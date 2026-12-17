/**
 * Records every HTTP request into http_requests_total and
 * http_request_duration_seconds. Routes are labelled by their Express route
 * pattern (not the raw URL) to keep Prometheus cardinality bounded.
 */
export function metricsMiddleware(metrics) {
  return (req, res, next) => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      let route = 'unmatched';
      if (req.route) {
        const full = `${req.baseUrl || ''}${req.route.path}`;
        route = full.length > 1 && full.endsWith('/') ? full.slice(0, -1) : full;
      } else if (['/metrics', '/health', '/health/ready'].includes(req.path)) {
        route = req.path;
      }
      const labels = {
        method: req.method,
        route,
        status_code: String(res.statusCode),
      };
      metrics.httpRequestsTotal.inc(labels);
      metrics.httpRequestDurationSeconds.observe(labels, Number(process.hrtime.bigint() - start) / 1e9);
    });
    next();
  };
}
