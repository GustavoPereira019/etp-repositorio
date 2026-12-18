import { useState, type FormEvent } from 'react'
import { createClient } from '@supabase/supabase-js'
import { CheckCircle2, ShieldAlert, UserPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { translateError } from '../lib/errorTranslator'
import { useAuth } from '../contexts/AuthContext'
import { Button, ErrorBox, Field, Modal, inputCls } from './ui'

export const DEFAULT_INITIAL_PASSWORD = '12345678'

const ALREADY_REGISTERED = 'Este e-mail já possui cadastro.'

/** Cliente temporário: não persiste sessão, para não deslogar o Master ao criar o usuário. */
function createTempClient() {
  return createClient(
    import.meta.env.VITE_SUPABASE_URL as string,
    import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  )
}

export default function NewClientModal({
  onClose,
  onSaved,
}: {
  onClose: () => void
  onSaved: () => void
}) {
  const { profile } = useAuth()
  const isMaster = profile?.papel === 'Master' && profile?.status_acesso === 'Aprovado'

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [nomeEmpresa, setNomeEmpresa] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdEmail, setCreatedEmail] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!isMaster) return
    setError(null)

    const cleanNome = nome.trim()
    const cleanEmail = email.trim().toLowerCase()
    const cleanEmpresa = nomeEmpresa.trim()

    if (!cleanNome || !cleanEmail) {
      setError('Informe o nome completo e o e-mail do cliente.')
      return
    }

    setSaving(true)
    try {
      const tempSupabase = createTempClient()
      const { data, error: signUpError } = await tempSupabase.auth.signUp({
        email: cleanEmail,
        password: DEFAULT_INITIAL_PASSWORD,
        options: { data: { nome: cleanNome, nome_empresa: cleanEmpresa } },
      })

      if (signUpError) {
        console.error('[NewClientModal] Erro no signUp do cliente:', signUpError)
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
        console.error('[NewClientModal] signUp sem usuário retornado:', data)
        setError('Não foi possível criar o acesso. Tente novamente.')
        return
      }

      // E-mail já cadastrado: com confirmação ativa o Supabase devolve usuário sem identities
      if (Array.isArray(newUser.identities) && newUser.identities.length === 0) {
        console.error('[NewClientModal] E-mail já cadastrado (identities vazio):', newUser)
        setError(ALREADY_REGISTERED)
        return
      }

      // Cliente principal (logado como Master) grava o perfil
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: newUser.id,
        nome: cleanNome,
        full_name: cleanNome,
        email: cleanEmail,
        nome_empresa: cleanEmpresa || null,
        papel: 'Comum',
        role: 'client',
        status_acesso: 'Aprovado',
        is_active: true,
        primeiro_acesso: true,
      })

      if (profileError) {
        console.error('[NewClientModal] Erro ao gravar perfil em profiles:', profileError)
        setError(translateError(profileError))
        return
      }

      setCreatedEmail(cleanEmail)
      onSaved()
    } catch (err) {
      console.error('[NewClientModal] Exceção ao criar cliente:', err)
      setError(translateError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Novo Cliente" onClose={onClose}>
      {!isMaster ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            <ShieldAlert size={20} className="mt-0.5 shrink-0 text-amber-400" />
            <div>
              <p className="font-medium">Ação exclusiva do Master</p>
              <p className="mt-1 text-amber-200/80">
                Apenas usuários com perfil Master podem criar novos acessos.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="primary" onClick={onClose}>
              Entendi
            </Button>
          </div>
        </div>
      ) : createdEmail ? (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-medium">Acesso criado com sucesso!</p>
              <p className="mt-1 text-emerald-200/80">
                O acesso de <strong className="text-emerald-100">{createdEmail}</strong> foi criado
                com a senha padrão inicial{' '}
                <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-emerald-100">
                  {DEFAULT_INITIAL_PASSWORD}
                </code>
                . No primeiro login, o cliente deverá criar uma nova senha e cadastrar o PIN de 6
                dígitos.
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
            O acesso será criado com a senha padrão inicial{' '}
            <code className="font-mono text-zinc-200">{DEFAULT_INITIAL_PASSWORD}</code>. No primeiro
            login, o cliente deverá criar uma nova senha e cadastrar o PIN de 6 dígitos.
          </p>
          <Field label="Nome Completo">
            <input
              required
              className={inputCls}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome do cliente"
            />
          </Field>
          <Field label="E-mail">
            <input
              required
              type="email"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="cliente@empresa.com"
            />
          </Field>
          <Field label="Nome da Empresa (opcional)">
            <input
              className={inputCls}
              value={nomeEmpresa}
              onChange={(e) => setNomeEmpresa(e.target.value)}
              placeholder="Nome da empresa"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              <UserPlus size={15} /> Criar Acesso
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
