import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth, homeFor } from './contexts/AuthContext'
import { FullScreenLoader, ProtectedRoute, RoleGuard } from './components/ProtectedRoute'
import Login from './pages/Login'
import Register from './pages/Register'
import RecoverPassword from './pages/RecoverPassword'
import FirstAccess from './pages/FirstAccess'
import Admin from './pages/Admin'
import Master from './pages/Master'
import Painel from './pages/Painel'

function RootRedirect() {
  const { profile, session, loading } = useAuth()
  if (loading) return <FullScreenLoader />
  return <Navigate to={session && profile ? homeFor(profile) : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/cadastro" element={<Register />} />
      <Route path="/recuperar-senha" element={<RecoverPassword />} />
      <Route element={<ProtectedRoute allowFirstAccess />}>
        <Route path="/primeiro-acesso" element={<FirstAccess />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<RoleGuard papel="Master" requireApproved />}>
          <Route path="/master/*" element={<Master />} />
        </Route>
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
