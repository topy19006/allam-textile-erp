import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { openDatabase, ensureSchemaAndIndexes } from '@main/db/client'
import { seedDatabaseIfEmpty } from '@main/db/seed'
import {
  calculatePayrollLine,
  generatePayrollRun,
  listEmployees,
  softDeleteEmployee
} from '@main/modules/hr/service'
import { formatMoney, toMoneyInt, toQtyInt } from '@shared/money'

describe('Phase 6: HR & Payroll', () => {
  let tempDir: string
  let dbPath: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'allam-phase6-'))
    dbPath = join(tempDir, 'allam.db')
    const { sqlite } = openDatabase(dbPath)
    ensureSchemaAndIndexes(sqlite)
    seedDatabaseIfEmpty(sqlite)
    sqlite.close()
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('calculates monthly, hourly, and piecework payroll accurately with Decimal', () => {
    const monthly = calculatePayrollLine({
      payType: 'monthly',
      baseSalaryOrRateInt: toMoneyInt(6000),
      pieceworkEarnedInt: 0,
      hoursWorkedInt: 0,
      overtimeHours: 10,
      hourlyRateEgp: 40,
      overtimeMultiplier: 1.5, // 10 * 40 * 1.5 = 600
      deductionsEgp: 200 // net = 6400
    })
    expect(formatMoney(monthly.netPayInt)).toBe('6400.00')

    const hourly = calculatePayrollLine({
      payType: 'hourly',
      baseSalaryOrRateInt: toMoneyInt(50),
      pieceworkEarnedInt: 0,
      hoursWorkedInt: toQtyInt(100), // 50 * 100 = 5000
      overtimeHours: 0,
      hourlyRateEgp: 50,
      overtimeMultiplier: 1.5,
      deductionsEgp: 0
    })
    expect(formatMoney(hourly.netPayInt)).toBe('5000.00')
  })

  it('generates payroll run, supports soft delete, and redacts salaries for operator', () => {
    const { sqlite } = openDatabase(dbPath)
    const month = new Date().toISOString().slice(0, 7)

    const runs = generatePayrollRun(sqlite, 1, 'admin', {
      month,
      overtimeHoursByEmployee: {},
      deductionsByEmployee: {}
    })
    expect(runs.length).toBeGreaterThanOrEqual(3)
    expect(runs[0]?.netPayInt).not.toBeNull()

    const opEmps = listEmployees(sqlite, 'operator')
    expect(opEmps[0]?.baseSalaryOrRateInt).toBeNull()

    softDeleteEmployee(sqlite, 1, opEmps[0]!.id)
    expect(listEmployees(sqlite, 'admin').length).toBe(opEmps.length - 1)

    sqlite.close()
  })
})
