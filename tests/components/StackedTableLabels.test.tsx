// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { act, render, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { labelStackedTables, StackedTableLabels } from '@/components/ui/StackedTableLabels'

function table(rows: string[][]) {
  return (
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Course</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row[0]}>
            {row.map((cell, i) => (
              <td key={i}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

describe('stacked tables on phones', () => {
  it('labels each cell with its column header, and only inside .stack-table', () => {
    const { container } = render(
      <>
        <div className="stack-table">{table([['Asha', 'Python', 'Edit']])}</div>
        <div>{table([['Ravi', 'Java', 'Edit']])}</div>
      </>,
    )
    labelStackedTables(container)
    const [stacked, plain] = container.querySelectorAll('tbody')
    expect([...stacked.querySelectorAll('td')].map((td) => td.getAttribute('data-label'))).toEqual([
      'Name',
      'Course',
      '',
    ])
    expect(plain.querySelector('td')?.hasAttribute('data-label')).toBe(false)
  })

  it('labels rows that render later', async () => {
    let addRow = () => {}
    function Grows() {
      const [rows, setRows] = useState([['Asha', 'Python', 'Edit']])
      addRow = () => setRows((r) => [...r, ['Ravi', 'Java', 'Edit']])
      return <div className="stack-table">{table(rows)}</div>
    }
    const { container } = render(
      <>
        <Grows />
        <StackedTableLabels />
      </>,
    )
    act(() => addRow())
    await waitFor(() => expect(container.querySelectorAll('td[data-label="Course"]')).toHaveLength(2))
  })
})
