import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && anonKey)

// Apenas a chave pública "anon" / publishable é usada no front-end.
export const supabase = createClient(url || 'http://localhost', anonKey || 'missing-anon-key', {
  auth: {
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
})

/**
 * Cliente temporário compartilhado entre Master e Admin para criar usuários
 * via Auth sem substituir nem encerrar a sessão atual.
 */
export function createTempSupabaseClient() {
  return createClient(url || 'http://localhost', anonKey || 'missing-anon-key', {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}
