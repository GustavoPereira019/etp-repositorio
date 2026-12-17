import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth, homeFor } from './contexts/AuthContext'
import { FullScreenLoader, ProtectedRoute, RoleGuard } from './components/ProtectedRoute'
import Login from './pages/Login'
import RecoverPassword from './pages/RecoverPassword'
import Admin from './pages/Admin'
import Painel from './pages/Painel'

function RootRedirect() {
  const { profile, session, loading } = useAuth()
  if (loading) return <FullScreenLoader />
  return <Navigate to={session && profile ? homeFor(profile.role) : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/recuperar-senha" element={<RecoverPassword />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<RoleGuard role="admin" />}>
          <Route path="/admin/*" element={<Admin />} />
        </Route>
        <Route element={<RoleGuard role={['client', 'admin']} />}>
          <Route path="/painel" element={<Painel />} />
        </Route>
      </Route>
      <Route path="*" element={<RootRedirect />} />
    </Routes>
  )
}