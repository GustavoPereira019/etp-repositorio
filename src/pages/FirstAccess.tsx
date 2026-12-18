import { useMemo, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AlertTriangle, Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react'
import { getProfileName, homeFor, needsFirstAccess, useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { useSecurity } from '../hooks/useSecurity'
import { FullScreenLoader } from '../components/ProtectedRoute'
import { ErrorBox } from '../components/ui'

export default function FirstAccess() {
  const { session, profile, loading, signOut, refreshProfile } = useAuth()
  const { updatePassword } = useSecurity()
  const navigate = useNavigate()

  const inviteLinkError = useMemo(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const search = new URLSearchParams(window.location.search)
    const errCode = hash.get('error_code') || search.get('error_code')
    const err = hash.get('error') || search.get('error')
    if (errCode === 'otp_expired') {
      return 'Este link de convite expirou. Solicite ao administrador o envio de um novo convite.'
    }
    if (err) {
      return 'Este link de convite é inválido ou já foi utilizado. Solicite um novo convite ao administrador.'
    }
    return null
  }, [])

  const [step, setStep] = useState<'password' | 'pin'>('password')

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [showPin, setShowPin] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (loading) return <FullScreenLoader />

  if (!session || !profile) {
    if (inviteLinkError) {
      return (
        <div className="flex min-h-screen items-center justify-center px-6 py-12">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111317] p-8 shadow-2xl space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-brand">
              Elite Tech Pro
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">Link de Convite Inválido</h1>
            <div className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
              <AlertTriangle size={20} className="mt-0.5 shrink-0" />
              <span>{inviteLinkError}</span>
            </div>
            <Link
              to="/login"
              className="flex w-full items-center justify-center rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-brand-dark"
            >
              Ir para o login
            </Link>
          </div>
        </div>
      )
    }
    return <Navigate to="/login" replace />
  }

  if (!needsFirstAccess(profile)) {
    return <Navigate to={homeFor(profile)} replace />
  }

  async function handlePasswordStep(e: FormEvent) {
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
    if (password === '12345678') {
      setError('Escolha uma senha diferente da senha padrão inicial (12345678).')
      return
    }

    setSubmitting(true)
    const res = await updatePassword(password)
    setSubmitting(false)

    if (res.ok) {
      setStep('pin')
    } else {
      setError(res.error)
    }
  }

  async function handlePinStep(e: FormEvent) {
    e.preventDefault()
    if (!profile) return
    setError(null)

    const pinLimpo = pin.replace(/\D/g, '')
    const confirmPinLimpo = confirmPin.replace(/\D/g, '')

    if (pinLimpo.length !== 6) {
      setError('PIN inválido. O código deve conter 6 números.')
      return
    }
    if (pinLimpo !== confirmPinLimpo) {
      setError('Os códigos PIN informados não coincidem.')
      return
    }

    setSubmitting(true)
    try {
      const { error: rpcError } = await supabase.rpc('concluir_primeiro_acesso_pin', {
        p_pin: pinLimpo,
      })

      if (rpcError) {
        console.error('Erro ao salvar PIN:', rpcError)
        setError('Não foi possível salvar o PIN agora. Tente novamente em instantes.')
        return
      }

      await refreshProfile()
      navigate('/painel', { replace: true })
    } catch (err) {
      console.error('Erro ao salvar PIN:', err)
      setError('Não foi possível salvar o PIN agora. Tente novamente em instantes.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-12">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-brand/10 blur-3xl" />

      <div className="relative w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111317] p-8 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-brand">
              Elite Tech Pro
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">Primeiro Acesso</h1>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
          >
            <LogOut size={13} /> Sair
          </button>
        </div>

        <p className="mt-2 text-sm text-zinc-400">
          Olá, <strong className="text-zinc-200">{getProfileName(profile)}</strong>. Configure sua
          senha definitiva e seu PIN de segurança para continuar.
        </p>

        <div className="mt-4 flex items-center gap-2 text-xs">
          <span
            className={`rounded-full px-2.5 py-0.5 font-medium ${
              step === 'password'
                ? 'border border-brand/30 bg-brand/15 text-brand'
                : 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
            }`}
          >
            1. Nova Senha
          </span>
          <span className="text-zinc-600">→</span>
          <span
            className={`rounded-full px-2.5 py-0.5 font-medium ${
              step === 'pin'
                ? 'border border-brand/30 bg-brand/15 text-brand'
                : 'border border-zinc-800 text-zinc-500'
            }`}
          >
            2. PIN de Segurança
          </span>
        </div>

        {step === 'password' && (
          <form onSubmit={handlePasswordStep} className="mt-6 space-y-4">
            <ErrorBox message={error} />

            <div>
              <label htmlFor="fa-password" className="mb-1.5 block text-sm text-zinc-300">
                Nova senha
              </label>
              <div className="relative">
                <input
                  id="fa-password"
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
              <label htmlFor="fa-confirm-password" className="mb-1.5 block text-sm text-zinc-300">
                Confirmar nova senha
              </label>
              <input
                id="fa-confirm-password"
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
              Salvar senha e continuar
            </button>
          </form>
        )}

        {step === 'pin' && (
          <form onSubmit={handlePinStep} className="mt-6 space-y-4">
            <ErrorBox message={error} />
            <p className="text-xs text-zinc-400">
              Cadastre um PIN de 6 números. Ele será utilizado caso você precise recuperar sua senha
              no futuro.
            </p>

            <div>
              <label htmlFor="fa-pin" className="mb-1.5 block text-sm text-zinc-300">
                PIN de segurança (6 dígitos)
              </label>
              <div className="relative">
                <input
                  id="fa-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoComplete="off"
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

            <div>
              <label htmlFor="fa-confirm-pin" className="mb-1.5 block text-sm text-zinc-300">
                Confirmar PIN (6 dígitos)
              </label>
              <input
                id="fa-confirm-pin"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoComplete="off"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 font-mono tracking-[0.35em] text-sm outline-none transition placeholder:tracking-[0.35em] placeholder:text-zinc-600 focus:border-brand"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-brand-dark disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <ShieldCheck size={16} />
              )}
              Concluir e acessar o portal
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
