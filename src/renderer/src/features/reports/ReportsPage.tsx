import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef
} from '@tanstack/react-table'
import { DEPARTMENTS, REPORT_TYPES, type Department, type ReportType } from '@shared/constants'
import type { ReportCellValue, ReportColumn } from '@shared/contracts'
import { formatMoney, formatQty } from '@shared/money'

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function daysAgoIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

export function ReportsPage() {
  const { t } = useTranslation()
  const [reportType, setReportType] = useState<ReportType>('profit_by_order')
  const [from, setFrom] = useState<string>(daysAgoIso(90))
  const [to, setTo] = useState<string>(todayIso())
  const [department, setDepartment] = useState<Department | ''>('')
  const [exportMsg, setExportMsg] = useState<string>('')

  const { data, isLoading } = useQuery({
    queryKey: ['report', reportType, from, to, department],
    queryFn: () =>
      window.api.getReport({
        reportType,
        from,
        to,
        department: department || undefined
      })
  })

  const columns = useMemo<ColumnDef<Record<string, ReportCellValue>>[]>(() => {
    if (!data) return []
    return data.columns.map((col: ReportColumn) => ({
      id: col.key,
      accessorKey: col.key,
      header: () => t(col.labelKey),
      cell: (ctx) => {
        const val = ctx.getValue() as ReportCellValue
        if (val === null || val === undefined) {
          return <span className="text-outline text-label-sm">{t('dashboard.hiddenByRole')}</span>
        }
        if (col.type === 'money' && typeof val === 'number') {
          return <span className="font-bold tabular-nums">{formatMoney(val)}</span>
        }
        if (col.type === 'qty' && typeof val === 'number') {
          return <span className="tabular-nums">{formatQty(val)}</span>
        }
        if (col.key === 'department' && typeof val === 'string') {
          return t(`departments.${val}`)
        }
        return <span className="tabular-nums">{String(val)}</span>
      }
    }))
  }, [data, t])

  const table = useReactTable({
    data: data?.rows ?? [],
    columns,
    getCoreRowModel: getCoreRowModel()
  })

  async function handleExport(format: 'excel' | 'pdf') {
    setExportMsg('')
    const res = await window.api.exportReport({
      reportType,
      from,
      to,
      department: department || undefined,
      format
    })
    if (!res.canceled && res.filePath) {
      setExportMsg(res.filePath)
    }
  }

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h1 className="font-headline-md text-on-surface font-bold">{t('reports.title')}</h1>
          <p className="font-body-sm text-outline">{t('reports.subtitle')}</p>
        </div>
        <div className="flex items-center gap-space-sm">
          <button
            type="button"
            onClick={() => void handleExport('excel')}
            className="px-space-md py-1.5 rounded-lg bg-primary-container text-on-primary font-label-md hover:bg-primary"
          >
            {t('reports.exportExcel')}
          </button>
          <button
            type="button"
            onClick={() => void handleExport('pdf')}
            className="px-space-md py-1.5 rounded-lg bg-secondary-fixed text-on-secondary-fixed font-label-md hover:bg-secondary-fixed-dim"
          >
            {t('reports.exportPdf')}
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-space-xs">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt}
            type="button"
            onClick={() => setReportType(rt)}
            className={
              reportType === rt
                ? 'px-space-md py-1.5 rounded-lg bg-primary-container text-on-primary font-label-md'
                : 'px-space-md py-1.5 rounded-lg bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-high font-label-md'
            }
          >
            {t(`reports.types.${rt}`)}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-wrap items-end gap-space-md">
        <div className="flex flex-col gap-1">
          <label className="font-label-sm text-on-surface-variant">{t('reports.fromDate')}</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-9 px-space-sm rounded-lg bg-surface-container-low border border-outline-variant tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="font-label-sm text-on-surface-variant">{t('reports.toDate')}</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-9 px-space-sm rounded-lg bg-surface-container-low border border-outline-variant tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="font-label-sm text-on-surface-variant">
            {t('reports.departmentFilter')}
          </label>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value as Department | '')}
            className="h-9 px-space-sm rounded-lg bg-surface-container-low border border-outline-variant"
          >
            <option value="">{t('reports.allDepartments')}</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {t(`departments.${d}`)}
              </option>
            ))}
          </select>
        </div>
        {exportMsg && (
          <div className="mr-auto text-label-sm text-primary font-semibold truncate max-w-md">
            {exportMsg}
          </div>
        )}
      </div>

      {data?.redactedCostFields && (
        <div className="rounded-lg bg-tertiary-fixed text-on-tertiary-fixed px-space-md py-space-sm font-label-md">
          {t('reports.redactedBanner')}
        </div>
      )}

      {/* Table */}
      <div className="bg-surface-container-lowest rounded-xl shadow-sm overflow-x-auto">
        {isLoading ? (
          <div className="p-space-xl text-center text-on-surface-variant">{t('app.loading')}</div>
        ) : (data?.rows.length ?? 0) === 0 ? (
          <div className="p-space-xl text-center text-on-surface-variant">{t('reports.noRows')}</div>
        ) : (
          <table className="w-full text-right border-collapse">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="bg-surface-container-low text-on-surface-variant font-label-md">
                  {hg.headers.map((header) => (
                    <th key={header.id} className="py-space-sm px-space-md">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="font-table-data">
              {table.getRowModel().rows.map((row, idx) => (
                <tr
                  key={row.id}
                  className={
                    idx % 2 === 0
                      ? 'bg-surface-container-lowest hover:bg-primary-fixed/20'
                      : 'bg-surface-container-low hover:bg-primary-fixed/20'
                  }
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="py-space-sm px-space-md">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
