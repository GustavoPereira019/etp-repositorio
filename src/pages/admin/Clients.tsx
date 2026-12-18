import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { createClient } from '@supabase/supabase-js'
import { Check, CheckCircle2, Copy, Pencil, RefreshCw, UserPlus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { Profile } from '../../contexts/AuthContext'
import type { StatusAcesso } from '../../types'
import { Button, EmptyState, ErrorBox, Field, Modal, Spinner, inputCls } from '../../components/ui'
import ActionTooltip from '../../components/ActionTooltip'
import ConfirmActionModal from '../../components/ConfirmActionModal'

const DEFAULT_INITIAL_PASSWORD = '12345678'
const ALREADY_REGISTERED = 'Este e-mail já possui cadastro.'

function createTempClient() {
  return createClient(
    import.meta.env.VITE_SUPABASE_URL as string,
    import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  )
}

function AccessBadge({ status }: { status: StatusAcesso | null | undefined }) {
  if (status === 'Aprovado') {
    return (
      <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Aprovado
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

function AdminCreateUserModal({
  company,
  onClose,
  onSaved,
}: {
  company: string
  onClose: () => void
  onSaved: () => void
}) {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdEmail, setCreatedEmail] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const cleanNome = nome.trim()
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanNome || !cleanEmail) {
      setError('Informe o nome completo e o e-mail do usuário.')
      return
    }

    setSaving(true)
    try {
      const tempSupabase = createTempClient()
      const { data, error: signUpError } = await tempSupabase.auth.signUp({
        email: cleanEmail,
        password: DEFAULT_INITIAL_PASSWORD,
        options: { data: { nome: cleanNome, nome_empresa: company } },
      })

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

      const newUser = data.user
      if (!newUser?.id) {
        console.error('[AdminCreateUserModal] signUp sem usuário:', data)
        setError('Não foi possível criar o usuário. Tente novamente.')
        return
      }

      if (Array.isArray(newUser.identities) && newUser.identities.length === 0) {
        console.error('[AdminCreateUserModal] E-mail já cadastrado (identities vazio):', newUser)
        setError(ALREADY_REGISTERED)
        return
      }

      const { error: rpcError } = await supabase.rpc('admin_cadastrar_usuario_empresa', {
        p_user_id: newUser.id,
        p_nome: cleanNome,
        p_email: cleanEmail,
      })

      if (rpcError) {
        console.error('[AdminCreateUserModal] Erro no RPC admin_cadastrar_usuario_empresa:', rpcError)
        setError(translateError(rpcError))
        return
      }

      setCreatedEmail(cleanEmail)
      onSaved()
    } catch (err) {
      console.error('[AdminCreateUserModal] Exceção ao cadastrar usuário:', err)
      setError(translateError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Cadastrar Usuário da Empresa" onClose={onClose}>
      {createdEmail ? (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-medium">Usuário cadastrado com sucesso!</p>
              <p className="mt-1 text-emerald-200/80">
                O acesso de <strong className="text-emerald-100">{createdEmail}</strong> foi criado
                na empresa <strong className="text-emerald-100">{company}</strong> com papel{' '}
                <strong>Comum</strong> e senha padrão inicial{' '}
                <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-emerald-100">
                  {DEFAULT_INITIAL_PASSWORD}
                </code>
                . No primeiro login, o usuário deverá definir nova senha e PIN de 6 dígitos.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="primary" onClick={onClose}>
              Concluir
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ErrorBox message={error} />
          <p className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-400">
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
          <Field label="Empresa" hint="Vinculada automaticamente à sua conta de administrador.">
            <input
              disabled
              readOnly
              value={company}
              className={`${inputCls} cursor-not-allowed opacity-60`}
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
      )}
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
              Tem certeza que deseja salvar os dados e <strong className="text-red-300">bloquear</strong>{' '}
              o acesso de <strong className="text-zinc-200">{nome.trim()}</strong> ({user.email})?
              O usuário perderá acesso imediato ao portal.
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

export default function Clients({ company }: { company: string }) {
  const [rows, setRows] = useState<Profile[] | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editingUser, setEditingUser] = useState<Profile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const { data, error: err } = await supabase
      .from('profiles')
      .select('*')
      .eq('nome_empresa', company)
      .order('criado_em', { ascending: false })

    if (err) {
      setError(translateError(err))
      return
    }
    setRows((data ?? []) as Profile[])
  }, [company])

  useEffect(() => {
    load()
  }, [load])

  async function copyEmail(user: Profile) {
    try {
      await navigator.clipboard.writeText(user.email)
      setCopiedId(user.id)
      setTimeout(() => setCopiedId((prev) => (prev === user.id ? null : prev)), 1500)
    } catch {
      /* ignora */
    }
  }

  return (
    <div className="space-y-6">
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
                const canEdit = papel === 'Comum'
                return (
                  <tr key={u.id} className="hover:bg-zinc-900/40">
                    <td className="max-w-[180px] truncate px-3 py-3 font-medium">
                      {u.nome || u.full_name || '—'}
                    </td>
                    <td className="px-3 py-3 text-zinc-400">
                      <div className="flex items-center gap-1">
                        <ActionTooltip label={u.email}>
                          <span className="max-w-[220px] truncate">{u.email}</span>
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
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        {canEdit && (
                          <ActionTooltip label="Editar dados do usuário">
                            <Button
                              variant="ghost"
                              onClick={() => setEditingUser(u)}
                              className="whitespace-nowrap px-2.5 py-1.5 text-xs"
                            >
                              <Pencil size={13} /> Editar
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
          {rows.length === 0 && (
            <EmptyState text="Nenhum usuário cadastrado nesta empresa." />
          )}
        </div>
      )}

      {creating && (
        <AdminCreateUserModal
          company={company}
          onClose={() => setCreating(false)}
          onSaved={load}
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
    </div>
  )
}
