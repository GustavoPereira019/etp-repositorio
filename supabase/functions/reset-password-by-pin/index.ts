// Deploy: supabase functions deploy reset-password-by-pin --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, json } from '../_shared.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  let body: { email?: string; pin?: string; new_password?: string; password?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Dados inválidos.' }, 400)
  }

  const email = body.email?.trim().toLowerCase() ?? ''
  const pin = body.pin?.trim() ?? ''
  const newPassword = body.new_password ?? body.password ?? ''

  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    return json({ error: 'Informe um e-mail válido.' }, 400)
  }
  if (!/^\d{6}$/.test(pin)) {
    return json({ error: 'PIN inválido. O código deve conter 6 números.' }, 400)
  }
  if (newPassword.length < 8) {
    return json({ error: 'A nova senha deve ter ao menos 8 caracteres.' }, 400)
  }

  const url = Deno.env.get('SUPABASE_URL')!
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(url, service, { auth: { persistSession: false } })

  // 1. Revalida o PIN de 6 dígitos no servidor antes de permitir qualquer alteração
  const { data: pinValido, error: rpcError } = await admin.rpc('verificar_pin_recuperacao', {
    p_email: email,
    p_pin: pin,
  })

  if (rpcError || pinValido !== true) {
    return json({ error: 'E-mail ou PIN de segurança inválidos.' }, 401)
  }

  // 2. Localiza o perfil correspondente e garante que a conta está ativa
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, is_active')
    .ilike('email', email)
    .maybeSingle()

  if (profileError || !profile) {
    return json({ error: 'E-mail ou PIN de segurança inválidos.' }, 401)
  }
  if (profile.is_active === false) {
    return json({ error: 'Sua conta está desativada. Entre em contato com o suporte.' }, 403)
  }

  // 3. Atualiza a senha no Supabase Auth via service_role
  const { error: updateError } = await admin.auth.admin.updateUserById(profile.id, {
    password: newPassword,
  })

  if (updateError) {
    return json({ error: 'Não foi possível redefinir a senha. Tente novamente.' }, 500)
  }

  return json({ ok: true })
})
