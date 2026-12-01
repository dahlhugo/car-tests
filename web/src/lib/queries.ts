import { createServerFn } from '@tanstack/react-start'
import { listModelsIndex, loadModelDossier } from './db.server'
import type { ModelDossier, ModelIndexItem, ReviewCard } from './types'

export const getModelsIndexFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ModelIndexItem[]> => {
    return listModelsIndex()
  },
)

export const getModelDossierFn = createServerFn({ method: 'GET' })
  .validator((data: { slug: string; market?: string }) => data)
  .handler(async ({ data }): Promise<ModelDossier | null> => {
    return loadModelDossier(data.slug, data.market || undefined)
  })

export const getCompareDataFn = createServerFn({ method: 'GET' })
  .validator((data: { models?: string }) => data)
  .handler(
    async ({
      data,
    }): Promise<{
      dossiers: ModelDossier[]
      selectedSlugs: string[]
      allReviewsMap: Record<string, ReviewCard>
    }> => {
      const modelsIndex = await listModelsIndex()
      const requested = (data.models ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const slugs = requested.length > 0 ? requested : modelsIndex.slice(0, 2).map((m) => m.slug)

      const uniqueSlugs = Array.from(new Set(slugs)).slice(0, 4)
      const loaded = await Promise.all(uniqueSlugs.map((slug) => loadModelDossier(slug)))
      const dossiers = loaded.filter((d): d is ModelDossier => d !== null)

      const allReviewsMap: Record<string, ReviewCard> = {}
      for (const d of dossiers) {
        for (const r of d.reviews) {
          allReviewsMap[String(r.id)] = r
        }
      }

      return {
        dossiers,
        selectedSlugs: dossiers.map((d) => d.slug),
        allReviewsMap,
      }
    },
  )
