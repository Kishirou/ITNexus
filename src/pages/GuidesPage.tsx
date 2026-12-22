import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Wait, cardClass } from '../components/ui';
import { api, type GuideRow } from '../lib/api';
import { useApp, useLive } from '../lib/app';

export function GuidesPage() {
  const { t, label } = useApp();
  const { data, error, reload } = useLive(api.guides, []);
  const [q, setQ] = useState('');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const items = (data ?? []).filter(g => { const text = `${g.title.id} ${g.title.en} ${g.service ?? ''}`.toLowerCase(); return words.every(w => text.includes(w)); });
  const groups = new Map<number | null, { name: string; items: GuideRow[] }>();
  for (const g of items) {
    const group = groups.get(g.serviceId) ?? { name: g.service ?? t.guides.allServices, items: [] };
    group.items.push(g); groups.set(g.serviceId, group);
  }
  // Guides for all services first, then the services by name.
  const sorted = [...groups].sort(([a, x], [b, y]) => Number(a !== null) - Number(b !== null) || x.name.localeCompare(y.name));

  return (
    <div className="flex flex-col gap-7">
      <section className="hero rounded-[28px] px-5 py-7 sm:px-11 sm:py-10">
        <h1 className="text-4xl sm:text-[44px]">{t.guides.title}</h1>
        <label htmlFor="find-guide" className="mb-4 mt-2.5 block">{t.guides.search}</label>
        <input id="find-guide" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t.guides.example} autoComplete="off" className="block min-h-[60px] w-full min-w-0 rounded-2xl bg-white px-5 text-lg font-medium text-[#271d3d] placeholder:text-[#675b80]" />
      </section>
      <p role="status" className="sr-only">{data && words.length > 0 ? t.guides.found(items.length) : ''}</p>
      {!data ? <Wait error={error} retry={reload} /> : !items.length ? <p className="rounded-3xl border-2 border-dashed border-line p-10 text-center text-muted">{data.length ? t.guides.noMatch : t.guides.none}</p> : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(340px,100%),1fr))] items-start gap-7">
          {sorted.map(([id, g]) => (
            <section key={id ?? 'all'} className={`${cardClass} min-w-0 pb-3!`}>
              <h2 className="text-[22px] [overflow-wrap:anywhere]">{g.name}</h2>
              <ul className="mt-1.5">{g.items.map(x => (
                <li key={x.id} className="border-t border-line first:border-0">
                  <Link to={`/guides/${x.id}`} className="flex min-h-11 items-center justify-between gap-4 py-4 text-ink no-underline hover:underline">
                    <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{label(x.title)}</span>
                    {x.helped > 0 && <span className="shrink-0 text-[15px] text-muted">{t.guides.helped(x.helped)}</span>}
                  </Link>
                </li>
              ))}</ul>
            </section>
          ))}
        </div>
      )}
      <p className="px-2 sm:px-7">{t.guides.notFound} <Link to="/report" className="inline-block py-2 font-semibold text-accent">{t.guides.report}</Link></p>
    </div>
  );
}
