import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { translateError } from '../../lib/errorTranslator'
import type { DashboardRow } from '../../types'
import { Button, EmptyState, ErrorBox, Field, Modal, Spinner, StatusBadge, Toggle, inputCls } from '../../components/ui'

function shortUrl(u: string) {
  try { const x = new URL(u); return x.host + (x.pathname.length > 1 ? x.pathname.slice(0, 18) + '…' : '') }
  catch { return u.length > 36 ? u.slice(0, 36) + '…' : u }
}
function validUrl(u: string) {
  try { return new URL(u).protocol === 'https:' } catch { return false }
}

function DashboardForm({ item, onClose, onSaved }: { item: DashboardRow | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(item?.title ?? '')
  const [description, setDescription] = useState(item?.description ?? '')
  const [url, setUrl] = useState(item?.embed_url ?? '')
  const [active, setActive] = useState(item?.is_active ?? true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!validUrl(url.trim())) { setError('Informe uma URL válida iniciando com https://'); return }
    setSaving(true)
    const payload = { title: title.trim(), description: description.trim() || null, embed_url: url.trim(), is_active: active }
    const { error: err } = item
      ? await supabase.from('dashboards').update(payload).eq('id', item.id)
      : await supabase.from('dashboards').insert(payload)
    setSaving(false)
    if (err) setError('Erro ao salvar: ' + translateError(err))
    else { onSaved(); onClose() }
  }

  return (
    <Modal title={item ? 'Editar Painel' : 'Novo Painel'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <Field label="Título"><input required className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Descrição (opcional)"><textarea rows={2} className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="URL Pública / Embed do Power BI ou Fabric"><input required type="url" placeholder="https://app.powerbi.com/view?r=..." className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
        <Toggle checked={active} onChange={setActive} label="Painel ativo" />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={saving}>Salvar</Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Dashboards() {
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState<DashboardRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<DashboardRow | null>(null)
  const [creating, setCreating] = useState(params.get('novo') === '1')
  const [preview, setPreview] = useState<DashboardRow | null>(null)
  const [toDelete, setToDelete] = useState<DashboardRow | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [delError, setDelError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('dashboards').select('*').order('created_at', { ascending: false })
    if (err) setError('Não foi possível carregar os painéis: ' + translateError(err))
    else { setError(null); setRows(data as DashboardRow[]) }
  }, [])
  useEffect(() => { load() }, [load])

  function closeCreate() { setCreating(false); if (params.has('novo')) setParams({}, { replace: true }) }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true); setDelError(null)
    const { error: err } = await supabase.from('dashboards').delete().eq('id', toDelete.id)
    setDeleting(false)
    if (err) setDelError('Erro ao excluir: ' + translateError(err))
    else { setToDelete(null); load() }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Painéis</h1>
          <p className="mt-1 text-sm text-zinc-400">Gerencie os painéis Power BI / Fabric disponíveis.</p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}><Plus size={16} /> Novo Painel</Button>
      </div>
      <ErrorBox message={error} />
      {!rows && !error && <Spinner />}
      {rows && (
        <div className="overflow-x-auto rounded-2xl border border-zinc-800">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-zinc-800 bg-zinc-900/60 text-xs uppercase tracking-wider text-zinc-500">
              <tr><th className="px-4 py-3">Título</th><th className="px-4 py-3">Descrição</th><th className="px-4 py-3">URL</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Ações</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-zinc-900/40">
                  <td className="px-4 py-3 font-medium">{r.title}</td>
                  <td className="max-w-[220px] truncate px-4 py-3 text-zinc-400">{r.description || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-500" title={r.embed_url}>{shortUrl(r.embed_url)}</td>
                  <td className="px-4 py-3"><StatusBadge active={r.is_active} /></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button variant="ghost" onClick={() => setEditing(r)}>Editar</Button>
                      <Button variant="ghost" onClick={() => setPreview(r)}>Preview</Button>
                      <Button variant="ghost" className="text-red-400 hover:text-red-300" onClick={() => { setDelError(null); setToDelete(r) }}>Excluir</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState text="Nenhum painel cadastrado." />}
        </div>
      )}

      {creating && <DashboardForm item={null} onClose={closeCreate} onSaved={load} />}
      {editing && <DashboardForm item={editing} onClose={() => setEditing(null)} onSaved={load} />}
      {preview && (
        <Modal wide title={`Preview: ${preview.title}`} onClose={() => setPreview(null)}>
          {validUrl(preview.embed_url)
            ? <iframe title={preview.title} src={preview.embed_url} className="h-[65vh] w-full rounded-lg border border-zinc-800 bg-white" allowFullScreen referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />
            : <ErrorBox message="A URL deste painel não é uma URL https válida." />}
        </Modal>
      )}
      {toDelete && (
        <Modal title="Excluir painel" onClose={() => setToDelete(null)}>
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">Tem certeza que deseja excluir permanentemente o painel <strong>{toDelete.title}</strong>? Os vínculos com clientes também podem ser removidos. Esta ação não pode ser desfeita.</p>
            <ErrorBox message={delError} />
            <div className="flex justify-end gap-2">
              <Button onClick={() => setToDelete(null)}>Cancelar</Button>
              <Button variant="danger" loading={deleting} onClick={confirmDelete}>Excluir definitivamente</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
