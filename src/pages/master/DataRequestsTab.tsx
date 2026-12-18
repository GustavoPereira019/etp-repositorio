import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Building2,
  Check,
  ExternalLink,
  RefreshCw,
  Rocket,
  Trash2,
  XCircle,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { Profile } from '../../contexts/AuthContext'
import type {
  NivelAcesso,
  SolicitacaoAlteracaoRow,
  SolicitacaoExclusaoUsuarioRow,
  SolicitacaoPainelRow,
} from '../../types'
import { Button, EmptyState, ErrorBox, Field, Modal, Spinner, inputCls } from '../../components/ui'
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

function validHttpsUrl(u: string) {
  try {
    return new URL(u).protocol === 'https:'
  } catch {
    return false
  }
}

type DashFilter = 'Todos' | 'Pendente' | 'Aprovado' | 'Recusado'
type PendingDataDecision = { kind: 'approve' | 'reject'; item: SolicitacaoAlteracaoRow } | null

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

function ApproveAndPublishModal({
  request,
  onClose,
  onPublished,
}: {
  request: SolicitacaoPainelRow
  onClose: () => void
  onPublished: (message: string) => void
}) {
  const [titulo, setTitulo] = useState(request.titulo_painel)
  const [embedUrl, setEmbedUrl] = useState(request.link_referencia ?? '')
  const [descricao, setDescricao] = useState(request.descricao ?? '')
  const [nivelAcesso, setNivelAcesso] = useState<NivelAcesso>('todos')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const alreadyApproved = request.status === 'Aprovado'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const cleanTitulo = titulo.trim()
    const cleanUrl = embedUrl.trim()
    const cleanDesc = descricao.trim()

    if (!cleanTitulo) {
      setError('Informe o título do painel.')
      return
    }
    if (!cleanUrl || !validHttpsUrl(cleanUrl)) {
      setError('Informe uma URL válida do Power BI ou Fabric iniciando com https://')
      return
    }

    setSaving(true)
    try {
      let dashboardId = request.dashboard_id ?? null

      // 1. Cria o painel em public.dashboards apenas se ainda não existir dashboard_id
      if (!dashboardId) {
        const { data: created, error: insertErr } = await supabase
          .from('dashboards')
          .insert({
            titulo: cleanTitulo,
            title: cleanTitulo,
            descricao: cleanDesc || null,
            description: cleanDesc || null,
            embed_url: cleanUrl,
            nome_empresa: request.nome_empresa,
            nivel_acesso: nivelAcesso,
            ativo: true,
            is_active: true,
          })
          .select('id')
          .single()

        if (insertErr || !created?.id) {
          console.error('[ApproveAndPublishModal] Erro ao inserir em dashboards:', insertErr)
          setError(translateError(insertErr ?? 'Falha ao publicar painel.'))
          setSaving(false)
          return
        }
        dashboardId = created.id as string
      }

      // 2. Marca a solicitação como Aprovada via RPC (se ainda não estava aprovada)
      if (!alreadyApproved) {
        const { error: rpcErr } = await supabase.rpc('master_decidir_solicitacao_painel', {
          p_id: request.id,
          p_status: 'Aprovado',
          p_observacao_master: null,
        })
        if (rpcErr) {
          console.error(
            '[ApproveAndPublishModal] Erro ao aprovar via master_decidir_solicitacao_painel:',
            rpcErr,
          )
          setError(translateError(rpcErr))
          setSaving(false)
          return
        }
      }

      // 3. Salva o dashboard_id na solicitação para rastreabilidade e evitar duplicidade
      const { error: linkErr } = await supabase
        .from('solicitacoes_paineis')
        .update({ dashboard_id: dashboardId })
        .eq('id', request.id)

      if (linkErr) {
        console.error(
          '[ApproveAndPublishModal] Painel criado, mas falha ao vincular dashboard_id na solicitação:',
          linkErr,
        )
      }

      onPublished(
        `Painel "${cleanTitulo}" publicado automaticamente para ${request.nome_empresa} e solicitação aprovada.`,
      )
      onClose()
    } catch (err) {
      console.error('[ApproveAndPublishModal] Exceção ao aprovar/publicar painel:', err)
      setError(translateError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={alreadyApproved ? 'Publicar Painel Aprovado' : 'Aprovar e Publicar Painel'}
      onClose={() => !saving && onClose()}
    >
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <p className="text-xs text-zinc-400">
          Revise os dados abaixo. Ao confirmar, o painel será publicado automaticamente em{' '}
          <strong className="text-zinc-200">{request.nome_empresa}</strong> e liberado conforme o
          nível de acesso escolhido.
        </p>

        <Field label="Título do Painel">
          <input
            required
            className={inputCls}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Nome do painel"
          />
        </Field>

        <Field
          label="Link / URL do Painel (obrigatório)"
          hint="Endereço embed/público do Power BI ou Microsoft Fabric (https://...)."
        >
          <input
            required
            type="url"
            className={inputCls}
            value={embedUrl}
            onChange={(e) => setEmbedUrl(e.target.value)}
            placeholder="https://app.powerbi.com/view?r=..."
          />
        </Field>

        <Field label="Descrição">
          <textarea
            rows={2}
            className={inputCls}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Empresa">
            <input
              disabled
              readOnly
              value={request.nome_empresa}
              className={`${inputCls} cursor-not-allowed opacity-60`}
            />
          </Field>

          <Field label="Nível de Acesso">
            <select
              className={inputCls}
              value={nivelAcesso}
              onChange={(e) => setNivelAcesso(e.target.value as NivelAcesso)}
            >
              <option value="todos">Todos da empresa (Padrão)</option>
              <option value="especificos">Pessoas específicas</option>
              <option value="admin_only">Somente Admin e Master</option>
            </select>
          </Field>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" disabled={saving} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            <Rocket size={14} />{' '}
            {alreadyApproved ? 'Publicar Painel' : 'Aprovar e Publicar Painel'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function DataRequestsTab() {
  const [rows, setRows] = useState<SolicitacaoAlteracaoRow[] | null>(null)
  const [dashRequests, setDashRequests] = useState<SolicitacaoPainelRow[] | null>(null)
  const [delRequests, setDelRequests] = useState<SolicitacaoExclusaoUsuarioRow[] | null>(null)
  const [dashFilter, setDashFilter] = useState<DashFilter>('Todos')
  const [delFilter, setDelFilter] = useState<DashFilter>('Todos')
  const [profilesById, setProfilesById] = useState<Record<string, Profile>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [dataDecision, setDataDecision] = useState<PendingDataDecision>(null)
  const [approvingDash, setApprovingDash] = useState<SolicitacaoPainelRow | null>(null)
  const [rejectingDash, setRejectingDash] = useState<SolicitacaoPainelRow | null>(null)
  const [approvingDel, setApprovingDel] = useState<SolicitacaoExclusaoUsuarioRow | null>(null)
  const [rejectingDel, setRejectingDel] = useState<SolicitacaoExclusaoUsuarioRow | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const [reqRes, dashReqRes, delReqRes, profRes] = await Promise.all([
      supabase
        .from('solicitacoes_alteracao')
        .select('*')
        .eq('status', 'Pendente')
        .order('criado_em', { ascending: false }),
      supabase
        .from('solicitacoes_paineis')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('solicitacoes_exclusao_usuario')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, nome, full_name, email, nome_empresa'),
    ])

    const err = reqRes.error || dashReqRes.error || delReqRes.error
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
    setDelRequests((delReqRes.data ?? []) as SolicitacaoExclusaoUsuarioRow[])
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

  const delCounts = useMemo(() => {
    const list = delRequests ?? []
    return {
      Todos: list.length,
      Pendente: list.filter((r) => r.status === 'Pendente').length,
      Aprovado: list.filter((r) => r.status === 'Aprovado').length,
      Recusado: list.filter((r) => r.status === 'Recusado').length,
    }
  }, [delRequests])

  const visibleDelRequests = useMemo(() => {
    const list = delRequests ?? []
    if (delFilter === 'Todos') return list
    return list.filter((r) => r.status === delFilter)
  }, [delRequests, delFilter])

  async function executeDataDecision() {
    if (!dataDecision) return
    const { kind, item } = dataDecision
    setBusyId(item.id)
    setError(null)
    setFeedback(null)

    if (kind === 'approve') {
      const { error: err } = await supabase.rpc('master_aprovar_solicitacao', {
        p_solicitacao_id: item.id,
      })
      setBusyId(null)
      setDataDecision(null)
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
    setDataDecision(null)
    if (err) {
      setError(translateError(err))
      return
    }
    setFeedback('Solicitação de dados recusada com sucesso.')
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

  async function confirmApproveDelete() {
    if (!approvingDel) return
    setBusyId(approvingDel.id)
    setError(null)
    setFeedback(null)

    const { error: err } = await supabase.rpc('master_decidir_solicitacao_exclusao', {
      p_solicitacao_id: approvingDel.id,
      p_status: 'Aprovado',
      p_observacao_master: null,
    })

    setBusyId(null)
    setApprovingDel(null)
    if (err) {
      console.error('[DataRequestsTab] Erro ao aprovar exclusão de usuário:', err)
      setError(translateError(err))
      return
    }
    setFeedback(
      `Solicitação aprovada e usuário ${approvingDel.target_nome} (${approvingDel.target_email}) excluído definitivamente.`,
    )
    load()
  }

  async function confirmRejectDelete() {
    if (!rejectingDel) return
    setBusyId(rejectingDel.id)
    setError(null)
    setFeedback(null)

    const { error: err } = await supabase.rpc('master_decidir_solicitacao_exclusao', {
      p_solicitacao_id: rejectingDel.id,
      p_status: 'Recusado',
      p_observacao_master: rejectReason.trim() || null,
    })

    setBusyId(null)
    if (err) {
      console.error('[DataRequestsTab] Erro ao recusar exclusão de usuário:', err)
      setError(translateError(err))
      return
    }
    const targetName = rejectingDel.target_nome
    setRejectingDel(null)
    setRejectReason('')
    setFeedback(`Solicitação de exclusão de ${targetName} recusada.`)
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
              const needsPublish = req.status === 'Aprovado' && !req.dashboard_id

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
                        {req.dashboard_id && (
                          <span className="inline-flex rounded-full border border-brand/20 bg-brand/5 px-2 py-0.5 text-[10px] text-brand">
                            Publicado
                          </span>
                        )}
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
                              ? 'Revisar, reaprovar e publicar painel'
                              : 'Revisar dados, aprovar e publicar painel automaticamente'
                          }
                        >
                          <Button
                            variant="primary"
                            loading={isBusy}
                            onClick={() => setApprovingDash(req)}
                            className="whitespace-nowrap"
                          >
                            <Check size={15} /> Aprovar
                          </Button>
                        </ActionTooltip>
                      )}
                      {needsPublish && (
                        <ActionTooltip label="Concluir publicação deste painel aprovado em dashboards">
                          <Button
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => setApprovingDash(req)}
                            className="whitespace-nowrap text-xs"
                          >
                            <Rocket size={14} /> Publicar Painel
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
                      <ExternalLink size={12} /> Link informado: {req.link_referencia}
                    </a>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Seção 2: Exclusões de Usuários solicitadas por Admins */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Exclusões de Usuários</h2>
            <p className="text-xs text-zinc-400">
              Solicitações de exclusão definitiva enviadas por administradores (
              <code>solicitacoes_exclusao_usuario</code>).
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {filterLabels.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setDelFilter(key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  delFilter === key
                    ? 'bg-zinc-800 text-white'
                    : 'border border-zinc-800 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <span>{label}</span>
                <span className="rounded bg-zinc-950/70 px-1.5 py-0.5 text-[10px] text-zinc-300">
                  {delCounts[key]}
                </span>
              </button>
            ))}
          </div>
        </div>

        {!delRequests && !error && <Spinner />}
        {delRequests && visibleDelRequests.length === 0 && (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40">
            <EmptyState text="Nenhuma solicitação de exclusão de usuário encontrada para este filtro." />
          </div>
        )}

        {delRequests && visibleDelRequests.length > 0 && (
          <div className="space-y-3">
            {visibleDelRequests.map((item) => {
              const admin = profilesById[item.admin_id]
              const isBusy = busyId === item.id
              const isPending = item.status === 'Pendente'

              return (
                <div
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-brand/30 bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">
                          <Building2 size={12} /> {item.nome_empresa}
                        </span>
                        <h3 className="font-semibold text-zinc-100">{item.target_nome}</h3>
                        <span className="text-xs text-zinc-400">({item.target_email})</span>
                        <DashStatusBadge status={item.status} />
                      </div>
                      <p className="text-xs text-zinc-400">
                        Solicitado por:{' '}
                        <strong className="text-zinc-200">
                          {admin?.nome || admin?.full_name || admin?.email || item.admin_id}
                        </strong>{' '}
                        · {formatDate(item.created_at)}
                      </p>
                    </div>

                    {isPending && (
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <ActionTooltip label="Recusar solicitação de exclusão">
                          <Button
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectReason(item.observacao_master ?? '')
                              setRejectingDel(item)
                            }}
                            className="whitespace-nowrap text-zinc-300 hover:text-white"
                          >
                            <XCircle size={15} /> Recusar
                          </Button>
                        </ActionTooltip>
                        <ActionTooltip label="Aprovar e excluir usuário definitivamente do Auth e profiles">
                          <Button
                            variant="danger"
                            loading={isBusy}
                            onClick={() => setApprovingDel(item)}
                            className="whitespace-nowrap"
                          >
                            <Trash2 size={14} /> Aprovar e Excluir
                          </Button>
                        </ActionTooltip>
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-sm text-zinc-300">
                    <span className="text-xs uppercase tracking-wider text-zinc-500">
                      Motivo informado pelo Admin
                    </span>
                    <p className="mt-1">{item.motivo}</p>
                  </div>

                  {item.status === 'Recusado' && item.observacao_master?.trim() && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-red-400" />
                      <div>
                        <p className="font-semibold text-red-100">Motivo da recusa do Master</p>
                        <p className="mt-0.5 text-red-200/85">{item.observacao_master}</p>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Seção 3: Solicitações de Alteração de Dados */}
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
                          onClick={() => setDataDecision({ kind: 'reject', item })}
                          className="text-red-400 hover:text-red-300"
                        >
                          <XCircle size={15} /> Recusar
                        </Button>
                      </ActionTooltip>
                      <ActionTooltip label="Aprovar e aplicar alteração">
                        <Button
                          variant="primary"
                          loading={isBusy}
                          onClick={() => setDataDecision({ kind: 'approve', item })}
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

      {/* Modal Aprovar e Publicar Painel */}
      {approvingDash && (
        <ApproveAndPublishModal
          request={approvingDash}
          onClose={() => setApprovingDash(null)}
          onPublished={(msg) => {
            setFeedback(msg)
            load()
          }}
        />
      )}

      {/* Modal Recusar Solicitação de Painel */}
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

      {/* Modal Recusar Solicitação de Exclusão de Usuário */}
      {rejectingDel && (
        <Modal
          title="Recusar Solicitação de Exclusão"
          onClose={() => {
            if (!busyId) {
              setRejectingDel(null)
              setRejectReason('')
            }
          }}
        >
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">
              Tem certeza que deseja recusar a exclusão de{' '}
              <strong className="text-zinc-100">{rejectingDel.target_nome}</strong> (
              {rejectingDel.target_email}) da empresa{' '}
              <strong className="text-zinc-100">{rejectingDel.nome_empresa}</strong>?
            </p>
            <div>
              <label className="mb-1.5 block text-sm text-zinc-300">
                Motivo da recusa (observação para o Admin)
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Informe o motivo da recusa..."
                className={inputCls}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => {
                  setRejectingDel(null)
                  setRejectReason('')
                }}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={Boolean(busyId)}
                onClick={confirmRejectDelete}
              >
                Confirmar Recusa
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Confirmação para Aprovar e Excluir Usuário */}
      {approvingDel && (
        <ConfirmActionModal
          open={Boolean(approvingDel)}
          title="Aprovar e excluir usuário definitivamente?"
          description={
            <>
              Tem certeza que deseja aprovar o pedido da empresa{' '}
              <strong className="text-zinc-200">{approvingDel.nome_empresa}</strong> e excluir{' '}
              <strong className="text-zinc-100">{approvingDel.target_nome}</strong> (
              {approvingDel.target_email})? O usuário será removido permanentemente do Supabase Auth
              e de <code>profiles</code>.
            </>
          }
          confirmLabel="Sim, aprovar e excluir"
          variant="destructive"
          loading={Boolean(busyId)}
          onConfirm={confirmApproveDelete}
          onCancel={() => setApprovingDel(null)}
        />
      )}

      {/* Confirmação para Solicitações de Dados */}
      {dataDecision && (
        <ConfirmActionModal
          open={Boolean(dataDecision)}
          title={
            dataDecision.kind === 'approve'
              ? 'Aprovar solicitação de alteração?'
              : 'Recusar solicitação de alteração?'
          }
          description={
            dataDecision.kind === 'approve' ? (
              <>
                Tem certeza que deseja aprovar o pedido de{' '}
                <strong className="text-zinc-200">{dataDecision.item.tipo_solicitacao}</strong> em{' '}
                <code className="text-zinc-200">{dataDecision.item.tabela_alvo}</code>? A alteração
                será aplicada imediatamente no banco de dados.
              </>
            ) : (
              <>
                Tem certeza que deseja recusar o pedido de{' '}
                <strong className="text-zinc-200">{dataDecision.item.tipo_solicitacao}</strong> em{' '}
                <code className="text-zinc-200">{dataDecision.item.tabela_alvo}</code>? Nenhuma
                alteração será aplicada.
              </>
            )
          }
          confirmLabel={dataDecision.kind === 'approve' ? 'Sim, aprovar' : 'Sim, recusar'}
          variant={dataDecision.kind === 'reject' ? 'destructive' : 'primary'}
          loading={Boolean(busyId)}
          onConfirm={executeDataDecision}
          onCancel={() => setDataDecision(null)}
        />
      )}
    </div>
  )
}
