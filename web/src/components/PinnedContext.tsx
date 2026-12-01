import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { ModelIndexItem } from '../lib/types'

const PIN_KEY = 'carreviews_pinned_models'

interface PinnedContextValue {
  pinned: string[]
  togglePin: (slug: string) => void
  removePin: (slug: string) => void
}

const PinnedContext = createContext<PinnedContextValue>({
  pinned: [],
  togglePin: () => {},
  removePin: () => {},
})

export function PinnedProvider({
  models,
  children,
}: {
  models: ModelIndexItem[]
  children: ReactNode
}) {
  const defaultPinned = models.slice(0, 2).map((m) => m.slug)
  const [pinned, setPinned] = useState<string[]>(defaultPinned)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PIN_KEY) || 'null')
      if (Array.isArray(saved)) {
        const valid = saved.filter(
          (slug): slug is string => typeof slug === 'string' && models.some((m) => m.slug === slug),
        )
        setPinned(valid)
      }
    } catch {
      // ignore storage errors
    }
  }, [models])

  function save(next: string[]) {
    setPinned(next)
    try {
      localStorage.setItem(PIN_KEY, JSON.stringify(next))
    } catch {
      // ignore storage errors
    }
  }

  function togglePin(slug: string) {
    if (pinned.includes(slug)) {
      save(pinned.filter((s) => s !== slug))
    } else {
      save([...pinned.slice(-3), slug])
    }
  }

  function removePin(slug: string) {
    save(pinned.filter((s) => s !== slug))
  }

  return (
    <PinnedContext.Provider value={{ pinned, togglePin, removePin }}>
      {children}
    </PinnedContext.Provider>
  )
}

export function usePinned() {
  return useContext(PinnedContext)
}
