import type { GuideRow } from '../lib/api';
import { useApp } from '../lib/app';

/**
 * Up to 3 guides that fit the report, best match first; equal ones keep the server's order (most helpful first).
 * Without a service, only guides for all services fit: one for the wrong service would mislead.
 */
function fitting(guides: GuideRow[], service: number | null | undefined, category: string) {
  if (service === undefined && !category) return [];
  const score = (g: GuideRow) => (g.serviceId !== null ? 2 : 0) + (category && g.category === category ? 1 : 0);
  return guides
    .filter(g => (g.serviceId === null || g.serviceId === service) && (!category || g.category === null || g.category === category))
    .sort((a, b) => score(b) - score(a)).slice(0, 3);
}

/** The purple card next to the report form. New tabs, so the typed report is not lost. */
export function GuideTips({ guides, service, category }: { guides: GuideRow[]; service: number | null | undefined; category: string }) {
  const { t, label } = useApp();
  const items = fitting(guides, service, category);
  return (
    <>
      <p role="status" className="sr-only">{t.guides.mayFixCount(items.length)}</p>
      {items.length > 0 && (
        <section className="hero rounded-3xl p-6 sm:p-7">
          <h2 className="text-[22px]">{t.guides.mayFix}</h2>
          <p className="mb-3.5 mt-1.5">{t.guides.mayFixText}</p>
          <ul className="flex flex-col gap-2.5">{items.map(g => (
            <li key={g.id}><a href={`/guides/${g.id}`} target="_blank" rel="noreferrer" className="block rounded-[14px] bg-brand-deep px-[18px] py-3.5 font-semibold text-white no-underline [overflow-wrap:anywhere] hover:brightness-90">{label(g.title)}</a></li>
          ))}</ul>
        </section>
      )}
    </>
  );
}
