import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import { invokeFunction } from '../../lib/errors'
import { useAuth, type Profile, type Role } from '../../contexts/AuthContext'
import type { DashboardRow, UserDashboardRow } from '../../types'
import { Button, EmptyState, ErrorBox, Field, Modal, Spinner, StatusBadge, Toggle, inputCls } from '../../components/ui'

function NewClientModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) { setError('A senha inicial deve ter ao menos 8 caracteres.'); return }
    setSaving(true)
    const res = await invokeFunction('admin-create-user', { full_name: name.trim(), email: email.trim(), password })
    setSaving(false)
    if (res.error) setError(res.error)
    else { onSaved(); onClose() }
  }

  return (
    <Modal title="Novo Cliente" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <Field label="Nome Completo"><input required className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="E-mail"><input required type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Senha Inicial" hint="Mínimo de 8 caracteres. Informe-a ao cliente por um canal seguro."><input required type="text" autoComplete="off" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={saving}>Criar Cliente</Button>
        </div>
      </form>
    </Modal>
  )
}

function EditClientModal({ client, selfId, onClose, onSaved }: { client: Profile; selfId: string | undefined; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(client.full_name ?? '')
  const [role, setRole] = useState<Role>(client.role)
  const [active, setActive] = useState(client.is_active)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isSelf = client.id === selfId

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null); setSaving(true)
    const { error: err } = await supabase.from('profiles').update({ full_name: name.trim(), role, is_active: active }).eq('id', client.id)
    setSaving(false)
    if (err) setError('Erro ao salvar: ' + translateError(err))
    else { onSaved(); onClose() }
  }

  return (
    <Modal title="Editar Cliente" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <p className="text-sm text-zinc-500">{client.email}</p>
        <Field label="Nome Completo"><input required className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Perfil (role)" hint={isSelf ? 'Você não pode alterar seu próprio perfil ou status.' : undefined}>
          <select disabled={isSelf} className={inputCls} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="client">client</option>
            <option value="admin">admin</option>
          </select>
        </Field>
        <div className={isSelf ? 'pointer-events-none opacity-50' : ''}><Toggle checked={active} onChange={setActive} label="Conta ativa" /></div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={saving}>Salvar</Button>
        </div>
      </form>
    </Modal>
  )
}

function PasswordModal({ client, onClose }: { client: Profile; onClose: () => void }) {
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) { setError('A senha deve ter ao menos 8 caracteres.'); return }
    setSaving(true)
    const res = await invokeFunction('admin-reset-password', { user_id: client.id, password })
    setSaving(false)
    if (res.error) setError(res.error)
    else setDone(true)
  }

  return (
    <Modal title="Definir Senha" onClose={onClose}>
      {done ? (
        <div className="space-y-4">
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">Senha de {client.full_name || client.email} atualizada com sucesso.</p>
          <div className="flex justify-end"><Button variant="primary" onClick={onClose}>Fechar</Button></div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ErrorBox message={error} />
          <p className="text-sm text-zinc-400">Nova senha para <strong className="text-zinc-200">{client.full_name || client.email}</strong>.</p>
          <Field label="Nova Senha" hint="Mínimo de 8 caracteres."><input required type="text" autoComplete="off" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" onClick={onClose}>Cancelar</Button>
            <Button type="submit" variant="primary" loading={saving}>Definir Senha</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

function LinksModal({ client, onClose, onSaved }: { client: Profile; onClose: () => void; onSaved: () => void }) {
  const [dashboards, setDashboards] = useState<DashboardRow[] | null>(null)
  const [existing, setExisting] = useState<UserDashboardRow[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    ;(async () => {
      const [d, l] = await Promise.all([
        supabase.from('dashboards').select('*').order('title'),
        supabase.from('user_dashboards').select('*').eq('user_id', client.id),
      ])
      if (d.error || l.error) { setLoadError('Não foi possível carregar os dados: ' + translateError((d.error || l.error)!)); return }
      const links = l.data as UserDashboardRow[]
      setDashboards(d.data as DashboardRow[])
      setExisting(links)
      setSelected(new Set(links.filter((x) => x.is_active).map((x) => x.dashboard_id)))
    })()
  }, [client.id])

  function toggle(id: string) {
    setSaved(false)
    setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }

  async function save() {
    if (!dashboards) return
    setSaving(true); setError(null); setSaved(false)
    const byDash = new Map(existing.map((x) => [x.dashboard_id, x]))
    const ops: PromiseLike<{ error: { message: string } | null }>[] = []
    for (const d of dashboards) {
      const row = byDash.get(d.id)
      const want = selected.has(d.id)
      if (row) {
        if (row.is_active !== want) ops.push(supabase.from('user_dashboards').update({ is_active: want }).eq('id', row.id))
      } else if (want) {
        ops.push(supabase.from('user_dashboards').insert({ user_id: client.id, dashboard_id: d.id, is_active: true }))
      }
    }
    const results = await Promise.all(ops)
    const failed = results.find((r) => r.error)
    if (failed?.error) { setSaving(false); setError('Erro ao salvar vínculos: ' + translateError(failed.error)); return }
    const { data } = await supabase.from('user_dashboards').select('*').eq('user_id', client.id)
    if (data) setExisting(data as UserDashboardRow[])
    setSaving(false); setSaved(true); onSaved()
  }

  return (
    <Modal title="Gerenciar Painéis do Cliente" onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-sm">
          <p className="font-medium">{client.full_name || '—'}</p>
          <p className="text-zinc-500">{client.email}</p>
        </div>
        <ErrorBox message={loadError} />
        {!dashboards && !loadError && <Spinner />}
        {dashboards && (dashboards.length === 0 ? <EmptyState text="Nenhum painel cadastrado." /> : (
          <ul className="max-h-72 space-y-2 overflow-y-auto">
            {dashboards.map((d) => (
              <li key={d.id}>
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-800 p-3 hover:bg-zinc-900/60">
                  <input type="checkbox" className="mt-1 accent-sky-400" checked={selected.has(d.id)} onChange={() => toggle(d.id)} />
                  <span className="flex-1 text-sm">
                    <span className="font-medium">{d.title}</span>
                    {d.description && <span className="block text-xs text-zinc-500">{d.description}</span>}
                  </span>
                  {!d.is_active && <StatusBadge active={false} />}
                </label>
              </li>
            ))}
          </ul>
        ))}
        <ErrorBox message={error} />
        {saved && <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-sm text-emerald-200">Vínculos salvos com sucesso.</p>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Fechar</Button>
          <Button variant="primary" loading={saving} disabled={!dashboards} onClick={save}>Salvar Vínculos</Button>
        </div>
      </div>
    </Modal>
  )
}

type ModalState = { kind: 'edit' | 'links' | 'password'; client: Profile } | { kind: 'new' } | null

export default function Clients() {
  const { profile: me } = useAuth()
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState<Profile[] | null>(null)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<ModalState>(params.get('novo') === '1' ? { kind: 'new' } : null)

  const load = useCallback(async () => {
    const [p, l] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('user_dashboards').select('user_id').eq('is_active', true),
    ])
    if (p.error || l.error) { setError('Não foi possível carregar os clientes: ' + translateError((p.error || l.error)!)); return }
    const c: Record<string, number> = {}
    for (const r of l.data as { user_id: string }[]) c[r.user_id] = (c[r.user_id] ?? 0) + 1
    setError(null); setCounts(c); setRows(p.data as Profile[])
  }, [])
  useEffect(() => { load() }, [load])

  function close() { setModal(null); if (params.has('novo')) setParams({}, { replace: true }) }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
          <p className="mt-1 text-sm text-zinc-400">Usuários, acessos e painéis vinculados.</p>
        </div>
        <Button variant="primary" onClick={() => setModal({ kind: 'new' })}><Plus size={16} /> Novo Cliente</Button>
      </div>
      <ErrorBox message={error} />
      {!rows && !error && <Spinner />}
      {rows && (
        <div className="overflow-x-auto rounded-2xl border border-zinc-800">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-zinc-800 bg-zinc-900/60 text-xs uppercase tracking-wider text-zinc-500">
              <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">E-mail</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Painéis</th><th className="px-4 py-3 text-right">Ações</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-zinc-900/40">
                  <td className="px-4 py-3 font-medium">{r.full_name || '—'}</td>
                  <td className="px-4 py-3 text-zinc-400">{r.email}</td>
                  <td className="px-4 py-3 text-zinc-400">{r.role}</td>
                  <td className="px-4 py-3"><StatusBadge active={r.is_active} /></td>
                  <td className="px-4 py-3 text-zinc-400">{counts[r.id] ?? 0}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button variant="ghost" onClick={() => setModal({ kind: 'edit', client: r })}>Editar</Button>
                      <Button variant="ghost" onClick={() => setModal({ kind: 'links', client: r })}>Gerenciar Painéis</Button>
                      <Button variant="ghost" onClick={() => setModal({ kind: 'password', client: r })}>Definir Senha</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState text="Nenhum cliente cadastrado." />}
        </div>
      )}
      {modal?.kind === 'new' && <NewClientModal onClose={close} onSaved={load} />}
      {modal?.kind === 'edit' && <EditClientModal client={modal.client} selfId={me?.id} onClose={close} onSaved={load} />}
      {modal?.kind === 'links' && <LinksModal client={modal.client} onClose={close} onSaved={load} />}
      {modal?.kind === 'password' && <PasswordModal client={modal.client} onClose={close} />}
    </div>
  )
}
