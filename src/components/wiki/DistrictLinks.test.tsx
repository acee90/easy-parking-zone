import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { DistrictLinks } from './DistrictLinks'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, params }: { children: ReactNode; params: { district: string } }) => (
    <a href={`/wiki/region/x/${params.district}`}>{children}</a>
  ),
}))

it('많은 순 8곳만 먼저 보이고, 접힌 시군구도 HTML에 링크로 남는다', () => {
  const districts = Array.from({ length: 12 }, (_, i) => ({ name: `D${i}구`, count: 12 - i }))
  const html = renderToString(<DistrictLinks title="t" region="x" districts={districts} />)
  const [first, folded] = html.split('<details')
  expect(first.match(/<a /g)).toHaveLength(8)
  expect(folded.match(/<a /g)).toHaveLength(4)
  expect(folded).not.toContain('open=""')
})
