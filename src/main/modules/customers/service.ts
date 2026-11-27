import type Database from 'better-sqlite3'
import type { PartyDto, PartyType } from '@shared/contracts'
import { writeAuditLog } from '@main/services/audit'

const PARTY_TABLES: Record<PartyType, string> = {
  customer: 'customers',
  supplier: 'suppliers'
}

export function listParties(sqlite: Database.Database, partyType: PartyType): PartyDto[] {
  const table = PARTY_TABLES[partyType]
  const rows = sqlite
    .prepare(
      `SELECT id, code, name, phone, balance_int AS balanceInt, created_at AS createdAt
       FROM ${table}
       WHERE deleted_at IS NULL
       ORDER BY id DESC`
    )
    .all() as Array<{
    id: number
    code: string
    name: string
    phone: string
    balanceInt: number
    createdAt: string
  }>

  return rows.map((r) => ({ ...r, partyType }))
}

export function saveParty(
  sqlite: Database.Database,
  actorUserId: number,
  input: { id?: number; partyType: PartyType; code: string; name: string; phone: string }
): PartyDto {
  const table = PARTY_TABLES[input.partyType]
  const nowIso = new Date().toISOString()

  if (input.id) {
    const existing = sqlite
      .prepare(`SELECT id, code, name, phone, balance_int AS balanceInt, created_at AS createdAt FROM ${table} WHERE id = ? AND deleted_at IS NULL`)
      .get(input.id) as
      | { id: number; code: string; name: string; phone: string; balanceInt: number; createdAt: string }
      | undefined

    if (!existing) throw new Error('السجل غير موجود')

    sqlite
      .prepare(`UPDATE ${table} SET code = ?, name = ?, phone = ? WHERE id = ?`)
      .run(input.code, input.name, input.phone, input.id)

    writeAuditLog(sqlite, {
      userId: actorUserId,
      action: 'UPDATE_PARTY',
      tableName: table,
      recordId: String(input.id),
      oldValue: existing,
      newValue: input
    })

    return {
      ...existing,
      partyType: input.partyType,
      code: input.code,
      name: input.name,
      phone: input.phone
    }
  }

  const info = sqlite
    .prepare(
      `INSERT INTO ${table} (code, name, phone, balance_int, created_at)
       VALUES (?, ?, ?, 0, ?)`
    )
    .run(input.code, input.name, input.phone, nowIso)

  const id = Number(info.lastInsertRowid)
  writeAuditLog(sqlite, {
    userId: actorUserId,
    action: 'CREATE_PARTY',
    tableName: table,
    recordId: String(id),
    newValue: input
  })

  return {
    id,
    partyType: input.partyType,
    code: input.code,
    name: input.name,
    phone: input.phone,
    balanceInt: 0,
    createdAt: nowIso
  }
}

export function softDeleteParty(
  sqlite: Database.Database,
  actorUserId: number,
  partyType: PartyType,
  id: number
): void {
  const table = PARTY_TABLES[partyType]
  const nowIso = new Date().toISOString()
  sqlite.prepare(`UPDATE ${table} SET deleted_at = ? WHERE id = ?`).run(nowIso, id)
  writeAuditLog(sqlite, {
    userId: actorUserId,
    action: 'SOFT_DELETE_PARTY',
    tableName: table,
    recordId: String(id),
    newValue: { deletedAt: nowIso }
  })
}
