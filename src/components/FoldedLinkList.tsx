import { ChevronRight } from 'lucide-react'

interface LinkItem {
  href: string
  name: string
  note: string
}

function Rows({ items }: { items: LinkItem[] }) {
  return (
    <ul className="m-0 list-none divide-y divide-zinc-100 p-0">
      {items.map((item) => (
        <li key={item.href}>
          <a
            href={item.href}
            className="group flex min-h-14 items-center gap-3 py-3 break-keep [overflow-wrap:anywhere]"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[17px] font-bold leading-[1.4] text-ink group-hover:text-primary">
                {item.name}
              </span>
              <span className="text-[14px] leading-[1.55] text-ink-2">{item.note}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
          </a>
        </li>
      ))}
    </ul>
  )
}

/** 긴 링크 목록. 앞의 몇 개만 펼쳐 두고 나머지는 접는다. 접힌 링크도 문서에는 그대로 있다 */
export function FoldedLinkList({ items, initial = 3 }: { items: LinkItem[]; initial?: number }) {
  const rest = items.slice(initial)
  return (
    <div className="flex flex-col divide-y divide-zinc-100">
      <Rows items={items.slice(0, initial)} />
      {rest.length > 0 && (
        <details className="group/fold">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-1 text-[14px] font-semibold text-ink-2 hover:text-primary group-open/fold:border-b group-open/fold:border-zinc-100 [&::-webkit-details-marker]:hidden">
            <span className="group-open/fold:hidden">나머지 {rest.length}곳 더 보기</span>
            <span className="hidden group-open/fold:inline">접기</span>
            <ChevronRight
              aria-hidden="true"
              className="size-4 rotate-90 group-open/fold:-rotate-90"
            />
          </summary>
          <Rows items={rest} />
        </details>
      )}
    </div>
  )
}
