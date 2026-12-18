import { useCallback, useEffect, useState } from 'react'
import { Building2, Check, ExternalLink, RefreshCw, XCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { Profile } from '../../contexts/AuthContext'
import type { SolicitacaoAlteracaoRow, SolicitacaoPainelRow } from '../../types'
import { Button, EmptyState, ErrorBox, Spinner } from '../../components/ui'
import ConfirmActionModal from '../../components/ConfirmActionModal'
import ActionTooltip from '../../components/ActionTooltip'

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(iso),
    )
  } catch {
    return '—'
  }
}

type PendingDecision =
  | { scope: 'data'; kind: 'approve' | 'reject'; item: SolicitacaoAlteracaoRow }
  | { scope: 'dashboard'; kind: 'approve' | 'reject'; item: SolicitacaoPainelRow }
  | null

export default function DataRequestsTab() {
  const [rows, setRows] = useState<SolicitacaoAlteracaoRow[] | null>(null)
  const [dashRequests, setDashRequests] = useState<SolicitacaoPainelRow[] | null>(null)
  const [profilesById, setProfilesById] = useState<Record<string, Profile>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [decision, setDecision] = useState<PendingDecision>(null)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const [reqRes, dashReqRes, profRes] = await Promise.all([
      supabase
        .from('solicitacoes_alteracao')
        .select('*')
        .eq('status', 'Pendente')
        .order('criado_em', { ascending: false }),
      supabase
        .from('solicitacoes_paineis')
        .select('*')
        .eq('status', 'Pendente')
        .order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, nome, full_name, email, nome_empresa'),
    ])

    const err = reqRes.error || dashReqRes.error
    if (err) {
      setError(translateError(err))
      return
    }
    if (profRes.data) {
      const map: Record<string, Profile> = {}
      for (const p of profRes.data as Profile[]) map[p.id] = p
      setProfilesById(map)
    }
    setRows((reqRes.data ?? []) as SolicitacaoAlteracaoRow[])
    setDashRequests((dashReqRes.data ?? []) as SolicitacaoPainelRow[])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function executeDecision() {
    if (!decision) return
    setBusyId(decision.item.id)
    setError(null)
    setFeedback(null)

    if (decision.scope === 'data') {
      const { kind, item } = decision
      if (kind === 'approve') {
        const { error: err } = await supabase.rpc('master_aprovar_solicitacao', {
          p_solicitacao_id: item.id,
        })
        setBusyId(null)
        setDecision(null)
        if (err) {
          setError(translateError(err))
          return
        }
        setFeedback('Solicitação de dados aprovada e aplicada com sucesso.')
        load()
        return
      }

      const { error: err } = await supabase
        .from('solicitacoes_alteracao')
        .update({ status: 'Recusado' })
        .eq('id', item.id)
      setBusyId(null)
      setDecision(null)
      if (err) {
        setError(translateError(err))
        return
      }
      setFeedback('Solicitação de dados recusada com sucesso.')
      load()
      return
    }

    // Solicitação de novo painel (solicitacoes_paineis)
    const nextStatus = decision.kind === 'approve' ? 'Aprovado' : 'Recusado'
    const { error: err } = await supabase
      .from('solicitacoes_paineis')
      .update({ status: nextStatus })
      .eq('id', decision.item.id)
    setBusyId(null)
    setDecision(null)
    if (err) {
      setError(translateError(err))
      return
    }
    setFeedback(
      nextStatus === 'Aprovado'
        ? `Solicitação de painel "${decision.item.titulo_painel}" marcada como Aprovada.`
        : `Solicitação de painel "${decision.item.titulo_painel}" marcada como Recusada.`,
    )
    load()
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Solicitações</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Pedidos pendentes de novos painéis (Admins) e alterações de dados aguardando o Master.
          </p>
        </div>
        <ActionTooltip label="Atualizar solicitações pendentes">
          <Button onClick={load}>
            <RefreshCw size={15} /> Atualizar
          </Button>
        </ActionTooltip>
      </div>

      <ErrorBox message={error} />
      {feedback && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">
          {feedback}
        </p>
      )}

      {/* Seção 1: Solicitações de Novos Painéis enviadas por Admins */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Solicitações de Novos Painéis</h2>
          <p className="text-xs text-zinc-400">
            Pedidos enviados por administradores de empresas (<code>solicitacoes_paineis</code>).
          </p>
        </div>

        {!dashRequests && !error && <Spinner />}
        {dashRequests && dashRequests.length === 0 && (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40">
            <EmptyState text="Nenhuma solicitação de novo painel pendente." />
          </div>
        )}

        {dashRequests && dashRequests.length > 0 && (
          <div className="space-y-3">
            {dashRequests.map((req) => {
              const admin = profilesById[req.admin_id]
              const isBusy = busyId === req.id
              return (
                <div
                  key={req.id}
                  className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-brand/30 bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">
                          <Building2 size={12} /> {req.nome_empresa}
                        </span>
                        <h3 className="font-semibold text-zinc-100">{req.titulo_painel}</h3>
                      </div>
                      <p className="text-xs text-zinc-400">
                        Solicitante:{' '}
                        <strong className="text-zinc-200">
                          {admin?.nome || admin?.full_name || admin?.email || req.admin_id}
                        </strong>{' '}
                        · {formatDate(req.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <ActionTooltip label="Recusar solicitação de painel">
                        <Button
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() =>
                            setDecision({ scope: 'dashboard', kind: 'reject', item: req })
                          }
                          className="text-red-400 hover:text-red-300"
                        >
                          <XCircle size={15} /> Recusar
                        </Button>
                      </ActionTooltip>
                      <ActionTooltip label="Aprovar solicitação de painel">
                        <Button
                          variant="primary"
                          loading={isBusy}
                          onClick={() =>
                            setDecision({ scope: 'dashboard', kind: 'approve', item: req })
                          }
                        >
                          <Check size={15} /> Aprovar
                        </Button>
                      </ActionTooltip>
                    </div>
                  </div>

                  <p className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-sm text-zinc-300">
                    {req.descricao}
                  </p>

                  {req.link_referencia && (
                    <a
                      href={req.link_referencia}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-brand hover:underline"
                    >
                      <ExternalLink size={12} /> Referência: {req.link_referencia}
                    </a>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Seção 2: Solicitações de Alteração de Dados */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Solicitações de Dados</h2>
          <p className="text-xs text-zinc-400">
            Pedidos pendentes de edição ou exclusão (<code>solicitacoes_alteracao</code>).
          </p>
        </div>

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
                  className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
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
                          {requester?.nome ||
                            requester?.full_name ||
                            requester?.email ||
                            item.solicitante_id}
                        </strong>
                        {requester?.email ? ` (${requester.email})` : ''} ·{' '}
                        {formatDate(item.criado_em)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <ActionTooltip label="Recusar solicitação">
                        <Button
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => setDecision({ scope: 'data', kind: 'reject', item })}
                          className="text-red-400 hover:text-red-300"
                        >
                          <XCircle size={15} /> Recusar
                        </Button>
                      </ActionTooltip>
                      <ActionTooltip label="Aprovar e aplicar alteração">
                        <Button
                          variant="primary"
                          loading={isBusy}
                          onClick={() => setDecision({ scope: 'data', kind: 'approve', item })}
                        >
                          <Check size={15} /> Aprovar
                        </Button>
                      </ActionTooltip>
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
      </section>

      {decision && (
        <ConfirmActionModal
          open={Boolean(decision)}
          title={
            decision.scope === 'dashboard'
              ? decision.kind === 'approve'
                ? 'Aprovar solicitação de painel?'
                : 'Recusar solicitação de painel?'
              : decision.kind === 'approve'
                ? 'Aprovar solicitação de alteração?'
                : 'Recusar solicitação de alteração?'
          }
          description={
            decision.scope === 'dashboard' ? (
              <>
                Tem certeza que deseja{' '}
                {decision.kind === 'approve' ? 'aprovar' : 'recusar'} o pedido do painel{' '}
                <strong className="text-zinc-200">{decision.item.titulo_painel}</strong> da empresa{' '}
                <strong className="text-zinc-100">{decision.item.nome_empresa}</strong>?
              </>
            ) : decision.kind === 'approve' ? (
              <>
                Tem certeza que deseja aprovar o pedido de{' '}
                <strong className="text-zinc-200">{decision.item.tipo_solicitacao}</strong> em{' '}
                <code className="text-zinc-200">{decision.item.tabela_alvo}</code>? A alteração será
                aplicada imediatamente no banco de dados.
              </>
            ) : (
              <>
                Tem certeza que deseja recusar o pedido de{' '}
                <strong className="text-zinc-200">{decision.item.tipo_solicitacao}</strong> em{' '}
                <code className="text-zinc-200">{decision.item.tabela_alvo}</code>? Nenhuma alteração
                será aplicada.
              </>
            )
          }
          confirmLabel={decision.kind === 'approve' ? 'Sim, aprovar' : 'Sim, recusar'}
          variant={decision.kind === 'reject' ? 'destructive' : 'primary'}
          loading={Boolean(busyId)}
          onConfirm={executeDecision}
          onCancel={() => setDecision(null)}
        />
      )}
    </div>
  )
}
