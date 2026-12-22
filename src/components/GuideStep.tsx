import { ChevronDown, ChevronUp, ImagePlus, Trash2, X } from 'lucide-react';
import type { Label } from '../lib/api';
import { useApp } from '../lib/app';
import type { Step } from '../lib/guideForm';
import { Hint, btn, inputClass } from './ui';

export const stepId = (key: number, part: 'text' | 'up' | 'down') => `step-${key}-${part}`;
const round = 'flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-soft disabled:opacity-25';

/** One step in the guide editor: its text, its picture, and the buttons to move or remove it. */
export function GuideStep({ step: s, n, last, english, guideId, busy, uploading, errors, onText, onMove, onRemove, onPicture, onNoPicture }: {
  step: Step; n: number; last: boolean; english: boolean; guideId: number | null; busy: boolean; uploading: boolean;
  errors: { text?: string; en?: string; picture?: string };
  onText: (l: Label) => void; onMove: (by: -1 | 1) => void; onRemove: () => void; onPicture: (f: File) => void; onNoPicture: () => void;
}) {
  const { t } = useApp();
  const id = stepId(s.key, 'text');
  const area = (lang: 'id' | 'en', name: string, error?: string) => {
    const own = lang === 'id' ? id : `${id}-en`;
    return (
      <div>
        <label htmlFor={own} className={lang === 'id' ? 'sr-only' : 'mb-1.5 block text-[15px] font-semibold'}>{name}</label>
        <textarea id={own} rows={2} maxLength={1000} value={s.text[lang]} onChange={e => onText({ ...s.text, [lang]: e.target.value })} aria-invalid={error ? true : undefined} aria-describedby={error ? `${own}-d` : undefined} className={`${inputClass} field-sizing-content py-3`} />
        <Hint id={`${own}-d`} error={error} />
      </div>
    );
  };
  const src = s.pictureId && guideId ? `/api/staff/guides/${guideId}/pictures/${s.pictureId}` : null;
  return (
    <li className="flex gap-3">
      <span aria-hidden className="mt-[7px] flex size-9 shrink-0 items-center justify-center rounded-full bg-brand font-bold text-white">{n}</span>
      <div className="flex min-w-0 grow flex-col gap-2.5">
        {area('id', t.guides.step(n), errors.text)}
        {english && area('en', t.guides.stepEn(n), errors.en)}
        {src && (
          <div className="relative h-32 w-48 max-w-full overflow-hidden rounded-[14px] bg-soft">
            <a href={src} target="_blank" rel="noreferrer" className="block size-full"><img src={src} alt={t.guides.pictureOf(n)} className="size-full object-cover" /></a>
            <button type="button" disabled={uploading} aria-label={t.guides.removePicture(n)} onClick={onNoPicture} className="absolute right-0 top-0 flex size-11 items-center justify-center"><span className="flex size-7 items-center justify-center rounded-full bg-black/70 text-white"><X aria-hidden className="size-4" /></span></button>
          </div>
        )}
        <Hint error={errors.picture} />
        <div className="flex flex-wrap items-center gap-1">
          <label className={btn('soft', `mr-1 px-4! text-[15px]! focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent ${busy ? 'opacity-60' : 'cursor-pointer'}`)}>
            <ImagePlus aria-hidden className="size-4.5" />{uploading ? t.guides.uploading : src ? t.guides.changePicture : t.guides.addPicture}
            <input type="file" accept="image/png,image/jpeg" disabled={busy} aria-label={src ? t.guides.changePictureOf(n) : t.guides.addPictureTo(n)} className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPicture(f); }} />
          </label>
          <button type="button" id={stepId(s.key, 'up')} disabled={n === 1} aria-label={t.guides.up(n)} onClick={() => onMove(-1)} className={round}><ChevronUp aria-hidden className="size-5" /></button>
          <button type="button" id={stepId(s.key, 'down')} disabled={last} aria-label={t.guides.down(n)} onClick={() => onMove(1)} className={round}><ChevronDown aria-hidden className="size-5" /></button>
          <button type="button" disabled={uploading} aria-label={t.guides.removeStep(n)} onClick={onRemove} className={round}><Trash2 aria-hidden className="size-4.5" /></button>
        </div>
      </div>
    </li>
  );
}
