import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Ban, Check, Clock, Copy, Pencil, Plus, RefreshCw, ShieldAlert, ShieldCheck, Trash2, XCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import { useAuth, type Profile } from '../../contexts/AuthContext'
import type { Papel, StatusAcesso } from '../../types'
import { Button, EmptyState, ErrorBox, Field, Modal, Spinner, inputCls } from '../../components/ui'
import NewClientModal from '../../components/NewClientModal'
import ConfirmActionModal from '../../components/ConfirmActionModal'
import ActionTooltip from '../../components/ActionTooltip'

type FilterStatus = 'Todos' | StatusAcesso

type PendingConfirm =
  | { kind: 'status'; user: Profile; nextStatus: StatusAcesso }
  | { kind: 'papel'; user: Profile; nextPapel: Papel }
  | { kind: 'delete'; user: Profile }
  | null

function formatDate(iso: string | null | undefined) {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(iso),
    )
  } catch {
    return '—'
  }
}

function AccessBadge({
  status,
  motivoRecusa,
}: {
  status: StatusAcesso | null | undefined
  motivoRecusa?: string | null
}) {
  if (status === 'Aprovado') {
    return (
      <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Aprovado
      </span>
    )
  }
  if (status === 'Recusado') {
    const badge = (
      <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/10 px-2.5 py-0.5 text-xs text-orange-300">
        <span className="h-1.5 w-1.5 rounded-full bg-orange-400" /> Recusado
      </span>
    )
    return (
      <div className="space-y-1">
        {motivoRecusa?.trim() ? (
          <ActionTooltip label={`Motivo da recusa: ${motivoRecusa.trim()}`}>
            {badge}
          </ActionTooltip>
        ) : (
          badge
        )}
        {motivoRecusa?.trim() && (
          <p className="max-w-[150px] truncate text-[11px] text-orange-300/80" title={motivoRecusa.trim()}>
            {motivoRecusa.trim()}
          </p>
        )}
      </div>
    )
  }
  if (status === 'Bloqueado') {
    return (
      <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-xs text-red-300">
        <span className="h-1.5 w-1.5 rounded-full bg-red-400" /> Bloqueado
      </span>
    )
  }
  return (
    <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-300">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> Pendente
    </span>
  )
}

function EditUserModal({
  user,
  isSelf,
  companies,
  onClose,
  onSaved,
}: {
  user: Profile
  isSelf: boolean
  companies: string[]
  onClose: () => void
  onSaved: (companyChanged: boolean, userLabel: string) => void
}) {
  const initialCompany = user.nome_empresa?.trim() ?? ''
  const [nome, setNome] = useState(user.nome || user.full_name || '')
  const [nomeEmpresa, setNomeEmpresa] = useState(initialCompany)
  const [papel, setPapel] = useState<Papel>(user.papel ?? (user.role === 'admin' ? 'Admin' : 'Comum'))
  const [statusAcesso, setStatusAcesso] = useState<StatusAcesso>(user.status_acesso ?? 'Pendente')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const cleanNome = nome.trim()
    const cleanEmpresa = nomeEmpresa.trim()
    if (!cleanNome) {
      setError('Informe o nome completo do usuário.')
      return
    }

    setSaving(true)
    const { error: rpcError } = await supabase.rpc('master_editar_perfil_usuario', {
      p_user_id: user.id,
      p_nome: cleanNome,
      p_nome_empresa: cleanEmpresa || null,
      p_papel: isSelf ? 'Master' : papel,
      p_status_acesso: isSelf ? 'Aprovado' : statusAcesso,
    })
    setSaving(false)

    if (rpcError) {
      console.error('[EditUserModal] Erro ao chamar master_editar_perfil_usuario:', rpcError)
      setError(translateError(rpcError))
      return
    }

    onSaved(cleanEmpresa !== initialCompany, cleanNome || user.email)
    onClose()
  }

  return (
    <Modal title="Editar Usuário" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <p className="text-xs text-zinc-500">{user.email}</p>

        <Field label="Nome Completo">
          <input
            required
            className={inputCls}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome completo"
          />
        </Field>

        <Field
          label="Empresa"
          hint="Selecione uma empresa existente ou digite o nome exato."
        >
          <input
            list="master-companies-list"
            className={inputCls}
            value={nomeEmpresa}
            onChange={(e) => setNomeEmpresa(e.target.value)}
            placeholder="Nome da empresa"
          />
          <datalist id="master-companies-list">
            {companies.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>

        <Field
          label="Papel"
          hint={isSelf ? 'Você não pode alterar o seu próprio papel Master.' : undefined}
        >
          <select
            disabled={isSelf}
            className={`${inputCls} disabled:cursor-not-allowed disabled:opacity-50`}
            value={papel}
            onChange={(e) => setPapel(e.target.value as Papel)}
          >
            <option value="Comum">Comum</option>
            <option value="Admin">Admin</option>
            <option value="Master">Master</option>
          </select>
        </Field>

        <Field
          label="Status de Acesso"
          hint={isSelf ? 'Você não pode bloquear sua própria conta Master.' : undefined}
        >
          <select
            disabled={isSelf}
            className={`${inputCls} disabled:cursor-not-allowed disabled:opacity-50`}
            value={statusAcesso}
            onChange={(e) => setStatusAcesso(e.target.value as StatusAcesso)}
          >
            <option value="Aprovado">Aprovado</option>
            <option value="Pendente">Pendente</option>
            <option value="Recusado">Recusado</option>
            <option value="Bloqueado">Bloqueado</option>
          </select>
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Salvar Alterações
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function AccessRequestsTab() {
  const { profile: me } = useAuth()
  const [rows, setRows] = useState<Profile[] | null>(null)
  const [filter, setFilter] = useState<FilterStatus>('Todos')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [creatingClient, setCreatingClient] = useState(false)
  const [editingUser, setEditingUser] = useState<Profile | null>(null)
  const [rejectingUser, setRejectingUser] = useState<Profile | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [confirm, setConfirm] = useState<PendingConfirm>(null)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const { data, error: err } = await supabase
      .from('profiles')
      .select('*')
      .order('criado_em', { ascending: false })
    if (err) {
      setError(translateError(err))
      return
    }
    setRows(data as Profile[])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const companies = useMemo(() => {
    const set = new Set<string>()
    for (const r of rows ?? []) {
      const c = r.nome_empresa?.trim()
      if (c) set.add(c)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [rows])

  const counts = useMemo(() => {
    const list = rows ?? []
    return {
      Pendente: list.filter((r) => (r.status_acesso ?? 'Pendente') === 'Pendente').length,
      Aprovado: list.filter((r) => r.status_acesso === 'Aprovado').length,
      Recusado: list.filter((r) => r.status_acesso === 'Recusado').length,
      Bloqueado: list.filter((r) => r.status_acesso === 'Bloqueado').length,
    }
  }, [rows])

  const visibleRows = useMemo(() => {
    if (!rows) return []
    const orderWeight = (s: StatusAcesso | null | undefined) =>
      s === 'Pendente' || !s ? 0 : s === 'Aprovado' ? 1 : s === 'Recusado' ? 2 : 3
    const filtered =
      filter === 'Todos'
        ? rows
        : rows.filter((r) => (r.status_acesso ?? 'Pendente') === filter)
    return [...filtered].sort(
      (a, b) => orderWeight(a.status_acesso) - orderWeight(b.status_acesso),
    )
  }, [rows, filter])

  async function copyEmail(user: Profile) {
    try {
      await navigator.clipboard.writeText(user.email)
      setCopiedId(user.id)
      setTimeout(() => setCopiedId((prev) => (prev === user.id ? null : prev)), 1500)
    } catch {
      /* ignora */
    }
  }

  async function executeConfirm() {
    if (!confirm) return
    const { user } = confirm
    setBusyId(user.id)
    setError(null)
    setFeedback(null)

    if (confirm.kind === 'status') {
      const { nextStatus } = confirm
      let err: unknown = null

      if (nextStatus === 'Aprovado') {
        const res = await supabase.rpc('master_decidir_cadastro_usuario', {
          p_user_id: user.id,
          p_status_acesso: 'Aprovado',
          p_motivo_recusa: null,
        })
        err = res.error
      } else {
        const res = await supabase
          .from('profiles')
          .update({
            status_acesso: nextStatus,
            is_active: false,
          })
          .eq('id', user.id)
        err = res.error
      }

      setBusyId(null)
      setConfirm(null)
      if (err) {
        setError(translateError(err))
        return
      }
      setFeedback(`${user.nome || user.full_name || user.email} marcado como ${nextStatus}.`)
      load()
      return
    }

    if (confirm.kind === 'delete') {
      const { error: rpcErr } = await supabase.rpc('master_excluir_usuario', {
        p_user_id: user.id,
      })
      setBusyId(null)
      setConfirm(null)
      if (rpcErr) {
        console.error('[AccessRequestsTab] Erro ao chamar master_excluir_usuario:', rpcErr)
        setError(translateError(rpcErr))
        return
      }
      setFeedback(
        `Usuário ${user.nome || user.full_name || user.email} excluído definitivamente e e-mail liberado.`,
      )
      load()
      return
    }

    const { nextPapel } = confirm
    const { error: err } = await supabase
      .from('profiles')
      .update({
        papel: nextPapel,
        role: nextPapel === 'Comum' ? 'client' : 'admin',
      })
      .eq('id', user.id)

    setBusyId(null)
    setConfirm(null)
    if (err) {
      setError(translateError(err))
      return
    }
    setFeedback(`Papel de ${user.nome || user.full_name || user.email} atualizado para ${nextPapel}.`)
    load()
  }

  async function confirmRejectUser() {
    if (!rejectingUser) return
    setBusyId(rejectingUser.id)
    setError(null)
    setFeedback(null)

    const { error: err } = await supabase.rpc('master_decidir_cadastro_usuario', {
      p_user_id: rejectingUser.id,
      p_status_acesso: 'Recusado',
      p_motivo_recusa: rejectReason.trim() || null,
    })

    setBusyId(null)
    if (err) {
      setError(translateError(err))
      return
    }
    const label = rejectingUser.nome || rejectingUser.full_name || rejectingUser.email
    setRejectingUser(null)
    setRejectReason('')
    setFeedback(`Cadastro de ${label} recusado com sucesso.`)
    load()
  }

  const confirmProps = useMemo(() => {
    if (!confirm) return null
    const label = confirm.user.nome || confirm.user.full_name || confirm.user.email
    if (confirm.kind === 'delete') {
      return {
        title: 'Excluir usuário definitivamente?',
        description: (
          <>
            Tem certeza que deseja excluir <strong className="text-zinc-200">{label}</strong> (
            {confirm.user.email})? Esta ação é <strong className="text-red-300">definitiva</strong>:
            remove o acesso, os vínculos de painéis e libera o e-mail no Supabase Auth para um novo
            cadastro.
          </>
        ),
        confirmLabel: 'Sim, excluir definitivamente',
        variant: 'destructive' as const,
      }
    }
    if (confirm.kind === 'status') {
      const isBlocking = confirm.nextStatus === 'Bloqueado'
      return {
        title: isBlocking ? 'Bloquear acesso do usuário?' : 'Aprovar acesso do usuário?',
        description: isBlocking ? (
          <>
            Tem certeza que deseja bloquear{' '}
            <strong className="text-zinc-200">{label}</strong> ({confirm.user.email})? O usuário
            perderá imediatamente o acesso ao portal.
          </>
        ) : (
          <>
            Tem certeza que deseja aprovar o acesso de{' '}
            <strong className="text-zinc-200">{label}</strong> ({confirm.user.email}) ao portal?
          </>
        ),
        confirmLabel: isBlocking ? 'Sim, bloquear' : 'Sim, aprovar',
        variant: (isBlocking ? 'destructive' : 'primary') as 'destructive' | 'primary',
      }
    }
    return {
      title: 'Alterar papel do usuário?',
      description: (
        <>
          Tem certeza que deseja alterar o papel de{' '}
          <strong className="text-zinc-200">{label}</strong> ({confirm.user.email}) para{' '}
          <strong className="text-zinc-100">{confirm.nextPapel}</strong>? Isso modifica diretamente
          as permissões deste usuário no sistema.
        </>
      ),
      confirmLabel: `Alterar para ${confirm.nextPapel}`,
      variant: 'primary' as const,
    }
  }, [confirm])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Acessos & Aprovações</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Crie novos acessos, aprove ou bloqueie usuários e defina papéis no portal.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ActionTooltip label="Atualizar lista de usuários">
            <Button onClick={load}>
              <RefreshCw size={15} /> Atualizar
            </Button>
          </ActionTooltip>
          <ActionTooltip label="Cadastrar novo cliente com senha padrão inicial">
            <Button variant="primary" onClick={() => setCreatingClient(true)}>
              <Plus size={16} /> Novo Cliente
            </Button>
          </ActionTooltip>
        </div>
      </div>

      {/* Cards de destaque: Pendentes, Aprovados, Recusados, Bloqueados */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'Pendente' ? 'Todos' : 'Pendente'))}
          className={`rounded-2xl border p-5 text-left transition ${
            filter === 'Pendente'
              ? 'border-amber-400/50 bg-amber-500/10'
              : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
          }`}
        >
          <p className="flex items-center gap-2 text-sm text-amber-300">
            <Clock size={16} /> Pendentes
          </p>
          <p className="mt-2 text-3xl font-semibold">{counts.Pendente}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'Aprovado' ? 'Todos' : 'Aprovado'))}
          className={`rounded-2xl border p-5 text-left transition ${
            filter === 'Aprovado'
              ? 'border-emerald-400/50 bg-emerald-500/10'
              : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
          }`}
        >
          <p className="flex items-center gap-2 text-sm text-emerald-300">
            <ShieldCheck size={16} /> Aprovados
          </p>
          <p className="mt-2 text-3xl font-semibold">{counts.Aprovado}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'Recusado' ? 'Todos' : 'Recusado'))}
          className={`rounded-2xl border p-5 text-left transition ${
            filter === 'Recusado'
              ? 'border-orange-400/50 bg-orange-500/10'
              : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
          }`}
        >
          <p className="flex items-center gap-2 text-sm text-orange-300">
            <XCircle size={16} /> Recusados
          </p>
          <p className="mt-2 text-3xl font-semibold">{counts.Recusado}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'Bloqueado' ? 'Todos' : 'Bloqueado'))}
          className={`rounded-2xl border p-5 text-left transition ${
            filter === 'Bloqueado'
              ? 'border-red-400/50 bg-red-500/10'
              : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
          }`}
        >
          <p className="flex items-center gap-2 text-sm text-red-300">
            <ShieldAlert size={16} /> Bloqueados
          </p>
          <p className="mt-2 text-3xl font-semibold">{counts.Bloqueado}</p>
        </button>
      </div>

      {/* Filtros rápidos */}
      <div className="flex flex-wrap gap-2">
        {(['Todos', 'Pendente', 'Aprovado', 'Recusado', 'Bloqueado'] as FilterStatus[]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              filter === st
                ? 'bg-zinc-800 text-white'
                : 'border border-zinc-800 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      <ErrorBox message={error} />
      {feedback && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">
          {feedback}
        </p>
      )}

      {!rows && !error && <Spinner />}
      {rows && (
        <div className="overflow-x-auto rounded-2xl border border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800 bg-zinc-900/60 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="whitespace-nowrap px-4 py-3.5">Nome</th>
                <th className="whitespace-nowrap px-4 py-3.5">E-mail</th>
                <th className="whitespace-nowrap px-4 py-3.5">Empresa</th>
                <th className="whitespace-nowrap px-4 py-3.5">Papel</th>
                <th className="whitespace-nowrap px-4 py-3.5">Status</th>
                <th className="whitespace-nowrap px-4 py-3.5">Criado em</th>
                <th className="whitespace-nowrap px-4 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {visibleRows.map((u) => {
                const isSelf = u.id === me?.id
                const currentStatus = u.status_acesso ?? 'Pendente'
                const currentPapel: Papel = u.papel ?? (u.role === 'admin' ? 'Admin' : 'Comum')
                const isBusy = busyId === u.id

                return (
                  <tr
                    key={u.id}
                    className={`hover:bg-zinc-900/40 ${
                      currentStatus === 'Pendente' ? 'bg-amber-500/[0.03]' : ''
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 font-medium">
                      <div className="flex items-center gap-2">
                        <span>{u.nome || u.full_name || '—'}</span>
                        {isSelf && (
                          <span className="shrink-0 whitespace-nowrap rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                            você
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-zinc-400">
                      <div className="flex items-center gap-1.5">
                        <ActionTooltip label={u.email}>
                          <span className="max-w-[260px] truncate xl:max-w-none">{u.email}</span>
                        </ActionTooltip>
                        <ActionTooltip label={copiedId === u.id ? 'E-mail copiado!' : 'Copiar e-mail'}>
                          <button
                            type="button"
                            onClick={() => copyEmail(u)}
                            className="shrink-0 rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                            aria-label="Copiar e-mail"
                          >
                            {copiedId === u.id ? (
                              <Check size={13} className="text-emerald-400" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>
                        </ActionTooltip>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-zinc-400">
                      {u.nome_empresa || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <ActionTooltip
                        label={
                          isSelf
                            ? 'Você não pode alterar seu próprio papel Master'
                            : 'Alterar papel de permissão do usuário'
                        }
                      >
                        <select
                          aria-label={`Papel de ${u.email}`}
                          disabled={isSelf || isBusy}
                          value={currentPapel}
                          onChange={(e) => {
                            const next = e.target.value as Papel
                            if (next !== currentPapel) {
                              setConfirm({ kind: 'papel', user: u, nextPapel: next })
                            }
                          }}
                          className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-brand disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <option value="Comum">Comum</option>
                          <option value="Admin">Admin</option>
                          <option value="Master">Master</option>
                        </select>
                      </ActionTooltip>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <AccessBadge status={currentStatus} motivoRecusa={u.motivo_recusa} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-zinc-500">
                      {formatDate(u.criado_em || u.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <ActionTooltip label="Editar perfil do usuário">
                          <Button
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => setEditingUser(u)}
                            className="whitespace-nowrap px-2.5 py-1.5 text-xs"
                          >
                            <Pencil size={13} /> Editar
                          </Button>
                        </ActionTooltip>
                        {currentStatus !== 'Aprovado' && (
                          <ActionTooltip
                            label={
                              currentStatus === 'Recusado'
                                ? 'Reaprovar cadastro recusado'
                                : 'Aprovar acesso'
                            }
                          >
                            <Button
                              variant="primary"
                              loading={isBusy}
                              onClick={() =>
                                setConfirm({ kind: 'status', user: u, nextStatus: 'Aprovado' })
                              }
                              className="whitespace-nowrap px-2.5 py-1.5 text-xs"
                            >
                              <Check size={13} /> Aprovar
                            </Button>
                          </ActionTooltip>
                        )}
                        {currentStatus === 'Pendente' && (
                          <ActionTooltip label="Recusar solicitação de cadastro">
                            <Button
                              variant="ghost"
                              disabled={isSelf || isBusy}
                              onClick={() => {
                                setRejectReason(u.motivo_recusa ?? '')
                                setRejectingUser(u)
                              }}
                              className="whitespace-nowrap px-2.5 py-1.5 text-xs text-orange-400 hover:text-orange-300"
                            >
                              <XCircle size={13} /> Recusar
                            </Button>
                          </ActionTooltip>
                        )}
                        {currentStatus === 'Aprovado' && (
                          <ActionTooltip
                            label={
                              isSelf
                                ? 'Você não pode bloquear sua própria conta Master'
                                : 'Bloquear usuário'
                            }
                          >
                            <Button
                              variant="ghost"
                              disabled={isSelf || isBusy}
                              onClick={() =>
                                setConfirm({ kind: 'status', user: u, nextStatus: 'Bloqueado' })
                              }
                              className="whitespace-nowrap px-2.5 py-1.5 text-xs text-red-400 hover:text-red-300"
                            >
                              <Ban size={13} /> Bloquear
                            </Button>
                          </ActionTooltip>
                        )}
                        {!isSelf && (
                          <ActionTooltip label="Excluir usuário definitivamente">
                            <Button
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => setConfirm({ kind: 'delete', user: u })}
                              className="whitespace-nowrap px-2 py-1.5 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
                              aria-label="Excluir usuário definitivamente"
                            >
                              <Trash2 size={13} /> Excluir
                            </Button>
                          </ActionTooltip>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {visibleRows.length === 0 && (
            <EmptyState text="Nenhum usuário encontrado para o filtro selecionado." />
          )}
        </div>
      )}

      {creatingClient && (
        <NewClientModal
          onClose={() => setCreatingClient(false)}
          onSaved={() => {
            setFeedback(
              'Acesso criado com a senha padrão inicial 12345678. O cliente definirá nova senha e PIN no primeiro acesso.',
            )
            load()
          }}
        />
      )}

      {editingUser && (
        <EditUserModal
          user={editingUser}
          isSelf={editingUser.id === me?.id}
          companies={companies}
          onClose={() => setEditingUser(null)}
          onSaved={(companyChanged, userLabel) => {
            setFeedback(
              companyChanged
                ? `Perfil de ${userLabel} atualizado. Os painéis automáticos da nova empresa já foram vinculados.`
                : `Perfil de ${userLabel} atualizado com sucesso.`,
            )
            load()
          }}
        />
      )}

      {rejectingUser && (
        <Modal
          title="Recusar Solicitação de Cadastro"
          onClose={() => {
            if (!busyId) {
              setRejectingUser(null)
              setRejectReason('')
            }
          }}
        >
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">
              Tem certeza que deseja recusar o cadastro de{' '}
              <strong className="text-zinc-100">
                {rejectingUser.nome || rejectingUser.full_name || rejectingUser.email}
              </strong>{' '}
              ({rejectingUser.email})?
            </p>
            <div>
              <label className="mb-1.5 block text-sm text-zinc-300">
                Motivo da recusa (opcional/recomendado)
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Informe o motivo da recusa que será exibido ao usuário..."
                className={inputCls}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => {
                  setRejectingUser(null)
                  setRejectReason('')
                }}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={Boolean(busyId)}
                onClick={confirmRejectUser}
              >
                Confirmar Recusa
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {confirmProps && (
        <ConfirmActionModal
          open={Boolean(confirm)}
          title={confirmProps.title}
          description={confirmProps.description}
          confirmLabel={confirmProps.confirmLabel}
          variant={confirmProps.variant}
          loading={Boolean(busyId)}
          onConfirm={executeConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  )
}
