import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { Profile } from '../../contexts/AuthContext'
import type { HistoricoAcessoRow } from '../../types'
import { Button, EmptyState, ErrorBox, Spinner } from '../../components/ui'

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso))
  } catch {
    return '—'
  }
}

function summarizeAgent(ua: string | null): string {
  if (!ua) return '—'
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Navegador'
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS/.test(ua)
      ? 'macOS'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : ''
  return os ? `${browser} · ${os}` : browser
}

export default function AuditTab() {
  const [rows, setRows] = useState<HistoricoAcessoRow[] | null>(null)
  const [profilesById, setProfilesById] = useState<Record<string, Profile>>({})
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const [hRes, pRes] = await Promise.all([
      supabase
        .from('historico_acessos')
        .select('*')
        .order('data_acesso', { ascending: false })
        .limit(200),
      supabase.from('profiles').select('id, nome, full_name, email, nome_empresa'),
    ])

    if (hRes.error) {
      setError(translateError(hRes.error))
      return
    }
    if (pRes.data) {
      const map: Record<string, Profile> = {}
      for (const p of pRes.data as Profile[]) map[p.id] = p
      setProfilesById(map)
    }
    setRows(hRes.data as HistoricoAcessoRow[])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Auditoria / Acessos</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Histórico dos últimos 200 logins bem-sucedidos registrados no portal.
          </p>
        </div>
        <Button onClick={load}>
          <RefreshCw size={15} /> Atualizar
        </Button>
      </div>

      <ErrorBox message={error} />
      {!rows && !error && <Spinner />}

      {rows && (
        <div className="overflow-x-auto rounded-2xl border border-zinc-800">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-zinc-800 bg-zinc-900/60 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3">Data / Hora</th>
                <th className="px-4 py-3">Usuário</th>
                <th className="px-4 py-3">Empresa</th>
                <th className="px-4 py-3">Navegador / Agente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {rows.map((r) => {
                const user = profilesById[r.user_id]
                return (
                  <tr key={r.id} className="hover:bg-zinc-900/40">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-zinc-300">
                      {formatDate(r.data_acesso)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-zinc-200">
                        {user?.nome || user?.full_name || '—'}
                      </p>
                      <p className="text-xs text-zinc-500">{user?.email || r.user_id}</p>
                    </td>
                    <td className="px-4 py-3 text-zinc-400">{user?.nome_empresa || '—'}</td>
                    <td className="max-w-[300px] px-4 py-3" title={r.ip_ou_agente || undefined}>
                      <p className="text-zinc-300">{summarizeAgent(r.ip_ou_agente)}</p>
                      {r.ip_ou_agente && (
                        <p className="truncate font-mono text-[11px] text-zinc-500">
                          {r.ip_ou_agente}
                        </p>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState text="Nenhum acesso registrado até o momento." />}
        </div>
      )}
    </div>
  )
}
