import { useState, type FormEvent } from 'react';
import { useStaff } from '../components/StaffLayout';
import { Button, Check, Field, Hint, Modal, Pill, Wait, btn, inputClass } from '../components/ui';
import { ApiError, api, type Role, type User } from '../lib/api';
import { useApp, useLive } from '../lib/app';

export function UsersPage() {
  const { t } = useApp();
  const { user: me } = useStaff();
  const { data, error, reload } = useLive(api.users, []);
  const [edit, setEdit] = useState<User | 'new' | null>(null);
  return (
    <div className="max-w-3xl">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><h1 className="text-[34px]">{t.nav.users}</h1><Button kind="gold" onClick={() => setEdit('new')}>{t.users.add}</Button></div>
      <p className="mb-6 max-w-prose text-muted">{t.users.roleHint}</p>
      {!data ? <Wait error={error} retry={reload} /> : (
        <ul className="rounded-3xl bg-card px-5 py-2 sm:px-8">{data.map(u => (
          <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-3.5 first:border-0">
            <span className="min-w-0 flex-1 leading-snug"><span className="block break-words font-semibold">{u.name}{u.id === me.id && <span className="font-normal text-muted"> ({t.users.you})</span>}</span><span className="text-[15px] text-muted">{u.username}</span></span>
            {!u.active && <Pill tone="off">{t.users.off}</Pill>}<Pill tone="new">{t.users[u.role]}</Pill>
            <Button kind="soft" aria-label={`${t.common.edit} ${u.name}`} onClick={() => setEdit(u)}>{t.common.edit}</Button>
          </li>
        ))}</ul>
      )}
      {edit && <Editor user={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); void reload(); }} />}
    </div>
  );
}

function Editor({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: () => void }) {
  const { t, errorText, toast } = useApp();
  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>(user?.role ?? 'staff');
  const [password, setPassword] = useState('');
  const [active, setActive] = useState(user?.active ?? true);
  const [error, setError] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault(); setError('');
    if ((!user || password) && password.length < 8) return setError(t.users.min8);
    try {
      if (user) await api.editUser(user.id, { name, role, active, ...(password ? { password } : {}) }); else await api.addUser({ name, username, role, password });
      toast(t.common.saved); onDone();
    } catch (err) { const c = err instanceof ApiError ? err.code : ''; setError(c === 'username_taken' ? t.users.taken : c === 'last_admin' ? t.users.last : errorText(err)); }
  }
  return (
    <Modal title={user ? user.name : t.users.add} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-5">
        <Field label={t.users.name}>{p => <input {...p} required minLength={2} maxLength={100} value={name} onChange={e => setName(e.target.value)} className={inputClass} />}</Field>
        {!user && <Field label={t.users.username} hint={t.users.usernameHint}>{p => <input {...p} required minLength={3} maxLength={50} pattern="[A-Za-z0-9._\-]+" autoCapitalize="none" autoComplete="off" value={username} onChange={e => setUsername(e.target.value)} className={inputClass} />}</Field>}
        <Field label={t.users.role}>{p => <select {...p} value={role} onChange={e => setRole(e.target.value as Role)} className={inputClass}><option value="staff">{t.users.staff}</option><option value="admin">{t.users.admin}</option></select>}</Field>
        <Field label={user ? t.users.newPassword : t.users.password} hint={user ? t.users.keepPassword : t.users.min8}>{p => <input {...p} type="password" required={!user} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className={inputClass} />}</Field>
        {user && <Check label={t.users.active} checked={active} onChange={setActive} />}
        <Hint error={error || null} />
        <div className="flex gap-3"><button type="submit" className={btn()}>{t.common.save}</button><Button kind="soft" onClick={onClose}>{t.common.cancel}</Button></div>
      </form>
    </Modal>
  );
}
