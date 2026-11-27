import Decimal from 'decimal.js'
import type Database from 'better-sqlite3'
import { canViewCostAndProfit, type Department, type UserRole } from '@shared/constants'
import type { EmployeeDto, PayrollRunDto, PayType } from '@shared/contracts'
import { MONEY_SCALE, fromMoneyInt, fromQtyInt, toMoneyInt } from '@shared/money'
import { writeAuditLog } from '@main/services/audit'

export interface PayrollCalcInput {
  payType: PayType
  baseSalaryOrRateInt: number
  pieceworkEarnedInt: number
  hoursWorkedInt: number
  overtimeHours: number
  hourlyRateEgp: number
  overtimeMultiplier: number
  deductionsEgp: number
}

/**
 * Pure payroll calculation using Decimal (ROUND_HALF_UP).
 * - monthly: baseSalaryOrRateInt is monthly salary
 * - hourly: baseSalaryOrRateInt is hourly rate * hoursWorked
 * - piecework: pieceworkEarnedInt from production_logs
 * - overtime: overtimeHours * hourlyRateEgp * overtimeMultiplier
 */
export function calculatePayrollLine(input: PayrollCalcInput): {
  baseAmountInt: number
  pieceworkAmountInt: number
  overtimeAmountInt: number
  deductionsInt: number
  netPayInt: number
} {
  let base = new Decimal(0)
  let piecework = new Decimal(0)

  if (input.payType === 'monthly') {
    base = fromMoneyInt(input.baseSalaryOrRateInt)
  } else if (input.payType === 'hourly') {
    base = fromMoneyInt(input.baseSalaryOrRateInt).times(fromQtyInt(input.hoursWorkedInt))
  } else {
    piecework = fromMoneyInt(input.pieceworkEarnedInt)
  }

  const overtime = new Decimal(input.overtimeHours)
    .times(input.hourlyRateEgp)
    .times(input.overtimeMultiplier)
  const deductions = new Decimal(input.deductionsEgp)
  const net = Decimal.max(0, base.plus(piecework).plus(overtime).minus(deductions))

  const toInt = (d: Decimal) =>
    d.times(MONEY_SCALE).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()

  return {
    baseAmountInt: toInt(base),
    pieceworkAmountInt: toInt(piecework),
    overtimeAmountInt: toInt(overtime),
    deductionsInt: toInt(deductions),
    netPayInt: toInt(net)
  }
}

export function listEmployees(sqlite: Database.Database, role: UserRole): EmployeeDto[] {
  const showSalary = canViewCostAndProfit(role)
  const rows = sqlite
    .prepare(
      `SELECT id, code, full_name AS fullName, department, pay_type AS payType,
              base_salary_or_rate_int AS baseSalaryOrRateInt, created_at AS createdAt
       FROM employees
       WHERE deleted_at IS NULL
       ORDER BY id DESC`
    )
    .all() as Array<{
    id: number
    code: string
    fullName: string
    department: Department
    payType: PayType
    baseSalaryOrRateInt: number
    createdAt: string
  }>

  return rows.map((r) => ({
    ...r,
    baseSalaryOrRateInt: showSalary ? r.baseSalaryOrRateInt : null
  }))
}

export function saveEmployee(
  sqlite: Database.Database,
  actorUserId: number,
  role: UserRole,
  input: {
    id?: number
    code: string
    fullName: string
    department: Department
    payType: PayType
    baseSalaryOrRate: number
  }
): EmployeeDto {
  const showSalary = canViewCostAndProfit(role)
  const rateInt = toMoneyInt(input.baseSalaryOrRate)
  const nowIso = new Date().toISOString()

  if (input.id) {
    sqlite
      .prepare(
        `UPDATE employees SET code = ?, full_name = ?, department = ?, pay_type = ?, base_salary_or_rate_int = ? WHERE id = ?`
      )
      .run(input.code, input.fullName, input.department, input.payType, rateInt, input.id)
    writeAuditLog(sqlite, {
      userId: actorUserId,
      action: 'UPDATE_EMPLOYEE',
      tableName: 'employees',
      recordId: String(input.id),
      newValue: input
    })
    return listEmployees(sqlite, role).find((e) => e.id === input.id)!
  }

  const info = sqlite
    .prepare(
      `INSERT INTO employees (code, full_name, department, pay_type, base_salary_or_rate_int, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(input.code, input.fullName, input.department, input.payType, rateInt, nowIso)
  const id = Number(info.lastInsertRowid)
  writeAuditLog(sqlite, {
    userId: actorUserId,
    action: 'CREATE_EMPLOYEE',
    tableName: 'employees',
    recordId: String(id),
    newValue: input
  })

  return {
    id,
    code: input.code,
    fullName: input.fullName,
    department: input.department,
    payType: input.payType,
    baseSalaryOrRateInt: showSalary ? rateInt : null,
    createdAt: nowIso
  }
}

export function softDeleteEmployee(
  sqlite: Database.Database,
  actorUserId: number,
  id: number
): void {
  const nowIso = new Date().toISOString()
  sqlite.prepare(`UPDATE employees SET deleted_at = ? WHERE id = ?`).run(nowIso, id)
  writeAuditLog(sqlite, {
    userId: actorUserId,
    action: 'SOFT_DELETE_EMPLOYEE',
    tableName: 'employees',
    recordId: String(id),
    newValue: { deletedAt: nowIso }
  })
}

export function listPayrollRuns(
  sqlite: Database.Database,
  role: UserRole,
  month?: string
): PayrollRunDto[] {
  const showSalary = canViewCostAndProfit(role)
  const filter = month ? 'WHERE pr.month = ?' : ''
  const params = month ? [month] : []

  const rows = sqlite
    .prepare(
      `SELECT pr.id, pr.month, pr.employee_id AS employeeId, e.full_name AS employeeName,
              pr.base_amount_int AS baseAmountInt, pr.piecework_amount_int AS pieceworkAmountInt,
              pr.overtime_amount_int AS overtimeAmountInt, pr.deductions_int AS deductionsInt,
              pr.net_pay_int AS netPayInt, pr.created_at AS createdAt
       FROM payroll_runs pr
       INNER JOIN employees e ON e.id = pr.employee_id
       ${filter}
       ORDER BY pr.id DESC`
    )
    .all(...params) as Array<{
    id: number
    month: string
    employeeId: number
    employeeName: string
    baseAmountInt: number
    pieceworkAmountInt: number
    overtimeAmountInt: number
    deductionsInt: number
    netPayInt: number
    createdAt: string
  }>

  return rows.map((r) => ({
    id: r.id,
    month: r.month,
    employeeId: r.employeeId,
    employeeName: r.employeeName,
    baseAmountInt: showSalary ? r.baseAmountInt : null,
    pieceworkAmountInt: showSalary ? r.pieceworkAmountInt : null,
    overtimeAmountInt: showSalary ? r.overtimeAmountInt : null,
    deductionsInt: showSalary ? r.deductionsInt : null,
    netPayInt: showSalary ? r.netPayInt : null,
    createdAt: r.createdAt
  }))
}

export function generatePayrollRun(
  sqlite: Database.Database,
  actorUserId: number,
  role: UserRole,
  input: {
    month: string
    overtimeHoursByEmployee: Record<string, number>
    deductionsByEmployee: Record<string, number>
  }
): PayrollRunDto[] {
  const getSettingNum = (key: string, fallback: number): number => {
    const row = sqlite.prepare(`SELECT value FROM app_settings WHERE key = ?`).get(key) as
      | { value: string }
      | undefined
    const n = row ? Number(row.value) : fallback
    return Number.isFinite(n) ? n : fallback
  }

  const hourlyRateEgp = getSettingNum('hourly_rate_egp', 45)
  const overtimeMultiplier = getSettingNum('overtime_multiplier', 1.5)
  const nowIso = new Date().toISOString()

  sqlite.transaction(() => {
    const emps = sqlite
      .prepare(
        `SELECT id, full_name AS fullName, pay_type AS payType, base_salary_or_rate_int AS baseSalaryOrRateInt
         FROM employees WHERE deleted_at IS NULL`
      )
      .all() as Array<{
      id: number
      fullName: string
      payType: PayType
      baseSalaryOrRateInt: number
    }>

    const insertRun = sqlite.prepare(
      `INSERT INTO payroll_runs (
        month, employee_id, base_amount_int, piecework_amount_int,
        overtime_amount_int, deductions_int, net_pay_int, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )

    for (const emp of emps) {
      const prod = sqlite
        .prepare(
          `SELECT COALESCE(SUM(pieces_completed * piece_rate_int), 0) AS pieceworkEarnedInt,
                  COALESCE(SUM(hours_worked_int), 0) AS hoursWorkedInt
           FROM production_logs
           WHERE worker_name = ? AND substr(work_date, 1, 7) = ?`
        )
        .get(emp.fullName, input.month) as {
        pieceworkEarnedInt: number
        hoursWorkedInt: number
      }

      const calc = calculatePayrollLine({
        payType: emp.payType,
        baseSalaryOrRateInt: emp.baseSalaryOrRateInt,
        pieceworkEarnedInt: prod.pieceworkEarnedInt,
        hoursWorkedInt: prod.hoursWorkedInt,
        overtimeHours: input.overtimeHoursByEmployee[String(emp.id)] ?? 0,
        hourlyRateEgp,
        overtimeMultiplier,
        deductionsEgp: input.deductionsByEmployee[String(emp.id)] ?? 0
      })

      insertRun.run(
        input.month,
        emp.id,
        calc.baseAmountInt,
        calc.pieceworkAmountInt,
        calc.overtimeAmountInt,
        calc.deductionsInt,
        calc.netPayInt,
        nowIso
      )
    }

    writeAuditLog(sqlite, {
      userId: actorUserId,
      action: 'GENERATE_PAYROLL',
      tableName: 'payroll_runs',
      recordId: input.month,
      newValue: { month: input.month, count: emps.length }
    })
  })()

  return listPayrollRuns(sqlite, role, input.month)
}
