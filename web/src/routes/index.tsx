import { createFileRoute, redirect } from '@tanstack/react-router'
import { getModelsIndexFn } from '../lib/queries'

export const Route = createFileRoute('/')({
  loader: async () => {
    const models = await getModelsIndexFn()
    if (models.length > 0) {
      throw redirect({ to: '/models/$slug', params: { slug: models[0].slug } })
    }
    return { models }
  },
  component: EmptyIndex,
})

function EmptyIndex() {
  return (
    <main className="empty-state">
      <h1>No car models indexed yet</h1>
      <p>
        Run <code>uv run carreviews find "Volvo EX30"</code> and{' '}
        <code>uv run carreviews summarize volvo-ex30</code> from <code>carreviews/</code> to
        populate Postgres.
      </p>
    </main>
  )
}
