import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { openDatabase, ensureSchemaAndIndexes } from '@main/db/client'
import { seedDatabaseIfEmpty } from '@main/db/seed'
import {
  createAndIssueInvoice,
  listJournalEntries,
  postBalancedJournalEntry,
  recordInvoicePayment,
  reverseInvoice
} from '@main/modules/accounting/service'
import { formatMoney } from '@shared/money'

describe('Phase 5: Invoices & Accounting', () => {
  let tempDir: string
  let dbPath: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'allam-phase5-'))
    dbPath = join(tempDir, 'allam.db')
    const { sqlite } = openDatabase(dbPath)
    ensureSchemaAndIndexes(sqlite)
    seedDatabaseIfEmpty(sqlite)
    sqlite.close()
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('rejects unbalanced journal entries', () => {
    const { sqlite } = openDatabase(dbPath)
    expect(() =>
      postBalancedJournalEntry(sqlite, {
        entryNumber: 'JE-BAD',
        description: 'bad',
        referenceType: 'test',
        referenceId: '1',
        lines: [
          { accountCode: '1100', debitInt: 10000, creditInt: 0 },
          { accountCode: '4100', debitInt: 0, creditInt: 5000 }
        ]
      })
    ).toThrow(/غير متوازن/)
    sqlite.close()
  })

  it('issues invoice, records payment, posts balanced journals, and reverses immutably', () => {
    const { sqlite } = openDatabase(dbPath)

    const inv = createAndIssueInvoice(sqlite, 1, {
      invoiceNumber: 'INV-P5-001',
      customerId: 1,
      totalAmount: 1000,
      dueDate: '2026-12-30'
    })
    expect(inv.status).toBe('issued')
    expect(formatMoney(inv.remainingInt)).toBe('1000.00')

    const afterPay = recordInvoicePayment(sqlite, 1, {
      invoiceId: inv.id,
      amount: 400,
      method: 'cash'
    })
    expect(formatMoney(afterPay.paidAmountInt)).toBe('400.00')
    expect(formatMoney(afterPay.remainingInt)).toBe('600.00')

    const reversed = reverseInvoice(sqlite, 1, inv.id)
    expect(reversed.status).toBe('reversed')

    // Cannot reverse twice or pay reversed invoice
    expect(() => reverseInvoice(sqlite, 1, inv.id)).toThrow(/معكوسة/)
    expect(() =>
      recordInvoicePayment(sqlite, 1, { invoiceId: inv.id, amount: 100, method: 'cash' })
    ).toThrow(/غير مصدرة أو معكوسة/)

    const journals = listJournalEntries(sqlite)
    expect(journals.length).toBeGreaterThanOrEqual(3)
    for (const j of journals) {
      expect(j.totalDebitInt).toBe(j.totalCreditInt)
    }

    sqlite.close()
  })
})
