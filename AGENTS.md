# AGENTS.md

The design plan is `carreviews-python-tool.md`. The code lives in `carreviews/` (a uv project). Run every command from that directory.

## Commands

- Setup: `docker compose up -d` (from repo root), then in `carreviews/`: `cp .env.example .env` (fill in the keys), `uv sync`, `uv run alembic upgrade head`
- Tests: `uv run pytest -q`. These are offline. `test_extract_golden.py` is skipped unless `CARREVIEWS_GOLDEN=1` is set, and it then needs a pinned `[llm.extract]` model (not `openrouter/free`) and fixtures in `tests/fixtures/` (the format is in the file's docstring).
- Schema change: edit `src/carreviews/db.py`, then `uv run alembic revision --autogenerate -m <msg>`. Review the result and run `uv run alembic upgrade head`. `alembic/env.py` reads `DATABASE_URL` from `.env`.
- CLI: `uv run carreviews {find,ingest,reextract,summarize,show} ...`. `--config`, `--extract-model` and `--search-provider` go after the subcommand.

## Layout and flow

- `cli.py` wraps each command (except `show`) in a `runs` row. `extract.ingest()` catches per-article errors, marks the article `failed` and carries on, so the run can still end `ok`.
- Prompts are system prompts in `prompts/*.md`. `llm.ask()` appends the pydantic JSON schema and retries with the error. `config.load()` adds `prompt_text` and `prompt_sha256` to each `[llm.<step>]`, and `for_run()` strips the text before storing.
- There are four LLM steps: `filter` (discovery candidates), `classify`, `extract` and `summarize`. The plan only listed three.
- `reviews.model_year` and `reviews.price_local` are additions to the plan's schema.

## Rules that are easy to break

- Settings go in `carreviews.toml`, secrets only in `.env`, and everything the tool writes goes in Postgres. A CLI flag beats the toml value.
- Market and language come from the source config, never from the LLM.
- Every finding and measurement stores an exact `quote_original`, checked with `extract.quote_found()`. A measurement also needs its value in its own quote (`number_in()`). Failures are stored with `quote_verified=false` and logged, never dropped silently. Summaries only use verified findings.
- Manufacturer claims (`is_manufacturer_claim`) are never merged with values the publication measured.
- Every written row points to a `runs` row. Reviews and summaries store the model OpenRouter actually used (`resp.model`), not the requested one.
- Summaries must cite every sentence with `[rN]`, checked by `summarize.check_citations()`. Summaries are added as a new version, never overwritten.
- Changing the `Topic` list means re-running extraction on everything stored. Flag this before you change it.
- `openrouter/free` routes to a random model. The free tier allows 50 requests per day, and each article costs at least 2 calls.
- Legal: output only summaries, short credited quotes and links. Check a site's `robots.txt` for text and data mining reservations before adding it as a source. Teknikens Värld and auto motor und sport are disabled in the toml for this reason. Don't re-enable them without written permission.
- Features in the plan's "Deferred" table stay out until their trigger condition happens.

## Site quirks

- Autocar returns 406 to httpx's default `Accept` header (fixed in `fetch.HEADERS`). Its full sitemap is empty, so discovery falls back to Tavily.
