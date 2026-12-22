import { useId, useState } from 'react';
import { api, type IncidentStatus, type IncidentUpdate, type Maintenance, type StaffService } from '../lib/api';
import { store, useApp } from '../lib/app';
import { isClosed, isGone, useIncidentWords } from '../lib/incidents';
import { visitorId } from '../lib/visitor';
import { Check, Chip, Hint, Pill, Wait } from './ui';

export function IncidentPill({ status }: { status: IncidentStatus }) {
  const { t } = useApp();
  return <Pill tone={status === 'solved' ? 'ok' : 'bad'}>{t.incidents.status[status]}</Pill>;
}

/** The updates of an incident, newest first. */
export function Timeline({ updates }: { updates: IncidentUpdate[] }) {
  const { t, when } = useApp();
  return (
    <ol className="flex flex-col gap-[18px]">
      {updates.map((u, i) => (
        <li key={u.id} className="grid grid-cols-[58px_14px_minmax(0,1fr)] gap-3.5">
          <time dateTime={u.at} className="text-muted">{when(u.at)}</time>
          <span aria-hidden className={`mt-1.5 size-3.5 rounded-full ${i > 0 ? 'bg-edge' : u.status === 'solved' ? 'bg-ok-bar' : 'bg-bad-bar shadow-[0_0_16px_var(--bad-bar)]'}`} />
          <div><strong className="font-semibold">{i === updates.length - 1 && u.status === 'looking' ? t.incidents.started : t.incidents.status[u.status]}</strong>{u.author && <span className="text-[15px] text-muted">, {u.author}</span>}<p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{u.body}</p></div>
        </li>
      ))}
    </ol>
  );
}

/** "It affects me too": counted once per browser, which remembers that it was pressed. */
export function useMeToo({ id, affected }: { id: number; affected: number }, reload: () => void) {
  const { t, toast } = useApp();
  const { say } = useIncidentWords();
  const [pressed, setPressed] = useState(() => store.get(`affected_${id}`) === '1');
  const [counted, setCounted] = useState(0);
  const [busy, setBusy] = useState(false);
  async function press() {
    if (busy || pressed) return;
    setBusy(true);
    try { const r = await api.affected(id, visitorId()); setCounted(r.affected); setPressed(true); store.set(`affected_${id}`, '1'); }
    catch (e) { toast(say(e, t.incidents.solvedTitle, t.incidents.publicGone), true); if (isClosed(e) || isGone(e)) reload(); }
    finally { setBusy(false); }
  }
  // The number only grows, so an older answer never makes it jump back.
  return { pressed, busy, press, count: Math.max(affected, counted) };
}
export function MeTooButton({ me, withCount = false, className = '' }: { me: ReturnType<typeof useMeToo>; withCount?: boolean; className?: string }) {
  const { t } = useApp();
  // Not `disabled` once pressed: the button would drop the keyboard focus and go silent.
  return (
    <button type="button" aria-disabled={me.pressed || me.busy} onClick={() => void me.press()} className={`min-h-12 rounded-[14px] px-5 text-base font-semibold ${me.pressed ? 'cursor-default! border-2 border-alert-ink' : 'bg-alert-ink text-alert hover:brightness-110'} ${me.busy ? 'opacity-60' : ''} ${className}`}>
      <span aria-live="polite">{me.pressed ? t.incidents.mePressed : t.incidents.me}{withCount && me.count > 0 && ` (${me.count})`}</span>
    </button>
  );
}

/** The blue card for visitors, also used as the preview while planning. */
export function MaintenanceCard({ m, inPreview = false }: { m: Pick<Maintenance, 'title' | 'body' | 'services' | 'active'> & { startsAt: string | null; endsAt: string | null }; inPreview?: boolean }) {
  const { t, when } = useApp();
  const { period } = useIncidentWords();
  const H = inPreview ? 'h3' : 'h2';
  return (
    <section className="rounded-3xl bg-maint p-6 text-maint-ink sm:px-7">
      <H className="text-[21px] [overflow-wrap:anywhere]">{m.title}</H>
      <p className="mt-1.5 font-semibold">{!m.startsAt || !m.endsAt ? t.incidents.m.previewTime : m.active ? t.incidents.m.runningUntil(when(m.endsAt)) : period(m.startsAt, m.endsAt, true)}</p>
      {m.services.length > 0 && <p className="[overflow-wrap:anywhere]">{m.services.join(', ')}</p>}
      {m.body && <p className="mt-1.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>}
    </section>
  );
}

export function ServicePicker({ services, error, retry, chosen, onChange, problem }: { services: StaffService[] | null; error: unknown; retry: () => void; chosen: number[]; onChange: (ids: number[]) => void; problem?: string | null }) {
  const { t } = useApp();
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} aria-describedby={problem ? `${id}-d` : undefined}>
      <div id={id} className="mb-2.5 font-semibold">{t.incidents.which}</div>
      {!services ? <Wait error={error} retry={retry} /> : !services.length ? <p className="text-muted">{t.incidents.noServiceYet}</p> : (
        <div className="flex flex-wrap gap-2.5">{services.map(s => <Chip key={s.id} on={chosen.includes(s.id)} onClick={() => onChange(chosen.includes(s.id) ? chosen.filter(x => x !== s.id) : [...chosen, s.id])}><span className="[overflow-wrap:anywhere]">{s.name}</span></Chip>)}</div>
      )}
      <Hint id={`${id}-d`} error={problem} />
    </div>
  );
}

/** "Show to visitors", with a warning when that would reveal something about a hidden service. */
export function ShowToVisitors({ checked, onChange, services, off }: { checked: boolean; onChange: (v: boolean) => void; services: StaffService[]; /** Said while it is not ticked. */ off?: string }) {
  const { t } = useApp();
  const hidden = services.filter(s => !s.isPublic).map(s => s.name).join(', ');
  return <div><Check label={t.incidents.show} checked={checked} onChange={onChange} />{!checked && off && <Hint hint={off} />}{checked && hidden && <p role="status" className="mt-1 rounded-2xl bg-note px-4 py-2.5 text-[15px] text-note-ink [overflow-wrap:anywhere]">{t.incidents.hiddenToo(hidden)}</p>}</div>;
}

/** Brings the first visible error of a form into view. The short wait lets React draw it first, also after a request. */
export const showFirstError = (form: HTMLElement | null) => setTimeout(() => {
  const bad = form?.querySelector<HTMLElement>('[role="alert"]');
  bad?.scrollIntoView({ block: 'center' });
  bad?.parentElement?.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true });
}, 50);
