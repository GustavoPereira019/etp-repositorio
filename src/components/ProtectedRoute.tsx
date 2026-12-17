import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth, homeFor, type Role } from '../contexts/AuthContext'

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

/** Exige um papel específico; caso contrário envia o usuário à sua área. */
export function RoleGuard({ role }: { role: Role | Role[] }) {
  const { profile } = useAuth()
  if (!profile) return <Navigate to="/login" replace />
  if (!([] as Role[]).concat(role).includes(profile.role)) return <Navigate to={homeFor(profile.role)} replace />
  return <Outlet />
}