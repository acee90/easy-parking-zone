import { describe, expect, it } from 'vitest'
import { isConfirmedFree, isUnconfirmedFree } from './free-parking'

const free = { isFree: true, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0 }
const lot = (id: string, type = '노외', pricing = free) => ({ id, type, pricing })

describe('무료 표기의 근거', () => {
  it('공공데이터의 노상·노외 무료만 단언한다', () => {
    expect(isConfirmedFree(lot('152-1-000001', '노상'))).toBe(true)
    expect(isUnconfirmedFree(lot('152-1-000001', '노상'))).toBe(false)
  })

  it('부설과 지도 서비스 출처는 조건 확인으로 둔다', () => {
    for (const l of [lot('152-1-000001', '부설'), lot('KA-1'), lot('MODU-1', '부설')]) {
      expect(isConfirmedFree(l)).toBe(false)
      expect(isUnconfirmedFree(l)).toBe(true)
    }
  })

  it('요금표가 함께 있으면 어느 쪽도 아니다', () => {
    const l = lot('152-1-000001', '노외', { ...free, baseFee: 1000 })
    expect(isConfirmedFree(l)).toBe(false)
    expect(isUnconfirmedFree(l)).toBe(false)
  })
})
