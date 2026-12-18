import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Eye, Link2, Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { Profile } from '../../contexts/AuthContext'
import {
  getDashboardDescription,
  getDashboardTitle,
  isDashboardActive,
  isUserDashboardActive,
  type DashboardRow,
  type NivelAcesso,
  type UserDashboardRow,
} from '../../types'
import {
  Button,
  EmptyState,
  ErrorBox,
  Field,
  Modal,
  Spinner,
  StatusBadge,
  Toggle,
  inputCls,
} from '../../components/ui'
import ConfirmActionModal from '../../components/ConfirmActionModal'
import ActionTooltip from '../../components/ActionTooltip'

function shortUrl(u: string) {
  try {
    const x = new URL(u)
    return x.host + (x.pathname.length > 1 ? x.pathname.slice(0, 18) + '…' : '')
  } catch {
    return u.length > 36 ? u.slice(0, 36) + '…' : u
  }
}

function validUrl(u: string) {
  try {
    return new URL(u).protocol === 'https:'
  } catch {
    return false
  }
}

function AccessLevelBadge({ level }: { level: NivelAcesso | null | undefined }) {
  const current: NivelAcesso = level ?? 'todos'
  if (current === 'admin_only') {
    return (
      <span className="inline-flex rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
        Admin e Master
      </span>
    )
  }
  if (current === 'especificos') {
    return (
      <span className="inline-flex rounded-full border border-purple-500/30 bg-purple-500/10 px-2.5 py-0.5 text-[11px] font-medium text-purple-300">
        Específicos
      </span>
    )
  }
  return (
    <span className="inline-flex rounded-full border border-brand/30 bg-brand/10 px-2.5 py-0.5 text-[11px] font-medium text-brand">
      Todos da empresa
    </span>
  )
}

function MasterDashboardModal({
  item,
  onClose,
  onSaved,
}: {
  item: DashboardRow | null
  onClose: () => void
  onSaved: () => void
}) {
  const [titulo, setTitulo] = useState(item ? getDashboardTitle(item) : '')
  const [descricao, setDescricao] = useState(item ? getDashboardDescription(item) ?? '' : '')
  const [nomeEmpresa, setNomeEmpresa] = useState(item?.nome_empresa ?? '')
  const [nivelAcesso, setNivelAcesso] = useState<NivelAcesso>(item?.nivel_acesso ?? 'todos')
  const [embedUrl, setEmbedUrl] = useState(item?.embed_url ?? '')
  const [ativo, setAtivo] = useState(item ? isDashboardActive(item) : true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!validUrl(embedUrl.trim())) {
      setError('Informe uma URL válida iniciando com https://')
      return
    }
    setSaving(true)
    const payload = {
      titulo: titulo.trim(),
      title: titulo.trim(),
      descricao: descricao.trim() || null,
      description: descricao.trim() || null,
      nome_empresa: nomeEmpresa.trim() || null,
      nivel_acesso: nivelAcesso,
      embed_url: embedUrl.trim(),
      ativo,
      is_active: ativo,
    }
    const { error: err } = item
      ? await supabase.from('dashboards').update(payload).eq('id', item.id)
      : await supabase.from('dashboards').insert(payload)
    setSaving(false)
    if (err) setError(translateError(err))
    else {
      onSaved()
      onClose()
    }
  }

  return (
    <Modal title={item ? 'Editar Painel' : 'Novo Painel'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <Field label="Título">
          <input
            required
            className={inputCls}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </Field>
        <Field label="Descrição (opcional)">
          <textarea
            rows={2}
            className={inputCls}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
          />
        </Field>
        <Field label="Empresa (opcional)" hint="Vincula o painel à visualização do Admin desta empresa.">
          <input
            className={inputCls}
            value={nomeEmpresa}
            onChange={(e) => setNomeEmpresa(e.target.value)}
            placeholder="Ex: Elite Tech Pro"
          />
        </Field>
        <Field
          label="Nível de Acesso"
          hint="Define o vínculo automático do painel. Vínculos manuais continuam disponíveis."
        >
          <select
            className={inputCls}
            value={nivelAcesso}
            onChange={(e) => setNivelAcesso(e.target.value as NivelAcesso)}
          >
            <option value="todos">Todos da empresa (Padrão)</option>
            <option value="especificos">Pessoas específicas</option>
            <option value="admin_only">Somente Admin e Master</option>
          </select>
        </Field>
        <Field label="URL Pública / Embed do Power BI ou Fabric">
          <input
            required
            type="url"
            placeholder="https://app.powerbi.com/view?r=..."
            className={inputCls}
            value={embedUrl}
            onChange={(e) => setEmbedUrl(e.target.value)}
          />
        </Field>
        <Toggle checked={ativo} onChange={setAtivo} label="Painel ativo" />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Salvar
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function UserLinksModal({
  user,
  dashboards,
  onClose,
  onSaved,
}: {
  user: Profile
  dashboards: DashboardRow[]
  onClose: () => void
  onSaved: () => void
}) {
  const [existing, setExisting] = useState<UserDashboardRow[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [confirmUnlink, setConfirmUnlink] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    ;(async () => {
      const { data, error: err } = await supabase
        .from('user_dashboards')
        .select('*')
        .eq('user_id', user.id)
      setLoading(false)
      if (err) {
        setError(translateError(err))
        return
      }
      const list = data as UserDashboardRow[]
      setExisting(list)
      setSelected(new Set(list.filter(isUserDashboardActive).map((x) => x.dashboard_id)))
    })()
  }, [user.id])

  function toggle(id: string) {
    setSaved(false)
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function handleSaveClick() {
    const removedTitles = dashboards
      .filter((d) => {
        const row = existing.find((x) => x.dashboard_id === d.id)
        return row && isUserDashboardActive(row) && !selected.has(d.id)
      })
      .map(getDashboardTitle)

    if (removedTitles.length > 0) {
      setConfirmUnlink(removedTitles)
      return
    }
    void persistLinks()
  }

  async function persistLinks() {
    setSaving(true)
    setError(null)
    setSaved(false)

    const byDash = new Map(existing.map((x) => [x.dashboard_id, x]))
    const ops: PromiseLike<{ error: unknown }>[] = []

    for (const d of dashboards) {
      const row = byDash.get(d.id)
      const want = selected.has(d.id)
      if (row) {
        if (isUserDashboardActive(row) !== want) {
          ops.push(
            supabase
              .from('user_dashboards')
              .update({ ativo: want, is_active: want })
              .eq('id', row.id),
          )
        }
      } else if (want) {
        ops.push(
          supabase
            .from('user_dashboards')
            .insert({ user_id: user.id, dashboard_id: d.id, ativo: true, is_active: true }),
        )
      }
    }

    const results = await Promise.all(ops)
    const failed = results.find((r) => r.error)
    if (failed?.error) {
      setSaving(false)
      setConfirmUnlink([])
      setError(translateError(failed.error))
      return
    }

    const { data } = await supabase.from('user_dashboards').select('*').eq('user_id', user.id)
    if (data) setExisting(data as UserDashboardRow[])
    setSaving(false)
    setConfirmUnlink([])
    setSaved(true)
    onSaved()
  }

  return (
    <>
      <Modal title="Vincular Painéis ao Usuário" onClose={onClose}>
        <div className="space-y-4">
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-sm">
            <p className="font-medium">{user.nome || user.full_name || '—'}</p>
            <p className="text-xs text-zinc-500">
              {user.email}
              {user.nome_empresa ? ` · ${user.nome_empresa}` : ''}
            </p>
          </div>

          <ErrorBox message={error} />
          {loading && <Spinner />}
          {!loading &&
            (dashboards.length === 0 ? (
              <EmptyState text="Nenhum painel cadastrado." />
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto">
                {dashboards.map((d) => (
                  <li key={d.id}>
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-800 p-3 hover:bg-zinc-900/60">
                      <input
                        type="checkbox"
                        className="mt-1 accent-sky-400"
                        checked={selected.has(d.id)}
                        onChange={() => toggle(d.id)}
                      />
                      <span className="flex-1 text-sm">
                        <span className="font-medium">{getDashboardTitle(d)}</span>
                        {getDashboardDescription(d) && (
                          <span className="block text-xs text-zinc-500">
                            {getDashboardDescription(d)}
                          </span>
                        )}
                      </span>
                      {!isDashboardActive(d) && <StatusBadge active={false} />}
                    </label>
                  </li>
                ))}
              </ul>
            ))}

          {saved && (
            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-sm text-emerald-200">
              Vínculos salvos com sucesso.
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Fechar</Button>
            <Button variant="primary" loading={saving} disabled={loading} onClick={handleSaveClick}>
              Salvar Vínculos
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmActionModal
        open={confirmUnlink.length > 0}
        title="Remover vínculo de painel?"
        description={
          <>
            Tem certeza que deseja remover o acesso de{' '}
            <strong className="text-zinc-200">{user.nome || user.full_name || user.email}</strong>{' '}
            ao(s) painel(is):{' '}
            <strong className="text-zinc-100">{confirmUnlink.join(', ')}</strong>?
          </>
        }
        confirmLabel="Sim, remover vínculo"
        variant="destructive"
        loading={saving}
        onConfirm={persistLinks}
        onCancel={() => setConfirmUnlink([])}
      />
    </>
  )
}

export default function MasterDashboardsTab() {
  const [dashboards, setDashboards] = useState<DashboardRow[] | null>(null)
  const [approvedUsers, setApprovedUsers] = useState<Profile[] | null>(null)
  const [linkCounts, setLinkCounts] = useState<Record<string, number>>({})
  const [error, setError] = useState<string | null>(null)

  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<DashboardRow | null>(null)
  const [preview, setPreview] = useState<DashboardRow | null>(null)
  const [toDelete, setToDelete] = useState<DashboardRow | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [linkingUser, setLinkingUser] = useState<Profile | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const [dRes, uRes, lRes] = await Promise.all([
      supabase.from('dashboards').select('*').order('created_at', { ascending: false }),
      supabase
        .from('profiles')
        .select('*')
        .eq('status_acesso', 'Aprovado')
        .order('nome', { ascending: true }),
      supabase.from('user_dashboards').select('*'),
    ])

    const err = dRes.error || uRes.error || lRes.error
    if (err) {
      setError(translateError(err))
      return
    }

    const counts: Record<string, number> = {}
    for (const row of lRes.data as UserDashboardRow[]) {
      if (isUserDashboardActive(row)) {
        counts[row.user_id] = (counts[row.user_id] ?? 0) + 1
      }
    }
    setDashboards(dRes.data as DashboardRow[])
    setApprovedUsers(uRes.data as Profile[])
    setLinkCounts(counts)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function confirmDeleteDashboard() {
    if (!toDelete) return
    setDeleting(true)
    setError(null)
    const { error: err } = await supabase.from('dashboards').delete().eq('id', toDelete.id)
    setDeleting(false)
    setToDelete(null)
    if (err) {
      setError(translateError(err))
      return
    }
    load()
  }

  return (
    <div className="space-y-10">
      {/* Seção 1: Painéis */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Painéis & Vínculos</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Cadastre painéis Power BI / Fabric e gerencie os vínculos por usuário aprovado.
            </p>
          </div>
          <ActionTooltip label="Cadastrar novo painel Power BI / Fabric">
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus size={16} /> Novo Painel
            </Button>
          </ActionTooltip>
        </div>

        <ErrorBox message={error} />
        {!dashboards && !error && <Spinner />}

        {dashboards && (
          <div className="overflow-x-auto rounded-2xl border border-zinc-800">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-zinc-800 bg-zinc-900/60 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Título</th>
                  <th className="px-4 py-3">Empresa</th>
                  <th className="px-4 py-3">Nível de Acesso</th>
                  <th className="px-4 py-3">URL</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {dashboards.map((d) => (
                  <tr key={d.id} className="hover:bg-zinc-900/40">
                    <td className="px-4 py-3">
                      <p className="font-medium">{getDashboardTitle(d)}</p>
                      {getDashboardDescription(d) && (
                        <p className="max-w-[240px] truncate text-xs text-zinc-500">
                          {getDashboardDescription(d)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-400">{d.nome_empresa || '—'}</td>
                    <td className="px-4 py-3">
                      <AccessLevelBadge level={d.nivel_acesso} />
                    </td>
                    <td
                      className="px-4 py-3 font-mono text-xs text-zinc-500"
                      title={d.embed_url}
                    >
                      {shortUrl(d.embed_url)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge active={isDashboardActive(d)} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <ActionTooltip label="Editar painel">
                          <Button variant="ghost" onClick={() => setEditing(d)}>
                            <Pencil size={14} /> Editar
                          </Button>
                        </ActionTooltip>
                        <ActionTooltip label="Visualizar preview do painel">
                          <Button variant="ghost" onClick={() => setPreview(d)}>
                            <Eye size={14} /> Preview
                          </Button>
                        </ActionTooltip>
                        <ActionTooltip label="Excluir painel">
                          <Button
                            variant="ghost"
                            onClick={() => setToDelete(d)}
                            className="text-red-400 hover:text-red-300"
                          >
                            <Trash2 size={14} /> Excluir
                          </Button>
                        </ActionTooltip>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {dashboards.length === 0 && <EmptyState text="Nenhum painel cadastrado." />}
          </div>
        )}
      </section>

      {/* Seção 2: Vínculos por Usuário Aprovado */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Vínculos por Usuário Aprovado</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Defina exatamente quais painéis cada usuário aprovado visualiza em <code>/painel</code>.
          </p>
        </div>

        {approvedUsers && (
          <div className="overflow-x-auto rounded-2xl border border-zinc-800">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-zinc-800 bg-zinc-900/60 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Usuário</th>
                  <th className="px-4 py-3">E-mail</th>
                  <th className="px-4 py-3">Empresa</th>
                  <th className="px-4 py-3">Papel</th>
                  <th className="px-4 py-3">Painéis ativos</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {approvedUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-900/40">
                    <td className="px-4 py-3 font-medium">{u.nome || u.full_name || '—'}</td>
                    <td className="px-4 py-3 text-zinc-400">{u.email}</td>
                    <td className="px-4 py-3 text-zinc-400">{u.nome_empresa || '—'}</td>
                    <td className="px-4 py-3 text-zinc-400">{u.papel || u.role}</td>
                    <td className="px-4 py-3 text-zinc-300">{linkCounts[u.id] ?? 0}</td>
                    <td className="px-4 py-3 text-right">
                      <ActionTooltip label="Gerenciar painéis vinculados a este usuário">
                        <Button variant="ghost" onClick={() => setLinkingUser(u)}>
                          <Link2 size={15} /> Gerenciar Painéis
                        </Button>
                      </ActionTooltip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {approvedUsers.length === 0 && (
              <EmptyState text="Nenhum usuário aprovado disponível para vínculo." />
            )}
          </div>
        )}
      </section>

      {creating && (
        <MasterDashboardModal item={null} onClose={() => setCreating(false)} onSaved={load} />
      )}
      {editing && (
        <MasterDashboardModal item={editing} onClose={() => setEditing(null)} onSaved={load} />
      )}
      {preview && (
        <Modal
          wide
          title={`Preview: ${getDashboardTitle(preview)}`}
          onClose={() => setPreview(null)}
        >
          {validUrl(preview.embed_url) ? (
            <iframe
              title={getDashboardTitle(preview)}
              src={preview.embed_url}
              className="h-[65vh] w-full rounded-lg border border-zinc-800 bg-white"
              allowFullScreen
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
          ) : (
            <ErrorBox message="A URL deste painel não é uma URL https válida." />
          )}
        </Modal>
      )}
      {linkingUser && dashboards && (
        <UserLinksModal
          user={linkingUser}
          dashboards={dashboards}
          onClose={() => setLinkingUser(null)}
          onSaved={load}
        />
      )}

      {toDelete && (
        <ConfirmActionModal
          open={Boolean(toDelete)}
          title="Excluir painel permanentemente?"
          description={
            <>
              Tem certeza que deseja excluir o painel{' '}
              <strong className="text-zinc-200">{getDashboardTitle(toDelete)}</strong>? Os vínculos
              com clientes também serão removidos. Esta ação não pode ser desfeita.
            </>
          }
          confirmLabel="Sim, excluir painel"
          variant="destructive"
          loading={deleting}
          onConfirm={confirmDeleteDashboard}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  )
}
