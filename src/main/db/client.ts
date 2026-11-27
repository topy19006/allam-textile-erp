import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema'

export type AppDb = BetterSQLite3Database<typeof schema>

export interface DbContext {
  sqlite: Database.Database
  db: AppDb
}

export function openDatabase(dbPath: string): DbContext {
  const sqlite = new Database(dbPath)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  sqlite.pragma('synchronous = NORMAL')
  sqlite.pragma('temp_store = MEMORY')

  const db = drizzle(sqlite, { schema })
  return { sqlite, db }
}

/**
 * Ensures all tables and performance indexes exist.
 */
export function ensureSchemaAndIndexes(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT '',
      min TEXT,
      max TEXT,
      is_example INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS roles (
      name TEXT PRIMARY KEY,
      label_ar TEXT NOT NULL,
      can_view_cost INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL REFERENCES roles(name),
      password_hash TEXT NOT NULL,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS backup_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file_path TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      integrity_ok INTEGER NOT NULL DEFAULT 1,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_backup_log_created_at ON backup_log(created_at);

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      balance_int INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customers_deleted_at ON customers(deleted_at);

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      balance_int INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_suppliers_deleted_at ON suppliers(deleted_at);

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      unit TEXT NOT NULL,
      current_qty_int INTEGER NOT NULL DEFAULT 0,
      min_qty_int INTEGER NOT NULL DEFAULT 0,
      avg_cost_int INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_items_low_stock ON items(deleted_at, current_qty_int, min_qty_int);

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      department TEXT NOT NULL,
      status TEXT NOT NULL,
      total_amount_int INTEGER NOT NULL DEFAULT 0,
      total_cost_int INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_department ON orders(department);
    CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      order_id INTEGER REFERENCES orders(id),
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      status TEXT NOT NULL,
      total_amount_int INTEGER NOT NULL DEFAULT 0,
      paid_amount_int INTEGER NOT NULL DEFAULT 0,
      issued_at TEXT NOT NULL,
      due_date TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_invoices_order_id ON invoices(order_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_customer_id ON invoices(customer_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_status_issued ON invoices(status, issued_at);

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES items(id),
      order_id INTEGER REFERENCES orders(id),
      movement_type TEXT NOT NULL,
      qty_int INTEGER NOT NULL,
      unit_cost_int INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stock_movements_item_id ON stock_movements(item_id);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_order_id ON stock_movements(order_id);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_type_date ON stock_movements(movement_type, created_at);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at ON stock_movements(created_at);

    CREATE TABLE IF NOT EXISTS production_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id),
      worker_name TEXT NOT NULL,
      department TEXT NOT NULL,
      pieces_completed INTEGER NOT NULL DEFAULT 0,
      hours_worked_int INTEGER NOT NULL DEFAULT 0,
      piece_rate_int INTEGER NOT NULL DEFAULT 0,
      work_date TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_production_logs_order_id ON production_logs(order_id);
    CREATE INDEX IF NOT EXISTS idx_production_logs_work_date ON production_logs(work_date);
    CREATE INDEX IF NOT EXISTS idx_production_logs_dept_date ON production_logs(department, work_date);

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      table_name TEXT NOT NULL,
      record_id TEXT NOT NULL,
      old_json TEXT,
      new_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON audit_log(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log(created_at);

    CREATE TABLE IF NOT EXISTS production_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      department TEXT NOT NULL,
      status TEXT NOT NULL,
      start_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      qty INTEGER NOT NULL,
      estimated_cost_int INTEGER NOT NULL DEFAULT 0,
      actual_cost_int INTEGER NOT NULL DEFAULT 0,
      selling_price_int INTEGER NOT NULL DEFAULT 0,
      profit_int INTEGER NOT NULL DEFAULT 0,
      profit_margin_pct_int INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_prod_orders_customer ON production_orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_prod_orders_dept_status ON production_orders(department, status);
    CREATE INDEX IF NOT EXISTS idx_prod_orders_created_at ON production_orders(created_at);

    CREATE TABLE IF NOT EXISTS order_cost_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_order_id INTEGER NOT NULL REFERENCES production_orders(id),
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      estimated_int INTEGER NOT NULL DEFAULT 0,
      actual_int INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_order_cost_lines_order ON order_cost_lines(production_order_id);

    CREATE TABLE IF NOT EXISTS sewing_order_details (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_order_id INTEGER NOT NULL UNIQUE REFERENCES production_orders(id),
      mode TEXT NOT NULL,
      garment_model TEXT NOT NULL,
      fabric_meters_per_piece_int INTEGER NOT NULL DEFAULT 0,
      fabric_cost_per_meter_int INTEGER NOT NULL DEFAULT 0,
      waste_pct_int INTEGER NOT NULL DEFAULT 0,
      accessories_per_piece_int INTEGER NOT NULL DEFAULT 0,
      sewing_labor_per_piece_int INTEGER NOT NULL DEFAULT 0,
      overhead_per_piece_int INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS silkscreen_order_details (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_order_id INTEGER NOT NULL UNIQUE REFERENCES production_orders(id),
      design_name TEXT NOT NULL,
      color_count INTEGER NOT NULL,
      frame_size_factor_int INTEGER NOT NULL DEFAULT 1000,
      ink_price_per_kg_int INTEGER NOT NULL DEFAULT 0,
      ink_grams_per_piece_int INTEGER NOT NULL DEFAULT 0,
      screen_setup_price_int INTEGER NOT NULL DEFAULT 0,
      chem_cost_per_piece_int INTEGER NOT NULL DEFAULT 0,
      waste_pct_int INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS dtf_order_details (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_order_id INTEGER NOT NULL UNIQUE REFERENCES production_orders(id),
      job_name TEXT NOT NULL,
      roll_width_cm INTEGER NOT NULL,
      linear_meters_int INTEGER NOT NULL,
      film_price_per_meter_int INTEGER NOT NULL DEFAULT 0,
      powder_cost_per_meter_int INTEGER NOT NULL DEFAULT 0,
      ink_cost_per_meter_int INTEGER NOT NULL DEFAULT 0,
      waste_pct_int INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      account_type TEXT NOT NULL,
      balance_int INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_number TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      reference_type TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      posted INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_journal_ref ON journal_entries(reference_type, reference_id);

    CREATE TABLE IF NOT EXISTS journal_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      journal_entry_id INTEGER NOT NULL REFERENCES journal_entries(id),
      account_id INTEGER NOT NULL REFERENCES accounts(id),
      debit_int INTEGER NOT NULL DEFAULT 0,
      credit_int INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines(journal_entry_id);
    CREATE INDEX IF NOT EXISTS idx_journal_lines_account ON journal_lines(account_id);

    CREATE TABLE IF NOT EXISTS invoice_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id),
      amount_int INTEGER NOT NULL,
      method TEXT NOT NULL,
      paid_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_invoice_payments_inv ON invoice_payments(invoice_id);

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      department TEXT NOT NULL,
      pay_type TEXT NOT NULL,
      base_salary_or_rate_int INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_employees_deleted ON employees(deleted_at);

    CREATE TABLE IF NOT EXISTS payroll_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      base_amount_int INTEGER NOT NULL DEFAULT 0,
      piecework_amount_int INTEGER NOT NULL DEFAULT 0,
      overtime_amount_int INTEGER NOT NULL DEFAULT 0,
      deductions_int INTEGER NOT NULL DEFAULT 0,
      net_pay_int INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_payroll_month ON payroll_runs(month);
    CREATE INDEX IF NOT EXISTS idx_payroll_employee ON payroll_runs(employee_id);
  `)
}
