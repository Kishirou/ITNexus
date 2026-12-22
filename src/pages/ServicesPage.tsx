import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useStaff } from '../components/StaffLayout';
import { Button, Check, Confirm, Field, Modal, StatePill, Wait, btn, inputClass } from '../components/ui';
import { api, type Monitor, type ServiceList, type ServiceState, type StaffService } from '../lib/api';
import { useApp, useLive } from '../lib/app';

export function ServicesPage() {
  const { t, ago, toast, errorText } = useApp();
  const { user, refreshPulse } = useStaff();
  const admin = user.role === 'admin';
  const { data, error, reload, put } = useLive(api.services, [], 30e3);
  const [edit, setEdit] = useState<StaffService | 'new' | null>(null);
  const done = (d: ServiceList) => { put(d); refreshPulse(); };
  const items = data?.items ?? [];
  async function move(i: number, by: number) {
    const ids = items.map(s => s.id); [ids[i], ids[i + by]] = [ids[i + by]!, ids[i]!];
    try { done(await api.orderServices(ids)); } catch (e) { toast(errorText(e), true); void reload(); }
  }
  const k = data?.kuma;
  const th = 'px-3 py-3 text-left text-[15px] font-semibold text-muted';
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="text-[34px]">{t.nav.services}</h1>
          {k && <p className={k.error ? 'mt-1 inline-block rounded-lg bg-bad px-3 py-0.5 font-semibold text-bad-ink' : 'mt-1 text-muted'}>{!k.configured ? t.services.kumaOff : k.error ? t.services.kumaErr[k.error] ?? t.services.kumaErr.unreachable : k.lastOkAt ? t.services.kumaOk(ago(k.lastOkAt)) : t.services.kumaWait}</p>}</div>
        {admin && <Button kind="gold" onClick={() => setEdit('new')}>{t.services.add}</Button>}
      </div>
      {!data ? <Wait error={error} retry={reload} /> : !items.length ? <p className="rounded-3xl border-2 border-dashed border-line p-10 text-center text-muted">{t.services.none}</p> : <>
        <div className="overflow-x-auto rounded-3xl bg-card px-2 py-2 sm:px-4">
          <table className="w-full border-separate border-spacing-0 [&_tbody_tr:not(:last-child)>*]:border-b [&_tbody_tr>*]:border-line [&_thead_th]:border-b [&_thead_th]:border-line">
            <thead><tr><th scope="col" className={th}>{t.services.service}</th><th scope="col" className={th}>{t.services.status}</th><th scope="col" className={`${th} hidden md:table-cell`}>{t.services.by}</th><th scope="col" className={`${th} hidden xl:table-cell`}>{t.services.open}</th><th scope="col" className={`${th} hidden sm:table-cell`}>{t.services.public}</th><th scope="col"><span className="sr-only">{t.services.change}</span></th></tr></thead>
            <tbody>{items.map((s, i) => (
              <tr key={s.id}>
                <th scope="row" className="px-3 py-2.5 text-left font-semibold leading-snug"><span className="[overflow-wrap:anywhere]">{s.name}</span>{s.description && <span className="block text-[15px] font-normal text-muted">{s.description}</span>}</th>
                <td className="px-3 py-2.5"><StatePill state={s.state} /></td>
                <td className="hidden px-3 py-2.5 md:table-cell">{s.manualState ? t.services.hand : t.services.kuma}</td>
                <td className={`hidden px-3 py-2.5 xl:table-cell ${s.openReports ? 'font-bold' : ''}`}>{s.openReports}</td>
                <td className="hidden px-3 py-2.5 sm:table-cell">{s.isPublic ? t.services.yes : t.services.no}</td>
                <td className="px-3 py-2.5"><div className="flex items-center justify-end gap-1">
                  {admin && items.length > 1 && <span className="hidden sm:flex">
                    <button type="button" disabled={i === 0} aria-label={t.services.up(s.name)} onClick={() => void move(i, -1)} className="flex size-11 items-center justify-center rounded-full hover:bg-soft disabled:opacity-25"><ChevronUp aria-hidden className="size-5" /></button>
                    <button type="button" disabled={i === items.length - 1} aria-label={t.services.downMove(s.name)} onClick={() => void move(i, 1)} className="flex size-11 items-center justify-center rounded-full hover:bg-soft disabled:opacity-25"><ChevronDown aria-hidden className="size-5" /></button>
                  </span>}
                  <Button kind="soft" className="px-4! text-[15px]!" aria-label={`${t.services.change} ${s.name}`} onClick={() => setEdit(s)}>{t.services.change}</Button>
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="mt-5 max-w-prose px-1">{t.services.hiddenHint}</p>
      </>}
      {edit && <Editor service={edit === 'new' ? null : edit} admin={admin} kuma={Boolean(k?.configured)} onClose={() => setEdit(null)} onDone={d => { done(d); setEdit(null); }} />}
    </div>
  );
}

function Editor({ service: s, admin, kuma, onClose, onDone }: { service: StaffService | null; admin: boolean; kuma: boolean; onClose: () => void; onDone: (d: ServiceList) => void }) {
  const { t, toast, errorText } = useApp();
  const [name, setName] = useState(s?.name ?? '');
  const [desc, setDesc] = useState(s?.description ?? '');
  const [isPublic, setPublic] = useState(s?.isPublic ?? true);
  const [monitorId, setMonitor] = useState<number | null>(s?.monitorId ?? null);
  const [state, setState] = useState<ServiceState | 'auto'>(s ? s.manualState ?? 'auto' : 'working');
  const [monitors, setMonitors] = useState<Monitor[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  useEffect(() => { if (admin && kuma) api.monitors().then(setMonitors).catch(() => setMonitors([])); }, [admin, kuma]);

  function chooseMonitor(id: number | null) {
    setMonitor(id);
    setState(x => (id ? (monitorId ? x : 'auto') : x === 'auto' ? 'working' : x));
    if (id && !name.trim()) setName(monitors?.find(m => m.id === id)?.name.slice(0, 60) ?? '');
  }
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      let list: ServiceList | null = null, id = s?.id;
      const body = { name, description: desc.trim() || null, isPublic, monitorId };
      if (admin) { list = s ? await api.editService(s.id, body) : await api.addService(body); if (!s) id = list.items.reduce((a, b) => (b.id > a.id ? b : a)).id; }
      const want = state === 'auto' ? null : state;
      const now = list ? list.items.find(x => x.id === id)!.manualState : s!.manualState;
      if (want !== now) list = await api.setState(id!, want);
      if (list) onDone(list); else onClose();
    } catch (err) { toast(errorText(err), true); setBusy(false); }
  }
  if (asking && s) return <Confirm text={t.services.sureDelete(s.name)} action={t.services.delete} onClose={() => setAsking(false)} onYes={async () => { try { onDone(await api.deleteService(s.id)); } catch (e) { toast(errorText(e), true); } }} />;
  return (
    <Modal title={s ? s.name : t.services.add} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-5">
        {admin && <>
          {kuma && <Field label={t.services.monitor}>{p => (
            <select {...p} value={monitorId ?? ''} onChange={e => chooseMonitor(Number(e.target.value) || null)} className={inputClass}>
              <option value="">{t.services.noMonitor}</option>
              {monitorId && !monitors?.some(m => m.id === monitorId) && <option value={monitorId}>{monitors ? t.services.gone(monitorId) : t.common.loading}</option>}
              {monitors?.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>)}</Field>}
          <Field label={t.services.name}>{p => <input {...p} required maxLength={60} value={name} onChange={e => setName(e.target.value)} className={inputClass} />}</Field>
          <Field label={<>{t.services.desc} <span className="font-normal text-muted">{t.common.optional}</span></>}>{p => <input {...p} maxLength={120} value={desc} onChange={e => setDesc(e.target.value)} className={inputClass} />}</Field>
        </>}
        <Field label={t.services.now} hint={monitorId ? t.services.manualHint : undefined}>{p => (
          <select {...p} value={state} onChange={e => setState(e.target.value as ServiceState | 'auto')} className={inputClass}>
            {monitorId && <option value="auto">{t.services.auto}</option>}
            {(['working', 'problem', 'maintenance'] as const).map(x => <option key={x} value={x}>{t.state[x]}</option>)}
          </select>)}</Field>
        {admin && <Check label={t.services.showPublic} checked={isPublic} onChange={setPublic} />}
        <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy} className={btn()}>{t.common.save}</button><Button kind="soft" onClick={onClose}>{t.common.cancel}</Button>
          {admin && s && <button type="button" onClick={() => setAsking(true)} className="ml-auto min-h-11 px-3 text-[15px] font-semibold text-muted hover:text-ink">{t.services.delete}</button>}</div>
      </form>
    </Modal>
  );
}
