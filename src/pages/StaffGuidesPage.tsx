import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { GuideEditor, type GuideLists } from '../components/GuideEditor';
import { useStaff } from '../components/StaffLayout';
import { Pill, Wait, btn } from '../components/ui';
import { ApiError, api, type StaffGuide } from '../lib/api';
import { useApp, useLive } from '../lib/app';
import { emptyGuide, keptForm, keptGuides, slotOf } from '../lib/guideForm';

const loadLists = async (): Promise<GuideLists> => {
  const [services, status] = await Promise.all([api.services(), api.status()]);
  return { services: services.items, categories: status.categories };
};

export function StaffGuidesPage() {
  const { t, label } = useApp();
  const { user } = useStaff();
  const param = useParams().id;
  const id = param === 'new' ? 'new' : Number(param) || null;
  const nav = useNavigate();
  const place = useLocation();
  const { data, error, reload } = useLive(api.staffGuides, [], 60e3);
  const lists = useLive(loadLists, []);
  // A new guide keeps its editor when it gets its number: the editor hands its key on with the new address.
  const editor = (place.state as { editor?: string } | null)?.editor ?? (id === 'new' ? place.key : String(id));
  const same = (x: number | 'new') => (x === id ? { editor } : undefined);
  const firstId = data?.[0]?.id;
  useEffect(() => { if (!id && firstId && matchMedia('(min-width: 1024px)').matches) nav(`/staff/guides/${firstId}`, { replace: true }); }, [id, firstId, nav]);

  const unsaved = (x: number | 'new') => x !== id && Boolean(keptForm(slotOf(user.id, x)));
  const row = (x: number | 'new') => `block rounded-2xl px-[18px] py-3.5 text-ink no-underline ${x === id ? 'glow-brand bg-card ring-2 ring-brand dark:ring-brand-light' : 'hover:bg-card'}`;
  // Text for a guide that somebody else deleted: it is not in the list any more, but the text is still here.
  const orphans = data ? keptGuides(user.id).filter(x => !data.some(g => g.id === x)) : [];
  const showNew = id === 'new' || unsaved('new');
  return (
    <div>
      <div className={`mb-6 flex-wrap items-center justify-between gap-3 ${id ? 'hidden lg:flex' : 'flex'}`}>
        <h1 className="text-[34px]">{t.guides.nav}</h1>
        <Link to="/staff/guides/new" state={same('new')} className={btn('gold')}>{t.guides.add}</Link>
      </div>
      <div className="items-start gap-6 lg:flex">
        <section aria-label={t.guides.all} className={`min-w-0 lg:block lg:w-[330px] lg:shrink-0 ${id ? 'hidden' : ''}`}>
          {!data ? <Wait error={error} retry={reload} /> : !data.length && !showNew && !orphans.length ? <p className="px-2 py-6 text-muted">{t.guides.noneStaff}</p> : (
            <ul className="flex flex-col gap-1.5">
              {showNew && <li><Link to="/staff/guides/new" state={same('new')} aria-current={id === 'new' ? 'true' : undefined} className={row('new')}><span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="font-semibold">{t.guides.add}</span>{unsaved('new') && <Pill tone="new">{t.guides.unsavedMark}</Pill>}</span></Link></li>}
              {orphans.map(x => <li key={`o${x}`}><Link to={`/staff/guides/${x}`} state={same(x)} aria-current={x === id ? 'true' : undefined} className={row(x)}><span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{keptForm(slotOf(user.id, x))?.title.id || t.guides.untitled}</span><Pill tone="new">{t.guides.unsavedMark}</Pill></span></Link></li>)}
              {data.map(g => (
                <li key={g.id}>
                  <Link to={`/staff/guides/${g.id}`} state={same(g.id)} aria-current={g.id === id ? 'true' : undefined} className={row(g.id)}>
                    <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{label(g.title)}</span>
                    <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="min-w-0 text-[15px] text-muted">{g.service ?? t.guides.allServices}{g.helped > 0 && `, ${t.guides.helped(g.helped)}`}</span>
                      <span className="flex flex-wrap gap-1.5">{unsaved(g.id) && <Pill tone="new">{t.guides.unsavedMark}</Pill>}<Pill tone={g.isPublic ? 'ok' : 'off'}>{g.isPublic ? t.guides.public : t.guides.draft}</Pill></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className={`min-w-0 grow ${id ? '' : 'hidden lg:block'}`}>
          {id ? <>
            <Link to="/staff/guides" className="mb-3 inline-flex min-h-11 items-center gap-2 font-semibold text-accent no-underline lg:hidden"><ArrowLeft aria-hidden className="size-4.5" />{t.guides.all}</Link>
            <Detail key={editor} id={id} editor={editor} lists={lists.data} listsFailed={Boolean(lists.error)} reloadLists={lists.reload} changed={reload} />
          </> : <p className="rounded-3xl border-2 border-dashed border-line p-10 text-center text-muted">{data && !data.length ? t.guides.noneStaff : t.guides.pick}</p>}
        </div>
      </div>
    </div>
  );
}

/** Loads the guide once. After that the editor owns it, also when a new guide gets its number. */
function Detail({ id, ...rest }: { id: number | 'new'; editor: string; lists: GuideLists | null; listsFailed: boolean; reloadLists: () => Promise<void>; changed: () => Promise<void> }) {
  const { t } = useApp();
  const { user } = useStaff();
  const [first] = useState(id);
  const { data, error, reload } = useLive<StaffGuide | null>(() => (first === 'new' ? Promise.resolve(null) : api.staffGuide(first)), []);
  const gone = error instanceof ApiError && error.status === 404;
  // Stays true once the editor is open: saving the text takes it out of the unsaved ones.
  const rescue = useRef(false);
  if (gone && first !== 'new' && keptForm(slotOf(user.id, first))) rescue.current = true;
  if (first !== 'new' && !data && !rescue.current) return gone ? <p className="p-8 text-center text-muted">{t.guides.gone}</p> : <Wait error={error} retry={reload} />;
  return <GuideEditor start={data ?? emptyGuide} startId={data?.id ?? null} slotId={data?.id ?? first} seen={data?.updatedAt} serviceName={data?.service ?? null} {...rest} />;
}
