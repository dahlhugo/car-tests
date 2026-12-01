import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { CiteText } from '../components/CiteText'
import { usePinned } from '../components/PinnedContext'
import { getModelDossierFn } from '../lib/queries'
import { TOPIC_LABEL_MAP, type DepthLevel, type MeasurementItem } from '../lib/types'

const DEPTHS: ReadonlyArray<readonly [DepthLevel, string]> = [
  ['tldr', 'TL;DR Verdict'],
  ['short', 'Short Synthesis'],
  ['detailed', 'Detailed Dossier'],
  ['sources', 'Quotes & Sources'],
]

const VALID_DEPTHS = new Set<string>(['tldr', 'short', 'detailed', 'sources'])

interface DossierSearch {
  depth?: DepthLevel
  topic?: string
  market?: string
}

export const Route = createFileRoute('/models/$slug')({
  validateSearch: (search: Record<string, unknown>): DossierSearch => {
    const rawDepth = typeof search.depth === 'string' ? search.depth : undefined
    const rawTopic = typeof search.topic === 'string' ? search.topic : undefined
    const rawMarket = typeof search.market === 'string' ? search.market : undefined
    return {
      depth: rawDepth && VALID_DEPTHS.has(rawDepth) ? (rawDepth as DepthLevel) : undefined,
      topic: rawTopic && rawTopic in TOPIC_LABEL_MAP ? rawTopic : undefined,
      market: rawMarket || undefined,
    }
  },
  loaderDeps: ({ search }) => ({ market: search.market }),
  loader: async ({ params, deps }) => {
    const dossier = await getModelDossierFn({ data: { slug: params.slug, market: deps.market } })
    if (!dossier) {
      throw notFound()
    }
    return { dossier }
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData?.dossier ? `${loaderData.dossier.name} — CarReviews` : 'CarReviews',
      },
    ],
  }),
  notFoundComponent: () => (
    <main className="empty-state">
      <h1>Model not found</h1>
      <p>
        This model slug is not in Postgres yet. <Link to="/">Return to the latest dossier</Link>.
      </p>
    </main>
  ),
  component: ModelDossierPage,
})

function MeasurementRow({
  item,
  kind,
  activeReviewId,
  onSelectCitation,
}: {
  item: MeasurementItem
  kind: 'measured' | 'claimed'
  activeReviewId: string | null
  onSelectCitation: (id: string) => void
}) {
  return (
    <div className="ledger-row">
      <div className="lr-top">
        <span className="lr-name">{item.label}</span>
        <span className="lr-val">
          {item.value} {item.unit}
        </span>
      </div>
      <div className="scale" aria-hidden="true">
        {kind === 'measured' ? (
          <div className="tick-m" style={{ width: `${item.bar_pct}%` }} />
        ) : (
          <div className="tick-c" style={{ left: `${item.bar_pct}%` }} />
        )}
      </div>
      <div className="lr-note">
        <span>
          {kind === 'measured' ? item.conditions || item.publication : item.trim || item.publication}{' '}
          <CiteText
            text={`[r${item.review_id}]`}
            activeReviewId={activeReviewId}
            onSelectCitation={onSelectCitation}
          />
        </span>
        <span>{kind === 'measured' ? 'Measured' : 'Claim only'}</span>
      </div>
    </div>
  )
}

function ModelDossierPage() {
  const { dossier } = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { pinned, togglePin } = usePinned()

  const activeDepth: DepthLevel = search.depth ?? 'short'
  const activeTopic = search.topic ?? ''

  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(
    dossier.reviews[0] ? String(dossier.reviews[0].id) : null,
  )
  const [inspectorFlash, setInspectorFlash] = useState(false)

  useEffect(() => {
    setSelectedReviewId(dossier.reviews[0] ? String(dossier.reviews[0].id) : null)
  }, [dossier.slug, dossier.active_market])

  const inspectedReview =
    (selectedReviewId && dossier.reviews_map[selectedReviewId]) || dossier.reviews[0] || null
  const isPinned = pinned.includes(dossier.slug)

  function handleSelectCitation(reviewId: string) {
    if (!dossier.reviews_map[reviewId]) return
    setSelectedReviewId(reviewId)
    setInspectorFlash(true)
    window.setTimeout(() => setInspectorFlash(false), 600)
  }

  function setDepth(depth: DepthLevel) {
    navigate({
      search: (prev) => ({ ...prev, depth }),
      replace: true,
      resetScroll: false,
    })
    if (depth === 'sources') {
      document.getElementById('sources-section')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }
  }

  function setTopic(topic: string) {
    navigate({
      search: (prev) => ({ ...prev, topic: topic || undefined }),
      replace: true,
      resetScroll: false,
    })
  }

  const activeSummary = dossier.overall_summaries[activeDepth]
  const activeHeading = DEPTHS.find(([k]) => k === activeDepth)?.[1] ?? 'Short Synthesis'
  const activeTopicData = activeTopic ? dossier.topics.find((t) => t.key === activeTopic) : null

  return (
    <div className="dossier-shell" data-current-slug={dossier.slug} data-current-name={dossier.name}>
      <aside className="spine" aria-label="Dossier navigation">
        <section className="spine-group">
          <h2 className="spine-heading">Reading Depth</h2>
          <div className="depth-list" role="tablist" aria-label="Summary detail level">
            {DEPTHS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`depth-item${activeDepth === key ? ' is-active' : ''}`}
                role="tab"
                aria-selected={activeDepth === key}
                onClick={() => setDepth(key)}
                style={{
                  background: activeDepth === key ? undefined : 'transparent',
                  borderTop: 'none',
                  borderRight: 'none',
                  borderBottom: 'none',
                  width: '100%',
                  textAlign: 'left',
                  fontFamily: 'inherit',
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {dossier.available_markets.length > 0 && (
          <section className="spine-group">
            <h2 className="spine-heading">Market</h2>
            <div className="market-list">
              <Link
                to="/models/$slug"
                params={{ slug: dossier.slug }}
                search={{
                  depth: search.depth,
                  topic: search.topic,
                }}
                className={`market-chip${!dossier.active_market ? ' is-active' : ''}`}
              >
                All
              </Link>
              {dossier.available_markets.map((mkt) => (
                <Link
                  key={mkt}
                  to="/models/$slug"
                  params={{ slug: dossier.slug }}
                  search={{
                    depth: search.depth,
                    topic: search.topic,
                    market: mkt,
                  }}
                  className={`market-chip${dossier.active_market === mkt ? ' is-active' : ''}`}
                >
                  {mkt}
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="spine-group">
          <div className="spine-heading-row">
            <h2 className="spine-heading">Topics</h2>
            {activeTopic && (
              <button type="button" className="clear-topic-btn" onClick={() => setTopic('')}>
                Reset
              </button>
            )}
          </div>
          <div className="topic-list">
            <button
              type="button"
              className={`topic-row${!activeTopic ? ' is-active' : ''}`}
              onClick={() => setTopic('')}
            >
              <span>All Topics</span>
              <span className="topic-score">
                {dossier.strengths.length + dossier.critiques.length}
              </span>
            </button>
            {dossier.topics.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`topic-row${activeTopic === t.key ? ' is-active' : ''}${t.count === 0 ? ' is-empty' : ''}`}
                disabled={t.count === 0}
                onClick={() => setTopic(t.key)}
              >
                <span>{t.label}</span>
                <span
                  className={`topic-score${t.avg_sentiment !== null && t.avg_sentiment < 0 ? ' is-neg' : ''}`}
                >
                  {t.avg_display}
                </span>
              </button>
            ))}
          </div>
        </section>
      </aside>

      <main className="reading-col">
        <div className="model-header">
          <div className="model-title-row">
            <h1>
              {dossier.name}
              {dossier.model.generation && (
                <>
                  {' '}
                  <span className="gen">{dossier.model.generation}</span>
                </>
              )}
            </h1>
            <button
              type="button"
              id="pin-model-btn"
              className={`pin-action${isPinned ? ' is-pinned' : ''}`}
              onClick={() => togglePin(dossier.slug)}
            >
              <svg
                className="pin-icon-plus"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              <svg
                className="pin-icon-check"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M5 13l4 4L19 7" />
              </svg>
              <span>{isPinned ? 'Pinned for Compare' : 'Pin to Compare'}</span>
            </button>
          </div>

          <div className="meta-strip">
            {dossier.powertrains.map((pt) => (
              <span className="meta-tag" key={pt}>
                {pt}
              </span>
            ))}
            <span>
              {dossier.review_count} quote-verified {dossier.review_count === 1 ? 'review' : 'reviews'}
            </span>
            {dossier.publications.length > 0 && (
              <span>Sources: {dossier.publications.join(', ')}</span>
            )}
            {dossier.top_score && (
              <span>
                Top score:{' '}
                <CiteText
                  text={dossier.top_score}
                  activeReviewId={selectedReviewId}
                  onSelectCitation={handleSelectCitation}
                />
              </span>
            )}
            {dossier.prices.length > 0 && (
              <span>
                Observed price: {dossier.prices[0]}
                {dossier.prices.length > 1 ? `–${dossier.prices[dossier.prices.length - 1]}` : ''}
              </span>
            )}
          </div>
        </div>

        {activeDepth !== 'sources' && (
          <section id="consensus-section" className="consensus-section">
            <article key={activeDepth} className="depth-panel is-active">
              <div className="section-bar">
                <h2>{activeHeading}</h2>
                {activeSummary && (
                  <span className="provenance-note">
                    v{activeSummary.version} · {activeSummary.status} · {activeSummary.llm_model}
                  </span>
                )}
              </div>
              {activeSummary ? (
                <div className="prose">
                  {activeSummary.text
                    .split('\n\n')
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((para, i) => (
                      <p key={i}>
                        <CiteText
                          text={para}
                          activeReviewId={selectedReviewId}
                          onSelectCitation={handleSelectCitation}
                        />
                      </p>
                    ))}
                </div>
              ) : (
                <p className="empty-note">
                  No {activeDepth} summary generated yet. Run{' '}
                  <code>carreviews summarize {dossier.slug}</code>.
                </p>
              )}
            </article>

            {!activeTopicData ? (
              <section id="tradeoffs-view" className="tradeoffs">
                <div className="to-col">
                  <h3>Verified Strengths</h3>
                  {dossier.strengths.length > 0 ? (
                    dossier.strengths.slice(0, 5).map((item) => (
                      <div className="to-item" key={item.id}>
                        <p>
                          {item.text_en}{' '}
                          <CiteText
                            text={`[r${item.review_id}]`}
                            activeReviewId={selectedReviewId}
                            onSelectCitation={handleSelectCitation}
                          />
                        </p>
                        <span className="to-meta">
                          {item.topic_label} · {item.publication} ({item.market})
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="empty-note">No positive verified findings recorded.</p>
                  )}
                </div>

                <div className="to-col is-critique">
                  <h3>Documented Critiques</h3>
                  {dossier.critiques.length > 0 ? (
                    dossier.critiques.slice(0, 5).map((item) => (
                      <div className="to-item" key={item.id}>
                        <p>
                          {item.text_en}{' '}
                          <CiteText
                            text={`[r${item.review_id}]`}
                            activeReviewId={selectedReviewId}
                            onSelectCitation={handleSelectCitation}
                          />
                        </p>
                        <span className="to-meta">
                          {item.topic_label} · {item.publication} ({item.market})
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="empty-note">No negative verified findings recorded.</p>
                  )}
                </div>
              </section>
            ) : (
              <section className="topic-detail">
                <div className="section-bar">
                  <h2>{activeTopicData.label}</h2>
                  <span className="provenance-note">
                    {activeTopicData.count} verified{' '}
                    {activeTopicData.count === 1 ? 'finding' : 'findings'} · avg{' '}
                    {activeTopicData.avg_display}
                  </span>
                </div>
                {activeTopicData.summary && (
                  <p className="prose topic-prose">
                    <CiteText
                      text={activeTopicData.summary.text}
                      activeReviewId={selectedReviewId}
                      onSelectCitation={handleSelectCitation}
                    />
                  </p>
                )}
                <div className="findings-list">
                  {activeTopicData.findings.map((f) => (
                    <div className="finding-row" key={f.id}>
                      <div className="finding-head">
                        <span
                          className={`sentiment-badge${f.sentiment < 0 ? ' is-neg' : f.sentiment > 0 ? ' is-pos' : ''}`}
                        >
                          {f.sentiment > 0 ? `+${f.sentiment}` : f.sentiment}
                        </span>
                        <span className="finding-src">
                          {f.publication} ({f.market}){' '}
                          <CiteText
                            text={`[r${f.review_id}]`}
                            activeReviewId={selectedReviewId}
                            onSelectCitation={handleSelectCitation}
                          />
                        </span>
                      </div>
                      <p className="finding-text">{f.text_en}</p>
                      <blockquote className="finding-quote">“{f.quote_en}”</blockquote>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </section>
        )}

        <section id="sources-section" className="sources-section">
          <div className="section-bar">
            <h2>Cited Publications &amp; Variants</h2>
            <span className="provenance-note">Short credited quotes &amp; outbound links only</span>
          </div>
          <div className="source-list">
            {dossier.reviews.map((r) => (
              <article
                className={`source-row${selectedReviewId === String(r.id) ? ' is-highlighted' : ''}`}
                id={`review-${r.id}`}
                key={r.id}
              >
                <div className="source-top">
                  <div>
                    <span className="source-id">[r{r.id}]</span>
                    <strong>{r.publication}</strong>
                    <span className="source-mkt">
                      {r.market} · {r.language.toUpperCase()}
                    </span>
                    {r.trim && <span className="source-trim">— {r.trim}</span>}
                  </div>
                  <div className="source-right">
                    {r.score && r.score_scale && (
                      <span className="source-score">
                        {r.score}/{r.score_scale}
                      </span>
                    )}
                    {r.price_local && <span className="source-price">{r.price_local}</span>}
                    {r.url && (
                      <a
                        className="ext-link"
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span>Original test</span>
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <path d="M7 17L17 7M9 7h8v8" />
                        </svg>
                      </a>
                    )}
                  </div>
                </div>
                <p className="source-tldr">{r.summary_tldr_en}</p>
                <div className="source-prov">
                  Extracted via {r.llm_model} · run #{r.run_id}
                  {r.model_year ? ` · MY ${r.model_year}` : ''}
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <aside className="data-rail" aria-label="Measured tests, claims, and source quote inspector">
        <section className="ledger-block">
          <div className="ledger-head">
            <h2>Measured vs. Claimed</h2>
            <span className="ledger-legend">
              <i className="leg-m" />
              Measured <i className="leg-c" />
              Claim
            </span>
          </div>

          {dossier.measured.length > 0 && (
            <>
              <div className="ledger-subhead">Publication-Measured Tests</div>
              {dossier.measured.slice(0, 4).map((m) => (
                <MeasurementRow
                  key={m.id}
                  item={m}
                  kind="measured"
                  activeReviewId={selectedReviewId}
                  onSelectCitation={handleSelectCitation}
                />
              ))}
              {dossier.measured.length > 4 && (
                <details className="more-measures">
                  <summary>+ {dossier.measured.length - 4} more measured tests</summary>
                  {dossier.measured.slice(4).map((m) => (
                    <MeasurementRow
                      key={m.id}
                      item={m}
                      kind="measured"
                      activeReviewId={selectedReviewId}
                      onSelectCitation={handleSelectCitation}
                    />
                  ))}
                </details>
              )}
            </>
          )}

          {dossier.claimed.length > 0 && (
            <>
              <div className="ledger-subhead is-claim">Manufacturer Claims (WLTP / Spec)</div>
              {dossier.claimed.slice(0, 3).map((c) => (
                <MeasurementRow
                  key={c.id}
                  item={c}
                  kind="claimed"
                  activeReviewId={selectedReviewId}
                  onSelectCitation={handleSelectCitation}
                />
              ))}
              {dossier.claimed.length > 3 && (
                <details className="more-measures">
                  <summary>+ {dossier.claimed.length - 3} more manufacturer claims</summary>
                  {dossier.claimed.slice(3).map((c) => (
                    <MeasurementRow
                      key={c.id}
                      item={c}
                      kind="claimed"
                      activeReviewId={selectedReviewId}
                      onSelectCitation={handleSelectCitation}
                    />
                  ))}
                </details>
              )}
            </>
          )}

          {dossier.measured.length === 0 && dossier.claimed.length === 0 && (
            <p className="empty-note">No quote-verified measurements stored yet.</p>
          )}
        </section>

        <section
          className={`quote-inspector${inspectorFlash ? ' is-updated' : ''}`}
          id="quote-inspector"
          aria-live="polite"
        >
          <div className="qi-head">
            <h2>Citation Inspector</h2>
            <span className="qi-hint">Click any [rN]</span>
          </div>
          {inspectedReview && (
            <div id="qi-body">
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
              {inspectedReview.quotes.length > 0 ? (
                <blockquote className="qi-quote">“{inspectedReview.quotes[0].quote_en}”</blockquote>
              ) : (
                <p className="qi-quote">{inspectedReview.summary_tldr_en}</p>
              )}
              {inspectedReview.url && (
                <a
                  className="ext-link qi-link"
                  href={inspectedReview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>Read original at {inspectedReview.publication}</span>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M7 17L17 7M9 7h8v8" />
                  </svg>
                </a>
              )}
            </div>
          )}
        </section>
      </aside>
    </div>
  )
}
