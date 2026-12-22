import { Link } from 'react-router-dom';
import { ReportPill } from '../components/ReportPill';
import { useStaff } from '../components/StaffLayout';
import { StatePill, Wait, btn, cardClass } from '../components/ui';
import { api } from '../lib/api';
import { useApp, useLive } from '../lib/app';

export function OverviewPage() {
  const { t, when } = useApp();
  const { user } = useStaff();
  const { data, error, reload } = useLive(api.overview, [], 30e3);
  if (!data) return <><h1 className="mb-6 text-[34px]">{t.nav.overview}</h1><Wait error={error} retry={reload} /></>;
  const down = data.services.filter(s => s.state === 'problem');
  const lost = data.services.length > 0 && data.services.every(s => s.state === 'unknown');
  // Starting an incident is always a decision of staff: the button only opens the form.
  const bare = down.find(s => s.incidentId === null);
  const about = down.reduce((n, s) => n + s.openReports, 0);
  const [title, text, to, go] = !data.services.length ? [t.overview.start, t.overview.startText, user.role === 'admin' ? '/staff/services' : null, t.overview.startGo]
    : down.length ? [down.length === 1 ? t.overview.down(down[0]!.name, down[0]!.since ? when(down[0]!.since) : '') : t.overview.downMany(down.length), `${down.length > 1 ? `${down.map(s => s.name).join(', ')}. ` : ''}${t.overview.reported(about)}`, bare ? `/staff/incidents?service=${bare.id}` : `/staff/incidents/${down[0]!.incidentId}`, bare ? t.incidents.start : t.incidents.openIt]
    : lost ? [t.overview.unknown, t.overview.unknownText, '/staff/services', t.overview.openUnknown]
    : [data.services.every(s => s.state === 'working') ? t.overview.fine : t.status.some(data.services.filter(s => s.state === 'working').length, data.services.length), t.overview.fineText, null, ''];
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[34px]">{t.nav.overview}</h1>
      <section className="hero flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-[26px] p-6 sm:px-9 sm:py-7">
        <div className="min-w-0"><h2 className="text-2xl sm:text-3xl">{title}</h2><p className="mt-1.5">{text}</p></div>
        {to && <div className="flex flex-wrap items-center gap-3">
          {about > 0 && <Link to="/staff/reports" className="inline-flex min-h-[52px] items-center rounded-[14px] bg-brand-deep px-5 font-semibold text-white no-underline hover:brightness-90">{t.overview.see}</Link>}
          <Link to={to} className={btn('gold', 'min-h-[52px]')}>{go}</Link>
        </div>}
      </section>
      <div className="flex flex-wrap items-start gap-6">
        <section className={`${cardClass} min-w-0 flex-[3_1_min(420px,100%)] pb-3!`}>
          <h2 className="text-[22px]">{t.overview.waiting}</h2>
          {!data.reports.length && <p className="py-4 text-muted">{t.overview.noReports}</p>}
          <ul className="mt-2">{data.reports.map(r => (
            <li key={r.id} className="border-t border-line first:border-0">
              <Link to={`/staff/reports/${r.id}`} className="group flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3.5 text-ink no-underline">
                <span className="min-w-0 flex-[1_1_240px]"><span className="block font-semibold [overflow-wrap:anywhere] group-hover:underline">{r.title}</span><span className="text-[15px] text-muted">{r.service ?? t.common.notSure}, {r.name ?? t.common.noName}, {when(r.updatedAt)}</span></span>
                <ReportPill r={r} />
              </Link>
            </li>
          ))}</ul>
          {data.openReports > data.reports.length && <Link to="/staff/reports" className="inline-block py-3 font-semibold text-accent">{t.overview.all(data.openReports)}</Link>}
        </section>
        {data.services.length > 0 && (
          <section className={`${cardClass} min-w-0 flex-[2_1_min(280px,100%)] pb-3!`}>
            <h2 className="text-[22px]">{t.nav.services}</h2>
            <ul className="mt-2">{data.services.map(s => <li key={s.id} className="flex min-h-[50px] items-center justify-between gap-3 border-t border-line py-1.5 first:border-0"><span className="min-w-0 break-words font-semibold">{s.name}</span><StatePill state={s.state} /></li>)}</ul>
          </section>
        )}
      </div>
      <section className="px-1">
        <h2 className="text-xl">{t.overview.today}</h2>
        {!data.today.length && <p className="mt-2 text-muted">{t.overview.nothing}</p>}
        <ul className="mt-2.5 flex flex-col gap-1.5">{data.today.map((x, i) => (
          <li key={i} className="grid grid-cols-[58px_minmax(0,1fr)] gap-3.5"><span className="text-muted">{when(x.at)}</span>{x.reportId ? <Link to={`/staff/reports/${x.reportId}`} className="text-ink no-underline [overflow-wrap:anywhere] hover:underline">{t.overview.ev[x.kind](x.text)}</Link> : <span>{t.overview.ev[x.kind](x.text)}</span>}</li>
        ))}</ul>
      </section>
    </div>
  );
}
