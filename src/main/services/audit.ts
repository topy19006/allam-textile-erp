import type Database from 'better-sqlite3'

export interface AuditEntryInput {
  userId: number | null
  action: string
  tableName: string
  recordId: string
  oldValue?: unknown
  newValue?: unknown
}

export function writeAuditLog(sqlite: Database.Database, entry: AuditEntryInput): void {
  sqlite
    .prepare(
      `INSERT INTO audit_log (user_id, action, table_name, record_id, old_json, new_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.userId,
      entry.action,
      entry.tableName,
      entry.recordId,
      entry.oldValue !== undefined ? JSON.stringify(entry.oldValue) : null,
      entry.newValue !== undefined ? JSON.stringify(entry.newValue) : null,
      new Date().toISOString()
    )
}
