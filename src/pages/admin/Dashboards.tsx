import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Eye, Plus, RefreshCw, Send } from 'lucide-react'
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
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
        Aprovado
      </span>
    )
  }
  if (status === 'Recusado') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-xs text-red-300">
        Recusado
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-300">
      Pendente
    </span>
  )
}

function RequestDashboardModal({
  company,
  adminId,
  onClose,
  onSaved,
}: {
  company: string
  adminId: string
  onClose: () => void
  onSaved: () => void
}) {
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [linkRef, setLinkRef] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const cleanTitulo = titulo.trim()
    const cleanDesc = descricao.trim()
    if (!cleanTitulo || !cleanDesc) {
      setError('Preencha o título e a descrição do painel desejado.')
      return
    }

    setSaving(true)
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
    onSaved()
    onClose()
  }

  return (
    <Modal title="Solicitar Novo Painel" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <p className="text-xs text-zinc-400">
          Envie os detalhes do painel desejado para a equipe Master configurar e liberar para{' '}
          <strong className="text-zinc-200">{company}</strong>.
        </p>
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
        <Field label="Link ou referência (opcional)">
          <input
            className={inputCls}
            value={linkRef}
            onChange={(e) => setLinkRef(e.target.value)}
            placeholder="URL ou documento de referência"
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            <Send size={14} /> Enviar Solicitação
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Dashboards({ company }: { company: string }) {
  const { profile } = useAuth()
  const [dashboards, setDashboards] = useState<DashboardRow[] | null>(null)
  const [requests, setRequests] = useState<SolicitacaoPainelRow[] | null>(null)
  const [preview, setPreview] = useState<DashboardRow | null>(null)
  const [requestOpen, setRequestOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const [dRes, rRes] = await Promise.all([
      supabase
        .from('dashboards')
        .select('*')
        .eq('nome_empresa', company)
        .order('created_at', { ascending: false }),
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
              <Button variant="primary" onClick={() => setRequestOpen(true)}>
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
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-zinc-800 bg-zinc-900/60 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Título</th>
                  <th className="px-4 py-3">Descrição</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {dashboards.map((d) => (
                  <tr key={d.id} className="hover:bg-zinc-900/40">
                    <td className="px-4 py-3 font-medium">{getDashboardTitle(d)}</td>
                    <td className="max-w-[280px] truncate px-4 py-3 text-zinc-400">
                      {getDashboardDescription(d) || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge active={isDashboardActive(d)} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <ActionTooltip label="Abrir visualização do painel">
                        <Button variant="ghost" onClick={() => setPreview(d)}>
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
            Acompanhe os pedidos de novos painéis enviados ao Master.
          </p>
        </div>

        {requests && (
          <div className="overflow-x-auto rounded-2xl border border-zinc-800">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-zinc-800 bg-zinc-900/60 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Painel Solicitado</th>
                  <th className="px-4 py-3">Descrição</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Observação do Master</th>
                  <th className="px-4 py-3">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {requests.map((r) => (
                  <tr key={r.id} className="hover:bg-zinc-900/40">
                    <td className="px-4 py-3 font-medium">{r.titulo_painel}</td>
                    <td className="max-w-[260px] truncate px-4 py-3 text-zinc-400" title={r.descricao}>
                      {r.descricao}
                    </td>
                    <td className="px-4 py-3">
                      <RequestStatusBadge status={r.status} />
                    </td>
                    <td className="max-w-[240px] truncate px-4 py-3 text-xs text-zinc-400">
                      {r.observacao_master || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
                      {formatDate(r.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {requests.length === 0 && (
              <EmptyState text="Nenhuma solicitação de painel enviada até o momento." />
            )}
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

      {requestOpen && profile && (
        <RequestDashboardModal
          company={company}
          adminId={profile.id}
          onClose={() => setRequestOpen(false)}
          onSaved={() => {
            setFeedback('Solicitação de novo painel enviada ao Master com sucesso.')
            load()
          }}
        />
      )}
    </div>
  )
}
