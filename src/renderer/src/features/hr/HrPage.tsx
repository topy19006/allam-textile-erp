import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ColumnDef } from '@tanstack/react-table'
import { DEPARTMENTS, type Department } from '@shared/constants'
import { PAY_TYPES, type EmployeeDto, type PayrollRunDto, type PayType } from '@shared/contracts'
import { formatMoney } from '@shared/money'
import { Button } from '@renderer/components/ui/Button'
import { Input, Select } from '@renderer/components/ui/FormControls'
import { DataTable } from '@renderer/components/ui/DataTable'
import { ConfirmDialog, Modal } from '@renderer/components/ui/Modal'
import { useToastStore } from '@renderer/components/ui/Toast'

export function HrPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)

  const [tab, setTab] = useState<'employees' | 'payroll'>('employees')
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [empModal, setEmpModal] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const [code, setCode] = useState('')
  const [fullName, setFullName] = useState('')
  const [department, setDepartment] = useState<Department>('sewing_own')
  const [payType, setPayType] = useState<PayType>('monthly')
  const [rate, setRate] = useState('5000')

  const employeesQuery = useQuery({
    queryKey: ['hr-employees'],
    queryFn: () => window.api.listEmployees()
  })

  const payrollQuery = useQuery({
    queryKey: ['hr-payroll', month],
    queryFn: () => window.api.listPayrollRuns(month)
  })

  async function handleSaveEmp(e: React.FormEvent) {
    e.preventDefault()
    try {
      await window.api.saveEmployee({
        code,
        fullName,
        department,
        payType,
        baseSalaryOrRate: Number(rate)
      })
      pushToast('success', t('hr.savedOk'))
      setEmpModal(false)
      setCode('')
      setFullName('')
      await qc.invalidateQueries({ queryKey: ['hr-employees'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleDeleteEmp(id: number) {
    try {
      await window.api.softDeleteEmployee(id)
      await qc.invalidateQueries({ queryKey: ['hr-employees'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleGeneratePayroll() {
    try {
      await window.api.generatePayrollRun({
        month,
        overtimeHoursByEmployee: {},
        deductionsByEmployee: {}
      })
      pushToast('success', t('hr.payrollGeneratedOk'))
      setTab('payroll')
      await qc.invalidateQueries({ queryKey: ['hr-payroll', month] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  const empColumns = useMemo<ColumnDef<EmployeeDto, unknown>[]>(
    () => [
      { accessorKey: 'code', header: () => t('hr.code') },
      { accessorKey: 'fullName', header: () => t('hr.fullName') },
      {
        accessorKey: 'department',
        header: () => t('production.department'),
        cell: (c) => t(`departments.${c.getValue() as string}`)
      },
      {
        accessorKey: 'payType',
        header: () => t('hr.payType'),
        cell: (c) => t(`hr.payTypes.${c.getValue() as string}`)
      },
      {
        accessorKey: 'baseSalaryOrRateInt',
        header: () => t('hr.baseOrRate'),
        cell: (c) => {
          const val = c.getValue() as number | null
          return val === null ? t('dashboard.hiddenByRole') : formatMoney(val)
        }
      },
      {
        id: 'actions',
        header: () => t('parties.actions'),
        cell: ({ row }) => (
          <Button variant="danger" type="button" onClick={() => setDeleteId(row.original.id)}>
            {t('common.delete')}
          </Button>
        )
      }
    ],
    [t]
  )

  const payrollColumns = useMemo<ColumnDef<PayrollRunDto, unknown>[]>(
    () => [
      { accessorKey: 'month', header: () => t('hr.month') },
      { accessorKey: 'employeeName', header: () => t('hr.fullName') },
      {
        accessorKey: 'baseAmountInt',
        header: () => t('hr.basePay'),
        cell: (c) => {
          const v = c.getValue() as number | null
          return v === null ? t('dashboard.hiddenByRole') : formatMoney(v)
        }
      },
      {
        accessorKey: 'pieceworkAmountInt',
        header: () => t('hr.pieceworkPay'),
        cell: (c) => {
          const v = c.getValue() as number | null
          return v === null ? t('dashboard.hiddenByRole') : formatMoney(v)
        }
      },
      {
        accessorKey: 'overtimeAmountInt',
        header: () => t('hr.overtimePay'),
        cell: (c) => {
          const v = c.getValue() as number | null
          return v === null ? t('dashboard.hiddenByRole') : formatMoney(v)
        }
      },
      {
        accessorKey: 'netPayInt',
        header: () => t('hr.netPay'),
        cell: (c) => {
          const v = c.getValue() as number | null
          return v === null ? t('dashboard.hiddenByRole') : formatMoney(v)
        }
      }
    ],
    [t]
  )

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h1 className="font-headline-md text-on-surface font-bold">{t('hr.title')}</h1>
          <p className="font-body-sm text-outline">{t('hr.subtitle')}</p>
        </div>
        <div className="flex items-center gap-space-sm">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="h-[34px] px-space-sm rounded-lg bg-surface-container-low border border-outline-variant tabular-nums"
          />
          <Button variant="secondary" type="button" onClick={() => void handleGeneratePayroll()}>
            {t('hr.generatePayroll')}
          </Button>
          <Button type="button" onClick={() => setEmpModal(true)}>
            {t('hr.addEmployee')}
          </Button>
        </div>
      </div>

      <div className="flex gap-space-xs">
        <Button variant={tab === 'employees' ? 'primary' : 'ghost'} type="button" onClick={() => setTab('employees')}>
          {t('hr.employeesTab')}
        </Button>
        <Button variant={tab === 'payroll' ? 'primary' : 'ghost'} type="button" onClick={() => setTab('payroll')}>
          {t('hr.payrollTab')}
        </Button>
      </div>

      {tab === 'employees' ? (
        <DataTable data={employeesQuery.data ?? []} columns={empColumns} />
      ) : (
        <DataTable data={payrollQuery.data ?? []} columns={payrollColumns} />
      )}

      <Modal open={empModal} onOpenChange={setEmpModal} title={t('hr.addEmployee')}>
        <form onSubmit={handleSaveEmp} className="flex flex-col gap-space-md">
          <Input label={t('hr.code')} value={code} onChange={(e) => setCode(e.target.value)} required />
          <Input label={t('hr.fullName')} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          <Select label={t('production.department')} value={department} onChange={(e) => setDepartment(e.target.value as Department)}>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {t(`departments.${d}`)}
              </option>
            ))}
          </Select>
          <Select label={t('hr.payType')} value={payType} onChange={(e) => setPayType(e.target.value as PayType)}>
            {PAY_TYPES.map((pt) => (
              <option key={pt} value={pt}>
                {t(`hr.payTypes.${pt}`)}
              </option>
            ))}
          </Select>
          <Input label={t('hr.baseOrRate')} type="number" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} required />
          <div className="flex justify-end gap-space-sm">
            <Button variant="ghost" type="button" onClick={() => setEmpModal(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(o) => !o && setDeleteId(null)}
        title={t('parties.confirmDeleteTitle')}
        message={t('parties.confirmDeleteMsg')}
        danger
        onConfirm={() => {
          if (deleteId !== null) void handleDeleteEmp(deleteId)
        }}
      />
    </div>
  )
}
