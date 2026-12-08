import { describe, expect, it } from 'vitest'
import { parseListQuery } from '@/modules/shared/list-query'

describe('parseListQuery page size', () => {
  it('uses 25 unless a list asks for another default', () => {
    expect(parseListQuery({}).pageSize).toBe(25)
    expect(parseListQuery({}, 15).pageSize).toBe(15)
    expect(parseListQuery({}, 15).pagination).toMatchObject({ pageSize: 15, offset: 0, limit: 15 })
  })

  it('lets the URL override the default', () => {
    expect(parseListQuery({ pageSize: '50' }, 15).pageSize).toBe(50)
    expect(parseListQuery({ page: '3', pageSize: '10' }, 15).pagination.offset).toBe(20)
  })
})
