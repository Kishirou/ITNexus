export async function audit(pool, userId, action, target, before, after, now) {
  await pool.query('INSERT INTO audit_log (user_id, action, target, before_json, after_json, created_at) VALUES (?,?,?,?,?,?)',
    [userId, action, target, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null, now]);
}
