import type { Service } from '../lib/api';
import { useApp } from '../lib/app';

const colors = { working: 'bg-ok-bar', problem: 'bg-bad-bar', maintenance: 'bg-maint-bar', none: 'bg-off-bar' };

/** Thirty little bars, one a day. */
export function History({ service, className = '' }: { service: Service; className?: string }) {
  const { t, lang } = useApp();
  const up = service.uptime === null ? null : `${service.uptime.toLocaleString(lang === 'id' ? 'id-ID' : 'en-GB')}%`;
  const label = up ? t.status.last30(up) : t.status.noHistory;
  return (
    <div role="img" aria-label={label} title={label} className={`h-[22px] gap-[3px] ${className}`}>
      {service.days.map(d => <span key={d.day} title={`${d.day}: ${t.state[d.state]}`} className={`flex-1 rounded-[3px] ${colors[d.state]}`} />)}
    </div>
  );
}
