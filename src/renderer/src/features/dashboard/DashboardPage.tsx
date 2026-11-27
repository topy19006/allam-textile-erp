import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import * as echarts from 'echarts'
import { formatMoney, formatQty } from '@shared/money'

export function DashboardPage() {
  const { t } = useTranslation()
  const barChartRef = useRef<HTMLDivElement | null>(null)
  const donutChartRef = useRef<HTMLDivElement | null>(null)

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => window.api.getDashboard(6)
  })

  useEffect(() => {
    if (!data || !barChartRef.current) return
    const chart = echarts.init(barChartRef.current)
    chart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: 48, right: 20, top: 24, bottom: 28 },
      xAxis: {
        type: 'category',
        data: data.monthlySales.map((m) => m.month),
        axisLabel: { fontFamily: 'Cairo', color: '#444653' }
      },
      yAxis: {
        type: 'value',
        axisLabel: { fontFamily: 'Cairo', color: '#757684' },
        splitLine: { lineStyle: { type: 'dashed', color: '#e2e8f0' } }
      },
      series: [
        {
          type: 'bar',
          data: data.monthlySales.map((m) => Number(formatMoney(m.salesInt))),
          itemStyle: { color: '#1e40af', borderRadius: [4, 4, 0, 0] },
          barMaxWidth: 38
        }
      ]
    })
    const onResize = () => chart.resize()
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      chart.dispose()
    }
  }, [data])

  useEffect(() => {
    if (!data || !donutChartRef.current) return
    const chart = echarts.init(donutChartRef.current)
    chart.setOption({
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, textStyle: { fontFamily: 'Cairo', color: '#191c1e' } },
      color: ['#1e40af', '#565e74', '#7f3500', '#3755c3'],
      series: [
        {
          type: 'pie',
          radius: ['48%', '74%'],
          center: ['50%', '44%'],
          label: { show: false },
          data: data.ordersByDepartment.map((d) => ({
            name: t(`departments.${d.department}`),
            value: d.count
          }))
        }
      ]
    })
    const onResize = () => chart.resize()
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      chart.dispose()
    }
  }, [data, t])

  if (isLoading || !data) {
    return <div className="p-space-xl text-center text-on-surface-variant">{t('app.loading')}</div>
  }

  return (
    <div className="flex flex-col gap-space-lg">
      {/* Sub-header strip */}
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h1 className="font-headline-md text-on-surface font-bold">{t('dashboard.welcome')}</h1>
          <p className="font-body-sm text-outline">{t('dashboard.subWelcome')}</p>
        </div>
        <div className="flex items-center gap-space-sm">
          <span className="font-label-sm bg-surface-container-low px-space-sm py-1 rounded text-on-surface-variant tabular-nums">
            {t('dashboard.querySpeed', { ms: data.queryDurationMs })}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="px-space-md py-1.5 rounded-lg bg-primary-container text-on-primary font-label-md hover:bg-primary transition-colors"
          >
            {t('app.refresh')}
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-space-md">
        <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/30">
          <span className="font-label-sm text-outline">{t('dashboard.openOrdersSub')}</span>
          <h3 className="font-headline-sm text-on-surface-variant mt-0.5">
            {t('dashboard.openOrders')}
          </h3>
          <div className="mt-space-sm flex items-baseline gap-space-xs tabular-nums">
            <span className="font-headline-lg font-bold text-on-surface">
              {data.kpis.openOrdersCount}
            </span>
            <span className="font-label-md text-on-surface-variant">
              {t('dashboard.ordersUnit')}
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/30">
          <span className="font-label-sm text-outline">{t('dashboard.monthlySalesSub')}</span>
          <h3 className="font-headline-sm text-on-surface-variant mt-0.5">
            {t('dashboard.monthlySales')}
          </h3>
          <div className="mt-space-sm flex items-baseline gap-space-xs tabular-nums">
            <span className="font-headline-lg font-bold text-primary">
              {formatMoney(data.kpis.monthlySalesInt)}
            </span>
            <span className="font-label-md text-on-surface-variant">{t('app.currency')}</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/30">
          <span className="font-label-sm text-error">{t('dashboard.lowStockSub')}</span>
          <h3 className="font-headline-sm text-on-surface-variant mt-0.5">
            {t('dashboard.lowStock')}
          </h3>
          <div className="mt-space-sm flex items-baseline gap-space-xs tabular-nums">
            <span className="font-headline-lg font-bold text-error">
              {data.kpis.lowStockCount}
            </span>
            <span className="font-label-md text-error">{t('dashboard.criticalItemsUnit')}</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/30">
          <span className="font-label-sm text-outline">{t('dashboard.receivablesSub')}</span>
          <h3 className="font-headline-sm text-on-surface-variant mt-0.5">
            {t('dashboard.receivables')}
          </h3>
          <div className="mt-space-sm flex items-baseline gap-space-xs tabular-nums">
            <span className="font-headline-lg font-bold text-tertiary-container">
              {formatMoney(data.kpis.customerReceivablesInt)}
            </span>
            <span className="font-label-md text-on-surface-variant">{t('app.currency')}</span>
          </div>
        </div>
      </div>

      {/* Low Stock Alerts Strip */}
      {data.lowStockAlerts.length > 0 && (
        <div className="rounded-xl bg-error-container/40 p-space-md flex flex-col gap-space-xs border border-error/20">
          <div className="font-headline-sm text-error font-bold">
            {t('dashboard.lowStockAlertTitle')} ({data.lowStockAlerts.length})
          </div>
          <div className="flex flex-wrap gap-space-sm font-body-sm text-on-surface-variant tabular-nums">
            {data.lowStockAlerts.map((item) => (
              <span
                key={item.id}
                className="bg-surface-container-lowest px-space-sm py-1 rounded border border-error/20"
              >
                {item.name}: <strong>{formatQty(item.currentQtyInt)}</strong> /{' '}
                {formatQty(item.minQtyInt)} {item.unit}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
        <div className="lg:col-span-7 bg-surface-container-lowest rounded-xl shadow-sm p-space-md">
          <h4 className="font-headline-sm text-on-surface">{t('dashboard.monthlyChartTitle')}</h4>
          <p className="font-body-sm text-outline mb-space-sm">{t('dashboard.monthlyChartSub')}</p>
          <div ref={barChartRef} className="w-full h-64" />
        </div>

        <div className="lg:col-span-5 bg-surface-container-lowest rounded-xl shadow-sm p-space-md">
          <h4 className="font-headline-sm text-on-surface">{t('dashboard.deptDonutTitle')}</h4>
          <p className="font-body-sm text-outline mb-space-sm">{t('dashboard.deptDonutSub')}</p>
          <div ref={donutChartRef} className="w-full h-64" />
        </div>
      </div>

      {/* Latest Orders Table */}
      <div className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
        <div className="p-space-md border-b border-outline-variant/40">
          <h3 className="font-headline-sm text-on-surface">{t('dashboard.latestOrdersTitle')}</h3>
          <p className="font-body-sm text-outline">{t('dashboard.latestOrdersSub')}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant font-label-md">
                <th className="py-space-sm px-space-md">{t('dashboard.colOrderNumber')}</th>
                <th className="py-space-sm px-space-md">{t('dashboard.colCustomer')}</th>
                <th className="py-space-sm px-space-md">{t('dashboard.colDepartment')}</th>
                <th className="py-space-sm px-space-md">{t('dashboard.colStatus')}</th>
                <th className="py-space-sm px-space-md">{t('dashboard.colTotal')}</th>
                <th className="py-space-sm px-space-md">{t('dashboard.colProfit')}</th>
                <th className="py-space-sm px-space-md">{t('dashboard.colDate')}</th>
              </tr>
            </thead>
            <tbody className="font-table-data text-on-surface tabular-nums">
              {data.latestOrders.map((o, idx) => (
                <tr
                  key={o.id}
                  className={
                    idx % 2 === 0
                      ? 'bg-surface-container-lowest hover:bg-primary-fixed/20'
                      : 'bg-surface-container-low hover:bg-primary-fixed/20'
                  }
                >
                  <td className="py-space-sm px-space-md font-bold text-primary">
                    {o.orderNumber}
                  </td>
                  <td className="py-space-sm px-space-md font-semibold">{o.customerName}</td>
                  <td className="py-space-sm px-space-md">{t(`departments.${o.department}`)}</td>
                  <td className="py-space-sm px-space-md">
                    <span className="px-2 py-0.5 rounded-full text-label-sm bg-secondary-fixed text-on-secondary-fixed">
                      {t(`orderStatus.${o.status}`)}
                    </span>
                  </td>
                  <td className="py-space-sm px-space-md font-bold">
                    {formatMoney(o.totalAmountInt)} {t('app.currency')}
                  </td>
                  <td className="py-space-sm px-space-md">
                    {o.profitInt === null ? (
                      <span className="text-outline text-label-sm">
                        {t('dashboard.hiddenByRole')}
                      </span>
                    ) : (
                      <span className="font-bold text-primary">
                        {formatMoney(o.profitInt)} {t('app.currency')}
                      </span>
                    )}
                  </td>
                  <td className="py-space-sm px-space-md text-on-surface-variant">{o.createdAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
