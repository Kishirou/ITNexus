import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { IncidentPill, ServicePicker, ShowToVisitors, Timeline, showFirstError } from '../components/IncidentParts';
import { IncidentReports } from '../components/IncidentReports';
import { useStaff } from '../components/StaffLayout';
import { Button, Confirm, Field, Hint, Modal, Pill, Wait, btn, cardClass, inputClass } from '../components/ui';
import { api, type IncidentDetail } from '../lib/api';
import { useApp, useLive } from '../lib/app';
import { useDraft } from '../lib/drafts';
import { isClosed, isGone, useIncidentWords } from '../lib/incidents';

export function IncidentsPage() {
  const { t, when } = useApp();
  const x = t.incidents;
  const { period, day, lasted } = useIncidentWords();
  const param = useParams().id;
  const service = Number(useSearchParams()[0].get('service')) || null;
  const creating = param === 'new' || (!param && service !== null);
  const id = creating ? null : Number(param) || null;
  const nav = useNavigate();
  const { data, error, reload, put } = useLive(api.incidents, [], 30e3);
  // On a wide screen, open the first incident instead of an empty half.
  const firstId = data ? (data.open[0] ?? data.solved[0])?.id : undefined;
  useEffect(() => { if (!id && !creating && firstId && matchMedia('(min-width: 1024px)').matches) nav(`/staff/incidents/${firstId}`, { replace: true }); }, [id, creating, firstId, nav]);
  const detail = creating || id !== null;

  // Taken out of the list at once, so it is not opened again as "the first one".
  const removed = (gone: number) => {
    if (data) put({ ...data, open: data.open.filter(i => i.id !== gone), solved: data.solved.filter(i => i.id !== gone) });
    nav('/staff/incidents', { replace: true });
    void reload();
  };
  const row = (to: string, title: string, sub: string, pill: ReactNode, on = false) => (
    <li key={to}>
      <Link to={to} aria-current={on ? 'true' : undefined} className={`block rounded-2xl px-[18px] py-3.5 text-ink no-underline ${on ? 'glow-brand bg-card ring-2 ring-brand dark:ring-brand-light' : 'hover:bg-card'}`}>
        <span className="line-clamp-2 font-semibold leading-snug [overflow-wrap:anywhere]">{title}</span>
        <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="min-w-0 text-[15px] text-muted [overflow-wrap:anywhere]">{sub}</span>{pill}</span>
      </Link>
    </li>
  );
  const heading = 'mb-1 px-[18px] text-[17px]';

  return (
    <div>
      <div className={`mb-6 flex-wrap items-center justify-between gap-3 ${detail ? 'hidden lg:flex' : 'flex'}`}>
        <h1 className="text-[34px]">{x.nav}</h1>
        <div className="flex flex-wrap gap-3"><Link to="/staff/maintenance/new" className={btn('soft')}>{x.plan}</Link><Link to="/staff/incidents/new" className={btn('gold')}>{x.add}</Link></div>
      </div>
      <div className="items-start gap-6 lg:flex">
        <section aria-label={x.nav} className={`min-w-0 lg:block lg:w-[330px] lg:shrink-0 ${detail ? 'hidden' : ''}`}>
          {!data ? <Wait error={error} retry={reload} /> : <div className="flex flex-col gap-5">
            <div><h2 className={heading}>{x.now}</h2>
              {data.open.length ? <ul className="flex flex-col gap-1.5">{data.open.map(i => row(`/staff/incidents/${i.id}`, i.title, `${i.services.join(', ') || x.noServices}, ${x.since(when(i.startedAt))}`, <IncidentPill status={i.status} />, i.id === id))}</ul> : <p className="px-[18px] py-2 text-muted">{x.noneNow}</p>}</div>
            {data.maintenance.length > 0 && <div><h2 className={heading}>{x.planned}</h2>
              <ul className="flex flex-col gap-1.5">{data.maintenance.map(m => row(`/staff/maintenance/${m.id}`, m.title, period(m.startsAt, m.endsAt), <Pill tone="maint">{m.active ? x.running : x.planned}</Pill>))}</ul></div>}
            {data.solved.length > 0 && <div><h2 className={heading}>{x.earlier}</h2>
              <ul className="flex flex-col gap-1.5">{data.solved.map(i => row(`/staff/incidents/${i.id}`, i.title, `${day(i.startedAt)}, ${lasted(i.startedAt, i.solvedAt ?? i.updatedAt)}`, <IncidentPill status={i.status} />, i.id === id))}</ul></div>}
          </div>}
        </section>
        <div className={`min-w-0 grow ${detail ? '' : 'hidden lg:block'}`}>
          {detail && <Link to="/staff/incidents" className="mb-3 inline-flex min-h-11 items-center gap-2 font-semibold text-accent no-underline lg:hidden"><ArrowLeft aria-hidden className="size-4.5" />{x.back}</Link>}
          {creating ? <NewIncident service={service} changed={reload} /> : id ? <Detail key={id} id={id} changed={reload} removed={() => removed(id)} /> : <p className="rounded-3xl border-2 border-dashed border-line p-10 text-center text-muted">{x.pick}</p>}
        </div>
      </div>
    </div>
  );
}

function NewIncident({ service, changed }: { service: number | null; changed: () => void }) {
  const { t } = useApp();
  const x = t.incidents;
  const { say, fieldErrors } = useIncidentWords();
  const nav = useNavigate();
  const { data, error: loadError, reload } = useLive(api.services, []);
  const services = data?.items ?? [];
  const { user } = useStaff();
  // title and show are null until touched, so the suggestion is shown.
  const draft = useDraft<{ title: string | null; picked: number[]; show: boolean | null; text: string; status: 'looking' | 'fixing' }>(`${user.id}:incident:new`, { title: null, picked: service ? [service] : [], show: null, text: '', status: 'looking' });
  const { title: typedTitle, show, text, status } = draft.v;
  // An unsaved incident can be waiting here when someone presses the button for another service.
  const [asked, setAsked] = useState(service);
  const picked = asked && !draft.v.picked.includes(asked) ? [...draft.v.picked, asked] : draft.v.picked;
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  const chosen = picked.flatMap(i => services.find(s => s.id === i) ?? []);
  const title = typedTitle ?? (chosen[0] ? x.suggest(chosen[0].name) : '');
  // A hidden service stays hidden unless staff decide otherwise.
  const isPublic = show ?? chosen.every(s => s.isPublic);
  const need = (k: string, missing: boolean) => (tried && missing ? x.need[k]! : bad[k] ?? null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setTried(true); setBad({}); setError('');
    if (!title.trim() || !chosen.length || !text.trim()) { showFirstError(form.current); return; }
    setBusy(true);
    try {
      const made = await api.addIncident({ title: title.trim(), serviceIds: chosen.map(s => s.id), status, text: text.trim(), isPublic, reportIds: [] });
      draft.sent(); changed();
      if (here.current) nav(`/staff/incidents/${made.id}`, { replace: true });
    } catch (err) {
      setBad(fieldErrors(err)); setError(say(err)); setBusy(false);
      void reload(); // a service may be gone
      showFirstError(form.current);
    }
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className={`${cardClass} flex flex-col gap-6`}>
      <h2 className="text-[26px]">{x.add}</h2>
      <ServicePicker services={data?.items ?? null} error={loadError} retry={reload} chosen={picked} onChange={p => { setAsked(null); draft.set({ picked: p }); }} problem={need('serviceIds', !chosen.length)} />
      <Field label={x.title} hint={x.titleHint} error={need('title', !title.trim())}>{p => <input {...p} maxLength={90} value={title} onChange={e => draft.set({ title: e.target.value })} className={inputClass} />}</Field>
      <Field label={x.first} error={need('text', !text.trim())}>{p => <textarea {...p} rows={3} maxLength={2000} placeholder={x.firstExample} value={text} onChange={e => draft.set({ text: e.target.value })} className={`${inputClass} py-3.5`} />}</Field>
      <Field label={x.nowItIs}>{p => <select {...p} value={status} onChange={e => draft.set({ status: e.target.value as 'looking' | 'fixing' })} className={`${inputClass} w-auto!`}><option value="looking">{x.status.looking}</option><option value="fixing">{x.status.fixing}</option></select>}</Field>
      <ShowToVisitors checked={isPublic} onChange={show => draft.set({ show })} services={chosen} off={x.hiddenFrom} />
      <div>
        <Hint error={error || null} />
        <div className={`flex flex-wrap gap-3 ${error ? 'mt-4' : ''}`}><button type="submit" disabled={busy} className={btn('gold')}>{busy ? x.starting : x.start}</button><Link to="/staff/incidents" onClick={draft.reset} className={btn('soft')}>{t.common.cancel}</Link></div>
        <p className="mt-3 text-[15px] text-muted">{x.afterStart}</p>
      </div>
    </form>
  );
}

function Detail({ id, changed, removed }: { id: number; changed: () => void; removed: () => void }) {
  const { t, toast } = useApp();
  const x = t.incidents;
  const { say } = useIncidentWords();
  const { user } = useStaff();
  const { data: r, error, reload, put } = useLive(() => api.staffIncident(id), [id], 20e3);
  const draft = useDraft<{ text: string; picked: 'looking' | 'fixing' | null }>(`${user.id}:incident:${id}`, { text: '', picked: null });
  const { text, picked } = draft.v;
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<'edit' | 'close' | 'delete' | null>(null);
  // Somebody else closed or deleted it while this was being written.
  const leftover = text.trim() && !busy ? <div className="mt-5"><Field label={x.leftover}>{p => <textarea {...p} rows={3} readOnly value={text} className={`${inputClass} py-3.5`} />}</Field><button type="button" onClick={draft.reset} className="mt-1 min-h-11 font-semibold text-accent underline">{x.dropText}</button></div> : null;
  if (isGone(error)) return <div className="p-8"><p className="text-center text-muted">{x.gone}</p>{leftover}</div>;
  if (!r) return <Wait error={error} retry={reload} />;

  const solved = r.status === 'solved';
  const now = picked ?? (r.status === 'solved' ? 'fixing' : r.status);
  const show = (d: IncidentDetail) => { put(d); changed(); };
  const failed = (e: unknown) => { toast(say(e), true); if (isClosed(e) || isGone(e)) { void reload(); changed(); } };
  async function post(status: 'looking' | 'fixing' | 'solved') {
    if (busy) return;
    setBusy(true); setOpen(null);
    try {
      show(await api.updateIncident(id, { text: text.trim(), status }));
      draft.reset(); toast(status === 'solved' ? x.closed : x.posted);
    } catch (e) { failed(e); } finally { setBusy(false); }
  }
  async function remove() {
    if (busy) return;
    setBusy(true); setOpen(null);
    try { await api.deleteIncident(id); toast(x.deleted); removed(); } catch (e) { failed(e); setBusy(false); }
  }
  // Sending waits for the ticks: a closed incident must take every ticked report along, and two answers
  // that cross could show (and later save) an old set of ticks.
  const empty = busy || saving || !text.trim();

  return (
    <div className="flex flex-col gap-6">
      <section className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0"><h2 className="text-[26px] [overflow-wrap:anywhere]">{r.title}</h2>
            <p className="mt-1 text-muted [overflow-wrap:anywhere]">{r.services.join(', ') || x.noServices}, {r.isPublic ? x.shown : x.hidden}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1"><IncidentPill status={r.status} /><button type="button" disabled={busy || saving} onClick={() => setOpen('edit')} className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent"><Pencil aria-hidden className="size-4" />{x.edit}</button></div>
          </div>
          <p className="sm:text-right"><strong className="block text-[26px] leading-tight">{r.affected}</strong><span className="text-[15px] text-muted">{x.affected}</span></p>
        </div>
        {!solved ? (
          <div className="mt-5 rounded-[18px] bg-page p-4 sm:p-5">
            {/* readOnly while sending: what is typed meanwhile would be cleared with the rest. */}
            <Field label={x.update}>{p => <textarea {...p} rows={3} maxLength={2000} readOnly={busy} value={text} onChange={e => draft.set({ text: e.target.value })} className={`${inputClass} py-3.5`} />}</Field>
            <div className="mt-3.5 flex flex-wrap items-center gap-3">
              <label htmlFor="now-it-is" className="font-semibold">{x.nowItIs}</label>
              <select id="now-it-is" value={now} disabled={busy} onChange={e => draft.set({ picked: e.target.value as 'looking' | 'fixing' })} className={`${inputClass} w-auto!`}><option value="fixing">{x.status.fixing}</option><option value="looking">{x.status.looking}</option></select>
              <Button disabled={empty} onClick={() => void post(now)}>{x.post}</Button>
              <Button kind="gold" disabled={empty} onClick={() => setOpen('close')}>{x.postClose}</Button>
            </div>
          </div>
        ) : leftover}
        <div className="mt-6"><Timeline updates={r.updates} /></div>
      </section>
      <IncidentReports incident={r} locked={busy || solved} onSaving={setSaving} onSaved={show} onError={e => { failed(e); void reload(); }} />
      {user.role === 'admin' && <button type="button" disabled={busy} onClick={() => setOpen('delete')} className="-mt-3 inline-flex min-h-11 items-center gap-2 self-start px-3 text-[15px] text-muted hover:text-ink"><Trash2 aria-hidden className="size-4" />{x.delete}</button>}
      {open === 'close' && !solved && <Confirm text={x.sureClose(r.candidates.filter(c => c.attached && !c.solved).length)} action={x.postClose} onYes={() => void post('solved')} onClose={() => setOpen(null)} />}
      {open === 'delete' && <Confirm text={x.sureDelete} action={x.delete} onYes={() => void remove()} onClose={() => setOpen(null)} />}
      {open === 'edit' && <Edit incident={r} onClose={() => setOpen(null)} onSaved={d => { show(d); setOpen(null); toast(t.common.saved); }} />}
    </div>
  );
}

function Edit({ incident, onClose, onSaved }: { incident: IncidentDetail; onClose: () => void; onSaved: (d: IncidentDetail) => void }) {
  const { t } = useApp();
  const x = t.incidents;
  const { say, fieldErrors } = useIncidentWords();
  // As it was when the window opened: a refresh behind it changes neither the fields nor what counts as changed.
  const [was] = useState(incident);
  const { data, error: loadError, reload } = useLive(api.services, []);
  const [title, setTitle] = useState(was.title);
  const [picked, setPicked] = useState(was.serviceIds);
  const [isPublic, setPublic] = useState(was.isPublic);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const chosen = (data?.items ?? []).filter(s => picked.includes(s.id));
  const solved = incident.status === 'solved';
  const servicesChanged = !solved && data !== null && (chosen.length !== was.serviceIds.length || chosen.some(s => !was.serviceIds.includes(s.id)));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    const missing = { ...(!title.trim() && { title: x.need.title! }), ...(servicesChanged && !chosen.length && { serviceIds: x.need.serviceIds! }) };
    setBad(missing);
    if (Object.keys(missing).length) return;
    const body = { ...(title.trim() !== was.title && { title: title.trim() }), ...(isPublic !== was.isPublic && { isPublic }), ...(servicesChanged && { serviceIds: chosen.map(s => s.id) }) };
    if (!Object.keys(body).length) return onClose();
    setBusy(true);
    try { onSaved(await api.editIncident(was.id, body)); } catch (err) { setBad(fieldErrors(err)); setError(say(err)); setBusy(false); }
  }
  return (
    <Modal title={x.edit} onClose={onClose}>
      <form onSubmit={save} noValidate className="flex flex-col gap-5">
        <Field label={x.title} error={bad.title}>{p => <input {...p} maxLength={90} value={title} onChange={e => setTitle(e.target.value)} className={inputClass} />}</Field>
        {!solved && <ServicePicker services={data?.items ?? null} error={loadError} retry={reload} chosen={picked} onChange={setPicked} problem={bad.serviceIds} />}
        <ShowToVisitors checked={isPublic} onChange={setPublic} services={chosen} off={x.hiddenFrom} />
        <Hint error={error || null} />
        <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy} className={btn()}>{t.common.save}</button><Button kind="soft" onClick={onClose}>{t.common.cancel}</Button></div>
      </form>
    </Modal>
  );
}
