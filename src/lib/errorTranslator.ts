/**
 * Converte erros do Supabase/PostgreSQL/PostgREST em mensagens curtas e amigáveis em português.
 * Nunca devolve códigos (23505, 42501, PGRST...), nomes de tabelas/colunas/índices/constraints ou stack traces.
 */
const GENERIC = 'Não foi possível concluir a operação. Tente novamente em instantes.'

interface ErrorLike {
  code?: unknown
  message?: unknown
  details?: unknown
  hint?: unknown
  status?: unknown
}

function asLike(err: unknown): ErrorLike {
  if (typeof err === 'string') return { message: err }
  if (err && typeof err === 'object') return err as ErrorLike
  return {}
}

export function translateError(err: unknown): string {
  const e = asLike(err)
  const code = typeof e.code === 'string' ? e.code : ''
  const text = [e.message, e.details, e.hint]
    .filter((v): v is string => typeof v === 'string')
    .join(' ')
  const lower = text.toLowerCase()

  // 1. E-mail não confirmado
  if (lower.includes('email not confirmed') || lower.includes('email_not_confirmed')) {
    return 'E-mail ainda não confirmado. Entre em contato com o suporte.'
  }

  // 2. Credenciais inválidas
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials') ||
    lower.includes('invalid email or password')
  ) {
    return 'E-mail ou senha inválidos.'
  }

  // 3. E-mail já cadastrado
  if (
    lower.includes('user already registered') ||
    lower.includes('already registered') ||
    lower.includes('already been registered') ||
    lower.includes('email_exists') ||
    lower.includes('já existe um usuário com este e-mail') ||
    lower.includes('este e-mail já está cadastrado')
  ) {
    return 'Este e-mail já está cadastrado.'
  }

  // 4. PIN inválido (6 dígitos)
  if (
    lower.includes('verificar_pin_recuperacao') ||
    lower.includes('pin inv') ||
    lower.includes('invalid pin') ||
    lower.includes('pin_invalido') ||
    (lower.includes('pin') && (lower.includes('6') || lower.includes('expir') || code === 'P0001'))
  ) {
    return 'PIN inválido. O código deve conter 6 números.'
  }

  // 5. Duplicidade / solicitação pendente (23505)
  if (code === '23505' || lower.includes('duplicate key') || lower.includes('unique constraint')) {
    if (
      lower.includes('idx_unica_solicitacao_pendente') ||
      lower.includes('solicitacoes_alteracao') ||
      lower.includes('solicitacao_pendente')
    ) {
      return 'Já existe uma solicitação pendente para este registro. Aguarde a análise.'
    }
    if (lower.includes('email')) {
      return 'Este e-mail já está cadastrado.'
    }
    return 'Já existe um registro com estes dados.'
  }

  // Integridade referencial / validação de dados
  if (code === '23503' || lower.includes('foreign key constraint')) {
    return 'Este registro está vinculado a outros dados e não pode ser removido.'
  }
  if (code === '23502' || code === '23514' || code === '22P02' || code === '22001') {
    return 'Dados inválidos. Revise os campos preenchidos e tente novamente.'
  }

  // 6. Permissão / RLS (42501)
  if (lower.includes('apenas o perfil master') || lower.includes('apenas o master')) {
    return 'Apenas o Master pode realizar esta ação.'
  }
  if (
    code === '42501' ||
    e.status === 403 ||
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('insufficient_privilege') ||
    lower.includes('acesso restrito')
  ) {
    return 'Você não tem permissão para realizar esta ação.'
  }

  // Sessão / limite de requisições
  if (lower.includes('jwt expired') || lower.includes('not authenticated') || e.status === 401) {
    return 'Sua sessão expirou. Faça login novamente.'
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || e.status === 429) {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes.'
  }

  // Rede
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed')
  ) {
    return 'Falha de conexão. Verifique sua internet e tente novamente.'
  }

  // Mensagens de negócio curtas vindas das nossas próprias Edge Functions (sem vazamento técnico)
  if (
    text &&
    !/\b(pgrst|postgres|sql|supabase|table|column|constraint|index|stack|error:|at\s+\w+|\d{5})\b/i.test(text) &&
    /[áàâãéêíóôõúç]/i.test(text) &&
    text.length <= 140
  ) {
    return text
  }

  if (code.startsWith('PGRST')) {
    return 'Não foi possível processar a solicitação. Tente novamente.'
  }

  return GENERIC
}

/** Valida formato de PIN (exatamente 6 dígitos numéricos); retorna mensagem amigável ou null se válido. */
export function validatePin(pin: string): string | null {
  return /^\d{6}$/.test(pin.trim()) ? null : 'PIN inválido. O código deve conter 6 números.'
}
