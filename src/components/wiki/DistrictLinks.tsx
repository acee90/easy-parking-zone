import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

interface District {
  name: string
  count: number
}

/** 먼저 보여 주는 수. 경기는 시군구가 30곳이 넘어 아래 내용을 밀어낸다 */
const INITIAL_DISTRICTS = 8

function LinkList({ region, districts }: { region: string; districts: District[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-x-5 p-0 sm:grid-cols-4">
      {districts.map(({ name, count }) => (
        <li key={name}>
          <Link
            to="/wiki/region/$region/$district"
            params={{ region, district: name }}
            className="flex min-h-11 items-center gap-1 text-[15px] font-semibold text-primary hover:underline"
          >
            {name}{' '}
            <span className="font-normal tabular-nums text-muted-foreground">
              {count.toLocaleString()}곳
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** 지역 안의 시군구 주차장 목록으로 가는 링크. districts는 주차장이 많은 순서로 받는다 */
export function DistrictLinks({
  title,
  region,
  districts,
}: {
  title: string
  region: string
  districts: District[]
}) {
  if (districts.length === 0) return null
  const rest = districts.slice(INITIAL_DISTRICTS)
  return (
    <nav aria-label={title} className="rounded-[10px] bg-white px-5 py-5">
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      <LinkList region={region} districts={districts.slice(0, INITIAL_DISTRICTS)} />
      {rest.length > 0 && (
        <details className="group/fold">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-[14px] font-semibold text-ink-2 hover:text-primary [&::-webkit-details-marker]:hidden">
            <span className="group-open/fold:hidden">나머지 {rest.length}곳 더 보기</span>
            <span className="hidden group-open/fold:inline">접기</span>
            <ChevronRight
              aria-hidden="true"
              className="size-4 rotate-90 group-open/fold:-rotate-90"
            />
          </summary>
          <LinkList region={region} districts={rest} />
        </details>
      )}
    </nav>
  )
}
