import { useState } from 'react'
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import {
  Activity,
  Crown,
  Eye,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorPlay,
  ShieldCheck,
  UserCog,
  X,
} from 'lucide-react'
import { getProfileName, useAuth } from '../contexts/AuthContext'
import MyProfileModal from '../components/MyProfileModal'
import AccessRequestsTab from './master/AccessRequestsTab'
import DataRequestsTab from './master/DataRequestsTab'
import MasterDashboardsTab from './master/MasterDashboardsTab'
import AuditTab from './master/AuditTab'

const tabs = [
  { to: '/master', label: 'Solicitações de Acesso', icon: ShieldCheck, end: true },
  { to: '/master/solicitacoes-dados', label: 'Solicitações de Dados', icon: FileCheck2, end: false },
  { to: '/master/paineis', label: 'Painéis e Vínculos', icon: MonitorPlay, end: false },
  { to: '/master/auditoria', label: 'Auditoria / Acessos', icon: Activity, end: false },
]

export default function Master() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 py-5">
        <div>
          <p className="font-semibold tracking-tight">
            Elite Tech <span className="text-brand">Pro</span>
          </p>
          <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            <Crown size={11} /> Master
          </span>
        </div>
        <button
          className="text-zinc-500 lg:hidden"
          onClick={() => setOpen(false)}
          aria-label="Fechar menu"
        >
          <X size={20} />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                isActive
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`
            }
          >
            <Icon size={17} /> {label}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-1.5 border-t border-zinc-800 p-4">
        <div className="px-1 pb-1 text-sm leading-tight">
          <p className="truncate font-medium">{getProfileName(profile)}</p>
          <p className="truncate text-xs text-zinc-500">{profile?.email}</p>
        </div>
        <button
          onClick={() => {
            setOpen(false)
            setProfileOpen(true)
          }}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
        >
          <UserCog size={16} /> Meu Perfil
        </button>
        <button
          onClick={() => navigate('/admin')}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
        >
          <LayoutDashboard size={16} /> Área Admin
        </button>
        <button
          onClick={() => navigate('/painel')}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
        >
          <Eye size={16} /> Ver como cliente
        </button>
        <button
          onClick={signOut}
          className="flex w-full items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
        >
          <LogOut size={16} /> Sair
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-zinc-800 bg-[#0f1014] lg:block">
        {sidebar}
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-zinc-800 bg-[#0f1014]">
            {sidebar}
          </aside>
        </div>
      )}
      <header className="flex items-center gap-3 border-b border-zinc-800 px-4 py-3 lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Abrir menu">
          <Menu size={22} />
        </button>
        <span className="font-semibold">
          Elite Tech <span className="text-brand">Pro</span>
        </span>
        <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
          Master
        </span>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 lg:px-10">
        <Routes>
          <Route index element={<AccessRequestsTab />} />
          <Route path="solicitacoes-dados" element={<DataRequestsTab />} />
          <Route path="paineis" element={<MasterDashboardsTab />} />
          <Route path="auditoria" element={<AuditTab />} />
          <Route path="*" element={<Navigate to="/master" replace />} />
        </Routes>
      </main>
      {profileOpen && <MyProfileModal onClose={() => setProfileOpen(false)} />}
    </div>
  )
}
