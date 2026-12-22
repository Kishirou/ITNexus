import { ArrowLeft, Download, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Conversation } from '../components/Conversation';
import { ReportPill } from '../components/ReportPill';
import { useStaff } from '../components/StaffLayout';
import { Button, Chip, Confirm, Field, Wait, btn, cardClass, inputClass } from '../components/ui';
import { ApiError, api, type Report, type ReportStatus } from '../lib/api';
import { useApp, useLive } from '../lib/app';

export function ReportsPage() {
  const { t } = useApp();
  const id = Number(useParams().id) || null;
  const nav = useNavigate();
  const [status, setStatus] = useState('open');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const x = setTimeout(() => { setQ(typed.trim()); setPage(1); }, 300); return () => clearTimeout(x); }, [typed]);
  const { data, error, reload } = useLive(() => api.reports({ status, q, page }), [status, q, page], 30e3);
  // On a wide screen, open the first report instead of an empty half.
  const firstId = data?.items[0]?.id;
  useEffect(() => { if (!id && firstId && matchMedia('(min-width: 1024px)').matches) nav(`/staff/reports/${firstId}`, { replace: true }); }, [id, firstId, nav]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div>
      <div className={`mb-6 flex-wrap items-center justify-between gap-3 ${id ? 'hidden lg:flex' : 'flex'}`}>
        <h1 className="text-[34px]">{t.nav.reports}</h1>
        <a href={`/api/staff/reports/export?${new URLSearchParams({ status, q })}`} className={btn('soft')}><Download aria-hidden className="size-4.5" />{t.reports.export}</a>
      </div>
      <div className="items-start gap-6 lg:flex">
        <section className={`min-w-0 lg:block lg:w-[330px] lg:shrink-0 ${id ? 'hidden' : ''}`}>
          <div className="flex flex-wrap gap-2">{(['open', 'solved', 'all'] as const).map(s => <Chip key={s} on={status === s} onClick={() => { setStatus(s); setPage(1); }}>{t.reports[s]}{s === 'open' && status === 'open' && data ? ` ${data.total}` : ''}</Chip>)}</div>
          <label htmlFor="find" className="sr-only">{t.reports.search}</label>
          <input id="find" type="search" value={typed} onChange={e => setTyped(e.target.value)} placeholder={t.reports.search} className={`${inputClass} mt-4`} />
          <div className="mt-3.5">
            {!data ? <Wait error={error} retry={reload} /> : !data.items.length ? <p className="px-2 py-6 text-muted">{t.reports.none}</p> : (
              <ul className="flex flex-col gap-1.5">{data.items.map(r => (
                <li key={r.id}>
                  <Link to={`/staff/reports/${r.id}`} aria-current={r.id === id ? 'true' : undefined} className={`block rounded-2xl px-[18px] py-3.5 text-ink no-underline ${r.id === id ? 'glow-brand bg-card ring-2 ring-brand dark:ring-brand-light' : 'hover:bg-card'}`}>
                    <span className="line-clamp-2 font-semibold leading-snug [overflow-wrap:anywhere]">{r.title}</span>
                    <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="min-w-0 text-[15px] text-muted">{r.service ?? t.common.notSure}, {r.name ?? t.common.noName}</span><ReportPill r={r} /></span>
                  </Link>
                </li>
              ))}</ul>
            )}
            {pages > 1 && <div className="mt-4 flex items-center justify-between gap-2"><Button kind="soft" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t.reports.prev}</Button><span className="text-[15px] text-muted">{t.reports.page(page, pages)}</span><Button kind="soft" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t.reports.more}</Button></div>}
          </div>
        </section>
        <div className={`min-w-0 grow ${id ? '' : 'hidden lg:block'}`}>
          {id ? <Detail key={id} id={id} changed={reload} /> : <p className="rounded-3xl border-2 border-dashed border-line p-10 text-center text-muted">{data?.items.length ? t.reports.pick : t.reports.none}</p>}
        </div>
      </div>
    </div>
  );
}

function Detail({ id, changed }: { id: number; changed: () => void }) {
  const { t, label, toast, errorText, when } = useApp();
  const { user, refreshPulse } = useStaff();
  const nav = useNavigate();
  const { data: r, error, reload, put } = useLive(() => api.staffReport(id), [id], 20e3);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const back = <Link to="/staff/reports" className="mb-3 inline-flex min-h-11 items-center gap-2 font-semibold text-accent no-underline lg:hidden"><ArrowLeft aria-hidden className="size-4.5" />{t.reports.back}</Link>;
  if (!r) return <>{back}{error instanceof ApiError && error.status === 404 ? <p className="p-8 text-center text-muted">{t.reports.gone}</p> : <Wait error={error} retry={reload} />}</>;

  async function act(fn: () => Promise<Report>) {
    setBusy(true);
    try { put(await fn()); changed(); refreshPulse(); return true; } catch (e) { toast(errorText(e), true); return false; } finally { setBusy(false); }
  }
  const send = async (o: { note?: boolean; solve?: boolean }) => { if (await act(() => api.answer(id, { text, ...o }))) setText(''); };
  const remove = async () => { try { await api.deleteReport(id); toast(t.reports.deleted); changed(); refreshPulse(); nav('/staff/reports', { replace: true }); } catch (e) { toast(errorText(e), true); } };
  const empty = busy || !text.trim();

  return (
    <>
      {back}
      <section className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3.5">
          <div className="min-w-0"><h2 className="text-[26px]">{label(r.category)}</h2><p className="mt-1 text-muted">{r.service ?? t.common.notSure}, {t.reports.from(r.name ?? t.common.noName)}, {when(r.createdAt)}, {r.code}</p>
            {r.incident && <p className="mt-1"><Link to={`/staff/incidents/${r.incident.id}`} className="inline-block py-2.5 font-semibold text-accent [overflow-wrap:anywhere]">{t.incidents.partOf} {r.incident.title}</Link></p>}</div>
          <div><label htmlFor="status" className="sr-only">{t.reports.status}</label>
            <select id="status" value={r.status} disabled={busy} onChange={e => void act(() => api.setStatus(id, e.target.value as ReportStatus))} className={`${inputClass} w-auto! font-semibold`}>{(['received', 'fixing', 'solved'] as const).map(s => <option key={s} value={s}>{t.report[s]}</option>)}</select></div>
        </div>
        <div className="mt-6"><Conversation report={r} you="staff" fileUrl={f => `/api/staff/reports/${id}/files/${f}`} /></div>
        <div className="mt-6">
          <Field label={t.reports.replyTo}>{p => <textarea {...p} rows={3} maxLength={4000} value={text} onChange={e => setText(e.target.value)} className={`${inputClass} py-3.5`} />}</Field>
          <div className="mt-3.5 flex flex-wrap gap-3">
            <Button disabled={empty} onClick={() => void send({})}>{t.reports.send}</Button>
            <Button kind="gold" disabled={empty} onClick={() => void send({ solve: true })}>{t.reports.solve}</Button>
            <Button kind="soft" disabled={empty} onClick={() => void send({ note: true })}>{t.reports.note}</Button>
          </div>
        </div>
      </section>
      {user.role === 'admin' && <button type="button" onClick={() => setAsking(true)} className="mt-3 inline-flex min-h-11 items-center gap-2 px-3 text-[15px] text-muted hover:text-ink"><Trash2 aria-hidden className="size-4" />{t.reports.delete}</button>}
      {asking && <Confirm text={t.reports.sureDelete} action={t.reports.delete} onYes={remove} onClose={() => setAsking(false)} />}
    </>
  );
}
