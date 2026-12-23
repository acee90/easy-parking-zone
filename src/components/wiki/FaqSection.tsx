import { ChevronDown } from 'lucide-react'
import { SectionShell } from '@/components/wiki/SectionShell'
import { generateFaqItems } from '@/lib/faq-generator'
import type { ParkingLot } from '@/types/parking'

interface FaqSectionProps {
  lot: ParkingLot
  relatedLots: ParkingLot[]
}

export function FaqSection({ lot, relatedLots }: FaqSectionProps) {
  const items = generateFaqItems(lot, relatedLots)
  if (items.length < 3) return null
  // 제목마다 되풀이되는 주차장 이름은 화면에서 뺀다
  const short = (question: string) => {
    const rest = question.startsWith(lot.name) ? question.slice(lot.name.length).trim() : question
    return rest.replace(/^은 /, '')
  }

  return (
    <SectionShell title="자주 묻는 질문">
      <div className="divide-y divide-zinc-100 break-keep">
        {items.map((item) => (
          <details key={item.question} className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2.5 text-[17px] font-semibold leading-[1.45] text-ink [&::-webkit-details-marker]:hidden">
              {short(item.question)}
              <ChevronDown
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
              />
            </summary>
            <p className="m-0 pb-3.5 text-[17px] leading-[1.6] text-ink-2">{item.answer}</p>
          </details>
        ))}
      </div>
    </SectionShell>
  )
}
