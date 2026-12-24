import { expect, test } from 'vitest'
import { toCsv } from '../src/admin/csv'

test('quotes cells and keeps numbers as numbers', () => {
  expect(toCsv([['קבוצה "א"', 4.5, null]])).toBe('"קבוצה ""א""","4.5",""')
})
test('disarms names that Excel would run as formulas', () => {
  expect(toCsv([['=HYPERLINK("x")', '@a', '-1', -1]])).toBe('"\'=HYPERLINK(""x"")","\'@a","\'-1","-1"')
})
