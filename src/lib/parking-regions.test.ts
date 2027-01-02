import { describe, expect, it } from 'vitest'
import { addressWithinArea, getDistrictForAddress, shortLocality } from './parking-regions'

describe('주소의 시군구', () => {
  it('지역과 시군구를 함께 찾고, 시군구가 없으면 null', () => {
    expect(getDistrictForAddress('경상북도 경주시 황남동 1')).toEqual({
      region: '경북',
      district: '경주시',
    })
    expect(getDistrictForAddress('세종특별자치시 보람동 748')).toBeNull()
    expect(getDistrictForAddress(null)).toBeNull()
  })

  it('같은 이름의 주차장을 구분할 위치를 만든다', () => {
    expect(shortLocality('광주광역시 동구 산수동 1-2')).toBe('광주 동구 산수동')
    expect(shortLocality('경기도 성남시 분당구 정자동 1')).toBe('성남시 분당구 정자동')
    expect(shortLocality('인천광역시 중구 참외전로 100')).toBe('인천 중구 참외전로')
    expect(shortLocality('세종특별자치시 보람동 748')).toBe('세종 보람동')
    expect(shortLocality('주소 미상')).toBe('')
  })
})

it('목록 주소에서 제목과 겹치는 지역·시군구를 뺀다', () => {
  expect(addressWithinArea('서울특별시 강남구 대치동 78-25')).toBe('대치동 78-25')
  expect(addressWithinArea('경기 성남시 분당구 정자동 1')).toBe('분당구 정자동 1')
  expect(addressWithinArea('세종특별자치시 한솔동로')).toBe('한솔동로')
  expect(addressWithinArea('서울 강남구')).toBe('서울 강남구')
})
