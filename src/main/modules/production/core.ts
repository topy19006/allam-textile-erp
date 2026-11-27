import Decimal from 'decimal.js'
import type Database from 'better-sqlite3'
import { canViewCostAndProfit, type Department, type UserRole } from '@shared/constants'
import type { CostLineDto, ProductionOrderDto, ProductionStatus, SewingMode } from '@shared/contracts'
import { MONEY_SCALE, fromMoneyInt } from '@shared/money'
import { writeAuditLog } from '@main/services/audit'

export interface CostingResult {
  estimatedCostInt: number
  sellingPriceInt: number
  profitInt: number
  profitMarginPctInt: number // x10000
  lines: Array<{
    category: string
    description: string
    estimatedInt: number
  }>
}

export interface CostingStrategy<Input, Result extends CostingResult = CostingResult> {
  readonly department: Department
  calculate(input: Input): Result
}

/**
 * Shared Production State Machine:
 * new -> in_progress -> completed -> delivered
 * (+ cancelled from any non-delivered state)
 */
export const VALID_STATUS_TRANSITIONS: Record<ProductionStatus, readonly ProductionStatus[]> = {
  new: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: []
}

export function assertValidStatusTransition(
  current: ProductionStatus,
  next: ProductionStatus
): void {
  const allowed = VALID_STATUS_TRANSITIONS[current]
  if (!allowed.includes(next)) {
    throw new Error(`انتقال غير مسموح لحالة الأمر: ${current} → ${next}`)
  }
}

export function computeProfitAndMargin(
  sellingPriceInt: number,
  costInt: number
): { profitInt: number; profitMarginPctInt: number } {
  const profitInt = sellingPriceInt - costInt
  if (sellingPriceInt <= 0) {
    return { profitInt, profitMarginPctInt: 0 }
  }
  const marginPct = fromMoneyInt(profitInt)
    .div(fromMoneyInt(sellingPriceInt))
    .times(100)
    .times(MONEY_SCALE)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber()
  return { profitInt, profitMarginPctInt: marginPct }
}

export function createProductionOrderWithStrategy<Input>(
  sqlite: Database.Database,
  actorUserId: number,
  role: UserRole,
  params: {
    orderNumber: string
    customerId: number
    startDate: string
    dueDate: string
    qty: number
    strategy: CostingStrategy<Input>
    input: Input
    insertDetails: (productionOrderId: number) => void
  }
): ProductionOrderDto {
  const result = params.strategy.calculate(params.input)
  const nowIso = new Date().toISOString()

  const orderId = sqlite.transaction(() => {
    const info = sqlite
      .prepare(
        `INSERT INTO production_orders (
          order_number, customer_id, department, status, start_date, due_date, qty,
          estimated_cost_int, actual_cost_int, selling_price_int, profit_int, profit_margin_pct_int,
          created_at
        ) VALUES (?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.orderNumber,
        params.customerId,
        params.strategy.department,
        params.startDate,
        params.dueDate,
        params.qty,
        result.estimatedCostInt,
        result.estimatedCostInt,
        result.sellingPriceInt,
        result.profitInt,
        result.profitMarginPctInt,
        nowIso
      )

    const id = Number(info.lastInsertRowid)
    const insertLine = sqlite.prepare(
      `INSERT INTO order_cost_lines (production_order_id, category, description, estimated_int, actual_int)
       VALUES (?, ?, ?, ?, ?)`
    )
    for (const line of result.lines) {
      insertLine.run(id, line.category, line.description, line.estimatedInt, line.estimatedInt)
    }

    params.insertDetails(id)

    writeAuditLog(sqlite, {
      userId: actorUserId,
      action: 'CREATE_PRODUCTION_ORDER',
      tableName: 'production_orders',
      recordId: String(id),
      newValue: {
        orderNumber: params.orderNumber,
        department: params.strategy.department,
        qty: params.qty
      }
    })

    return id
  })()

  const orders = listProductionOrders(sqlite, role, params.strategy.department)
  const created = orders.find((o) => o.id === orderId)
  if (!created) throw new Error('تعذر استرجاع أمر الإنتاج بعد الحفظ')
  return created
}

export function listProductionOrders(
  sqlite: Database.Database,
  role: UserRole,
  department?: Department
): ProductionOrderDto[] {
  const showCost = canViewCostAndProfit(role)
  const deptFilter = department ? 'AND po.department = ?' : ''
  const params = department ? [department] : []

  const rows = sqlite
    .prepare(
      `SELECT po.id, po.order_number AS orderNumber, po.customer_id AS customerId,
              c.name AS customerName, po.department, po.status,
              po.start_date AS startDate, po.due_date AS dueDate, po.qty,
              po.estimated_cost_int AS estimatedCostInt, po.actual_cost_int AS actualCostInt,
              po.selling_price_int AS sellingPriceInt, po.profit_int AS profitInt,
              po.profit_margin_pct_int AS profitMarginPctInt,
              sod.garment_model AS garmentModel, sod.mode AS sewingMode
       FROM production_orders po
       INNER JOIN customers c ON c.id = po.customer_id
       LEFT JOIN sewing_order_details sod ON sod.production_order_id = po.id
       WHERE po.deleted_at IS NULL ${deptFilter}
       ORDER BY po.id DESC`
    )
    .all(...params) as Array<{
    id: number
    orderNumber: string
    customerId: number
    customerName: string
    department: Department
    status: ProductionStatus
    startDate: string
    dueDate: string
    qty: number
    estimatedCostInt: number
    actualCostInt: number
    sellingPriceInt: number
    profitInt: number
    profitMarginPctInt: number
    garmentModel: string | null
    sewingMode: SewingMode | null
  }>

  return rows.map((r) => ({
    id: r.id,
    orderNumber: r.orderNumber,
    customerId: r.customerId,
    customerName: r.customerName,
    department: r.department,
    status: r.status,
    startDate: r.startDate,
    dueDate: r.dueDate,
    qty: r.qty,
    estimatedCostInt: showCost ? r.estimatedCostInt : null,
    actualCostInt: showCost ? r.actualCostInt : null,
    sellingPriceInt: r.sellingPriceInt,
    profitInt: showCost ? r.profitInt : null,
    profitMarginPctInt: showCost ? r.profitMarginPctInt : null,
    garmentModel: r.garmentModel ?? undefined,
    sewingMode: r.sewingMode ?? undefined
  }))
}

export function transitionProductionOrderStatus(
  sqlite: Database.Database,
  actorUserId: number,
  role: UserRole,
  orderId: number,
  nextStatus: ProductionStatus
): ProductionOrderDto {
  const current = sqlite
    .prepare(`SELECT status, department FROM production_orders WHERE id = ? AND deleted_at IS NULL`)
    .get(orderId) as { status: ProductionStatus; department: Department } | undefined

  if (!current) {
    throw new Error('أمر الإنتاج غير موجود')
  }

  assertValidStatusTransition(current.status, nextStatus)

  sqlite.prepare(`UPDATE production_orders SET status = ? WHERE id = ?`).run(nextStatus, orderId)

  writeAuditLog(sqlite, {
    userId: actorUserId,
    action: 'TRANSITION_ORDER_STATUS',
    tableName: 'production_orders',
    recordId: String(orderId),
    oldValue: { status: current.status },
    newValue: { status: nextStatus }
  })

  const updated = listProductionOrders(sqlite, role).find((o) => o.id === orderId)
  if (!updated) throw new Error('تعذر استرجاع الأمر')
  return updated
}

export function redactCostLines(
  lines: Array<{ category: string; description: string; estimatedInt: number }>,
  role: UserRole
): CostLineDto[] {
  const showCost = canViewCostAndProfit(role)
  return lines.map((l) => ({
    category: l.category,
    description: l.description,
    estimatedInt: showCost ? l.estimatedInt : null,
    actualInt: showCost ? l.estimatedInt : null
  }))
}
