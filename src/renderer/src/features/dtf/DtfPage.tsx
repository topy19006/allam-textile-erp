import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { CostLineDto } from '@shared/contracts'
import { formatMoney } from '@shared/money'
import { Button } from '@renderer/components/ui/Button'
import { Input, Select } from '@renderer/components/ui/FormControls'
import { useToastStore } from '@renderer/components/ui/Toast'

export function DtfPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)

  const [orderNumber, setOrderNumber] = useState(`DTF-${Date.now().toString().slice(-4)}`)
  const [customerId, setCustomerId] = useState<number>(0)
  const [jobName, setJobName] = useState('رول شعارات A3 + صدر')
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10))

  const [rollWidthCm, setRollWidthCm] = useState<30 | 60>(60)
  const [linearMeters, setLinearMeters] = useState('18')
  const [qty, setQty] = useState('450')
  const [filmPrice, setFilmPrice] = useState('32')
  const [powderCost, setPowderCost] = useState('14')
  const [inkCost, setInkCost] = useState('45')
  const [wastePct, setWastePct] = useState('4')
  const [pressingLabor, setPressingLabor] = useState('350')
  const [sellingTotal, setSellingTotal] = useState('3200')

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
      rollWidthCm,
      linearMeters: Number(linearMeters),
      filmPricePerMeter: Number(filmPrice),
      powderCostPerMeter: Number(powderCost),
      inkCostPerMeter: Number(inkCost),
      wastePct: Number(wastePct),
      pressingAndLaborTotal: Number(pressingLabor),
      sellingPriceTotal: Number(sellingTotal)
    }
  }

  async function handlePreview() {
    try {
      setPreview(await window.api.previewDtfCost(buildPayload()))
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const targetCustomer = customerId || customersQuery.data?.[0]?.id
    if (!targetCustomer) return
    try {
      await window.api.createDtfOrder({
        orderNumber,
        customerId: targetCustomer,
        jobName,
        startDate,
        dueDate,
        costing: buildPayload()
      })
      pushToast('success', t('dtf.createdOk'))
      setOrderNumber(`DTF-${Date.now().toString().slice(-4)}`)
      await qc.invalidateQueries({ queryKey: ['production-orders'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h1 className="font-headline-md text-on-surface font-bold">{t('dtf.title')}</h1>
          <p className="font-body-sm text-outline">{t('dtf.subtitle')}</p>
        </div>
        <div className="flex gap-space-xs">
          <Button variant={rollWidthCm === 60 ? 'primary' : 'ghost'} type="button" onClick={() => setRollWidthCm(60)}>
            {t('dtf.roll60')}
          </Button>
          <Button variant={rollWidthCm === 30 ? 'primary' : 'ghost'} type="button" onClick={() => setRollWidthCm(30)}>
            {t('dtf.roll30')}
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
            <Input label={t('dtf.jobName')} value={jobName} onChange={(e) => setJobName(e.target.value)} required />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-space-md">
            <Input label={t('sewing.startDate')} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            <Input label={t('sewing.dueDate')} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            <Input label={t('dtf.linearMeters')} type="number" step="0.5" value={linearMeters} onChange={(e) => setLinearMeters(e.target.value)} required />
            <Input label={t('dtf.qty')} type="number" value={qty} onChange={(e) => setQty(e.target.value)} required />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-space-md p-space-md rounded-lg bg-surface-container-low">
            <Input label={t('dtf.filmPrice')} type="number" step="0.5" value={filmPrice} onChange={(e) => setFilmPrice(e.target.value)} />
            <Input label={t('dtf.powderCost')} type="number" step="0.5" value={powderCost} onChange={(e) => setPowderCost(e.target.value)} />
            <Input label={t('dtf.inkCost')} type="number" step="0.5" value={inkCost} onChange={(e) => setInkCost(e.target.value)} />
            <Input label={t('dtf.wastePct')} type="number" step="0.5" value={wastePct} onChange={(e) => setWastePct(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
            <Input label={t('dtf.pressingLabor')} type="number" step="1" value={pressingLabor} onChange={(e) => setPressingLabor(e.target.value)} />
            <Input label={t('dtf.sellingTotal')} type="number" step="1" value={sellingTotal} onChange={(e) => setSellingTotal(e.target.value)} />
          </div>

          <div className="flex items-center gap-space-sm">
            <Button variant="secondary" type="button" onClick={() => void handlePreview()}>
              {t('sewing.previewBtn')}
            </Button>
            <Button type="submit">{t('dtf.createBtn')}</Button>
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
