import { store } from './app';

let kept = '';
/** A random number for this browser, so one person counts once. getRandomValues also works on plain http. */
export function visitorId(): string {
  const saved = kept || store.get('visitor') || '';
  if (/^[0-9a-f]{32}$/.test(saved)) return (kept = saved);
  kept = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  store.set('visitor', kept);
  return kept;
}
