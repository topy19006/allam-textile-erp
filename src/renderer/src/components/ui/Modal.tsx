import * as Dialog from '@radix-ui/react-dialog'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'

export function Modal({
  open,
  onOpenChange,
  title,
  children
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  children: ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-on-surface/40 z-50" />
        <Dialog.Content
          dir="rtl"
          className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-surface-container-lowest rounded-xl shadow-xl border border-outline-variant p-space-lg z-50"
        >
          <Dialog.Title className="font-headline-md text-on-surface font-bold mb-space-md">
            {title}
          </Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  message,
  onConfirm,
  danger = false
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  message: string
  onConfirm: () => void
  danger?: boolean
}) {
  const { t } = useTranslation()
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title}>
      <p className="font-body-md text-on-surface-variant mb-space-lg">{message}</p>
      <div className="flex items-center justify-end gap-space-sm">
        <Button variant="ghost" type="button" onClick={() => onOpenChange(false)}>
          {t('common.cancel')}
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          type="button"
          onClick={() => {
            onConfirm()
            onOpenChange(false)
          }}
        >
          {t('common.confirm')}
        </Button>
      </div>
    </Modal>
  )
}
