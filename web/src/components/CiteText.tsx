import { parseCitations } from '../lib/format'

interface CiteTextProps {
  text: string | null | undefined
  activeReviewId?: string | null
  onSelectCitation?: (reviewId: string) => void
}

export function CiteText({ text, activeReviewId, onSelectCitation }: CiteTextProps) {
  const segments = parseCitations(text)
  return (
    <>
      {segments.map((seg, i) =>
        seg.type === 'text' ? (
          <span key={i}>{seg.value}</span>
        ) : (
          <button
            key={i}
            type="button"
            className={`cite-btn${activeReviewId === seg.reviewId ? ' is-selected' : ''}`}
            data-review-id={seg.reviewId}
            aria-label={`Inspect source review r${seg.reviewId}`}
            onClick={() => onSelectCitation?.(seg.reviewId)}
          >
            [r{seg.reviewId}]
          </button>
        ),
      )}
    </>
  )
}
