import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Crown,
  LayoutDashboard,
  LogOut,
  Maximize2,
  Minimize2,
  MonitorPlay,
  RefreshCw,
  UserCog,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { translateError } from '../lib/errorTranslator'
import { getProfileName, useAuth } from '../contexts/AuthContext'
import {
  getDashboardDescription,
  getDashboardTitle,
  isDashboardActive,
  isUserDashboardActive,
  type DashboardRow,
  type UserDashboardRow,
} from '../types'
import { Button, ErrorBox, Spinner } from '../components/ui'
import MyProfileModal from '../components/MyProfileModal'

function isValidHttpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

export default function Painel() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  const [dashboards, setDashboards] = useState<DashboardRow[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const frameContainerRef = useRef<HTMLDivElement | null>(null)

  const loadDashboards = useCallback(async () => {
    if (!profile) return
    setError(null)

    const { data: linksData, error: linksErr } = await supabase
      .from('user_dashboards')
      .select('*')
      .eq('user_id', profile.id)

    if (linksErr) {
      setError(translateError(linksErr))
      setDashboards([])
      return
    }

    const activeIds = (linksData as UserDashboardRow[])
      .filter(isUserDashboardActive)
      .map((l) => l.dashboard_id)

    if (activeIds.length === 0) {
      setDashboards([])
      setSelectedId(null)
      return
    }

    const { data: dashData, error: dashErr } = await supabase
      .from('dashboards')
      .select('*')
      .in('id', activeIds)
      .order('created_at', { ascending: true })

    if (dashErr) {
      setError(translateError(dashErr))
      setDashboards([])
      return
    }

    const isComum =
      profile.papel === 'Comum' || (!profile.papel && profile.role === 'client')

    const activeDashboards = (dashData as DashboardRow[]).filter((d) => {
      if (!isDashboardActive(d)) return false
      if (isComum && d.nivel_acesso === 'admin_only') return false
      return true
    })
    setDashboards(activeDashboards)
    setSelectedId((prev) =>
      prev && activeDashboards.some((d) => d.id === prev)
        ? prev
        : (activeDashboards[0]?.id ?? null),
    )
  }, [profile])

  useEffect(() => {
    loadDashboards()
  }, [loadDashboards])

  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  async function toggleFullscreen() {
    const el = frameContainerRef.current
    if (!el) return
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      /* navegador bloqueou fullscreen */
    }
  }

  const current = dashboards?.find((d) => d.id === selectedId) ?? null
  const isMaster = profile?.papel === 'Master' && profile?.status_acesso === 'Aprovado'
  const isAdmin = profile?.role === 'admin' || profile?.papel === 'Admin'

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#0f1014] px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="font-semibold tracking-tight">
            Elite Tech <span className="text-brand">Pro</span>
          </span>
          <span className="hidden text-xs text-zinc-500 sm:inline">| Portal de Painéis</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isMaster && (
            <Button variant="ghost" onClick={() => navigate('/master')} className="text-amber-300">
              <Crown size={15} /> Master
            </Button>
          )}
          {isAdmin && (
            <Button variant="ghost" onClick={() => navigate('/admin')}>
              <LayoutDashboard size={15} /> Admin
            </Button>
          )}
          <Button variant="ghost" onClick={() => setProfileOpen(true)}>
            <UserCog size={15} /> Meu Perfil
          </Button>
          <div className="hidden border-l border-zinc-800 pl-3 text-right text-xs leading-tight md:block">
            <p className="font-medium text-zinc-200">{getProfileName(profile)}</p>
            <p className="text-zinc-500">{profile?.nome_empresa || profile?.email}</p>
          </div>
          <Button onClick={signOut}>
            <LogOut size={15} /> Sair
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 px-4 py-5 sm:px-6">
        <ErrorBox message={error} />

        {dashboards === null && !error && <Spinner />}

        {dashboards !== null && dashboards.length === 0 && !error && (
          <div className="my-auto flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-16 text-center">
            <MonitorPlay size={36} className="text-zinc-600" />
            <h1 className="mt-4 text-lg font-semibold">Nenhum painel vinculado</h1>
            <p className="mt-1 max-w-md text-sm text-zinc-400">
              No momento não há painéis ativos vinculados à sua conta. Entre em contato com o
              administrador para liberar o acesso.
            </p>
          </div>
        )}

        {dashboards !== null && dashboards.length > 0 && (
          <>
            {/* Barra de seleção de painéis */}
            {dashboards.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {dashboards.map((d) => {
                  const active = d.id === selectedId
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(d.id)
                        setReloadKey(0)
                      }}
                      className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                        active
                          ? 'bg-brand text-zinc-950'
                          : 'border border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      {getDashboardTitle(d)}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Container do iframe com controles de Recarregar e Tela Cheia */}
            {current && (
              <div
                ref={frameContainerRef}
                className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#0f1014]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
                  <div className="min-w-0">
                    <h1 className="truncate text-base font-semibold">
                      {getDashboardTitle(current)}
                    </h1>
                    {getDashboardDescription(current) && (
                      <p className="truncate text-xs text-zinc-400">
                        {getDashboardDescription(current)}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={() => setReloadKey((k) => k + 1)}
                      title="Recarregar painel"
                      className="px-3 py-1.5 text-xs"
                    >
                      <RefreshCw size={14} /> Recarregar
                    </Button>
                    <Button
                      onClick={toggleFullscreen}
                      title={isFullscreen ? 'Sair da tela cheia' : 'Abrir em tela cheia'}
                      className="px-3 py-1.5 text-xs"
                    >
                      {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                      {isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                    </Button>
                  </div>
                </div>

                <div className="relative flex-1 min-h-[72vh] w-full bg-zinc-950">
                  {isValidHttpsUrl(current.embed_url) ? (
                    <iframe
                      key={`${current.id}-${reloadKey}`}
                      title={getDashboardTitle(current)}
                      src={current.embed_url}
                      className="h-full min-h-[72vh] w-full border-0 bg-white"
                      allowFullScreen
                      referrerPolicy="no-referrer"
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                    />
                  ) : (
                    <div className="p-6">
                      <ErrorBox message="A URL configurada para este painel não é válida." />
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {profileOpen && <MyProfileModal onClose={() => setProfileOpen(false)} />}
    </div>
  )
}
