export const DEFAULTS = {
  siteName: 'ITNexus',
  color: '#5b3aa6',
  categories: [
    { id: 'Tidak bisa dibuka', en: "Can't open it" },
    { id: 'Tidak bisa masuk', en: "Can't log in" },
    { id: 'Sangat lambat', en: 'Very slow' },
    { id: 'Lainnya', en: 'Something else' },
  ],
  kuma: { url: '', slug: '' },
  notify: { report: true, reply: true, service: true },
};
const KEYS = Object.keys(DEFAULTS);

export async function getSettings(pool) {
  const [rows] = await pool.query('SELECT k, v FROM settings');
  const stored = Object.fromEntries(rows.map(r => [r.k, r.v]));
  const s = {};
  for (const k of KEYS) s[k] = k in stored ? stored[k] : structuredClone(DEFAULTS[k]);
  const [[logo]] = await pool.query('SELECT UNIX_TIMESTAMP(updated_at) * 1000 AS v FROM site_logo WHERE id = 1');
  s.logoUrl = logo ? `/api/public/logo?v=${Math.round(Number(logo.v))}` : null;
  return s;
}

export async function saveSettings(pool, partial) {
  for (const k of KEYS) {
    if (!(k in partial)) continue;
    await pool.query('INSERT INTO settings (k, v) VALUES (?, CAST(? AS JSON)) ON DUPLICATE KEY UPDATE v = VALUES(v)', [k, JSON.stringify(partial[k])]);
  }
  return getSettings(pool);
}

/** Contrast of white text on this colour (WCAG). */
export function whiteContrast(hex) {
  const l = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] + 0.05);
}
