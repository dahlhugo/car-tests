# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

TanStack Start + React (TypeScript, Vite) web app in `web/` (separate top-level folder from the `carreviews/` Python CLI tool), reading directly from Postgres via server functions (`pg`).

## Users

- **Primary users:** Car buyers and readers researching a specific car model across independent international car tests.
- **Job:** Understand how a car performs in real-world conditions by comparing findings across publications, choosing their preferred detail level (`tldr`, `short`, `detailed`), topics (e.g. `winter`, `range_efficiency`, `charging`), markets, and sources.
- **Language:** Starting in English only. Translations and additional editions (such as Swedish / Nordic readers) are a future option, not part of the initial scope.

## Product Purpose

Turn scattered, multi-language automotive reviews into structured, quote-verified data and cited summaries per car model so readers can get an accurate, transparent picture of a car without hunting through dozens of separate publications.

## Positioning

Unlike generic review aggregators or uncited AI summaries, every finding and measurement is checked against the original article text with a verbatim quote (`quote_verified`), every summary sentence carries explicit `[rN]` source citations, manufacturer claims (WLTP/specs) are kept strictly separate from publication-measured values, and market/language provenance comes from source configuration rather than LLM inference.

## Operating Context

- Readers evaluate a car model (and its market variants/powertrains) across publications from multiple countries and languages.
- Core dimensions readers slice by: summary detail level (`tldr`, `short`, `detailed`), 10 fixed topics (`driving`, `comfort`, `range_efficiency`, `charging`, `winter`, `interior`, `infotainment`, `practicality`, `safety`, `value`), market/country, and publication tier.
- Powered by the `carreviews` Python CLI and Postgres database, which handles discovery, fetching, classification, structured extraction, quote verification, and versioned summarization.

## Capabilities and Constraints

- **Existing backend:** Python (`carreviews/`), Postgres with SQLAlchemy and Alembic, OpenRouter LLM pipeline (`filter`, `classify`, `extract`, `summarize`), sitemap + Tavily search discovery, and Trafilatura text extraction.
- **Verification rules:** Summaries only use quote-verified findings; every summary sentence must cite `[rN]`; summaries are versioned and never overwritten; manufacturer claims (`is_manufacturer_claim`) are never merged with measured test values; every written row traces back to a `runs` provenance record and the actual LLM model used.
- **Legal and attribution:** Output only summaries, short credited quotes, and links to the original publications—never full translations. Respect `robots.txt` text-and-data-mining reservations (Teknikens Värld and auto motor und sport remain disabled without written permission). Verify Swedish media law (`citaträtten`, Copyright Act §22) before any print publication.
- **Schema sensitivity:** Changing the 10-topic list requires re-running extraction across all stored articles.
- **Explicitly undecided:** Brand/publication name, editorial voice, frontend framework and deploy target (delegated), multi-language/translation workflow, and future print/editorial-opinion features (deferred in `carreviews-python-tool.md`).

## Evidence on Hand

- Pipeline design and data model in `carreviews-python-tool.md` and `carreviews/src/carreviews/`.
- Active configured sources in `carreviews/carreviews.toml`: Autocar (UK, en, tier 1), What Car? (UK, en, tier 1), Allt om Elbil (SE, sv, tier 2), ADAC (DE, de, tier 1).
- **Absences (do not fabricate):** No brand assets, logos, user testimonials, press mentions, pricing, or live editorial opinions exist yet. Do not invent car test measurements, scores, or source quotes.

## Product Principles

- **Verified provenance over fluency:** Every claim traces to a real publication and a verbatim quote; unverified data never enters reader-facing summaries.
- **Measured vs. claimed stays distinct:** Always separate publication-measured test results (with test conditions) from manufacturer specs and WLTP figures.
- **Reader-controlled depth and lens:** Support moving smoothly between `tldr`, `short`, and `detailed` summaries and filtering by topic, market, and source while keeping citations clear.
- **Source attribution by design:** Short credited quotes and outbound links to original reviews are a core part of the experience, not legal fine print.
