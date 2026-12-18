import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, Ban, KeyRound, MonitorPlay, RefreshCw, UserCheck } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { Profile } from '../../contexts/AuthContext'
import {
  isDashboardActive,
  type DashboardRow,
  type HistoricoAcessoRow,
} from '../../types'
import { Button, ErrorBox } from '../../components/ui'
import ActionTooltip from '../../components/ActionTooltip'

const TOOLTIP_STYLE = {
  backgroundColor: '#111317',
  border: '1px solid #27272a',
  borderRadius: '10px',
  color: '#f4f4f5',
  fontSize: '12px',
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function shortDayLabel(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

interface CompanyData {
  users: Profile[]
  dashboards: DashboardRow[]
  accessLogs: HistoricoAcessoRow[]
}

export default function Overview({ company }: { company: string }) {
  const [data, setData] = useState<CompanyData | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [rangeDays, setRangeDays] = useState<7 | 30>(30)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setRefreshing(true)
    setError(null)
    const since30d = new Date()
    since30d.setDate(since30d.getDate() - 30)

    const [uRes, dRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('nome_empresa', company),
      supabase.from('dashboards').select('*').eq('nome_empresa', company),
    ])

    const firstErr = uRes.error || dRes.error
    if (firstErr) {
      setRefreshing(false)
      setError(translateError(firstErr))
      return
    }

    const users = (uRes.data ?? []) as Profile[]
    const userIds = users.map((u) => u.id)

    let accessLogs: HistoricoAcessoRow[] = []
    if (userIds.length > 0) {
      const hRes = await supabase
        .from('historico_acessos')
        .select('*')
        .in('user_id', userIds)
        .gte('data_acesso', since30d.toISOString())
        .order('data_acesso', { ascending: true })

      if (hRes.error) {
        setRefreshing(false)
        setError(translateError(hRes.error))
        return
      }
      accessLogs = (hRes.data ?? []) as HistoricoAcessoRow[]
    }

    setRefreshing(false)
    setData({
      users,
      dashboards: (dRes.data ?? []) as DashboardRow[],
      accessLogs,
    })
  }, [company])

  useEffect(() => {
    load()
  }, [load])

  const metrics = useMemo(() => {
    if (!data) return null
    const { users, dashboards, accessLogs } = data

    const activeUsers = users.filter((u) => u.status_acesso === 'Aprovado').length
    const blockedUsers = users.filter(
      (u) =>
        u.status_acesso === 'Bloqueado' ||
        (u.status_acesso as string | null) === 'Recusado' ||
        u.is_active === false,
    ).length
    const pendingUsers = users.filter(
      (u) => !u.status_acesso || u.status_acesso === 'Pendente',
    ).length
    const activeDashboards = dashboards.filter(isDashboardActive).length
    const awaitingFirstAccess = users.filter((u) => u.primeiro_acesso === true).length
    const totalAccesses30d = accessLogs.length

    const statusChart = [
      { name: 'Ativos', value: activeUsers, color: '#34d399' },
      { name: 'Desativados', value: blockedUsers, color: '#f87171' },
      { name: 'Pendentes', value: pendingUsers, color: '#fbbf24' },
    ].filter((s) => s.value > 0)

    const countsByDay = new Map<string, number>()
    for (const log of accessLogs) {
      const k = dayKey(new Date(log.data_acesso))
      countsByDay.set(k, (countsByDay.get(k) ?? 0) + 1)
    }
    const accessSeries: { label: string; acessos: number }[] = []
    const today = new Date()
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(today.getDate() - i)
      accessSeries.push({ label: shortDayLabel(d), acessos: countsByDay.get(dayKey(d)) ?? 0 })
    }

    return {
      activeUsers,
      blockedUsers,
      activeDashboards,
      totalDashboards: dashboards.length,
      totalAccesses30d,
      awaitingFirstAccess,
      statusChart,
      accessSeries,
    }
  }, [data, rangeDays])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Resumo & Relatórios</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Indicadores exclusivos da empresa <strong className="text-zinc-200">{company}</strong>.
          </p>
        </div>
        <ActionTooltip label="Atualizar métricas da empresa">
          <Button onClick={load} loading={refreshing}>
            {!refreshing && <RefreshCw size={15} />} Atualizar dados
          </Button>
        </ActionTooltip>
      </div>

      <ErrorBox message={error} />

      {!metrics && !error && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50"
            />
          ))}
        </div>
      )}

      {metrics && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                <UserCheck size={15} className="text-emerald-400" /> Usuários Ativos
              </p>
              <p className="mt-3 text-3xl font-semibold text-emerald-300">{metrics.activeUsers}</p>
              <p className="mt-1 text-xs text-zinc-500">status Aprovado</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                <Ban size={15} className="text-red-400" /> Bloqueados
              </p>
              <p className="mt-3 text-3xl font-semibold text-red-300">{metrics.blockedUsers}</p>
              <p className="mt-1 text-xs text-zinc-500">desativados / bloqueados</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                <MonitorPlay size={15} className="text-brand" /> Painéis Ativos
              </p>
              <p className="mt-3 text-3xl font-semibold">{metrics.activeDashboards}</p>
              <p className="mt-1 text-xs text-zinc-500">
                de {metrics.totalDashboards} vinculados
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                <Activity size={15} className="text-brand" /> Acessos (30d)
              </p>
              <p className="mt-3 text-3xl font-semibold">{metrics.totalAccesses30d}</p>
              <p className="mt-1 text-xs text-zinc-500">logins da empresa</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                <KeyRound size={15} className="text-amber-400" /> 1º Acesso
              </p>
              <p className="mt-3 text-3xl font-semibold text-amber-300">
                {metrics.awaitingFirstAccess}
              </p>
              <p className="mt-1 text-xs text-zinc-500">aguardando login inicial</p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 lg:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Evolução de Acessos da Empresa
                  </h2>
                  <p className="text-xs text-zinc-500">Últimos {rangeDays} dias</p>
                </div>
                <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setRangeDays(7)}
                    className={`rounded-md px-2.5 py-1 transition ${
                      rangeDays === 7 ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    7 dias
                  </button>
                  <button
                    type="button"
                    onClick={() => setRangeDays(30)}
                    className={`rounded-md px-2.5 py-1 transition ${
                      rangeDays === 30 ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    30 dias
                  </button>
                </div>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics.accessSeries}>
                    <defs>
                      <linearGradient id="adminAcessosGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      width={30}
                    />
                    <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
                    <Area
                      type="monotone"
                      dataKey="acessos"
                      name="Acessos"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      fill="url(#adminAcessosGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <h2 className="text-sm font-semibold text-zinc-100">Usuários Ativos vs. Desativados</h2>
              <p className="text-xs text-zinc-500">Distribuição na empresa</p>
              <div className="mt-2 h-44 w-full">
                {metrics.statusChart.length === 0 ? (
                  <p className="flex h-full items-center justify-center text-xs text-zinc-500">
                    Sem usuários cadastrados.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={metrics.statusChart}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={46}
                        outerRadius={70}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {metrics.statusChart.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-zinc-400">
                {metrics.statusChart.map((item) => (
                  <span key={item.name} className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}: <strong className="text-zinc-200">{item.value}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
