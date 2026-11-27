import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ColumnDef } from '@tanstack/react-table'
import type { AccountDto, InvoiceDto, JournalEntryDto } from '@shared/contracts'
import { formatMoney } from '@shared/money'
import { Button } from '@renderer/components/ui/Button'
import { Input, Select } from '@renderer/components/ui/FormControls'
import { DataTable } from '@renderer/components/ui/DataTable'
import { StatusBadge } from '@renderer/components/ui/Feedback'
import { ConfirmDialog, Modal } from '@renderer/components/ui/Modal'
import { useToastStore } from '@renderer/components/ui/Toast'

export function AccountingPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)

  const [tab, setTab] = useState<'invoices' | 'journals' | 'accounts'>('invoices')
  const [invModal, setInvModal] = useState(false)
  const [payTarget, setPayTarget] = useState<InvoiceDto | null>(null)
  const [reverseTarget, setReverseTarget] = useState<number | null>(null)

  const [invoiceNumber, setInvoiceNumber] = useState(`INV-${Date.now().toString().slice(-4)}`)
  const [customerId, setCustomerId] = useState<number>(0)
  const [totalAmount, setTotalAmount] = useState('10000')
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10))

  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<'cash' | 'bank'>('cash')

  const customersQuery = useQuery({
    queryKey: ['parties', 'customer'],
    queryFn: () => window.api.listParties('customer')
  })
  const invoicesQuery = useQuery({
    queryKey: ['accounting-invoices'],
    queryFn: () => window.api.listInvoices()
  })
  const journalsQuery = useQuery({
    queryKey: ['accounting-journals'],
    queryFn: () => window.api.listJournalEntries()
  })
  const accountsQuery = useQuery({
    queryKey: ['accounting-accounts'],
    queryFn: () => window.api.listAccounts()
  })

  async function refreshAll() {
    await qc.invalidateQueries({ queryKey: ['accounting-invoices'] })
    await qc.invalidateQueries({ queryKey: ['accounting-journals'] })
    await qc.invalidateQueries({ queryKey: ['accounting-accounts'] })
    await qc.invalidateQueries({ queryKey: ['parties'] })
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault()
    const targetCust = customerId || customersQuery.data?.[0]?.id
    if (!targetCust) return
    try {
      await window.api.createAndIssueInvoice({
        invoiceNumber,
        customerId: targetCust,
        totalAmount: Number(totalAmount),
        dueDate
      })
      pushToast('success', t('accounting.issuedOk'))
      setInvModal(false)
      setInvoiceNumber(`INV-${Date.now().toString().slice(-4)}`)
      await refreshAll()
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handlePay(e: React.FormEvent) {
    e.preventDefault()
    if (!payTarget) return
    try {
      await window.api.recordInvoicePayment({
        invoiceId: payTarget.id,
        amount: Number(payAmount),
        method: payMethod
      })
      pushToast('success', t('accounting.paidOk'))
      setPayTarget(null)
      await refreshAll()
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleReverse(id: number) {
    try {
      await window.api.reverseInvoice(id)
      pushToast('success', t('accounting.reversedOk'))
      await refreshAll()
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  const invoiceColumns = useMemo<ColumnDef<InvoiceDto, unknown>[]>(
    () => [
      { accessorKey: 'invoiceNumber', header: () => t('accounting.invoiceNumber') },
      { accessorKey: 'customerName', header: () => t('production.customer') },
      {
        accessorKey: 'totalAmountInt',
        header: () => t('accounting.total'),
        cell: (c) => formatMoney(c.getValue() as number)
      },
      {
        accessorKey: 'paidAmountInt',
        header: () => t('accounting.paid'),
        cell: (c) => formatMoney(c.getValue() as number)
      },
      {
        accessorKey: 'remainingInt',
        header: () => t('accounting.remaining'),
        cell: (c) => formatMoney(c.getValue() as number)
      },
      { accessorKey: 'dueDate', header: () => t('accounting.dueDate') },
      {
        accessorKey: 'status',
        header: () => t('production.status'),
        cell: (c) => {
          const st = c.getValue() as InvoiceDto['status']
          return (
            <StatusBadge tone={st === 'issued' ? 'success' : st === 'reversed' ? 'danger' : 'neutral'}>
              {t(`accounting.status.${st}`)}
            </StatusBadge>
          )
        }
      },
      {
        id: 'actions',
        header: () => t('parties.actions'),
        cell: ({ row }) => (
          <div className="flex items-center gap-space-xs">
            {row.original.status === 'issued' && row.original.remainingInt > 0 && (
              <Button
                variant="primary"
                type="button"
                onClick={() => {
                  setPayTarget(row.original)
                  setPayAmount(formatMoney(row.original.remainingInt))
                }}
              >
                {t('accounting.payBtn')}
              </Button>
            )}
            {row.original.status === 'issued' && (
              <Button variant="danger" type="button" onClick={() => setReverseTarget(row.original.id)}>
                {t('accounting.reverseBtn')}
              </Button>
            )}
            <Button
              variant="secondary"
              type="button"
              onClick={() => void window.api.printInvoicePdf(row.original.id)}
            >
              {t('accounting.printPdf')}
            </Button>
          </div>
        )
      }
    ],
    [t]
  )

  const journalColumns = useMemo<ColumnDef<JournalEntryDto, unknown>[]>(
    () => [
      { accessorKey: 'entryNumber', header: () => t('accounting.entryNumber') },
      { accessorKey: 'description', header: () => t('accounting.description') },
      {
        accessorKey: 'totalDebitInt',
        header: () => t('accounting.debit'),
        cell: (c) => formatMoney(c.getValue() as number)
      },
      {
        accessorKey: 'totalCreditInt',
        header: () => t('accounting.credit'),
        cell: (c) => formatMoney(c.getValue() as number)
      },
      { accessorKey: 'createdAt', header: () => t('settings.date') }
    ],
    [t]
  )

  const accountColumns = useMemo<ColumnDef<AccountDto, unknown>[]>(
    () => [
      { accessorKey: 'code', header: () => t('accounting.accountCode') },
      { accessorKey: 'name', header: () => t('accounting.accountName') },
      { accessorKey: 'accountType', header: () => t('accounting.accountType') },
      {
        accessorKey: 'balanceInt',
        header: () => t('accounting.balance'),
        cell: (c) => formatMoney(c.getValue() as number)
      }
    ],
    [t]
  )

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h1 className="font-headline-md text-on-surface font-bold">{t('accounting.title')}</h1>
          <p className="font-body-sm text-outline">{t('accounting.subtitle')}</p>
        </div>
        <Button type="button" onClick={() => setInvModal(true)}>
          {t('accounting.newInvoice')}
        </Button>
      </div>

      <div className="flex gap-space-xs">
        <Button variant={tab === 'invoices' ? 'primary' : 'ghost'} type="button" onClick={() => setTab('invoices')}>
          {t('accounting.invoicesTab')}
        </Button>
        <Button variant={tab === 'journals' ? 'primary' : 'ghost'} type="button" onClick={() => setTab('journals')}>
          {t('accounting.journalsTab')}
        </Button>
        <Button variant={tab === 'accounts' ? 'primary' : 'ghost'} type="button" onClick={() => setTab('accounts')}>
          {t('accounting.accountsTab')}
        </Button>
      </div>

      {tab === 'invoices' && <DataTable data={invoicesQuery.data ?? []} columns={invoiceColumns} />}
      {tab === 'journals' && <DataTable data={journalsQuery.data ?? []} columns={journalColumns} />}
      {tab === 'accounts' && <DataTable data={accountsQuery.data ?? []} columns={accountColumns} />}

      <Modal open={invModal} onOpenChange={setInvModal} title={t('accounting.newInvoice')}>
        <form onSubmit={handleCreateInvoice} className="flex flex-col gap-space-md">
          <Input label={t('accounting.invoiceNumber')} value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} required />
          <Select
            label={t('production.customer')}
            value={customerId || customersQuery.data?.[0]?.id || ''}
            onChange={(e) => setCustomerId(Number(e.target.value))}
          >
            {(customersQuery.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Input label={t('accounting.total')} type="number" step="0.01" value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} required />
          <Input label={t('accounting.dueDate')} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          <div className="flex justify-end gap-space-sm">
            <Button variant="ghost" type="button" onClick={() => setInvModal(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={payTarget !== null} onOpenChange={(o) => !o && setPayTarget(null)} title={t('accounting.paymentModalTitle')}>
        <form onSubmit={handlePay} className="flex flex-col gap-space-md">
          <Input label={t('accounting.amount')} type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
          <Select label={t('accounting.method')} value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'cash' | 'bank')}>
            <option value="cash">{t('accounting.cash')}</option>
            <option value="bank">{t('accounting.bank')}</option>
          </Select>
          <div className="flex justify-end gap-space-sm">
            <Button variant="ghost" type="button" onClick={() => setPayTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={reverseTarget !== null}
        onOpenChange={(o) => !o && setReverseTarget(null)}
        title={t('accounting.reverseBtn')}
        message={t('parties.confirmDeleteMsg')}
        danger
        onConfirm={() => {
          if (reverseTarget !== null) void handleReverse(reverseTarget)
        }}
      />
    </div>
  )
}
