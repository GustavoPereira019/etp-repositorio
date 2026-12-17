import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react'
import { useSecurity } from '../hooks/useSecurity'
import { isSupabaseConfigured } from '../lib/supabase'
import { ErrorBox } from '../components/ui'

export default function RecoverPassword() {
  const { verifyRecoveryPin, resetPasswordByPin, validatePin } = useSecurity()

  const [step, setStep] = useState<'verify' | 'reset' | 'done'>('verify')
  const [email, setEmail] = useState('')
  const [pin, setPin] = useState('')
  const [showPin, setShowPin] = useState(false)

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onVerifyPin(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!isSupabaseConfigured) {
      setError('Configuração do servidor ausente. Contate o suporte.')
      return
    }
    const pinErr = validatePin(pin)
    if (pinErr) {
      setError(pinErr)
      return
    }

    setSubmitting(true)
    const res = await verifyRecoveryPin(email, pin)
    setSubmitting(false)

    if (res.ok) {
      setStep('reset')
    } else {
      setError(res.error)
    }
  }

  async function onResetPassword(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (password.length < 8) {
      setError('A nova senha deve ter ao menos 8 caracteres.')
      return
    }
    if (password !== confirmPassword) {
      setError('As senhas informadas não coincidem.')
      return
    }

    setSubmitting(true)
    const res = await resetPasswordByPin(email, pin, password)
    setSubmitting(false)

    if (res.ok) {
      setStep('done')
    } else {
      setError(res.error)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111317] p-8 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-brand">Elite Tech Pro</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Recuperar Senha</h1>

        {step !== 'done' && (
          <div className="mt-4 flex items-center gap-2 text-xs">
            <span
              className={`rounded-full px-2.5 py-0.5 font-medium ${
                step === 'verify'
                  ? 'bg-brand/15 text-brand border border-brand/30'
                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              }`}
            >
              1. Validar PIN
            </span>
            <span className="text-zinc-600">→</span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-medium ${
                step === 'reset'
                  ? 'bg-brand/15 text-brand border border-brand/30'
                  : 'border border-zinc-800 text-zinc-500'
              }`}
            >
              2. Nova Senha
            </span>
          </div>
        )}

        {step === 'verify' && (
          <>
            <p className="mt-3 text-sm text-zinc-400">
              Informe seu e-mail e o PIN de segurança de 6 dígitos cadastrado no seu perfil.
            </p>
            <form onSubmit={onVerifyPin} className="mt-6 space-y-4">
              <ErrorBox message={error} />
              <div>
                <label htmlFor="rec-email" className="mb-1.5 block text-sm text-zinc-300">
                  E-mail
                </label>
                <input
                  id="rec-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@empresa.com"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-zinc-600 focus:border-brand"
                />
              </div>

              <div>
                <label htmlFor="rec-pin" className="mb-1.5 block text-sm text-zinc-300">
                  PIN de segurança (6 dígitos)
                </label>
                <div className="relative">
                  <input
                    id="rec-pin"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    autoComplete="one-time-code"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 pr-11 font-mono tracking-[0.35em] text-sm outline-none transition placeholder:tracking-[0.35em] placeholder:text-zinc-600 focus:border-brand"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-500 hover:text-zinc-200"
                  >
                    {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-brand-dark disabled:opacity-60"
              >
                {submitting ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                Validar PIN
              </button>
            </form>
          </>
        )}

        {step === 'reset' && (
          <>
            <p className="mt-3 text-sm text-zinc-400">
              PIN validado para <strong className="text-zinc-200">{email}</strong>. Defina sua nova senha.
            </p>
            <form onSubmit={onResetPassword} className="mt-6 space-y-4">
              <ErrorBox message={error} />
              <div>
                <label htmlFor="new-password" className="mb-1.5 block text-sm text-zinc-300">
                  Nova senha
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo de 8 caracteres"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 pr-11 text-sm outline-none transition placeholder:text-zinc-600 focus:border-brand"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-500 hover:text-zinc-200"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm-password" className="mb-1.5 block text-sm text-zinc-300">
                  Confirmar nova senha
                </label>
                <input
                  id="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-zinc-600 focus:border-brand"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-brand-dark disabled:opacity-60"
              >
                {submitting ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
                Redefinir senha
              </button>
            </form>
          </>
        )}

        {step === 'done' && (
          <div className="mt-6 space-y-5">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
              <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-400" />
              <div>
                <p className="font-medium">Senha redefinida com sucesso!</p>
                <p className="mt-1 text-emerald-200/80">
                  Você já pode acessar o portal utilizando sua nova senha.
                </p>
              </div>
            </div>
            <Link
              to="/login"
              className="flex w-full items-center justify-center rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-brand-dark"
            >
              Ir para o login
            </Link>
          </div>
        )}

        {step !== 'done' && (
          <div className="mt-6 border-t border-zinc-800 pt-4 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-zinc-200"
            >
              <ArrowLeft size={14} /> Voltar para o login
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
