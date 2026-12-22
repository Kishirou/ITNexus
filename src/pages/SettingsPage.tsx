import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Check, Field, Hint, Logo, Pill, Wait, btn, cardClass, inputClass } from '../components/ui';
import { ApiError, api, type Settings } from '../lib/api';
import { useApp, useLive } from '../lib/app';

const COLORS = ['#5b3aa6', '#1d56a8', '#0f5f55', '#293236', '#a3283c'];

export function SettingsPage() {
  const { t } = useApp();
  const { data, error, reload, put } = useLive(api.settings, []);
  return <div><h1 className="mb-6 text-[34px]">{t.nav.settings}</h1>{data ? <Form saved={data} onSaved={put} /> : <Wait error={error} retry={reload} />}</div>;
}

const edited = (s: Settings) => ({ siteName: s.siteName, color: s.color, categories: s.categories, kuma: s.kuma, notify: s.notify });

function Form({ saved, onSaved }: { saved: Settings; onSaved: (s: Settings) => void }) {
  const { t, site, reloadSite, toast, errorText } = useApp();
  const [f, setF] = useState(() => edited(saved));
  const [cat, setCat] = useState({ id: '', en: '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [kuma, setKuma] = useState<{ ok: boolean; text: string } | null>(null);
  const [tg, setTg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (p: Partial<typeof f>) => setF(x => ({ ...x, ...p }));
  const dirty = JSON.stringify(f) !== JSON.stringify(edited(saved));
  useEffect(() => { if (!dirty) return; const stop = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener('beforeunload', stop); return () => window.removeEventListener('beforeunload', stop); }, [dirty]);

  async function run(name: string, fn: () => Promise<void>) { setBusy(name); try { await fn(); } catch (e) { toast(errorText(e), true); } finally { setBusy(''); } }
  const save = () => run('save', async () => {
    setFields({});
    try { const s = await api.saveSettings(f); onSaved(s); setF(edited(s)); reloadSite(); toast(t.common.saved); } catch (e) { if (e instanceof ApiError) setFields(e.fields); throw e; }
  });
  const testKuma = () => run('kuma', async () => {
    setKuma(null);
    try { setKuma({ ok: true, text: t.settings.found((await api.testKuma(f.kuma)).length) }); } catch (e) { setKuma({ ok: false, text: (e instanceof ApiError && e.reason && t.services.kumaErr[e.reason]) || errorText(e) }); }
  });
  const testTelegram = () => run('tg', async () => {
    setTg(null);
    try { await api.testTelegram(); setTg({ ok: true, text: t.settings.tgSent }); } catch (e) { setTg({ ok: false, text: (e instanceof ApiError && e.reason && t.settings.tgErr[e.reason]) || errorText(e) }); }
  });
  const logo = (fn: () => Promise<unknown>) => run('logo', async () => { await fn(); reloadSite(); });
  const addCat = () => { if (!cat.id.trim()) return; set({ categories: [...f.categories, { id: cat.id.trim(), en: cat.en.trim() }] }); setCat({ id: '', en: '' }); };
  const card = `${cardClass} flex flex-col gap-5`;
  const result = (r: { ok: boolean; text: string } | null) => <span role="status">{r && <span className={`rounded-lg px-3 py-1 font-semibold ${r.ok ? 'bg-ok text-ok-ink' : 'bg-bad text-bad-ink'}`}>{r.text}</span>}</span>;

  return (
    <>
      <div className="grid items-start gap-6 md:grid-cols-2">
        <section className={card}>
          <h2 className="text-[22px]">{t.settings.look}</h2>
          <Field label={t.settings.siteName}>{p => <input {...p} maxLength={60} value={f.siteName} onChange={e => set({ siteName: e.target.value })} className={inputClass} />}</Field>
          <div role="group" aria-labelledby="s-logo">
            <div id="s-logo" className="mb-2 font-semibold">{t.settings.logo}</div>
            <div className="flex flex-wrap items-center gap-3.5"><Logo size={56} />
              <label className={btn('soft', 'cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent')}>{t.settings.upload}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy === 'logo'} onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void logo(() => api.uploadLogo(x)); }} /></label>
              {site.logoUrl && <button type="button" onClick={() => void logo(api.removeLogo)} className="min-h-11 px-2 text-[15px] font-semibold text-muted hover:text-ink">{t.settings.removeLogo}</button>}</div>
            <Hint hint={t.settings.logoHint} />
          </div>
          <div role="group" aria-labelledby="s-color">
            <div id="s-color" className="mb-3 font-semibold">{t.settings.color}</div>
            <div className="flex flex-wrap items-center gap-4 p-1.5">
              {COLORS.map((c, i) => <button key={c} type="button" aria-label={t.settings.colors[i]} aria-pressed={f.color === c} onClick={() => set({ color: c })} className="size-12 rounded-full" style={{ background: c, boxShadow: f.color === c ? '0 0 0 3px var(--card), 0 0 0 6px var(--accent)' : '0 0 0 1px var(--edge)' }} />)}
              <label className="flex min-h-11 items-center gap-2.5 text-[15px]"><input type="color" value={f.color} onChange={e => set({ color: e.target.value })} className="size-11 cursor-pointer rounded-lg border border-edge bg-field p-1" />{t.settings.custom}</label>
            </div>
            <Hint error={fields.color ? t.settings.tooLight : null} />
          </div>
        </section>

        <section className={card}>
          <h2 className="text-[22px]">{t.settings.kuma}</h2>
          <Field label={t.settings.address} error={fields['kuma.url'] ? t.errors.invalid : null}>{p => <input {...p} type="url" inputMode="url" placeholder="http://127.0.0.1:3001" value={f.kuma.url} onChange={e => { set({ kuma: { ...f.kuma, url: e.target.value } }); setKuma(null); }} className={inputClass} />}</Field>
          <Field label={t.settings.slug} hint={t.settings.slugHint} error={fields['kuma.slug'] ? t.errors.invalid : null}>{p => <input {...p} placeholder="playground" autoCapitalize="none" spellCheck={false} value={f.kuma.slug} onChange={e => { set({ kuma: { ...f.kuma, slug: e.target.value } }); setKuma(null); }} className={inputClass} />}</Field>
          <div className="flex flex-wrap items-center gap-3.5"><Button kind="soft" disabled={busy === 'kuma' || !f.kuma.url || !f.kuma.slug} onClick={() => void testKuma()}>{t.settings.test}</Button>{result(kuma)}</div>
        </section>

        <section className={card}>
          <h2 className="text-[22px]">{t.settings.categories}</h2>
          <ul className="flex flex-wrap gap-2.5">{f.categories.map((c, i) => (
            <li key={c.id} className="inline-flex items-center rounded-full bg-soft pl-4 font-semibold"><span className="py-1 leading-tight">{c.id}{c.en && <span className="block text-sm font-normal text-muted">{c.en}</span>}</span>
              <button type="button" disabled={f.categories.length === 1} aria-label={t.settings.removeCat(c.id)} onClick={() => set({ categories: f.categories.filter((_, j) => j !== i) })} className="flex size-11 items-center justify-center disabled:opacity-25"><X aria-hidden className="size-4" /></button></li>
          ))}</ul>
          <Hint error={fields.categories ? t.errors.invalid : null} />
          <form onSubmit={e => { e.preventDefault(); addCat(); }} className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2"><Field label={t.settings.catId}>{p => <input {...p} maxLength={60} value={cat.id} onChange={e => setCat({ ...cat, id: e.target.value })} className={inputClass} />}</Field>
              <Field label={t.settings.catEn}>{p => <input {...p} maxLength={60} value={cat.en} onChange={e => setCat({ ...cat, en: e.target.value })} className={inputClass} />}</Field></div>
            <button type="submit" disabled={!cat.id.trim()} className={btn('soft', 'self-start')}>{t.settings.addCat}</button>
          </form>
        </section>

        <section className={card}>
          <div className="flex items-center justify-between gap-3"><h2 className="text-[22px]">{t.settings.telegram}</h2><Pill tone={saved.telegramReady ? 'ok' : 'off'}>{saved.telegramReady ? t.settings.ready : t.settings.notReady}</Pill></div>
          {!saved.telegramReady && <p>{t.settings.tgHow}</p>}
          <div>{(['report', 'reply', 'service'] as const).map(k => <Check key={k} label={t.settings.notify[k]} checked={f.notify[k]} onChange={v => set({ notify: { ...f.notify, [k]: v } })} />)}</div>
          {saved.telegramReady && <div className="flex flex-wrap items-center gap-3.5"><Button kind="soft" disabled={busy === 'tg'} onClick={() => void testTelegram()}>{t.settings.tgTest}</Button>{result(tg)}</div>}
        </section>
      </div>
      <div className={`${dirty ? 'sticky bottom-3 bg-page/90 backdrop-blur' : ''} mt-6 flex flex-wrap items-center gap-4 rounded-3xl py-3`}><Button className="min-h-[52px] px-8!" disabled={!dirty || busy === 'save'} onClick={() => void save()}>{t.settings.save}</Button>{dirty && <span role="status">{t.settings.unsaved}</span>}</div>
    </>
  );
}
