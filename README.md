# Field Audit Intelligence

An AI assistant for franchise field audits. A field consultant records a site visit (checklist, free-text notes, photo descriptions or photos). The assistant then:

1. **Asks clarifying questions** when input is too thin to support a finding ("floor looked a little dirty" → *where, how widespread, was the cleaning log current?*), instead of guessing.
2. **Proposes standardized findings** against the brand's standards, each with severity, confidence, and the verbatim evidence it rests on.
3. **Routes judgment to the human.** Critical/high severity or low confidence findings need the consultant's sign-off. Every finding can be edited or rejected.
4. **Adds customer context** from recent Google Maps reviews (last 90 days). It surfaces complaint themes next to related findings, labeled as context and never as evidence.
5. **Writes a franchisee-facing corrective action plan**, with policy-based deadlines, verification steps, and a dispute path.
6. **Keeps an audit trail**: model, prompt version, rubric version, tokens, cost, latency, every consultant decision, and exportable JSON.

Example location: Wolf Creek Golf Club, 3000 Union Rd SW, Atlanta, GA 30331.

## Interaction model: "capture → challenge → confirm"

The primary user in the moment is the **field consultant, on site**. The design is a hybrid. It's a fast, familiar checklist for structured capture (pass / fail / unsure / not observed + a note), plus free text for whatever doesn't fit. The AI then acts as a **skeptical colleague**: it challenges thin input with targeted questions, and only proposes findings it can tie to quoted evidence. The **franchisee** is the secondary user. They get a separate, differently-toned view built only from findings a human confirmed.

```
Consultant input ──► sources (checklist:SAF-01, notes, photo:P1, clarification:C1 …)
                         │
                         ▼
               Sonnet: assess (rubric injected) ──► findings + questions + not-assessed
                         │
                         ▼
     Deterministic policy layer (code, not LLM)
       • drop findings whose quotes aren't found verbatim in the cited source
       • drop findings citing unknown standards / no evidence
       • critical/high OR low confidence OR model-flagged → requires consultant sign-off
       • deadlines from brand severity policy
                         │
          ┌──────────────┴──────────────┐
          ▼                             ▼
  Consultant review UI         Google Places (New) → reviews (≤5, cached 24h)
  confirm / reject / re-grade         │
          │                     Haiku: sentiment + themes → audit category (hedged)
          ▼                             │
  Sonnet: franchisee plan ◄─────────────┘ (context only, sample-size caveat)
          │
          ▼
  Printable plan + evidence trail + JSON export
```

## Key design decisions

| Question | Decision |
|---|---|
| Preventing unsupported violations | The model must cite `source_ref` + a **verbatim quote** for every finding. Code verifies each quote against the cited source and discards anything ungrounded. Discarded proposals are shown, so the guard is visible. |
| Thin / ambiguous input | The prompt makes "ask, don't decide" the rule for vague notes, `unsure` items, contradictions, and possible safety issues lacking detail. Questions that gate a possible serious finding are **blocking**. "Didn't check" is a valid answer, and that standard is then marked *not assessed*. |
| AI determination vs. human judgment | Grounded, medium/low-severity, confident findings are pre-accepted (still rejectable). Critical/high, low-confidence, or model-flagged findings stay pending until the consultant decides. The rule lives in code, so it's auditable and consistent. |
| Weight of public reviews | Reviews never create, upgrade, or corroborate a finding. Themes are linked to audit *categories* with "may relate to / weak link" language, alongside an explicit sample-size warning (the API returns ≤5 reviews, relevance-ordered). |
| Places API's 5-review cap | Shown honestly in the UI. Reviews older than 90 days are listed separately and not used. Results are cached 24h per location. Production path: Google Business Profile API for owned locations (full history), or a review-aggregation vendor, stored incrementally. |
| Many brands / locations | Prompts are brand-agnostic. Standards, severity definitions and deadline policy live in versioned config (`config/rubrics/*.json`). A new brand is a data change, and its rubric version is stamped on every output. |
| Cost / latency | Sonnet only for the two judgment-heavy steps (assess, plan). Haiku for review classification, cached per review set. Prompt caching on stable system prompts. A typical visit costs **a few cents** and the UI shows the live cost per call. |
| Trust & explainability | Every plan item links back to the finding, quotes, the consultant's decision, the prompt version, and the rubric version. The franchisee plan includes a dispute path. Exportable JSON record. |

## Project layout

```
prompts/              # all LLM prompts, versioned (assess, review themes, plan, photo draft)
config/rubrics/       # brand standards + severity/deadline policy (sample golf-club rubric)
lib/grounding.ts      # source building, verbatim-quote verification, human-review policy
lib/anthropic.ts      # model routing, structured outputs (zod), cost/latency metering
lib/places.ts         # Google Places API (New): text search → place details/reviews
app/api/*/route.ts    # assess, reviews, plan, vision endpoints (keys stay server-side)
components/           # capture form, clarify + review UI, franchisee plan, evidence trail
scripts/grounding.test.ts  # offline test of the anti-fabrication guard
```

## Running locally

```bash
cp .env.example .env.local   # add ANTHROPIC_API_KEY and GOOGLE_PLACES_API_KEY
npm install
npm run dev
npm run test:grounding       # no API calls
```

Models: `claude-sonnet-5-5` (assessment, plan, photo drafts) and `claude-haiku-5-5` (review themes). The public demo applies a per-IP hourly rate limit. Account-level spend caps are the hard backstop.

## Limitations & next steps

- **Evaluation before rollout:** build a golden set of real past audits with consultant-agreed findings. Measure precision (no unsupported findings), clarification recall on thin input, and inter-rater agreement versus consultants across locations. Run it in CI on every prompt or rubric change.
- **Real brand standards:** the rubric here is a sample. Load each brand's standards and calibrate severity with its ops team.
- **Persistence & identity:** store audits, decisions and versions in a database with consultant authentication, tenant isolation (brand → location), and an immutable audit log. Then a franchisee could be held to a plan: signed consultant attestation, franchisee acknowledgement, and dispute workflow.
- **Photos:** keep the original images as evidence (hashed, timestamped, geotagged). The AI description stays a draft until confirmed.
- **Reviews:** move to Business Profile API / vendor data, track themes over time per location, and compare across the portfolio.
- **Offline / mobile capture:** field sites have poor connectivity, so capture should queue locally and sync later.
- **Rate limiting** is in-memory (per instance). Use a shared store in production.
