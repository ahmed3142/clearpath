# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router, static export) + TypeScript + Tailwind, deployed on Vercel. Chosen by the team lead when approving the Round 1 plan (2026-12-04). Round 1 is frontend-only by competition rule; FastAPI + Postgres + a vector store join during the Dec 11–20 build.

## Users

Two audiences, served equally (team decision, 2026-12-04):

- **C&F (Clearing & Forwarding) agents**, mainly at Chattogram Custom House. Licensed professionals who prepare Bills of Entry for many client importers every week, key them into ASYCUDA World, and chase permits. Their job: get each consignment from shipping documents to a correct, assessable declaration as fast as possible, without a mis-declaration that triggers penalties or demurrage.
- **Import-dependent SMEs and in-house import teams** (electronics, FMCG, pharma, machinery, RMG raw materials) who file occasionally or want to check their agent's work. Their job: understand what a shipment will cost, which permits it needs, and whether the paperwork is right, in plain language.

Secondary audience for Round 1: hackathon judges evaluating whether the flow solves a real Bangladesh problem.

## Product Purpose

ClearPath turns shipping documents (commercial invoice, packing list, bill of lading, LC) into a file-ready Bangladesh customs declaration (Bill of Entry in SAD format): it extracts the line items, suggests HS codes (top 3 with confidence, human confirms), estimates the duty stack (CD, RD, SD, VAT, AIT, AT), flags the Bangladesh Single Window permits the goods need, and validates the draft before the agent keys it into ASYCUDA World. Success: document preparation (the ~75% of clearance time owned by importers and C&F agents) drops from days to minutes, with fewer errors.

## Positioning

The only declaration co-pilot built for Bangladesh's NBR operative tariff, the SAD/ASYCUDA World conventions and the Bangladesh Single Window permit requirements. Free local tools (DutyBD, dutycalculatorbd, the NBR calculator) only compute duty once you already know the HS code; ClearPath starts from the messy invoice and ends at a validated, file-ready declaration with permit warnings. Global players (Digicust, Expedock, GingerControl, CargoWise) are not localized to NBR/SAD/BSW/Bangla and are priced in USD for enterprises.

## Operating Context

- Agents work at desks in Agrabad/Chattogram offices with ASYCUDA World open, paper files, phone calls with importers and shipping lines; volume is high and deadlines are tied to vessel arrival and demurrage.
- ASYCUDA World has outages; ClearPath prepares everything offline so the agent can file the moment it is up.
- Documents arrive as PDFs, scans and phone photos, mostly in English; some in Bangla.
- Vocabulary users already know: Bill of Entry (B/E), SAD, ASYCUDA, HS code, CD/RD/SD/VAT/AIT/AT, assessable value, BIN, IRC, LC/LCA, BSW, BTRC NOC, BSTI, DGDA, IGM, C&F, demurrage.

## Capabilities and Constraints

- Round 1 deliverable is a **static frontend mockup**: no backend, database schema, API integration, OCR, LLM or ML code is allowed before Dec 11, 2026 12:00 PM (competition rule §5.3). Every "AI" result on screen is precomputed sample data and must be labelled as sample data.
- Human-in-the-loop is a product principle, not a limitation: HS classification always ends with the agent confirming the code.
- ClearPath does not submit to ASYCUDA World (no NBR integration); it prepares and validates.
- Pricing (from the concept doc, desk research): Free ৳0 (HS search + duty estimate, 3 drafts/month) · Starter ৳2,000/mo (20 drafts) · Pro ৳6,000/mo (80 drafts, 3 seats) · Agency ৳15,000/mo (250 drafts, 10 seats) · Pay-as-you-go ৳200/draft.
- Bangla/English: English documents first; Bangla labels in the UI are welcome; Bangla OCR is post-competition.

## Brand Commitments

- Name: ClearPath (team confirmed for Round 1).
- Team: shown as "Team TI_TS" only, no member names.
- Competition: Aethermind 2026, track 2.5 Industry & Enterprise Automation; primary SDG target 9.4, secondary 8.2, bonus 16.6.
- AI-made images/video must carry a visible label (rule 7.2).

## Evidence on Hand

- Sourced public figures in `../ClearPath-Concept.md` §0, §1, §7 (clearance ~11 days at Chattogram; 72–78% of it document handling; importer/C&F ~75% of clearance time; 1-day delay ≈ 1% of trade value; logistics ≈ 15.6% of GDP; ~10,000 C&F agents, ~3,000 at Chattogram; ~1,900–2,200 import B/Es a day at Chattogram). Being re-verified; use the verified wording.
- No customer interviews, testimonials, logos, pilots or accuracy benchmarks exist. The team asked for mock data: product screens use realistic **sample data** (consignments, clients, queue stats) labelled as such; landing/doc may use an **illustrative persona/scenario marked as illustrative**. Never present invented quotes, logos, customers or results as real.

## Product Principles

1. **Draft and check, never decide alone.** The agent confirms every HS code and owns the filing; ClearPath shows its confidence and its reasons.
2. **Bangladesh-specific or nothing.** Every code, rate, permit and form box follows NBR, SAD/ASYCUDA World and BSW conventions; generic global trade UI is a failure.
3. **Show where every value came from.** Each field traces back to its source line on the document and forward to its SAD box.
4. **Stop the shipment-stalling mistake before filing.** Missing permits and inconsistent fields surface before ASYCUDA, not after the B/E bounces.
5. **Honest about what is sample data.** Round 1 never pretends to be live.

## Accessibility & Inclusion

WCAG 2.2 AA. Long sessions at a desk: high legibility, tabular numerals, keyboard operation for agents; plain-language explanations on demand for importers; Bangla script support in labels; works on a mid-range Android phone for importers checking on the go.
