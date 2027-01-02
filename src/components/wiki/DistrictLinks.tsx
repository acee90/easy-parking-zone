import { Link } from '@tanstack/react-router'

/** 지역 안의 시군구 주차장 목록으로 가는 링크 */
export function DistrictLinks({
  title,
  region,
  districts,
}: {
  title: string
  region: string
  districts: { name: string; count: number }[]
}) {
  if (districts.length === 0) return null
  return (
    <nav aria-label={title} className="rounded-[10px] bg-white px-5 py-5">
      <h2 className="text-xl font-bold">{title}</h2>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        {districts.map(({ name, count }) => (
          <li key={name}>
            <Link
              to="/wiki/region/$region/$district"
              params={{ region, district: name }}
              className="inline-block py-1 text-sm font-semibold text-primary hover:underline"
            >
              {name}{' '}
              <span className="font-normal tabular-nums text-muted-foreground">
                {count.toLocaleString()}곳
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
