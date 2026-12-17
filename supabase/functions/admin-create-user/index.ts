// Deploy: supabase functions deploy admin-create-user
import { corsHeaders, json, requireAdmin } from '../_shared.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  const auth = await requireAdmin(req)
  if ('error' in auth) return auth.error
  const { admin } = auth

  let body: { email?: string; password?: string; full_name?: string }
  try { body = await req.json() } catch { return json({ error: 'Corpo inválido.' }, 400) }

  const email = body.email?.trim().toLowerCase()
  const password = body.password ?? ''
  const fullName = body.full_name?.trim()
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return json({ error: 'E-mail inválido.' }, 400)
  if (!fullName) return json({ error: 'Nome completo é obrigatório.' }, 400)
  if (password.length < 8) return json({ error: 'A senha deve ter ao menos 8 caracteres.' }, 400)

  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: fullName },
  })
  if (error || !data.user) {
    const msg = /already|registered|exists/i.test(error?.message ?? '')
      ? 'Já existe um usuário com este e-mail.' : (error?.message ?? 'Falha ao criar usuário.')
    return json({ error: msg }, 400)
  }

  // Garante o perfil como cliente ativo (independente de trigger existente).
  const { error: pErr } = await admin.from('profiles').upsert({
    id: data.user.id, email, full_name: fullName, role: 'client', is_active: true,
  })
  if (pErr) {
    await admin.auth.admin.deleteUser(data.user.id)
    return json({ error: `Falha ao criar perfil: ${pErr.message}` }, 500)
  }
  return json({ id: data.user.id, email })
})
