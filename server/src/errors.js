export function httpError(status, code, message, extra) {
  const e = new Error(message || code);
  Object.assign(e, { status, code, extra });
  return e;
}

// Validate with a zod schema; on failure throw 400 invalid with per-field messages.
export function parse(schema, body) {
  const r = schema.safeParse(body ?? {});
  if (r.success) return r.data;
  const fields = {};
  for (const i of r.error.issues) { const k = i.path.join('.') || '_'; fields[k] ??= i.message; }
  throw httpError(400, 'invalid', 'Please check the highlighted fields', { fields });
}

export const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
