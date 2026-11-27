import { useState } from 'react'
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState
} from '@tanstack/react-table'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { EmptyState } from './Feedback'

export function DataTable<T>({
  data,
  columns,
  searchPlaceholder
}: {
  data: T[]
  columns: ColumnDef<T, unknown>[]
  searchPlaceholder?: string
}) {
  const { t } = useTranslation()
  const [globalFilter, setGlobalFilter] = useState('')
  const [sorting, setSorting] = useState<SortingState>([])

  const table = useReactTable({
    data,
    columns,
    state: { globalFilter, sorting },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } }
  })

  return (
    <div className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden flex flex-col">
      <div className="p-space-md border-b border-outline-variant/40 flex items-center justify-between gap-space-md">
        <input
          type="text"
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder={searchPlaceholder ?? t('common.search')}
          className="h-[34px] w-72 px-space-sm rounded-lg bg-surface-container-low border border-outline-variant text-body-md outline-none focus:ring-2 focus:ring-primary/20"
        />
        <span className="font-label-sm text-outline tabular-nums">
          {table.getFilteredRowModel().rows.length} {t('common.rows')}
        </span>
      </div>

      {table.getRowModel().rows.length === 0 ? (
        <div className="p-space-md">
          <EmptyState title={t('common.noData')} />
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[480px]">
          <table className="w-full text-right border-collapse">
            <thead className="sticky top-0 z-10 bg-surface-container-low">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="text-on-surface-variant font-label-md border-b border-outline-variant">
                  {hg.headers.map((header) => (
                    <th
                      key={header.id}
                      onClick={header.column.getToggleSortingHandler()}
                      className="py-space-sm px-space-md cursor-pointer select-none"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getIsSorted() === 'asc' ? ' ▲' : ''}
                      {header.column.getIsSorted() === 'desc' ? ' ▼' : ''}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="font-table-data tabular-nums">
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
        </div>
      )}

      <div className="p-space-sm bg-surface-container-low flex items-center justify-between">
        <div className="flex items-center gap-space-xs">
          <Button
            variant="ghost"
            type="button"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            {t('common.prev')}
          </Button>
          <Button
            variant="ghost"
            type="button"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            {t('common.next')}
          </Button>
        </div>
        <span className="font-label-sm text-on-surface-variant tabular-nums">
          {table.getState().pagination.pageIndex + 1} / {Math.max(1, table.getPageCount())}
        </span>
      </div>
    </div>
  )
}
