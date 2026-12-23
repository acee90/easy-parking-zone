import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { makeParkingSlug } from '@/lib/slug'

/** 주차장 상세페이지로 가는 이름. 손가락으로 누를 높이와, 눌러도 된다는 화살표를 늘 갖춘다 */
export function GuideLotLink({ id, name }: { id: string; name: string }) {
  return (
    <h3 className="m-0 text-[18px] font-bold leading-[1.4]">
      <Link
        to="/wiki/$slug"
        params={{ slug: makeParkingSlug(name, id) }}
        className="-my-2 inline-flex min-h-11 items-center gap-0.5 py-2 text-ink hover:text-primary"
      >
        {name}
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
      </Link>
    </h3>
  )
}
