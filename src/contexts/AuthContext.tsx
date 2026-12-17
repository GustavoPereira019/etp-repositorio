import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { translateError } from '../lib/errorTranslator'
import { registrarAcesso } from '../services/securityService'

export type Role = 'admin' | 'client'

export interface Profile {
  id: string
  email: string
  full_name: string | null
  role: Role
  is_active: boolean
  created_at: string
}

export type SignInResult = { ok: true; profile: Profile } | { ok: false; error: string }

interface AuthContextValue {
  session: Session | null
  profile: Profile | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<SignInResult>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

async function fetchProfile(userId: string): Promise<{ profile: Profile | null; error: unknown }> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) return { profile: null, error }
  return { profile: data as Profile | null, error: null }
}

export const DISABLED_MESSAGE =
  'Sua conta está desativada. Entre em contato com o suporte para reativar o acesso.'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      const s = data.session
      if (s) {
        const { profile: p } = await fetchProfile(s.user.id)
        if (!active) return
        if (!p || !p.is_active) {
          await supabase.auth.signOut()
          setSession(null)
          setProfile(null)
        } else {
          setSession(s)
          setProfile(p)
        }
      }
      setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setSession(null)
        setProfile(null)
      }
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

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
    if (p.is_active === false) {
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

  return (
    <AuthContext.Provider value={{ session, profile, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}

export const homeFor = (role: Role) => (role === 'admin' ? '/admin' : '/painel')
