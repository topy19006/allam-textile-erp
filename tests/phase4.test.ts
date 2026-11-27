import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { openDatabase, ensureSchemaAndIndexes } from '@main/db/client'
import { seedDatabaseIfEmpty } from '@main/db/seed'
import { listProductionOrders } from '@main/modules/production/core'
import {
  createSilkScreenOrder,
  SilkScreenCostingStrategy
} from '@main/modules/silkscreen/strategy'
import { createDtfOrder, DtfCostingStrategy } from '@main/modules/dtf/strategy'
import { formatMoney } from '@shared/money'

describe('Phase 4: Silk Screen & DTF Strategies via Shared Production Core', () => {
  let tempDir: string
  let dbPath: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'allam-phase4-'))
    dbPath = join(tempDir, 'allam.db')
    const { sqlite } = openDatabase(dbPath)
    ensureSchemaAndIndexes(sqlite)
    seedDatabaseIfEmpty(sqlite)
    sqlite.close()
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('calculates Silk Screen and DTF costing accurately with Decimal', () => {
    const silk = new SilkScreenCostingStrategy().calculate({
      qty: 100,
      colorCount: 2,
      frameSizeFactor: 1,
      inkPricePerKg: 300,
      inkGramsPerPiecePerColor: 5, // 100 * 2 * 5 / 1000 = 1 kg * 300 = 300
      screenSetupPrice: 150, // 2 * 150 = 300
      chemCostPerPiece: 1, // 100
      wastePct: 0,
      laborPerPiece: 3, // 300
      overheadPerPiece: 1, // 100 -> total cost = 1100
      sellingPricePerPiece: 20 // 2000 -> profit = 900
    })
    expect(formatMoney(silk.estimatedCostInt)).toBe('1100.00')
    expect(formatMoney(silk.profitInt)).toBe('900.00')
    expect(silk.lines).toHaveLength(4)

    const dtf = new DtfCostingStrategy().calculate({
      qty: 200,
      rollWidthCm: 60,
      linearMeters: 10,
      filmPricePerMeter: 30, // 300
      powderCostPerMeter: 10, // 100
      inkCostPerMeter: 40, // 400
      wastePct: 10, // (300+100+400)*1.1 = 880
      pressingAndLaborTotal: 220, // total cost = 1100
      sellingPriceTotal: 2100 // profit = 1000
    })
    expect(formatMoney(dtf.estimatedCostInt)).toBe('1100.00')
    expect(formatMoney(dtf.profitInt)).toBe('1000.00')
    expect(dtf.lines).toHaveLength(4)
  })

  it('persists Silk Screen and DTF orders via Shared Production Core and enforces RBAC', () => {
    const { sqlite } = openDatabase(dbPath)

    const silkOrder = createSilkScreenOrder(sqlite, 1, 'admin', {
      orderNumber: 'SLK-TEST-01',
      customerId: 1,
      designName: 'شعار ظهر',
      startDate: '2026-11-27',
      dueDate: '2026-12-01',
      costing: {
        qty: 500,
        colorCount: 4,
        frameSizeFactor: 1.45,
        inkPricePerKg: 320,
        inkGramsPerPiecePerColor: 2.2,
        screenSetupPrice: 150,
        chemCostPerPiece: 0.7,
        wastePct: 3.5,
        laborPerPiece: 3.5,
        overheadPerPiece: 1.5,
        sellingPricePerPiece: 18
      }
    })
    expect(silkOrder.department).toBe('silk_screen')

    const dtfOrder = createDtfOrder(sqlite, 1, 'admin', {
      orderNumber: 'DTF-TEST-01',
      customerId: 2,
      jobName: 'رول تيشيرتات',
      startDate: '2026-11-27',
      dueDate: '2026-11-30',
      costing: {
        qty: 400,
        rollWidthCm: 60,
        linearMeters: 15,
        filmPricePerMeter: 32,
        powderCostPerMeter: 14,
        inkCostPerMeter: 45,
        wastePct: 4,
        pressingAndLaborTotal: 350,
        sellingPriceTotal: 3200
      }
    })
    expect(dtfOrder.department).toBe('dtf')

    const opOrders = listProductionOrders(sqlite, 'operator')
    expect(opOrders.find((o) => o.id === dtfOrder.id)?.profitInt).toBeNull()

    sqlite.close()
  })
})
