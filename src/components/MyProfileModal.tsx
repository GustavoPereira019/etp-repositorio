import { useState, type FormEvent } from 'react'
import { CheckCircle2, Eye, EyeOff, KeyRound, Shield } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useSecurity } from '../hooks/useSecurity'
import { Button, ErrorBox, Field, Modal, inputCls } from './ui'

export default function MyProfileModal({ onClose }: { onClose: () => void }) {
  const { profile } = useAuth()
  const { updatePassword, updatePin, validatePin } = useSecurity()

  // Troca de senha
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordDone, setPasswordDone] = useState(false)

  // Troca de PIN
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [savingPin, setSavingPin] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinDone, setPinDone] = useState(false)

  if (!profile || !profile.is_active) return null

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault()
    setPasswordError(null)
    setPasswordDone(false)

    if (newPassword.length < 8) {
      setPasswordError('A nova senha deve ter ao menos 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('As senhas informadas não coincidem.')
      return
    }

    setSavingPassword(true)
    const res = await updatePassword(newPassword)
    setSavingPassword(false)

    if (res.ok) {
      setNewPassword('')
      setConfirmPassword('')
      setPasswordDone(true)
    } else {
      setPasswordError(res.error)
    }
  }

  async function handlePinSubmit(e: FormEvent) {
    e.preventDefault()
    if (!profile) return
    setPinError(null)
    setPinDone(false)

    const err = validatePin(newPin)
    if (err) {
      setPinError(err)
      return
    }
    if (newPin !== confirmPin) {
      setPinError('Os códigos PIN informados não coincidem.')
      return
    }

    setSavingPin(true)
    const res = await updatePin(profile.id, newPin)
    setSavingPin(false)

    if (res.ok) {
      setNewPin('')
      setConfirmPin('')
      setPinDone(true)
    } else {
      setPinError(res.error)
    }
  }

  return (
    <Modal title="Meu Perfil" onClose={onClose}>
      <div className="space-y-6">
        {/* Identificação do usuário */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-medium text-zinc-100">{profile.full_name || 'Usuário'}</p>
            <span className="rounded-md border border-brand/30 bg-brand/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand">
              {profile.role}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-zinc-500">{profile.email}</p>
        </div>

        {/* Seção 1: Alterar Senha */}
        <form onSubmit={handlePasswordSubmit} className="space-y-3 border-t border-zinc-800 pt-5">
          <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
            <KeyRound size={15} className="text-brand" />
            <span>Alterar Senha</span>
          </div>
          <ErrorBox message={passwordError} />
          {passwordDone && (
            <p className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
              <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
              Senha atualizada com sucesso.
            </p>
          )}
          <Field label="Nova senha">
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Mínimo de 8 caracteres"
                className={`${inputCls} pr-10`}
                value={newPassword}
                onChange={(e) => {
                  setPasswordDone(false)
                  setNewPassword(e.target.value)
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-zinc-500 hover:text-zinc-200"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </Field>
          <Field label="Confirmar nova senha">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Repita a nova senha"
              className={inputCls}
              value={confirmPassword}
              onChange={(e) => {
                setPasswordDone(false)
                setConfirmPassword(e.target.value)
              }}
            />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={savingPassword}>
              Salvar nova senha
            </Button>
          </div>
        </form>

        {/* Seção 2: PIN de Segurança */}
        <form onSubmit={handlePinSubmit} className="space-y-3 border-t border-zinc-800 pt-5">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
              <Shield size={15} className="text-brand" />
              <span>PIN de Segurança (6 dígitos)</span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">
              Usado para recuperar sua senha sem precisar de e-mail externo.
            </p>
          </div>
          <ErrorBox message={pinError} />
          {pinDone && (
            <p className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
              <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
              PIN de segurança atualizado com sucesso.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Novo PIN">
              <div className="relative">
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoComplete="off"
                  placeholder="000000"
                  className={`${inputCls} pr-10 font-mono tracking-[0.3em]`}
                  value={newPin}
                  onChange={(e) => {
                    setPinDone(false)
                    setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-zinc-500 hover:text-zinc-200"
                >
                  {showPin ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
            <Field label="Confirmar PIN">
              <input
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoComplete="off"
                placeholder="000000"
                className={`${inputCls} font-mono tracking-[0.3em]`}
                value={confirmPin}
                onChange={(e) => {
                  setPinDone(false)
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                }}
              />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={savingPin}>
              Atualizar PIN
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
