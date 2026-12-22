import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Conversation } from '../components/Conversation';
import { IncidentPill, Timeline } from '../components/IncidentParts';
import { Button, Field, Hint, Wait, btn, cardClass, inputClass } from '../components/ui';
import { ApiError, api, type Report } from '../lib/api';
import { useApp, useLive } from '../lib/app';
import { forgetCode, rememberCode, savedCodes } from '../lib/codes';
import { copyText } from '../lib/copy';
import { preparePicture } from '../lib/pictures';

export function MyReportPage() {
  const { code } = useParams();
  return code ? <OneReport key={code} code={code} /> : <Finder />;
}

function OpenByCode({ button = 'soft' }: { button?: 'soft' | 'gold' }) {
  const { t } = useApp();
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const go = (e: FormEvent) => { e.preventDefault(); if (code.trim()) nav(`/r/${encodeURIComponent(code.trim().toUpperCase())}`); };
  return (
    <form onSubmit={go}>
      <Field label={t.mine.code}>{p => <div className="flex gap-2.5"><input {...p} value={code} onChange={e => setCode(e.target.value)} placeholder="XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={20} className={`${inputClass} uppercase`} /><button type="submit" className={btn(button, 'min-h-[50px]')}>{t.mine.open}</button></div>}</Field>
    </form>
  );
}

function Finder({ wrong = false }: { wrong?: boolean }) {
  const { t } = useApp();
  const [codes, setCodes] = useState(savedCodes);
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-6 text-3xl sm:text-[42px]">{t.mine.title}</h1>
      {wrong && <div className="mb-5"><Hint error={t.mine.wrongCode} /></div>}
      <section className={cardClass}><p className="mb-4">{t.mine.empty}</p><OpenByCode button="gold" /></section>
      {codes.length > 0 && (
        <section className="mt-7 px-2 sm:px-8">
          <h2 className="text-xl">{t.mine.here}</h2>
          <ul className="mt-2">{codes.map(c => (
            <li key={c} className="flex items-center justify-between gap-3 border-t border-line first:border-0">
              <Link to={`/r/${c}`} className="py-3 font-semibold tracking-wide text-accent">{c}</Link>
              <button type="button" aria-label={t.mine.forgetAll(c)} onClick={() => { forgetCode(c); setCodes(savedCodes()); }} className="min-h-11 px-3 text-[15px] text-muted hover:text-ink">{t.mine.forget}</button>
            </li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}

function Steps({ r }: { r: Report }) {
  const { t, when } = useApp();
  const now = { received: 0, fixing: 1, solved: 2 }[r.status];
  const steps = [[t.report.received, r.createdAt], [t.report.fixing, r.fixingAt], [t.report.solved, r.solvedAt]] as const;
  return (
    <ol className="grid grid-cols-3 gap-2.5">
      {steps.map(([name, at], i) => (
        <li key={name} aria-current={i === now ? 'step' : undefined}>
          <div className={`h-2.5 rounded-full ${i < now || (i === 2 && now === 2) ? 'bg-brand' : i === now ? 'bg-gold glow-gold' : 'bg-line'}`} />
          <div className={`mt-2.5 leading-snug ${i === now ? 'font-bold' : i < now ? 'font-semibold' : 'font-semibold text-muted'}`}>{name}</div>
          <div className="text-[15px] text-muted">{at ? when(at) : i > now ? t.mine.notYet : ''}</div>
        </li>
      ))}
    </ol>
  );
}

function OneReport({ code }: { code: string }) {
  const { t, label, when, toast, errorText } = useApp();
  const sent = useLocation().state as { sent?: boolean; failed?: boolean } | null;
  const { data: r, error, reload, put } = useLive(() => api.report(code), [code], 20e3);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (r) rememberCode(r.code); }, [r?.code]);
  if (!r) return error instanceof ApiError && error.status === 404 ? <Finder wrong /> : <Wait error={error} retry={reload} />;

  async function act(fn: () => Promise<Report>) {
    setBusy(true);
    try { put(await fn()); return true; } catch (e) { toast(errorText(e), true); return false; } finally { setBusy(false); }
  }
  const send = async (e: FormEvent) => { e.preventDefault(); if (text.trim() && !busy && (await act(() => api.reply(r.code, text)))) setText(''); };
  const addPicture = async (f?: File) => { if (!f) return; const b = await preparePicture(f); if (!b) return toast(t.form.badFile, true); await act(() => api.addFile(r.code, b)); };
  const solved = r.status === 'solved';

  return (
    <div>
      <div className="mb-6 sm:mb-8"><p className="text-muted">{r.service ?? t.common.notSure}, {t.mine.sentAt(when(r.createdAt))}</p><h1 className="mt-1 text-3xl sm:text-[42px]">{sent?.sent ? t.mine.sent : label(r.category)}</h1></div>
      {sent?.failed && <div className="mb-5"><Hint error={t.form.shotFailed} /></div>}
      <div className="flex flex-wrap items-start gap-7">
        <section className={`${cardClass} min-w-0 flex-[3_1_min(520px,100%)]`}>
          <Steps r={r} />
          {r.incident && (
            <section aria-labelledby="my-incident" className="mt-8 rounded-[18px] border border-line p-5">
              <p className="text-[15px] text-muted">{t.incidents.partOfReport}</p>
              <div className="mb-4 mt-1 flex flex-wrap items-center gap-x-4 gap-y-2"><h2 id="my-incident" className="min-w-0 text-xl [overflow-wrap:anywhere]">{r.incident.title}</h2><IncidentPill status={r.incident.status} /></div>
              <Timeline updates={r.incident.updates} />
            </section>
          )}
          <div className="mt-8"><Conversation report={r} you="visitor" fileUrl={id => `/api/public/reports/${r.code}/files/${id}`} /></div>
          {solved && !r.canReopen ? (
            <div className="mt-7 rounded-2xl bg-soft p-5"><p>{t.mine.closed}</p><Link to="/report" className={btn('main', 'mt-4')}>{t.mine.new}</Link></div>
          ) : (
            <form onSubmit={send} className="mt-7">
              {solved && <h2 className="mb-1 text-xl">{t.mine.still}</h2>}
              <Field label={solved ? <span className="font-normal">{t.mine.stillText}</span> : t.mine.reply}>
                {p => <textarea {...p} rows={2} maxLength={4000} value={text} onChange={e => setText(e.target.value)} className={`${inputClass} py-3`} />}
              </Field>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="submit" disabled={busy || !text.trim()} className={btn(solved ? 'gold' : 'main')}>{solved ? t.mine.stillSend : t.mine.send}</button>
                {!solved && r.files.length < 3 && <label className={btn('soft', 'cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent')}>{t.form.addShot}<input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={e => { void addPicture(e.target.files?.[0]); e.target.value = ''; }} /></label>}
              </div>
            </form>
          )}
        </section>
        <aside className="flex min-w-0 flex-[2_1_min(280px,100%)] flex-col gap-7">
          <section className="hero rounded-3xl p-6 sm:p-7">
            <h2 className="text-[22px]">{t.mine.keep}</h2>
            <p className="my-3 text-4xl font-bold tracking-wide">{r.code}</p>
            <p className="mb-5">{t.mine.keepText}</p>
            <Button kind="gold" onClick={async () => { if (await copyText(`${location.origin}/r/${r.code}`)) toast(t.mine.copied); }}>{t.mine.copy}</Button>
          </section>
          <section className="px-2 sm:px-7"><h2 className="mb-3 text-xl">{t.mine.other}</h2><OpenByCode /></section>
        </aside>
      </div>
    </div>
  );
}
