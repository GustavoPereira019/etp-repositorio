import { useState } from 'react'
import { LogOut, UserCog } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import MyProfileModal from './MyProfileModal'

export default function PlaceholderPage({ title, subtitle }: { title: string; subtitle: string }) {
  const { profile, signOut } = useAuth()
  const [profileOpen, setProfileOpen] = useState(false)
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
        <span className="font-semibold tracking-tight">
          Elite Tech <span className="text-brand">Pro</span>
        </span>
        <div className="flex items-center gap-4">
          <div className="text-right text-sm leading-tight">
            <p className="font-medium">{profile?.full_name || profile?.email}</p>
            <p className="text-xs uppercase tracking-wider text-zinc-500">{profile?.role}</p>
          </div>
          <button
            onClick={() => setProfileOpen(true)}
            className="flex items-center gap-2 rounded-lg border border-zinc-800 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
          >
            <UserCog size={16} /> Meu Perfil
          </button>
          <button
            onClick={signOut}
            className="flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
          >
            <LogOut size={16} /> Sair
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-16">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-10">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="mt-2 text-zinc-400">{subtitle}</p>
        </div>
      </main>
      {profileOpen && <MyProfileModal onClose={() => setProfileOpen(false)} />}
    </div>
  )
}