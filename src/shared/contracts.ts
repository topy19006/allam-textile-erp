import { z } from 'zod'
import {
  DEPARTMENTS,
  ORDER_STATUSES,
  REPORT_TYPES,
  ROLES,
  type Department,
  type OrderStatus,
  type ReportType,
  type UserRole
} from './constants'

export const DateRangeSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
})
export type DateRangeInput = z.infer<typeof DateRangeSchema>

export const DashboardRequestSchema = z.object({
  months: z.number().int().min(1).max(24).default(6)
})

export const ReportRequestSchema = z.object({
  reportType: z.enum(REPORT_TYPES),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  department: z.enum(DEPARTMENTS).optional()
})
export type ReportRequest = z.infer<typeof ReportRequestSchema>

export const ExportReportSchema = ReportRequestSchema.extend({
  format: z.enum(['excel', 'pdf'])
})
export type ExportReportRequest = z.infer<typeof ExportReportSchema>

export const ActivateLicenseSchema = z.object({
  licenseJson: z.string().min(10).max(16384)
})

export const OfflineUpdateSchema = z.object({
  packagePath: z.string().min(1).max(1024).optional()
})

export const SwitchRoleSchema = z.object({
  role: z.enum(ROLES)
})

export const LoginSchema = z.object({
  username: z.string().min(2).max(64),
  password: z.string().min(4).max(128)
})

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(4).max(128),
  newPassword: z.string().min(6).max(128)
})

export const CreateUserSchema = z.object({
  username: z.string().min(2).max(64),
  fullName: z.string().min(2).max(120),
  role: z.enum(ROLES),
  password: z.string().min(6).max(128)
})

export const UpdateSettingSchema = z.object({
  key: z.string().min(1).max(100),
  value: z.string().max(500)
})

export const RestoreBackupSchema = z.object({
  backupId: z.number().int().positive()
})

export const PartyTypeSchema = z.enum(['customer', 'supplier'])
export type PartyType = z.infer<typeof PartyTypeSchema>

export const SavePartySchema = z.object({
  id: z.number().int().positive().optional(),
  partyType: PartyTypeSchema,
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  phone: z.string().max(40).default('')
})

export const SaveItemSchema = z.object({
  id: z.number().int().positive().optional(),
  sku: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  unit: z.string().min(1).max(30),
  minQty: z.number().min(0),
  avgCost: z.number().min(0).optional()
})

export const StockMovementInputSchema = z.object({
  itemId: z.number().int().positive(),
  movementType: z.enum(['in', 'out', 'adjustment']),
  qty: z.number().positive(),
  unitCost: z.number().min(0).default(0)
})

export const PRODUCTION_STATUSES = ['new', 'in_progress', 'completed', 'delivered', 'cancelled'] as const
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number]

export const SEWING_MODES = ['own', 'cmt'] as const
export type SewingMode = (typeof SEWING_MODES)[number]

export const SewingCostingInputSchema = z.object({
  mode: z.enum(SEWING_MODES),
  qty: z.number().int().positive(),
  fabricMetersPerPiece: z.number().min(0).default(0),
  fabricCostPerMeter: z.number().min(0).default(0),
  wastePct: z.number().min(0).max(100),
  accessoriesPerPiece: z.number().min(0).default(0),
  sewingLaborPerPiece: z.number().min(0),
  overheadPerPiece: z.number().min(0).default(0),
  sellingPricePerPiece: z.number().min(0)
})
export type SewingCostingInput = z.infer<typeof SewingCostingInputSchema>

export const CreateSewingOrderSchema = z.object({
  orderNumber: z.string().min(2).max(50),
  customerId: z.number().int().positive(),
  garmentModel: z.string().min(2).max(120),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  costing: SewingCostingInputSchema
})

export const TransitionOrderStatusSchema = z.object({
  orderId: z.number().int().positive(),
  nextStatus: z.enum(PRODUCTION_STATUSES)
})

export const SilkScreenCostingInputSchema = z.object({
  qty: z.number().int().positive(),
  colorCount: z.number().int().min(1).max(16),
  frameSizeFactor: z.number().positive().default(1),
  inkPricePerKg: z.number().min(0),
  inkGramsPerPiecePerColor: z.number().min(0),
  screenSetupPrice: z.number().min(0),
  chemCostPerPiece: z.number().min(0),
  wastePct: z.number().min(0).max(100),
  laborPerPiece: z.number().min(0),
  overheadPerPiece: z.number().min(0).default(0),
  sellingPricePerPiece: z.number().min(0)
})
export type SilkScreenCostingInput = z.infer<typeof SilkScreenCostingInputSchema>

export const CreateSilkScreenOrderSchema = z.object({
  orderNumber: z.string().min(2).max(50),
  customerId: z.number().int().positive(),
  designName: z.string().min(2).max(120),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  costing: SilkScreenCostingInputSchema
})

export const DtfCostingInputSchema = z.object({
  qty: z.number().int().positive(), // linear meters or pieces; we track linearMeters + qty
  rollWidthCm: z.union([z.literal(30), z.literal(60)]),
  linearMeters: z.number().positive(),
  filmPricePerMeter: z.number().min(0),
  powderCostPerMeter: z.number().min(0),
  inkCostPerMeter: z.number().min(0),
  wastePct: z.number().min(0).max(100),
  pressingAndLaborTotal: z.number().min(0),
  sellingPriceTotal: z.number().min(0)
})
export type DtfCostingInput = z.infer<typeof DtfCostingInputSchema>

export const CreateDtfOrderSchema = z.object({
  orderNumber: z.string().min(2).max(50),
  customerId: z.number().int().positive(),
  jobName: z.string().min(2).max(120),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  costing: DtfCostingInputSchema
})

export const CreateInvoiceSchema = z.object({
  invoiceNumber: z.string().min(2).max(50),
  customerId: z.number().int().positive(),
  productionOrderId: z.number().int().positive().optional(),
  totalAmount: z.number().positive(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
})

export const RecordInvoicePaymentSchema = z.object({
  invoiceId: z.number().int().positive(),
  amount: z.number().positive(),
  method: z.enum(['cash', 'bank']).default('cash')
})

export const PAY_TYPES = ['monthly', 'piecework', 'hourly'] as const
export type PayType = (typeof PAY_TYPES)[number]

export const SaveEmployeeSchema = z.object({
  id: z.number().int().positive().optional(),
  code: z.string().min(2).max(40),
  fullName: z.string().min(2).max(120),
  department: z.enum(DEPARTMENTS),
  payType: z.enum(PAY_TYPES),
  baseSalaryOrRate: z.number().min(0)
})

export const GeneratePayrollSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  overtimeHoursByEmployee: z.record(z.string(), z.number().min(0)).default({}),
  deductionsByEmployee: z.record(z.string(), z.number().min(0)).default({})
})

export interface EmployeeDto {
  id: number
  code: string
  fullName: string
  department: Department
  payType: PayType
  baseSalaryOrRateInt: number | null
  createdAt: string
}

export interface PayrollRunDto {
  id: number
  month: string
  employeeId: number
  employeeName: string
  baseAmountInt: number | null
  pieceworkAmountInt: number | null
  overtimeAmountInt: number | null
  deductionsInt: number | null
  netPayInt: number | null
  createdAt: string
}

export interface AccountDto {
  id: number
  code: string
  name: string
  accountType: 'asset' | 'liability' | 'revenue' | 'expense'
  balanceInt: number
}

export interface InvoiceDto {
  id: number
  invoiceNumber: string
  customerId: number
  customerName: string
  orderId: number | null
  status: 'draft' | 'issued' | 'reversed'
  totalAmountInt: number
  paidAmountInt: number
  remainingInt: number
  issuedAt: string
  dueDate: string
}

export interface JournalEntryDto {
  id: number
  entryNumber: string
  description: string
  referenceType: string
  referenceId: string
  posted: boolean
  totalDebitInt: number
  totalCreditInt: number
  createdAt: string
}

export interface CostLineDto {
  id?: number
  category: string
  description: string
  estimatedInt: number | null
  actualInt: number | null
}

export interface ProductionOrderDto {
  id: number
  orderNumber: string
  customerId: number
  customerName: string
  department: Department
  status: ProductionStatus
  startDate: string
  dueDate: string
  qty: number
  estimatedCostInt: number | null
  actualCostInt: number | null
  sellingPriceInt: number
  profitInt: number | null
  profitMarginPctInt: number | null
  garmentModel?: string
  sewingMode?: SewingMode
  costLines?: CostLineDto[]
}

export interface PartyDto {
  id: number
  partyType: PartyType
  code: string
  name: string
  phone: string
  balanceInt: number
  createdAt: string
}

export interface ItemDto {
  id: number
  sku: string
  name: string
  unit: string
  currentQtyInt: number
  minQtyInt: number
  avgCostInt: number | null
  isLowStock: boolean
  createdAt: string
}

export interface StockMovementDto {
  id: number
  itemId: number
  itemName: string
  sku: string
  movementType: 'in' | 'out' | 'adjustment'
  qtyInt: number
  unitCostInt: number | null
  createdAt: string
}

export interface UserDto {
  id: number
  username: string
  fullName: string
  role: UserRole
  mustChangePassword: boolean
  isLocked: boolean
  createdAt: string
}

export interface AppSettingDto {
  key: string
  value: string
  unit: string
  min: string | null
  max: string | null
  isExample: boolean
}

export interface BackupLogDto {
  id: number
  filePath: string
  triggerType: string
  integrityOk: boolean
  sizeBytes: number
  createdAt: string
}

export interface DashboardKpis {
  openOrdersCount: number
  monthlySalesInt: number
  lowStockCount: number
  customerReceivablesInt: number
}

export interface MonthlySalesPoint {
  month: string
  salesInt: number
}

export interface DepartmentOrderCount {
  department: Department
  count: number
  revenueInt: number
}

export interface LatestOrderRow {
  id: number
  orderNumber: string
  customerName: string
  department: Department
  status: OrderStatus
  totalAmountInt: number
  profitInt: number | null
  createdAt: string
}

export interface LowStockAlertRow {
  id: number
  sku: string
  name: string
  unit: string
  currentQtyInt: number
  minQtyInt: number
}

export interface DashboardData {
  kpis: DashboardKpis
  monthlySales: MonthlySalesPoint[]
  ordersByDepartment: DepartmentOrderCount[]
  latestOrders: LatestOrderRow[]
  lowStockAlerts: LowStockAlertRow[]
  queryDurationMs: number
}

export interface ReportColumn {
  key: string
  labelKey: string
  type: 'text' | 'money' | 'qty' | 'number' | 'date'
}

export type ReportCellValue = string | number | null

export interface ReportResult {
  reportType: ReportType
  columns: ReportColumn[]
  rows: Record<string, ReportCellValue>[]
  totals?: Record<string, ReportCellValue>
  redactedCostFields: boolean
}

export interface ExportResult {
  canceled: boolean
  filePath?: string
}

export type LicenseStatusCode =
  | 'valid'
  | 'grace_period'
  | 'missing'
  | 'expired'
  | 'invalid_signature'
  | 'hardware_mismatch'
  | 'malformed'

export interface LicenseStatus {
  status: LicenseStatusCode
  allowed: boolean
  machineFingerprint: string
  customerName?: string
  expiresAt?: string
  graceDaysRemaining?: number
  messageKey: string
}

export interface UpdateResult {
  success: boolean
  backupPath: string
  appliedMigrations: number
  rolledBack: boolean
  error?: string
}

export interface AppSessionInfo {
  userId: number
  username: string
  fullName: string
  role: UserRole
  mustChangePassword: boolean
  appVersion: string
  dbPath: string
  lastBackupAt: string | null
}

export interface IpcApi {
  getSession: () => Promise<AppSessionInfo | null>
  login: (username: string, password: string) => Promise<AppSessionInfo>
  logout: () => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<AppSessionInfo>
  switchRole: (role: UserRole) => Promise<AppSessionInfo>
  listUsers: () => Promise<UserDto[]>
  createUser: (input: z.infer<typeof CreateUserSchema>) => Promise<UserDto>
  softDeleteUser: (userId: number) => Promise<void>
  listSettings: () => Promise<AppSettingDto[]>
  updateSetting: (key: string, value: string) => Promise<AppSettingDto>
  pickBackupFolder: () => Promise<string | null>
  listBackups: () => Promise<BackupLogDto[]>
  createBackupNow: () => Promise<BackupLogDto>
  restoreBackup: (backupId: number) => Promise<{ success: boolean; safetyBackupPath: string }>
  listParties: (partyType: PartyType) => Promise<PartyDto[]>
  saveParty: (input: z.infer<typeof SavePartySchema>) => Promise<PartyDto>
  softDeleteParty: (partyType: PartyType, id: number) => Promise<void>
  listItems: () => Promise<ItemDto[]>
  saveItem: (input: z.infer<typeof SaveItemSchema>) => Promise<ItemDto>
  softDeleteItem: (id: number) => Promise<void>
  listStockMovements: (itemId?: number) => Promise<StockMovementDto[]>
  recordStockMovement: (input: z.infer<typeof StockMovementInputSchema>) => Promise<StockMovementDto>
  previewSewingCost: (input: SewingCostingInput) => Promise<{
    estimatedCostInt: number | null
    sellingPriceInt: number
    profitInt: number | null
    profitMarginPctInt: number | null
    lines: CostLineDto[]
  }>
  createSewingOrder: (input: z.infer<typeof CreateSewingOrderSchema>) => Promise<ProductionOrderDto>
  listProductionOrders: (department?: Department) => Promise<ProductionOrderDto[]>
  transitionProductionOrderStatus: (orderId: number, nextStatus: ProductionStatus) => Promise<ProductionOrderDto>
  previewSilkScreenCost: (input: SilkScreenCostingInput) => Promise<{
    estimatedCostInt: number | null
    sellingPriceInt: number
    profitInt: number | null
    profitMarginPctInt: number | null
    lines: CostLineDto[]
  }>
  createSilkScreenOrder: (input: z.infer<typeof CreateSilkScreenOrderSchema>) => Promise<ProductionOrderDto>
  previewDtfCost: (input: DtfCostingInput) => Promise<{
    estimatedCostInt: number | null
    sellingPriceInt: number
    profitInt: number | null
    profitMarginPctInt: number | null
    lines: CostLineDto[]
  }>
  createDtfOrder: (input: z.infer<typeof CreateDtfOrderSchema>) => Promise<ProductionOrderDto>
  listAccounts: () => Promise<AccountDto[]>
  listInvoices: () => Promise<InvoiceDto[]>
  createAndIssueInvoice: (input: z.infer<typeof CreateInvoiceSchema>) => Promise<InvoiceDto>
  recordInvoicePayment: (input: z.infer<typeof RecordInvoicePaymentSchema>) => Promise<InvoiceDto>
  reverseInvoice: (invoiceId: number) => Promise<InvoiceDto>
  printInvoicePdf: (invoiceId: number) => Promise<ExportResult>
  listJournalEntries: () => Promise<JournalEntryDto[]>
  listEmployees: () => Promise<EmployeeDto[]>
  saveEmployee: (input: z.infer<typeof SaveEmployeeSchema>) => Promise<EmployeeDto>
  softDeleteEmployee: (id: number) => Promise<void>
  listPayrollRuns: (month?: string) => Promise<PayrollRunDto[]>
  generatePayrollRun: (input: z.infer<typeof GeneratePayrollSchema>) => Promise<PayrollRunDto[]>
  getDashboard: (months?: number) => Promise<DashboardData>
  getReport: (req: ReportRequest) => Promise<ReportResult>
  exportReport: (req: ExportReportRequest) => Promise<ExportResult>
  getLicenseStatus: () => Promise<LicenseStatus>
  activateLicense: (licenseJson: string) => Promise<LicenseStatus>
  selectLicenseFile: () => Promise<LicenseStatus | null>
  runOfflineUpdate: (packagePath?: string) => Promise<UpdateResult>
}

export const ORDER_STATUS_LIST = ORDER_STATUSES
export type { UserRole }

