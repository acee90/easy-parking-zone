import { describe, expect, it } from 'vitest'
import { type RecentReviewRow, shortArea, toRecentReviews } from './recent-reviews'

const row = (over: Partial<RecentReviewRow>): RecentReviewRow => ({
  id: 1,
  parking_lot_id: 'KA-1',
  overall_score: 5,
  comment: null,
  created_at: '2026-11-30 02:41:28',
  name: '안말 공영주차장',
  address: '서울특별시 강동구 풍성로45길 11',
  ...over,
})

describe('toRecentReviews', () => {
  it('같은 주차장은 가장 새 후기 하나만 남기고 개수를 맞춘다', () => {
    const rows = [
      row({ id: 3 }),
      row({ id: 2 }),
      row({ id: 1, parking_lot_id: 'KA-2' }),
      row({ id: 0, parking_lot_id: 'KA-3' }),
    ]
    expect(toRecentReviews(rows, 2).map((r) => r.id)).toEqual([3, 1])
  })

  it('날짜는 한국 시간으로, 빈 글은 null 로 바꾼다', () => {
    const [review] = toRecentReviews([row({ created_at: '2026-11-30 16:00:00', comment: ' ' })], 1)
    expect(review.date).toBe('2026-12-01')
    expect(review.comment).toBeNull()
  })
})

describe('shortArea', () => {
  it('시·도를 짧게 줄이고 시·군·구까지만 적는다', () => {
    expect(shortArea('강원특별자치도 강릉시 주문진읍 주문리')).toBe('강원 강릉시')
    expect(shortArea('경기 용인시 수지구 포은대로 552')).toBe('경기 용인시')
    expect(shortArea('세종특별자치시 한누리대로')).toBe('세종')
    expect(shortArea(null)).toBe('')
  })
})
