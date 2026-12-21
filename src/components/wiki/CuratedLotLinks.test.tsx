import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CuratedLotLinks } from './CuratedLotLinks'

describe('CuratedLotLinks', () => {
  it('서버 렌더 HTML에 상세 링크가 a 태그로 들어간다', () => {
    const html = renderToString(
      <CuratedLotLinks
        title="서울 방문 전 확인한 주차장"
        description="설명"
        lots={[{ id: 'A', name: '가 주차장', path: '/wiki/가-A', note: '요약', region: '서울' }]}
      />,
    )
    expect(html).toContain('href="/wiki/가-A"')
    expect(html).toContain('가 주차장')
  })

  it('목록이 비면 아무것도 그리지 않는다', () => {
    expect(renderToString(<CuratedLotLinks title="t" description="d" lots={[]} />)).toBe('')
  })
})
