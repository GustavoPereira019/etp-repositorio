import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, Eye, Pencil, Plus, RefreshCw, RotateCcw, Send } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import { useAuth } from '../../contexts/AuthContext'
import {
  getDashboardDescription,
  getDashboardTitle,
  isDashboardActive,
  type DashboardRow,
  type SolicitacaoPainelRow,
} from '../../types'
import {
  Button,
  EmptyState,
  ErrorBox,
  Field,
  Modal,
  Spinner,
  StatusBadge,
  inputCls,
} from '../../components/ui'
import ActionTooltip from '../../components/ActionTooltip'
import ConfirmActionModal from '../../components/ConfirmActionModal'

function validUrl(u: string) {
  try {
    return new URL(u).protocol === 'https:'
  } catch {
    return false
  }
}

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(iso),
    )
  } catch {
    return '—'
  }
}

function RequestStatusBadge({ status }: { status: SolicitacaoPainelRow['status'] }) {
  if (status === 'Aprovado') {
    return (
      <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
        Aprovado
      </span>
    )
  }
  if (status === 'Recusado') {
    return (
      <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-xs text-red-300">
        Recusado
      </span>
    )
  }
  return (
    <span className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-300">
      Pendente
    </span>
  )
}

function RequestDashboardModal({
  company,
  adminId,
  editing,
  forceResend,
  onClose,
  onSaved,
}: {
  company: string
  adminId: string
  editing?: SolicitacaoPainelRow | null
  forceResend?: boolean
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [titulo, setTitulo] = useState(editing?.titulo_painel ?? '')
  const [descricao, setDescricao] = useState(editing?.descricao ?? '')
  const [linkRef, setLinkRef] = useState(editing?.link_referencia ?? '')
  const [saving, setSaving] = useState(false)
  const [confirmResend, setConfirmResend] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isEditing = Boolean(editing)
  const isRefused = editing?.status === 'Recusado'
  const shouldResend = Boolean(isRefused && forceResend)

  async function persist(reenviar: boolean) {
    const cleanTitulo = titulo.trim()
    const cleanDesc = descricao.trim()
    if (!cleanTitulo || !cleanDesc) {
      setError('Preencha o título e a descrição do painel desejado.')
      return
    }

    setSaving(true)
    setError(null)

    if (editing) {
      const { error: rpcErr } = await supabase.rpc('admin_atualizar_solicitacao_painel', {
        p_id: editing.id,
        p_titulo_painel: cleanTitulo,
        p_descricao: cleanDesc,
        p_link_referencia: linkRef.trim() || null,
        p_reenviar: reenviar,
      })
      setSaving(false)
      setConfirmResend(false)
      if (rpcErr) {
        setError(translateError(rpcErr))
        return
      }
      onSaved(
        reenviar
          ? 'Solicitação atualizada e reenviada ao Master para nova análise.'
          : 'Solicitação de painel atualizada com sucesso.',
      )
      onClose()
      return
    }

    const { error: err } = await supabase.from('solicitacoes_paineis').insert({
      admin_id: adminId,
      nome_empresa: company,
      titulo_painel: cleanTitulo,
      descricao: cleanDesc,
      link_referencia: linkRef.trim() || null,
      status: 'Pendente',
    })
    setSaving(false)

    if (err) {
      setError(translateError(err))
      return
    }
    onSaved('Solicitação de novo painel enviada ao Master com sucesso.')
    onClose()
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (shouldResend) {
      setConfirmResend(true)
      return
    }
    void persist(false)
  }

  const modalTitle = !isEditing
    ? 'Solicitar Novo Painel'
    : shouldResend
      ? 'Editar e Solicitar Novamente'
      : 'Editar Solicitação de Painel'

  return (
    <>
      <Modal title={modalTitle} onClose={onClose}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBox message={error} />

          {isRefused && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-400" />
              <div>
                <p className="font-semibold text-red-100">Motivo da recusa do Master</p>
                <p className="mt-1 text-red-200/85">
                  {editing?.observacao_master?.trim() ||
                    'Nenhum motivo específico foi informado pelo Master.'}
                </p>
              </div>
            </div>
          )}

          {!isEditing && (
            <p className="text-xs text-zinc-400">
              Envie os detalhes do painel desejado para a equipe Master configurar e liberar para{' '}
              <strong className="text-zinc-200">{company}</strong>.
            </p>
          )}

          <Field label="Título / Nome do Painel desejado">
            <input
              required
              className={inputCls}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex: Painel Financeiro Mensal"
            />
          </Field>

          <Field label="Descrição do que precisa ser analisado">
            <textarea
              required
              rows={3}
              className={inputCls}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descreva indicadores, filtros ou áreas que deseja acompanhar..."
            />
          </Field>

          <Field
            label="Link do Painel (URL Power BI / Fabric)"
            hint="Cole a URL pública/embed do Power BI ou Fabric para publicação direta após aprovação do Master."
          >
            <input
              type="url"
              className={inputCls}
              value={linkRef}
              onChange={(e) => setLinkRef(e.target.value)}
              placeholder="https://app.powerbi.com/view?r=..."
            />
          </Field>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" onClick={onClose}>
              Cancelar
            </Button>
            {isRefused && !shouldResend && (
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => setConfirmResend(true)}
              >
                <RotateCcw size={14} /> Salvar e Reenviar
              </Button>
            )}
            <Button type="submit" variant="primary" loading={saving}>
              {shouldResend ? (
                <>
                  <RotateCcw size={14} /> Solicitar Novamente
                </>
              ) : isEditing ? (
                'Salvar Alterações'
              ) : (
                <>
                  <Send size={14} /> Enviar Solicitação
                </>
              )}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmActionModal
        open={confirmResend}
        title="Reenviar solicitação de painel?"
        description={
          <>
            Tem certeza que deseja reenviar o pedido{' '}
            <strong className="text-zinc-200">{titulo.trim()}</strong> para o Master? O status
            voltará para <strong className="text-amber-300">Pendente</strong> para nova análise.
          </>
        }
        confirmLabel="Sim, solicitar novamente"
        variant="primary"
        loading={saving}
        onConfirm={() => persist(true)}
        onCancel={() => setConfirmResend(false)}
      />
    </>
  )
}

export default function Dashboards({ company }: { company: string }) {
  const { profile } = useAuth()
  const [dashboards, setDashboards] = useState<DashboardRow[] | null>(null)
  const [requests, setRequests] = useState<SolicitacaoPainelRow[] | null>(null)
  const [preview, setPreview] = useState<DashboardRow | null>(null)
  const [requestModal, setRequestModal] = useState<{
    editing: SolicitacaoPainelRow | null
    forceResend: boolean
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const [dRes, rRes] = await Promise.all([
      supabase
        .from('dashboards')
        .select('*')
        .eq('nome_empresa', company)
        .order('created_at', { ascending: true }),
      supabase
        .from('solicitacoes_paineis')
        .select('*')
        .eq('nome_empresa', company)
        .order('created_at', { ascending: false }),
    ])

    const err = dRes.error || rRes.error
    if (err) {
      setError(translateError(err))
      return
    }
    setDashboards((dRes.data ?? []) as DashboardRow[])
    setRequests((rRes.data ?? []) as SolicitacaoPainelRow[])
  }, [company])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="space-y-10">
      {/* Seção 1: Painéis da Empresa (somente leitura) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Painéis & Solicitações</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Painéis disponíveis para <strong className="text-zinc-200">{company}</strong> (somente
              leitura).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ActionTooltip label="Atualizar painéis e solicitações">
              <Button onClick={load}>
                <RefreshCw size={15} /> Atualizar
              </Button>
            </ActionTooltip>
            <ActionTooltip label="Solicitar criação de um novo painel ao Master">
              <Button
                variant="primary"
                onClick={() => setRequestModal({ editing: null, forceResend: false })}
              >
                <Plus size={16} /> Solicitar Novo Painel
              </Button>
            </ActionTooltip>
          </div>
        </div>

        <ErrorBox message={error} />
        {feedback && (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">
            {feedback}
          </p>
        )}

        {!dashboards && !error && <Spinner />}
        {dashboards && (
          <div className="overflow-x-auto rounded-2xl border border-zinc-800">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-800 bg-zinc-900/60 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-3 py-3">Título</th>
                  <th className="px-3 py-3">Descrição</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {dashboards.map((d) => (
                  <tr key={d.id} className="hover:bg-zinc-900/40">
                    <td className="px-3 py-3 font-medium">{getDashboardTitle(d)}</td>
                    <td className="max-w-[280px] truncate px-3 py-3 text-zinc-400">
                      {getDashboardDescription(d) || '—'}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge active={isDashboardActive(d)} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <ActionTooltip label="Abrir visualização do painel">
                        <Button variant="ghost" className="whitespace-nowrap" onClick={() => setPreview(d)}>
                          <Eye size={14} /> Visualizar painel
                        </Button>
                      </ActionTooltip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {dashboards.length === 0 && (
              <EmptyState text="Nenhum painel vinculado a esta empresa ainda." />
            )}
          </div>
        )}
      </section>

      {/* Seção 2: Histórico de Solicitações de Painéis */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Histórico de Solicitações</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Acompanhe, edite ou reenvie pedidos de novos painéis enviados ao Master.
          </p>
        </div>

        {requests && requests.length === 0 && (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40">
            <EmptyState text="Nenhuma solicitação de painel enviada até o momento." />
          </div>
        )}

        {requests && requests.length > 0 && (
          <div className="space-y-3">
            {requests.map((r) => {
              const isRefused = r.status === 'Recusado'
              const isPending = r.status === 'Pendente'
              const hasMasterNote = Boolean(r.observacao_master?.trim())

              return (
                <div
                  key={r.id}
                  className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-zinc-100">{r.titulo_painel}</h3>
                        <RequestStatusBadge status={r.status} />
                      </div>
                      <p className="text-xs text-zinc-500">Enviado em {formatDate(r.created_at)}</p>
                    </div>

                    <div className="flex items-center gap-2 whitespace-nowrap">
                      {isPending && (
                        <ActionTooltip label="Editar solicitação pendente">
                          <Button
                            variant="ghost"
                            onClick={() => setRequestModal({ editing: r, forceResend: false })}
                            className="whitespace-nowrap px-2.5 py-1.5 text-xs"
                          >
                            <Pencil size={13} /> Editar
                          </Button>
                        </ActionTooltip>
                      )}
                      {isRefused && (
                        <>
                          <ActionTooltip label="Editar campos da solicitação">
                            <Button
                              variant="ghost"
                              onClick={() => setRequestModal({ editing: r, forceResend: false })}
                              className="whitespace-nowrap px-2.5 py-1.5 text-xs"
                            >
                              <Pencil size={13} /> Editar
                            </Button>
                          </ActionTooltip>
                          <ActionTooltip label="Ajustar e reenviar solicitação para nova análise do Master">
                            <Button
                              variant="primary"
                              onClick={() => setRequestModal({ editing: r, forceResend: true })}
                              className="whitespace-nowrap px-2.5 py-1.5 text-xs"
                            >
                              <RotateCcw size={13} /> Solicitar Novamente
                            </Button>
                          </ActionTooltip>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-zinc-300">{r.descricao}</p>

                  {(isRefused || hasMasterNote) && (
                    <div
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                        isRefused
                          ? 'border-red-500/30 bg-red-500/10 text-red-200'
                          : 'border-zinc-700 bg-zinc-950/60 text-zinc-300'
                      }`}
                    >
                      <AlertTriangle
                        size={15}
                        className={`mt-0.5 shrink-0 ${isRefused ? 'text-red-400' : 'text-zinc-400'}`}
                      />
                      <div>
                        <p className="font-semibold">
                          {isRefused ? 'Motivo da recusa do Master' : 'Observação do Master'}
                        </p>
                        <p className="mt-0.5 opacity-90">
                          {r.observacao_master?.trim() ||
                            'Solicitação recusada sem observação adicional.'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {preview && (
        <Modal
          wide
          title={`Visualizar: ${getDashboardTitle(preview)}`}
          onClose={() => setPreview(null)}
        >
          {validUrl(preview.embed_url) ? (
            <iframe
              title={getDashboardTitle(preview)}
              src={preview.embed_url}
              className="h-[68vh] w-full rounded-lg border border-zinc-800 bg-white"
              allowFullScreen
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
          ) : (
            <ErrorBox message="A URL configurada para este painel não é válida." />
          )}
        </Modal>
      )}

      {requestModal && profile && (
        <RequestDashboardModal
          company={company}
          adminId={profile.id}
          editing={requestModal.editing}
          forceResend={requestModal.forceResend}
          onClose={() => setRequestModal(null)}
          onSaved={(msg) => {
            setFeedback(msg)
            load()
          }}
        />
      )}
    </div>
  )
}
