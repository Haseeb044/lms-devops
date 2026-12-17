export function publicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    bio: row.bio ?? '',
    isActive: row.is_active !== false,
    createdAt: row.created_at,
  };
}

export function signToken(jwt, cfg, user) {
  return jwt.sign({ sub: user.id, role: user.role }, cfg.jwtSecret, {
    expiresIn: cfg.jwtExpiresIn,
  });
}

export function isUniqueViolation(err) {
  return Boolean(err && err.code === '23505');
}
