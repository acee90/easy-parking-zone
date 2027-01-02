// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INITIAL_LOT_LINKS, type LotLink, LotLinkList } from './LotLinkList'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, params }: { children: ReactNode; params: { slug: string } }) => (
    <a href={`/wiki/${params.slug}`}>{children}</a>
  ),
}))

const lot = (id: string, fee: number | null, free = false): LotLink => ({
  id,
  name: `주차장${id}`,
  address: '서울 강남구',
  facts: '노외 · 10면',
  fee,
  feeText: fee === null ? '요금 정보 없음' : `${fee}원`,
  free,
  unconfirmedFree: false,
})
const visible = () => screen.getAllByRole('listitem').map((li) => li.textContent?.slice(0, 4))

describe('LotLinkList', () => {
  afterEach(cleanup)
  const many = Array.from({ length: INITIAL_LOT_LINKS + 5 }, (_, i) => lot(`L${i}`, 1000))

  it('접힌 곳도 서버 HTML에는 상세 링크로 남는다', () => {
    const html = renderToString(<LotLinkList viewKey="ssr" lots={many} />)
    expect(html.match(/href="\/wiki\//g)).toHaveLength(many.length)
  })

  it('20곳만 먼저 보이고, 펼친 상태는 다시 와도 남는다', () => {
    const { unmount } = render(<LotLinkList viewKey="fold" lots={many} />)
    expect(visible()).toHaveLength(INITIAL_LOT_LINKS)
    fireEvent.click(screen.getByRole('button', { name: '나머지 5곳 더 보기' }))
    expect(visible()).toHaveLength(many.length)
    unmount()
    render(<LotLinkList viewKey="fold" lots={many} />)
    expect(visible()).toHaveLength(many.length)
  })

  it('싼 순은 요금을 모르는 곳을 뒤에 두고, 무료만 거른다', () => {
    render(
      <LotLinkList
        viewKey="sort"
        lots={[lot('A', null), lot('B', 3000), lot('C', 0, true), lot('D', 500)]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '싼 순' }))
    expect(visible()).toEqual(['주차장C', '주차장D', '주차장B', '주차장A'])
    fireEvent.click(screen.getByRole('button', { name: '무료 1곳' }))
    expect(visible()).toEqual(['주차장C'])
  })
})
