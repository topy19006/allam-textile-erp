export const APP_NAME = 'ALLAM Textile ERP'
export const APP_ID = 'com.allam.textile.erp'
export const APP_VERSION = '1.0.0'

export const ROLES = ['admin', 'manager', 'accountant', 'storekeeper', 'operator'] as const
export type UserRole = (typeof ROLES)[number]

/** Roles permitted to view cost prices and profit margins. */
export const COST_AND_PROFIT_ROLES: readonly UserRole[] = ['admin', 'manager', 'accountant']

export function canViewCostAndProfit(role: UserRole): boolean {
  return COST_AND_PROFIT_ROLES.includes(role)
}

export const DEPARTMENTS = ['silk_screen', 'dtf', 'sewing_own', 'sewing_cmt'] as const
export type Department = (typeof DEPARTMENTS)[number]

export const ORDER_STATUSES = [
  'draft',
  'confirmed',
  'in_progress',
  'completed',
  'delivered',
  'cancelled'
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const OPEN_ORDER_STATUSES: readonly OrderStatus[] = ['draft', 'confirmed', 'in_progress']

export const REPORT_TYPES = [
  'profit_by_order',
  'profit_by_department',
  'material_consumption',
  'inventory_valuation',
  'receivables',
  'productivity',
  'piecework'
] as const
export type ReportType = (typeof REPORT_TYPES)[number]

export const DEFAULT_GRACE_PERIOD_DAYS = 7
