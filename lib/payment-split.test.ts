import { describe, expect, it } from 'vitest'
import {
  addRow,
  balanceLast,
  editAmount,
  editRow,
  paiseOf,
  removeRow,
  rupeeText,
  shareEvenly,
  splitParts,
  splitSummary,
  startSplit,
  type SplitRow,
} from './payment-split'

const amounts = (rows: SplitRow[]) => rows.map((row) => row.amount)
const methods = (rows: SplitRow[]) => rows.map((row) => row.method)
const row = (method: string, amount: string, reference = ''): SplitRow => ({
  key: `${method}-${amount}`,
  method,
  amount,
  reference,
})

describe('reading an amount', () => {
  it('turns typed rupees into whole paise, and refuses anything else', () => {
    expect(paiseOf('3000')).toBe(300000)
    expect(paiseOf(' 3000.5 ')).toBe(300050)
    expect(paiseOf('0.1') + paiseOf('0.2')).toBe(paiseOf('0.3'))
    expect(paiseOf('')).toBe(0)
    expect(paiseOf('1.234')).toBeNaN()
    expect(paiseOf('-5')).toBeNaN()
    expect(paiseOf('1e3')).toBeNaN()
    expect(paiseOf('abc')).toBeNaN()
  })

  it('writes paise back as rupees', () => {
    expect(rupeeText(300000)).toBe('3000')
    expect(rupeeText(300050)).toBe('3000.5')
    expect(rupeeText(5)).toBe('0.05')
  })
})

describe('starting a split', () => {
  it('shares the amount equally between cash and the method that was picked', () => {
    const rows = startSplit(6000, 'UPI')
    expect(methods(rows)).toEqual(['UPI', 'Cash'])
    expect(amounts(rows)).toEqual(['3000', '3000'])
    expect(methods(startSplit(6000, 'Cash'))).toEqual(['Cash', 'UPI'])
  })

  it('gives the odd paisa to the first row, so the rows still add up', () => {
    expect(amounts(startSplit(1000.01, 'UPI'))).toEqual(['500.01', '500'])
    expect(amounts(startSplit(0.03, 'UPI'))).toEqual(['0.02', '0.01'])
  })

  it('starts empty when there is no amount yet', () => {
    expect(amounts(startSplit(0, 'UPI'))).toEqual(['', ''])
  })

  it('shares between any number of rows', () => {
    const rows = [row('Cash', ''), row('UPI', ''), row('Card', '')]
    expect(amounts(shareEvenly(rows, 1000))).toEqual(['333.34', '333.33', '333.33'])
  })
})

describe('typing in a split', () => {
  it('typing the first amount fills the last: 3,000 cash makes the other 3,000', () => {
    const rows = editAmount(startSplit(6000, 'Cash'), 0, '2500', 6000)
    expect(amounts(rows)).toEqual(['2500', '3500'])
  })

  it('typing the last amount leaves the others alone', () => {
    const rows = editAmount(startSplit(6000, 'Cash'), 1, '1000', 6000)
    expect(amounts(rows)).toEqual(['3000', '1000'])
  })

  it('leaves nothing negative: more than the total empties the last row', () => {
    const rows = editAmount(startSplit(6000, 'Cash'), 0, '7000', 6000)
    expect(amounts(rows)).toEqual(['7000', ''])
  })

  it('with three methods, editing an earlier row re-balances only the last', () => {
    const rows = editAmount([row('Cash', '2000'), row('UPI', '2000'), row('Card', '2000')], 0, '1000', 6000)
    expect(amounts(rows)).toEqual(['1000', '2000', '3000'])
  })

  it('re-balances when the payment amount itself changes', () => {
    expect(amounts(balanceLast(startSplit(6000, 'Cash'), 5000))).toEqual(['3000', '2000'])
    expect(amounts(balanceLast([row('Cash', '300')], 5000))).toEqual(['300'])
  })

  it('changing a method or reference keeps the amounts', () => {
    const rows = editRow(startSplit(6000, 'Cash'), 1, { method: 'Card', reference: 'POS-1' })
    expect(methods(rows)).toEqual(['Cash', 'Card'])
    expect(rows[1].reference).toBe('POS-1')
    expect(amounts(rows)).toEqual(['3000', '3000'])
  })
})

describe('adding and removing a method', () => {
  it('adds a method not used yet, with whatever is still unallocated', () => {
    const rows = addRow([row('Cash', '2000'), row('UPI', '2000')], 6000)
    expect(methods(rows)).toEqual(['Cash', 'UPI', 'Bank Transfer'])
    expect(rows[2].amount).toBe('2000')
  })

  it('adds an empty row when everything is already allocated', () => {
    expect(addRow(startSplit(6000, 'Cash'), 6000)[2].amount).toBe('')
  })

  it('stops at five, and may repeat a method once all five are in use', () => {
    let rows = startSplit(6000, 'Cash')
    for (let i = 0; i < 3; i++) rows = addRow(rows, 6000)
    expect(rows).toHaveLength(5)
    expect(new Set(methods(rows)).size).toBe(5)
    expect(addRow(rows, 6000)).toBe(rows)
  })

  it('removing a row gives its amount to the last row', () => {
    const rows = removeRow([row('Cash', '1000'), row('UPI', '2000'), row('Card', '3000')], 1, 6000)
    expect(methods(rows)).toEqual(['Cash', 'Card'])
    expect(amounts(rows)).toEqual(['1000', '5000'])
  })
})

describe('checking a split before it is sent', () => {
  it('passes when the methods add up to the payment', () => {
    expect(splitSummary(startSplit(6000, 'Cash'), 6000)).toEqual({
      allocatedPaise: 600000,
      remainingPaise: 0,
      error: null,
    })
  })

  it('adds 0.1 and 0.2 up to 0.3', () => {
    expect(splitSummary([row('Cash', '0.1'), row('UPI', '0.2')], 0.3).error).toBeNull()
  })

  it('says how much is still to allocate, and how much too much', () => {
    expect(splitSummary([row('Cash', '3000'), row('UPI', '2000')], 6000)).toMatchObject({
      remainingPaise: 100000,
      error: '₹1,000 is still to be allocated.',
    })
    expect(splitSummary([row('Cash', '4000'), row('UPI', '3000')], 6000)).toMatchObject({
      remainingPaise: -100000,
      error: 'The methods add up to ₹1,000 more than the payment.',
    })
    expect(splitSummary([row('Cash', '3000'), row('UPI', '2999.5')], 6000).error).toBe(
      '₹0.50 is still to be allocated.',
    )
  })

  it('wants every method to have an amount', () => {
    expect(splitSummary([row('Cash', '6000'), row('UPI', '')], 6000).error).toBe(
      'Enter an amount above ₹0 for every payment method.',
    )
    expect(splitSummary([row('Cash', '6000'), row('UPI', '0')], 6000).error).toContain('above ₹0')
    expect(splitSummary([row('Cash', '6000'), row('UPI', 'abc')], 6000).error).toContain('above ₹0')
  })

  it('wants at least two methods, and references of at most 100 characters', () => {
    expect(splitSummary([row('Cash', '6000')], 6000).error).toContain('at least two')
    expect(splitSummary([row('Cash', '3000', 'x'.repeat(101)), row('UPI', '3000')], 6000).error).toContain(
      '100 characters',
    )
    expect(splitSummary([row('Cash', '3000', 'x'.repeat(100)), row('UPI', '3000')], 6000).error).toBeNull()
  })
})

describe('what is sent', () => {
  it('sends rupees, trimmed references, and leaves out an empty reference', () => {
    expect(splitParts([row('Cash', '3000'), row('UPI', '2999.5', ' UTR-9 ')])).toEqual([
      { method: 'Cash', amount: 3000 },
      { method: 'UPI', amount: 2999.5, transactionId: 'UTR-9' },
    ])
  })
})
