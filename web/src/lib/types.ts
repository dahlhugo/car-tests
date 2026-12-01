export const TOPIC_LABELS: ReadonlyArray<readonly [string, string]> = [
  ['driving', 'Driving'],
  ['comfort', 'Comfort'],
  ['range_efficiency', 'Range & Efficiency'],
  ['charging', 'Charging'],
  ['winter', 'Winter'],
  ['interior', 'Interior'],
  ['infotainment', 'Infotainment'],
  ['practicality', 'Practicality'],
  ['safety', 'Safety'],
  ['value', 'Value'],
]

export const TOPIC_LABEL_MAP: Record<string, string> = Object.fromEntries(TOPIC_LABELS)

export type DepthLevel = 'tldr' | 'short' | 'detailed' | 'sources'
export type CompareDepthLevel = 'tldr' | 'short' | 'detailed'

export interface ModelIndexItem {
  id: number
  make: string
  model: string
  generation: string | null
  name: string
  slug: string
  review_count: number
  markets: string[]
  powertrains: string[]
  top_score: string | null
}

export interface SummaryItem {
  text: string
  version: number
  status: string
  llm_model: string
  review_ids: number[]
  generated_at: string
}

export interface FindingItem {
  id: number
  review_id: number
  topic: string
  topic_label: string
  sentiment: number
  text_en: string
  quote_en: string
  quote_original: string
  publication: string
  market: string
  language: string
}

export interface MeasurementItem {
  id: number
  review_id: number
  metric: string
  label: string
  value: string
  raw_value: number
  unit: string
  conditions: string | null
  is_manufacturer_claim: boolean
  quote_original: string
  publication: string
  market: string
  trim: string
  bar_pct: number
}

export interface TopicSummary {
  key: string
  label: string
  count: number
  avg_sentiment: number | null
  avg_display: string
  summary: SummaryItem | null
  findings: FindingItem[]
}

export interface ReviewCard {
  id: number
  publication: string
  country: string
  language: string
  tier: number | null
  url: string
  title: string
  published_at: string | null
  trim: string
  market: string
  powertrain: string
  model_year: number | null
  price_local: string | null
  score: string | null
  score_scale: string | null
  summary_tldr_en: string
  llm_model: string
  run_id: number
  quotes: Array<{
    topic: string
    sentiment: number
    quote_en: string
    quote_original: string
  }>
}

export interface ModelDossier {
  model: {
    id: number
    make: string
    model: string
    generation: string | null
    slug: string
  }
  name: string
  slug: string
  available_markets: string[]
  active_market: string
  publications: string[]
  prices: string[]
  top_score: string | null
  powertrains: string[]
  review_count: number
  overall_summaries: Record<string, SummaryItem>
  topics: TopicSummary[]
  strengths: FindingItem[]
  critiques: FindingItem[]
  measured: MeasurementItem[]
  claimed: MeasurementItem[]
  reviews: ReviewCard[]
  reviews_map: Record<string, ReviewCard>
}
