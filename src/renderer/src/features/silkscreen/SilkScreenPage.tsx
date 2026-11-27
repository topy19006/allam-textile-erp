import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { CostLineDto } from '@shared/contracts'
import { formatMoney } from '@shared/money'
import { Button } from '@renderer/components/ui/Button'
import { Input, Select } from '@renderer/components/ui/FormControls'
import { useToastStore } from '@renderer/components/ui/Toast'

export function SilkScreenPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)

  const [orderNumber, setOrderNumber] = useState(`SLK-${Date.now().toString().slice(-4)}`)
  const [customerId, setCustomerId] = useState<number>(0)
  const [designName, setDesignName] = useState('تيشيرت بولو - صدر وظهر')
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10))

  const [qty, setQty] = useState('500')
  const [colorCount, setColorCount] = useState('4')
  const [frameSizeFactor, setFrameSizeFactor] = useState('1')
  const [inkPricePerKg, setInkPricePerKg] = useState('320')
  const [inkGrams, setInkGrams] = useState('2.2')
  const [screenSetup, setScreenSetup] = useState('150')
  const [chemCost, setChemCost] = useState('0.7')
  const [wastePct, setWastePct] = useState('3.5')
  const [laborPerPiece, setLaborPerPiece] = useState('3.5')
  const [overheadPerPiece, setOverheadPerPiece] = useState('1.5')
  const [sellingPrice, setSellingPrice] = useState('18')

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

  function buildPayload() {
    return {
      qty: Number(qty),
      colorCount: Number(colorCount),
      frameSizeFactor: Number(frameSizeFactor),
      inkPricePerKg: Number(inkPricePerKg),
      inkGramsPerPiecePerColor: Number(inkGrams),
      screenSetupPrice: Number(screenSetup),
      chemCostPerPiece: Number(chemCost),
      wastePct: Number(wastePct),
      laborPerPiece: Number(laborPerPiece),
      overheadPerPiece: Number(overheadPerPiece),
      sellingPricePerPiece: Number(sellingPrice)
    }
  }

  async function handlePreview() {
    try {
      setPreview(await window.api.previewSilkScreenCost(buildPayload()))
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const targetCustomer = customerId || customersQuery.data?.[0]?.id
    if (!targetCustomer) return
    try {
      await window.api.createSilkScreenOrder({
        orderNumber,
        customerId: targetCustomer,
        designName,
        startDate,
        dueDate,
        costing: buildPayload()
      })
      pushToast('success', t('silkscreen.createdOk'))
      setOrderNumber(`SLK-${Date.now().toString().slice(-4)}`)
      await qc.invalidateQueries({ queryKey: ['production-orders'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md">
        <h1 className="font-headline-md text-on-surface font-bold">{t('silkscreen.title')}</h1>
        <p className="font-body-sm text-outline">{t('silkscreen.subtitle')}</p>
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
            <Input label={t('silkscreen.designName')} value={designName} onChange={(e) => setDesignName(e.target.value)} required />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
            <Input label={t('sewing.startDate')} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            <Input label={t('sewing.dueDate')} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            <Input label={t('sewing.qty')} type="number" value={qty} onChange={(e) => setQty(e.target.value)} required />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md p-space-md rounded-lg bg-surface-container-low">
            <Input label={t('silkscreen.colorCount')} type="number" min="1" max="16" value={colorCount} onChange={(e) => setColorCount(e.target.value)} />
            <Select label={t('silkscreen.frameSize')} value={frameSizeFactor} onChange={(e) => setFrameSizeFactor(e.target.value)}>
              <option value="1">{t('silkscreen.frameA4')}</option>
              <option value="1.45">{t('silkscreen.frameA3')}</option>
              <option value="1.85">{t('silkscreen.framePan')}</option>
            </Select>
            <Input label={t('silkscreen.wastePct')} type="number" step="0.1" value={wastePct} onChange={(e) => setWastePct(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
            <Input label={t('silkscreen.inkPrice')} type="number" step="0.1" value={inkPricePerKg} onChange={(e) => setInkPricePerKg(e.target.value)} />
            <Input label={t('silkscreen.inkGrams')} type="number" step="0.1" value={inkGrams} onChange={(e) => setInkGrams(e.target.value)} />
            <Input label={t('silkscreen.screenSetup')} type="number" step="1" value={screenSetup} onChange={(e) => setScreenSetup(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-space-md">
            <Input label={t('silkscreen.chemCost')} type="number" step="0.05" value={chemCost} onChange={(e) => setChemCost(e.target.value)} />
            <Input label={t('silkscreen.laborPerPiece')} type="number" step="0.1" value={laborPerPiece} onChange={(e) => setLaborPerPiece(e.target.value)} />
            <Input label={t('silkscreen.overheadPerPiece')} type="number" step="0.1" value={overheadPerPiece} onChange={(e) => setOverheadPerPiece(e.target.value)} />
            <Input label={t('silkscreen.sellingPrice')} type="number" step="0.1" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} />
          </div>

          <div className="flex items-center gap-space-sm">
            <Button variant="secondary" type="button" onClick={() => void handlePreview()}>
              {t('sewing.previewBtn')}
            </Button>
            <Button type="submit">{t('silkscreen.createBtn')}</Button>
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
