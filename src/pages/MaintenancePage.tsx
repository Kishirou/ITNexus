import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MaintenanceCard, ServicePicker, ShowToVisitors, showFirstError } from '../components/IncidentParts';
import { useStaff } from '../components/StaffLayout';
import { Button, Confirm, Field, Hint, Wait, btn, cardClass, inputClass } from '../components/ui';
import { ApiError, api, type StaffMaintenance, type StaffService } from '../lib/api';
import { useApp, useLive } from '../lib/app';
import { useDraft } from '../lib/drafts';
import { isClosed, isGone, useIncidentWords } from '../lib/incidents';

const MAX_DAYS = 14;
const two = (n: number) => String(n).padStart(2, '0');
/** What date and time fields want: the browser's own zone, unlike toISOString(). */
const dayField = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const timeField = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;
/** The moment in the browser's zone, or null while something is missing. */
function moment(day: string, time: string, plusDays = 0): Date | null {
  if (!day || !time) return null;
  const d = new Date(`${day}T${time}`);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + plusDays);
  return d;
}

export function MaintenancePage() {
  const { t } = useApp();
  const param = useParams().id!;
  const isNew = param === 'new';
  return (
    <div>
      <Link to="/staff/incidents" className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent no-underline"><ArrowLeft aria-hidden className="size-4.5" />{t.incidents.m.back}</Link>
      <h1 className="mb-6 mt-1 text-[34px]">{isNew ? t.incidents.plan : t.incidents.m.edit}</h1>
      {isNew ? <Form key="new" item={null} /> : <Existing key={param} id={Number(param) || 0} />}
    </div>
  );
}

const isChanged = (e: unknown): e is ApiError => e instanceof ApiError && e.code === 'changed';
/** What the form shows for this maintenance. */
function fieldsOf(m: StaffMaintenance | null) {
  if (!m) return { title: '', picked: [] as number[], day: '', from: '', until: '', endDay: '', body: '', show: null as boolean | null, seen: undefined as string | undefined };
  const a = new Date(m.startsAt), b = new Date(m.endsAt), day = dayField(a), from = timeField(a), until = timeField(b);
  // Only when the times alone do not say it.
  const plain = until === from ? null : moment(day, until, until < from ? 1 : 0);
  return { title: m.title, picked: m.serviceIds, day, from, until, endDay: plain && dayField(plain) === dayField(b) ? '' : dayField(b), body: m.body ?? '', show: m.isPublic as boolean | null, seen: m.updatedAt as string | undefined };
}

function Existing({ id }: { id: number }) {
  const { t } = useApp();
  const { data, error, reload } = useLive(api.incidents, [], 30e3);
  const found = data?.maintenance.find(m => m.id === id);
  // It leaves the list when it ends. The form stays then, with whatever was typed.
  const seen = useRef<StaffMaintenance | null>(null);
  if (found) seen.current = found;
  if (!data) return <Wait error={error} retry={reload} />;
  if (!seen.current) return <p className="rounded-3xl border-2 border-dashed border-line p-10 text-center text-muted">{t.incidents.m.gone}</p>;
  return <Form item={seen.current} over={!found} refresh={reload} />;
}

function Form({ item, over = false, refresh }: { item: StaffMaintenance | null; over?: boolean; refresh?: () => void }) {
  const { t, toast } = useApp();
  const x = t.incidents;
  const { clock, day: dayName, say, fieldErrors } = useIncidentWords();
  const { refreshPulse } = useStaff();
  const nav = useNavigate();
  const { data, error: loadError, reload } = useLive(api.services, []);
  const { user } = useStaff();
  const draft = useDraft(`${user.id}:maintenance:${item?.id ?? 'new'}`, fieldsOf(item));
  const { title, picked, day, from, until, endDay, body, show } = draft.v, { set } = draft;
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [asking, setAsking] = useState<'end' | 'delete' | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  const chosen = (data?.items ?? []).filter(s => picked.includes(s.id));
  const isPublic = show ?? chosen.every(s => s.isPublic);
  // "23:00 until 01:00" ends the next day. Both are "HH:MM", so they compare as text.
  const nextDay = Boolean(!endDay && from && until && until < from);
  const start = moment(day, from), end = endDay ? moment(endDay, until) : until === from ? null : moment(day, until, nextDay ? 1 : 0);
  const problem = {
    title: !title.trim() && x.need.title, serviceIds: !chosen.length && x.need.serviceIds, day: !moment(day, '12:00') && x.need.day, from: !from && x.need.from,
    until: !until ? x.need.until : !endDay && until === from ? x.need.same : start && end && (end <= start || end.getTime() - start.getTime() > MAX_DAYS * 86400e3) ? x.need.endsAt : end && end.getTime() <= Date.now() && x.need.past,
  };
  const err = (k: keyof typeof problem, server: string = k) => (tried && problem[k]) || bad[server] || null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || over) return;
    setTried(true); setBad({}); setError('');
    if (Object.values(problem).some(Boolean) || !start || !end) { showFirstError(form.current); return; }
    setBusy(true);
    const b = { title: title.trim(), body: body.trim() || null, serviceIds: chosen.map(s => s.id), startsAt: start.toISOString(), endsAt: end.toISOString(), isPublic, ...(draft.v.seen && { seen: draft.v.seen }) };
    try {
      await (item ? api.editMaintenance(item.id, b) : api.addMaintenance(b));
      draft.sent();
      finished(x.m.done);
    } catch (ex) {
      setBad(fieldErrors(ex)); setError(isChanged(ex) ? x.m.changed : say(ex, x.m.gone, x.m.gone)); setBusy(false);
      if (isChanged(ex)) set({ seen: ex.reason });
      void reload(); refresh?.();
      showFirstError(form.current);
    }
  }
  function finished(text: string) { toast(text); refreshPulse(); if (here.current) nav('/staff/incidents'); }
  async function act(fn: () => Promise<unknown>, text: string) {
    if (busy) return;
    setBusy(true); setAsking(null);
    try { await fn(); draft.reset(); finished(text); } catch (ex) { toast(say(ex, x.m.gone, x.m.gone), true); setBusy(false); if (isClosed(ex) || isGone(ex)) refresh?.(); }
  }

  const begun = start !== null && start.getTime() <= Date.now();
  // A status staff chose wins over planned work; "working" without a monitor is only the resting state.
  const switches = (s: StaffService) => !s.manualState || (!s.monitorId && s.manualState === 'working');
  const auto = [chosen.filter(s => switches(s) && s.monitorId), chosen.filter(s => switches(s) && !s.monitorId)].filter(l => l.length);
  const byHand = chosen.filter(s => !switches(s)).map(s => s.name);
  const endText = end && start && end.toDateString() !== start.toDateString() ? `${clock(end.toISOString())} (${dayName(end.toISOString())})` : end ? clock(end.toISOString()) : '';
  const side = 'mb-3 text-xl';

  return (
    <div className="flex flex-wrap items-start gap-6">
      <form ref={form} onSubmit={submit} noValidate className={`${cardClass} flex min-w-0 flex-[3_1_min(460px,100%)] flex-col gap-6`}>
        {over && <p role="status" className="rounded-2xl bg-alert px-5 py-3.5 font-semibold text-alert-ink">{x.m.gone}</p>}
        <Field label={x.m.what} error={err('title')}>{p => <input {...p} maxLength={90} value={title} onChange={e => set({ title: e.target.value })} className={inputClass} />}</Field>
        <ServicePicker services={data?.items ?? null} error={loadError} retry={reload} chosen={picked} onChange={picked => set({ picked })} problem={err('serviceIds')} />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-4">
          <Field label={x.m.day} error={err('day')}>{p => <input {...p} type="date" value={day} onChange={e => set({ day: e.target.value })} className={inputClass} />}</Field>
          <Field label={x.m.from} error={err('from', 'startsAt')}>{p => <input {...p} type="time" value={from} onChange={e => set({ from: e.target.value })} className={inputClass} />}</Field>
          <Field label={<>{x.m.endDay} <span className="font-normal text-muted">{t.common.optional}</span></>} hint={x.m.endDayHint}>{p => <input {...p} type="date" min={day || undefined} value={endDay} onChange={e => set({ endDay: e.target.value })} className={inputClass} />}</Field>
          <Field label={x.m.until} hint={nextDay ? x.m.nextDay : undefined} error={err('until', 'endsAt')}>{p => <input {...p} type="time" value={until} onChange={e => set({ until: e.target.value })} className={inputClass} />}</Field>
        </div>
        <Field label={<>{x.m.notice} <span className="font-normal text-muted">{t.common.optional}</span></>} error={bad.body}>{p => <textarea {...p} rows={3} maxLength={1000} value={body} onChange={e => set({ body: e.target.value })} className={`${inputClass} py-3.5`} />}</Field>
        <ShowToVisitors checked={isPublic} onChange={show => set({ show })} services={chosen} />
        <div>
          <Hint error={error || null} />
          <div className={`flex flex-wrap items-center gap-3 ${error ? 'mt-4' : ''}`}>
            <button type="submit" disabled={busy || over} className={btn('gold', 'min-h-[54px] px-8 text-lg font-bold')}>{item || !isPublic ? x.m.save : x.m.announce}</button>
            {item?.active && !over && <Button kind="soft" disabled={busy} onClick={() => setAsking('end')}>{x.m.end}</Button>}
            {draft.dirty && <button type="button" disabled={busy} onClick={() => { draft.reset(); setTried(false); setBad({}); setError(''); if (item) nav('/staff/incidents'); }} className="min-h-11 px-3 text-[15px] font-semibold text-muted hover:text-ink">{t.guides.discard}</button>}
            {item && !over && <button type="button" disabled={busy} onClick={() => setAsking('delete')} className="min-h-11 px-3 text-[15px] font-semibold text-muted hover:text-ink sm:ml-auto">{x.m.delete}</button>}
          </div>
        </div>
      </form>
      <aside className="flex min-w-0 flex-[2_1_min(280px,100%)] flex-col gap-6">
        <section><h2 className={side}>{x.m.preview}</h2>
          {isPublic ? <MaintenanceCard inPreview m={{ title: title.trim() || x.m.previewTitle, body: body.trim() || null, services: chosen.filter(s => s.isPublic).map(s => s.name), startsAt: start?.toISOString() ?? null, endsAt: end?.toISOString() ?? null, active: begun }} /> : <p className="rounded-3xl border-2 border-dashed border-line p-6 text-muted">{x.m.notShown}</p>}
        </section>
        <section className="px-1.5"><h2 className={side}>{x.m.auto}</h2>
          {!start || !end || !chosen.length ? <p>{x.m.autoEmpty}</p> : <>
            {auto.map(l => <p key={l[0]!.id} className="mb-2 [overflow-wrap:anywhere]">{x.m.autoText(l.map(s => s.name).join(', '), l.length > 1, begun ? null : clock(start.toISOString()), endText, Boolean(l[0]!.monitorId))}</p>)}
            {byHand.length > 0 && <p className="[overflow-wrap:anywhere]">{x.m.byHand(byHand.join(', '))}</p>}
          </>}
        </section>
      </aside>
      {asking === 'end' && item && <Confirm text={x.m.sureEnd} action={x.m.end} onYes={() => void act(() => api.endMaintenance(item.id), x.m.ended)} onClose={() => setAsking(null)} />}
      {asking === 'delete' && item && <Confirm text={item.active ? x.m.sureDeleteNow : x.m.sureDelete} action={x.m.delete} onYes={() => void act(() => api.deleteMaintenance(item.id), x.m.deleted)} onClose={() => setAsking(null)} />}
    </div>
  );
}
