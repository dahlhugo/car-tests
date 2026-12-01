import { Link, createFileRoute } from '@tanstack/react-router'
import { useState, type CSSProperties } from 'react'
import { CiteText } from '../components/CiteText'
import { getCompareDataFn, getModelsIndexFn } from '../lib/queries'
import { TOPIC_LABELS, type CompareDepthLevel } from '../lib/types'

const COMPARE_DEPTHS: ReadonlyArray<readonly [CompareDepthLevel, string]> = [
  ['tldr', 'TL;DR'],
  ['short', 'Short'],
  ['detailed', 'Detailed'],
]

const VALID_COMPARE_DEPTHS = new Set<string>(['tldr', 'short', 'detailed'])

interface CompareSearch {
  models?: string
  depth?: CompareDepthLevel
}

export const Route = createFileRoute('/compare')({
  validateSearch: (search: Record<string, unknown>): CompareSearch => {
    const rawModels = typeof search.models === 'string' ? search.models : undefined
    const rawDepth = typeof search.depth === 'string' ? search.depth : undefined
    return {
      models: rawModels || undefined,
      depth:
        rawDepth && VALID_COMPARE_DEPTHS.has(rawDepth)
          ? (rawDepth as CompareDepthLevel)
          : undefined,
    }
  },
  loaderDeps: ({ search }) => ({ models: search.models }),
  loader: async ({ deps }) => {
    const [modelsIndex, compare] = await Promise.all([
      getModelsIndexFn(),
      getCompareDataFn({ data: { models: deps.models } }),
    ])
    return { modelsIndex, ...compare }
  },
  head: () => ({
    meta: [{ title: 'Compare Models — CarReviews' }],
  }),
  component: ComparePage,
})

function ComparePage() {
  const { modelsIndex, dossiers, selectedSlugs, allReviewsMap } = Route.useLoaderData()
  const search = Route.useSearch()
  const activeDepth: CompareDepthLevel = search.depth ?? 'short'
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null)

  const inspectedReview = selectedReviewId ? allReviewsMap[selectedReviewId] : null
  const colsStyle = { '--cols': dossiers.length } as CSSProperties

  return (
    <main className="compare-shell">
      <header className="compare-header">
        <div>
          <h1>Model Comparison</h1>
          <p className="compare-sub">
            Side-by-side quote-verified consensus, measured tests, manufacturer claims, and topic
            sentiment.
          </p>
        </div>

        <div className="compare-controls">
          <div className="depth-seg" role="tablist" aria-label="Comparison detail level">
            {COMPARE_DEPTHS.map(([key, label]) => (
              <Link
                key={key}
                to="/compare"
                search={{
                  models: selectedSlugs.join(',') || undefined,
                  depth: key,
                }}
                className={`seg-btn${activeDepth === key ? ' is-active' : ''}`}
                role="tab"
                aria-selected={activeDepth === key}
              >
                {label}
              </Link>
            ))}
          </div>

          <div className="model-picker">
            {modelsIndex.map((m) => {
              const isSelected = selectedSlugs.includes(m.slug)
              const nextSlugs = isSelected
                ? selectedSlugs.filter((s) => s !== m.slug)
                : [...selectedSlugs, m.slug]
              return (
                <Link
                  key={m.slug}
                  to="/compare"
                  search={{
                    models: nextSlugs.join(',') || undefined,
                    depth: activeDepth,
                  }}
                  className={`picker-chip${isSelected ? ' is-selected' : ''}`}
                >
                  {m.name}
                </Link>
              )
            })}
          </div>
        </div>
      </header>

      {dossiers.length === 0 ? (
        <div className="empty-state">
          <p>Select at least one car model above to compare.</p>
        </div>
      ) : (
        <>
          {inspectedReview && (
            <div id="compare-quote-bar" className="compare-quote-bar" aria-live="polite">
              <div className="qi-src">
                <span className="qi-id">[r{inspectedReview.id}]</span>{' '}
                <span>
                  {inspectedReview.publication} ({inspectedReview.market})
                </span>
              </div>
              <div className="qi-trim">
                {inspectedReview.trim}
                {inspectedReview.score && inspectedReview.score_scale
                  ? ` · ${inspectedReview.score}/${inspectedReview.score_scale}`
                  : ''}
              </div>
              <blockquote className="qi-quote">
                {inspectedReview.quotes.length > 0
                  ? `“${inspectedReview.quotes[0].quote_en}”`
                  : inspectedReview.summary_tldr_en}
              </blockquote>
              {inspectedReview.url && (
                <a
                  className="ext-link qi-link"
                  href={inspectedReview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Read original at {inspectedReview.publication} ↗
                </a>
              )}
            </div>
          )}

          <section className="compare-section">
            <h2 className="compare-sec-title">Consensus Summary ({activeDepth.toUpperCase()})</h2>
            <div className="compare-grid" style={colsStyle}>
              {dossiers.map((d) => {
                const sm = d.overall_summaries[activeDepth]
                return (
                  <article className="compare-col" key={d.slug}>
                    <div className="cc-head">
                      <Link className="cc-name" to="/models/$slug" params={{ slug: d.slug }}>
                        {d.name}
                      </Link>
                      <span className="cc-meta">
                        {d.review_count} reviews · {d.available_markets.join(', ')}
                      </span>
                    </div>
                    {sm ? (
                      <p className="cc-prose">
                        <CiteText
                          text={sm.text}
                          activeReviewId={selectedReviewId}
                          onSelectCitation={setSelectedReviewId}
                        />
                      </p>
                    ) : (
                      <p className="empty-note">No {activeDepth} summary stored.</p>
                    )}
                  </article>
                )
              })}
            </div>
          </section>

          <section className="compare-section">
            <h2 className="compare-sec-title">Publication-Measured Tests</h2>
            <div className="compare-grid" style={colsStyle}>
              {dossiers.map((d) => (
                <div className="compare-col" key={d.slug}>
                  {d.measured.length > 0 ? (
                    <dl className="spec-dl">
                      {d.measured.slice(0, 6).map((m) => (
                        <div className="spec-row" key={m.id}>
                          <dt>
                            {m.label}{' '}
                            <span className="spec-cond">
                              {m.conditions || m.publication}{' '}
                              <CiteText
                                text={`[r${m.review_id}]`}
                                activeReviewId={selectedReviewId}
                                onSelectCitation={setSelectedReviewId}
                              />
                            </span>
                          </dt>
                          <dd>
                            {m.value} {m.unit}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="empty-note">No verified measured tests recorded.</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="compare-section">
            <h2 className="compare-sec-title">Manufacturer Claims (WLTP / Spec — Kept Separate)</h2>
            <div className="compare-grid" style={colsStyle}>
              {dossiers.map((d) => (
                <div className="compare-col" key={d.slug}>
                  {d.claimed.length > 0 ? (
                    <dl className="spec-dl is-claim">
                      {d.claimed.slice(0, 6).map((c) => (
                        <div className="spec-row" key={c.id}>
                          <dt>
                            {c.label}{' '}
                            <span className="spec-cond">
                              {c.trim || c.publication}{' '}
                              <CiteText
                                text={`[r${c.review_id}]`}
                                activeReviewId={selectedReviewId}
                                onSelectCitation={setSelectedReviewId}
                              />
                            </span>
                          </dt>
                          <dd>
                            {c.value} {c.unit}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="empty-note">No manufacturer claims recorded.</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="compare-section">
            <h2 className="compare-sec-title">Topic-by-Topic Verified Sentiment</h2>
            <div className="topic-matrix">
              {TOPIC_LABELS.map(([tKey, tLabel]) => (
                <div className="matrix-row" style={colsStyle} key={tKey}>
                  <div className="matrix-topic">{tLabel}</div>
                  {dossiers.map((d) => {
                    const tData = d.topics.find((t) => t.key === tKey)
                    return (
                      <div className="matrix-cell" key={d.slug}>
                        <div className="mc-top">
                          <span
                            className={`sentiment-badge${
                              tData && tData.avg_sentiment !== null && tData.avg_sentiment < 0
                                ? ' is-neg'
                                : tData && tData.avg_sentiment !== null && tData.avg_sentiment > 0
                                  ? ' is-pos'
                                  : ''
                            }`}
                          >
                            {tData?.avg_display ?? '—'}
                          </span>
                          <span className="mc-count">{tData?.count ?? 0} findings</span>
                        </div>
                        {tData && tData.findings.length > 0 ? (
                          <p className="mc-snippet">
                            {tData.findings[0].text_en}{' '}
                            <CiteText
                              text={`[r${tData.findings[0].review_id}]`}
                              activeReviewId={selectedReviewId}
                              onSelectCitation={setSelectedReviewId}
                            />
                          </p>
                        ) : (
                          <p className="empty-note">No verified data</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  )
}
