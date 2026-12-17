import { supabase } from '../lib/supabase'
import { invokeFunction } from '../lib/errors'
import { translateError, validatePin } from '../lib/errorTranslator'

export type ActionResult = { ok: true } | { ok: false; error: string }

/**
 * Registra o acesso em public.historico_acessos (user_id, data_acesso, ip_ou_agente).
 * Falhas são silenciosas: a auditoria nunca deve impedir o login.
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

/**
 * Etapa 1 da recuperação: valida e-mail + PIN de 6 dígitos via RPC verificar_pin_recuperacao.
 */
export async function verificarPinRecuperacao(email: string, pin: string): Promise<ActionResult> {
  const cleanEmail = email.trim().toLowerCase()
  const cleanPin = pin.trim()

  if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
    return { ok: false, error: 'Informe um e-mail válido.' }
  }
  const pinErr = validatePin(cleanPin)
  if (pinErr) return { ok: false, error: pinErr }

  const { data, error } = await supabase.rpc('verificar_pin_recuperacao', {
    p_email: cleanEmail,
    p_pin: cleanPin,
  })

  if (error) return { ok: false, error: translateError(error) }
  if (data !== true) return { ok: false, error: 'E-mail ou PIN de segurança inválidos.' }
  return { ok: true }
}

/**
 * Etapa 2 da recuperação: envia nova senha para a Edge Function reset-password-by-pin,
 * que revalida o PIN no servidor antes de atualizar a senha no Supabase Auth.
 */
export async function redefinirSenhaPorPin(
  email: string,
  pin: string,
  newPassword: string,
): Promise<ActionResult> {
  const cleanEmail = email.trim().toLowerCase()
  const cleanPin = pin.trim()

  const pinErr = validatePin(cleanPin)
  if (pinErr) return { ok: false, error: pinErr }
  if (newPassword.length < 8) {
    return { ok: false, error: 'A nova senha deve ter ao menos 8 caracteres.' }
  }

  const res = await invokeFunction<{ ok: boolean }>('reset-password-by-pin', {
    email: cleanEmail,
    pin: cleanPin,
    new_password: newPassword,
  })

  if (res.error) return { ok: false, error: res.error }
  return { ok: true }
}

/**
 * Troca a senha do próprio usuário autenticado via supabase.auth.updateUser.
 */
export async function atualizarMinhaSenha(newPassword: string): Promise<ActionResult> {
  if (newPassword.length < 8) {
    return { ok: false, error: 'A nova senha deve ter ao menos 8 caracteres.' }
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) return { ok: false, error: translateError(error) }
  return { ok: true }
}

/**
 * Atualiza o PIN de 6 dígitos do usuário autenticado em public.profiles (pin_seguranca).
 * O banco aplica hash bcrypt automaticamente via trigger.
 */
export async function atualizarMeuPin(userId: string, newPin: string): Promise<ActionResult> {
  const cleanPin = newPin.trim()
  const pinErr = validatePin(cleanPin)
  if (pinErr) return { ok: false, error: pinErr }

  const { error } = await supabase
    .from('profiles')
    .update({ pin_seguranca: cleanPin })
    .eq('id', userId)

  if (error) return { ok: false, error: translateError(error) }
  return { ok: true }
}

/**
 * Conclui o primeiro acesso: grava o PIN de 6 dígitos (hash via trigger) e define primeiro_acesso = false.
 */
export async function concluirPrimeiroAcessoPin(
  userId: string,
  newPin: string,
): Promise<ActionResult> {
  const cleanPin = newPin.trim()
  const pinErr = validatePin(cleanPin)
  if (pinErr) return { ok: false, error: pinErr }

  const { error } = await supabase
    .from('profiles')
    .update({ pin_seguranca: cleanPin, primeiro_acesso: false })
    .eq('id', userId)

  if (error) return { ok: false, error: translateError(error) }
  return { ok: true }
}
