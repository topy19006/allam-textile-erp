import Decimal from 'decimal.js'

Decimal.set({ rounding: Decimal.ROUND_HALF_UP, precision: 28 })

export const MONEY_SCALE = 10000
export const QTY_SCALE = 1000

/**
 * Convert a human-readable money value (e.g. 125.50 EGP) to scaled integer (x10000).
 */
export function toMoneyInt(value: Decimal.Value): number {
  return new Decimal(value)
    .times(MONEY_SCALE)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber()
}

/**
 * Convert scaled integer (x10000) back to Decimal money value.
 */
export function fromMoneyInt(scaled: number): Decimal {
  return new Decimal(scaled).div(MONEY_SCALE)
}

/**
 * Format scaled money integer to fixed 2-decimal string with Western digits.
 */
export function formatMoney(scaled: number, decimals = 2): string {
  return fromMoneyInt(scaled).toFixed(decimals, Decimal.ROUND_HALF_UP)
}

/**
 * Convert a human-readable quantity (e.g. 12.345 kg/m) to scaled integer (x1000).
 */
export function toQtyInt(value: Decimal.Value): number {
  return new Decimal(value)
    .times(QTY_SCALE)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber()
}

/**
 * Convert scaled integer (x1000) back to Decimal quantity.
 */
export function fromQtyInt(scaled: number): Decimal {
  return new Decimal(scaled).div(QTY_SCALE)
}

/**
 * Format scaled quantity integer to fixed decimal string.
 */
export function formatQty(scaled: number, decimals = 2): string {
  return fromQtyInt(scaled).toFixed(decimals, Decimal.ROUND_HALF_UP)
}

/**
 * Multiply scaled quantity (x1000) by scaled unit price (x10000) and return scaled money (x10000).
 */
export function multiplyQtyByMoney(qtyInt: number, unitPriceInt: number): number {
  return fromQtyInt(qtyInt)
    .times(fromMoneyInt(unitPriceInt))
    .times(MONEY_SCALE)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber()
}

/**
 * Sum an array of scaled integers safely using Decimal.
 */
export function sumScaled(values: readonly number[]): number {
  let acc = new Decimal(0)
  for (const v of values) {
    acc = acc.plus(v)
  }
  return acc.toNumber()
}
