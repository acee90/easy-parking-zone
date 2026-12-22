import type { StoredDifficultyNotes } from '@/lib/stored-difficulty-notes'

/** 공식 안내와 섞여 읽히지 않도록 제목과 출처를 따로 둔다 */
export function StoredDifficultyNotesSection({ notes }: { notes: StoredDifficultyNotes }) {
  const savedOn = notes.savedOn ? ` (${notes.savedOn} 저장)` : ''

  return (
    <section aria-labelledby="stored-difficulty-title">
      <h2 id="stored-difficulty-title" className="text-[17px] font-extrabold text-ink">
        주차 난이도 참고
      </h2>
      <p className="mt-2">{notes.text}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        예전에 모은 블로그 글과 후기를 AI가 요약해 저장한 글입니다{savedOn}. 공식 안내가 아니며 지금
        현장과 다를 수 있습니다.
      </p>
    </section>
  )
}
