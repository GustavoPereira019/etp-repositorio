import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Building2, Check, ExternalLink, RefreshCw, XCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { Profile } from '../../contexts/AuthContext'
import type { SolicitacaoAlteracaoRow, SolicitacaoPainelRow } from '../../types'
import { Button, EmptyState, ErrorBox, Modal, Spinner, inputCls } from '../../components/ui'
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

type DashFilter = 'Todos' | 'Pendente' | 'Aprovado' | 'Recusado'

type PendingDecision =
  | { scope: 'data'; kind: 'approve' | 'reject'; item: SolicitacaoAlteracaoRow }
  | { scope: 'dashboard'; kind: 'approve'; item: SolicitacaoPainelRow }
  | null

function DashStatusBadge({ status }: { status: SolicitacaoPainelRow['status'] }) {
  if (status === 'Aprovado') {
    return (
      <span className="inline-flex whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
        Aprovado
      </span>
    )
  }
  if (status === 'Recusado') {
    return (
      <span className="inline-flex whitespace-nowrap rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-xs text-red-300">
        Recusado
      </span>
    )
  }
  return (
    <span className="inline-flex whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-300">
      Pendente
    </span>
  )
}

export default function DataRequestsTab() {
  const [rows, setRows] = useState<SolicitacaoAlteracaoRow[] | null>(null)
  const [dashRequests, setDashRequests] = useState<SolicitacaoPainelRow[] | null>(null)
  const [dashFilter, setDashFilter] = useState<DashFilter>('Todos')
  const [profilesById, setProfilesById] = useState<Record<string, Profile>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [decision, setDecision] = useState<PendingDecision>(null)
  const [rejectingDash, setRejectingDash] = useState<SolicitacaoPainelRow | null>(null)
  const [rejectReason, setRejectReason] = useState('')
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

  const dashCounts = useMemo(() => {
    const list = dashRequests ?? []
    return {
      Todos: list.length,
      Pendente: list.filter((r) => r.status === 'Pendente').length,
      Aprovado: list.filter((r) => r.status === 'Aprovado').length,
      Recusado: list.filter((r) => r.status === 'Recusado').length,
    }
  }, [dashRequests])

  const visibleDashRequests = useMemo(() => {
    const list = dashRequests ?? []
    if (dashFilter === 'Todos') return list
    return list.filter((r) => r.status === dashFilter)
  }, [dashRequests, dashFilter])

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

    // Aprovar solicitação de painel (pendente ou previamente recusada)
    const { error: err } = await supabase.rpc('master_decidir_solicitacao_painel', {
      p_id: decision.item.id,
      p_status: 'Aprovado',
      p_observacao_master: null,
    })
    setBusyId(null)
    setDecision(null)
    if (err) {
      setError(translateError(err))
      return
    }
    setFeedback(`Solicitação de painel "${decision.item.titulo_painel}" aprovada com sucesso.`)
    load()
  }

  async function confirmRejectDash() {
    if (!rejectingDash) return
    setBusyId(rejectingDash.id)
    setError(null)
    setFeedback(null)

    const { error: err } = await supabase.rpc('master_decidir_solicitacao_painel', {
      p_id: rejectingDash.id,
      p_status: 'Recusado',
      p_observacao_master: rejectReason.trim() || null,
    })

    setBusyId(null)
    if (err) {
      setError(translateError(err))
      return
    }
    const title = rejectingDash.titulo_painel
    setRejectingDash(null)
    setRejectReason('')
    setFeedback(`Solicitação de painel "${title}" recusada com mensagem registrada.`)
    load()
  }

  const filterLabels: { key: DashFilter; label: string }[] = [
    { key: 'Todos', label: 'Todos' },
    { key: 'Pendente', label: 'Pendentes' },
    { key: 'Aprovado', label: 'Aprovados' },
    { key: 'Recusado', label: 'Recusados' },
  ]

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Solicitações</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Pedidos de novos painéis (Admins) e alterações de dados aguardando decisão do Master.
          </p>
        </div>
        <ActionTooltip label="Atualizar solicitações">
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
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Solicitações de Novos Painéis</h2>
            <p className="text-xs text-zinc-400">
              Pedidos enviados por administradores de empresas (<code>solicitacoes_paineis</code>).
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {filterLabels.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setDashFilter(key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  dashFilter === key
                    ? 'bg-zinc-800 text-white'
                    : 'border border-zinc-800 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <span>{label}</span>
                <span className="rounded bg-zinc-950/70 px-1.5 py-0.5 text-[10px] text-zinc-300">
                  {dashCounts[key]}
                </span>
              </button>
            ))}
          </div>
        </div>

        {!dashRequests && !error && <Spinner />}
        {dashRequests && visibleDashRequests.length === 0 && (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40">
            <EmptyState text="Nenhuma solicitação de painel encontrada para este filtro." />
          </div>
        )}

        {dashRequests && visibleDashRequests.length > 0 && (
          <div className="space-y-3">
            {visibleDashRequests.map((req) => {
              const admin = profilesById[req.admin_id]
              const isBusy = busyId === req.id
              const canApprove = req.status === 'Pendente' || req.status === 'Recusado'
              const canReject = req.status === 'Pendente'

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
                        <DashStatusBadge status={req.status} />
                      </div>
                      <p className="text-xs text-zinc-400">
                        Solicitante:{' '}
                        <strong className="text-zinc-200">
                          {admin?.nome || admin?.full_name || admin?.email || req.admin_id}
                        </strong>{' '}
                        · {formatDate(req.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 whitespace-nowrap">
                      {canReject && (
                        <ActionTooltip label="Recusar solicitação com motivo">
                          <Button
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectReason(req.observacao_master ?? '')
                              setRejectingDash(req)
                            }}
                            className="whitespace-nowrap text-red-400 hover:text-red-300"
                          >
                            <XCircle size={15} /> Recusar
                          </Button>
                        </ActionTooltip>
                      )}
                      {canApprove && (
                        <ActionTooltip
                          label={
                            req.status === 'Recusado'
                              ? 'Reaprovar solicitação previamente recusada'
                              : 'Aprovar solicitação de painel'
                          }
                        >
                          <Button
                            variant="primary"
                            loading={isBusy}
                            onClick={() =>
                              setDecision({ scope: 'dashboard', kind: 'approve', item: req })
                            }
                            className="whitespace-nowrap"
                          >
                            <Check size={15} /> Aprovar
                          </Button>
                        </ActionTooltip>
                      )}
                    </div>
                  </div>

                  <p className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-sm text-zinc-300">
                    {req.descricao}
                  </p>

                  {req.status === 'Recusado' && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-red-400" />
                      <div>
                        <p className="font-semibold text-red-100">Motivo da recusa registrado</p>
                        <p className="mt-0.5 text-red-200/85">
                          {req.observacao_master?.trim() || 'Sem motivo registrado.'}
                        </p>
                      </div>
                    </div>
                  )}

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

                    <div className="flex items-center gap-2 whitespace-nowrap">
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

      {/* Modal de recusa de solicitação de painel com motivo */}
      {rejectingDash && (
        <Modal
          title="Recusar Solicitação de Painel"
          onClose={() => {
            if (!busyId) {
              setRejectingDash(null)
              setRejectReason('')
            }
          }}
        >
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">
              Tem certeza que deseja recusar o pedido{' '}
              <strong className="text-zinc-100">{rejectingDash.titulo_painel}</strong> da empresa{' '}
              <strong className="text-zinc-100">{rejectingDash.nome_empresa}</strong>?
            </p>
            <div>
              <label className="mb-1.5 block text-sm text-zinc-300">
                Mensagem / Motivo da recusa
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explique o motivo da recusa para o administrador da empresa..."
                className={inputCls}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => {
                  setRejectingDash(null)
                  setRejectReason('')
                }}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={Boolean(busyId)}
                onClick={confirmRejectDash}
              >
                Confirmar Recusa
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {decision && (
        <ConfirmActionModal
          open={Boolean(decision)}
          title={
            decision.scope === 'dashboard'
              ? 'Aprovar solicitação de painel?'
              : decision.kind === 'approve'
                ? 'Aprovar solicitação de alteração?'
                : 'Recusar solicitação de alteração?'
          }
          description={
            decision.scope === 'dashboard' ? (
              <>
                Tem certeza que deseja aprovar o pedido do painel{' '}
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
