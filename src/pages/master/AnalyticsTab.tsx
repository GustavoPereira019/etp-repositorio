import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  Ban,
  Clock,
  Crown,
  KeyRound,
  MonitorPlay,
  RefreshCw,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { Profile } from '../../contexts/AuthContext'
import {
  getDashboardTitle,
  isDashboardActive,
  isUserDashboardActive,
  type DashboardRow,
  type HistoricoAcessoRow,
  type SolicitacaoAlteracaoRow,
  type UserDashboardRow,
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

interface AnalyticsData {
  profiles: Profile[]
  dashboards: DashboardRow[]
  userDashboards: UserDashboardRow[]
  pendingRequests: SolicitacaoAlteracaoRow[]
  accessLogs: HistoricoAcessoRow[]
}

function dayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function shortDayLabel(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function AnalyticsTab() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [rangeDays, setRangeDays] = useState<7 | 30>(30)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setRefreshing(true)
    setError(null)
    const since30d = new Date()
    since30d.setDate(since30d.getDate() - 30)

    const [pRes, dRes, udRes, sRes, hRes] = await Promise.all([
      supabase.from('profiles').select('*'),
      supabase.from('dashboards').select('*'),
      supabase.from('user_dashboards').select('*'),
      supabase.from('solicitacoes_alteracao').select('*').eq('status', 'Pendente'),
      supabase
        .from('historico_acessos')
        .select('*')
        .gte('data_acesso', since30d.toISOString())
        .order('data_acesso', { ascending: true }),
    ])

    setRefreshing(false)
    const err = pRes.error || dRes.error || udRes.error || sRes.error || hRes.error
    if (err) {
      setError(translateError(err))
      return
    }

    setData({
      profiles: (pRes.data ?? []) as Profile[],
      dashboards: (dRes.data ?? []) as DashboardRow[],
      userDashboards: (udRes.data ?? []) as UserDashboardRow[],
      pendingRequests: (sRes.data ?? []) as SolicitacaoAlteracaoRow[],
      accessLogs: (hRes.data ?? []) as HistoricoAcessoRow[],
    })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const metrics = useMemo(() => {
    if (!data) return null
    const { profiles, dashboards, userDashboards, pendingRequests, accessLogs } = data

    const activeDashboards = dashboards.filter(isDashboardActive).length
    const totalDashboards = dashboards.length

    const activeUsers = profiles.filter((p) => p.status_acesso === 'Aprovado').length
    const blockedUsers = profiles.filter(
      (p) =>
        p.status_acesso === 'Bloqueado' ||
        (p.status_acesso as string | null) === 'Recusado' ||
        p.is_active === false,
    ).length
    const pendingSignups = profiles.filter(
      (p) => !p.status_acesso || p.status_acesso === 'Pendente',
    ).length
    const openDataRequests = pendingRequests.length
    const totalAccesses30d = accessLogs.length

    // Distribuição por Status (Donut)
    const statusChart = [
      { name: 'Ativos', value: activeUsers, color: '#34d399' },
      { name: 'Pendentes', value: pendingSignups, color: '#fbbf24' },
      { name: 'Bloqueados', value: blockedUsers, color: '#f87171' },
    ].filter((s) => s.value > 0)

    // Evolução de Acessos (7 ou 30 dias)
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
      const k = dayKey(d)
      accessSeries.push({ label: shortDayLabel(d), acessos: countsByDay.get(k) ?? 0 })
    }

    // Ranking / Top Painéis por vínculos ativos
    const linksByDash = new Map<string, number>()
    for (const ud of userDashboards) {
      if (isUserDashboardActive(ud)) {
        linksByDash.set(ud.dashboard_id, (linksByDash.get(ud.dashboard_id) ?? 0) + 1)
      }
    }
    const topDashboards = dashboards
      .map((d) => ({
        name:
          getDashboardTitle(d).length > 26
            ? getDashboardTitle(d).slice(0, 25) + '…'
            : getDashboardTitle(d),
        fullTitle: getDashboardTitle(d),
        vinculos: linksByDash.get(d.id) ?? 0,
      }))
      .sort((a, b) => b.vinculos - a.vinculos)
      .slice(0, 6)

    // Resumo por Perfil + Primeiro Acesso
    const masters = profiles.filter((p) => p.papel === 'Master').length
    const admins = profiles.filter(
      (p) => p.papel === 'Admin' || (!p.papel && p.role === 'admin'),
    ).length
    const comuns = profiles.filter(
      (p) => p.papel === 'Comum' || (!p.papel && p.role === 'client'),
    ).length
    const awaitingFirstAccess = profiles.filter((p) => p.primeiro_acesso === true).length

    return {
      activeDashboards,
      totalDashboards,
      activeUsers,
      blockedUsers,
      pendingSignups,
      openDataRequests,
      totalAccesses30d,
      statusChart,
      accessSeries,
      topDashboards,
      masters,
      admins,
      comuns,
      awaitingFirstAccess,
    }
  }, [data, rangeDays])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Análise & Métricas</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Visão analítica em tempo real de usuários, painéis, pendências e acessos ao portal.
          </p>
        </div>
        <ActionTooltip label="Recarregar indicadores e gráficos do Supabase">
          <Button onClick={load} loading={refreshing}>
            {!refreshing && <RefreshCw size={15} />} Atualizar dados
          </Button>
        </ActionTooltip>
      </div>

      <ErrorBox message={error} />

      {/* Skeleton inicial */}
      {!metrics && !error && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50"
              />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="h-72 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50" />
            <div className="h-72 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50" />
          </div>
        </div>
      )}

      {metrics && (
        <>
          {/* 5 Cards KPI */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                <MonitorPlay size={15} className="text-brand" /> Painéis Ativos
              </p>
              <p className="mt-3 text-3xl font-semibold">{metrics.activeDashboards}</p>
              <p className="mt-1 text-xs text-zinc-500">
                de {metrics.totalDashboards} cadastrados
              </p>
            </div>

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
              <p className="mt-1 text-xs text-zinc-500">desativados ou recusados</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                <Clock size={15} className="text-amber-400" /> Pendências
              </p>
              <p className="mt-3 text-3xl font-semibold text-amber-300">
                {metrics.pendingSignups + metrics.openDataRequests}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {metrics.pendingSignups} cadastros · {metrics.openDataRequests} dados
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                <Activity size={15} className="text-brand" /> Acessos (30d)
              </p>
              <p className="mt-3 text-3xl font-semibold">{metrics.totalAccesses30d}</p>
              <p className="mt-1 text-xs text-zinc-500">logins registrados</p>
            </div>
          </div>

          {/* Resumo por Perfil + Primeiro Acesso */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3">
              <span className="flex items-center gap-2 text-xs text-zinc-400">
                <Crown size={14} className="text-amber-300" /> Master
              </span>
              <span className="text-sm font-semibold text-zinc-100">{metrics.masters}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3">
              <span className="flex items-center gap-2 text-xs text-zinc-400">
                <Shield size={14} className="text-brand" /> Admin
              </span>
              <span className="text-sm font-semibold text-zinc-100">{metrics.admins}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3">
              <span className="flex items-center gap-2 text-xs text-zinc-400">
                <Users size={14} className="text-zinc-300" /> Comum
              </span>
              <span className="text-sm font-semibold text-zinc-100">{metrics.comuns}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3">
              <span className="flex items-center gap-2 text-xs text-zinc-400">
                <KeyRound size={14} className="text-amber-400" /> Aguardando 1º Acesso
              </span>
              <span className="text-sm font-semibold text-amber-300">
                {metrics.awaitingFirstAccess}
              </span>
            </div>
          </div>

          {/* Gráficos linha 1: Evolução de Acessos + Distribuição por Status */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 lg:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Evolução de Acessos ao Portal
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Logins bem-sucedidos nos últimos {rangeDays} dias
                  </p>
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
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics.accessSeries}>
                    <defs>
                      <linearGradient id="acessosGrad" x1="0" y1="0" x2="0" y2="1">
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
                      fill="url(#acessosGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <h2 className="text-sm font-semibold text-zinc-100">Usuários por Status</h2>
              <p className="text-xs text-zinc-500">Distribuição atual de contas</p>
              <div className="mt-2 h-52 w-full">
                {metrics.statusChart.length === 0 ? (
                  <p className="flex h-full items-center justify-center text-xs text-zinc-500">
                    Sem dados de usuários.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={metrics.statusChart}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={78}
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
              <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-zinc-400">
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

          {/* Gráfico linha 2: Ranking / Top Painéis */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
            <h2 className="text-sm font-semibold text-zinc-100">
              Top Painéis por Usuários Vinculados
            </h2>
            <p className="mb-4 text-xs text-zinc-500">
              Painéis com maior quantidade de vínculos ativos
            </p>
            {metrics.topDashboards.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-500">
                Nenhum painel cadastrado para ranquear.
              </p>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={metrics.topDashboards}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={150}
                      stroke="#a1a1aa"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="vinculos"
                      name="Usuários vinculados"
                      fill="#38bdf8"
                      radius={[0, 6, 6, 0]}
                      barSize={20}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
