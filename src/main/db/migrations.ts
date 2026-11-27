import type Database from 'better-sqlite3'
import { createDatabaseBackup } from '@main/services/backup'

export interface StartupMigration {
  id: string
  sql: string
}

export const STARTUP_MIGRATIONS: StartupMigration[] = [
  {
    id: '001_phase1_foundation',
    sql: `SELECT 1;`
  }
]

/**
 * Applies pending startup migrations AFTER taking a verified pre_migration backup.
 */
export async function runStartupMigrations(
  sqlite: Database.Database,
  backupDir: string,
  migrations: StartupMigration[] = STARTUP_MIGRATIONS
): Promise<number> {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS _app_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `)

  const pending = migrations.filter((m) => {
    const row = sqlite.prepare(`SELECT 1 FROM _app_migrations WHERE id = ?`).get(m.id)
    return !row
  })

  if (pending.length === 0) return 0

  await createDatabaseBackup(sqlite, backupDir, 'pre_migration')

  const tx = sqlite.transaction(() => {
    for (const m of pending) {
      sqlite.exec(m.sql)
      sqlite
        .prepare(`INSERT INTO _app_migrations (id, applied_at) VALUES (?, ?)`)
        .run(m.id, new Date().toISOString())
    }
  })

  tx()
  return pending.length
}
