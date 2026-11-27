import Decimal from 'decimal.js'
import type Database from 'better-sqlite3'
import { canViewCostAndProfit, type UserRole } from '@shared/constants'
import type { ItemDto, StockMovementDto } from '@shared/contracts'
import { fromMoneyInt, fromQtyInt, MONEY_SCALE, toMoneyInt, toQtyInt } from '@shared/money'
import { writeAuditLog } from '@main/services/audit'

/**
 * Pure weighted-average unit cost calculation using Decimal (ROUND_HALF_UP).
 */
export function computeWeightedAvgCostInt(
  currentQtyInt: number,
  currentAvgCostInt: number,
  inQtyInt: number,
  inUnitCostInt: number
): number {
  const totalQty = fromQtyInt(currentQtyInt).plus(fromQtyInt(inQtyInt))
  if (totalQty.lte(0)) return inUnitCostInt

  const currentVal = fromQtyInt(currentQtyInt).times(fromMoneyInt(currentAvgCostInt))
  const inVal = fromQtyInt(inQtyInt).times(fromMoneyInt(inUnitCostInt))
  return currentVal
    .plus(inVal)
    .div(totalQty)
    .times(MONEY_SCALE)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber()
}

export function listItems(sqlite: Database.Database, role: UserRole): ItemDto[] {
  const showCost = canViewCostAndProfit(role)
  const rows = sqlite
    .prepare(
      `SELECT id, sku, name, unit, current_qty_int AS currentQtyInt,
              min_qty_int AS minQtyInt, avg_cost_int AS avgCostInt, created_at AS createdAt
       FROM items
       WHERE deleted_at IS NULL
       ORDER BY id DESC`
    )
    .all() as Array<{
    id: number
    sku: string
    name: string
    unit: string
    currentQtyInt: number
    minQtyInt: number
    avgCostInt: number
    createdAt: string
  }>

  return rows.map((r) => ({
    id: r.id,
    sku: r.sku,
    name: r.name,
    unit: r.unit,
    currentQtyInt: r.currentQtyInt,
    minQtyInt: r.minQtyInt,
    avgCostInt: showCost ? r.avgCostInt : null,
    isLowStock: r.currentQtyInt <= r.minQtyInt,
    createdAt: r.createdAt
  }))
}

export function saveItem(
  sqlite: Database.Database,
  actorUserId: number,
  role: UserRole,
  input: { id?: number; sku: string; name: string; unit: string; minQty: number; avgCost?: number }
): ItemDto {
  const showCost = canViewCostAndProfit(role)
  const minQtyInt = toQtyInt(input.minQty)
  const nowIso = new Date().toISOString()

  if (input.id) {
    const existing = sqlite
      .prepare(
        `SELECT id, sku, name, unit, current_qty_int AS currentQtyInt, min_qty_int AS minQtyInt, avg_cost_int AS avgCostInt, created_at AS createdAt
         FROM items WHERE id = ? AND deleted_at IS NULL`
      )
      .get(input.id) as
      | {
          id: number
          sku: string
          name: string
          unit: string
          currentQtyInt: number
          minQtyInt: number
          avgCostInt: number
          createdAt: string
        }
      | undefined

    if (!existing) throw new Error('الصنف غير موجود')

    const nextCostInt =
      showCost && input.avgCost !== undefined ? toMoneyInt(input.avgCost) : existing.avgCostInt

    sqlite
      .prepare(`UPDATE items SET sku = ?, name = ?, unit = ?, min_qty_int = ?, avg_cost_int = ? WHERE id = ?`)
      .run(input.sku, input.name, input.unit, minQtyInt, nextCostInt, input.id)

    writeAuditLog(sqlite, {
      userId: actorUserId,
      action: 'UPDATE_ITEM',
      tableName: 'items',
      recordId: String(input.id),
      oldValue: existing,
      newValue: input
    })

    return {
      id: existing.id,
      sku: input.sku,
      name: input.name,
      unit: input.unit,
      currentQtyInt: existing.currentQtyInt,
      minQtyInt,
      avgCostInt: showCost ? nextCostInt : null,
      isLowStock: existing.currentQtyInt <= minQtyInt,
      createdAt: existing.createdAt
    }
  }

  const avgCostInt = showCost && input.avgCost !== undefined ? toMoneyInt(input.avgCost) : 0
  const info = sqlite
    .prepare(
      `INSERT INTO items (sku, name, unit, current_qty_int, min_qty_int, avg_cost_int, created_at)
       VALUES (?, ?, ?, 0, ?, ?, ?)`
    )
    .run(input.sku, input.name, input.unit, minQtyInt, avgCostInt, nowIso)

  const id = Number(info.lastInsertRowid)
  writeAuditLog(sqlite, {
    userId: actorUserId,
    action: 'CREATE_ITEM',
    tableName: 'items',
    recordId: String(id),
    newValue: input
  })

  return {
    id,
    sku: input.sku,
    name: input.name,
    unit: input.unit,
    currentQtyInt: 0,
    minQtyInt,
    avgCostInt: showCost ? avgCostInt : null,
    isLowStock: 0 <= minQtyInt,
    createdAt: nowIso
  }
}

export function softDeleteItem(sqlite: Database.Database, actorUserId: number, id: number): void {
  const nowIso = new Date().toISOString()
  sqlite.prepare(`UPDATE items SET deleted_at = ? WHERE id = ?`).run(nowIso, id)
  writeAuditLog(sqlite, {
    userId: actorUserId,
    action: 'SOFT_DELETE_ITEM',
    tableName: 'items',
    recordId: String(id),
    newValue: { deletedAt: nowIso }
  })
}

export function listStockMovements(
  sqlite: Database.Database,
  role: UserRole,
  itemId?: number
): StockMovementDto[] {
  const showCost = canViewCostAndProfit(role)
  const filter = itemId ? 'WHERE sm.item_id = ?' : ''
  const params = itemId ? [itemId] : []

  const rows = sqlite
    .prepare(
      `SELECT sm.id, sm.item_id AS itemId, i.name AS itemName, i.sku,
              sm.movement_type AS movementType, sm.qty_int AS qtyInt,
              sm.unit_cost_int AS unitCostInt, sm.created_at AS createdAt
       FROM stock_movements sm
       INNER JOIN items i ON i.id = sm.item_id
       ${filter}
       ORDER BY sm.id DESC
       LIMIT 200`
    )
    .all(...params) as Array<{
    id: number
    itemId: number
    itemName: string
    sku: string
    movementType: 'in' | 'out' | 'adjustment'
    qtyInt: number
    unitCostInt: number
    createdAt: string
  }>

  return rows.map((r) => ({
    ...r,
    unitCostInt: showCost ? r.unitCostInt : null
  }))
}

/**
 * Records a stock movement + updates item balance/weighted avg cost + audit_log in ONE DB transaction.
 */
export function recordStockMovement(
  sqlite: Database.Database,
  actorUserId: number,
  role: UserRole,
  input: { itemId: number; movementType: 'in' | 'out' | 'adjustment'; qty: number; unitCost: number }
): StockMovementDto {
  const showCost = canViewCostAndProfit(role)
  const qtyInt = toQtyInt(input.qty)
  const inputCostInt = toMoneyInt(input.unitCost)
  const nowIso = new Date().toISOString()

  const tx = sqlite.transaction(() => {
    const item = sqlite
      .prepare(
        `SELECT id, sku, name, current_qty_int AS currentQtyInt, avg_cost_int AS avgCostInt
         FROM items WHERE id = ? AND deleted_at IS NULL`
      )
      .get(input.itemId) as
      | { id: number; sku: string; name: string; currentQtyInt: number; avgCostInt: number }
      | undefined

    if (!item) {
      throw new Error('الصنف غير موجود')
    }

    let nextQtyInt = item.currentQtyInt
    let nextAvgCostInt = item.avgCostInt
    const movementUnitCostInt = input.movementType === 'in' ? inputCostInt : item.avgCostInt

    if (input.movementType === 'in') {
      nextAvgCostInt = computeWeightedAvgCostInt(
        item.currentQtyInt,
        item.avgCostInt,
        qtyInt,
        inputCostInt
      )
      nextQtyInt = item.currentQtyInt + qtyInt
    } else if (input.movementType === 'out') {
      if (item.currentQtyInt < qtyInt) {
        throw new Error('الرصيد الحالي لا يكفي لإتمام عملية الصرف (ممنوع الرصيد السالب)')
      }
      nextQtyInt = item.currentQtyInt - qtyInt
    } else {
      // adjustment sets the new absolute quantity
      nextQtyInt = qtyInt
    }

    sqlite
      .prepare(`UPDATE items SET current_qty_int = ?, avg_cost_int = ? WHERE id = ?`)
      .run(nextQtyInt, nextAvgCostInt, item.id)

    const moveInfo = sqlite
      .prepare(
        `INSERT INTO stock_movements (item_id, order_id, movement_type, qty_int, unit_cost_int, created_at)
         VALUES (?, NULL, ?, ?, ?, ?)`
      )
      .run(item.id, input.movementType, qtyInt, movementUnitCostInt, nowIso)

    const moveId = Number(moveInfo.lastInsertRowid)
    writeAuditLog(sqlite, {
      userId: actorUserId,
      action: 'STOCK_MOVEMENT',
      tableName: 'stock_movements',
      recordId: String(moveId),
      oldValue: { currentQtyInt: item.currentQtyInt, avgCostInt: item.avgCostInt },
      newValue: { movementType: input.movementType, qtyInt, nextQtyInt, nextAvgCostInt }
    })

    return {
      id: moveId,
      itemId: item.id,
      itemName: item.name,
      sku: item.sku,
      movementType: input.movementType,
      qtyInt,
      unitCostInt: showCost ? movementUnitCostInt : null,
      createdAt: nowIso
    }
  })

  return tx()
}
