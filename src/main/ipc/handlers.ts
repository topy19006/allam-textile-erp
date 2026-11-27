import { ipcMain, dialog, app, type BrowserWindow } from 'electron'
import type Database from 'better-sqlite3'
import { z } from 'zod'
import {
  ActivateLicenseSchema,
  ChangePasswordSchema,
  CreateDtfOrderSchema,
  CreateInvoiceSchema,
  CreateSewingOrderSchema,
  CreateSilkScreenOrderSchema,
  CreateUserSchema,
  DashboardRequestSchema,
  DtfCostingInputSchema,
  ExportReportSchema,
  GeneratePayrollSchema,
  LoginSchema,
  OfflineUpdateSchema,
  PartyTypeSchema,
  RecordInvoicePaymentSchema,
  ReportRequestSchema,
  RestoreBackupSchema,
  SaveEmployeeSchema,
  SaveItemSchema,
  SavePartySchema,
  SewingCostingInputSchema,
  SilkScreenCostingInputSchema,
  StockMovementInputSchema,
  SwitchRoleSchema,
  TransitionOrderStatusSchema,
  UpdateSettingSchema,
  type AppSessionInfo
} from '@shared/contracts'
import { APP_VERSION, DEPARTMENTS, canViewCostAndProfit, type UserRole } from '@shared/constants'
import { getDashboardData } from '@main/modules/dashboard/service'
import { generateReport } from '@main/modules/reports/service'
import {
  authenticateUser,
  changeUserPassword,
  createUser,
  listUsers,
  requireRole,
  softDeleteUser
} from '@main/modules/auth/service'
import { listSettings, updateSetting } from '@main/modules/settings/service'
import { listParties, saveParty, softDeleteParty } from '@main/modules/customers/service'
import {
  listItems,
  listStockMovements,
  recordStockMovement,
  saveItem,
  softDeleteItem
} from '@main/modules/inventory/service'
import {
  listProductionOrders,
  redactCostLines,
  transitionProductionOrderStatus
} from '@main/modules/production/core'
import { createSewingOrder, SewingCostingStrategy } from '@main/modules/sewing/strategy'
import { createSilkScreenOrder, SilkScreenCostingStrategy } from '@main/modules/silkscreen/strategy'
import { createDtfOrder, DtfCostingStrategy } from '@main/modules/dtf/strategy'
import {
  createAndIssueInvoice,
  listAccounts,
  listInvoices,
  listJournalEntries,
  printInvoiceToPdf,
  recordInvoicePayment,
  reverseInvoice
} from '@main/modules/accounting/service'
import {
  generatePayrollRun,
  listEmployees,
  listPayrollRuns,
  saveEmployee,
  softDeleteEmployee
} from '@main/modules/hr/service'
import {
  createDatabaseBackup,
  getBackupDirectory,
  getLastBackupTimestamp,
  listBackups,
  restoreDatabaseBackup
} from '@main/services/backup'
import { exportReportToExcel, exportReportToPdf } from '@main/services/export'
import { loadLicenseFromFile, saveAndVerifyLicenseFile } from '@main/services/license'
import { applyOfflineUpdate, loadUpdatePackageFromFile } from '@main/services/updater'
import { writeAuditLog } from '@main/services/audit'
import { join } from 'path'
import { readFileSync } from 'fs'

export interface HandlerContext {
  sqlite: Database.Database
  dbPath: string
  backupDir: string
  licensePath: string
  getMainWindow: () => BrowserWindow | null
  getSession: () => AppSessionInfo | null
  setSession: (session: AppSessionInfo | null) => void
}

function getGraceDaysFromSettings(sqlite: Database.Database): number {
  const row = sqlite
    .prepare(`SELECT value FROM app_settings WHERE key = 'license_grace_days'`)
    .get() as { value: string } | undefined
  const parsed = row ? Number(row.value) : 7
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 7
}

export function registerIpcHandlers(ctx: HandlerContext): void {
  ipcMain.handle('app:get-session', () => {
    const s = ctx.getSession()
    if (!s) return null
    return {
      ...s,
      lastBackupAt: getLastBackupTimestamp(ctx.sqlite)
    }
  })

  ipcMain.handle('auth:login', (_event, rawInput: unknown) => {
    const parsed = LoginSchema.parse(rawInput)
    const auth = authenticateUser(ctx.sqlite, parsed.username, parsed.password)
    const session: AppSessionInfo = {
      ...auth,
      appVersion: APP_VERSION,
      dbPath: ctx.dbPath,
      lastBackupAt: getLastBackupTimestamp(ctx.sqlite)
    }
    ctx.setSession(session)
    return session
  })

  ipcMain.handle('auth:logout', () => {
    ctx.setSession(null)
  })

  ipcMain.handle('auth:change-password', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = ChangePasswordSchema.parse(rawInput)
    changeUserPassword(ctx.sqlite, session.userId, parsed.currentPassword, parsed.newPassword)
    const updated: AppSessionInfo = { ...session, mustChangePassword: false }
    ctx.setSession(updated)
    return updated
  })

  ipcMain.handle('app:switch-role', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin'])
    const parsed = SwitchRoleSchema.parse(rawInput)
    const oldRole = session.role
    const updated: AppSessionInfo = { ...session, role: parsed.role as UserRole }
    ctx.setSession(updated)
    writeAuditLog(ctx.sqlite, {
      userId: session.userId,
      action: 'SWITCH_ROLE',
      tableName: 'session',
      recordId: String(session.userId),
      oldValue: { role: oldRole },
      newValue: { role: parsed.role }
    })
    return updated
  })

  ipcMain.handle('users:list', () => {
    requireRole(ctx.getSession(), ['admin'])
    return listUsers(ctx.sqlite)
  })

  ipcMain.handle('users:create', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin'])
    const parsed = CreateUserSchema.parse(rawInput)
    return createUser(ctx.sqlite, session.userId, parsed)
  })

  ipcMain.handle('users:delete', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin'])
    const parsed = z.object({ userId: z.number().int().positive() }).parse(rawInput)
    softDeleteUser(ctx.sqlite, session.userId, parsed.userId)
  })

  ipcMain.handle('settings:list', () => {
    requireRole(ctx.getSession(), ['admin', 'manager'])
    return listSettings(ctx.sqlite)
  })

  ipcMain.handle('settings:update', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin'])
    const parsed = UpdateSettingSchema.parse(rawInput)
    return updateSetting(ctx.sqlite, session.userId, parsed.key, parsed.value)
  })

  ipcMain.handle('settings:pick-backup-folder', async () => {
    const session = requireRole(ctx.getSession(), ['admin'])
    const win = ctx.getMainWindow()
    const picked = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'اختر مجلد النسخ الاحتياطي',
      properties: ['openDirectory', 'createDirectory']
    })
    if (picked.canceled || !picked.filePaths[0]) return null
    updateSetting(ctx.sqlite, session.userId, 'backup_folder', picked.filePaths[0])
    return picked.filePaths[0]
  })

  ipcMain.handle('backup:list', () => {
    requireRole(ctx.getSession(), ['admin'])
    return listBackups(ctx.sqlite)
  })

  ipcMain.handle('backup:create', async () => {
    const session = requireRole(ctx.getSession(), ['admin'])
    const targetDir = getBackupDirectory(ctx.sqlite, ctx.backupDir)
    const entry = await createDatabaseBackup(ctx.sqlite, targetDir, 'manual')
    writeAuditLog(ctx.sqlite, {
      userId: session.userId,
      action: 'CREATE_BACKUP',
      tableName: 'backup_log',
      recordId: String(entry.id),
      newValue: entry
    })
    return entry
  })

  ipcMain.handle('backup:restore', async (_event, rawInput: unknown) => {
    requireRole(ctx.getSession(), ['admin'])
    const parsed = RestoreBackupSchema.parse(rawInput)
    const targetDir = getBackupDirectory(ctx.sqlite, ctx.backupDir)
    const res = await restoreDatabaseBackup(ctx.sqlite, ctx.dbPath, targetDir, parsed.backupId)
    app.relaunch()
    app.exit(0)
    return { success: true, safetyBackupPath: res.safetyBackupPath }
  })

  ipcMain.handle('parties:list', (_event, rawType: unknown) => {
    requireRole(ctx.getSession())
    const partyType = PartyTypeSchema.parse(rawType)
    return listParties(ctx.sqlite, partyType)
  })

  ipcMain.handle('parties:save', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    const parsed = SavePartySchema.parse(rawInput)
    return saveParty(ctx.sqlite, session.userId, parsed)
  })

  ipcMain.handle('parties:delete', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager'])
    const parsed = z.object({ partyType: PartyTypeSchema, id: z.number().int().positive() }).parse(rawInput)
    softDeleteParty(ctx.sqlite, session.userId, parsed.partyType, parsed.id)
  })

  ipcMain.handle('inventory:list-items', () => {
    const session = requireRole(ctx.getSession())
    return listItems(ctx.sqlite, session.role)
  })

  ipcMain.handle('inventory:save-item', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'storekeeper'])
    const parsed = SaveItemSchema.parse(rawInput)
    return saveItem(ctx.sqlite, session.userId, session.role, parsed)
  })

  ipcMain.handle('inventory:delete-item', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager'])
    const parsed = z.object({ id: z.number().int().positive() }).parse(rawInput)
    softDeleteItem(ctx.sqlite, session.userId, parsed.id)
  })

  ipcMain.handle('inventory:list-movements', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = z.object({ itemId: z.number().int().positive().optional() }).parse(rawInput ?? {})
    return listStockMovements(ctx.sqlite, session.role, parsed.itemId)
  })

  ipcMain.handle('inventory:record-movement', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'storekeeper'])
    const parsed = StockMovementInputSchema.parse(rawInput)
    return recordStockMovement(ctx.sqlite, session.userId, session.role, parsed)
  })

  ipcMain.handle('sewing:preview-cost', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = SewingCostingInputSchema.parse(rawInput)
    const res = new SewingCostingStrategy(parsed.mode).calculate(parsed)
    const showCost = canViewCostAndProfit(session.role)
    return {
      estimatedCostInt: showCost ? res.estimatedCostInt : null,
      sellingPriceInt: res.sellingPriceInt,
      profitInt: showCost ? res.profitInt : null,
      profitMarginPctInt: showCost ? res.profitMarginPctInt : null,
      lines: redactCostLines(res.lines, session.role)
    }
  })

  ipcMain.handle('sewing:create-order', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    const parsed = CreateSewingOrderSchema.parse(rawInput)
    return createSewingOrder(ctx.sqlite, session.userId, session.role, parsed)
  })

  ipcMain.handle('production:list-orders', (_event, rawDept: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = z.enum(DEPARTMENTS).optional().parse(rawDept)
    return listProductionOrders(ctx.sqlite, session.role, parsed)
  })

  ipcMain.handle('production:transition-status', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'operator'])
    const parsed = TransitionOrderStatusSchema.parse(rawInput)
    return transitionProductionOrderStatus(
      ctx.sqlite,
      session.userId,
      session.role,
      parsed.orderId,
      parsed.nextStatus
    )
  })

  ipcMain.handle('silkscreen:preview-cost', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = SilkScreenCostingInputSchema.parse(rawInput)
    const res = new SilkScreenCostingStrategy().calculate(parsed)
    const showCost = canViewCostAndProfit(session.role)
    return {
      estimatedCostInt: showCost ? res.estimatedCostInt : null,
      sellingPriceInt: res.sellingPriceInt,
      profitInt: showCost ? res.profitInt : null,
      profitMarginPctInt: showCost ? res.profitMarginPctInt : null,
      lines: redactCostLines(res.lines, session.role)
    }
  })

  ipcMain.handle('silkscreen:create-order', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    const parsed = CreateSilkScreenOrderSchema.parse(rawInput)
    return createSilkScreenOrder(ctx.sqlite, session.userId, session.role, parsed)
  })

  ipcMain.handle('dtf:preview-cost', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = DtfCostingInputSchema.parse(rawInput)
    const res = new DtfCostingStrategy().calculate(parsed)
    const showCost = canViewCostAndProfit(session.role)
    return {
      estimatedCostInt: showCost ? res.estimatedCostInt : null,
      sellingPriceInt: res.sellingPriceInt,
      profitInt: showCost ? res.profitInt : null,
      profitMarginPctInt: showCost ? res.profitMarginPctInt : null,
      lines: redactCostLines(res.lines, session.role)
    }
  })

  ipcMain.handle('dtf:create-order', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    const parsed = CreateDtfOrderSchema.parse(rawInput)
    return createDtfOrder(ctx.sqlite, session.userId, session.role, parsed)
  })

  ipcMain.handle('accounting:list-accounts', () => {
    requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    return listAccounts(ctx.sqlite)
  })

  ipcMain.handle('accounting:list-invoices', () => {
    requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    return listInvoices(ctx.sqlite)
  })

  ipcMain.handle('accounting:create-invoice', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    const parsed = CreateInvoiceSchema.parse(rawInput)
    return createAndIssueInvoice(ctx.sqlite, session.userId, parsed)
  })

  ipcMain.handle('accounting:record-payment', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    const parsed = RecordInvoicePaymentSchema.parse(rawInput)
    return recordInvoicePayment(ctx.sqlite, session.userId, parsed)
  })

  ipcMain.handle('accounting:reverse-invoice', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'accountant'])
    const parsed = z.object({ invoiceId: z.number().int().positive() }).parse(rawInput)
    return reverseInvoice(ctx.sqlite, session.userId, parsed.invoiceId)
  })

  ipcMain.handle('accounting:print-invoice', async (_event, rawInput: unknown) => {
    requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    const parsed = z.object({ invoiceId: z.number().int().positive() }).parse(rawInput)
    const inv = listInvoices(ctx.sqlite).find((i) => i.id === parsed.invoiceId)
    if (!inv) throw new Error('الفاتورة غير موجودة')
    const win = ctx.getMainWindow()
    const saveRes = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'حفظ الفاتورة PDF',
      defaultPath: `${inv.invoiceNumber}.pdf`,
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
    })
    if (saveRes.canceled || !saveRes.filePath) return { canceled: true }
    await printInvoiceToPdf(inv, saveRes.filePath)
    return { canceled: false, filePath: saveRes.filePath }
  })

  ipcMain.handle('accounting:list-journals', () => {
    requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    return listJournalEntries(ctx.sqlite)
  })

  ipcMain.handle('hr:list-employees', () => {
    const session = requireRole(ctx.getSession())
    return listEmployees(ctx.sqlite, session.role)
  })

  ipcMain.handle('hr:save-employee', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager', 'accountant'])
    const parsed = SaveEmployeeSchema.parse(rawInput)
    return saveEmployee(ctx.sqlite, session.userId, session.role, parsed)
  })

  ipcMain.handle('hr:delete-employee', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'manager'])
    const parsed = z.object({ id: z.number().int().positive() }).parse(rawInput)
    softDeleteEmployee(ctx.sqlite, session.userId, parsed.id)
  })

  ipcMain.handle('hr:list-payroll', (_event, rawMonth: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = z.string().regex(/^\d{4}-\d{2}$/).optional().parse(rawMonth)
    return listPayrollRuns(ctx.sqlite, session.role, parsed)
  })

  ipcMain.handle('hr:generate-payroll', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin', 'accountant'])
    const parsed = GeneratePayrollSchema.parse(rawInput)
    return generatePayrollRun(ctx.sqlite, session.userId, session.role, parsed)
  })

  ipcMain.handle('dashboard:get', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = DashboardRequestSchema.parse(rawInput ?? {})
    return getDashboardData(ctx.sqlite, session.role, parsed.months)
  })

  ipcMain.handle('reports:get', (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = ReportRequestSchema.parse(rawInput)
    return generateReport(ctx.sqlite, session.role, parsed)
  })

  ipcMain.handle('reports:export', async (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession())
    const parsed = ExportReportSchema.parse(rawInput)
    const report = generateReport(ctx.sqlite, session.role, parsed)
    const win = ctx.getMainWindow()
    const ext = parsed.format === 'excel' ? 'xlsx' : 'pdf'

    const saveResult = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'حفظ التقرير',
      defaultPath: `report-${parsed.reportType}-${parsed.from}.${ext}`,
      filters: [
        parsed.format === 'excel'
          ? { name: 'Excel Workbook', extensions: ['xlsx'] }
          : { name: 'PDF Document', extensions: ['pdf'] }
      ]
    })

    if (saveResult.canceled || !saveResult.filePath) {
      return { canceled: true }
    }

    const title = `تقرير ${parsed.reportType}`
    if (parsed.format === 'excel') {
      await exportReportToExcel(report, saveResult.filePath, title)
    } else {
      await exportReportToPdf(report, saveResult.filePath, title, `${parsed.from} → ${parsed.to}`)
    }

    writeAuditLog(ctx.sqlite, {
      userId: session.userId,
      action: 'EXPORT_REPORT',
      tableName: 'reports',
      recordId: parsed.reportType,
      newValue: { format: parsed.format, filePath: saveResult.filePath }
    })

    return { canceled: false, filePath: saveResult.filePath }
  })

  ipcMain.handle('license:status', () => {
    const graceDays = getGraceDaysFromSettings(ctx.sqlite)
    return loadLicenseFromFile(ctx.licensePath, graceDays)
  })

  ipcMain.handle('license:activate', (_event, rawInput: unknown) => {
    const parsed = ActivateLicenseSchema.parse(rawInput)
    const graceDays = getGraceDaysFromSettings(ctx.sqlite)
    const status = saveAndVerifyLicenseFile(ctx.licensePath, parsed.licenseJson, graceDays)
    writeAuditLog(ctx.sqlite, {
      userId: ctx.getSession()?.userId ?? null,
      action: 'ACTIVATE_LICENSE',
      tableName: 'license',
      recordId: status.machineFingerprint,
      newValue: { status: status.status, allowed: status.allowed }
    })
    return status
  })

  ipcMain.handle('license:select-file', async () => {
    const win = ctx.getMainWindow()
    const openResult = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'اختر ملف الترخيص',
      filters: [{ name: 'License File', extensions: ['lic', 'json'] }],
      properties: ['openFile']
    })
    if (openResult.canceled || !openResult.filePaths[0]) return null
    const raw = readFileSync(openResult.filePaths[0], 'utf8')
    const graceDays = getGraceDaysFromSettings(ctx.sqlite)
    return saveAndVerifyLicenseFile(ctx.licensePath, raw, graceDays)
  })

  ipcMain.handle('updater:run', async (_event, rawInput: unknown) => {
    const session = requireRole(ctx.getSession(), ['admin'])
    const parsed = OfflineUpdateSchema.parse(rawInput ?? {})
    let pkgPath = parsed.packagePath
    if (!pkgPath) {
      const win = ctx.getMainWindow()
      const picked = await dialog.showOpenDialog(win ?? undefined!, {
        title: 'اختر حزمة التحديث الأوفلاين',
        filters: [{ name: 'Update Package', extensions: ['json'] }],
        properties: ['openFile']
      })
      if (picked.canceled || !picked.filePaths[0]) {
        return {
          success: false,
          backupPath: '',
          appliedMigrations: 0,
          rolledBack: false,
          error: 'canceled'
        }
      }
      pkgPath = picked.filePaths[0]
    }

    const pkg = loadUpdatePackageFromFile(pkgPath)
    const result = await applyOfflineUpdate(ctx.dbPath, join(ctx.backupDir, 'updates'), pkg)

    writeAuditLog(ctx.sqlite, {
      userId: session.userId,
      action: 'OFFLINE_UPDATE',
      tableName: 'system',
      recordId: pkg.version ?? APP_VERSION,
      newValue: result
    })

    return result
  })
}
