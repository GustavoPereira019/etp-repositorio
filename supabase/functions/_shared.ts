import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

/** Valida o JWT do chamador e exige role=admin ativo em public.profiles. Retorna o client service_role ou uma Response de erro. */
export async function requireAdmin(req: Request): Promise<{ admin: SupabaseClient } | { error: Response }> {
  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return { error: json({ error: 'Não autenticado.' }, 401) }

  const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } })
  const { data: userData, error: userErr } = await caller.auth.getUser()
  if (userErr || !userData.user) return { error: json({ error: 'Token inválido.' }, 401) }

  const admin = createClient(url, service, { auth: { persistSession: false } })
  const { data: profile } = await admin
    .from('profiles').select('role, is_active').eq('id', userData.user.id).maybeSingle()
  if (!profile || profile.role !== 'admin' || profile.is_active !== true) {
    return { error: json({ error: 'Acesso restrito a administradores.' }, 403) }
  }
  return { admin }
}
