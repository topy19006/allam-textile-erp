import Database from 'better-sqlite3'
import { copyFileSync, existsSync, mkdirSync, statSync, unlinkSync } from 'fs'
import { join } from 'path'
import type { BackupLogDto } from '@shared/contracts'

export type BackupTrigger = 'manual' | 'daily' | 'shutdown' | 'pre_migration' | 'pre_restore'

const MAX_BACKUPS_TO_KEEP = 30

export function getBackupDirectory(sqlite: Database.Database, defaultBackupDir: string): string {
  const row = sqlite
    .prepare(`SELECT value FROM app_settings WHERE key = 'backup_folder'`)
    .get() as { value: string } | undefined
  const configured = row?.value?.trim()
  return configured && configured.length > 0 ? configured : defaultBackupDir
}

export function verifySqliteIntegrity(filePath: string): boolean {
  const checkDb = new Database(filePath, { readonly: true })
  try {
    const row = checkDb.prepare('PRAGMA integrity_check').get() as { integrity_check: string }
    return row?.integrity_check === 'ok'
  } catch {
    return false
  } finally {
    checkDb.close()
  }
}

export async function createDatabaseBackup(
  sqlite: Database.Database,
  backupDir: string,
  triggerType: BackupTrigger
): Promise<BackupLogDto> {
  mkdirSync(backupDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filePath = join(backupDir, `allam-backup-${triggerType}-${stamp}.db`)

  await sqlite.backup(filePath)
  const integrityOk = verifySqliteIntegrity(filePath)
  const sizeBytes = existsSync(filePath) ? statSync(filePath).size : 0
  const createdAt = new Date().toISOString()

  const info = sqlite
    .prepare(
      `INSERT INTO backup_log (file_path, trigger_type, integrity_ok, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(filePath, triggerType, integrityOk ? 1 : 0, sizeBytes, createdAt)

  pruneOldBackups(sqlite, MAX_BACKUPS_TO_KEEP)

  return {
    id: Number(info.lastInsertRowid),
    filePath,
    triggerType,
    integrityOk,
    sizeBytes,
    createdAt
  }
}

export function pruneOldBackups(sqlite: Database.Database, keepCount = MAX_BACKUPS_TO_KEEP): void {
  const oldRows = sqlite
    .prepare(
      `SELECT id, file_path AS filePath FROM backup_log
       ORDER BY id DESC
       LIMIT -1 OFFSET ?`
    )
    .all(keepCount) as Array<{ id: number; filePath: string }>

  for (const row of oldRows) {
    try {
      if (existsSync(row.filePath)) {
        unlinkSync(row.filePath)
      }
    } catch {
      // Ignore file removal error if external drive/USB is disconnected
    }
    sqlite.prepare(`DELETE FROM backup_log WHERE id = ?`).run(row.id)
  }
}

export function listBackups(sqlite: Database.Database): BackupLogDto[] {
  const rows = sqlite
    .prepare(
      `SELECT id, file_path AS filePath, trigger_type AS triggerType,
              integrity_ok AS integrityOk, size_bytes AS sizeBytes, created_at AS createdAt
       FROM backup_log
       ORDER BY id DESC
       LIMIT 30`
    )
    .all() as Array<{
    id: number
    filePath: string
    triggerType: string
    integrityOk: number
    sizeBytes: number
    createdAt: string
  }>

  return rows.map((r) => ({
    ...r,
    integrityOk: Boolean(r.integrityOk)
  }))
}

export function getLastBackupTimestamp(sqlite: Database.Database): string | null {
  const row = sqlite
    .prepare(`SELECT created_at AS createdAt FROM backup_log ORDER BY id DESC LIMIT 1`)
    .get() as { createdAt: string } | undefined
  return row?.createdAt ?? null
}

/**
 * Restores a verified backup file after taking a safety backup of the current database.
 */
export async function restoreDatabaseBackup(
  sqlite: Database.Database,
  dbPath: string,
  backupDir: string,
  backupId: number
): Promise<{ safetyBackupPath: string; restoredFrom: string }> {
  const target = sqlite
    .prepare(`SELECT file_path AS filePath FROM backup_log WHERE id = ?`)
    .get(backupId) as { filePath: string } | undefined

  if (!target || !existsSync(target.filePath)) {
    throw new Error('ملف النسخة الاحتياطية غير موجود')
  }

  if (!verifySqliteIntegrity(target.filePath)) {
    throw new Error('فشل فحص سلامة ملف النسخة الاحتياطية (integrity_check)')
  }

  const safety = await createDatabaseBackup(sqlite, backupDir, 'pre_restore')
  sqlite.pragma('wal_checkpoint(TRUNCATE)')
  sqlite.close()

  copyFileSync(target.filePath, dbPath)
  // Remove stale WAL/SHM files if present
  for (const suffix of ['-wal', '-shm']) {
    if (existsSync(`${dbPath}${suffix}`)) {
      unlinkSync(`${dbPath}${suffix}`)
    }
  }

  return { safetyBackupPath: safety.filePath, restoredFrom: target.filePath }
}

export function shouldRunDailyBackup(sqlite: Database.Database): boolean {
  const today = new Date().toISOString().slice(0, 10)
  const row = sqlite
    .prepare(
      `SELECT 1 FROM backup_log
       WHERE trigger_type = 'daily' AND substr(created_at, 1, 10) = ?
       LIMIT 1`
    )
    .get(today)
  return !row
}
