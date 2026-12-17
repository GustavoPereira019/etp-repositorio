/**
 * Converte erros do Supabase/PostgreSQL/PostgREST em mensagens amigáveis em português.
 * Nunca devolve códigos, nomes de tabelas/colunas, stack traces ou texto técnico.
 */
const GENERIC = 'Não foi possível concluir a operação. Tente novamente em instantes.'

interface ErrorLike { code?: unknown; message?: unknown; details?: unknown; hint?: unknown; status?: unknown }

function asLike(err: unknown): ErrorLike {
  if (typeof err === 'string') return { message: err }
  if (err && typeof err === 'object') return err as ErrorLike
  return {}
}

export function translateError(err: unknown): string {
  const e = asLike(err)
  const code = typeof e.code === 'string' ? e.code : ''
  const text = [e.message, e.details, e.hint].filter((v): v is string => typeof v === 'string').join(' ')
  const lower = text.toLowerCase()

  // Duplicidade
  if (code === '23505' || lower.includes('duplicate key')) {
    if (lower.includes('idx_unica_solicitacao_pendente')) {
      return 'Solicitação já existente: já existe um pedido em análise para este registro. Aguarde a decisão do Master.'
    }
    return 'Já existe um registro com estes dados.'
  }
  if (code === '23503') return 'Este registro está relacionado a outros dados e não pode ser alterado ou removido.'
  if (code === '23502' || code === '23514' || code === '22P02' || code === '22001') {
    return 'Alguns dados informados são inválidos. Revise os campos e tente novamente.'
  }

  // Permissão
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Você não tem permissão para realizar esta ação.'
  }
  if (lower.includes('jwt expired') || lower.includes('not authenticated') || e.status === 401) {
    return 'Sua sessão expirou. Entre novamente para continuar.'
  }

  // Autenticação
  if (lower.includes('invalid login credentials')) return 'E-mail ou senha inválidos.'
  if (lower.includes('rate limit') || e.status === 429) return 'Muitas tentativas. Aguarde alguns instantes e tente novamente.'

  // Rede
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network request failed')) {
    return 'Falha de conexão. Verifique sua internet e tente novamente.'
  }

  // PostgREST / demais erros técnicos
  if (code.startsWith('PGRST')) return 'Não foi possível processar a solicitação. Tente novamente ou contate o suporte.'

  return GENERIC
}

/** Valida um PIN de 6 n�meros; retorna mensagem amig�vel ou null se v�lido. */
export function validatePin(pin: string): string | null {
  return /^\d{6}$/.test(pin) ? null : 'PIN inv�lido. Informe os 6 n�meros do seu PIN.'
}
