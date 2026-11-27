import Database from 'better-sqlite3'
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'fs'
import { dirname, join } from 'path'
import type { UpdateResult } from '@shared/contracts'

export interface OfflineMigrationStep {
  id: string
  sql: string
}

export interface OfflineUpdatePackage {
  version: string
  migrations: OfflineMigrationStep[]
}

/**
 * Applies an offline update package safely:
 * 1. Creates a consistent SQLite backup before touching the database.
 * 2. Runs pending migrations inside a single transaction.
 * 3. On any failure, closes DB, restores the backup file over the DB, and reopens.
 */
export async function applyOfflineUpdate(
  dbPath: string,
  backupDir: string,
  pkg: OfflineUpdatePackage
): Promise<UpdateResult> {
  mkdirSync(backupDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = join(backupDir, `pre-update-${pkg.version}-${stamp}.db`)

  const sqlite = new Database(dbPath)
  await sqlite.backup(backupPath)

  let applied = 0
  try {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS _app_migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `)

    const runTx = sqlite.transaction(() => {
      for (const m of pkg.migrations) {
        const exists = sqlite
          .prepare('SELECT 1 FROM _app_migrations WHERE id = ?')
          .get(m.id)
        if (exists) continue

        sqlite.exec(m.sql)
        sqlite
          .prepare('INSERT INTO _app_migrations (id, applied_at) VALUES (?, ?)')
          .run(m.id, new Date().toISOString())
        applied++
      }
    })

    runTx()
    sqlite.close()

    return {
      success: true,
      backupPath,
      appliedMigrations: applied,
      rolledBack: false
    }
  } catch (err) {
    try {
      sqlite.close()
    } catch {
      // ignore close error during rollback
    }

    if (existsSync(backupPath)) {
      mkdirSync(dirname(dbPath), { recursive: true })
      copyFileSync(backupPath, dbPath)
    }

    return {
      success: false,
      backupPath,
      appliedMigrations: 0,
      rolledBack: true,
      error: err instanceof Error ? err.message : String(err)
    }
  }
}

export function loadUpdatePackageFromFile(packagePath: string): OfflineUpdatePackage {
  const raw = readFileSync(packagePath, 'utf8')
  return JSON.parse(raw) as OfflineUpdatePackage
}
