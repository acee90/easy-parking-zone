import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { latBandSql } from './geo-sql'

describe('latBandSql', () => {
  it('범위에 걸친 띠를 양 끝까지 포함한다', () => {
    expect(latBandSql('p.lat', 37.495, 37.515)).toBe(
      'CAST(p.lat * 100 AS INTEGER) IN (3749,3750,3751)',
    )
  })

  it('숫자가 아니거나 지나치게 넓은 범위는 거부한다', () => {
    expect(() => latBandSql('lat', Number.NaN, 37)).toThrow()
    expect(() => latBandSql('lat', 33, 39)).toThrow()
  })

  it('인덱스 식과 조회 식이 같다 — 다르면 인덱스를 타지 않는다', () => {
    const migration = readFileSync('migrations/0061_query_indexes.sql', 'utf8')
    const expression = latBandSql('lat', 37, 37).replace(/ IN .*/, '')
    expect(migration).toContain(`parking_lots(${expression}, lng)`)
  })
})
