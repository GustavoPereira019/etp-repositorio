// Deploy: supabase functions deploy admin-create-user
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return json({ error: 'Método não permitido.' }, 405)
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return json({ error: 'Não autorizado.' }, 401)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user: caller },
    } = await userClient.auth.getUser()
    if (!caller) {
      return json({ error: 'Sessão inválida.' }, 401)
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    })
    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('papel, status_acesso')
      .eq('id', caller.id)
      .maybeSingle()

    if (
      !callerProfile ||
      callerProfile.status_acesso !== 'Aprovado' ||
      callerProfile.papel !== 'Master'
    ) {
      return json({ error: 'Apenas o Master pode convidar novos clientes.' }, 403)
    }

    const { nome, email, nome_empresa } = await req.json()
    const cleanName = typeof nome === 'string' ? nome.trim() : ''
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    const cleanCompany = typeof nome_empresa === 'string' ? nome_empresa.trim() : ''

    if (!cleanName) return json({ error: 'Nome completo é obrigatório.' }, 400)
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return json({ error: 'Informe um e-mail válido.' }, 400)
    }

    const { data: invited, error: inviteError } =
      await adminClient.auth.admin.inviteUserByEmail(cleanEmail, {
        redirectTo: 'https://etp-repositorio.vercel.app/primeiro-acesso',
        data: {
          nome: cleanName,
          full_name: cleanName,
          nome_empresa: cleanCompany,
        },
      })

    if (inviteError || !invited.user) {
      return json({ error: inviteError?.message ?? 'Falha ao enviar convite.' }, 400)
    }

    // Cria/atualiza o perfil já aprovado, aguardando o usuário definir senha + PIN no primeiro acesso
    const { error: profileError } = await adminClient.from('profiles').upsert({
      id: invited.user.id,
      nome: cleanName,
      full_name: cleanName,
      email: cleanEmail,
      nome_empresa: cleanCompany || null,
      papel: 'Comum',
      role: 'client',
      status_acesso: 'Aprovado',
      is_active: true,
      primeiro_acesso: true,
    })

    if (profileError) {
      return json({ error: profileError.message }, 400)
    }

    return json({ success: true, user_id: invited.user.id, email: cleanEmail }, 200)
  } catch (err) {
    return json({ error: String(err) }, 500)
  }
})
