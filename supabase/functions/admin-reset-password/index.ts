// Deploy: supabase functions deploy admin-reset-password
import { corsHeaders, json, requireAdmin } from '../_shared.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  const auth = await requireAdmin(req)
  if ('error' in auth) return auth.error
  const { admin } = auth

  let body: { user_id?: string; password?: string }
  try { body = await req.json() } catch { return json({ error: 'Corpo inválido.' }, 400) }

  if (!body.user_id) return json({ error: 'user_id é obrigatório.' }, 400)
  if (!body.password || body.password.length < 8) return json({ error: 'A senha deve ter ao menos 8 caracteres.' }, 400)

  const { error } = await admin.auth.admin.updateUserById(body.user_id, { password: body.password })
  if (error) return json({ error: error.message }, 400)
  return json({ ok: true })
})
