import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { generateKeyPairSync, sign } from 'crypto'
import { mkdtempSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { openDatabase, ensureSchemaAndIndexes } from '@main/db/client'
import { seedDatabaseIfEmpty } from '@main/db/seed'
import { getDashboardData } from '@main/modules/dashboard/service'
import { generateReport } from '@main/modules/reports/service'
import { exportReportToExcel } from '@main/services/export'
import { applyOfflineUpdate } from '@main/services/updater'
import {
  canonicalLicensePayload,
  verifyLicenseContent,
  type LicensePayload
} from '@main/services/license'
import { formatMoney, multiplyQtyByMoney, toMoneyInt, toQtyInt } from '@shared/money'

describe('money helpers', () => {
  it('scales and rounds HALF_UP without JS float drift', () => {
    expect(toMoneyInt('12.34565')).toBe(123457)
    expect(formatMoney(multiplyQtyByMoney(toQtyInt('2.5'), toMoneyInt('100.10')))).toBe('250.25')
  })
})

describe('Phase 7 DB, Dashboard, Reports, Performance, Updater, Licensing', () => {
  let tempDir: string
  let dbPath: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'allam-erp-test-'))
    dbPath = join(tempDir, 'test.db')
    const { sqlite } = openDatabase(dbPath)
    ensureSchemaAndIndexes(sqlite)
    seedDatabaseIfEmpty(sqlite)
    sqlite.close()
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('returns dashboard KPIs and enforces role-based profit redaction', () => {
    const { sqlite } = openDatabase(dbPath)
    const adminDash = getDashboardData(sqlite, 'admin', 6)
    expect(adminDash.kpis.openOrdersCount).toBeGreaterThan(0)
    expect(adminDash.kpis.lowStockCount).toBeGreaterThan(0)
    expect(adminDash.latestOrders[0]?.profitInt).not.toBeNull()

    const operatorDash = getDashboardData(sqlite, 'operator', 6)
    expect(operatorDash.latestOrders[0]?.profitInt).toBeNull()
    sqlite.close()
  })

  it('generates all 7 reports and exports Excel', async () => {
    const { sqlite } = openDatabase(dbPath)
    const from = '2020-01-01'
    const to = '2030-12-31'

    const profitOrder = generateReport(sqlite, 'admin', {
      reportType: 'profit_by_order',
      from,
      to
    })
    expect(profitOrder.rows.length).toBeGreaterThan(0)
    expect(profitOrder.redactedCostFields).toBe(false)

    const storekeeperProfit = generateReport(sqlite, 'storekeeper', {
      reportType: 'profit_by_order',
      from,
      to
    })
    expect(storekeeperProfit.redactedCostFields).toBe(true)
    expect(storekeeperProfit.rows[0]?.costInt).toBeNull()
    expect(storekeeperProfit.rows[0]?.profitInt).toBeNull()

    for (const reportType of [
      'profit_by_department',
      'material_consumption',
      'inventory_valuation',
      'receivables',
      'productivity',
      'piecework'
    ] as const) {
      const res = generateReport(sqlite, 'admin', { reportType, from, to })
      expect(res.rows.length).toBeGreaterThan(0)
    }

    const xlsxPath = join(tempDir, 'report.xlsx')
    await exportReportToExcel(profitOrder, xlsxPath, 'تقرير الأرباح')
    sqlite.close()
  })

  it('handles 50,000 stock_movements quickly with indexes', () => {
    const { sqlite } = openDatabase(dbPath)
    const insert = sqlite.prepare(
      `INSERT INTO stock_movements (item_id, order_id, movement_type, qty_int, unit_cost_int, created_at)
       VALUES (1, 1, 'out', 1500, 2450000, '2026-11-15')`
    )
    const seed50k = sqlite.transaction(() => {
      for (let i = 0; i < 50000; i++) {
        insert.run()
      }
    })
    seed50k()

    const t0 = performance.now()
    const report = generateReport(sqlite, 'admin', {
      reportType: 'material_consumption',
      from: '2026-01-01',
      to: '2026-12-31'
    })
    const dash = getDashboardData(sqlite, 'admin', 6)
    const elapsedMs = performance.now() - t0

    expect(report.rows.length).toBeGreaterThan(0)
    expect(dash.kpis.openOrdersCount).toBeGreaterThan(0)
    expect(elapsedMs).toBeLessThan(1000)
    sqlite.close()
  })

  it('applies offline update and rolls back DB on migration failure', async () => {
    const backupDir = join(tempDir, 'backups')

    const okResult = await applyOfflineUpdate(dbPath, backupDir, {
      version: '1.0.1',
      migrations: [
        {
          id: '001_add_notes',
          sql: `ALTER TABLE orders ADD COLUMN notes TEXT DEFAULT '';`
        }
      ]
    })
    expect(okResult.success).toBe(true)
    expect(okResult.appliedMigrations).toBe(1)

    const failResult = await applyOfflineUpdate(dbPath, backupDir, {
      version: '1.0.2',
      migrations: [
        {
          id: '002_bad_sql',
          sql: `INSERT INTO app_settings (key, value) VALUES ('test_key', '1');
                THIS IS INVALID SQL SYNTAX;`
        }
      ]
    })
    expect(failResult.success).toBe(false)
    expect(failResult.rolledBack).toBe(true)

    const { sqlite } = openDatabase(dbPath)
    const row = sqlite
      .prepare(`SELECT value FROM app_settings WHERE key = 'test_key'`)
      .get() as { value: string } | undefined
    expect(row).toBeUndefined()
    sqlite.close()
  })

  it('verifies Ed25519 machine-bound license, grace period, and rejects tampering', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    })

    const fp = 'ALLAM-1111-2222-3333-4444'
    const payload: LicensePayload = {
      customerName: 'مصنع النيل',
      machineFingerprint: fp,
      issuedAt: '2026-01-01',
      expiresAt: '2026-12-01',
      graceDays: 7,
      edition: 'standard'
    }
    const sig = sign(null, Buffer.from(canonicalLicensePayload(payload), 'utf8'), privateKey).toString(
      'base64'
    )
    const raw = JSON.stringify({ payload, signatureBase64: sig })

    const valid = verifyLicenseContent(raw, {
      machineFingerprint: fp,
      publicKeyPem: publicKey,
      now: new Date('2026-11-15T12:00:00Z')
    })
    expect(valid.status).toBe('valid')
    expect(valid.allowed).toBe(true)

    const grace = verifyLicenseContent(raw, {
      machineFingerprint: fp,
      publicKeyPem: publicKey,
      now: new Date('2026-12-04T12:00:00Z')
    })
    expect(grace.status).toBe('grace_period')
    expect(grace.allowed).toBe(true)

    const expired = verifyLicenseContent(raw, {
      machineFingerprint: fp,
      publicKeyPem: publicKey,
      now: new Date('2026-12-15T12:00:00Z')
    })
    expect(expired.status).toBe('expired')
    expect(expired.allowed).toBe(false)

    const mismatch = verifyLicenseContent(raw, {
      machineFingerprint: 'ALLAM-9999-9999-9999-9999',
      publicKeyPem: publicKey,
      now: new Date('2026-11-15T12:00:00Z')
    })
    expect(mismatch.status).toBe('hardware_mismatch')
    expect(mismatch.allowed).toBe(false)

    const tampered = verifyLicenseContent(raw.replace('مصنع النيل', 'مصنع آخر'), {
      machineFingerprint: fp,
      publicKeyPem: publicKey
    })
    expect(tampered.status).toBe('invalid_signature')
    expect(tampered.allowed).toBe(false)
  })
})
