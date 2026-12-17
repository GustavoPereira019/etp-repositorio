import { useCallback } from 'react'
import { registrarAcesso } from '../services/securityService'
import { translateError, validatePin } from '../lib/errorTranslator'

/** Utilitários de segurança para componentes. */
export function useSecurity() {
  const logAccess = useCallback((userId: string) => registrarAcesso(userId), [])
  return { logAccess, translateError, validatePin }
}
