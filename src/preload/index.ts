import { contextBridge, ipcRenderer } from 'electron'
import type { ExportReportRequest, IpcApi, ReportRequest, UserRole } from '@shared/contracts'

const api: IpcApi = {
  getSession: () => ipcRenderer.invoke('app:get-session'),
  login: (username: string, password: string) =>
    ipcRenderer.invoke('auth:login', { username, password }),
  logout: () => ipcRenderer.invoke('auth:logout'),
  changePassword: (currentPassword: string, newPassword: string) =>
    ipcRenderer.invoke('auth:change-password', { currentPassword, newPassword }),
  switchRole: (role: UserRole) => ipcRenderer.invoke('app:switch-role', { role }),
  listUsers: () => ipcRenderer.invoke('users:list'),
  createUser: (input) => ipcRenderer.invoke('users:create', input),
  softDeleteUser: (userId: number) => ipcRenderer.invoke('users:delete', { userId }),
  listSettings: () => ipcRenderer.invoke('settings:list'),
  updateSetting: (key: string, value: string) =>
    ipcRenderer.invoke('settings:update', { key, value }),
  pickBackupFolder: () => ipcRenderer.invoke('settings:pick-backup-folder'),
  listBackups: () => ipcRenderer.invoke('backup:list'),
  createBackupNow: () => ipcRenderer.invoke('backup:create'),
  restoreBackup: (backupId: number) => ipcRenderer.invoke('backup:restore', { backupId }),
  listParties: (partyType) => ipcRenderer.invoke('parties:list', partyType),
  saveParty: (input) => ipcRenderer.invoke('parties:save', input),
  softDeleteParty: (partyType, id) => ipcRenderer.invoke('parties:delete', { partyType, id }),
  listItems: () => ipcRenderer.invoke('inventory:list-items'),
  saveItem: (input) => ipcRenderer.invoke('inventory:save-item', input),
  softDeleteItem: (id) => ipcRenderer.invoke('inventory:delete-item', { id }),
  listStockMovements: (itemId) => ipcRenderer.invoke('inventory:list-movements', { itemId }),
  recordStockMovement: (input) => ipcRenderer.invoke('inventory:record-movement', input),
  previewSewingCost: (input) => ipcRenderer.invoke('sewing:preview-cost', input),
  createSewingOrder: (input) => ipcRenderer.invoke('sewing:create-order', input),
  listProductionOrders: (department) => ipcRenderer.invoke('production:list-orders', department),
  transitionProductionOrderStatus: (orderId, nextStatus) =>
    ipcRenderer.invoke('production:transition-status', { orderId, nextStatus }),
  previewSilkScreenCost: (input) => ipcRenderer.invoke('silkscreen:preview-cost', input),
  createSilkScreenOrder: (input) => ipcRenderer.invoke('silkscreen:create-order', input),
  previewDtfCost: (input) => ipcRenderer.invoke('dtf:preview-cost', input),
  createDtfOrder: (input) => ipcRenderer.invoke('dtf:create-order', input),
  listAccounts: () => ipcRenderer.invoke('accounting:list-accounts'),
  listInvoices: () => ipcRenderer.invoke('accounting:list-invoices'),
  createAndIssueInvoice: (input) => ipcRenderer.invoke('accounting:create-invoice', input),
  recordInvoicePayment: (input) => ipcRenderer.invoke('accounting:record-payment', input),
  reverseInvoice: (invoiceId) => ipcRenderer.invoke('accounting:reverse-invoice', { invoiceId }),
  printInvoicePdf: (invoiceId) => ipcRenderer.invoke('accounting:print-invoice', { invoiceId }),
  listJournalEntries: () => ipcRenderer.invoke('accounting:list-journals'),
  listEmployees: () => ipcRenderer.invoke('hr:list-employees'),
  saveEmployee: (input) => ipcRenderer.invoke('hr:save-employee', input),
  softDeleteEmployee: (id) => ipcRenderer.invoke('hr:delete-employee', { id }),
  listPayrollRuns: (month) => ipcRenderer.invoke('hr:list-payroll', month),
  generatePayrollRun: (input) => ipcRenderer.invoke('hr:generate-payroll', input),
  getDashboard: (months?: number) => ipcRenderer.invoke('dashboard:get', { months }),
  getReport: (req: ReportRequest) => ipcRenderer.invoke('reports:get', req),
  exportReport: (req: ExportReportRequest) => ipcRenderer.invoke('reports:export', req),
  getLicenseStatus: () => ipcRenderer.invoke('license:status'),
  activateLicense: (licenseJson: string) =>
    ipcRenderer.invoke('license:activate', { licenseJson }),
  selectLicenseFile: () => ipcRenderer.invoke('license:select-file'),
  runOfflineUpdate: (packagePath?: string) =>
    ipcRenderer.invoke('updater:run', { packagePath })
}

const windowControls = {
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close')
}

contextBridge.exposeInMainWorld('api', api)
contextBridge.exposeInMainWorld('windowControls', windowControls)
