import { FunctionsHttpError } from '@supabase/supabase-js'
import { translateError } from './errorTranslator'
import { supabase } from './supabase'

/** Chama uma Edge Function e devolve mensagem de erro legível. */
export async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<{ data?: T; error?: string }> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (!error) return { data: data as T }
  if (error instanceof FunctionsHttpError) {
    try {
      const j = await error.context.json()
      if (j?.error) return { error: String(j.error) }
    } catch { /* ignora */ }
  }
  return { error: 'Não foi possível concluir a operação. Verifique se a Edge Function está publicada e tente novamente.' }
}
