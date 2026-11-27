import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ColumnDef } from '@tanstack/react-table'
import type { PartyDto, PartyType } from '@shared/contracts'
import { formatMoney } from '@shared/money'
import { Button } from '@renderer/components/ui/Button'
import { Input } from '@renderer/components/ui/FormControls'
import { DataTable } from '@renderer/components/ui/DataTable'
import { ConfirmDialog, Modal } from '@renderer/components/ui/Modal'
import { useToastStore } from '@renderer/components/ui/Toast'

export function CustomersPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)
  const [partyType, setPartyType] = useState<PartyType>('customer')
  const [modalOpen, setModalOpen] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const [editingId, setEditingId] = useState<number | undefined>(undefined)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')

  const { data = [] } = useQuery({
    queryKey: ['parties', partyType],
    queryFn: () => window.api.listParties(partyType)
  })

  function openNew() {
    setEditingId(undefined)
    setCode('')
    setName('')
    setPhone('')
    setModalOpen(true)
  }

  function openEdit(p: PartyDto) {
    setEditingId(p.id)
    setCode(p.code)
    setName(p.name)
    setPhone(p.phone)
    setModalOpen(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    try {
      await window.api.saveParty({ id: editingId, partyType, code, name, phone })
      pushToast('success', t('parties.savedOk'))
      setModalOpen(false)
      await qc.invalidateQueries({ queryKey: ['parties', partyType] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleDelete(id: number) {
    try {
      await window.api.softDeleteParty(partyType, id)
      pushToast('success', t('parties.deletedOk'))
      await qc.invalidateQueries({ queryKey: ['parties', partyType] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  const columns = useMemo<ColumnDef<PartyDto, unknown>[]>(
    () => [
      { accessorKey: 'code', header: () => t('parties.code') },
      { accessorKey: 'name', header: () => t('parties.name') },
      { accessorKey: 'phone', header: () => t('parties.phone') },
      {
        accessorKey: 'balanceInt',
        header: () => t('parties.balance'),
        cell: (ctx) => formatMoney(ctx.getValue() as number)
      },
      {
        id: 'actions',
        header: () => t('parties.actions'),
        cell: ({ row }) => (
          <div className="flex items-center gap-space-xs">
            <Button variant="ghost" type="button" onClick={() => openEdit(row.original)}>
              {t('common.edit')}
            </Button>
            <Button variant="danger" type="button" onClick={() => setDeleteId(row.original.id)}>
              {t('common.delete')}
            </Button>
          </div>
        )
      }
    ],
    [t]
  )

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h1 className="font-headline-md text-on-surface font-bold">{t('parties.title')}</h1>
          <p className="font-body-sm text-outline">{t('parties.subtitle')}</p>
        </div>
        <Button type="button" onClick={openNew}>
          {partyType === 'customer' ? t('parties.addCustomer') : t('parties.addSupplier')}
        </Button>
      </div>

      <div className="flex gap-space-xs">
        <Button
          variant={partyType === 'customer' ? 'primary' : 'ghost'}
          type="button"
          onClick={() => setPartyType('customer')}
        >
          {t('parties.customersTab')}
        </Button>
        <Button
          variant={partyType === 'supplier' ? 'primary' : 'ghost'}
          type="button"
          onClick={() => setPartyType('supplier')}
        >
          {t('parties.suppliersTab')}
        </Button>
      </div>

      <DataTable data={data} columns={columns} />

      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={partyType === 'customer' ? t('parties.addCustomer') : t('parties.addSupplier')}
      >
        <form onSubmit={handleSave} className="flex flex-col gap-space-md">
          <Input label={t('parties.code')} value={code} onChange={(e) => setCode(e.target.value)} required />
          <Input label={t('parties.name')} value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label={t('parties.phone')} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <div className="flex justify-end gap-space-sm">
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title={t('parties.confirmDeleteTitle')}
        message={t('parties.confirmDeleteMsg')}
        danger
        onConfirm={() => {
          if (deleteId !== null) void handleDelete(deleteId)
        }}
      />
    </div>
  )
}
