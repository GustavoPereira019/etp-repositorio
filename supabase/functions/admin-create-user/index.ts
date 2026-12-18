import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  // Preflight CORS: responde 200 antes de qualquer lógica
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return json({ error: 'Token de autorização ausente.' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Valida a sessão de quem está chamando (JWT validado aqui, pois verify_jwt = false)
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user: caller },
      error: callerError,
    } = await userClient.auth.getUser();

    if (callerError || !caller) {
      return json({ error: 'Sessão inválida ou expirada.' }, 401);
    }

    // Confirma que quem chama é Master aprovado
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });
    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('papel, status_acesso')
      .eq('id', caller.id)
      .maybeSingle();

    if (!callerProfile || callerProfile.status_acesso !== 'Aprovado' || callerProfile.papel !== 'Master') {
      return json({ error: 'Apenas o perfil Master pode enviar convites.' }, 403);
    }

    let body: { nome?: string; email?: string; nome_empresa?: string | null };
    try {
      body = await req.json();
    } catch {
      return json({ error: 'Corpo da requisição inválido.' }, 400);
    }

    const nome = body.nome?.trim();
    const email = body.email?.trim().toLowerCase();
    const nomeEmpresa = body.nome_empresa?.trim() || '';

    if (!nome || !email) {
      return json({ error: 'Nome e e-mail são obrigatórios.' }, 400);
    }

    // Envia convite por e-mail (sem senha inicial)
    const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      redirectTo: 'https://etp-repositorio.vercel.app/primeiro-acesso',
      data: { nome, nome_empresa: nomeEmpresa },
    });

    if (inviteError || !invited?.user) {
      return json({ error: inviteError?.message ?? 'Falha ao enviar o convite.' }, 400);
    }

    // Cria/atualiza o perfil já aprovado, aguardando senha + PIN no primeiro acesso
    const { error: profileError } = await adminClient.from('profiles').upsert({
      id: invited.user.id,
      nome,
      full_name: nome,
      email,
      nome_empresa: nomeEmpresa || null,
      papel: 'Comum',
      role: 'client',
      status_acesso: 'Aprovado',
      is_active: true,
      primeiro_acesso: true,
    });

    if (profileError) {
      return json({ error: profileError.message }, 400);
    }

    return json({ success: true, user_id: invited.user.id }, 200);
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
