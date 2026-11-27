import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ColumnDef } from '@tanstack/react-table'
import type { ProductionOrderDto, ProductionStatus } from '@shared/contracts'
import { formatMoney } from '@shared/money'
import { Button } from '@renderer/components/ui/Button'
import { DataTable } from '@renderer/components/ui/DataTable'
import { KpiCard, StatusBadge } from '@renderer/components/ui/Feedback'
import { useToastStore } from '@renderer/components/ui/Toast'

const NEXT_STATUS: Partial<Record<ProductionStatus, ProductionStatus>> = {
  new: 'in_progress',
  in_progress: 'completed',
  completed: 'delivered'
}

export function ProductionOrdersPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)

  const { data = [] } = useQuery({
    queryKey: ['production-orders'],
    queryFn: () => window.api.listProductionOrders()
  })

  async function handleTransition(orderId: number, nextStatus: ProductionStatus) {
    try {
      await window.api.transitionProductionOrderStatus(orderId, nextStatus)
      pushToast('success', t('production.statusUpdatedOk'))
      await qc.invalidateQueries({ queryKey: ['production-orders'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  const columns = useMemo<ColumnDef<ProductionOrderDto, unknown>[]>(
    () => [
      { accessorKey: 'orderNumber', header: () => t('production.orderNumber') },
      { accessorKey: 'customerName', header: () => t('production.customer') },
      {
        accessorKey: 'department',
        header: () => t('production.department'),
        cell: (ctx) => t(`departments.${ctx.getValue() as string}`)
      },
      { accessorKey: 'qty', header: () => t('production.qty') },
      { accessorKey: 'dueDate', header: () => t('production.dueDate') },
      {
        accessorKey: 'estimatedCostInt',
        header: () => t('production.estimatedCost'),
        cell: (ctx) => {
          const val = ctx.getValue() as number | null
          return val === null ? t('dashboard.hiddenByRole') : formatMoney(val)
        }
      },
      {
        accessorKey: 'sellingPriceInt',
        header: () => t('production.sellingPrice'),
        cell: (ctx) => formatMoney(ctx.getValue() as number)
      },
      {
        accessorKey: 'profitInt',
        header: () => t('production.profit'),
        cell: (ctx) => {
          const val = ctx.getValue() as number | null
          return val === null ? t('dashboard.hiddenByRole') : formatMoney(val)
        }
      },
      {
        accessorKey: 'status',
        header: () => t('production.status'),
        cell: (ctx) => {
          const st = ctx.getValue() as ProductionStatus
          const tone =
            st === 'delivered'
              ? 'success'
              : st === 'in_progress'
                ? 'warning'
                : st === 'cancelled'
                  ? 'danger'
                  : 'info'
          return <StatusBadge tone={tone}>{t(`productionStatus.${st}`)}</StatusBadge>
        }
      },
      {
        id: 'actions',
        header: () => t('production.nextStep'),
        cell: ({ row }) => {
          const next = NEXT_STATUS[row.original.status]
          if (!next) return '—'
          return (
            <Button
              variant="secondary"
              type="button"
              onClick={() => void handleTransition(row.original.id, next)}
            >
              {t(`productionStatus.${next}`)}
            </Button>
          )
        }
      }
    ],
    [t]
  )

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md">
        <h1 className="font-headline-md text-on-surface font-bold">{t('production.title')}</h1>
        <p className="font-body-sm text-outline">{t('production.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-space-md">
        <KpiCard subtitle={t('production.title')} title={t('production.totalOrders')} value={data.length} />
        <KpiCard
          subtitle={t('productionStatus.in_progress')}
          title={t('production.inProgress')}
          value={data.filter((o) => o.status === 'in_progress').length}
          accentClass="text-tertiary-container"
        />
        <KpiCard
          subtitle={t('productionStatus.completed')}
          title={t('production.completed')}
          value={data.filter((o) => o.status === 'completed').length}
          accentClass="text-primary"
        />
        <KpiCard
          subtitle={t('productionStatus.delivered')}
          title={t('production.delivered')}
          value={data.filter((o) => o.status === 'delivered').length}
          accentClass="text-secondary"
        />
      </div>

      <DataTable data={data} columns={columns} />
    </div>
  )
}
