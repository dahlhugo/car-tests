# carreviews: Python tool plan (final)

Given a car model, find tests of it on a list of publication sites (many languages and markets), store accurate structured data in Postgres, and produce AI summaries per car model with citations.

Later consumers (out of scope now, but the data model supports them):
- a website where readers choose detail level, topics (e.g. winter), markets and sources
- print articles combining our own opinion with what the publications thought

## Scope

**Input:** a car model (`"Volvo EX30"`) and a list of publication sites in `carreviews.toml`. A single URL can also be ingested by hand.
**Output:** Postgres tables with checked, structured test data per car model / market variant / publication, plus AI summaries per car model with citations, each row traceable to the run and settings that produced it.

## Key decisions

- **Python.** It has the best libraries for every step.
- **Postgres from day one,** with SQLAlchemy and Alembic.
- **AI via OpenRouter,** using the `openai` SDK with OpenRouter's `base_url`. Model names are config values.
- **Hand-edited settings in `carreviews.toml`; secrets in `.env`; everything the tool writes in Postgres.**
- **Keep the original article text** (`raw_text`) so extraction can be re-run without fetching again.
- **Store findings per topic,** not one summary blob. This enables filtering like "winter + Nordic sources".
- **Every finding and measurement carries an exact quote,** and the code checks it against `raw_text`.
- **Manufacturer claims (WLTP/specs) are kept separate from measured test values.**
- **Summaries use `[rN]` citation markers** (N = review id), checked in code. New summary versions are added instead of overwriting.
- **Market and language come from config,** not from the LLM.
- **Provenance from day one:** each run stores a full copy of its settings, and every row points to its run. Comparison tooling comes later.

## Project layout

```
carreviews/
  docker-compose.yml          # postgres only
  pyproject.toml              # entry point: carreviews = carreviews.cli:main
  carreviews.toml             # llm / search / fetch settings + sources
  .env                        # OPENROUTER_API_KEY, DATABASE_URL, search API key (not committed)
  prompts/
    classify.md
    extract.md
    summarize.md
  alembic/                    # migrations
  src/carreviews/
    config.py                 # load toml (stdlib tomllib) + CLI overrides
    db.py                     # SQLAlchemy models + session + start_run()
    schemas.py                # pydantic: what the LLM must return
    llm.py                    # OpenRouter calls: classify(), extract(), summarize()
    discover.py               # sitemap search + search API fallback -> articles(discovered)
    fetch.py                  # url -> (raw_html, text, meta) via trafilatura
    extract.py                # article -> review/findings/measurements + quote verify
    resolve.py                # LLM make/model/variant -> models/variants rows
    summarize.py              # findings -> model_summaries with [rN] citations
    cli.py
  tests/
    fixtures/                 # ~10-20 saved articles (sv/de/en/no) + expected values
    test_verify.py
    test_extract_golden.py
```

Dependencies: `sqlalchemy`, `alembic`, `psycopg`, `httpx`, `trafilatura`, `pydantic`, `openai`. Later: `crawl4ai`, `feedparser`.

## Configuration (`carreviews.toml`)

```toml
[llm]
base_url = "https://openrouter.ai/api/v1"

[llm.classify]
model = "openrouter/free"
temperature = 0
prompt = "prompts/classify.md"

[llm.extract]
model = "openrouter/free"       # pin a specific ":free" model for golden tests
temperature = 0
prompt = "prompts/extract.md"

[llm.summarize]
model = "openrouter/free"
prompt = "prompts/summarize.md"

[search]
provider = "tavily"             # fallback when sitemap finds nothing; "none" to disable
max_results = 20

[fetch]
default = "trafilatura"

[[source]]
name     = "Teknikens Värld"
url      = "https://www.teknikensvarld.se"
market   = "SE"
language = "sv"
tier     = 1
notes    = "Own winter and moose tests"
# sitemap = "https://..."      # optional override if auto-discovery fails
# fetch   = "crawl4ai"         # optional: needs JS rendering
```

- Priority: CLI flag > `carreviews.toml`. Secrets only in `.env`.
- `--config other.toml` runs with an alternative config.
- Sources are matched to `publications` rows by domain on each run. The tool keeps its own working data (sitemap urls, last checked, failure count) in the DB.

## Process

```
find(car_model):
  start_run(config)                                  # runs row with full settings
  for each source:
    sitemap (robots.txt -> sitemaps) -> URLs whose slug matches the car model
    nothing found -> search API "site:<domain> <make model> test"
  one cheap LLM call per source: candidate titles+URLs -> which are tests of this model?
  accepted -> articles(status=discovered, discovered_via, run_id)
  rejected -> articles(status=rejected_candidate)    # lets us check the filter later
  ingest each discovered article

ingest(article):
  fetch -> raw_text, title, author, date, language   # status=fetched
  classify (cheap LLM) -> is a test? make/model?     # no -> status=not_a_review
  extract (LLM, structured, validated by pydantic, retry on failure)
  verify quotes against raw_text                     # unverified measurements dropped/flagged
  resolve make/model/variant -> ids                  # unknown -> new row, needs_review=true
  save review + findings + measurements with run_id and actual llm_model
  status=extracted
```

Article status: `discovered | rejected_candidate -> fetched -> not_a_review | extracted | failed`.

## LLM output schema (`schemas.py`)

```python
Topic = Literal["driving", "comfort", "range_efficiency", "charging", "winter",
                "interior", "infotainment", "practicality", "safety", "value"]

class Finding(BaseModel):
    topic: Topic
    sentiment: int = Field(ge=-2, le=2)
    text_en: str
    quote_original: str          # exact, verbatim from article
    quote_en: str

class Measurement(BaseModel):
    metric: str                  # "range", "consumption", "0-100", "braking_100-0"...
    value: float
    unit: str
    conditions: str | None       # "motorway 110 km/h, -8 °C"
    is_manufacturer_claim: bool  # WLTP/spec vs measured by the publication
    quote_original: str

class ExtractedReview(BaseModel):
    make: str
    model: str
    generation: str | None
    model_year: int | None
    variant: str                 # "Twin Motor Performance 69 kWh"
    powertrain: Literal["bev", "phev", "hev", "ice"] | None
    price_local: str | None
    score: str | None
    score_scale: str | None
    summary_tldr_en: str
    summary_en: str
    findings: list[Finding]
    measurements: list[Measurement]
```

## Database schema

```
runs             id, command, args, config JSONB (resolved settings incl. prompt hashes),
                 git_sha, started_at, finished_at, status

publications     id, name, domain UNIQUE, country, language, tier, notes,
                 sitemap_urls[], last_checked_at, fail_count

articles         id, publication_id, url UNIQUE, title, author, published_at,
                 language, raw_text, content_hash, status,
                 discovered_via (sitemap | tavily | manual ...), search_query,
                 run_id, fetched_at

models           id, make, model, generation, slug UNIQUE, needs_review

variants         id, model_id, market, powertrain, battery_kwh, power_kw, trim

reviews          id, article_id, variant_id, score, score_scale,
                 summary_tldr_en, summary_en, run_id, llm_model (actual model used)

findings         id, review_id, topic, sentiment, text_en,
                 quote_original, quote_en, quote_verified

measurements     id, review_id, metric, value, unit, conditions,
                 is_manufacturer_claim, quote_original, quote_verified

model_summaries  id, model_id, scope (overall | topic | market), scope_key,
                 level (tldr | short | detailed), language, text (with [rN] markers),
                 review_ids[], version, status (draft | approved),
                 run_id, llm_model, generated_at
```

Re-running extraction on an article replaces its previous review (milestone 1 data is disposable). The `runs.config` copy shows what produced each row.

## Commands

```
carreviews find "Volvo EX30" [--source autocar]   # discover + ingest
carreviews ingest <url> --source autocar          # manual single article
carreviews reextract [--model slug] [--all]       # from stored raw_text
carreviews summarize <slug>
carreviews show <slug>                            # print what's stored, for eyeballing

global: --config <file>, --extract-model <id>, --search-provider <name>
```

## Accuracy

1. Quote check: normalized substring match of every `quote_original` in `raw_text`.
2. Measurements without a verified quote are dropped or flagged.
3. Manufacturer claims are never merged with measured values.
4. Car model resolution goes through the `models` table; unknown models get `needs_review = true`.
5. Summary `[rN]` citations are checked; summaries with broken or missing citations are rejected and retried.
6. A golden test set of hand-checked articles is run with a pinned model whenever prompts change.

## Summarization

Built in steps, each step citing review ids:
1. Findings per topic -> topic summary
2. Topic summaries -> overall summary
3. Overall summary at three levels: `tldr`, `short`, `detailed`

Market-scoped summaries (e.g. Nordic) use `scope = market`.

## Milestones

1. **Find and ingest.** Postgres, schema, `runs`, config, `find` + `ingest`. Done when 3-4 car models across ~5 sources in sv/de/en give correct, checked data, with at least one model tested in two markets.
2. **Summarize.** Topic summaries, then the overall summary at three levels, every sentence cited with `[rN]`, citations checked.
3. **Keep up to date.** RSS/sitemap polling (`carreviews poll`, cron/systemd timer) for new tests of tracked models.
4. **Hardening.** Crawl4AI fallback for JavaScript-heavy or blocked sites, retries, logging, more sources.
5. **Source discovery.** Open web search for a car model -> unknown domains -> *suggested* sources for human approval.

## Tests

- `test_verify.py`: quote matching (whitespace, typographic quotes, line breaks). Pure logic, fast.
- `test_extract_golden.py`: runs a pinned AI model on saved articles and checks the key facts (make, model, market, key measurements, score). Run by hand when prompts change, not in every CI run.

## Candidate sources

- **Sweden:** Teknikens Värld, Vi Bilägare, Auto Motor & Sport, Allt om Elbil
- **Norway:** Motor (NAF), Broom
- **Germany:** auto motor und sport, Auto Bild, ADAC
- **UK:** Autocar, What Car?, Top Gear, Auto Express
- **US:** Car and Driver, MotorTrend, Edmunds
- **Structured data:** Euro NCAP

Feeds, sitemaps and scraper blocking for these sources have not been checked yet.

## Deferred (add when needed)

| Feature | Add when |
|---|---|
| `llm_calls` table (cost, tokens, time per call) | cost matters; use the OpenRouter dashboard until then |
| `is_current`, `--experiment`, `promote` | there is live data worth protecting |
| `eval --runs A B` command | there are two setups to compare |
| Article text versions (by `content_hash`) | publications turn out to edit articles |
| Dictionary of interchangeable search functions | a second search provider is added |
| Website / API, `build_dossier()` + Markdown/JSON export | after the tool is done |
| Our own editorial opinion in the DB, images, layout/PDF, vector search | website / print phase |

## Open decisions before milestone 1

1. **Test set:** which 3-4 car models (recent, tested in several languages) and which ~5 sources.
2. **Search API for the fallback:** Tavily (default suggestion, free tier), Exa, or self-hosted SearXNG.
3. **Later web framework:** Django would mean defining the tables as Django models instead of SQLAlchemy.

## Risks

- **OpenRouter free limits:** 50 requests/day until $10 of credits is bought, then 1,000/day. `openrouter/free` picks a random model, so pin one for golden tests. Free providers may log prompts.
- **Paywalls:** many Nordic and German magazines only show the opening paragraph, so data from them may be partial.
- **URL slugs:** some sites use only article IDs in URLs; sitemap matching fails there and the search fallback is needed.
- **Quote check false failures** on articles with odd formatting: log them, don't silently drop.
- **Changing the topic list** later means re-running extraction on everything stored (costs AI calls).
- **Legal:** publish summaries, short credited quotes and links, never full translations. Have Swedish media law (citaträtten, section 22 of the Copyright Act) checked before anything goes to print.
