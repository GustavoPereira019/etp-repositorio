import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AlertTriangle, BarChart3, Eye, EyeOff, Loader2, Mail, TrendingUp, Activity } from 'lucide-react'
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
  if (session && profile && !submitting) return <Navigate to={homeFor(profile.role)} replace />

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
    if (res.ok) navigate(homeFor(res.profile.role), { replace: true })
    else setError(res.error)
  }

  const bars = [40, 65, 50, 80, 62, 92, 74]

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Esquerda */}
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-brand">Elite Tech Pro</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Portal de Painéis</h1>
          <p className="mt-2 text-sm text-zinc-400">Acesse seus painéis Power BI e Microsoft Fabric.</p>

          <form onSubmit={onSubmit} className="mt-8 space-y-5">
            {error && (
              <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm text-zinc-300">E-mail</label>
              <input
                id="email" type="email" required autoComplete="email" value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="voce@empresa.com"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-zinc-600 focus:border-brand"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="block text-sm text-zinc-300">Senha</label>
                <Link
                  to="/recuperar-senha"
                  className="text-xs font-medium text-brand transition hover:text-brand-dark"
                >
                  Esqueci minha senha
                </Link>
              </div>
              <div className="relative">
                <input
                  id="password" type={show ? 'text' : 'password'} required autoComplete="current-password"
                  value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 pr-11 text-sm outline-none transition placeholder:text-zinc-600 focus:border-brand"
                />
                <button
                  type="button" onClick={() => setShow((v) => !v)}
                  aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-500 hover:text-zinc-200"
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button
              type="submit" disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-brand-dark disabled:opacity-60"
            >
              {submitting && <Loader2 size={16} className="animate-spin" />} Entrar
            </button>
          </form>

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
      </section>

      {/* Direita */}
      <section className="relative hidden items-center justify-center overflow-hidden border-l border-zinc-800 bg-[#111317] lg:flex">
        <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-brand/10 blur-3xl" />
        <div className="relative w-full max-w-md space-y-4 p-8">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="flex items-center gap-2"><BarChart3 size={14} /> Receita mensal</span>
              <span className="text-emerald-400">+12,4%</span>
            </div>
            <div className="mt-5 flex h-32 items-end gap-3">
              {bars.map((h, i) => (
                <div key={i} className="flex-1 rounded-t bg-gradient-to-t from-brand/20 to-brand/70" style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
              <p className="flex items-center gap-2 text-xs text-zinc-400"><TrendingUp size={14} /> Crescimento</p>
              <p className="mt-3 text-2xl font-semibold">+24%</p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
              <p className="flex items-center gap-2 text-xs text-zinc-400"><Activity size={14} /> Painéis ativos</p>
              <p className="mt-3 text-2xl font-semibold">18</p>
            </div>
          </div>
          <p className="pt-4 text-center text-sm text-zinc-500">Business Intelligence & Analytics, em um só lugar.</p>
        </div>
      </section>
    </div>
  )
}