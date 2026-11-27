import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { CostLineDto, SewingMode } from '@shared/contracts'
import { formatMoney } from '@shared/money'
import { Button } from '@renderer/components/ui/Button'
import { Input, Select } from '@renderer/components/ui/FormControls'
import { useToastStore } from '@renderer/components/ui/Toast'

export function SewingPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)

  const [mode, setMode] = useState<SewingMode>('own')
  const [orderNumber, setOrderNumber] = useState(`SEW-${Date.now().toString().slice(-4)}`)
  const [customerId, setCustomerId] = useState<number>(0)
  const [garmentModel, setGarmentModel] = useState('تيشيرت بولو بيكيه')
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10))

  const [qty, setQty] = useState('500')
  const [fabricMeters, setFabricMeters] = useState('1.35')
  const [fabricCost, setFabricCost] = useState('140')
  const [wastePct, setWastePct] = useState('6')
  const [accessories, setAccessories] = useState('12')
  const [labor, setLabor] = useState('28')
  const [overhead, setOverhead] = useState('8')
  const [sellingPrice, setSellingPrice] = useState('310')

  const [preview, setPreview] = useState<{
    estimatedCostInt: number | null
    sellingPriceInt: number
    profitInt: number | null
    profitMarginPctInt: number | null
    lines: CostLineDto[]
  } | null>(null)

  const customersQuery = useQuery({
    queryKey: ['parties', 'customer'],
    queryFn: () => window.api.listParties('customer')
  })

  function buildCostingPayload() {
    return {
      mode,
      qty: Number(qty),
      fabricMetersPerPiece: mode === 'own' ? Number(fabricMeters) : 0,
      fabricCostPerMeter: mode === 'own' ? Number(fabricCost) : 0,
      wastePct: Number(wastePct),
      accessoriesPerPiece: Number(accessories),
      sewingLaborPerPiece: Number(labor),
      overheadPerPiece: Number(overhead),
      sellingPricePerPiece: Number(sellingPrice)
    }
  }

  async function handlePreview() {
    try {
      const res = await window.api.previewSewingCost(buildCostingPayload())
      setPreview(res)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const targetCustomer = customerId || customersQuery.data?.[0]?.id
    if (!targetCustomer) return
    try {
      await window.api.createSewingOrder({
        orderNumber,
        customerId: targetCustomer,
        garmentModel,
        startDate,
        dueDate,
        costing: buildCostingPayload()
      })
      pushToast('success', t('sewing.createdOk'))
      setOrderNumber(`SEW-${Date.now().toString().slice(-4)}`)
      await qc.invalidateQueries({ queryKey: ['production-orders'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h1 className="font-headline-md text-on-surface font-bold">{t('sewing.title')}</h1>
          <p className="font-body-sm text-outline">{t('sewing.subtitle')}</p>
        </div>
        <div className="flex gap-space-xs">
          <Button variant={mode === 'own' ? 'primary' : 'ghost'} type="button" onClick={() => setMode('own')}>
            {t('sewing.modeOwn')}
          </Button>
          <Button variant={mode === 'cmt' ? 'primary' : 'ghost'} type="button" onClick={() => setMode('cmt')}>
            {t('sewing.modeCmt')}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-lg items-start">
        <form
          onSubmit={handleCreate}
          className="xl:col-span-7 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
            <Input label={t('sewing.orderNumber')} value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} required />
            <Select
              label={t('sewing.customer')}
              value={customerId || customersQuery.data?.[0]?.id || ''}
              onChange={(e) => setCustomerId(Number(e.target.value))}
            >
              {(customersQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Input label={t('sewing.garmentModel')} value={garmentModel} onChange={(e) => setGarmentModel(e.target.value)} required />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
            <Input label={t('sewing.startDate')} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            <Input label={t('sewing.dueDate')} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            <Input label={t('sewing.qty')} type="number" value={qty} onChange={(e) => setQty(e.target.value)} required />
          </div>

          {mode === 'own' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md p-space-md rounded-lg bg-surface-container-low">
              <Input label={t('sewing.fabricMeters')} type="number" step="0.01" value={fabricMeters} onChange={(e) => setFabricMeters(e.target.value)} />
              <Input label={t('sewing.fabricCost')} type="number" step="0.01" value={fabricCost} onChange={(e) => setFabricCost(e.target.value)} />
              <Input label={t('sewing.wastePct')} type="number" step="0.1" value={wastePct} onChange={(e) => setWastePct(e.target.value)} />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-space-md">
            <Input label={t('sewing.accessories')} type="number" step="0.01" value={accessories} onChange={(e) => setAccessories(e.target.value)} />
            <Input label={t('sewing.labor')} type="number" step="0.01" value={labor} onChange={(e) => setLabor(e.target.value)} />
            <Input label={t('sewing.overhead')} type="number" step="0.01" value={overhead} onChange={(e) => setOverhead(e.target.value)} />
            <Input label={t('sewing.sellingPrice')} type="number" step="0.01" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} />
          </div>

          <div className="flex items-center gap-space-sm">
            <Button variant="secondary" type="button" onClick={() => void handlePreview()}>
              {t('sewing.previewBtn')}
            </Button>
            <Button type="submit">{t('sewing.createBtn')}</Button>
          </div>
        </form>

        <div className="xl:col-span-5 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md">
          <h2 className="font-headline-sm text-on-surface font-bold">{t('sewing.summaryTitle')}</h2>
          {!preview ? (
            <p className="font-body-sm text-outline">{t('sewing.previewBtn')}</p>
          ) : (
            <div className="flex flex-col gap-space-sm tabular-nums">
              {preview.lines.map((l) => (
                <div key={l.category} className="flex items-center justify-between p-space-xs bg-surface-container-low rounded">
                  <span>{l.description}</span>
                  <strong>
                    {l.estimatedInt === null ? t('dashboard.hiddenByRole') : `${formatMoney(l.estimatedInt)} ${t('app.currency')}`}
                  </strong>
                </div>
              ))}
              <div className="border-t border-outline-variant pt-space-sm flex justify-between">
                <span>{t('production.estimatedCost')}</span>
                <strong>
                  {preview.estimatedCostInt === null ? t('dashboard.hiddenByRole') : `${formatMoney(preview.estimatedCostInt)} ${t('app.currency')}`}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>{t('production.sellingPrice')}</span>
                <strong>{formatMoney(preview.sellingPriceInt)} {t('app.currency')}</strong>
              </div>
              <div className="flex justify-between text-primary">
                <span>{t('production.profit')}</span>
                <strong>
                  {preview.profitInt === null ? t('dashboard.hiddenByRole') : `${formatMoney(preview.profitInt)} ${t('app.currency')}`}
                </strong>
              </div>
              <div className="flex justify-between text-secondary">
                <span>{t('production.margin')}</span>
                <strong>
                  {preview.profitMarginPctInt === null ? t('dashboard.hiddenByRole') : `${formatMoney(preview.profitMarginPctInt)}%`}
                </strong>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
