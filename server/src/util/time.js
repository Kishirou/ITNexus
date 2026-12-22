// Local days/weeks/months in a time zone, returned as UTC instants. No date library.
function parts(date, tz) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const o = Object.fromEntries(f.formatToParts(date).map(p => [p.type, p.value]));
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, mi: +o.minute, s: +o.second };
}
function offsetMs(date, tz) {
  const p = parts(date, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(date.getTime() / 1000) * 1000;
}
// UTC instant of local midnight y-m-d in tz
export function localMidnight(y, m, d, tz) {
  const guess = new Date(Date.UTC(y, m - 1, d));
  return new Date(guess.getTime() - offsetMs(guess, tz));
}
export function localDate(date, tz) {
  const p = parts(date, tz);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}
export function dateRangeOf(from, to, tz) {
  const [y1, m1, d1] = from.split('-').map(Number), [y2, m2, d2] = to.split('-').map(Number);
  return { start: localMidnight(y1, m1, d1, tz), end: localMidnight(y2, m2, d2 + 1, tz) };
}
export function dayRange(date, tz) {
  const p = parts(date, tz);
  return { start: localMidnight(p.y, p.m, p.d, tz), end: localMidnight(p.y, p.m, p.d + 1, tz) };
}
export function weekRange(date, tz) {
  const p = parts(date, tz);
  const dow = (new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay() + 6) % 7; // Monday = 0
  return { start: localMidnight(p.y, p.m, p.d - dow, tz), end: localMidnight(p.y, p.m, p.d - dow + 7, tz) };
}
export function monthRange(date, tz) {
  const p = parts(date, tz);
  return { start: localMidnight(p.y, p.m, 1, tz), end: localMidnight(p.y, p.m + 1, 1, tz) };
}
