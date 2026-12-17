import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AlertTriangle, Eye, EyeOff, Loader2, Mail } from 'lucide-react'
import { useAuth, homeFor } from '../contexts/AuthContext'
import { isSupabaseConfigured } from '../lib/supabase'
import { FullScreenLoader } from '../components/ProtectedRoute'

const SUPPORT_EMAIL = 'elitetechpro10@gmail.com'

export default function Login() {
  const { signIn, session, profile, loading } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (loading) return <FullScreenLoader />
  if (session && profile && !submitting) return <Navigate to={homeFor(profile)} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!isSupabaseConfigured) {
      setError('Configuração ausente: defina VITE_SUPABASE_ANON_KEY no arquivo .env.')
      return
    }
    setSubmitting(true)
    const res = await signIn(email.trim(), password)
    setSubmitting(false)
    if (res.ok) navigate(homeFor(res.profile), { replace: true })
    else setError(res.error)
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-12">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-brand/10 blur-3xl" />

      <div className="relative w-full max-w-sm">
        {/* Marca / Logo Elite Tech Pro */}
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brand/30 bg-brand/10 shadow-lg shadow-brand/5">
            <span className="text-base font-bold tracking-tight text-brand">ETP</span>
          </div>
          <p className="mt-4 text-xl font-semibold tracking-tight text-zinc-100">
            Elite Tech <span className="text-brand">Pro</span>
          </p>
          <p className="mt-1 text-xs uppercase tracking-[0.25em] text-zinc-500">
            Portal de Painéis
          </p>
        </div>

        {/* Card do Formulário */}
        <div className="rounded-2xl border border-zinc-800 bg-[#111317] p-7 shadow-2xl">
          <form onSubmit={onSubmit} className="space-y-5">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200"
              >
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm text-zinc-300">
                E-mail
              </label>
              <input
                id="email"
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
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="block text-sm text-zinc-300">
                  Senha
                </label>
                <Link
                  to="/recuperar-senha"
                  className="text-xs font-medium text-brand transition hover:text-brand-dark"
                >
                  Esqueci minha senha
                </Link>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={show ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 pr-11 text-sm outline-none transition placeholder:text-zinc-600 focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-500 hover:text-zinc-200"
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-brand-dark disabled:opacity-60"
            >
              {submitting && <Loader2 size={16} className="animate-spin" />} Entrar
            </button>

            <Link
              to="/cadastro"
              className="flex w-full items-center justify-center rounded-lg border border-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
            >
              Solicitar acesso
            </Link>
          </form>
        </div>

        <div className="mt-6 text-center text-xs text-zinc-500">
          <p>Precisa de acesso ou suporte com seu PIN? Entre em contato.</p>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-zinc-800 px-3 py-1.5 text-zinc-300 transition hover:bg-zinc-900"
          >
            <Mail size={14} /> {SUPPORT_EMAIL}
          </a>
        </div>
      </div>
    </div>
  )
}
