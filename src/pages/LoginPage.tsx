import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Switches } from '../components/VisitorLayout';
import { Field, Hint, Logo, btn, inputClass } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { useApp } from '../lib/app';

export function LoginPage() {
  const { t, site, errorText } = useApp();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await api.login(username.trim(), password); nav(from?.startsWith('/staff') ? from : '/staff', { replace: true }); } catch (err) {
      const c = err instanceof ApiError ? err.code : '';
      setError(c === 'bad_credentials' || c === 'invalid' ? t.login.bad : c === 'locked' ? t.login.locked : errorText(err)); setBusy(false);
    }
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-4"><div className="flex min-w-0 items-center gap-3 text-xl font-bold"><Logo /><span className="min-w-0 break-words">{site.siteName}</span></div><Switches /></div>
      <form onSubmit={submit} className="hero flex flex-col gap-5 rounded-[28px] p-7 sm:p-9">
        <div><h1 className="text-4xl">{t.login.title}</h1><p className="mt-2">{t.login.staffOnly}</p></div>
        <Field label={t.login.user}>{p => <input {...p} required autoFocus value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} className={inputClass} />}</Field>
        <Field label={t.login.pass}>{p => <input {...p} required type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" className={inputClass} />}</Field>
        <Hint error={error || null} />
        <button type="submit" disabled={busy} className={btn('gold', 'min-h-14 text-lg font-bold')}>{t.login.go}</button>
      </form>
      <Link to="/" className="mt-6 self-center py-2 font-semibold text-accent">{t.login.back}</Link>
    </main>
  );
}
