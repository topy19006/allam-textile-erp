import { scryptSync, timingSafeEqual } from 'crypto'
import type Database from 'better-sqlite3'
import type { UserRole } from '@shared/constants'
import type { AppSessionInfo, UserDto } from '@shared/contracts'
import { hashPassword } from '@main/db/seed'
import { writeAuditLog } from '@main/services/audit'

const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_MINUTES = 5

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':')
  if (!salt || !expectedHex) return false
  const derived = scryptSync(password, salt, 64)
  const expected = Buffer.from(expectedHex, 'hex')
  if (derived.length !== expected.length) return false
  return timingSafeEqual(derived, expected)
}

export function requireRole(
  session: AppSessionInfo | null,
  allowedRoles?: readonly UserRole[]
): AppSessionInfo {
  if (!session) {
    throw new Error('Unauthorized: يجب تسجيل الدخول أولاً')
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    throw new Error('Forbidden: ليس لديك صلاحية لتنفيذ هذا الإجراء')
  }
  return session
}

interface UserRow {
  id: number
  username: string
  fullName: string
  role: UserRole
  passwordHash: string
  mustChangePassword: number
  failedAttempts: number
  lockedUntil: string | null
  createdAt: string
}

export function authenticateUser(
  sqlite: Database.Database,
  username: string,
  password: string,
  now = new Date()
): Omit<AppSessionInfo, 'appVersion' | 'dbPath' | 'lastBackupAt'> {
  const user = sqlite
    .prepare(
      `SELECT id, username, full_name AS fullName, role, password_hash AS passwordHash,
              must_change_password AS mustChangePassword, failed_attempts AS failedAttempts,
              locked_until AS lockedUntil, created_at AS createdAt
       FROM users
       WHERE username = ? AND deleted_at IS NULL`
    )
    .get(username) as UserRow | undefined

  if (!user) {
    throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة')
  }

  if (user.lockedUntil) {
    const lockTime = new Date(user.lockedUntil)
    if (now < lockTime) {
      const minsLeft = Math.max(1, Math.ceil((lockTime.getTime() - now.getTime()) / 60000))
      throw new Error(`الحساب مقفل مؤقتاً بعد 5 محاولات فاشلة. حاول بعد ${minsLeft} دقيقة`)
    }
  }

  if (!verifyPassword(password, user.passwordHash)) {
    const nextAttempts = user.failedAttempts + 1
    if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
      const lockUntil = new Date(now.getTime() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
      sqlite
        .prepare(`UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?`)
        .run(nextAttempts, lockUntil, user.id)
      writeAuditLog(sqlite, {
        userId: user.id,
        action: 'LOGIN_LOCKED',
        tableName: 'users',
        recordId: String(user.id),
        newValue: { failedAttempts: nextAttempts, lockedUntil: lockUntil }
      })
      throw new Error(`تم قفل الحساب لمدة ${LOCKOUT_MINUTES} دقائق بعد 5 محاولات دخول فاشلة`)
    }

    sqlite
      .prepare(`UPDATE users SET failed_attempts = ? WHERE id = ?`)
      .run(nextAttempts, user.id)
    throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة')
  }

  sqlite
    .prepare(`UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?`)
    .run(user.id)

  writeAuditLog(sqlite, {
    userId: user.id,
    action: 'LOGIN_SUCCESS',
    tableName: 'users',
    recordId: String(user.id)
  })

  return {
    userId: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    mustChangePassword: Boolean(user.mustChangePassword)
  }
}

export function changeUserPassword(
  sqlite: Database.Database,
  userId: number,
  currentPassword: string,
  newPassword: string
): void {
  const row = sqlite
    .prepare(`SELECT password_hash AS passwordHash FROM users WHERE id = ? AND deleted_at IS NULL`)
    .get(userId) as { passwordHash: string } | undefined

  if (!row || !verifyPassword(currentPassword, row.passwordHash)) {
    throw new Error('كلمة المرور الحالية غير صحيحة')
  }

  sqlite
    .prepare(`UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?`)
    .run(hashPassword(newPassword), userId)

  writeAuditLog(sqlite, {
    userId,
    action: 'CHANGE_PASSWORD',
    tableName: 'users',
    recordId: String(userId)
  })
}

export function listUsers(sqlite: Database.Database, now = new Date()): UserDto[] {
  const rows = sqlite
    .prepare(
      `SELECT id, username, full_name AS fullName, role,
              must_change_password AS mustChangePassword, locked_until AS lockedUntil,
              created_at AS createdAt
       FROM users
       WHERE deleted_at IS NULL
       ORDER BY id ASC`
    )
    .all() as Array<{
    id: number
    username: string
    fullName: string
    role: UserRole
    mustChangePassword: number
    lockedUntil: string | null
    createdAt: string
  }>

  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    fullName: r.fullName,
    role: r.role,
    mustChangePassword: Boolean(r.mustChangePassword),
    isLocked: Boolean(r.lockedUntil && new Date(r.lockedUntil) > now),
    createdAt: r.createdAt
  }))
}

export function createUser(
  sqlite: Database.Database,
  actorUserId: number,
  input: { username: string; fullName: string; role: UserRole; password: string }
): UserDto {
  const nowIso = new Date().toISOString()
  const info = sqlite
    .prepare(
      `INSERT INTO users (username, full_name, role, password_hash, must_change_password, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    )
    .run(input.username, input.fullName, input.role, hashPassword(input.password), nowIso)

  const id = Number(info.lastInsertRowid)
  writeAuditLog(sqlite, {
    userId: actorUserId,
    action: 'CREATE_USER',
    tableName: 'users',
    recordId: String(id),
    newValue: { username: input.username, fullName: input.fullName, role: input.role }
  })

  return {
    id,
    username: input.username,
    fullName: input.fullName,
    role: input.role,
    mustChangePassword: true,
    isLocked: false,
    createdAt: nowIso
  }
}

export function softDeleteUser(
  sqlite: Database.Database,
  actorUserId: number,
  targetUserId: number
): void {
  if (actorUserId === targetUserId) {
    throw new Error('لا يمكن حذف المستخدم الحالي')
  }
  const nowIso = new Date().toISOString()
  sqlite.prepare(`UPDATE users SET deleted_at = ? WHERE id = ?`).run(nowIso, targetUserId)
  writeAuditLog(sqlite, {
    userId: actorUserId,
    action: 'SOFT_DELETE_USER',
    tableName: 'users',
    recordId: String(targetUserId),
    newValue: { deletedAt: nowIso }
  })
}
