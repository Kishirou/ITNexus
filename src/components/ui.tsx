import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { ServiceState } from '../lib/api';
import { useApp } from '../lib/app';

export const cardClass = 'rounded-3xl bg-card p-6 sm:px-8 sm:py-7';
export const inputClass = 'block w-full min-w-0 rounded-[14px] border border-edge bg-field px-4 min-h-[50px] font-medium text-ink disabled:opacity-60';
const kinds = {
  main: 'bg-brand text-white glow-brand hover:bg-brand-deep',
  gold: 'bg-gold text-gold-ink glow-gold hover:brightness-105',
  soft: 'bg-soft text-ink hover:brightness-95 dark:hover:brightness-125',
  danger: 'bg-bad text-bad-ink hover:brightness-95',
};
export const btn = (kind: keyof typeof kinds = 'main', extra = '') =>
  `inline-flex items-center justify-center gap-2 rounded-[14px] min-h-[46px] px-5 text-base font-semibold no-underline transition disabled:opacity-60 ${kinds[kind]} ${extra}`;

export function Button({ kind = 'main', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof kinds }) {
  return <button type="button" {...p} className={btn(kind, className)} />;
}
export function Chip({ on, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { on: boolean }) {
  return <button type="button" aria-pressed={on} {...p} className={`min-h-[46px] rounded-full px-5 text-base font-semibold transition ${on ? 'bg-brand text-white glow-brand' : 'bg-soft text-ink hover:brightness-95 dark:hover:brightness-125'}`} />;
}

const tones = { ok: 'bg-ok text-ok-ink', bad: 'bg-bad text-bad-ink', maint: 'bg-maint text-maint-ink', off: 'bg-off text-off-ink', new: 'bg-soft text-ink' };
export function Pill({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-3.5 py-1 text-[15px] font-semibold leading-snug ${tones[tone]}`}>{children}</span>;
}
export function StatePill({ state }: { state: ServiceState }) {
  const { t } = useApp();
  return <Pill tone={({ working: 'ok', problem: 'bad', maintenance: 'maint', unknown: 'off' } as const)[state]}>{t.state[state]}</Pill>;
}

export function Field({ label, hint, error, children }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-semibold">{label}</label>
      {children({ id, 'aria-describedby': error || hint ? `${id}-d` : undefined, 'aria-invalid': error ? true : undefined })}
      <Hint id={`${id}-d`} hint={hint} error={error} />
    </div>
  );
}
export function Hint({ id, hint, error }: { id?: string; hint?: ReactNode; error?: string | null }) {
  if (error) return <p id={id} role="alert" className="mt-2 inline-block rounded-lg bg-bad px-3 py-1 text-[15px] font-semibold text-bad-ink">{error}</p>;
  return hint ? <p id={id} className="mt-1.5 text-[15px] text-muted">{hint}</p> : null;
}
export function Check({ label, ...p }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" checked={p.checked} onChange={e => p.onChange(e.target.checked)} className="size-5 shrink-0" style={{ accentColor: 'var(--brand)' }} />
      <span>{label}</span>
    </label>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useApp();
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} className="m-auto max-h-[92dvh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl bg-card p-6 text-ink sm:p-8">
      <div className="mb-5 flex items-start justify-between gap-4">
        <h2 className="text-2xl">{title}</h2>
        <button type="button" onClick={onClose} aria-label={t.common.close} className="-m-2 flex size-11 items-center justify-center rounded-full hover:bg-soft"><X aria-hidden className="size-5" /></button>
      </div>
      {children}
    </dialog>
  );
}
export function Confirm({ text, action, onYes, onClose }: { text: string; action: string; onYes: () => void; onClose: () => void }) {
  const { t } = useApp();
  return <Modal title={action} onClose={onClose}><p>{text}</p><div className="mt-6 flex flex-wrap gap-3"><Button kind="danger" onClick={onYes}>{action}</Button><Button kind="soft" onClick={onClose}>{t.common.cancel}</Button></div></Modal>;
}

/** Loading and error for a whole page or card. */
export function Wait({ error, retry }: { error?: unknown; retry?: () => void }) {
  const { t, errorText } = useApp();
  if (!error) return <p role="status" className="py-10 text-center text-muted">{t.common.loading}</p>;
  return <div role="alert" className="rounded-3xl bg-alert p-6 text-alert-ink"><p className="font-semibold">{errorText(error)}</p>{retry && <Button kind="soft" className="mt-4" onClick={retry}>{t.common.retry}</Button>}</div>;
}

export function Logo({ size = 40 }: { size?: number }) {
  const { site } = useApp();
  if (site.logoUrl) return <img src={site.logoUrl} alt="" style={{ height: size, maxWidth: size * 2.2 }} className="shrink-0 rounded-lg bg-white object-contain p-1" />;
  return (
    <span aria-hidden className="glow-gold flex shrink-0 items-center justify-center rounded-[32%] bg-gold" style={{ width: size, height: size }}>
      <svg width={size * 0.65} height={size * 0.52} viewBox="0 0 30 24" fill="none" stroke="#33260a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2 13h6l3-8 6 15 4-11 2 4h5" /></svg>
    </span>
  );
}
