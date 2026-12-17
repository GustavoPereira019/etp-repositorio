import { useCallback, useEffect, useState } from 'react'
import { Check, RefreshCw, XCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { Profile } from '../../contexts/AuthContext'
import type { SolicitacaoAlteracaoRow } from '../../types'
import { Button, EmptyState, ErrorBox, Spinner } from '../../components/ui'

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(iso),
    )
  } catch {
    return '—'
  }
}

export default function DataRequestsTab() {
  const [rows, setRows] = useState<SolicitacaoAlteracaoRow[] | null>(null)
  const [profilesById, setProfilesById] = useState<Record<string, Profile>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const [reqRes, profRes] = await Promise.all([
      supabase
        .from('solicitacoes_alteracao')
        .select('*')
        .eq('status', 'Pendente')
        .order('criado_em', { ascending: false }),
      supabase.from('profiles').select('id, nome, full_name, email, nome_empresa'),
    ])

    if (reqRes.error) {
      setError(translateError(reqRes.error))
      return
    }
    if (profRes.data) {
      const map: Record<string, Profile> = {}
      for (const p of profRes.data as Profile[]) map[p.id] = p
      setProfilesById(map)
    }
    setRows(reqRes.data as SolicitacaoAlteracaoRow[])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function handleApprove(item: SolicitacaoAlteracaoRow) {
    setBusyId(item.id)
    setError(null)
    setFeedback(null)
    const { error: err } = await supabase.rpc('master_aprovar_solicitacao', {
      p_solicitacao_id: item.id,
    })
    setBusyId(null)
    if (err) {
      setError(translateError(err))
      return
    }
    setFeedback('Solicitação aprovada e aplicada com sucesso.')
    load()
  }

  async function handleReject(item: SolicitacaoAlteracaoRow) {
    setBusyId(item.id)
    setError(null)
    setFeedback(null)
    const { error: err } = await supabase
      .from('solicitacoes_alteracao')
      .update({ status: 'Recusado' })
      .eq('id', item.id)
    setBusyId(null)
    if (err) {
      setError(translateError(err))
      return
    }
    setFeedback('Solicitação recusada com sucesso.')
    load()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Solicitações de Dados</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Pedidos pendentes de edição ou exclusão aguardando decisão do Master.
          </p>
        </div>
        <Button onClick={load}>
          <RefreshCw size={15} /> Atualizar
        </Button>
      </div>

      <ErrorBox message={error} />
      {feedback && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">
          {feedback}
        </p>
      )}

      {!rows && !error && <Spinner />}
      {rows && rows.length === 0 && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40">
          <EmptyState text="Nenhuma solicitação de dados pendente no momento." />
        </div>
      )}

      {rows && rows.length > 0 && (
        <div className="space-y-4">
          {rows.map((item) => {
            const requester = profilesById[item.solicitante_id]
            const isBusy = busyId === item.id
            const isDelete = item.tipo_solicitacao.toLowerCase().includes('exclu')

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                          isDelete
                            ? 'border-red-500/30 bg-red-500/10 text-red-300'
                            : 'border-brand/30 bg-brand/10 text-brand'
                        }`}
                      >
                        {item.tipo_solicitacao}
                      </span>
                      <span className="font-mono text-xs text-zinc-400">
                        {item.tabela_alvo} · #{item.registro_id.slice(0, 8)}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400">
                      Solicitante:{' '}
                      <strong className="text-zinc-200">
                        {requester?.nome || requester?.full_name || requester?.email || item.solicitante_id}
                      </strong>
                      {requester?.email ? ` (${requester.email})` : ''} · {formatDate(item.criado_em)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => handleReject(item)}
                      className="text-red-400 hover:text-red-300"
                    >
                      <XCircle size={15} /> Recusar
                    </Button>
                    <Button
                      variant="primary"
                      loading={isBusy}
                      onClick={() => handleApprove(item)}
                    >
                      <Check size={15} /> Aprovar
                    </Button>
                  </div>
                </div>

                {item.motivo && (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-sm text-zinc-300">
                    <span className="text-xs uppercase tracking-wider text-zinc-500">Motivo</span>
                    <p className="mt-1">{item.motivo}</p>
                  </div>
                )}

                {item.dados_novos && Object.keys(item.dados_novos).length > 0 && (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
                    <span className="text-xs uppercase tracking-wider text-zinc-500">
                      Dados propostos
                    </span>
                    <pre className="mt-2 overflow-x-auto font-mono text-xs text-zinc-300">
                      {JSON.stringify(item.dados_novos, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
