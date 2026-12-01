import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { PinnedProvider } from '../components/PinnedContext'
import { TopBar } from '../components/TopBar'
import { getModelsIndexFn } from '../lib/queries'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  loader: async () => {
    const models = await getModelsIndexFn()
    return { models }
  },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'CarReviews — Verified Automotive Dossiers' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Archivo:wght@600;700&family=JetBrains+Mono:wght@400;500&family=Source+Sans+3:ital,wght@0,400;0,600;1,400&display=swap',
      },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  component: RootDocument,
})

function RootDocument() {
  const { models } = Route.useLoaderData()
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <PinnedProvider models={models}>
          <TopBar models={models} />
          <Outlet />
        </PinnedProvider>
        <Scripts />
      </body>
    </html>
  )
}
