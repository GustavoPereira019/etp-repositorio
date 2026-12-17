import { useState, type FormEvent } from 'react'
import { ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { translateError, validatePin } from '../lib/errorTranslator'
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
  const [nomeEmpresa, setNomeEmpresa] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [pin, setPin] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!isMaster) return
    setError(null)

    const cleanEmail = email.trim().toLowerCase()
    const cleanNome = nome.trim()
    const cleanEmpresa = nomeEmpresa.trim() || null
    const cleanPin = pin.trim() || null

    if (senha.length < 8) {
      setError('A senha inicial deve ter ao menos 8 caracteres.')
      return
    }
    if (cleanPin) {
      const pinErr = validatePin(cleanPin)
      if (pinErr) {
        setError(pinErr)
        return
      }
    }

    setSaving(true)
    try {
      const { error: rpcError } = await supabase.rpc('master_criar_usuario_acesso', {
        p_nome: cleanNome,
        p_email: cleanEmail,
        p_senha: senha,
        p_nome_empresa: cleanEmpresa,
        p_papel: 'Comum',
        p_pin: cleanPin,
      })

      if (rpcError) {
        console.error('[NewClientModal] Erro no RPC master_criar_usuario_acesso:', rpcError)
        setError(translateError(rpcError))
        return
      }

      // Garante primeiro_acesso = true e colunas sincronizadas para o primeiro login guiado
      await supabase
        .from('profiles')
        .update({
          primeiro_acesso: true,
          status_acesso: 'Aprovado',
          is_active: true,
          full_name: cleanNome,
          role: 'client',
        })
        .ilike('email', cleanEmail)

      onSaved()
      onClose()
    } catch (err) {
      console.error('[NewClientModal] Exceção ao criar acesso via RPC:', err)
      setError(translateError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Criar Acesso" onClose={onClose}>
      {!isMaster ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            <ShieldAlert size={20} className="mt-0.5 shrink-0 text-amber-400" />
            <div>
              <p className="font-medium">Ação exclusiva do Master</p>
              <p className="mt-1 text-amber-200/80">
                Apenas usuários com perfil Master podem criar novos acessos diretamente. Solicite ao
                Master a criação ou aprovação do cliente.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="primary" onClick={onClose}>
              Entendi
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ErrorBox message={error} />
          <Field label="Nome Completo">
            <input
              required
              className={inputCls}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome do usuário"
            />
          </Field>
          <Field label="Empresa (opcional)">
            <input
              className={inputCls}
              value={nomeEmpresa}
              onChange={(e) => setNomeEmpresa(e.target.value)}
              placeholder="Nome da empresa"
            />
          </Field>
          <Field label="E-mail">
            <input
              required
              type="email"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@empresa.com"
            />
          </Field>
          <Field
            label="Senha Inicial"
            hint="Mínimo de 8 caracteres. O usuário já sai confirmado e trocará a senha no primeiro login."
          >
            <input
              required
              type="text"
              autoComplete="off"
              className={inputCls}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
          </Field>
          <Field
            label="PIN de Segurança Inicial (opcional)"
            hint="6 números. Se deixar em branco, o usuário definirá o PIN no primeiro acesso."
          >
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              autoComplete="off"
              placeholder="000000"
              className={`${inputCls} font-mono tracking-[0.25em]`}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Criar Acesso
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
