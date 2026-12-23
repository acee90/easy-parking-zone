import { describe, expect, it } from 'vitest'
import type { ParkingLot } from '@/types/parking'
import { hourlyFee, isMechanicalParking, isStreetParking, medianHourlyFee } from './hourly-fee'

const lot = (id: string, pricing: Partial<ParkingLot['pricing']>, type = '노외') =>
  ({
    id,
    name: id,
    type,
    pricing: { isFree: false, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0, ...pricing },
  }) as ParkingLot

describe('hourlyFee', () => {
  it('요금표가 있으면 1시간 요금과 규칙을 준다', () => {
    const r = hourlyFee(
      lot('135-1-1', { baseTime: 30, baseFee: 1000, extraTime: 10, extraFee: 500, dailyMax: 9000 }),
    )
    expect(r.fee).toBe(2500)
    expect(r.text).toBe('2,500원')
    expect(r.detail).toBe('30분 1,000원, 이후 10분마다 500원 · 하루 최대 9,000원')
  })

  it('1시간 요금만 아는 곳은 값만 쓴다', () => {
    expect(hourlyFee(lot('MODU-1', { baseTime: 60, baseFee: 6000 }))).toEqual({
      fee: 6000,
      text: '6,000원',
      detail: undefined,
    })
  })

  it('계산할 수 없으면 지어내지 않고 아는 값과 이유를 준다', () => {
    expect(hourlyFee(lot('KA-1', { baseTime: 30, baseFee: 1000 }))).toEqual({
      fee: null,
      text: '30분 1,000원',
      detail: '이후 요금 정보 없음',
    })
    // 처음 1시간이 0원이고 그 뒤를 모르면 0원으로 앞세우지 않는다
    expect(hourlyFee(lot('MODU-2', { baseTime: 60, baseFee: 0 })).fee).toBeNull()
    expect(hourlyFee(lot('MODU-3', {})).text).toBe('요금 정보 없음')
    expect(hourlyFee(lot('MODU-4', { isFree: true })).text).toBe('무료 표기')
  })

  it('확인된 무료만 0원이다', () => {
    expect(hourlyFee(lot('135-1-2', { isFree: true }))).toEqual({ fee: 0, text: '무료' })
  })
})

describe('medianHourlyFee', () => {
  const paid = (fee: number) => lot('MODU-9', { baseTime: 60, baseFee: fee })
  it('유료이고 계산되는 곳만 세고, 3곳 미만이면 말하지 않는다', () => {
    expect(medianHourlyFee([paid(1000), paid(3000)])).toBeNull()
    expect(medianHourlyFee([paid(6000), paid(1000), paid(3000), lot('MODU-8', {})])).toEqual({
      fee: 3000,
      count: 3,
    })
  })
})

it('모두의주차장이 부설로 넣은 노상 공영도 노상으로 본다', () => {
  expect(isStreetParking({ name: '뚝섬역 노상 공영 주차장', type: '부설' })).toBe(true)
  expect(isStreetParking({ name: '빌딩 주차장', type: '부설' })).toBe(false)
})

it('기계식은 이름이나 비고에 적힌 곳만 표시한다', () => {
  expect(isMechanicalParking({ name: '영준빌딩 기계식 주차장' })).toBe(true)
  expect(isMechanicalParking({ name: '토로스 주차타워' })).toBe(true)
  expect(isMechanicalParking({ name: '공릉동 노외(구기계식)주차장' })).toBe(false)
  expect(isMechanicalParking({ name: '부산기계공고 공영 주차장' })).toBe(false)
})
