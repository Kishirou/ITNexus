import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { History } from '../components/History';
import { StatePill, Wait, btn, cardClass } from '../components/ui';
import { api } from '../lib/api';
import { useApp, useLive } from '../lib/app';

export function StatusPage() {
  const { t, when, ago } = useApp();
  const nav = useNavigate();
  const [text, setText] = useState('');
  const { data, error, reload } = useLive(api.status, [], 60e3);
  const go = (state: object) => nav('/report', { state });
  const services = data?.services ?? [];
  const known = services.filter(s => s.state !== 'unknown'), ok = services.filter(s => s.state === 'working').length;
  const title = !services.length ? t.status.none : !known.length ? t.status.unknown : ok === services.length ? t.status.allOk : t.status.some(ok, services.length);

  return (
    <div className="flex flex-col gap-7">
      <section className="hero rounded-[28px] px-5 py-7 sm:px-11 sm:py-10">
        <h1 className="text-4xl sm:text-[46px]">{t.status.ask}</h1>
        <form className="mt-5 flex flex-wrap gap-3" onSubmit={e => { e.preventDefault(); go({ text }); }}>
          <label htmlFor="ask" className="sr-only">{t.status.describe}</label>
          <input id="ask" value={text} onChange={e => setText(e.target.value)} maxLength={4000} placeholder={t.status.example} autoComplete="off" className="min-h-[60px] min-w-0 flex-[1_1_300px] rounded-2xl bg-white px-5 text-lg font-medium text-[#271d3d] placeholder:text-[#675b80]" />
          <button type="submit" className={btn('gold', 'min-h-[60px] flex-auto px-8 text-lg font-bold sm:flex-none')}>{t.status.send}</button>
        </form>
        {services.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <span className="mr-1.5">{t.status.orPick}</span>
            {services.map(s => <button key={s.id} type="button" onClick={() => go({ serviceId: s.id, text })} className="min-h-11 rounded-full bg-brand-deep px-4 text-base font-semibold hover:brightness-90">{s.name}</button>)}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-start gap-7">
        <section className={`${cardClass} min-w-0 flex-[3_1_min(520px,100%)] pb-3!`}>
          {!data ? <Wait error={error} retry={reload} /> : <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-5">
              <h2 className="text-2xl">{title}</h2>
              {data.checkedAt && <span className="text-[15px] text-muted">{t.status.checked(ago(data.checkedAt))}</span>}
            </div>
            {!services.length && <p className="mb-4 mt-2 text-muted">{t.status.noneText}</p>}
            <ul className="mt-3">
              {services.map(s => (
                <li key={s.id} className="flex min-h-[60px] items-center gap-4 border-t border-line py-2 first:border-0">
                  <div className="min-w-0 flex-1 leading-snug"><strong className="break-words font-semibold">{s.name}</strong>{s.description && <span className="block text-[15px] text-muted">{s.description}</span>}</div>
                  <History service={s} className="hidden flex-[1.2] sm:flex" />
                  <div className="text-right sm:w-36"><StatePill state={s.state} /></div>
                </li>
              ))}
            </ul>
          </>}
        </section>

        <div className="flex min-w-0 flex-[2_1_min(300px,100%)] flex-col gap-7">
          {services.filter(s => s.state === 'problem').map(s => (
            <section key={s.id} className="rounded-3xl bg-alert p-6 text-alert-ink sm:px-7">
              <h2 className="text-[22px]">{t.status.down(s.name)}</h2>
              {s.since && <p className="mt-1">{t.status.since(when(s.since))}</p>}
              <button type="button" onClick={() => go({ serviceId: s.id })} className="mt-4 min-h-[46px] rounded-[14px] bg-alert-ink px-5 text-base font-semibold text-alert">{t.status.tell}</button>
            </section>
          ))}
          {services.filter(s => s.state === 'maintenance').map(s => (
            <section key={s.id} className="rounded-3xl bg-maint p-6 text-maint-ink sm:px-7"><h2 className="text-[22px]">{t.status.maint(s.name)}</h2><p className="mt-1">{t.status.maintText}</p></section>
          ))}
          <section className="px-2 sm:px-7">
            <h2 className="text-xl">{t.status.follow}</h2>
            <p className="mt-1.5">{t.status.followText}</p>
            <Link to="/my-report" className="mt-2 inline-block py-1.5 font-semibold text-accent">{t.status.followLink}</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
