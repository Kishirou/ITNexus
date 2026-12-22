import type { Pulse } from '../lib/api';

const LINE = 'M0 32h62l7-10 8 10h12l9-26 13 44 9-26 6 8h74';

/** Calm purple when all is well, quick and orange when a service is down, flat and grey when nobody knows. */
export function Heartbeat({ state }: { state: Pulse['state'] | null }) {
  const flat = state === 'unknown' || state === null;
  const color = state === 'problem' ? '#ffab55' : flat ? '#a49eb3' : 'color-mix(in srgb, var(--brand-light) 45%, white)';
  const d = flat ? 'M0 32h200' : LINE;
  return (
    <svg data-state={state ?? 'loading'} viewBox="0 0 200 56" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="block h-14 w-full" style={{ ['--beat' as string]: state === 'problem' ? '1.6s' : '4.5s' }}>
      <path d={d} stroke={color} strokeWidth="1.6" opacity={flat ? 0.7 : 0.35} />
      {!flat && <><path className="pulse-run" pathLength={100} d={d} stroke={color} strokeWidth="7" opacity="0.28" /><path className="pulse-run" pathLength={100} d={d} stroke={color} strokeWidth="2.2" /></>}
    </svg>
  );
}
