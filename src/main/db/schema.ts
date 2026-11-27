import {
  sqliteTable,
  integer,
  text,
  index
} from 'drizzle-orm/sqlite-core'

export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  unit: text('unit').notNull().default(''),
  min: text('min'),
  max: text('max'),
  isExample: integer('is_example', { mode: 'boolean' }).notNull().default(true)
})

export const roles = sqliteTable('roles', {
  name: text('name').primaryKey(),
  labelAr: text('label_ar').notNull(),
  canViewCost: integer('can_view_cost', { mode: 'boolean' }).notNull().default(false)
})

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  username: text('username').notNull().unique(),
  fullName: text('full_name').notNull(),
  role: text('role')
    .notNull()
    .references(() => roles.name),
  passwordHash: text('password_hash').notNull(),
  mustChangePassword: integer('must_change_password', { mode: 'boolean' })
    .notNull()
    .default(false),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: text('locked_until'),
  deletedAt: text('deleted_at'),
  createdAt: text('created_at').notNull()
})

export const backupLog = sqliteTable(
  'backup_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    filePath: text('file_path').notNull(),
    triggerType: text('trigger_type').notNull(), // manual | daily | shutdown | pre_migration | pre_restore
    integrityOk: integer('integrity_ok', { mode: 'boolean' }).notNull().default(true),
    sizeBytes: integer('size_bytes').notNull().default(0),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    createdAtIdx: index('idx_backup_log_created_at').on(table.createdAt)
  })
)

export const customers = sqliteTable(
  'customers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    phone: text('phone').notNull().default(''),
    balanceInt: integer('balance_int').notNull().default(0),
    deletedAt: text('deleted_at'),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    deletedAtIdx: index('idx_customers_deleted_at').on(table.deletedAt)
  })
)

export const suppliers = sqliteTable(
  'suppliers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    phone: text('phone').notNull().default(''),
    balanceInt: integer('balance_int').notNull().default(0),
    deletedAt: text('deleted_at'),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    deletedAtIdx: index('idx_suppliers_deleted_at').on(table.deletedAt)
  })
)

export const items = sqliteTable(
  'items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    sku: text('sku').notNull().unique(),
    name: text('name').notNull(),
    unit: text('unit').notNull(),
    currentQtyInt: integer('current_qty_int').notNull().default(0),
    minQtyInt: integer('min_qty_int').notNull().default(0),
    avgCostInt: integer('avg_cost_int').notNull().default(0),
    deletedAt: text('deleted_at'),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    lowStockIdx: index('idx_items_low_stock').on(
      table.deletedAt,
      table.currentQtyInt,
      table.minQtyInt
    )
  })
)

export const orders = sqliteTable(
  'orders',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderNumber: text('order_number').notNull().unique(),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id),
    department: text('department').notNull(),
    status: text('status').notNull(),
    totalAmountInt: integer('total_amount_int').notNull().default(0),
    totalCostInt: integer('total_cost_int').notNull().default(0),
    createdAt: text('created_at').notNull(),
    deletedAt: text('deleted_at')
  },
  (table) => ({
    customerIdIdx: index('idx_orders_customer_id').on(table.customerId),
    statusIdx: index('idx_orders_status').on(table.status),
    departmentIdx: index('idx_orders_department').on(table.department),
    createdAtIdx: index('idx_orders_created_at').on(table.createdAt)
  })
)

export const invoices = sqliteTable(
  'invoices',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    invoiceNumber: text('invoice_number').notNull().unique(),
    orderId: integer('order_id').references(() => orders.id),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id),
    status: text('status').notNull(),
    totalAmountInt: integer('total_amount_int').notNull().default(0),
    paidAmountInt: integer('paid_amount_int').notNull().default(0),
    issuedAt: text('issued_at').notNull(),
    dueDate: text('due_date').notNull()
  },
  (table) => ({
    orderIdIdx: index('idx_invoices_order_id').on(table.orderId),
    customerIdIdx: index('idx_invoices_customer_id').on(table.customerId),
    statusIssuedIdx: index('idx_invoices_status_issued').on(table.status, table.issuedAt)
  })
)

export const stockMovements = sqliteTable(
  'stock_movements',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => items.id),
    orderId: integer('order_id').references(() => orders.id),
    movementType: text('movement_type').notNull(),
    qtyInt: integer('qty_int').notNull(),
    unitCostInt: integer('unit_cost_int').notNull(),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    itemIdIdx: index('idx_stock_movements_item_id').on(table.itemId),
    orderIdIdx: index('idx_stock_movements_order_id').on(table.orderId),
    typeDateIdx: index('idx_stock_movements_type_date').on(table.movementType, table.createdAt),
    createdAtIdx: index('idx_stock_movements_created_at').on(table.createdAt)
  })
)

export const productionLogs = sqliteTable(
  'production_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id),
    workerName: text('worker_name').notNull(),
    department: text('department').notNull(),
    piecesCompleted: integer('pieces_completed').notNull().default(0),
    hoursWorkedInt: integer('hours_worked_int').notNull().default(0),
    pieceRateInt: integer('piece_rate_int').notNull().default(0),
    workDate: text('work_date').notNull()
  },
  (table) => ({
    orderIdIdx: index('idx_production_logs_order_id').on(table.orderId),
    workDateIdx: index('idx_production_logs_work_date').on(table.workDate),
    deptDateIdx: index('idx_production_logs_dept_date').on(table.department, table.workDate)
  })
)

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id').references(() => users.id),
    action: text('action').notNull(),
    tableName: text('table_name').notNull(),
    recordId: text('record_id').notNull(),
    oldJson: text('old_json'),
    newJson: text('new_json'),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    userIdIdx: index('idx_audit_log_user_id').on(table.userId),
    createdAtIdx: index('idx_audit_log_created_at').on(table.createdAt)
  })
)

export const productionOrders = sqliteTable(
  'production_orders',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderNumber: text('order_number').notNull().unique(),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id),
    department: text('department').notNull(),
    status: text('status').notNull(), // new | in_progress | completed | delivered | cancelled
    startDate: text('start_date').notNull(),
    dueDate: text('due_date').notNull(),
    qty: integer('qty').notNull(),
    estimatedCostInt: integer('estimated_cost_int').notNull().default(0),
    actualCostInt: integer('actual_cost_int').notNull().default(0),
    sellingPriceInt: integer('selling_price_int').notNull().default(0),
    profitInt: integer('profit_int').notNull().default(0),
    profitMarginPctInt: integer('profit_margin_pct_int').notNull().default(0), // x10000
    deletedAt: text('deleted_at'),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    customerIdx: index('idx_prod_orders_customer').on(table.customerId),
    deptStatusIdx: index('idx_prod_orders_dept_status').on(table.department, table.status),
    createdAtIdx: index('idx_prod_orders_created_at').on(table.createdAt)
  })
)

export const orderCostLines = sqliteTable(
  'order_cost_lines',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    productionOrderId: integer('production_order_id')
      .notNull()
      .references(() => productionOrders.id),
    category: text('category').notNull(),
    description: text('description').notNull(),
    estimatedInt: integer('estimated_int').notNull().default(0),
    actualInt: integer('actual_int').notNull().default(0)
  },
  (table) => ({
    orderIdx: index('idx_order_cost_lines_order').on(table.productionOrderId)
  })
)

export const sewingOrderDetails = sqliteTable(
  'sewing_order_details',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    productionOrderId: integer('production_order_id')
      .notNull()
      .unique()
      .references(() => productionOrders.id),
    mode: text('mode').notNull(), // own | cmt
    garmentModel: text('garment_model').notNull(),
    fabricMetersPerPieceInt: integer('fabric_meters_per_piece_int').notNull().default(0),
    fabricCostPerMeterInt: integer('fabric_cost_per_meter_int').notNull().default(0),
    wastePctInt: integer('waste_pct_int').notNull().default(0),
    accessoriesPerPieceInt: integer('accessories_per_piece_int').notNull().default(0),
    sewingLaborPerPieceInt: integer('sewing_labor_per_piece_int').notNull().default(0),
    overheadPerPieceInt: integer('overhead_per_piece_int').notNull().default(0)
  }
)

export const silkscreenOrderDetails = sqliteTable('silkscreen_order_details', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  productionOrderId: integer('production_order_id')
    .notNull()
    .unique()
    .references(() => productionOrders.id),
  designName: text('design_name').notNull(),
  colorCount: integer('color_count').notNull(),
  frameSizeFactorInt: integer('frame_size_factor_int').notNull().default(1000),
  inkPricePerKgInt: integer('ink_price_per_kg_int').notNull().default(0),
  inkGramsPerPieceInt: integer('ink_grams_per_piece_int').notNull().default(0),
  screenSetupPriceInt: integer('screen_setup_price_int').notNull().default(0),
  chemCostPerPieceInt: integer('chem_cost_per_piece_int').notNull().default(0),
  wastePctInt: integer('waste_pct_int').notNull().default(0)
})

export const dtfOrderDetails = sqliteTable('dtf_order_details', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  productionOrderId: integer('production_order_id')
    .notNull()
    .unique()
    .references(() => productionOrders.id),
  jobName: text('job_name').notNull(),
  rollWidthCm: integer('roll_width_cm').notNull(),
  linearMetersInt: integer('linear_meters_int').notNull(),
  filmPricePerMeterInt: integer('film_price_per_meter_int').notNull().default(0),
  powderCostPerMeterInt: integer('powder_cost_per_meter_int').notNull().default(0),
  inkCostPerMeterInt: integer('ink_cost_per_meter_int').notNull().default(0),
  wastePctInt: integer('waste_pct_int').notNull().default(0)
})

export const accounts = sqliteTable('accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  accountType: text('account_type').notNull(), // asset | liability | revenue | expense
  balanceInt: integer('balance_int').notNull().default(0)
})

export const journalEntries = sqliteTable(
  'journal_entries',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    entryNumber: text('entry_number').notNull().unique(),
    description: text('description').notNull(),
    referenceType: text('reference_type').notNull(),
    referenceId: text('reference_id').notNull(),
    posted: integer('posted', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    refIdx: index('idx_journal_ref').on(table.referenceType, table.referenceId)
  })
)

export const journalLines = sqliteTable(
  'journal_lines',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    journalEntryId: integer('journal_entry_id')
      .notNull()
      .references(() => journalEntries.id),
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id),
    debitInt: integer('debit_int').notNull().default(0),
    creditInt: integer('credit_int').notNull().default(0)
  },
  (table) => ({
    entryIdx: index('idx_journal_lines_entry').on(table.journalEntryId),
    accountIdx: index('idx_journal_lines_account').on(table.accountId)
  })
)

export const invoicePayments = sqliteTable(
  'invoice_payments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    invoiceId: integer('invoice_id')
      .notNull()
      .references(() => invoices.id),
    amountInt: integer('amount_int').notNull(),
    method: text('method').notNull(), // cash | bank
    paidAt: text('paid_at').notNull()
  },
  (table) => ({
    invoiceIdx: index('idx_invoice_payments_inv').on(table.invoiceId)
  })
)

export const employees = sqliteTable(
  'employees',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    code: text('code').notNull().unique(),
    fullName: text('full_name').notNull(),
    department: text('department').notNull(),
    payType: text('pay_type').notNull(), // monthly | piecework | hourly
    baseSalaryOrRateInt: integer('base_salary_or_rate_int').notNull().default(0),
    deletedAt: text('deleted_at'),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    deletedIdx: index('idx_employees_deleted').on(table.deletedAt)
  })
)

export const payrollRuns = sqliteTable(
  'payroll_runs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    month: text('month').notNull(), // YYYY-MM
    employeeId: integer('employee_id')
      .notNull()
      .references(() => employees.id),
    baseAmountInt: integer('base_amount_int').notNull().default(0),
    pieceworkAmountInt: integer('piecework_amount_int').notNull().default(0),
    overtimeAmountInt: integer('overtime_amount_int').notNull().default(0),
    deductionsInt: integer('deductions_int').notNull().default(0),
    netPayInt: integer('net_pay_int').notNull().default(0),
    createdAt: text('created_at').notNull()
  },
  (table) => ({
    monthIdx: index('idx_payroll_month').on(table.month),
    empIdx: index('idx_payroll_employee').on(table.employeeId)
  })
)
