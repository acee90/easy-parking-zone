import { describe, expect, it } from 'vitest'
import { getStoredDifficultyNotes } from './stored-difficulty-notes'

describe('getStoredDifficultyNotes', () => {
  it('요약과 방문 팁에서 난이도 문장만 남기고 저장일을 붙인다', () => {
    expect(
      getStoredDifficultyNotes({
        aiSummary:
          '회전 램프가 좁아 초보운전자는 주의가 필요합니다. 쇼핑몰과 연결되어 있습니다. 30분 이후 10분당 1,000원입니다.',
        aiTipVisit: '주말 오후에는 진입 대기가 깁니다.',
        aiSummaryUpdatedAt: '2026-08-03 01:02:03',
      }),
    ).toEqual({
      text: '회전 램프가 좁아 초보운전자는 주의가 필요합니다. 주말 오후에는 진입 대기가 깁니다.',
      savedOn: '2026-08-03',
    })
  })

  it.each([
    '통로가 넓고 주차요금은 무료입니다.',
    '진입이 쉽고 3시간까지 할인됩니다.',
    '입구는 22시에 닫힙니다.',
    '입구 높이 제한은 2.3m입니다.',
    '넓은 편이며 24시간 이용할 수 있습니다.',
  ])('공식 안내와 어긋날 수 있는 문장은 난이도 내용이 섞여도 뺀다: %s', (aiSummary) => {
    expect(getStoredDifficultyNotes({ aiSummary })).toBeNull()
  })

  it('저장된 글이 없거나 비어 있으면 아무것도 보여 주지 않는다', () => {
    expect(getStoredDifficultyNotes({})).toBeNull()
    expect(getStoredDifficultyNotes({ aiSummary: 'null', aiTipVisit: ' ' })).toBeNull()
  })

  it('같은 문장은 한 번만, 저장일을 모르면 null로 둔다', () => {
    expect(
      getStoredDifficultyNotes({
        aiSummary: '통로가 좁습니다.',
        aiTipVisit: '통로가 좁습니다.',
      }),
    ).toEqual({ text: '통로가 좁습니다.', savedOn: null })
  })
})
