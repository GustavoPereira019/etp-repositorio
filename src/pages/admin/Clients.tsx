import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { createClient } from '@supabase/supabase-js'
import {
  AlertTriangle,
  Ban,
  Building2,
  Check,
  Copy,
  Pencil,
  RefreshCw,
  Trash2,
  Unlock,
  UserPlus,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import { useAuth, type Profile } from '../../contexts/AuthContext'
import type { SolicitacaoExclusaoUsuarioRow, StatusAcesso } from '../../types'
import { Button, EmptyState, ErrorBox, Field, Modal, Spinner, inputCls } from '../../components/ui'
import ActionTooltip from '../../components/ActionTooltip'
import ConfirmActionModal from '../../components/ConfirmActionModal'

const DEFAULT_INITIAL_PASSWORD = '12345678'
const ALREADY_REGISTERED = 'Este e-mail já possui cadastro.'

/** Cliente temporário idêntico ao do Master: não persiste sessão para não deslogar o Admin. */
function createTempClient() {
  return createClient(
    import.meta.env.VITE_SUPABASE_URL as string,
    import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  )
}

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(iso),
    )
  } catch {
    return '—'
  }
}

function AccessBadge({ status }: { status: StatusAcesso | null | undefined }) {
  if (status === 'Aprovado') {
    return (
      <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Aprovado
      </span>
    )
  }
  if (status === 'Recusado') {
    return (
      <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/10 px-2.5 py-0.5 text-xs text-orange-300">
        <span className="h-1.5 w-1.5 rounded-full bg-orange-400" /> Recusado
      </span>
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

function DeleteReqBadge({ status }: { status: SolicitacaoExclusaoUsuarioRow['status'] }) {
  if (status === 'Aprovado') {
    return (
      <span className="inline-flex whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
        Aprovado
      </span>
    )
  }
  if (status === 'Recusado') {
    return (
      <span className="inline-flex whitespace-nowrap rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-xs text-red-300">
        Recusado
      </span>
    )
  }
  return (
    <span className="inline-flex whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-300">
      Pendente
    </span>
  )
}

function AdminCreateUserModal({
  company,
  onClose,
  onSaved,
}: {
  company: string
  onClose: () => void
  onSaved: (nome: string, email: string) => void
}) {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const nomeLimpo = nome.trim()
    const emailLimpo = email.trim().toLowerCase()
    if (!nomeLimpo || !emailLimpo) {
      setError('Informe o nome completo e o e-mail do usuário.')
      return
    }

    setSaving(true)
    try {
      // Passo 1: cria o usuário no Supabase Auth usando cliente temporário (sem deslogar o Admin)
      const tempSupabase = createTempClient()
      const { data, error: signUpError } = await tempSupabase.auth.signUp({
        email: emailLimpo,
        password: DEFAULT_INITIAL_PASSWORD,
        options: {
          data: {
            nome: nomeLimpo,
            nome_empresa: company,
          },
        },
      })

      // Passo 2: valida erros de cadastro e e-mail já existente
      if (signUpError) {
        console.error('[AdminCreateUserModal] Erro no signUp:', signUpError)
        const msg = signUpError.message.toLowerCase()
        setError(
          msg.includes('already') || msg.includes('registered')
            ? ALREADY_REGISTERED
            : translateError(signUpError),
        )
        return
      }

      if (!data.user?.id) {
        console.error('[AdminCreateUserModal] signUp sem usuário retornado:', data)
        setError('Não foi possível criar o usuário. Tente novamente.')
        return
      }

      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        console.error('[AdminCreateUserModal] E-mail já cadastrado (identities vazio):', data.user)
        setError(ALREADY_REGISTERED)
        return
      }

      // Passo 3: vincula/atualiza o perfil via RPC segura do Admin
      const { error: rpcError } = await supabase.rpc('admin_cadastrar_usuario_empresa', {
        p_user_id: data.user.id,
        p_nome: nomeLimpo,
        p_email: emailLimpo,
      })

      // Passo 4: exibe rpcError.message para diagnóstico claro
      if (rpcError) {
        console.error('Erro RPC admin:', rpcError)
        setError(rpcError.message || translateError(rpcError))
        return
      }

      // Passo 5: fecha modal, atualiza listagem e exibe confirmação
      onSaved(nomeLimpo, emailLimpo)
      onClose()
    } catch (err) {
      console.error('[AdminCreateUserModal] Exceção ao cadastrar usuário:', err)
      setError(translateError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Cadastrar Usuário da Empresa" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs">
          <span className="text-zinc-400">Empresa vinculada automaticamente:</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-brand">
            <Building2 size={13} /> {company}
          </span>
        </div>
        <p className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 text-xs text-zinc-400">
          O usuário será criado com papel <strong className="text-zinc-200">Comum</strong> e senha
          inicial padrão <code className="font-mono text-zinc-200">{DEFAULT_INITIAL_PASSWORD}</code>.
          No primeiro login, ele trocará a senha e cadastrará o PIN de 6 dígitos.
        </p>
        <Field label="Nome Completo">
          <input
            required
            className={inputCls}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome do colaborador"
          />
        </Field>
        <Field label="E-mail">
          <input
            required
            type="email"
            className={inputCls}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="colaborador@empresa.com"
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            <UserPlus size={15} /> Cadastrar Usuário
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function AdminEditUserModal({
  user,
  company,
  onClose,
  onSaved,
}: {
  user: Profile
  company: string
  onClose: () => void
  onSaved: (label: string) => void
}) {
  const [nome, setNome] = useState(user.nome || user.full_name || '')
  const [statusAcesso, setStatusAcesso] = useState<'Aprovado' | 'Bloqueado'>(
    user.status_acesso === 'Bloqueado' ? 'Bloqueado' : 'Aprovado',
  )
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!nome.trim()) {
      setError('Informe o nome completo do usuário.')
      return
    }
    setConfirmOpen(true)
  }

  async function executeUpdate() {
    setSaving(true)
    setError(null)
    const cleanNome = nome.trim()
    const { error: rpcError } = await supabase.rpc('admin_editar_usuario_empresa', {
      p_user_id: user.id,
      p_nome: cleanNome,
      p_status_acesso: statusAcesso,
    })
    setSaving(false)
    setConfirmOpen(false)

    if (rpcError) {
      console.error('[AdminEditUserModal] Erro ao chamar admin_editar_usuario_empresa:', rpcError)
      setError(translateError(rpcError))
      return
    }

    onSaved(cleanNome || user.email)
    onClose()
  }

  const isBlocking = statusAcesso === 'Bloqueado'

  return (
    <>
      <Modal title="Editar Usuário da Empresa" onClose={onClose}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBox message={error} />

          <Field label="Nome Completo">
            <input
              required
              className={inputCls}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome completo"
            />
          </Field>

          <Field label="Status de Acesso">
            <select
              className={inputCls}
              value={statusAcesso}
              onChange={(e) => setStatusAcesso(e.target.value as 'Aprovado' | 'Bloqueado')}
            >
              <option value="Aprovado">Aprovado</option>
              <option value="Bloqueado">Bloqueado</option>
            </select>
          </Field>

          <Field label="E-mail">
            <input
              disabled
              readOnly
              value={user.email}
              className={`${inputCls} cursor-not-allowed opacity-60`}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Empresa">
              <input
                disabled
                readOnly
                value={company}
                className={`${inputCls} cursor-not-allowed opacity-60`}
              />
            </Field>
            <Field label="Papel">
              <input
                disabled
                readOnly
                value="Comum"
                className={`${inputCls} cursor-not-allowed opacity-60`}
              />
            </Field>
          </div>

          <p className="text-xs text-zinc-500">
            Somente o Master pode alterar a empresa ou promover o papel de um usuário.
          </p>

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

      <ConfirmActionModal
        open={confirmOpen}
        title={isBlocking ? 'Bloquear usuário da empresa?' : 'Confirmar alteração de dados?'}
        description={
          isBlocking ? (
            <>
              Tem certeza que deseja salvar os dados e{' '}
              <strong className="text-red-300">bloquear</strong> o acesso de{' '}
              <strong className="text-zinc-200">{nome.trim()}</strong> ({user.email})? O usuário
              perderá acesso imediato ao portal.
            </>
          ) : (
            <>
              Tem certeza que deseja atualizar os dados de{' '}
              <strong className="text-zinc-200">{nome.trim()}</strong> ({user.email}) com status{' '}
              <strong className="text-zinc-100">{statusAcesso}</strong>?
            </>
          )
        }
        confirmLabel={isBlocking ? 'Sim, bloquear usuário' : 'Sim, salvar alterações'}
        variant={isBlocking ? 'destructive' : 'primary'}
        loading={saving}
        onConfirm={executeUpdate}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  )
}

function RequestDeleteUserModal({
  user,
  company,
  adminId,
  onClose,
  onSubmitted,
}: {
  user: Profile
  company: string
  adminId: string
  onClose: () => void
  onSubmitted: (msg: string) => void
}) {
  const targetName = user.nome || user.full_name || user.email
  const alreadyBlocked = user.status_acesso === 'Bloqueado'
  const [motivo, setMotivo] = useState('')
  const [blockNow, setBlockNow] = useState(!alreadyBlocked)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const cleanMotivo = motivo.trim()
    if (!cleanMotivo) {
      setError('Informe o motivo da solicitação de exclusão.')
      return
    }

    setSaving(true)
    try {
      // Evita duplicar solicitação pendente para o mesmo usuário
      const { data: existing, error: checkErr } = await supabase
        .from('solicitacoes_exclusao_usuario')
        .select('id')
        .eq('target_user_id', user.id)
        .eq('status', 'Pendente')
        .maybeSingle()

      if (checkErr) {
        setError(translateError(checkErr))
        return
      }
      if (existing) {
        setError('Já existe uma solicitação de exclusão pendente para este usuário.')
        return
      }

      const { error: insertErr } = await supabase.from('solicitacoes_exclusao_usuario').insert({
        admin_id: adminId,
        target_user_id: user.id,
        target_nome: targetName,
        target_email: user.email,
        nome_empresa: company,
        motivo: cleanMotivo,
        status: 'Pendente',
      })

      if (insertErr) {
        console.error('[RequestDeleteUserModal] Erro ao inserir solicitação de exclusão:', insertErr)
        setError(translateError(insertErr))
        return
      }

      if (blockNow && !alreadyBlocked) {
        await supabase.rpc('admin_editar_usuario_empresa', {
          p_user_id: user.id,
          p_nome: targetName,
          p_status_acesso: 'Bloqueado',
        })
      }

      onSubmitted(
        blockNow && !alreadyBlocked
          ? `Solicitação de exclusão de ${targetName} enviada ao Master e acesso bloqueado imediatamente.`
          : `Solicitação de exclusão de ${targetName} enviada ao Master para análise.`,
      )
      onClose()
    } catch (err) {
      console.error('[RequestDeleteUserModal] Exceção ao solicitar exclusão:', err)
      setError(translateError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Solicitar Exclusão de Usuário" onClose={() => !saving && onClose()}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 text-sm">
          <p className="font-medium text-zinc-100">{targetName}</p>
          <p className="text-xs text-zinc-400">{user.email}</p>
        </div>

        <Field label="Motivo da exclusão (obrigatório)">
          <textarea
            required
            rows={3}
            className={inputCls}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ex: Colaborador desligado da empresa..."
          />
        </Field>

        {!alreadyBlocked && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200">
            <input
              type="checkbox"
              className="mt-0.5 accent-amber-400"
              checked={blockNow}
              onChange={(e) => setBlockNow(e.target.checked)}
            />
            <span>
              <strong>Bloquear acesso imediatamente</strong> enquanto aguarda o Master concluir a
              exclusão definitiva.
            </span>
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" disabled={saving} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" loading={saving}>
            <Trash2 size={14} /> Enviar Solicitação
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Clients({ company }: { company: string }) {
  const { profile: me } = useAuth()
  const [rows, setRows] = useState<Profile[] | null>(null)
  const [deleteRequests, setDeleteRequests] = useState<SolicitacaoExclusaoUsuarioRow[] | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editingUser, setEditingUser] = useState<Profile | null>(null)
  const [deletingUser, setDeletingUser] = useState<Profile | null>(null)
  const [togglingUser, setTogglingUser] = useState<{
    user: Profile
    nextStatus: 'Aprovado' | 'Bloqueado'
  } | null>(null)
  const [busyToggle, setBusyToggle] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const [uRes, dRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('*')
        .eq('nome_empresa', company)
        .order('criado_em', { ascending: false }),
      supabase
        .from('solicitacoes_exclusao_usuario')
        .select('*')
        .eq('nome_empresa', company)
        .order('created_at', { ascending: false }),
    ])

    const err = uRes.error || dRes.error
    if (err) {
      setError(translateError(err))
      return
    }
    setRows((uRes.data ?? []) as Profile[])
    setDeleteRequests((dRes.data ?? []) as SolicitacaoExclusaoUsuarioRow[])
  }, [company])

  useEffect(() => {
    load()
  }, [load])

  const pendingDeleteUserIds = useMemo(() => {
    const set = new Set<string>()
    for (const r of deleteRequests ?? []) {
      if (r.status === 'Pendente') set.add(r.target_user_id)
    }
    return set
  }, [deleteRequests])

  async function copyEmail(user: Profile) {
    try {
      await navigator.clipboard.writeText(user.email)
      setCopiedId(user.id)
      setTimeout(() => setCopiedId((prev) => (prev === user.id ? null : prev)), 1500)
    } catch {
      /* ignora */
    }
  }

  async function confirmToggleStatus() {
    if (!togglingUser) return
    const { user, nextStatus } = togglingUser
    setBusyToggle(true)
    setError(null)
    setFeedback(null)

    const userName = user.nome || user.full_name || user.email
    const { error: rpcErr } = await supabase.rpc('admin_editar_usuario_empresa', {
      p_user_id: user.id,
      p_nome: userName,
      p_status_acesso: nextStatus,
    })

    setBusyToggle(false)
    setTogglingUser(null)
    if (rpcErr) {
      console.error('[Clients] Erro ao bloquear/desbloquear usuário:', rpcErr)
      setError(translateError(rpcErr))
      return
    }
    setFeedback(
      nextStatus === 'Bloqueado'
        ? `Acesso de ${userName} bloqueado com sucesso.`
        : `Acesso de ${userName} desbloqueado com sucesso.`,
    )
    load()
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Usuários da Empresa</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Colaboradores vinculados a <strong className="text-zinc-200">{company}</strong>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ActionTooltip label="Atualizar lista de usuários">
            <Button onClick={load}>
              <RefreshCw size={15} /> Atualizar
            </Button>
          </ActionTooltip>
          <ActionTooltip label="Cadastrar novo usuário comum na empresa">
            <Button variant="primary" onClick={() => setCreating(true)}>
              <UserPlus size={16} /> Cadastrar Usuário
            </Button>
          </ActionTooltip>
        </div>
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
                <th className="px-3 py-3">Nome</th>
                <th className="px-3 py-3">E-mail</th>
                <th className="px-3 py-3">Papel</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 whitespace-nowrap">Primeiro Acesso</th>
                <th className="px-3 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {rows.map((u) => {
                const papel = u.papel ?? (u.role === 'admin' ? 'Admin' : 'Comum')
                const canManage = papel === 'Comum'
                const isBlocked = u.status_acesso === 'Bloqueado'
                const hasPendingDelete = pendingDeleteUserIds.has(u.id)

                return (
                  <tr key={u.id} className="hover:bg-zinc-900/40">
                    <td className="max-w-[160px] truncate px-3 py-3 font-medium">
                      {u.nome || u.full_name || '—'}
                    </td>
                    <td className="px-3 py-3 text-zinc-400">
                      <div className="flex items-center gap-1">
                        <ActionTooltip label={u.email}>
                          <span className="max-w-[200px] truncate">{u.email}</span>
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
                    <td className="px-3 py-3">
                      <span className="inline-flex whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-800/70 px-2 py-0.5 text-xs font-medium text-zinc-300">
                        {papel}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <AccessBadge status={u.status_acesso} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs">
                      {u.primeiro_acesso ? (
                        <span className="text-amber-300">Aguardando 1º login</span>
                      ) : (
                        <span className="text-emerald-300">Concluído</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                        {canManage && (
                          <>
                            <ActionTooltip label="Editar dados do usuário">
                              <Button
                                variant="ghost"
                                onClick={() => setEditingUser(u)}
                                className="whitespace-nowrap px-2 py-1.5 text-xs"
                              >
                                <Pencil size={13} /> Editar
                              </Button>
                            </ActionTooltip>

                            <ActionTooltip
                              label={isBlocked ? 'Desbloquear usuário' : 'Bloquear usuário'}
                            >
                              <Button
                                variant="ghost"
                                onClick={() =>
                                  setTogglingUser({
                                    user: u,
                                    nextStatus: isBlocked ? 'Aprovado' : 'Bloqueado',
                                  })
                                }
                                className={`whitespace-nowrap px-2 py-1.5 text-xs ${
                                  isBlocked
                                    ? 'text-emerald-400 hover:text-emerald-300'
                                    : 'text-amber-400 hover:text-amber-300'
                                }`}
                              >
                                {isBlocked ? (
                                  <>
                                    <Unlock size={13} /> Desbloquear
                                  </>
                                ) : (
                                  <>
                                    <Ban size={13} /> Bloquear
                                  </>
                                )}
                              </Button>
                            </ActionTooltip>

                            <ActionTooltip
                              label={
                                hasPendingDelete
                                  ? 'Já existe uma solicitação de exclusão pendente para este usuário'
                                  : 'Solicitar exclusão do usuário ao Master'
                              }
                            >
                              <Button
                                variant="ghost"
                                disabled={hasPendingDelete}
                                onClick={() => setDeletingUser(u)}
                                className="whitespace-nowrap px-2 py-1.5 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
                              >
                                <Trash2 size={13} /> Solicitar Exclusão
                              </Button>
                            </ActionTooltip>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {rows.length === 0 && (
            <EmptyState text="Nenhum usuário cadastrado nesta empresa." />
          )}
        </div>
      )}

      {/* Card compacto: Solicitações de Exclusão Enviadas */}
      {deleteRequests && deleteRequests.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Solicitações de Exclusão Enviadas
            </h2>
            <p className="text-xs text-zinc-400">
              Acompanhe os pedidos de exclusão definitiva enviados ao Master.
            </p>
          </div>
          <div className="divide-y divide-zinc-800">
            {deleteRequests.map((r) => (
              <div key={r.id} className="space-y-1.5 py-3 first:pt-1 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium text-zinc-100">{r.target_nome}</span>
                    <span className="text-xs text-zinc-400">({r.target_email})</span>
                    <DeleteReqBadge status={r.status} />
                  </div>
                  <span className="text-xs text-zinc-500">{formatDate(r.created_at)}</span>
                </div>
                <p className="text-xs text-zinc-400">Motivo: {r.motivo}</p>
                {r.observacao_master?.trim() && (
                  <p className="flex items-center gap-1.5 text-xs text-red-300">
                    <AlertTriangle size={12} className="shrink-0" />
                    Observação do Master: {r.observacao_master}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {creating && (
        <AdminCreateUserModal
          company={company}
          onClose={() => setCreating(false)}
          onSaved={(userName, userEmail) => {
            setFeedback(
              `Usuário ${userName} (${userEmail}) cadastrado em ${company} com papel Comum e senha inicial 12345678.`,
            )
            load()
          }}
        />
      )}

      {editingUser && (
        <AdminEditUserModal
          user={editingUser}
          company={company}
          onClose={() => setEditingUser(null)}
          onSaved={(label) => {
            setFeedback(`Dados de ${label} atualizados com sucesso.`)
            load()
          }}
        />
      )}

      {deletingUser && me && (
        <RequestDeleteUserModal
          user={deletingUser}
          company={company}
          adminId={me.id}
          onClose={() => setDeletingUser(null)}
          onSubmitted={(msg) => {
            setFeedback(msg)
            load()
          }}
        />
      )}

      {togglingUser && (
        <ConfirmActionModal
          open={Boolean(togglingUser)}
          title={
            togglingUser.nextStatus === 'Bloqueado'
              ? 'Bloquear usuário da empresa?'
              : 'Desbloquear usuário da empresa?'
          }
          description={
            togglingUser.nextStatus === 'Bloqueado' ? (
              <>
                Tem certeza que deseja bloquear o acesso de{' '}
                <strong className="text-zinc-200">
                  {togglingUser.user.nome || togglingUser.user.full_name || togglingUser.user.email}
                </strong>{' '}
                ({togglingUser.user.email})? O usuário perderá acesso imediato ao portal.
              </>
            ) : (
              <>
                Tem certeza que deseja desbloquear o acesso de{' '}
                <strong className="text-zinc-200">
                  {togglingUser.user.nome || togglingUser.user.full_name || togglingUser.user.email}
                </strong>{' '}
                ({togglingUser.user.email})?
              </>
            )
          }
          confirmLabel={
            togglingUser.nextStatus === 'Bloqueado' ? 'Sim, bloquear' : 'Sim, desbloquear'
          }
          variant={togglingUser.nextStatus === 'Bloqueado' ? 'destructive' : 'primary'}
          loading={busyToggle}
          onConfirm={confirmToggleStatus}
          onCancel={() => setTogglingUser(null)}
        />
      )}
    </div>
  )
}
