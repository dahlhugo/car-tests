---
version: 1
slug: "carreviews-src-carreviews-templates-dossier-html"
primary_target: "carreviews/src/carreviews/templates/dossier.html"
related_targets: ["carreviews/src/carreviews/templates/compare.html","carreviews/src/carreviews/static/styles.css"]
---

# Surface Brief: CarReviews Model Dossier & Compare

- **Scope:** Public web reading surface (`dossier.html`, `compare.html`, `styles.css`, `app.js`, `web.py`) reading live from local Postgres (`carreviews`).
- **Mode:** Read
- **Audience & Job:** Car buyers researching a specific model across international independent tests, switching detail depth (`tldr`, `short`, `detailed`, `quotes`), inspecting `[rN]` quote-verified citations, separating measured values from manufacturer claims, and comparing models side by side.
- **Architecture:** Server-rendered HTML (FastAPI + Jinja2) with progressive client JS for instant search, depth/topic filtering, citation inspection, and pinned comparison tray — chosen over a client-only SPA for SEO, shareable URLs, and instant reading.
- **Palette refinement (user-directed):** Retained Layout 1 (Nordic Touring Atlas 3-column dossier) pared back to **Graphite & Muted Amber** (`#F8F7F4` warm paper, `#F1EFEA` stone rails, `#18191B` charcoal top bar & ink, single muted amber `#B45309` accent).

## Direction contract

THESIS: A quote-verified automotive reference dossier structured like a restrained Nordic technical handbook, refusing generic glossy car-portal hero banners and star-rating cards. Every sentence traces to `[rN]` verbatim quotes and every number separates measured tests from manufacturer claims.

OWN-WORLD: Warm paper ground (`#F8F7F4`), stone side rails (`#F1EFEA` / `#F4F2ED`), matte charcoal header and primary ink (`#18191B`), crisp 1px `#E2DFD7` structural rules, and a single muted amber accent (`#B45309`) reserved strictly for active reading depth, claim ticks, and the compare action. Archivo display headings, Source Sans 3 reading column (65ch measure), JetBrains Mono strictly for citations and tabular measurements.

STORY: A reader lands on a model URL, reads the consensus at their chosen depth (`TL;DR`, `Short`, `Detailed`, or `Quotes & Sources`), clicks any `[rN]` marker to inspect the verbatim source quote and outbound link, checks measured test values against manufacturer claims on a calibrated scale, and pins models to compare side by side.

FIRST VIEWPORT: Top 56px charcoal bar with brand mark, live model search (`/`), and persistent pinned-model compare tray (`Volvo EX30`, `Kia EV6`, `Compare`). Below, a three-column shell: 240px left depth-and-topic spine, calm center reading column opening immediately on the model heading, metadata strip, cited consensus prose, and Strengths vs. Critiques, and a 390px right calibrated Measured-vs-Claimed rail with a live citation quote inspector.

FORM: Nordic Touring Atlas (refined to Graphite & Muted Amber), position 6 of 7 grounded directions, seed:239c5df8ed9127b9.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
