import fs from 'node:fs'
import path from 'node:path'
import { Pool } from 'pg'
import { splitMeasurements, type RawMeasurementRow } from './format'
import {
  TOPIC_LABELS,
  TOPIC_LABEL_MAP,
  type FindingItem,
  type ModelDossier,
  type ModelIndexItem,
  type ReviewCard,
  type SummaryItem,
  type TopicSummary,
} from './types'

let pool: Pool | null = null

function readEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#') || !line.includes('=')) continue
    const idx = line.indexOf('=')
    const key = line.slice(0, idx).trim()
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '')
    if (!(key in process.env)) {
      process.env[key] = val
    }
  }
}

function getPool(): Pool {
  if (pool) return pool
  // Load web/.env first, then fall back to ../carreviews/.env
  readEnvFile(path.resolve(process.cwd(), '.env'))
  readEnvFile(path.resolve(process.cwd(), '../carreviews/.env'))
  const rawUrl = process.env.DATABASE_URL
  if (!rawUrl) {
    throw new Error('DATABASE_URL is not set (add it to web/.env or carreviews/.env)')
  }
  // Normalize SQLAlchemy driver scheme (postgresql+psycopg://) for node-postgres
  const connectionString = rawUrl.replace(/^postgresql\+[^:]+:\/\//, 'postgresql://')
  pool = new Pool({ connectionString })
  return pool
}

export async function listModelsIndex(): Promise<ModelIndexItem[]> {
  const db = getPool()
  const { rows } = await db.query(`
    SELECT
      m.id, m.make, m.model, m.generation, m.slug,
      COUNT(r.id)::int AS review_count,
      COALESCE(ARRAY_AGG(DISTINCT v.market) FILTER (WHERE v.market IS NOT NULL AND v.market <> ''), '{}') AS markets,
      COALESCE(ARRAY_AGG(DISTINCT UPPER(v.powertrain)) FILTER (WHERE v.powertrain IS NOT NULL AND v.powertrain <> ''), '{}') AS powertrains,
      (ARRAY_AGG(r.score || '/' || r.score_scale ORDER BY r.id) FILTER (WHERE r.score IS NOT NULL AND r.score_scale IS NOT NULL))[1] AS top_score
    FROM models m
    LEFT JOIN variants v ON v.model_id = m.id
    LEFT JOIN reviews r ON r.variant_id = v.id
    GROUP BY m.id
    ORDER BY m.make, m.model
  `)

  return rows.map((row) => ({
    id: row.id,
    make: row.make,
    model: row.model,
    generation: row.generation,
    name: `${row.make} ${row.model}`,
    slug: row.slug,
    review_count: row.review_count,
    markets: [...(row.markets ?? [])].sort(),
    powertrains: [...(row.powertrains ?? [])].sort(),
    top_score: row.top_score ?? null,
  }))
}

export async function loadModelDossier(slug: string, market?: string): Promise<ModelDossier | null> {
  const db = getPool()
  const modelRes = await db.query(
    'SELECT id, make, model, generation, slug FROM models WHERE slug = $1 LIMIT 1',
    [slug],
  )
  const model = modelRes.rows[0]
  if (!model) return null

  const reviewsRes = await db.query(
    `
    SELECT
      r.id, r.score, r.score_scale, r.model_year, r.price_local,
      r.summary_tldr_en, r.llm_model, r.run_id,
      v.market, v.powertrain, v.trim,
      a.url, a.title, a.published_at, a.language,
      p.name AS publication_name, p.country AS publication_country, p.tier AS publication_tier
    FROM reviews r
    JOIN variants v ON v.id = r.variant_id
    LEFT JOIN articles a ON a.id = r.article_id
    LEFT JOIN publications p ON p.id = a.publication_id
    WHERE v.model_id = $1
    ORDER BY r.id
    `,
    [model.id],
  )

  const allReviews = reviewsRes.rows
  const available_markets = Array.from(
    new Set(allReviews.map((r) => r.market).filter((m): m is string => Boolean(m))),
  ).sort()

  const activeMarket = market && available_markets.includes(market) ? market : ''
  const filteredReviews = activeMarket
    ? allReviews.filter((r) => r.market === activeMarket)
    : allReviews

  const reviewIds = filteredReviews.map((r) => r.id as number)

  const [summariesRes, findingsRes, measurementsRes] = await Promise.all([
    db.query(
      `
      SELECT scope, scope_key, level, text, version, status, llm_model, review_ids, generated_at
      FROM model_summaries
      WHERE model_id = $1
      ORDER BY version ASC
      `,
      [model.id],
    ),
    reviewIds.length
      ? db.query(
          `
          SELECT id, review_id, topic, sentiment, text_en, quote_en, quote_original, quote_verified
          FROM findings
          WHERE review_id = ANY($1::int[]) AND quote_verified = true
          ORDER BY id ASC
          `,
          [reviewIds],
        )
      : Promise.resolve({ rows: [] }),
    reviewIds.length
      ? db.query(
          `
          SELECT id, review_id, metric, value, unit, conditions, is_manufacturer_claim, quote_original, quote_verified
          FROM measurements
          WHERE review_id = ANY($1::int[]) AND quote_verified = true
          ORDER BY id ASC
          `,
          [reviewIds],
        )
      : Promise.resolve({ rows: [] }),
  ])

  const overall_summaries: Record<string, SummaryItem> = {}
  const topic_summaries: Record<string, SummaryItem> = {}
  for (const s of summariesRes.rows) {
    const item: SummaryItem = {
      text: s.text,
      version: s.version,
      status: s.status,
      llm_model: s.llm_model,
      review_ids: (s.review_ids ?? []).map(Number),
      generated_at: s.generated_at ? new Date(s.generated_at).toISOString().slice(0, 10) : '',
    }
    if (s.scope === 'overall') {
      overall_summaries[s.level] = item
    } else if (s.scope === 'topic' && s.scope_key) {
      topic_summaries[s.scope_key] = item
    }
  }

  const reviewById = new Map<number, (typeof filteredReviews)[number]>()
  for (const r of filteredReviews) {
    reviewById.set(r.id, r)
  }

  const findingsByTopic = new Map<string, FindingItem[]>()
  const findingsByReview = new Map<number, FindingItem[]>()
  const strengths: FindingItem[] = []
  const critiques: FindingItem[] = []

  for (const f of findingsRes.rows) {
    const r = reviewById.get(f.review_id)
    if (!r) continue
    const item: FindingItem = {
      id: f.id,
      review_id: f.review_id,
      topic: f.topic,
      topic_label: TOPIC_LABEL_MAP[f.topic] ?? f.topic,
      sentiment: Number(f.sentiment),
      text_en: f.text_en,
      quote_en: f.quote_en,
      quote_original: f.quote_original,
      publication: r.publication_name ?? 'Unknown',
      market: r.market ?? '',
      language: r.language ?? 'en',
    }
    const topicList = findingsByTopic.get(f.topic) ?? []
    topicList.push(item)
    findingsByTopic.set(f.topic, topicList)

    const revList = findingsByReview.get(f.review_id) ?? []
    revList.push(item)
    findingsByReview.set(f.review_id, revList)

    if (item.sentiment >= 1) strengths.push(item)
    else if (item.sentiment <= -1) critiques.push(item)
  }

  strengths.sort((a, b) => b.sentiment - a.sentiment || a.review_id - b.review_id)
  critiques.sort((a, b) => a.sentiment - b.sentiment || a.review_id - b.review_id)

  const topics: TopicSummary[] = TOPIC_LABELS.map(([key, label]) => {
    const items = findingsByTopic.get(key) ?? []
    const avg =
      items.length > 0
        ? Math.round((items.reduce((sum, x) => sum + x.sentiment, 0) / items.length) * 10) / 10
        : null
    return {
      key,
      label,
      count: items.length,
      avg_sentiment: avg,
      avg_display: avg !== null ? `${avg >= 0 ? '+' : ''}${avg.toFixed(1)}` : '—',
      summary: topic_summaries[key] ?? null,
      findings: items,
    }
  })

  const rawMeasurements: RawMeasurementRow[] = measurementsRes.rows.map((m) => {
    const r = reviewById.get(m.review_id)
    return {
      id: m.id,
      review_id: m.review_id,
      metric: m.metric,
      value: Number(m.value),
      unit: m.unit,
      conditions: m.conditions,
      is_manufacturer_claim: Boolean(m.is_manufacturer_claim),
      quote_original: m.quote_original,
      quote_verified: Boolean(m.quote_verified),
      publication: r?.publication_name ?? 'Unknown',
      market: r?.market ?? '',
      trim: r?.trim ?? '',
    }
  })
  const { measured, claimed } = splitMeasurements(rawMeasurements)

  const reviews: ReviewCard[] = []
  const reviews_map: Record<string, ReviewCard> = {}
  for (const r of filteredReviews) {
    const quotes = (findingsByReview.get(r.id) ?? []).slice(0, 3).map((f) => ({
      topic: f.topic_label,
      sentiment: f.sentiment,
      quote_en: f.quote_en,
      quote_original: f.quote_original,
    }))
    const card: ReviewCard = {
      id: r.id,
      publication: r.publication_name ?? 'Unknown',
      country: r.publication_country ?? r.market ?? '',
      language: r.language ?? 'en',
      tier: r.publication_tier ?? null,
      url: r.url ?? '',
      title: r.title ?? `${model.make} ${model.model} review`,
      published_at: r.published_at ? new Date(r.published_at).toISOString().slice(0, 10) : null,
      trim: r.trim ?? '',
      market: r.market ?? '',
      powertrain: (r.powertrain ?? '').toUpperCase(),
      model_year: r.model_year ?? null,
      price_local: r.price_local ?? null,
      score: r.score ?? null,
      score_scale: r.score_scale ?? null,
      summary_tldr_en: r.summary_tldr_en,
      llm_model: r.llm_model,
      run_id: r.run_id,
      quotes,
    }
    reviews.push(card)
    reviews_map[String(r.id)] = card
  }

  const publications = Array.from(new Set(reviews.map((c) => c.publication))).sort()
  const prices = reviews.map((c) => c.price_local).filter((p): p is string => Boolean(p))
  const scores = reviews
    .filter((c) => c.score && c.score_scale)
    .map((c) => `${c.score}/${c.score_scale} [r${c.id}]`)
  const powertrains = Array.from(
    new Set(reviews.map((c) => c.powertrain).filter((p): p is string => Boolean(p))),
  ).sort()

  return {
    model: {
      id: model.id,
      make: model.make,
      model: model.model,
      generation: model.generation,
      slug: model.slug,
    },
    name: `${model.make} ${model.model}`,
    slug: model.slug,
    available_markets,
    active_market: activeMarket,
    publications,
    prices,
    top_score: scores[0] ?? null,
    powertrains,
    review_count: reviews.length,
    overall_summaries,
    topics,
    strengths,
    critiques,
    measured,
    claimed,
    reviews,
    reviews_map,
  }
}
