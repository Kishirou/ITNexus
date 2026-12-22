import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Wait, btn, cardClass } from '../components/ui';
import { ApiError, api, type Guide } from '../lib/api';
import { store, useApp, useLive } from '../lib/app';
import { visitorId } from '../lib/visitor';

export function GuidePage() {
  const { t, label, lang } = useApp();
  const id = Number(useParams().id) || 0;
  const { data: g, error, reload } = useLive(() => api.guide(id), [id]);
  const back = <Link to="/guides" className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent no-underline hover:underline"><ArrowLeft aria-hidden className="size-4.5" />{t.guides.all}</Link>;
  if (!g) return <>{back}<div className="mt-3">{error instanceof ApiError && error.status === 404 ? <p className="rounded-3xl border-2 border-dashed border-line p-10 text-center text-muted">{t.guides.gone}</p> : <Wait error={error} retry={reload} />}</div></>;
  const date = new Date(g.updatedAt).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div>
      {back}
      <h1 className="mt-1 text-3xl [overflow-wrap:anywhere] sm:text-[42px]">{label(g.title)}</h1>
      <p className="mt-2 text-muted">{g.service ?? t.guides.allServices}, {t.guides.updated(date)}</p>
      <div className="mt-6 flex flex-wrap items-start gap-7 sm:mt-8">
        <section className={`${cardClass} min-w-0 flex-[3_1_min(520px,100%)] sm:px-10! sm:py-9!`}>
          {!g.steps.length ? <p className="text-muted">{t.guides.noSteps}</p> : (
            <ol role="list" className="flex flex-col gap-7">{g.steps.map((s, i) => (
              <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3.5 sm:gap-x-5">
                <span aria-hidden className="flex size-11 items-center justify-center rounded-full bg-brand text-xl font-bold text-white">{i + 1}</span>
                <p className="whitespace-pre-line pt-2 text-lg leading-normal [overflow-wrap:anywhere]">{label(s.text)}</p>
                {s.pictureId && (
                  <a href={`/api/public/guides/${id}/pictures/${s.pictureId}`} target="_blank" rel="noreferrer" className="col-span-2 justify-self-start overflow-hidden rounded-2xl bg-soft sm:col-span-1 sm:col-start-2">
                    <img src={`/api/public/guides/${id}/pictures/${s.pictureId}`} alt={t.guides.pictureOf(i + 1)} loading="lazy" className="max-h-[460px] max-w-full" />
                  </a>
                )}
              </li>
            ))}</ol>
          )}
        </section>
        <Fixed key={id} guide={g} />
      </div>
    </div>
  );
}

function Fixed({ guide: g }: { guide: Guide }) {
  const { t, toast, errorText } = useApp();
  const [done, setDone] = useState(() => store.get(`helped_${g.id}`) === '1');
  const [busy, setBusy] = useState(false);
  const pressed = useRef(false);
  const thanks = useRef<HTMLParagraphElement>(null);
  // The button is gone now, so the keyboard goes on from the thank-you.
  useEffect(() => { if (done && pressed.current) thanks.current?.focus(); }, [done]);
  async function yes() {
    pressed.current = true; setBusy(true);
    try { await api.helped(g.id, visitorId()); store.set(`helped_${g.id}`, '1'); setDone(true); }
    catch (e) { toast(e instanceof ApiError && e.status === 404 ? t.guides.gone : errorText(e), true); } finally { setBusy(false); }
  }
  // A guide for all services says nothing about which one is broken, so nothing is chosen then.
  const state = { serviceId: g.serviceId ?? undefined };
  return (
    <aside className="hero min-w-0 flex-[2_1_min(280px,100%)] rounded-3xl p-7">
      <h2 className="text-[22px]">{t.guides.fixed}</h2>
      {done ? <>
        <p ref={thanks} tabIndex={-1} className="mt-3 font-semibold">{t.guides.thanks}</p>
        <Link to="/report" state={state} className="mt-2 inline-block py-2.5 text-white underline">{t.guides.still}</Link>
      </> : (
        <div className="mt-4 flex flex-wrap gap-3">
          <Button kind="gold" disabled={busy} onClick={() => void yes()}>{t.guides.yes}</Button>
          <Link to="/report" state={state} className={btn('soft')}>{t.guides.no}</Link>
        </div>
      )}
    </aside>
  );
}
