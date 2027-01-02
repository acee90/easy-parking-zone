import { Link } from '@tanstack/react-router'
import { makeParkingSlug } from '@/lib/slug'

export interface LotLink {
  id: string
  name: string
  address: string
  /** '노외 · 98면 · 기본 10분 100원'처럼 아는 값만 이은 문구 */
  facts: string
}

/** 주차장 이름·주소·요금을 한 줄씩 보여 주는 상세 링크 목록 */
export function LotLinkList({ lots }: { lots: LotLink[] }) {
  return (
    <ul className="divide-y divide-zinc-100 overflow-hidden rounded-[10px] bg-white">
      {lots.map((lot) => (
        <li key={lot.id}>
          <Link
            to="/wiki/$slug"
            params={{ slug: makeParkingSlug(lot.name, lot.id) }}
            className="block break-keep px-5 py-3 transition-colors [overflow-wrap:anywhere] hover:bg-zinc-50"
          >
            <span className="block text-[15px] font-semibold">{lot.name}</span>
            <span className="block text-sm text-muted-foreground">{lot.address}</span>
            {lot.facts && <span className="block text-sm tabular-nums">{lot.facts}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
