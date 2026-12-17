import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth, homeFor, type Role } from '../contexts/AuthContext'
import type { Papel } from '../types'

export function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-brand" />
    </div>
  )
}

/** Exige usuário autenticado e ativo. */
export function ProtectedRoute() {
  const { session, profile, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenLoader />
  if (!session || !profile) return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}

interface RoleGuardProps {
  role?: Role | Role[]
  papel?: Papel | Papel[]
  requireApproved?: boolean
}

/** Exige papel/role específico e (opcionalmente) status_acesso === 'Aprovado'. */
export function RoleGuard({ role, papel, requireApproved }: RoleGuardProps) {
  const { profile } = useAuth()
  if (!profile) return <Navigate to="/login" replace />

  if (requireApproved && profile.status_acesso !== 'Aprovado') {
    return <Navigate to="/painel" replace />
  }

  if (papel) {
    const allowedPapeis = ([] as Papel[]).concat(papel)
    if (!profile.papel || !allowedPapeis.includes(profile.papel)) {
      return <Navigate to={homeFor(profile)} replace />
    }
  }

  if (role) {
    const allowedRoles = ([] as Role[]).concat(role)
    if (!allowedRoles.includes(profile.role)) {
      return <Navigate to={homeFor(profile)} replace />
    }
  }

  return <Outlet />
}
