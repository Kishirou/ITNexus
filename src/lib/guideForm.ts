import type { GuideBody, Label } from './api';
import { draftOf, draftSlots, keepDraft } from './drafts';

/** What the editor works on: the same as GuideBody, with a key per step that stays the same when steps move. */
export interface Step { key: number; text: Label; pictureId: number | null }
export interface GuideForm extends Omit<GuideBody, 'steps'> { steps: Step[]; /** The updatedAt of the version this was edited from. */ seen?: string }

export const emptyGuide: GuideBody = { title: { id: '', en: '' }, serviceId: null, category: null, isPublic: false, steps: [] };
let seq = 0;
export const newStep = (): Step => ({ key: ++seq, text: { id: '', en: '' }, pictureId: null });
export const toForm = (g: GuideBody, seen?: string): GuideForm => ({ seen,
  title: { ...g.title }, serviceId: g.serviceId, category: g.category, isPublic: g.isPublic,
  steps: g.steps.length ? g.steps.map(s => ({ key: ++seq, text: { ...s.text }, pictureId: s.pictureId })) : [newStep()],
});
const trim = (l: Label): Label => ({ id: l.id.trim(), en: (l.en ?? '').trim() });
export const isBlank = (s: Step) => !s.text.id.trim() && !s.text.en.trim() && !s.pictureId;

/** What is sent. Steps with nothing in them are left out, so `keys` says which step each one came from. */
export function toBody(f: GuideForm): { body: GuideBody; keys: number[] } {
  const steps = f.steps.filter(s => !isBlank(s));
  return {
    body: { title: trim(f.title), serviceId: f.serviceId, category: f.category, isPublic: f.isPublic, steps: steps.map(s => ({ text: trim(s.text), pictureId: s.pictureId })) },
    keys: steps.map(s => s.key),
  };
}

/** Which unsaved text belongs to which guide. */
export const slotOf = (user: number, id: number | 'new') => `${user}:guide:${id}`;
export const keptForm = (slot: string) => draftOf<GuideForm>(slot);
export const keepForm = (slot: string, f: GuideForm | null) => keepDraft(slot, f);
/** The guides this person has unsaved text for. */
export const keptGuides = (user: number) => draftSlots().filter(s => s.startsWith(`${user}:guide:`)).map(s => Number(s.split(':')[2])).filter(Boolean);
/** The pictures of a deleted guide are gone. */
export const withoutPictures = (f: GuideForm): GuideForm => ({ ...f, seen: undefined, steps: f.steps.map(x => ({ ...x, pictureId: null })) });
