import type Database from 'better-sqlite3'
import { writeFile } from 'fs/promises'
import type { AccountDto, InvoiceDto, JournalEntryDto } from '@shared/contracts'
import { formatMoney, toMoneyInt } from '@shared/money'
import { writeAuditLog } from '@main/services/audit'

interface JournalLineInput {
  accountCode: string
  debitInt: number
  creditInt: number
}

function getAccountByCode(sqlite: Database.Database, code: string): AccountDto {
  const row = sqlite
    .prepare(
      `SELECT id, code, name, account_type AS accountType, balance_int AS balanceInt
       FROM accounts WHERE code = ?`
    )
    .get(code) as AccountDto | undefined
  if (!row) throw new Error(`الحساب غير موجود: ${code}`)
  return row
}

export function postBalancedJournalEntry(
  sqlite: Database.Database,
  params: {
    entryNumber: string
    description: string
    referenceType: string
    referenceId: string
    lines: JournalLineInput[]
  }
): number {
  const totalDebit = params.lines.reduce((s, l) => s + l.debitInt, 0)
  const totalCredit = params.lines.reduce((s, l) => s + l.creditInt, 0)
  if (totalDebit <= 0 || totalDebit !== totalCredit) {
    throw new Error('القيد اليومي غير متوازن (المدين لا يساوي الدائن)')
  }

  const nowIso = new Date().toISOString()
  const info = sqlite
    .prepare(
      `INSERT INTO journal_entries (entry_number, description, reference_type, reference_id, posted, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    )
    .run(
      params.entryNumber,
      params.description,
      params.referenceType,
      params.referenceId,
      nowIso
    )
  const entryId = Number(info.lastInsertRowid)

  const insertLine = sqlite.prepare(
    `INSERT INTO journal_lines (journal_entry_id, account_id, debit_int, credit_int)
     VALUES (?, ?, ?, ?)`
  )
  const updateBal = sqlite.prepare(`UPDATE accounts SET balance_int = balance_int + ? WHERE id = ?`)

  for (const line of params.lines) {
    const acc = getAccountByCode(sqlite, line.accountCode)
    insertLine.run(entryId, acc.id, line.debitInt, line.creditInt)
    const delta =
      acc.accountType === 'asset' || acc.accountType === 'expense'
        ? line.debitInt - line.creditInt
        : line.creditInt - line.debitInt
    updateBal.run(delta, acc.id)
  }

  return entryId
}

export function listAccounts(sqlite: Database.Database): AccountDto[] {
  return sqlite
    .prepare(
      `SELECT id, code, name, account_type AS accountType, balance_int AS balanceInt
       FROM accounts ORDER BY code ASC`
    )
    .all() as AccountDto[]
}

export function listInvoices(sqlite: Database.Database): InvoiceDto[] {
  return sqlite
    .prepare(
      `SELECT inv.id, inv.invoice_number AS invoiceNumber, inv.customer_id AS customerId,
              c.name AS customerName, inv.order_id AS orderId, inv.status,
              inv.total_amount_int AS totalAmountInt, inv.paid_amount_int AS paidAmountInt,
              (inv.total_amount_int - inv.paid_amount_int) AS remainingInt,
              inv.issued_at AS issuedAt, inv.due_date AS dueDate
       FROM invoices inv
       INNER JOIN customers c ON c.id = inv.customer_id
       ORDER BY inv.id DESC`
    )
    .all() as InvoiceDto[]
}

export function listJournalEntries(sqlite: Database.Database): JournalEntryDto[] {
  return sqlite
    .prepare(
      `SELECT je.id, je.entry_number AS entryNumber, je.description,
              je.reference_type AS referenceType, je.reference_id AS referenceId,
              je.posted, je.created_at AS createdAt,
              COALESCE(SUM(jl.debit_int), 0) AS totalDebitInt,
              COALESCE(SUM(jl.credit_int), 0) AS totalCreditInt
       FROM journal_entries je
       LEFT JOIN journal_lines jl ON jl.journal_entry_id = je.id
       GROUP BY je.id
       ORDER BY je.id DESC`
    )
    .all() as JournalEntryDto[]
}

export function createAndIssueInvoice(
  sqlite: Database.Database,
  actorUserId: number,
  input: {
    invoiceNumber: string
    customerId: number
    productionOrderId?: number
    totalAmount: number
    dueDate: string
  }
): InvoiceDto {
  const totalAmountInt = toMoneyInt(input.totalAmount)
  const issuedAt = new Date().toISOString().slice(0, 10)

  const invoiceId = sqlite.transaction(() => {
    const cust = sqlite
      .prepare(`SELECT id, name FROM customers WHERE id = ? AND deleted_at IS NULL`)
      .get(input.customerId) as { id: number; name: string } | undefined
    if (!cust) throw new Error('العميل غير موجود')

    const info = sqlite
      .prepare(
        `INSERT INTO invoices (invoice_number, order_id, customer_id, status, total_amount_int, paid_amount_int, issued_at, due_date)
         VALUES (?, ?, ?, 'issued', ?, 0, ?, ?)`
      )
      .run(
        input.invoiceNumber,
        input.productionOrderId ?? null,
        input.customerId,
        totalAmountInt,
        issuedAt,
        input.dueDate
      )
    const id = Number(info.lastInsertRowid)

    sqlite
      .prepare(`UPDATE customers SET balance_int = balance_int + ? WHERE id = ?`)
      .run(totalAmountInt, input.customerId)

    postBalancedJournalEntry(sqlite, {
      entryNumber: `JE-INV-${id}-${Date.now()}`,
      description: `إصدار فاتورة مبيعات رقم ${input.invoiceNumber}`,
      referenceType: 'invoice',
      referenceId: String(id),
      lines: [
        { accountCode: '1200', debitInt: totalAmountInt, creditInt: 0 },
        { accountCode: '4100', debitInt: 0, creditInt: totalAmountInt }
      ]
    })

    writeAuditLog(sqlite, {
      userId: actorUserId,
      action: 'ISSUE_INVOICE',
      tableName: 'invoices',
      recordId: String(id),
      newValue: input
    })

    return id
  })()

  return listInvoices(sqlite).find((i) => i.id === invoiceId)!
}

export function recordInvoicePayment(
  sqlite: Database.Database,
  actorUserId: number,
  input: { invoiceId: number; amount: number; method: 'cash' | 'bank' }
): InvoiceDto {
  const amountInt = toMoneyInt(input.amount)
  const nowIso = new Date().toISOString()

  sqlite.transaction(() => {
    const inv = sqlite
      .prepare(
        `SELECT id, invoice_number AS invoiceNumber, customer_id AS customerId, status,
                total_amount_int AS totalAmountInt, paid_amount_int AS paidAmountInt
         FROM invoices WHERE id = ?`
      )
      .get(input.invoiceId) as
      | {
          id: number
          invoiceNumber: string
          customerId: number
          status: string
          totalAmountInt: number
          paidAmountInt: number
        }
      | undefined

    if (!inv) throw new Error('الفاتورة غير موجودة')
    if (inv.status !== 'issued') throw new Error('لا يمكن التحصيل على فاتورة غير مصدرة أو معكوسة')

    const remaining = inv.totalAmountInt - inv.paidAmountInt
    if (amountInt > remaining) {
      throw new Error('مبلغ التحصيل أكبر من المبلغ المتبقي على الفاتورة')
    }

    sqlite
      .prepare(`INSERT INTO invoice_payments (invoice_id, amount_int, method, paid_at) VALUES (?, ?, ?, ?)`)
      .run(inv.id, amountInt, input.method, nowIso)

    sqlite
      .prepare(`UPDATE invoices SET paid_amount_int = paid_amount_int + ? WHERE id = ?`)
      .run(amountInt, inv.id)

    sqlite
      .prepare(`UPDATE customers SET balance_int = balance_int - ? WHERE id = ?`)
      .run(amountInt, inv.customerId)

    postBalancedJournalEntry(sqlite, {
      entryNumber: `JE-PAY-${inv.id}-${Date.now()}`,
      description: `تحصيل دفعة للفاتورة ${inv.invoiceNumber}`,
      referenceType: 'payment',
      referenceId: String(inv.id),
      lines: [
        { accountCode: '1100', debitInt: amountInt, creditInt: 0 },
        { accountCode: '1200', debitInt: 0, creditInt: amountInt }
      ]
    })

    writeAuditLog(sqlite, {
      userId: actorUserId,
      action: 'RECORD_PAYMENT',
      tableName: 'invoices',
      recordId: String(inv.id),
      newValue: input
    })
  })()

  return listInvoices(sqlite).find((i) => i.id === input.invoiceId)!
}

export function reverseInvoice(
  sqlite: Database.Database,
  actorUserId: number,
  invoiceId: number
): InvoiceDto {
  sqlite.transaction(() => {
    const inv = sqlite
      .prepare(
        `SELECT id, invoice_number AS invoiceNumber, customer_id AS customerId, status,
                total_amount_int AS totalAmountInt, paid_amount_int AS paidAmountInt
         FROM invoices WHERE id = ?`
      )
      .get(invoiceId) as
      | {
          id: number
          invoiceNumber: string
          customerId: number
          status: string
          totalAmountInt: number
          paidAmountInt: number
        }
      | undefined

    if (!inv) throw new Error('الفاتورة غير موجودة')
    if (inv.status !== 'issued') throw new Error('الفاتورة معكوسة بالفعل أو غير مصدرة')

    sqlite.prepare(`UPDATE invoices SET status = 'reversed' WHERE id = ?`).run(inv.id)

    const unpaidInt = inv.totalAmountInt - inv.paidAmountInt
    if (unpaidInt > 0) {
      sqlite
        .prepare(`UPDATE customers SET balance_int = balance_int - ? WHERE id = ?`)
        .run(unpaidInt, inv.customerId)
    }

    postBalancedJournalEntry(sqlite, {
      entryNumber: `JE-REV-${inv.id}-${Date.now()}`,
      description: `إشعار دائن / عكس فاتورة رقم ${inv.invoiceNumber}`,
      referenceType: 'invoice_reversal',
      referenceId: String(inv.id),
      lines: [
        { accountCode: '4100', debitInt: inv.totalAmountInt, creditInt: 0 },
        { accountCode: '1200', debitInt: 0, creditInt: inv.totalAmountInt }
      ]
    })

    writeAuditLog(sqlite, {
      userId: actorUserId,
      action: 'REVERSE_INVOICE',
      tableName: 'invoices',
      recordId: String(inv.id),
      oldValue: { status: inv.status },
      newValue: { status: 'reversed' }
    })
  })()

  return listInvoices(sqlite).find((i) => i.id === invoiceId)!
}

export async function printInvoiceToPdf(invoice: InvoiceDto, filePath: string): Promise<void> {
  const { BrowserWindow } = await import('electron')
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8" />
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: 'Cairo', 'Tahoma', Arial, sans-serif; color: #191c1e; direction: rtl; font-size: 13px; }
  .head { display: flex; justify-content: space-between; border-bottom: 2px solid #00288e; padding-bottom: 10px; margin-bottom: 18px; }
  .brand { font-size: 18px; font-weight: 700; color: #00288e; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { border: 1px solid #c4c5d5; padding: 8px; text-align: right; font-variant-numeric: tabular-nums; }
  th { background: #f2f4f6; }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">ALLAM Textile ERP — فاتورة مبيعات</div>
      <div>رقم الفاتورة: <strong>${invoice.invoiceNumber}</strong></div>
    </div>
    <div>
      <div>تاريخ الإصدار: ${invoice.issuedAt}</div>
      <div>تاريخ الاستحقاق: ${invoice.dueDate}</div>
    </div>
  </div>
  <p>العميل: <strong>${invoice.customerName}</strong> | الحالة: <strong>${invoice.status}</strong></p>
  <table>
    <thead><tr><th>الإجمالي (ج.م)</th><th>المدفوع (ج.م)</th><th>المتبقي (ج.م)</th></tr></thead>
    <tbody><tr>
      <td>${formatMoney(invoice.totalAmountInt)}</td>
      <td>${formatMoney(invoice.paidAmountInt)}</td>
      <td>${formatMoney(invoice.remainingInt)}</td>
    </tr></tbody>
  </table>
</body>
</html>`

  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true })
    await writeFile(filePath, pdf)
  } finally {
    win.destroy()
  }
}
