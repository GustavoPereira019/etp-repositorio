import { FunctionsHttpError } from '@supabase/supabase-js'
import { translateError } from './errorTranslator'
import { supabase } from './supabase'

/** Chama uma Edge Function e devolve sempre mensagem amigável traduzida. */
export async function invokeFunction<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<{ data?: T; error?: string }> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (!error) return { data: data as T }
  if (error instanceof FunctionsHttpError) {
    try {
      const j = await error.context.json()
      if (j?.error) return { error: translateError(j.error) }
    } catch {
      /* ignora falha de parse */
    }
  }
  return { error: translateError(error) }
}
