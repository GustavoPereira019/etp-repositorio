import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { AlertTriangle, Loader2, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'

export interface ConfirmActionModalProps {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'destructive' | 'primary'
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  const isDestructive = variant === 'destructive'

  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && !loading && onCancel()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[1px]" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-zinc-800 bg-[#111317] p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start gap-3.5">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                isDestructive
                  ? 'border-red-500/30 bg-red-500/10 text-red-400'
                  : 'border-brand/30 bg-brand/10 text-brand'
              }`}
            >
              {isDestructive ? <AlertTriangle size={19} /> : <ShieldCheck size={19} />}
            </div>
            <div className="min-w-0 flex-1">
              <AlertDialog.Title className="text-base font-semibold text-zinc-100">
                {title}
              </AlertDialog.Title>
              <AlertDialog.Description className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                {description}
              </AlertDialog.Description>
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2.5">
            <AlertDialog.Cancel asChild>
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="inline-flex items-center justify-center rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50"
              >
                {cancelLabel}
              </button>
            </AlertDialog.Cancel>
            <button
              type="button"
              disabled={loading}
              onClick={onConfirm}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${
                isDestructive
                  ? 'bg-red-500/90 text-white hover:bg-red-500'
                  : 'bg-brand text-zinc-950 hover:bg-brand-dark'
              }`}
            >
              {loading && <Loader2 size={14} className="animate-spin" />}
              {confirmLabel}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
