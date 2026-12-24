type Cell = string | number | null | undefined

/** Quotes a cell, and disarms text that Excel would run as a formula. */
function toCell(value: Cell): string {
  const text = String(value ?? '')
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

export const toCsv = (rows: Cell[][]): string => rows.map((row) => row.map(toCell).join(',')).join('\r\n')
