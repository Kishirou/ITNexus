import { BookOpen, ExternalLink, KeyRound, LayoutDashboard, LogOut, Menu, MessageSquareText, Server, SlidersHorizontal, TriangleAlert, Users, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { ApiError, api, type Pulse, type User } from '../lib/api';
import { useApp, useLive } from '../lib/app';
import { Heartbeat } from './Heartbeat';
import { Switches } from './VisitorLayout';
import { Field, Logo, Modal, Wait, btn, inputClass } from './ui';

export interface StaffCtx { user: User; refreshPulse: () => void }
export const useStaff = () => useOutletContext<StaffCtx>();

export function StaffLayout() {
  const { t, site, toast, errorText } = useApp();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [out, setOut] = useState(false);
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState(false);
  const load = () => { setError(null); api.me().then(setUser).catch(e => (e instanceof ApiError && e.status === 401 ? setOut(true) : setError(e))); };
  useEffect(load, []);
  useEffect(() => { const f = () => setOut(true); window.addEventListener('itnexus:logged-out', f); return () => window.removeEventListener('itnexus:logged-out', f); }, []);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  const { data: pulse, reload } = useLive<Pulse | null>(() => (user ? api.pulse() : Promise.resolve(null)), [user?.id], 60e3);

  if (out) return <Navigate to="/staff/login" replace state={{ from: pathname }} />;
  if (!user) return <main className="mx-auto max-w-md p-6"><Wait error={error} retry={load} /></main>;
  const admin = user.role === 'admin';
  if (!admin && /^\/staff\/(users|settings)/.test(pathname)) return <Navigate to="/staff" replace />;

  const items = [
    ['/staff', t.nav.overview, LayoutDashboard], ['/staff/reports', t.nav.reports, MessageSquareText], ['/staff/incidents', t.incidents.nav, TriangleAlert], ['/staff/services', t.nav.services, Server], ['/staff/guides', t.guides.nav, BookOpen],
    ...(admin ? [['/staff/users', t.nav.users, Users], ['/staff/settings', t.nav.settings, SlidersHorizontal]] as const : []),
  ] as const;
  const logout = async () => { try { await api.logout(); nav('/', { replace: true }); } catch (e) { toast(errorText(e), true); } };
  const quiet = 'flex min-h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left text-base text-white/80 no-underline hover:bg-white/10 hover:text-white';

  return (
    <div className="lg:flex">
      <aside className="side flex shrink-0 flex-col gap-5 px-4 py-4 lg:sticky lg:top-0 lg:h-dvh lg:w-[250px] lg:overflow-y-auto lg:py-6">
        <div className="flex items-center justify-between gap-3">
          <Link to="/staff" className="flex min-w-0 items-center gap-3 px-1 text-[19px] font-bold leading-tight text-white no-underline"><Logo size={46} /><span className="min-w-0 break-words">{site.siteName}</span></Link>
          <button type="button" aria-expanded={open} aria-controls="staff-menu" aria-label={open ? t.nav.closeMenu : t.nav.openMenu} onClick={() => setOpen(!open)} className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 lg:hidden">
            {open ? <X aria-hidden /> : <Menu aria-hidden />}{!open && !!pulse?.waiting && <span className="absolute right-0 top-0 size-3 rounded-full bg-gold" />}
          </button>
        </div>
        <div id="staff-menu" className={`${open ? 'flex' : 'hidden'} grow flex-col gap-5 lg:flex`}>
          <nav aria-label={t.nav.staff} className="flex flex-col gap-1">
            {items.map(([to, name, Icon]) => (
              <NavLink key={to} to={to} end={to === '/staff'} className={({ isActive: on }) => { const isActive = on || (to === '/staff/incidents' && pathname.startsWith('/staff/maintenance')); return `flex min-h-[46px] items-center gap-3 rounded-[14px] px-3.5 no-underline ${isActive ? 'bg-brand font-semibold text-white shadow-[0_0_24px_var(--glow)] dark:bg-brand-light' : 'text-white/80 hover:bg-white/10 hover:text-white'}`; }}>
                {({ isActive }) => <><Icon aria-hidden className={`size-5 shrink-0 ${isActive ? 'text-gold' : 'opacity-75'}`} /><span className="grow">{name}</span>{to === '/staff/reports' && !!pulse?.waiting && <span className="rounded-full bg-gold px-2.5 text-sm font-bold text-gold-ink">{pulse.waiting}</span>}</>}
              </NavLink>
            ))}
          </nav>
          <div className="mt-auto">
            <Heartbeat state={pulse?.state ?? null} />
            <div className="mb-1 mt-3 flex items-center gap-3 px-1">
              <span aria-hidden className="flex size-[42px] shrink-0 items-center justify-center rounded-full bg-brand font-bold shadow-[0_0_0_2px_var(--brand-light)]">{user.name.trim()[0]?.toUpperCase()}</span>
              <span className="min-w-0 leading-snug"><span className="block truncate font-semibold">{user.name}</span><span className="block text-[15px] text-white/75">{t.users[user.role]}</span></span>
            </div>
            <Link to="/" className={quiet}><ExternalLink aria-hidden className="size-4.5 opacity-75" />{t.nav.publicPage}</Link>
            <button type="button" onClick={() => setAccount(true)} className={quiet}><KeyRound aria-hidden className="size-4.5 opacity-75" />{t.account.title}</button>
            <button type="button" onClick={logout} className={quiet}><LogOut aria-hidden className="size-4.5 opacity-75" />{t.nav.logout}</button>
            <Switches className="mt-1 [&_button:hover]:bg-white/10" />
          </div>
        </div>
      </aside>
      <main className="min-w-0 grow px-4 py-7 sm:px-9 lg:py-8"><div className="mx-auto max-w-[1180px]"><Outlet context={{ user, refreshPulse: reload } satisfies StaffCtx} /></div></main>
      {account && <Account onClose={() => setAccount(false)} />}
    </div>
  );
}

function Account({ onClose }: { onClose: () => void }) {
  const { t, toast, errorText } = useApp();
  const [a, setA] = useState(''), [b, setB] = useState(''), [error, setError] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault(); setError('');
    if (b.length < 8) return setError(t.users.min8);
    try { await api.password(a, b); toast(t.account.done); onClose(); } catch (err) { setError(err instanceof ApiError && err.code === 'bad_credentials' ? t.account.wrong : errorText(err)); }
  }
  return (
    <Modal title={t.account.title} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-5">
        <Field label={t.account.current}>{p => <input {...p} type="password" required autoComplete="current-password" value={a} onChange={e => setA(e.target.value)} className={inputClass} />}</Field>
        <Field label={t.account.next} hint={t.users.min8} error={error || null}>{p => <input {...p} type="password" required autoComplete="new-password" value={b} onChange={e => setB(e.target.value)} className={inputClass} />}</Field>
        <button type="submit" className={btn('main', 'self-start')}>{t.common.save}</button>
      </form>
    </Modal>
  );
}
