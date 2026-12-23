import { describe, expect, it } from 'vitest'
import { getApproachPoints } from './approach-points'

const kinds = (aiSummary: string, aiTipVisit?: string) =>
  getApproachPoints({ aiSummary, aiTipVisit }).map((p) => p.kind)

describe('getApproachPoints', () => {
  it('분명하게 말한 점만 뽑는다', () => {
    expect(
      kinds(
        '특히 급격한 90도 커브와 좁은 통로 구조로 진입이 어렵습니다.',
        '주말 오후에는 만차가 잦습니다.',
      ),
    ).toEqual(['spiral', 'narrowAisle', 'crowded'])
    expect(kinds('진입로가 매우 넓고 출차가 편리합니다.')).toEqual(['wideEntry'])
  })

  it('부정문과 모른다는 문장, 걸어가는 길 이야기는 뽑지 않는다', () => {
    expect(kinds('진입로가 좁지 않습니다.')).toEqual([])
    expect(kinds('비기계식 평면 주차장입니다.')).toEqual([])
    expect(kinds('기계식 구조가 아닌 평면 주차장입니다.')).toEqual([])
    expect(kinds('진입 난이도, 주차면 넓이, 통로 모두 높은 점수를 받습니다.')).toEqual([])
    expect(kinds('총 258대의 넓은 주차면수를 갖췄습니다.')).toEqual([])
    expect(kinds('주차장에서 절까지는 계단과 가파른 보행로를 거칩니다.')).toEqual([])
    expect(kinds('좁은 진입로에 대한 후기는 확인되지 않았습니다.')).toEqual([])
  })

  it('사람이 확인한 점을 앞에 세우고 같은 종류는 한 번만 적는다', () => {
    const points = getApproachPoints(
      { aiSummary: '진입로가 골뱅이 구간입니다. 통로가 좁아 조심해야 합니다.' },
      { kind: 'spiral', topic: '나선형 진입로' },
    )
    expect(points.map((p) => p.label)).toEqual(['나선형 진입로', '좁은 통로'])
  })

  it('넓다와 좁다가 함께 나오면 둘 다 버린다', () => {
    expect(kinds('진입로가 넓습니다. 다만 입구가 좁습니다.')).toEqual([])
  })
})
