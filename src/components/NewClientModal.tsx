import { useState, type FormEvent } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { translateError } from '../lib/errorTranslator'
import { Button, ErrorBox, Field, Modal, inputCls } from './ui'

export default function NewClientModal({
  onClose,
  onSaved,
}: {
  onClose: () => void
  onSaved: () => void
}) {
  const [nome, setNome] = useState('')
  const [nomeEmpresa, setNomeEmpresa] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError('A senha inicial deve ter ao menos 8 caracteres.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        nome: nome.trim(),
        full_name: nome.trim(),
        nome_empresa: nomeEmpresa.trim() || null,
        email: email.trim().toLowerCase(),
        password,
      }

      const { data, error: fnError } = await supabase.functions.invoke('admin-create-user', {
        body: payload,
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
        console.error('[NewClientModal] Erro ao chamar Edge Function admin-create-user:', {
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
        console.error('[NewClientModal] Resposta de erro da Edge Function admin-create-user:', data)
        setError(translateError((data as { error: unknown }).error))
        return
      }

      onSaved()
      onClose()
    } catch (err) {
      console.error('[NewClientModal] Exceção inesperada ao invocar admin-create-user:', err)
      setError(translateError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Novo Cliente" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <Field label="Nome Completo">
          <input
            required
            className={inputCls}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome do cliente"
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
            placeholder="cliente@empresa.com"
          />
        </Field>
        <Field
          label="Senha Inicial"
          hint="Mínimo de 8 caracteres. No primeiro login o cliente será guiado a trocar a senha e criar o PIN de 6 dígitos."
        >
          <input
            required
            type="text"
            autoComplete="off"
            className={inputCls}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Criar Cliente
          </Button>
        </div>
      </form>
    </Modal>
  )
}
