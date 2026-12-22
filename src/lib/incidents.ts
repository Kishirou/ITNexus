import { ApiError } from './api';
import { useApp } from './app';

export const isGone = (e: unknown) => e instanceof ApiError && e.status === 404;
export const isClosed = (e: unknown) => e instanceof ApiError && e.code === 'closed';

/** Words and times that the incident and maintenance screens share. */
export function useIncidentWords() {
  const { t, lang, errorText } = useApp();
  const x = t.incidents, locale = lang === 'id' ? 'id-ID' : 'en-GB';
  const clock = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace('.', ':');
  const day = (iso: string, long = false, weekday = long) => {
    const d = new Date(iso), year = d.getFullYear() !== new Date().getFullYear();
    return d.toLocaleDateString(locale, { ...(weekday ? { weekday: long ? 'long' : 'short' } : {}), month: long ? 'long' : 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) }).replace(',', '');
  };
  return {
    clock, day,
    /** "Sabtu 26 Desember, 20:00 sampai 21:00"; the second day is named only when it is another one. */
    period: (a: string, b: string, long = false) => x.period(`${day(a, long, true)}, ${clock(a)}`, new Date(a).toDateString() === new Date(b).toDateString() ? clock(b) : `${day(b, long, true)}, ${clock(b)}`),
    lasted: (a: string, b: string) => {
      const m = Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 60e3)), h = Math.round(m / 60);
      return m < 60 ? x.minutes(m) : h < 24 ? x.hours(h) : x.days(Math.round(m / 1440));
    },
    say: (e: unknown, closed = x.closedAlready, gone = x.gone) => (isClosed(e) ? closed : isGone(e) ? gone : errorText(e)),
    /** The server's field errors in our own words (its own are for developers). */
    fieldErrors: (e: unknown): Record<string, string> => (e instanceof ApiError ? Object.fromEntries(Object.keys(e.fields ?? {}).map(k => k.split('.')[0]!).filter(k => x.need[k]).map(k => [k, x.need[k]!])) : {}),
  };
}
