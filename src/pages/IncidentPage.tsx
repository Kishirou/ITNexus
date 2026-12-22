import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { IncidentPill, MeTooButton, Timeline, useMeToo } from '../components/IncidentParts';
import { Wait, btn, cardClass } from '../components/ui';
import { api, type PublicIncident } from '../lib/api';
import { useApp, useLive } from '../lib/app';
import { isGone, useIncidentWords } from '../lib/incidents';

export function IncidentPage() {
  const id = Number(useParams().id) || 0;
  return <One key={id} id={id} />;
}

function One({ id }: { id: number }) {
  const { t } = useApp();
  const x = t.incidents;
  const { data: r, error, reload } = useLive(() => api.incident(id), [id], 30e3);
  const back = <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent no-underline"><ArrowLeft aria-hidden className="size-4.5" />{x.toStatus}</Link>;
  if (isGone(error)) return <>{back}<p className="p-8 text-center text-muted">{x.publicGone}</p></>;
  if (!r) return <>{back}<Wait error={error} retry={reload} /></>;
  return (
    <div>
      {back}
      <div className="mb-6 mt-1 flex flex-wrap items-center gap-x-5 gap-y-2.5 sm:mb-8"><h1 className="min-w-0 text-3xl [overflow-wrap:anywhere] sm:text-[42px]">{r.title}</h1><IncidentPill status={r.status} /></div>
      <div className="flex flex-wrap items-start gap-7">
        <section className={`${cardClass} min-w-0 flex-[3_1_min(520px,100%)]`}>{r.services.length > 0 && <p className="mb-5 text-muted [overflow-wrap:anywhere]">{r.services.join(', ')}</p>}<Timeline updates={r.updates} /></section>
        {r.status === 'solved' ? <Solved r={r} /> : <MeToo r={r} reload={reload} />}
      </div>
    </div>
  );
}

const side = 'min-w-0 flex-[2_1_min(280px,100%)] rounded-3xl p-6 sm:p-7';

function MeToo({ r, reload }: { r: PublicIncident; reload: () => void }) {
  const { t } = useApp();
  const me = useMeToo(r, reload);
  return (
    <aside className={`${side} bg-alert text-alert-ink`}>
      <h2 className="text-[22px]">{t.incidents.meQuestion}</h2>
      <p className="mb-4 mt-2">{t.incidents.meCount(me.count)}</p>
      <MeTooButton me={me} />
      <p className="mt-4">{t.incidents.different} <Link to="/report" className="inline-block py-2.5 font-semibold text-alert-ink underline">{t.incidents.report}</Link></p>
    </aside>
  );
}
function Solved({ r }: { r: PublicIncident }) {
  const { t, when } = useApp();
  const { lasted } = useIncidentWords();
  const at = r.solvedAt ?? r.updatedAt;
  return (
    <aside className={`${side} bg-ok text-ok-ink`}>
      <h2 className="text-[22px]">{t.incidents.solvedTitle}</h2>
      <p className="mt-2">{t.incidents.solvedText(when(at), lasted(r.startedAt, at))}</p>
      <p className="mb-3 mt-4 font-semibold">{t.incidents.still}</p>
      <Link to="/report" className={btn('soft')}>{t.incidents.report}</Link>
    </aside>
  );
}
