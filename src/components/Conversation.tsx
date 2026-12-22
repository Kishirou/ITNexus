import type { Report } from '../lib/api';
import { useApp } from '../lib/app';

/** The messages of a report: the visitor on the left, staff on the right, on both sides. */
export function Conversation({ report, you, fileUrl }: { report: Report; you: 'visitor' | 'staff'; fileUrl: (id: number) => string }) {
  const { t, when } = useApp();
  const files = report.files.length > 0 && (
    <ul className="mt-1 flex flex-wrap gap-2">
      {report.files.map((f, i) => (
        <li key={f.id}><a href={fileUrl(f.id)} target="_blank" rel="noreferrer" className="block h-20 w-28 overflow-hidden rounded-xl bg-soft"><img src={fileUrl(f.id)} alt={`${t.mine.image} ${i + 1}`} loading="lazy" className="size-full object-cover" /></a></li>
      ))}
    </ul>
  );
  return (
    <ol className="flex flex-col gap-4">
      {report.messages.map((m, i) => {
        const left = m.kind === 'visitor';
        const who = m.kind === 'note' ? `${t.reports.noteLabel}, ${m.author}` : left ? (you === 'visitor' ? t.mine.you : m.author || t.common.noName) : m.author;
        return (
          <li key={m.id} className={`flex max-w-[88%] flex-col gap-1 sm:max-w-[78%] ${left ? 'self-start' : 'items-end self-end'}`}>
            <span className="text-[15px] text-muted">{who}, {when(m.at)}</span>
            <div className={`whitespace-pre-wrap break-words rounded-[18px] px-[18px] py-3 [overflow-wrap:anywhere] ${left ? 'bg-soft' : m.kind === 'note' ? 'bg-note text-note-ink' : 'bg-brand text-white'}`}>{m.body}</div>
            {i === 0 && files}
          </li>
        );
      })}
    </ol>
  );
}
