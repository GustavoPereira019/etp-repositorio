import { useCallback } from 'react'
import {
  atualizarMeuPin,
  atualizarMinhaSenha,
  concluirPrimeiroAcessoPin,
  redefinirSenhaPorPin,
  registrarAcesso,
  verificarPinRecuperacao,
} from '../services/securityService'
import { translateError, validatePin } from '../lib/errorTranslator'

/** Hook com operações de segurança, auditoria e recuperação/troca de senha e PIN. */
export function useSecurity() {
  const logAccess = useCallback((userId: string) => registrarAcesso(userId), [])
  const verifyRecoveryPin = useCallback(
    (email: string, pin: string) => verificarPinRecuperacao(email, pin),
    [],
  )
  const resetPasswordByPin = useCallback(
    (email: string, pin: string, newPassword: string) =>
      redefinirSenhaPorPin(email, pin, newPassword),
    [],
  )
  const updatePassword = useCallback((newPassword: string) => atualizarMinhaSenha(newPassword), [])
  const updatePin = useCallback(
    (userId: string, newPin: string) => atualizarMeuPin(userId, newPin),
    [],
  )
  const completeFirstAccessPin = useCallback(
    (userId: string, newPin: string) => concluirPrimeiroAcessoPin(userId, newPin),
    [],
  )

  return {
    logAccess,
    verifyRecoveryPin,
    resetPasswordByPin,
    updatePassword,
    updatePin,
    completeFirstAccessPin,
    translateError,
    validatePin,
  }
}
