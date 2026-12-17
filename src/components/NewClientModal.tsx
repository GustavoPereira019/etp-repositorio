import { useState, type FormEvent } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { CheckCircle2, Mail, ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { translateError } from '../lib/errorTranslator'
import { useAuth } from '../contexts/AuthContext'
import { Button, ErrorBox, Field, Modal, inputCls } from './ui'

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
  const [invitedEmail, setInvitedEmail] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!isMaster) return
    setError(null)

    const cleanNome = nome.trim()
    const cleanEmail = email.trim().toLowerCase()
    const cleanEmpresa = nomeEmpresa.trim()

    if (!cleanNome) {
      setError('Informe o nome completo do cliente.')
      return
    }
    if (!cleanEmail) {
      setError('Informe um e-mail válido.')
      return
    }

    setSaving(true)
    try {
      const { data, error: fnError } = await supabase.functions.invoke('admin-create-user', {
        body: {
          nome: cleanNome,
          email: cleanEmail,
          nome_empresa: cleanEmpresa || null,
        },
      })

      if (fnError) {
        let serverDetail: unknown = null
        if (fnError instanceof FunctionsHttpError) {
          try {
            serverDetail = await fnError.context.json()
          } catch {
            try {
              serverDetail = await fnError.context.text()
            } catch {
              /* ignora */
            }
          }
        }
        console.error('[NewClientModal] Erro ao invocar admin-create-user:', {
          error: fnError,
          serverDetail,
        })
        const rawErr =
          serverDetail && typeof serverDetail === 'object' && 'error' in serverDetail
            ? (serverDetail as { error: unknown }).error
            : fnError
        setError(translateError(rawErr))
        return
      }

      if (data && typeof data === 'object' && 'error' in data && data.error) {
        console.error('[NewClientModal] Erro retornado por admin-create-user:', data)
        setError(translateError((data as { error: unknown }).error))
        return
      }

      setInvitedEmail(cleanEmail)
      onSaved()
    } catch (err) {
      console.error('[NewClientModal] Exceção ao enviar convite via admin-create-user:', err)
      setError(translateError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Novo Cliente / Convidar Acesso" onClose={onClose}>
      {!isMaster ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            <ShieldAlert size={20} className="mt-0.5 shrink-0 text-amber-400" />
            <div>
              <p className="font-medium">Ação exclusiva do Master</p>
              <p className="mt-1 text-amber-200/80">
                Apenas usuários com perfil Master podem convidar novos clientes.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="primary" onClick={onClose}>
              Entendi
            </Button>
          </div>
        </div>
      ) : invitedEmail ? (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-medium">Convite enviado por e-mail!</p>
              <p className="mt-1 text-emerald-200/80">
                Um e-mail de convite foi enviado para{' '}
                <strong className="text-emerald-100">{invitedEmail}</strong> com o link para o
                cliente definir a própria senha e cadastrar o PIN de segurança de 6 dígitos.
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
          <p className="text-xs text-zinc-400">
            O cliente receberá um e-mail de convite seguro para criar a própria senha e cadastrar o
            PIN de 6 dígitos no primeiro acesso.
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
              <Mail size={15} /> Enviar Convite
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
