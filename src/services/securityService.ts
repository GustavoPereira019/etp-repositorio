import { supabase } from '../lib/supabase'

/**
 * Registra o acesso em public.historico_acessos (user_id, data_acesso, ip_ou_agente).
 * Falhas são silenciosas: a auditoria nunca deve impedir o login.
 * O IP real só pode ser obtido no servidor; no front-end registra-se o user agent.
 */
export async function registrarAcesso(userId: string): Promise<void> {
  try {
    await supabase.from('historico_acessos').insert({
      user_id: userId,
      data_acesso: new Date().toISOString(),
      ip_ou_agente: navigator.userAgent.slice(0, 255),
    })
  } catch {
    /* ignora */
  }
}
