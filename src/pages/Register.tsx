import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, UserPlus } from 'lucide-react'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { translateError } from '../lib/errorTranslator'
import { ErrorBox } from '../components/ui'

export default function Register() {
  const [nome, setNome] = useState('')
  const [empresa, setEmpresa] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!isSupabaseConfigured) {
      setError('Configuração ausente: defina VITE_SUPABASE_ANON_KEY no arquivo .env.')
      return
    }
    if (password.length < 8) {
      setError('A senha deve ter ao menos 8 caracteres.')
      return
    }
    if (password !== confirmPassword) {
      setError('As senhas informadas não coincidem.')
      return
    }

    setSubmitting(true)
    try {
      const cleanName = nome.trim()
      const cleanEmail = email.trim().toLowerCase()
      const cleanCompany = empresa.trim()

      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            nome: cleanName,
            full_name: cleanName,
            nome_empresa: cleanCompany || null,
          },
        },
      })

      if (signUpErr) {
        setError(translateError(signUpErr))
        return
      }

      // Se o Supabase criou sessão imediata, garante encerramento enquanto aguarda aprovação do Master
      if (data.session) {
        await supabase.auth.signOut()
      }

      setDone(true)
    } catch (err) {
      console.error('[Register] Erro ao solicitar acesso:', err)
      setError(translateError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-12">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-brand/10 blur-3xl" />

      <div className="relative w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111317] p-8 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-brand">Elite Tech Pro</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Solicitar Acesso</h1>

        {done ? (
          <div className="mt-6 space-y-5">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
              <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-400" />
              <div>
                <p className="font-medium">Solicitação enviada com sucesso!</p>
                <p className="mt-1 text-emerald-200/80">
                  Seu cadastro foi recebido e aguarda aprovação do administrador para liberação do
                  acesso ao portal.
                </p>
              </div>
            </div>
            <Link
              to="/login"
              className="flex w-full items-center justify-center rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-brand-dark"
            >
              Voltar para o login
            </Link>
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-zinc-400">
              Preencha seus dados para solicitar acesso ao Portal de Painéis.
            </p>
            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <ErrorBox message={error} />

              <div>
                <label htmlFor="reg-name" className="mb-1.5 block text-sm text-zinc-300">
                  Nome completo
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-zinc-600 focus:border-brand"
                />
              </div>

              <div>
                <label htmlFor="reg-company" className="mb-1.5 block text-sm text-zinc-300">
                  Empresa
                </label>
                <input
                  id="reg-company"
                  type="text"
                  required
                  value={empresa}
                  onChange={(e) => setEmpresa(e.target.value)}
                  placeholder="Nome da empresa"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-zinc-600 focus:border-brand"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="mb-1.5 block text-sm text-zinc-300">
                  E-mail corporativo
                </label>
                <input
                  id="reg-email"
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
                <label htmlFor="reg-password" className="mb-1.5 block text-sm text-zinc-300">
                  Senha
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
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
                <label htmlFor="reg-confirm" className="mb-1.5 block text-sm text-zinc-300">
                  Confirmar senha
                </label>
                <input
                  id="reg-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-zinc-600 focus:border-brand"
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
                  <UserPlus size={16} />
                )}
                Enviar solicitação
              </button>
            </form>

            <div className="mt-6 border-t border-zinc-800 pt-4 text-center">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-zinc-200"
              >
                <ArrowLeft size={14} /> Voltar para o login
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
