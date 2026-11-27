import type Database from 'better-sqlite3'
import { canViewCostAndProfit, type UserRole } from '@shared/constants'
import type { ReportCellValue, ReportColumn, ReportRequest, ReportResult } from '@shared/contracts'
import { multiplyQtyByMoney, sumScaled } from '@shared/money'

export function generateReport(
  sqlite: Database.Database,
  role: UserRole,
  req: ReportRequest
): ReportResult {
  const showCost = canViewCostAndProfit(role)
  const deptFilter = req.department ? ' AND o.department = @department ' : ''

  switch (req.reportType) {
    case 'profit_by_order': {
      const rows = sqlite
        .prepare(
          `SELECT o.order_number AS orderNumber, c.name AS customerName, o.department,
                  o.total_amount_int AS revenueInt, o.total_cost_int AS costInt, o.created_at AS createdAt
           FROM orders o
           INNER JOIN customers c ON c.id = o.customer_id
           WHERE o.deleted_at IS NULL AND o.status != 'cancelled'
             AND o.created_at BETWEEN @from AND @to ${deptFilter}
           ORDER BY o.created_at DESC`
        )
        .all({ from: req.from, to: req.to, department: req.department }) as Array<{
        orderNumber: string
        customerName: string
        department: string
        revenueInt: number
        costInt: number
        createdAt: string
      }>

      const columns: ReportColumn[] = [
        { key: 'orderNumber', labelKey: 'reports.col.orderNumber', type: 'text' },
        { key: 'customerName', labelKey: 'reports.col.customer', type: 'text' },
        { key: 'department', labelKey: 'reports.col.department', type: 'text' },
        { key: 'revenueInt', labelKey: 'reports.col.revenue', type: 'money' },
        { key: 'costInt', labelKey: 'reports.col.cost', type: 'money' },
        { key: 'profitInt', labelKey: 'reports.col.profit', type: 'money' },
        { key: 'createdAt', labelKey: 'reports.col.date', type: 'date' }
      ]

      const mapped = rows.map((r) => ({
        orderNumber: r.orderNumber,
        customerName: r.customerName,
        department: r.department,
        revenueInt: r.revenueInt,
        costInt: showCost ? r.costInt : null,
        profitInt: showCost ? r.revenueInt - r.costInt : null,
        createdAt: r.createdAt
      }))

      return {
        reportType: req.reportType,
        columns,
        rows: mapped,
        totals: {
          revenueInt: sumScaled(rows.map((r) => r.revenueInt)),
          costInt: showCost ? sumScaled(rows.map((r) => r.costInt)) : null,
          profitInt: showCost ? sumScaled(rows.map((r) => r.revenueInt - r.costInt)) : null
        },
        redactedCostFields: !showCost
      }
    }

    case 'profit_by_department': {
      const rows = sqlite
        .prepare(
          `SELECT o.department, COUNT(*) AS ordersCount,
                  COALESCE(SUM(o.total_amount_int), 0) AS revenueInt,
                  COALESCE(SUM(o.total_cost_int), 0) AS costInt
           FROM orders o
           WHERE o.deleted_at IS NULL AND o.status != 'cancelled'
             AND o.created_at BETWEEN @from AND @to ${deptFilter}
           GROUP BY o.department`
        )
        .all({ from: req.from, to: req.to, department: req.department }) as Array<{
        department: string
        ordersCount: number
        revenueInt: number
        costInt: number
      }>

      const columns: ReportColumn[] = [
        { key: 'department', labelKey: 'reports.col.department', type: 'text' },
        { key: 'ordersCount', labelKey: 'reports.col.ordersCount', type: 'number' },
        { key: 'revenueInt', labelKey: 'reports.col.revenue', type: 'money' },
        { key: 'costInt', labelKey: 'reports.col.cost', type: 'money' },
        { key: 'profitInt', labelKey: 'reports.col.profit', type: 'money' }
      ]

      const mapped = rows.map((r) => ({
        department: r.department,
        ordersCount: r.ordersCount,
        revenueInt: r.revenueInt,
        costInt: showCost ? r.costInt : null,
        profitInt: showCost ? r.revenueInt - r.costInt : null
      }))

      return {
        reportType: req.reportType,
        columns,
        rows: mapped,
        redactedCostFields: !showCost
      }
    }

    case 'material_consumption': {
      const rows = sqlite
        .prepare(
          `SELECT i.sku, i.name, i.unit,
                  COALESCE(SUM(sm.qty_int), 0) AS consumedQtyInt,
                  COALESCE(AVG(sm.unit_cost_int), i.avg_cost_int) AS avgUnitCostInt
           FROM stock_movements sm
           INNER JOIN items i ON i.id = sm.item_id
           WHERE sm.movement_type = 'out'
             AND sm.created_at BETWEEN @from AND @to
           GROUP BY i.id
           ORDER BY consumedQtyInt DESC`
        )
        .all({ from: req.from, to: req.to }) as Array<{
        sku: string
        name: string
        unit: string
        consumedQtyInt: number
        avgUnitCostInt: number
      }>

      const columns: ReportColumn[] = [
        { key: 'sku', labelKey: 'reports.col.sku', type: 'text' },
        { key: 'name', labelKey: 'reports.col.itemName', type: 'text' },
        { key: 'unit', labelKey: 'reports.col.unit', type: 'text' },
        { key: 'consumedQtyInt', labelKey: 'reports.col.consumedQty', type: 'qty' },
        { key: 'totalCostInt', labelKey: 'reports.col.totalCost', type: 'money' }
      ]

      const mapped = rows.map((r) => ({
        sku: r.sku,
        name: r.name,
        unit: r.unit,
        consumedQtyInt: r.consumedQtyInt,
        totalCostInt: showCost ? multiplyQtyByMoney(r.consumedQtyInt, Math.round(r.avgUnitCostInt)) : null
      }))

      return {
        reportType: req.reportType,
        columns,
        rows: mapped,
        redactedCostFields: !showCost
      }
    }

    case 'inventory_valuation': {
      const rows = sqlite
        .prepare(
          `SELECT sku, name, unit, current_qty_int AS currentQtyInt, avg_cost_int AS avgCostInt
           FROM items
           WHERE deleted_at IS NULL
           ORDER BY name ASC`
        )
        .all() as Array<{
        sku: string
        name: string
        unit: string
        currentQtyInt: number
        avgCostInt: number
      }>

      const columns: ReportColumn[] = [
        { key: 'sku', labelKey: 'reports.col.sku', type: 'text' },
        { key: 'name', labelKey: 'reports.col.itemName', type: 'text' },
        { key: 'unit', labelKey: 'reports.col.unit', type: 'text' },
        { key: 'currentQtyInt', labelKey: 'reports.col.currentQty', type: 'qty' },
        { key: 'avgCostInt', labelKey: 'reports.col.unitCost', type: 'money' },
        { key: 'valuationInt', labelKey: 'reports.col.valuation', type: 'money' }
      ]

      const mapped = rows.map((r) => ({
        sku: r.sku,
        name: r.name,
        unit: r.unit,
        currentQtyInt: r.currentQtyInt,
        avgCostInt: showCost ? r.avgCostInt : null,
        valuationInt: showCost ? multiplyQtyByMoney(r.currentQtyInt, r.avgCostInt) : null
      }))

      return {
        reportType: req.reportType,
        columns,
        rows: mapped,
        totals: {
          valuationInt: showCost
            ? sumScaled(
                rows.map((r) => multiplyQtyByMoney(r.currentQtyInt, r.avgCostInt))
              )
            : null
        },
        redactedCostFields: !showCost
      }
    }

    case 'receivables': {
      const rows = sqlite
        .prepare(
          `SELECT inv.invoice_number AS invoiceNumber, c.name AS customerName,
                  inv.total_amount_int AS totalAmountInt, inv.paid_amount_int AS paidAmountInt,
                  (inv.total_amount_int - inv.paid_amount_int) AS remainingInt,
                  inv.issued_at AS issuedAt, inv.due_date AS dueDate
           FROM invoices inv
           INNER JOIN customers c ON c.id = inv.customer_id
           WHERE inv.status = 'issued' AND inv.total_amount_int > inv.paid_amount_int
             AND inv.issued_at BETWEEN @from AND @to
           ORDER BY inv.due_date ASC`
        )
        .all({ from: req.from, to: req.to }) as Array<{
        invoiceNumber: string
        customerName: string
        totalAmountInt: number
        paidAmountInt: number
        remainingInt: number
        issuedAt: string
        dueDate: string
      }>

      const columns: ReportColumn[] = [
        { key: 'invoiceNumber', labelKey: 'reports.col.invoiceNumber', type: 'text' },
        { key: 'customerName', labelKey: 'reports.col.customer', type: 'text' },
        { key: 'totalAmountInt', labelKey: 'reports.col.total', type: 'money' },
        { key: 'paidAmountInt', labelKey: 'reports.col.paid', type: 'money' },
        { key: 'remainingInt', labelKey: 'reports.col.remaining', type: 'money' },
        { key: 'dueDate', labelKey: 'reports.col.dueDate', type: 'date' }
      ]

      return {
        reportType: req.reportType,
        columns,
        rows: rows as Record<string, ReportCellValue>[],
        totals: {
          remainingInt: sumScaled(rows.map((r) => r.remainingInt))
        },
        redactedCostFields: false
      }
    }

    case 'productivity': {
      const rows = sqlite
        .prepare(
          `SELECT worker_name AS workerName, department,
                  COALESCE(SUM(pieces_completed), 0) AS totalPieces,
                  COALESCE(SUM(hours_worked_int), 0) AS totalHoursInt
           FROM production_logs
           WHERE work_date BETWEEN @from AND @to
           GROUP BY worker_name, department
           ORDER BY totalPieces DESC`
        )
        .all({ from: req.from, to: req.to }) as Array<{
        workerName: string
        department: string
        totalPieces: number
        totalHoursInt: number
      }>

      const columns: ReportColumn[] = [
        { key: 'workerName', labelKey: 'reports.col.worker', type: 'text' },
        { key: 'department', labelKey: 'reports.col.department', type: 'text' },
        { key: 'totalPieces', labelKey: 'reports.col.pieces', type: 'number' },
        { key: 'totalHoursInt', labelKey: 'reports.col.hours', type: 'qty' }
      ]

      return {
        reportType: req.reportType,
        columns,
        rows: rows as Record<string, ReportCellValue>[],
        redactedCostFields: false
      }
    }

    case 'piecework': {
      const rows = sqlite
        .prepare(
          `SELECT pl.worker_name AS workerName, o.order_number AS orderNumber,
                  pl.pieces_completed AS piecesCompleted,
                  pl.piece_rate_int AS pieceRateInt,
                  (pl.pieces_completed * pl.piece_rate_int) AS earnedInt,
                  pl.work_date AS workDate
           FROM production_logs pl
           INNER JOIN orders o ON o.id = pl.order_id
           WHERE pl.work_date BETWEEN @from AND @to
           ORDER BY pl.work_date DESC`
        )
        .all({ from: req.from, to: req.to }) as Array<{
        workerName: string
        orderNumber: string
        piecesCompleted: number
        pieceRateInt: number
        earnedInt: number
        workDate: string
      }>

      const columns: ReportColumn[] = [
        { key: 'workerName', labelKey: 'reports.col.worker', type: 'text' },
        { key: 'orderNumber', labelKey: 'reports.col.orderNumber', type: 'text' },
        { key: 'piecesCompleted', labelKey: 'reports.col.pieces', type: 'number' },
        { key: 'pieceRateInt', labelKey: 'reports.col.pieceRate', type: 'money' },
        { key: 'earnedInt', labelKey: 'reports.col.earned', type: 'money' },
        { key: 'workDate', labelKey: 'reports.col.date', type: 'date' }
      ]

      // Note: piecework wage/rate is hidden from non-authorized roles if needed
      const mapped = rows.map((r) => ({
        workerName: r.workerName,
        orderNumber: r.orderNumber,
        piecesCompleted: r.piecesCompleted,
        pieceRateInt: showCost ? r.pieceRateInt : null,
        earnedInt: showCost ? r.earnedInt : null,
        workDate: r.workDate
      }))

      return {
        reportType: req.reportType,
        columns,
        rows: mapped,
        redactedCostFields: !showCost
      }
    }
  }
}
