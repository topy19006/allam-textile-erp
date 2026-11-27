import { mkdtempSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { generateKeyPairSync, sign } from 'crypto'
import { openDatabase, ensureSchemaAndIndexes } from '@main/db/client'
import { seedDatabaseIfEmpty } from '@main/db/seed'
import { getDashboardData } from '@main/modules/dashboard/service'
import { generateReport } from '@main/modules/reports/service'
import { applyOfflineUpdate } from '@main/services/updater'
import {
  canonicalLicensePayload,
  getMachineFingerprint,
  verifyLicenseContent
} from '@main/services/license'

async function main() {
  const dir = mkdtempSync(join(tmpdir(), 'allam-smoke-'))
  const dbPath = join(dir, 'smoke.db')

  try {
    const { sqlite } = openDatabase(dbPath)
    ensureSchemaAndIndexes(sqlite)
    seedDatabaseIfEmpty(sqlite)

    const dash = getDashboardData(sqlite, 'admin', 6)
    const report = generateReport(sqlite, 'admin', {
      reportType: 'profit_by_order',
      from: '2020-01-01',
      to: '2030-12-31'
    })
    sqlite.close()

    const updateRes = await applyOfflineUpdate(dbPath, join(dir, 'backups'), {
      version: '1.0.1',
      migrations: [{ id: 'smoke_1', sql: `ALTER TABLE orders ADD COLUMN smoke_col TEXT;` }]
    })

    const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    })
    const fp = getMachineFingerprint()
    const payload = {
      customerName: 'Smoke Factory',
      machineFingerprint: fp,
      issuedAt: '2026-01-01',
      expiresAt: '2030-01-01',
      graceDays: 7,
      edition: 'standard'
    }
    const sig = sign(null, Buffer.from(canonicalLicensePayload(payload), 'utf8'), privateKey).toString('base64')
    const lic = verifyLicenseContent(JSON.stringify({ payload, signatureBase64: sig }), {
      machineFingerprint: fp,
      publicKeyPem: publicKey
    })

    console.log('SMOKE OK:', {
      openOrders: dash.kpis.openOrdersCount,
      reportRows: report.rows.length,
      updateApplied: updateRes.appliedMigrations,
      licenseStatus: lic.status
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

void main()
