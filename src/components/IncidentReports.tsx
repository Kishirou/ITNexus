import { useRef, useState } from 'react';
import { api, type IncidentDetail } from '../lib/api';
import { useApp } from '../lib/app';
import { cardClass } from './ui';

/**
 * The reports that belong to an incident. Only what was ticked here is sent, so two people can work on the same
 * list. One request after another: ticks made meanwhile are shown at once and go with the next request.
 */
export function IncidentReports({ incident: r, locked, onSaving, onSaved, onError }: { incident: IncidentDetail; locked: boolean; onSaving: (v: boolean) => void; onSaved: (d: IncidentDetail) => void; onError: (e: unknown) => void }) {
  const { t, when } = useApp();
  const x = t.incidents;
  const wanted = useRef(new Map<number, boolean>());
  const running = useRef(false);
  const [ticks, setTicks] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [saving, setSaving] = useState(false);
  // The server puts attached ones first. Keep each row where it was, or it would jump away under the finger.
  const order = useRef<number[]>([]);
  for (const c of r.candidates) if (!order.current.includes(c.id)) order.current.push(c.id);
  const solved = r.status === 'solved';
  const rows = r.candidates.filter(c => !solved || c.attached).sort((a, b) => order.current.indexOf(a.id) - order.current.indexOf(b.id));

  async function save() {
    if (running.current) return;
    running.current = true; setSaving(true); onSaving(true);
    try {
      while (wanted.current.size) {
        const sent = new Map(wanted.current);
        const d = await api.incidentReports(r.id, { add: [...sent].filter(([, on]) => on).map(([id]) => id), remove: [...sent].filter(([, on]) => !on).map(([id]) => id) });
        for (const [id, on] of sent) if (wanted.current.get(id) === on) wanted.current.delete(id);
        setTicks(new Map(wanted.current)); onSaved(d);
      }
    } catch (e) {
      wanted.current.clear(); setTicks(new Map()); onError(e);
    } finally { running.current = false; setSaving(false); onSaving(false); }
  }
  const tick = (id: number, on: boolean) => { wanted.current.set(id, on); setTicks(new Map(wanted.current)); void save(); };

  if (solved && !rows.length) return null;
  return (
    <section className={cardClass}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h2 className="text-[22px]">{x.reports}</h2><span role="status" className="text-[15px] text-muted">{saving && x.saving}</span></div>
      {!solved && <p className="mb-2 mt-1.5">{rows.length ? x.reportsText : x.noReports}{rows.length > 0 && !r.isPublic && ` ${x.reportsHidden}`}</p>}
      <ul>{rows.map(c => {
        const text = <span className="min-w-0 leading-snug"><span className="[overflow-wrap:anywhere]">{c.title}</span><span className="block text-[15px] text-muted [overflow-wrap:anywhere]">{c.service ?? t.common.notSure}, {c.name ?? t.common.noName}, {when(c.createdAt)}</span></span>;
        return (
          <li key={c.id} className="flex items-center gap-2">
            {solved ? <div className="min-w-0 grow py-2">{text}</div> : (
              <label className="flex min-h-12 min-w-0 grow items-center gap-3 py-1.5">
                <input type="checkbox" disabled={locked} checked={ticks.get(c.id) ?? c.attached} onChange={e => tick(c.id, e.target.checked)} className="size-5 shrink-0" style={{ accentColor: 'var(--brand)' }} />
                {text}
              </label>
            )}
            {/* In a new tab, so an update being written here stays. */}
            <a href={`/staff/reports/${c.id}`} target="_blank" rel="noreferrer" aria-label={x.openReport(c.title)} className="flex min-h-11 shrink-0 items-center px-2 text-[15px] font-semibold text-accent">{x.open}</a>
          </li>
        );
      })}</ul>
    </section>
  );
}
