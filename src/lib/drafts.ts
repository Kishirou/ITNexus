import { useRef, useState } from 'react';

/**
 * Unsaved text, kept while the site is open. The router cannot hold someone back, and a login that ran out
 * leaves the page too; this way the text is still there when they return. Closing the tab asks first.
 */
const kept = new Map<string, unknown>();
const stop = (e: BeforeUnloadEvent) => e.preventDefault();
export const draftOf = <T,>(slot: string) => kept.get(slot) as T | undefined;
export const draftSlots = () => [...kept.keys()];
export function keepDraft(slot: string, v: unknown) {
  if (v) kept.set(slot, v); else kept.delete(slot);
  if (kept.size) window.addEventListener('beforeunload', stop); else window.removeEventListener('beforeunload', stop);
}

/** The fields of a form, with what was typed before when it was left unsaved. `start` counts as nothing typed. */
export function useDraft<T extends object>(slot: string, start: T) {
  const [first] = useState(start);
  const [v, setV] = useState<T>(() => draftOf<T>(slot) ?? start);
  const now = useRef(v); // for code that waited for an answer while someone typed on
  const put = (n: T) => { now.current = n; setV(n); };
  // Never touches something newer, typed after coming back to this page.
  const drop = () => { if (draftOf(slot) === v) keepDraft(slot, null); };
  const same = (x: T) => JSON.stringify(x) === JSON.stringify(first);
  return {
    v, dirty: !same(v),
    set: (p: Partial<T>) => { const n = { ...now.current, ...p }; put(n); keepDraft(slot, same(n) ? null : n); },
    /** Forgets it after sending. */
    sent: drop,
    /** Back to how the form started. */
    reset: () => { drop(); put(first); },
  };
}
