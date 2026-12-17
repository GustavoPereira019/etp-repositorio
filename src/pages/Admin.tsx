import { useState } from 'react'
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { Crown, Eye, LayoutDashboard, LogOut, Menu, MonitorPlay, UserCog, Users, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import MyProfileModal from '../components/MyProfileModal'
import Overview from './admin/Overview'
import Clients from './admin/Clients'
import Dashboards from './admin/Dashboards'

const tabs = [
  { to: '/admin', label: 'Visão Geral', icon: LayoutDashboard, end: true },
  { to: '/admin/clientes', label: 'Clientes', icon: Users, end: false },
  { to: '/admin/paineis', label: 'Painéis', icon: MonitorPlay, end: false },
]

export default function Admin() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 py-5">
        <div>
          <p className="font-semibold tracking-tight">Elite Tech <span className="text-brand">Pro</span></p>
          <span className="mt-1 inline-block rounded-md border border-brand/30 bg-brand/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand">Admin</span>
        </div>
        <button className="text-zinc-500 lg:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu"><X size={20} /></button>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
              isActive ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'}`}>
            <Icon size={17} /> {label}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-2 border-t border-zinc-800 p-4">
        <div className="px-1 text-sm leading-tight">
          <p className="truncate font-medium">{profile?.full_name || 'Administrador'}</p>
          <p className="truncate text-xs text-zinc-500">{profile?.email}</p>
        </div>
        {profile?.papel === 'Master' && profile?.status_acesso === 'Aprovado' && (
          <button
            onClick={() => navigate('/master')}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-amber-300 hover:bg-amber-500/10"
          >
            <Crown size={16} /> Central Master
          </button>
        )}
        <button
          onClick={() => {
            setOpen(false)
            setProfileOpen(true)
          }}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
        >
          <UserCog size={16} /> Meu Perfil
        </button>
        <button onClick={() => navigate('/painel')} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200">
          <Eye size={16} /> Ver como cliente
        </button>
        <button onClick={signOut} className="flex w-full items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800">
          <LogOut size={16} /> Sair
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-zinc-800 bg-[#0f1014] lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-zinc-800 bg-[#0f1014]">{sidebar}</aside>
        </div>
      )}
      <header className="flex items-center gap-3 border-b border-zinc-800 px-4 py-3 lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Abrir menu"><Menu size={22} /></button>
        <span className="font-semibold">Elite Tech <span className="text-brand">Pro</span></span>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 lg:px-10">
        <Routes>
          <Route index element={<Overview />} />
          <Route path="clientes" element={<Clients />} />
          <Route path="paineis" element={<Dashboards />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
      {profileOpen && <MyProfileModal onClose={() => setProfileOpen(false)} />}
    </div>
  )
}
