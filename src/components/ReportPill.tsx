import type { ReportRow } from '../lib/api';
import { useApp } from '../lib/app';
import { Pill } from './ui';

export function ReportPill({ r }: { r: ReportRow }) {
  const { t } = useApp();
  if (r.status === 'solved') return <Pill tone="ok">{t.report.solved}</Pill>;
  if (r.waiting) return r.answered ? <Pill tone="bad">{t.reports.newReply}</Pill> : <Pill tone="new">{t.reports.new}</Pill>;
  return <Pill tone="off">{t.report[r.status]}</Pill>;
}
