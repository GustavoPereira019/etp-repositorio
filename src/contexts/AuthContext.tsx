import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { EmailOtpType, Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { translateError } from '../lib/errorTranslator'
import { registrarAcesso } from '../services/securityService'
import type { Papel, StatusAcesso } from '../types'

export type Role = 'admin' | 'client'

export interface Profile {
  id: string
  email: string
  full_name: string | null
  nome?: string | null
  nome_empresa?: string | null
  role: Role
  papel?: Papel | null
  is_active: boolean
  status_acesso?: StatusAcesso | null
  motivo_recusa?: string | null
  primeiro_acesso?: boolean | null
  created_at: string
  criado_em?: string | null
}

export type SignInResult = { ok: true; profile: Profile } | { ok: false; error: string }

interface AuthContextValue {
  session: Session | null
  profile: Profile | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<SignInResult>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<Profile | null>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

async function fetchProfile(userId: string): Promise<{ profile: Profile | null; error: unknown }> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) return { profile: null, error }
  return { profile: data as Profile | null, error: null }
}

export const DISABLED_MESSAGE =
  'Sua conta está desativada ou bloqueada. Entre em contato com o suporte para reativar o acesso.'

export function refusedMessage(motivo?: string | null): string {
  const clean = motivo?.trim()
  return clean
    ? `Seu cadastro foi recusado. Motivo: ${clean}`
    : 'Seu cadastro foi recusado pelo administrador. Entre em contato com o suporte para mais informações.'
}

export function getProfileName(p: Profile | null | undefined): string {
  if (!p) return 'Usuário'
  return p.nome || p.full_name || p.email
}

export function needsFirstAccess(p: Profile | null | undefined): boolean {
  return Boolean(p && p.status_acesso === 'Aprovado' && p.primeiro_acesso === true)
}

export function homeFor(target: Profile | Role): string {
  if (typeof target === 'string') {
    return target === 'admin' ? '/admin' : '/painel'
  }
  if (needsFirstAccess(target)) {
    return '/primeiro-acesso'
  }
  if (target.papel === 'Master' && target.status_acesso === 'Aprovado') {
    return '/master'
  }
  if (target.role === 'admin' || target.papel === 'Admin') {
    return '/admin'
  }
  return '/painel'
}

/** Processa tokens de convite/PKCE/OTP presentes na URL antes de resolver a sessão inicial. */
async function processUrlAuthTokens(): Promise<void> {
  try {
    const url = new URL(window.location.href)
    const code = url.searchParams.get('code')
    const tokenHash = url.searchParams.get('token_hash')
    const type = url.searchParams.get('type') as EmailOtpType | null

    if (code) {
      await supabase.auth.exchangeCodeForSession(code)
      url.searchParams.delete('code')
      window.history.replaceState({}, document.title, url.pathname + url.search)
      return
    }

    if (tokenHash && type) {
      await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      url.searchParams.delete('token_hash')
      url.searchParams.delete('type')
      window.history.replaceState({}, document.title, url.pathname + url.search)
      return
    }

    // Fluxo implícito (#access_token=...&refresh_token=...&type=invite)
    if (window.location.hash.includes('access_token=')) {
      const hashParams = new URLSearchParams(window.location.hash.slice(1))
      const access_token = hashParams.get('access_token')
      const refresh_token = hashParams.get('refresh_token')
      if (access_token && refresh_token) {
        await supabase.auth.setSession({ access_token, refresh_token })
        window.history.replaceState({}, document.title, url.pathname + url.search)
      }
    }
  } catch (err) {
    console.error('[AuthContext] Erro ao processar token de convite na URL:', err)
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const syncSession = useCallback(async (s: Session | null) => {
    if (!s) {
      setSession(null)
      setProfile(null)
      return
    }
    const { profile: p } = await fetchProfile(s.user.id)
    if (
      !p ||
      !p.is_active ||
      p.status_acesso === 'Bloqueado' ||
      p.status_acesso === 'Recusado'
    ) {
      await supabase.auth.signOut()
      setSession(null)
      setProfile(null)
      return
    }
    setSession(s)
    setProfile(p)
  }, [])

  useEffect(() => {
    let active = true

    ;(async () => {
      await processUrlAuthTokens()
      const { data } = await supabase.auth.getSession()
      if (!active) return
      await syncSession(data.session)
      if (active) setLoading(false)
    })()

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      if (event === 'SIGNED_OUT') {
        setSession(null)
        setProfile(null)
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void syncSession(nextSession)
      }
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [syncSession])

  const signIn = useCallback<AuthContextValue['signIn']>(async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error || !data.session) {
      return { ok: false, error: translateError(error ?? 'Invalid login credentials') }
    }

    const { profile: p, error: profileErr } = await fetchProfile(data.session.user.id)
    if (profileErr) {
      await supabase.auth.signOut()
      return { ok: false, error: translateError(profileErr) }
    }
    if (!p) {
      await supabase.auth.signOut()
      return { ok: false, error: 'Perfil não encontrado. Entre em contato com o suporte.' }
    }
    if (p.status_acesso === 'Recusado') {
      await supabase.auth.signOut()
      return { ok: false, error: refusedMessage(p.motivo_recusa) }
    }
    if (p.is_active === false || p.status_acesso === 'Bloqueado') {
      await supabase.auth.signOut()
      return { ok: false, error: DISABLED_MESSAGE }
    }
    void registrarAcesso(data.session.user.id)
    setSession(data.session)
    setProfile(p)
    return { ok: true, profile: p }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    const userId = session?.user?.id
    if (!userId) return null
    const { profile: p } = await fetchProfile(userId)
    if (p) setProfile(p)
    return p
  }, [session?.user?.id])

  return (
    <AuthContext.Provider value={{ session, profile, loading, signIn, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
