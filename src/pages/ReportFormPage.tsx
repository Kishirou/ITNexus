import { ImagePlus, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { GuideTips } from '../components/GuideTips';
import { Chip, Field, Hint, Wait, btn, cardClass, inputClass } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { useApp, useLive } from '../lib/app';
import { rememberCode } from '../lib/codes';
import { preparePicture } from '../lib/pictures';

interface Shot { blob: Blob; url: string }

/** Is there room for the column next to the form? Without it, the guides go inside the form, before the writing starts. */
const room = matchMedia('(min-width: 900px)');
function useWide() {
  const [wide, setWide] = useState(room.matches);
  useEffect(() => { const f = () => setWide(room.matches); room.addEventListener('change', f); return () => room.removeEventListener('change', f); }, []);
  return wide;
}

export function ReportFormPage() {
  const { t, label, errorText } = useApp();
  const nav = useNavigate();
  const from = (useLocation().state ?? {}) as { serviceId?: number; text?: string };
  const { data, error: loadError, reload } = useLive(api.status, []);
  const guides = useLive(api.guides, []).data; // only a help: without them the form works the same
  const wide = useWide();
  const [service, setService] = useState<number | null | undefined>(from.serviceId);
  const [category, setCategory] = useState('');
  const [text, setText] = useState(from.text ?? '');
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [shots, setShots] = useState<Shot[]>([]);
  const [shotError, setShotError] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach(u => URL.revokeObjectURL(u)), []);

  const missing = { service: service === undefined, category: !category, text: text.trim().length < 5 };

  async function pick(files: FileList | null) {
    setShotError('');
    for (const f of [...(files ?? [])].slice(0, 3 - shots.length)) {
      const blob = await preparePicture(f);
      if (!blob) { setShotError(t.form.badFile); continue; }
      const url = URL.createObjectURL(blob); urls.current.push(url);
      setShots(s => (s.length < 3 ? [...s, { blob, url }] : s));
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setTried(true); setError('');
    if (missing.service || missing.category || missing.text) {
      setTimeout(() => form.current?.querySelector<HTMLElement>('[role="alert"]')?.scrollIntoView({ block: 'center' }), 0);
      return;
    }
    setBusy(true);
    try {
      const { code } = await api.sendReport({ serviceId: service!, category, text, name, website });
      rememberCode(code);
      let failed = false;
      for (const s of shots) await api.addFile(code, s.blob).catch(() => { failed = true; });
      nav(`/r/${code}`, { replace: true, state: { sent: true, failed } });
    } catch (err) {
      setError(errorText(err)); setBusy(false);
      if (err instanceof ApiError && (err.fields.serviceId || err.fields.category)) void reload(); // the list changed meanwhile
    }
  }

  const tips = <GuideTips guides={guides ?? []} service={service} category={category} />;
  return (
    <div>
      <h1 className="mb-6 text-3xl sm:mb-8 sm:text-[42px]">{t.form.title}</h1>
      <div className="flex flex-wrap items-start gap-7">
        <form ref={form} onSubmit={submit} noValidate className={`${cardClass} flex min-w-0 flex-[3_1_min(520px,100%)] flex-col gap-7`}>
          {!data ? <Wait error={loadError} retry={reload} /> : <>
            <div role="group" aria-labelledby="g-service">
              <div id="g-service" className="mb-2.5 font-semibold">{t.form.service}</div>
              <div className="flex flex-wrap gap-2.5">
                {data.services.map(s => <Chip key={s.id} on={service === s.id} onClick={() => setService(s.id)}>{s.name}</Chip>)}
                <Chip on={service === null} onClick={() => setService(null)}>{t.common.notSure}</Chip>
              </div>
              <Hint error={tried && missing.service ? t.form.needService : null} />
            </div>
            <div role="group" aria-labelledby="g-kind">
              <div id="g-kind" className="mb-2.5 font-semibold">{t.form.kind}</div>
              <div className="flex flex-wrap gap-2.5">{data.categories.map(c => <Chip key={c.id} on={category === c.id} onClick={() => setCategory(c.id)}>{label(c)}</Chip>)}</div>
              <Hint error={tried && missing.category ? t.form.needKind : null} />
            </div>
            {!wide && tips}
            <Field label={t.form.text} hint={t.form.private} error={tried && missing.text ? t.form.needText : null}>
              {p => <textarea {...p} rows={4} maxLength={4000} value={text} onChange={e => setText(e.target.value)} className={`${inputClass} py-3.5`} />}
            </Field>
            <div role="group" aria-labelledby="g-shots">
              <div id="g-shots" className="mb-2 font-semibold">{t.form.shots} <span className="font-normal text-muted">{t.form.shotsHint}</span></div>
              <div className="flex flex-wrap gap-3">
                {shots.map(s => (
                  <div key={s.url} className="relative h-24 w-[150px] overflow-hidden rounded-[14px] bg-soft">
                    <img src={s.url} alt="" className="size-full object-cover" />
                    <button type="button" aria-label={t.form.removeShot} onClick={() => setShots(x => x.filter(y => y !== s))} className="absolute right-0 top-0 flex size-11 items-center justify-center"><span className="flex size-7 items-center justify-center rounded-full bg-black/70 text-white"><X aria-hidden className="size-4" /></span></button>
                  </div>
                ))}
                {shots.length < 3 && (
                  <label className="flex h-24 w-[150px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[14px] border-2 border-dashed border-edge text-base font-semibold text-accent focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent hover:bg-soft">
                    <ImagePlus aria-hidden className="size-5" />{t.form.addShot}
                    <input type="file" accept="image/png,image/jpeg" multiple className="sr-only" onChange={e => { void pick(e.target.files); e.target.value = ''; }} />
                  </label>
                )}
              </div>
              <Hint error={shotError || null} />
            </div>
            <Field label={<>{t.form.name} <span className="font-normal text-muted">{t.common.optional}</span></>}>
              {p => <input {...p} value={name} maxLength={60} autoComplete="name" onChange={e => setName(e.target.value)} className={`${inputClass} max-w-xs`} />}
            </Field>
            {/* For bots only: people never see it. */}
            <div aria-hidden className="absolute -left-[9999px]"><label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} /></label></div>
            <div>
              <Hint error={error || null} />
              <button type="submit" disabled={busy} className={btn('gold', `min-h-14 px-9 text-lg font-bold ${error ? 'mt-4' : ''}`)}>{busy ? t.form.sending : t.form.send}</button>
            </div>
          </>}
        </form>
        <div className="flex min-w-0 flex-[2_1_min(280px,100%)] flex-col gap-7">
          {wide && tips}
          <section className="px-2 sm:px-7"><h2 className="text-xl">{t.form.after}</h2><p className="mt-2 max-w-prose">{t.form.afterText}</p></section>
        </div>
      </div>
    </div>
  );
}
