# ClearPath Round 1 deliverables: design

Status: approved by the team lead, 2026-12-04 18:25 BDT. Source of truth for the idea: `ClearPath-Concept.md` (workspace root). Event rules: Aethermind 2026 rulebook §3.2–3.4, §5.3, §7.

## Intent

Win a Top-50 slot in Aethermind 2026 Round 1 (judged Dec 9). Round 1 is scored on problem/solution fit (30%), market research (25%), business model (20%), technical feasibility & frontend mockup (15%) and SDG alignment (10%). The mockup has to make the core flow obvious in under a minute, and the doc and video have to carry the problem, market and business case.

## Goals
- A deployed static mockup that walks a judge through the whole flow: invoice in → file-ready Bill of Entry with a Single Window permit warning.
- A landing page that states the one-liner, shows the product, and carries the sourced problem numbers, pricing and SDG.
- A ≤ 7-page Project Idea Doc (PDF on Google Drive).
- A ≤ 3:00 video that follows the rulebook time plan exactly.
- A repo (MIT) with the mockup + docs only, README listing every tool, library and AI use.

## Non-goals / anti-goals
- No backend, database schema, API integration, OCR, LLM or ML code before Dec 11 12:00 PM (rule §5.3: disqualification). All "AI" output on screen is precomputed sample data, and the UI says so.
- No invented statistics. Every number in the doc, video and landing page traces to a source or is marked as our estimate.
- Not a generic dashboard template: it should look like a tool a Chattogram C&F agent would trust and use every day.

## Constraints
- Deadline: Dec 5, 2026 (assumed 23:59 BDT). Repo private now (user request); must be public at submission.
- Video voice: built-in macOS AI voice, labelled as AI (rule 7.2). Credits: "Team TI_TS" only.
- Name: ClearPath.

## Approaches considered
1. **Next.js (App Router) static export on Vercel (chosen).** Matches the stack the team will build on Dec 11–20 (Next.js frontend + FastAPI), deploys as plain static files, and route-per-step makes the flow easy to film and to link.
2. Vite + React SPA. Slightly faster to scaffold, but the team would migrate later; no real gain.
3. Figma prototype. Fastest, but scores lower on "technical feasibility" and can't be reused in the build phase.

## Design (as approved)

**Routes**
- `/`: landing. One-liner, product preview, the problem (sourced numbers), how it works (6 steps), what makes it different (BSW + Bangladesh-specific), pricing tiers from concept §8, SDG 9.4 / 8.2 / 16.6, team, CTA into the demo.
- `/app`: declarations queue (dashboard): recent consignments with status (Draft, Needs permit, Ready to file, Filed), time saved.
- `/app/new` (or `/app/declarations/[id]/…`) the 6-step flow on one sample consignment:
  1. Upload: commercial invoice + packing list (+ B/L, LC). Simulated OCR progress.
  2. Extract: line items in a table beside the document preview; clicking a row highlights its source text.
  3. Classify: top-3 HS codes per line with confidence and a one-line reason; low-confidence line needs agent confirmation (human in the loop).
  4. Duty: CD / RD / SD / VAT / AIT / AT per line and total, assessable value, landed cost.
  5. BSW permits: which Single Window permits the goods need, from which agency, status, and why it was flagged.
  6. Bill of Entry: SAD-box draft ready to key into ASYCUDA World, validation checklist, print/export.
- A visible "Sample data · Round 1 prototype" marker on app screens.

**Sample data**: one realistic consignment (Dhaka electronics importer, Shenzhen → Chattogram) with real 8-digit HS codes, current tariff rates, real BSW agencies, and SAD box numbering, from the research pass (verified, with sources).

**Idea Doc**: 7-page A4 PDF in the product's visual style: (1) cover + one-liner + key numbers, (2) problem, (3) users & how they use it (flow), (4) solution & architecture & AI, (5) market & competition, (6) business model + lean canvas, (7) SDG + roadmap + team.

**Video**: 3:00 exactly. 0:00–0:30 intro (Team TI_TS, ClearPath, the problem) · 0:30–2:25 how it works (real footage of the mockup + architecture + stack) · 2:25–2:45 SDG 9.4 with indicators · 2:45–3:00 future plan. Captions burned in. AI voiceover labelled.

## Left to the builder
Visual direction and design system (set with the frontend-design, ui-ux-pro-max, impeccable and unslop skills; recorded in `DESIGN.md`), component structure, copy details, motion.
