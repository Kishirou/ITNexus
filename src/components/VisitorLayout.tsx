import { Moon, Sun } from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../lib/app';
import { Logo } from './ui';

export function Switches({ className = '' }: { className?: string }) {
  const { t, lang, setLang, dark, toggleDark } = useApp();
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <button type="button" onClick={() => setLang(lang === 'id' ? 'en' : 'id')} aria-label={`${t.common.language}: ${lang === 'id' ? 'English' : 'Indonesia'}`} className="min-h-11 min-w-11 rounded-full px-2 text-[15px] font-semibold hover:bg-soft">{lang === 'id' ? 'EN' : 'ID'}</button>
      <button type="button" onClick={toggleDark} aria-label={dark ? t.common.light : t.common.dark} className="flex size-11 items-center justify-center rounded-full hover:bg-soft">{dark ? <Sun aria-hidden className="size-5" /> : <Moon aria-hidden className="size-5" />}</button>
    </div>
  );
}

export function VisitorLayout() {
  const { t, site } = useApp();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const link = ({ isActive }: { isActive: boolean }) => `flex min-h-11 items-center rounded-full px-4 no-underline ${isActive ? 'bg-card font-semibold' : 'text-muted hover:text-ink'}`;
  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-14 pt-4 sm:px-8 sm:pt-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-x-2 gap-y-2 sm:mb-8">
        <Link to="/" className="flex min-w-0 items-center gap-3 text-xl font-bold text-ink no-underline"><Logo /><span className="min-w-0 break-words">{site.siteName}</span></Link>
        <nav aria-label={t.nav.main} className="order-last -mx-2 flex w-full gap-1 sm:order-none sm:mx-0 sm:ml-auto sm:w-auto">
          <NavLink to="/" end className={link}>{t.nav.status}</NavLink>
          <NavLink to="/my-report" className={() => link({ isActive: /^\/(my-report|r\/)/.test(pathname) })}>{t.nav.mine}</NavLink>
          <NavLink to="/guides" className={link}>{t.guides.nav}</NavLink>
        </nav>
        <Switches />
      </header>
      <main><Outlet /></main>
    </div>
  );
}
