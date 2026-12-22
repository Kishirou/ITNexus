import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError, api, type GuideBody, type Label, type StaffService } from '../lib/api';
import { useApp } from '../lib/app';
import { emptyGuide, isBlank, keepForm, keptForm, newStep, slotOf, toBody, toForm, withoutPictures, type GuideForm, type Step } from '../lib/guideForm';
import { preparePicture } from '../lib/pictures';
import type { Strings } from '../lib/strings';
import { GuideStep, stepId } from './GuideStep';
import { useStaff } from './StaffLayout';
import { Button, Check, Confirm, Field, Hint, btn, cardClass, inputClass } from './ui';

export interface GuideLists { services: StaffService[]; categories: Label[] }
/** The name of one of our own messages, or what the server or network said. */
type Problem = keyof Strings['guides']['err'] | ApiError;
type Problems = Record<string, Problem | undefined>;
const MAX_STEPS = 20;
const asText = (b: GuideBody) => JSON.stringify(b);
const isDirty = (s: { f: GuideForm; base: string }) => asText(toBody(s.f).body) !== s.base;

const withPictures = (f: GuideForm | undefined, still: boolean) => (f && !still ? withoutPictures(f) : f);

export function GuideEditor({ start, startId, slotId, seen, serviceName, editor, lists, listsFailed, reloadLists, changed }: {
  start: GuideBody; startId: number | null; seen?: string; /** Where unsaved text is kept: a deleted guide still has its number here, but no startId. */ slotId: number | 'new'; serviceName: string | null; editor: string;
  lists: GuideLists | null; listsFailed: boolean; reloadLists: () => Promise<void>; changed: () => Promise<void>;
}) {
  const { t, label, toast, errorText } = useApp();
  const { user } = useStaff();
  const nav = useNavigate();
  const { pathname } = useLocation();
  // `base` is what the server has, to know what is unsaved. `now` is the same state for code that waited.
  const orphan = startId === null && slotId !== 'new';
  const [s, setS] = useState(() => ({ id: startId, slot: slotId, f: withPictures(keptForm(slotOf(user.id, slotId)), !orphan) ?? toForm(start, seen), base: asText(toBody(toForm(start)).body) }));
  const now = useRef(s);
  const [english, setEnglish] = useState(() => Boolean(s.f.title.en || s.f.steps.some(x => x.text.en)));
  const [errors, setErrors] = useState<Problems>({});
  const [failed, setFailed] = useState<Problem | null>(orphan ? 'gone' : null);
  const [busy, setBusy] = useState<'' | 'save' | 'delete' | number>('');
  const working = useRef(false);
  const [removed, setRemoved] = useState<{ step: Step; at: number } | null>(null);
  const [asking, setAsking] = useState<'delete' | 'discard' | null>(null);
  const [said, setSaid] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const focus = useRef<string[]>([]);
  const jump = useRef(false);
  const scroll = useRef<number | null>(null);
  const alive = useRef(true);
  const { f, id } = s;
  const dirty = isDirty(s);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { for (const x of focus.current.splice(0)) { const el = document.getElementById(x) as HTMLButtonElement | null; if (el && !el.disabled) { el.focus(); break; } } });
  useEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    const el = form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    el?.scrollIntoView({ block: 'center' });
    if (el?.matches('[aria-invalid]')) el.focus({ preventScroll: true });
  }, [errors, failed]);
  // The staff layout goes to the top for every new address, but here the page stays the same.
  useEffect(() => { const y = scroll.current; scroll.current = null; if (y !== null) requestAnimationFrame(() => window.scrollTo(0, y)); }, [pathname]);

  function update(p: Partial<typeof s>) {
    const before = now.current, slot = slotOf(user.id, before.slot);
    now.current = { ...before, ...p };
    setS(now.current);
    // An answer can come after someone left. If they came back and typed on, that newer form is not ours to change.
    if (!alive.current && keptForm(slot) !== before.f) return;
    if (now.current.slot !== before.slot) keepForm(slot, null);
    keepForm(slotOf(user.id, now.current.slot), isDirty(now.current) ? now.current.f : null);
  }
  const edit = (p: Partial<GuideForm>, clears?: string) => { update({ f: { ...now.current.f, ...p } }); if (clears) setErrors(x => ({ ...x, [clears]: undefined })); };
  const editStep = (key: number, p: Partial<Step>, clears?: string) => edit({ steps: now.current.f.steps.map(x => (x.key === key ? { ...x, ...p } : x)) }, clears);
  function goTo(to: number) { scroll.current = window.scrollY; nav(`/staff/guides/${to}`, { replace: true, state: { editor } }); }
  const say = (p?: Problem | null) => (!p ? undefined : typeof p === 'string' ? t.guides.err[p] : errorText(p));

  /** The first save of a new guide: from here on it has a number, and what was typed meanwhile stays unsaved. */
  function adopt(g: { id: number; updatedAt: string }, sent: GuideBody) {
    const newId = g.id;
    update({ id: newId, slot: newId, base: asText(sent), f: { ...now.current.f, seen: g.updatedAt } });
    if (alive.current) goTo(newId);
  }
  /** The guide was deleted meanwhile. The text stays here, and saving it makes a new guide; its pictures are gone. */
  function lost() {
    update({ id: null, base: asText(toBody(toForm(emptyGuide)).body), f: withoutPictures(now.current.f) });
    setRemoved(r => r && { ...r, step: { ...r.step, pictureId: null } });
    jump.current = true; setFailed('gone');
    void changed();
  }
  /** Somebody else saved it meanwhile. Saving again replaces their version, and discarding shows it. */
  async function overtaken(id: number) {
    const g = await api.staffGuide(id);
    update({ base: asText(toBody(toForm(g)).body), f: { ...now.current.f, seen: g.updatedAt } });
    jump.current = true; setFailed('changed'); void changed();
  }
  const isLost = (e: unknown) => now.current.id !== null && e instanceof ApiError && e.code === 'not_found';
  const asProblem = (e: unknown): Problem => (e instanceof ApiError ? (e.code === 'too_many' ? 'tooMany' : e) : new ApiError(0, 'other', ''));

  /** Puts the server's field errors next to the fields. False when none of them has a place. */
  function showFields(e: unknown, keys: number[]) {
    if (!(e instanceof ApiError) || e.code !== 'invalid') return false;
    const out: Problems = {};
    for (const name of Object.keys(e.fields)) {
      const m = /^steps\.(\d+)\.(.+)$/.exec(name), key = m ? keys[Number(m[1])] : undefined;
      if (m && key !== undefined) { if (m[2] === 'pictureId') out[`${key}.picture`] = 'picture'; else out[`${key}.${m[2] === 'text.en' ? 'en' : 'text'}`] = 'invalid'; }
      else if (name === 'title.en') out.titleEn = 'invalid';
      else if (name.startsWith('title')) out.title = 'invalid';
      else if (name === 'serviceId') out.service = 'service';
      else if (name === 'category') out.category = 'category';
      else if (name.startsWith('steps')) out.steps = 'invalid';
    }
    if (!Object.keys(out).length) return false;
    if (out.service || out.category) void reloadLists();
    if (Object.keys(out).some(k => k === 'titleEn' || k.endsWith('.en'))) setEnglish(true);
    jump.current = true; setErrors(out);
    return true;
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (working.current) return;
    const { body, keys } = toBody(now.current.f);
    const wrong: Problems = {};
    if (!body.title.id) wrong.title = 'title';
    body.steps.forEach((x, i) => { if (!x.text.id) wrong[`${keys[i]}.text`] = 'text'; });
    if (body.isPublic && !body.steps.length) wrong.steps = 'steps';
    setFailed(null); setErrors(wrong);
    if (Object.keys(wrong).length) { jump.current = true; return; }
    working.current = true; setBusy('save');
    const undo = removed;
    try {
      const old = now.current.id;
      const g = old ? await api.saveGuide(old, { ...body, seen: now.current.f.seen }) : await api.addGuide(body);
      if (old) update({ base: asText(body), f: { ...now.current.f, seen: g.updatedAt } }); else adopt(g, body);
      setRemoved(r => (r === undo ? null : r)); // its picture is gone from the server now
      toast(t.common.saved); void changed();
    } catch (err) {
      if (isLost(err)) lost();
      else if (err instanceof ApiError && err.code === 'changed' && now.current.id) await overtaken(now.current.id).catch(e => { if (isLost(e)) lost(); else { jump.current = true; setFailed(asProblem(e)); } });
      else { if (!showFields(err, keys)) jump.current = true; setFailed(asProblem(err)); }
    } finally { working.current = false; setBusy(''); }
  }

  async function addPicture(key: number, file: File) {
    if (working.current) return;
    working.current = true; setBusy(key); setFailed(null);
    const name = `${key}.picture`;
    setErrors(x => ({ ...x, [name]: undefined }));
    try {
      const blob = await preparePicture(file);
      if (!blob) return setErrors(x => ({ ...x, [name]: 'badPicture' }));
      if (!now.current.id) {
        // Pictures belong to a saved guide. What is not ready to be saved simply stays in the form.
        const { body, keys } = toBody(now.current.f);
        const ready = body.steps.map((x, i) => ({ x, key: keys[i]! })).filter(y => y.x.text.id);
        const draft: GuideBody = { ...body, title: { ...body.title, id: body.title.id || t.guides.untitled }, isPublic: false, steps: ready.map(y => y.x) };
        try { adopt(await api.addGuide(draft), draft); } catch (e) { if (showFields(e, ready.map(y => y.key))) return; throw e; }
        toast(t.guides.draftFirst); void changed();
      }
      if (!alive.current) return;
      const pictureId = await api.addGuidePicture(now.current.id!, blob);
      if (!alive.current) return;
      editStep(key, { pictureId });
      setSaid(t.guides.pictureAdded);
    } catch (e) {
      if (isLost(e)) lost(); else setErrors(x => ({ ...x, [name]: asProblem(e) }));
    } finally { working.current = false; setBusy(''); }
  }

  function addStep() {
    const step = newStep();
    focus.current = [stepId(step.key, 'text')];
    edit({ steps: [...f.steps, step] }, 'steps');
  }
  function move(i: number, by: -1 | 1) {
    const steps = [...f.steps], step = steps[i]!;
    steps[i] = steps[i + by]!; steps[i + by] = step;
    // Moving takes the focus away. At the top or bottom its button is off, so the other one gets it.
    focus.current = by < 0 ? [stepId(step.key, 'up'), stepId(step.key, 'down')] : [stepId(step.key, 'down'), stepId(step.key, 'up')];
    edit({ steps }); setSaid(t.guides.moved(i + by + 1));
  }
  function remove(i: number) {
    const step = f.steps[i]!, blank = isBlank(step);
    if (!blank) setRemoved({ step, at: i });
    focus.current = [blank ? 'add-step' : 'undo-step'];
    edit({ steps: f.steps.filter(x => x !== step) });
  }
  function putBack() {
    if (!removed) return;
    const steps = [...f.steps]; steps.splice(removed.at, 0, removed.step);
    focus.current = [stepId(removed.step.key, 'text')];
    setRemoved(null); edit({ steps });
  }
  function discard() {
    setAsking(null); setErrors({}); setFailed(null); setRemoved(null);
    update({ f: toForm(JSON.parse(now.current.base) as GuideBody, now.current.f.seen) });
  }
  async function destroy() {
    const old = now.current.id;
    if (working.current || !old) return;
    working.current = true; setBusy('delete');
    try {
      await api.deleteGuide(old).catch(e => { if (!isLost(e)) throw e; });
      keepForm(slotOf(user.id, old), null);
      toast(t.guides.deleted);
      await changed(); // first, or the list would open the deleted guide again
      if (alive.current) nav('/staff/guides', { replace: true });
    } catch (e) { toast(errorText(e), true); setAsking(null); } finally { working.current = false; setBusy(''); }
  }

  const services = lists?.services ?? [], categories = lists?.categories ?? [];
  const chosen = services.find(x => x.id === f.serviceId);
  const saved = JSON.parse(s.base) as GuideBody;
  const visible = saved.isPublic && services.find(x => x.id === saved.serviceId)?.isPublic !== false;
  const full = f.steps.length >= MAX_STEPS;
  return (
    <>
      <form ref={form} onSubmit={save} noValidate className={`${cardClass} flex flex-col gap-6`}>
        <h2 className="text-[22px] lg:sr-only">{id ? t.guides.edit : t.guides.add}</h2>
        <Field label={t.guides.name} error={say(errors.title)}>{p => <input {...p} maxLength={90} autoComplete="off" value={f.title.id} onChange={e => edit({ title: { ...f.title, id: e.target.value } }, 'title')} className={inputClass} />}</Field>
        {english && <Field label={t.guides.nameEn} hint={t.guides.enHint} error={say(errors.titleEn)}>{p => <input {...p} maxLength={90} autoComplete="off" value={f.title.en} onChange={e => edit({ title: { ...f.title, en: e.target.value } }, 'titleEn')} className={inputClass} />}</Field>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.guides.service} error={say(errors.service)}>{p => (
            <select {...p} value={f.serviceId ?? ''} onChange={e => edit({ serviceId: Number(e.target.value) || null }, 'service')} className={inputClass}>
              <option value="">{t.guides.allServices}</option>
              {f.serviceId && !chosen && <option value={f.serviceId}>{f.serviceId === start.serviceId && serviceName ? serviceName : lists ? `#${f.serviceId}` : t.common.loading}</option>}
              {services.map(x => <option key={x.id} value={x.id}>{x.isPublic ? x.name : t.guides.hidden(x.name)}</option>)}
            </select>)}</Field>
          <Field label={t.guides.category} error={say(errors.category)}>{p => (
            <select {...p} value={f.category ?? ''} onChange={e => edit({ category: e.target.value || null }, 'category')} className={inputClass}>
              <option value="">{t.guides.anyProblem}</option>
              {f.category && !categories.some(c => c.id === f.category) && <option value={f.category}>{f.category}</option>}
              {categories.map(c => <option key={c.id} value={c.id}>{label(c)}</option>)}
            </select>)}</Field>
          {!lists && listsFailed && <p role="status" className="sm:col-span-2">{t.guides.listsFailed} <button type="button" onClick={() => void reloadLists()} className="min-h-11 font-semibold text-accent underline">{t.common.retry}</button></p>}
        </div>
        <button type="button" aria-expanded={english} onClick={() => setEnglish(!english)} className="min-h-11 self-start text-left font-semibold text-accent underline">{english ? t.guides.hideEn : t.guides.showEn}</button>

        <div role="group" aria-labelledby="g-steps">
          <h3 id="g-steps" className="mb-3 text-[17px]">{t.guides.steps}</h3>
          <ol role="list" className="flex flex-col gap-5">{f.steps.map((x, i) => (
            <GuideStep key={x.key} step={x} n={i + 1} last={i === f.steps.length - 1} english={english} guideId={id} busy={busy !== ''} uploading={busy === x.key}
              errors={{ text: say(errors[`${x.key}.text`]), en: say(errors[`${x.key}.en`]), picture: say(errors[`${x.key}.picture`]) }}
              onText={text => editStep(x.key, { text }, text.id !== x.text.id ? `${x.key}.text` : `${x.key}.en`)}
              onMove={by => move(i, by)} onRemove={() => remove(i)} onPicture={file => void addPicture(x.key, file)} onNoPicture={() => editStep(x.key, { pictureId: null }, `${x.key}.picture`)} />
          ))}</ol>
          <p role="status" className="sr-only">{said}</p>
          {removed && <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-soft px-4 py-1.5"><span role="status">{t.guides.removed}</span><button type="button" id="undo-step" disabled={full} onClick={putBack} className="min-h-11 font-semibold text-accent underline">{t.guides.undo}</button></div>}
          <div className="mt-4"><Button id="add-step" kind="soft" disabled={full} onClick={addStep}>{t.guides.addStep}</Button></div>
          <Hint hint={full ? t.guides.full : undefined} error={say(errors.steps)} />
        </div>

        <div><Check label={t.guides.show} checked={f.isPublic} onChange={isPublic => edit({ isPublic }, 'steps')} />
          <Hint hint={!f.isPublic ? t.guides.draftHint : chosen && !chosen.isPublic ? t.guides.hiddenHint : undefined} /></div>
        <div>
          <Hint error={say(failed)} />
          <div className={`flex flex-wrap items-center gap-3 ${failed ? 'mt-4' : ''}`}>
            <button type="submit" disabled={busy !== ''} className={btn()}>{busy === 'save' ? t.guides.saving : t.guides.save}</button>
            {id && visible && <a href={`/guides/${id}`} target="_blank" rel="noreferrer" className={btn('soft')}>{t.guides.see}</a>}
            {dirty && <button type="button" disabled={busy !== ''} onClick={() => setAsking('discard')} className="min-h-11 px-3 text-[15px] font-semibold text-muted hover:text-ink">{t.guides.discard}</button>}
          </div>
          <p role="status" className="mt-2 text-[15px] text-muted">{dirty ? t.guides.unsaved : ''}</p>
        </div>
      </form>
      {id && <button type="button" disabled={busy !== ''} onClick={() => setAsking('delete')} className="mt-3 inline-flex min-h-11 items-center gap-2 px-3 text-[15px] text-muted hover:text-ink"><Trash2 aria-hidden className="size-4" />{t.guides.delete}</button>}
      {asking === 'delete' && <Confirm text={t.guides.sureDelete} action={t.guides.delete} onYes={() => void destroy()} onClose={() => setAsking(null)} />}
      {asking === 'discard' && <Confirm text={t.guides.sureDiscard} action={t.guides.discard} onYes={discard} onClose={() => setAsking(null)} />}
    </>
  );
}
