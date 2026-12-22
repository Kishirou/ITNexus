import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, api, type Label, type Lang, type Site } from './api';
import { strings, type Strings } from './strings';

/** Storage can be blocked or empty; the app works without it. */
export const store = {
  get(k: string) { try { return localStorage.getItem(`itnexus_${k}`); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(`itnexus_${k}`, v); } catch { /* not kept */ } },
};

interface Toast { id: number; text: string; bad: boolean }
interface App {
  t: Strings; lang: Lang; setLang: (l: Lang) => void; label: (l: Label) => string;
  site: Site; reloadSite: () => void;
  dark: boolean; toggleDark: () => void;
  toast: (text: string, bad?: boolean) => void;
  errorText: (e: unknown) => string;
  /** "14:05" today, otherwise "21 Des, 14:05". */
  when: (iso: string) => string;
  ago: (iso: string) => string;
}
const Ctx = createContext<App | null>(null);
export const useApp = () => useContext(Ctx)!;

const systemDark = matchMedia('(prefers-color-scheme: dark)');
let seq = 0;

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (store.get('lang') === 'en' ? 'en' : 'id'));
  const [theme, setTheme] = useState(() => store.get('theme'));
  const [system, setSystem] = useState(systemDark.matches);
  const [site, setSite] = useState<Site>({ siteName: '', logoUrl: null, color: '' });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const t = strings[lang];
  const dark = theme ? theme === 'dark' : system;

  useEffect(() => { const f = () => setSystem(systemDark.matches); systemDark.addEventListener('change', f); return () => systemDark.removeEventListener('change', f); }, []);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const reloadSite = useCallback(() => { api.site().then(setSite).catch(() => setSite(s => (s.siteName ? s : { ...s, siteName: 'ITNexus' }))); }, []);
  useEffect(reloadSite, [reloadSite]);
  useEffect(() => {
    if (site.color) document.documentElement.style.setProperty('--brand', site.color);
    if (site.siteName) document.title = site.siteName;
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) icon.href = site.logoUrl || '/favicon.svg';
  }, [site]);

  const value = useMemo<App>(() => {
    const locale = lang === 'id' ? 'id-ID' : 'en-GB';
    return {
      t, lang, site, reloadSite, dark,
      setLang: l => { setLangState(l); store.set('lang', l); },
      label: l => (lang === 'en' && l.en ? l.en : l.id),
      toggleDark: () => { const next = dark ? 'light' : 'dark'; setTheme(next); store.set('theme', next); },
      toast: (text, bad = false) => { const id = ++seq; setToasts(x => [...x, { id, text, bad }]); setTimeout(() => setToasts(x => x.filter(y => y.id !== id)), 5000); },
      errorText: e => (e instanceof ApiError && t.errors[e.code]) || t.errors.other!,
      when: iso => {
        const d = new Date(iso), time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':');
        return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString(locale, { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })}, ${time}`;
      },
      ago: iso => {
        const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)), f = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
        return s < 60 ? f.format(-s, 'second') : s < 3600 ? f.format(-Math.round(s / 60), 'minute') : s < 86400 ? f.format(-Math.round(s / 3600), 'hour') : f.format(-Math.round(s / 86400), 'day');
      },
    };
  }, [t, lang, site, reloadSite, dark]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:items-end">
        {toasts.map(x => <div key={x.id} className={`max-w-sm rounded-2xl px-5 py-3 font-semibold shadow-lg ${x.bad ? 'bg-bad text-bad-ink' : 'bg-ok text-ok-ink'}`}>{x.text}</div>)}
      </div>
    </Ctx.Provider>
  );
}

/** Loads something and keeps it fresh while the page is visible. An answer to an older question is thrown away. */
export function useLive<T>(load: () => Promise<T>, deps: unknown[], every = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const turn = useRef(0);
  const fn = useRef(load); fn.current = load;
  const reload = useCallback(async () => {
    const mine = ++turn.current;
    try { const d = await fn.current(); if (mine === turn.current) { setData(d); setError(null); } } catch (e) { if (mine === turn.current) setError(e); }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setData(null); setError(null); void reload(); return () => { turn.current++; }; }, deps);
  useEffect(() => {
    if (!every) return;
    const go = () => { if (!document.hidden) void reload(); };
    const id = setInterval(go, every); document.addEventListener('visibilitychange', go);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', go); };
  }, [every, reload]);
  /** Shows a newer answer (from a change just made) and drops any load still under way. */
  const put = useCallback((d: T) => { turn.current++; setData(d); setError(null); }, []);
  return { data, error, reload, put };
}
