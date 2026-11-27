import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { openDatabase, ensureSchemaAndIndexes } from '@main/db/client'
import { seedDatabaseIfEmpty } from '@main/db/seed'
import {
  listProductionOrders,
  transitionProductionOrderStatus
} from '@main/modules/production/core'
import { createSewingOrder, SewingCostingStrategy } from '@main/modules/sewing/strategy'
import { formatMoney } from '@shared/money'

describe('Phase 3: Shared Production Core & Sewing', () => {
  let tempDir: string
  let dbPath: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'allam-phase3-'))
    dbPath = join(tempDir, 'allam.db')
    const { sqlite } = openDatabase(dbPath)
    ensureSchemaAndIndexes(sqlite)
    seedDatabaseIfEmpty(sqlite)
    sqlite.close()
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('calculates sewing own and CMT costing accurately with Decimal', () => {
    const ownStrategy = new SewingCostingStrategy('own')
    const own = ownStrategy.calculate({
      mode: 'own',
      qty: 100,
      fabricMetersPerPiece: 1.5,
      fabricCostPerMeter: 100,
      wastePct: 10, // 1.5 * 100 * 1.1 * 100 = 16500
      accessoriesPerPiece: 10, // 1000
      sewingLaborPerPiece: 25, // 2500
      overheadPerPiece: 5, // 500 -> total cost = 20500
      sellingPricePerPiece: 300 // 30000 -> profit = 9500
    })
    expect(formatMoney(own.estimatedCostInt)).toBe('20500.00')
    expect(formatMoney(own.sellingPriceInt)).toBe('30000.00')
    expect(formatMoney(own.profitInt)).toBe('9500.00')
    expect(own.lines).toHaveLength(4)

    const cmtStrategy = new SewingCostingStrategy('cmt')
    const cmt = cmtStrategy.calculate({
      mode: 'cmt',
      qty: 100,
      fabricMetersPerPiece: 1.5,
      fabricCostPerMeter: 100,
      wastePct: 10,
      accessoriesPerPiece: 5, // 500
      sewingLaborPerPiece: 25, // 2500
      overheadPerPiece: 5, // 500 -> total cost = 3500 (fabric excluded)
      sellingPricePerPiece: 50 // 5000 -> profit = 1500
    })
    expect(formatMoney(cmt.estimatedCostInt)).toBe('3500.00')
    expect(formatMoney(cmt.profitInt)).toBe('1500.00')
    expect(cmt.lines).toHaveLength(3)
  })

  it('persists sewing order via shared core, enforces state machine, and redacts cost for operator', () => {
    const { sqlite } = openDatabase(dbPath)

    const created = createSewingOrder(sqlite, 1, 'admin', {
      orderNumber: 'SEW-TEST-01',
      customerId: 1,
      garmentModel: 'هودي شتوي',
      startDate: '2026-11-27',
      dueDate: '2026-12-05',
      costing: {
        mode: 'own',
        qty: 200,
        fabricMetersPerPiece: 1.8,
        fabricCostPerMeter: 120,
        wastePct: 5,
        accessoriesPerPiece: 15,
        sewingLaborPerPiece: 30,
        overheadPerPiece: 10,
        sellingPricePerPiece: 350
      }
    })

    expect(created.status).toBe('new')
    expect(created.department).toBe('sewing_own')
    expect(created.profitInt).not.toBeNull()

    // Invalid jump: new -> delivered must throw
    expect(() =>
      transitionProductionOrderStatus(sqlite, 1, 'admin', created.id, 'delivered')
    ).toThrow(/انتقال غير مسموح/)

    // Valid transitions: new -> in_progress -> completed -> delivered
    const inProg = transitionProductionOrderStatus(sqlite, 1, 'admin', created.id, 'in_progress')
    expect(inProg.status).toBe('in_progress')
    const comp = transitionProductionOrderStatus(sqlite, 1, 'admin', created.id, 'completed')
    expect(comp.status).toBe('completed')
    const deliv = transitionProductionOrderStatus(sqlite, 1, 'admin', created.id, 'delivered')
    expect(deliv.status).toBe('delivered')

    // Operator cannot see cost or profit
    const opOrders = listProductionOrders(sqlite, 'operator')
    const opOrder = opOrders.find((o) => o.id === created.id)!
    expect(opOrder.estimatedCostInt).toBeNull()
    expect(opOrder.profitInt).toBeNull()
    expect(opOrder.profitMarginPctInt).toBeNull()

    sqlite.close()
  })
})
