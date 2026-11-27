import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ColumnDef } from '@tanstack/react-table'
import JsBarcode from 'jsbarcode'
import type { ItemDto, StockMovementDto } from '@shared/contracts'
import { formatMoney, formatQty } from '@shared/money'
import { Button } from '@renderer/components/ui/Button'
import { Input, Select } from '@renderer/components/ui/FormControls'
import { DataTable } from '@renderer/components/ui/DataTable'
import { StatusBadge } from '@renderer/components/ui/Feedback'
import { ConfirmDialog, Modal } from '@renderer/components/ui/Modal'
import { useToastStore } from '@renderer/components/ui/Toast'

function BarcodePreview({ sku }: { sku: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  useEffect(() => {
    if (!svgRef.current) return
    JsBarcode(svgRef.current, sku, {
      format: 'CODE128',
      width: 2,
      height: 60,
      displayValue: true
    })
  }, [sku])
  return <svg ref={svgRef} className="mx-auto" />
}

export function InventoryPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)
  const [tab, setTab] = useState<'items' | 'movements'>('items')

  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [moveModalOpen, setMoveModalOpen] = useState(false)
  const [barcodeSku, setBarcodeSku] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const [sku, setSku] = useState('')
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('كجم')
  const [minQty, setMinQty] = useState('10')
  const [avgCost, setAvgCost] = useState('0')

  const [moveItemId, setMoveItemId] = useState<number>(0)
  const [movementType, setMovementType] = useState<'in' | 'out' | 'adjustment'>('in')
  const [moveQty, setMoveQty] = useState('1')
  const [moveUnitCost, setMoveUnitCost] = useState('0')

  const itemsQuery = useQuery({
    queryKey: ['inventory-items'],
    queryFn: () => window.api.listItems()
  })

  const movesQuery = useQuery({
    queryKey: ['inventory-movements'],
    queryFn: () => window.api.listStockMovements()
  })

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault()
    try {
      await window.api.saveItem({
        sku,
        name,
        unit,
        minQty: Number(minQty),
        avgCost: Number(avgCost)
      })
      pushToast('success', t('inventory.itemSavedOk'))
      setItemModalOpen(false)
      setSku('')
      setName('')
      await qc.invalidateQueries({ queryKey: ['inventory-items'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleRecordMovement(e: React.FormEvent) {
    e.preventDefault()
    const targetId = moveItemId || itemsQuery.data?.[0]?.id
    if (!targetId) return
    try {
      await window.api.recordStockMovement({
        itemId: targetId,
        movementType,
        qty: Number(moveQty),
        unitCost: Number(moveUnitCost)
      })
      pushToast('success', t('inventory.movementSavedOk'))
      setMoveModalOpen(false)
      await qc.invalidateQueries({ queryKey: ['inventory-items'] })
      await qc.invalidateQueries({ queryKey: ['inventory-movements'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleDeleteItem(id: number) {
    try {
      await window.api.softDeleteItem(id)
      await qc.invalidateQueries({ queryKey: ['inventory-items'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  const itemColumns = useMemo<ColumnDef<ItemDto, unknown>[]>(
    () => [
      { accessorKey: 'sku', header: () => t('inventory.sku') },
      { accessorKey: 'name', header: () => t('inventory.name') },
      { accessorKey: 'unit', header: () => t('inventory.unit') },
      {
        accessorKey: 'currentQtyInt',
        header: () => t('inventory.currentQty'),
        cell: (ctx) => formatQty(ctx.getValue() as number)
      },
      {
        accessorKey: 'minQtyInt',
        header: () => t('inventory.minQty'),
        cell: (ctx) => formatQty(ctx.getValue() as number)
      },
      {
        accessorKey: 'avgCostInt',
        header: () => t('inventory.avgCost'),
        cell: (ctx) => {
          const val = ctx.getValue() as number | null
          return val === null ? t('dashboard.hiddenByRole') : formatMoney(val)
        }
      },
      {
        id: 'status',
        header: () => t('inventory.status'),
        cell: ({ row }) =>
          row.original.isLowStock ? (
            <StatusBadge tone="danger">{t('inventory.lowStock')}</StatusBadge>
          ) : (
            <StatusBadge tone="success">{t('inventory.normalStock')}</StatusBadge>
          )
      },
      {
        id: 'actions',
        header: () => t('parties.actions'),
        cell: ({ row }) => (
          <div className="flex items-center gap-space-xs">
            <Button variant="secondary" type="button" onClick={() => setBarcodeSku(row.original.sku)}>
              {t('inventory.barcodeBtn')}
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

  const moveColumns = useMemo<ColumnDef<StockMovementDto, unknown>[]>(
    () => [
      { accessorKey: 'sku', header: () => t('inventory.sku') },
      { accessorKey: 'itemName', header: () => t('inventory.name') },
      {
        accessorKey: 'movementType',
        header: () => t('inventory.movementType'),
        cell: (ctx) => t(`inventory.${ctx.getValue() as string}`)
      },
      {
        accessorKey: 'qtyInt',
        header: () => t('inventory.qty'),
        cell: (ctx) => formatQty(ctx.getValue() as number)
      },
      {
        accessorKey: 'unitCostInt',
        header: () => t('inventory.unitCost'),
        cell: (ctx) => {
          const val = ctx.getValue() as number | null
          return val === null ? t('dashboard.hiddenByRole') : formatMoney(val)
        }
      },
      { accessorKey: 'createdAt', header: () => t('settings.date') }
    ],
    [t]
  )

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h1 className="font-headline-md text-on-surface font-bold">{t('inventory.title')}</h1>
          <p className="font-body-sm text-outline">{t('inventory.subtitle')}</p>
        </div>
        <div className="flex items-center gap-space-sm">
          <Button variant="secondary" type="button" onClick={() => setMoveModalOpen(true)}>
            {t('inventory.recordMovement')}
          </Button>
          <Button type="button" onClick={() => setItemModalOpen(true)}>
            {t('inventory.addItem')}
          </Button>
        </div>
      </div>

      <div className="flex gap-space-xs">
        <Button
          variant={tab === 'items' ? 'primary' : 'ghost'}
          type="button"
          onClick={() => setTab('items')}
        >
          {t('inventory.itemsTab')}
        </Button>
        <Button
          variant={tab === 'movements' ? 'primary' : 'ghost'}
          type="button"
          onClick={() => setTab('movements')}
        >
          {t('inventory.movementsTab')}
        </Button>
      </div>

      {tab === 'items' ? (
        <DataTable data={itemsQuery.data ?? []} columns={itemColumns} />
      ) : (
        <DataTable data={movesQuery.data ?? []} columns={moveColumns} />
      )}

      <Modal open={itemModalOpen} onOpenChange={setItemModalOpen} title={t('inventory.addItem')}>
        <form onSubmit={handleSaveItem} className="flex flex-col gap-space-md">
          <Input label={t('inventory.sku')} value={sku} onChange={(e) => setSku(e.target.value)} required />
          <Input label={t('inventory.name')} value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label={t('inventory.unit')} value={unit} onChange={(e) => setUnit(e.target.value)} required />
          <Input label={t('inventory.minQty')} type="number" step="0.1" value={minQty} onChange={(e) => setMinQty(e.target.value)} required />
          <Input label={t('inventory.avgCost')} type="number" step="0.01" value={avgCost} onChange={(e) => setAvgCost(e.target.value)} />
          <div className="flex justify-end gap-space-sm">
            <Button variant="ghost" type="button" onClick={() => setItemModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={moveModalOpen} onOpenChange={setMoveModalOpen} title={t('inventory.recordMovement')}>
        <form onSubmit={handleRecordMovement} className="flex flex-col gap-space-md">
          <Select
            label={t('inventory.name')}
            value={moveItemId || itemsQuery.data?.[0]?.id || ''}
            onChange={(e) => setMoveItemId(Number(e.target.value))}
          >
            {(itemsQuery.data ?? []).map((it) => (
              <option key={it.id} value={it.id}>
                {it.sku} — {it.name}
              </option>
            ))}
          </Select>
          <Select
            label={t('inventory.movementType')}
            value={movementType}
            onChange={(e) => setMovementType(e.target.value as 'in' | 'out' | 'adjustment')}
          >
            <option value="in">{t('inventory.in')}</option>
            <option value="out">{t('inventory.out')}</option>
            <option value="adjustment">{t('inventory.adjustment')}</option>
          </Select>
          <Input label={t('inventory.qty')} type="number" step="0.01" value={moveQty} onChange={(e) => setMoveQty(e.target.value)} required />
          <Input label={t('inventory.unitCost')} type="number" step="0.01" value={moveUnitCost} onChange={(e) => setMoveUnitCost(e.target.value)} />
          <div className="flex justify-end gap-space-sm">
            <Button variant="ghost" type="button" onClick={() => setMoveModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={barcodeSku !== null} onOpenChange={(o) => !o && setBarcodeSku(null)} title={t('inventory.barcodeTitle')}>
        {barcodeSku && (
          <div className="py-space-md text-center">
            <BarcodePreview sku={barcodeSku} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title={t('inventory.confirmDeleteTitle')}
        message={t('inventory.confirmDeleteMsg')}
        danger
        onConfirm={() => {
          if (deleteId !== null) void handleDeleteItem(deleteId)
        }}
      />
    </div>
  )
}
