import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Link2, MonitorPlay, Plus, Users } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import { ErrorBox, Spinner } from '../../components/ui'

interface Counts { clients: number; dashboards: number; links: number }

export default function Overview() {
  const [counts, setCounts] = useState<Counts | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const [c, d, l] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'client').eq('is_active', true),
        supabase.from('dashboards').select('id', { count: 'exact', head: true }).eq('is_active', true),
        supabase.from('user_dashboards').select('id', { count: 'exact', head: true }).eq('is_active', true),
      ])
      if (!alive) return
      const err = c.error || d.error || l.error
      if (err) setError('Não foi possível carregar os indicadores: ' + translateError(err))
      else setCounts({ clients: c.count ?? 0, dashboards: d.count ?? 0, links: l.count ?? 0 })
    })()
    return () => { alive = false }
  }, [])

  const cards = counts && [
    { label: 'Clientes Ativos', value: counts.clients, icon: Users },
    { label: 'Painéis Cadastrados', value: counts.dashboards, icon: MonitorPlay },
    { label: 'Vínculos Ativos', value: counts.links, icon: Link2 },
  ]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Visão Geral</h1>
        <p className="mt-1 text-sm text-zinc-400">Resumo da operação do portal.</p>
      </div>
      <ErrorBox message={error} />
      {!counts && !error && <Spinner />}
      {cards && (
        <div className="grid gap-4 sm:grid-cols-3">
          {cards.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="flex items-center gap-2 text-sm text-zinc-400"><Icon size={16} /> {label}</p>
              <p className="mt-3 text-3xl font-semibold">{value}</p>
            </div>
          ))}
        </div>
      )}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
        <h2 className="text-sm font-medium text-zinc-300">Ações rápidas</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/admin/clientes?novo=1" className="inline-flex items-center gap-2 rounded-lg bg-brand px-3.5 py-2 text-sm font-semibold text-zinc-950 hover:bg-brand-dark"><Plus size={15} /> Cadastrar Cliente</Link>
          <Link to="/admin/paineis?novo=1" className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-200 hover:bg-zinc-800"><Plus size={15} /> Novo Painel</Link>
        </div>
      </div>
    </div>
  )
}
