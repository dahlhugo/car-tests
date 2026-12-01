import type { MeasurementItem } from './types'

export type CitationSegment =
  | { type: 'text'; value: string }
  | { type: 'cite'; reviewId: string }

const CITATION_RE = /\[r(\d+)\]/g

export function parseCitations(text: string | null | undefined): CitationSegment[] {
  if (!text) return []
  const segments: CitationSegment[] = []
  let lastIndex = 0
  for (const match of text.matchAll(CITATION_RE)) {
    const idx = match.index ?? 0
    if (idx > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, idx) })
    }
    segments.push({ type: 'cite', reviewId: match[1] })
    lastIndex = idx + match[0].length
  }
  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) })
  }
  return segments
}

export function formatMetricName(metric: string): string {
  const spaced = metric
    .replace(/(\d)(mph|kph|kmh)\b/gi, '$1 $2')
    .replaceAll('_', ' ')
    .replaceAll('-', '–')
    .trim()
  return spaced
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lw = word.toLowerCase()
      if (lw === 'wltp' || lw === 'dc' || lw === 'ac') return lw.toUpperCase()
      if (lw === 'mph' || lw === 'kph' || lw === 'km/h') return lw
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

export function formatNumber(val: number): string {
  return Number.isInteger(val) ? String(val) : String(Number(val.toPrecision(6)))
}

export interface RawMeasurementRow {
  id: number
  review_id: number
  metric: string
  value: number
  unit: string
  conditions: string | null
  is_manufacturer_claim: boolean
  quote_original: string
  quote_verified: boolean
  publication: string
  market: string
  trim: string
}

/** Strictly separate verified publication-measured figures from manufacturer claims. */
export function splitMeasurements(
  rows: RawMeasurementRow[],
): { measured: MeasurementItem[]; claimed: MeasurementItem[] } {
  const measured: MeasurementItem[] = []
  const claimed: MeasurementItem[] = []

  for (const m of rows) {
    if (!m.quote_verified) continue
    const rawVal = Number(m.value)
    const entry: MeasurementItem = {
      id: m.id,
      review_id: m.review_id,
      metric: m.metric,
      label: formatMetricName(m.metric),
      value: formatNumber(rawVal),
      raw_value: rawVal,
      unit: m.unit,
      conditions: m.conditions,
      is_manufacturer_claim: m.is_manufacturer_claim,
      quote_original: m.quote_original,
      publication: m.publication,
      market: m.market,
      trim: m.trim,
      bar_pct: 50,
    }
    if (m.is_manufacturer_claim) {
      claimed.push(entry)
    } else {
      measured.push(entry)
    }
  }

  const maxByUnit: Record<string, number> = {}
  for (const entry of [...measured, ...claimed]) {
    const u = entry.unit.toLowerCase()
    maxByUnit[u] = Math.max(maxByUnit[u] ?? 0, entry.raw_value || 1)
  }
  for (const entry of [...measured, ...claimed]) {
    const u = entry.unit.toLowerCase()
    entry.bar_pct = Math.min(96, Math.max(12, Math.round((entry.raw_value / maxByUnit[u]) * 88)))
  }

  return { measured, claimed }
}
