import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import type { ModelIndexItem } from '../lib/types'
import { usePinned } from './PinnedContext'

export function TopBar({ models }: { models: ModelIndexItem[] }) {
  const { pinned, removePin } = usePinned()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const searchWrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const trimmed = query.trim().toLowerCase()
  const matches = trimmed
    ? models.filter(
        (m) => m.name.toLowerCase().includes(trimmed) || m.slug.toLowerCase().includes(trimmed),
      )
    : models

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      const tag = (document.activeElement?.tagName ?? '').toUpperCase()
      if (e.key === '/' && document.activeElement !== inputRef.current && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault()
        inputRef.current?.focus()
      } else if (e.key === 'Escape') {
        setOpen(false)
        inputRef.current?.blur()
      }
    }
    document.addEventListener('click', onDocClick)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('click', onDocClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <header className="topbar">
      <Link className="brand" to="/">
        <span className="brand-dot" aria-hidden="true" />
        <span>CarReviews</span>
      </Link>

      <div className="search-wrap" role="search" ref={searchWrapRef}>
        <svg
          className="search-icon"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          id="model-search"
          className="search-input"
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          placeholder="Search car model (e.g. Volvo EX30, Kia EV6)…"
          autoComplete="off"
          aria-label="Search car models"
          aria-expanded={open}
          aria-controls="search-results"
        />
        <kbd className="search-kbd" aria-hidden="true">
          /
        </kbd>
        {open && (
          <div id="search-results" className="search-results" role="listbox">
            {matches.length === 0 ? (
              <div className="search-item">
                <span>No matching car models</span>
              </div>
            ) : (
              matches.map((m) => (
                <Link
                  key={m.slug}
                  className="search-item"
                  role="option"
                  to="/models/$slug"
                  params={{ slug: m.slug }}
                  onClick={() => {
                    setOpen(false)
                    setQuery('')
                  }}
                >
                  <strong>{m.name}</strong>
                  <span className="search-item-meta">
                    {m.review_count} reviews · {m.markets.join(', ')}
                  </span>
                </Link>
              ))
            )}
          </div>
        )}
      </div>

      <nav className="compare-tray" aria-label="Pinned models for comparison">
        <div id="pinned-chips" className="pinned-chips">
          {pinned.map((slug) => {
            const m = models.find((x) => x.slug === slug)
            const label = m ? m.name : slug
            return (
              <span className="pin-chip" key={slug}>
                <Link to="/models/$slug" params={{ slug }}>
                  {label}
                </Link>
                <button
                  type="button"
                  className="pin-remove"
                  aria-label={`Remove ${label}`}
                  onClick={() => removePin(slug)}
                >
                  ×
                </button>
              </span>
            )
          })}
        </div>
        <Link
          id="compare-cta"
          className="compare-cta"
          to="/compare"
          search={pinned.length ? { models: pinned.join(',') } : {}}
        >
          <span>{pinned.length ? `Compare (${pinned.length})` : 'Compare'}</span>
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M5 12h14M13 5l7 7-7 7" />
          </svg>
        </Link>
      </nav>
    </header>
  )
}
