# ClearPath Round 1 static mockup: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployed, static Next.js prototype of ClearPath: a landing page and a six-step demo that takes one sample consignment from shipping documents to a file-ready Bangladesh Bill of Entry.

**Architecture:** Next.js App Router with `output: "export"` (plain static files on Vercel). All data is a typed sample-data module; a small React context (persisted to `sessionStorage`) holds demo progress (steps done, confirmed HS codes, permit actions) so the declaration rail fills as the user works. No server code, API routes, OCR, LLM or database (competition rule §5.3).

**Tech Stack:** Next.js 16.5, React 19, TypeScript (strict), Tailwind CSS 4 (CSS-first `@theme`), `next/font/google` (Anek Latin, Anek Bangla), lucide-react icons, `motion` (motion/react) for the two authored animations.

**Spec:** `docs/superpowers/specs/2026-12-04-round1-mockup-design.md`. Design authority: `PRODUCT.md`, `.impeccable/surfaces/src-app-page-tsx.md` (direction contract: Bill of Entry Box Grid).

## Global Constraints

- Static only: `next.config.ts` sets `output: "export"`, `images: { unoptimized: true }`, `trailingSlash: true`. No `app/api`, no server actions, no `fetch` to external APIs, no env secrets.
- Every app screen shows the quiet marker "Round 1 prototype · sample data" (text, not a badge pill).
- Data comes only from `src/lib/sample-data.ts` (copied from `../deliverables/sample-data/consignment.ts`, verified FY2026-27 tariff + BSW research). No invented statistics; landing-page numbers only from `../research/stats.md` verified wording, each with a source link in the footer sources list.
- Palette (CSS variables in `src/app/globals.css` `@theme`): paper `#F6F7F4`, card `#FFFFFF`, raised `#EEF0EC`, ink `#172033`, ink-2 `#4A5468`, ink-3 `#667085`, rule = ink at 10% (`rgb(23 32 51 / 0.10)`), form `#0E6B4F` (primary/accent; text on it white), form-ink `#0A5A42`, form-tint `#E4F1EA`, stamp `#C8321F` (only the single shipment-stalling block), stamp-tint `#FBEAE7`, carbon `#E2A23B` (only "needs your confirmation"; its text uses `#7A4E06` on `#FDF3E0`). No other hues, no gradients between hues, no glows.
- Type: Anek Latin (variable `wght` + `wdth`) for everything Latin; Anek Bangla for Bangla. Display uses `font-stretch: 112%–125%`, weight 500–600; UI 400/500; `font-variant-numeric: tabular-nums` on every number. Sentence case everywhere; no uppercase tracked labels; no eyebrow/kicker labels above headings; no italic emphasis; no accenting a single headline word.
- Spacing on the 4px scale (unslop tokens): controls 8–10 radius, cards 12–16, panels 14–20; SAD form cells are square-cornered (radius 0–2) as the deliberate contrast. Nav rows 32–36. Hero buttons 44–48 tall.
- Signature detail: `BoxTag` (the SAD box number, e.g. `33`) appears on every value that lands in the declaration, and nowhere else.
- Motion: one easing `cubic-bezier(0.22, 1, 0.36, 1)`; 120–180ms feedback, 300–500ms entrances; two authored moments only (landing hero box-fill sequence; app Box 33 stamp on HS confirm). Respect `prefers-reduced-motion` (show end state).
- Icons: lucide-react only, 16/18px, stroke 1.5, colored by text role. No emoji.
- Copy: plain, specific, no exclamation marks, no hype words ("seamless", "unlock", "AI-powered" everywhere), no trailing periods on labels/buttons. Credits "Team TI_TS" only.
- Accessibility: WCAG 2.2 AA contrast, visible focus ring (form green, 2px, offset 2px), skip link, semantic tables with `<th scope>`, labels on icon buttons, keyboard-operable steps. Themed `::selection`, caret, scrollbars, link underline offset.
- Responsive: 390px mobile through 1600px desktop; the app's three-column declaration layout collapses to steps-top, content, rail-as-drawer on mobile; no horizontal page scroll (wide tables scroll inside their own container).
- Bangla: navigation labels and SAD box names carry a Bangla secondary label where it helps (`lang="bn"`).

## Review Focus

1. Deep link straight to a later step (e.g. `/app/declaration/permits/`) with empty session state: page must render with sensible defaults (agent's confirmed picks default to the top candidate except the LED line, which shows "needs confirmation").
2. Reload mid-flow: progress restored from `sessionStorage`; a "Reset demo" control clears it.
3. Mobile 390px: the extraction table, duty table and SAD form scroll horizontally inside their containers; nothing overflows the page.
4. Reduced motion: hero shows the completed form immediately; stamp appears without rotation animation.
5. Static export on Vercel: every route works with a trailing slash and on hard refresh (no client-only route that 404s).

---

### Task 1: Scaffold, design system, shell, shared SAD components, demo store

**Files:**
- Create: Next.js app via `npx create-next-app@16.5.0 . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --no-turbopack` (inside the existing repo; keep `PRODUCT.md`, `docs/`, `.impeccable/`).
- Modify: `next.config.ts`, `src/app/layout.tsx`, `src/app/globals.css`
- Create: `src/lib/sample-data.ts` (copy of the verified consignment module), `src/lib/format.ts`, `src/lib/demo-store.tsx`, `src/lib/steps.ts`
- Create: `src/components/sad/BoxTag.tsx`, `src/components/sad/SadCell.tsx`, `src/components/sad/Stamp.tsx`, `src/components/ui/Button.tsx`, `src/components/ui/SampleNote.tsx`, `src/components/brand/Wordmark.tsx`
- Create: `src/app/app/layout.tsx` (app shell), `src/app/app/declaration/layout.tsx` (stepper + content + DeclarationRail), `src/components/app/DeclarationRail.tsx`, `src/components/app/StepNav.tsx`, placeholder `page.tsx` for `/`, `/app`, and the six steps.
- Create: `LICENSE` (MIT, "Team TI_TS"), `.gitignore` (Next defaults + `.env*`, `.impeccable/review/`).

**Interfaces (Produces):**
- `format.ts`: `bdt(n: number): string` → "৳ 12,34,567" (en-IN grouping, no decimals); `usd(n: number): string` → "US$ 22,200.00"; `pct(n: number): string` → "64.25%"; `kg(n: number): string`.
- `steps.ts`: `export const STEPS: { slug: "upload"|"extract"|"classify"|"duty"|"permits"|"bill-of-entry"; label: string; labelBn: string; href: string }[]`.
- `demo-store.tsx`: `<DemoProvider>`; `useDemo(): { done: Record<StepSlug, boolean>; markDone(s: StepSlug): void; hsPick: Record<string /*lineId*/, string /*hs code*/>; confirmHs(lineId: string, code: string): void; permitAction: Record<string /*permitId*/, "applied" | undefined>; markApplied(id: string): void; explain: boolean; setExplain(v: boolean): void; reset(): void }`, persisted under `sessionStorage["clearpath-demo-v1"]`.
- `BoxTag({ n: number|string, bn?: string })`, `SadCell({ box, label, labelBn?, value, state?: "empty"|"filled"|"stamped"|"blocked", children? })`, `Stamp({ text: string, tone: "form"|"stamp" })`.
- `DeclarationRail`: reads `useDemo()` + sample data; shows the B/E boxes (1, 2, 8, 14, 15, 22, 23, 31, 33, 37, 42, 46, 47) filling per completed step.
- App shell includes: wordmark, "Declarations" nav, "Explain terms" toggle (plain-language help for importers; persists in store), "Reset demo", and `SampleNote`.

- [ ] Scaffold and configure static export; `npm run build` produces `out/` with no errors.
- [ ] Tokens, fonts, browser-surface theming in `globals.css` and `layout.tsx` (metadata title "ClearPath: Bill of Entry co-pilot for Bangladesh", description, `lang="en"`).
- [ ] Shared components + store + rail + shell; every placeholder route renders inside the shell.
- [ ] Verify: `npm run build && npx serve out` (or `python3 -m http.server -d out`) and open `/`, `/app/`, `/app/declaration/upload/`; all 200.
- [ ] Commit: `chore: scaffold static Next.js prototype with ClearPath design system`.

### Task 2: Landing page (`/`, Persuade)

**Files:** `src/app/page.tsx`, `src/components/landing/*` (Nav, Hero, HeroForm (animated SAD excerpt), ClearanceTimeline, HowItWorks, FreeToolsComparison, BuiltForBoth, Pricing, SdgImpact, Status, Footer with numbered sources).

**Interfaces:** Consumes `format.ts`, `BoxTag`, `SadCell`, `Stamp`, `Button`, `Wordmark`, `sample-data.ts` (router line, its HS candidates, BTRC permit).

- [ ] First viewport per the direction contract: left five columns headline "Invoice in. Bill of Entry out.", one sentence, primary "Open the demo declaration" → `/app/declaration/upload/`, secondary "How it works" → `#how`; right seven columns: raw invoice line above a SAD excerpt (boxes 1, 8, 31, 33, 37, 42, 47) that fills in order; Box 33 cycles 8517.62.50 → 8517.62.90 → settles 8517.62.30 with confidence; then the red BSW mark "BTRC import NOC missing" lands. Plays once on load; reduced motion shows end state.
- [ ] Problem section as a drawn timeline: 13.2 days average Chattogram clearance, 7.4 of them before the B/E is filed (NBR Time Release Study 2026, as reported by The Daily Star, 23 Oct 2026); importers and their C&F agents hold about 75% of clearance time (NBR TRS 2022); BSW mandatory since 1 July 2025 for permits from 19 organisations (NBR press release). Sources numbered in the footer.
- [ ] How it works: the six real steps in sequence (numbering allowed: it is a sequence), each with a small true UI fragment from the sample data, not icon cards.
- [ ] Where free tools stop: honest comparison table (DutyBD, dutycalculatorbd, NBR duty calculator vs ClearPath): duty from a known HS code (all yes) · HS code from invoice text · Bill of Entry draft · BSW permit check · validation before filing.
- [ ] Built for both: C&F agents and importers, concrete workflows side by side.
- [ ] Pricing tiers exactly from PRODUCT.md; SDG 9.4 primary with measurable indicators, 8.2 and 16.6 supporting; status line "Round 1 prototype. The working engine is built Dec 11–20, 2026."; footer "Team TI_TS · Aethermind 2026" with sources.
- [ ] Verify build; commit `feat: landing page`.

### Task 3: Declarations queue + Upload + Extract

**Files:** `src/app/app/page.tsx`, `src/components/app/queue/*`, `src/app/app/declaration/upload/page.tsx`, `src/components/app/upload/*`, `src/app/app/declaration/extract/page.tsx`, `src/components/app/extract/*` (InvoiceDocument rendered in HTML/CSS as a realistic commercial invoice with highlight overlays from `lineItems[].source`).

- [ ] Queue: ruled table of `queue` (ref, importer, vessel + ETA, lines, value, status text with small status dot, free days before demurrage), status counts above, primary "New declaration" → upload. Rows restyle by status without breaking the grid.
- [ ] Upload: four document slots (commercial invoice, packing list, bill of lading, LC copy); "Use the sample documents" fills them with a short per-page reading progress (≈2.5s total, skippable), then "Continue to extraction"; marks `upload` done.
- [ ] Extract: invoice on the left, extracted line items on the right with BoxTags (31 description, 34 origin, 38 net mass, 42 item price); selecting a row highlights its source region on the invoice and vice versa; "Looks right, classify" marks `extract` done.
- [ ] Verify build; commit `feat: queue, upload and extraction steps`.

### Task 4: Classify + Duty

**Files:** `src/app/app/declaration/classify/page.tsx`, `src/components/app/classify/*`, `src/app/app/declaration/duty/page.tsx`, `src/components/app/duty/*`.

- [ ] Classify: per line the top-3 candidates (code, official description, confidence as a thin bar + number, one-line reason); the LED line arrives unconfirmed with the carbon "Needs your confirmation" state and the cost of the wrong pick (9405 luminaire TTI 159.8% vs 8539.52.00 64.25%); confirming stamps Box 33 in the rail (authored moment); "Explain terms" shows plain-language notes. All six confirmed → "Estimate duty" enabled.
- [ ] Duty: per-line table (assessable value, CD, RD, SD, VAT, AIT, AT, total, TTI) from the precomputed table, totals row, one main visual: per-line stacked bar of assessable value vs taxes (one accent, neutral steps), formula disclosure; router VAT ambiguity warning in carbon.
- [ ] Verify build; commit `feat: HS classification and duty steps`.

### Task 5: BSW permits + Bill of Entry draft

**Files:** `src/app/app/declaration/permits/page.tsx`, `src/components/app/permits/*`, `src/app/app/declaration/bill-of-entry/page.tsx`, `src/components/app/boe/*`, print stylesheet rules in `globals.css` (`@media print`).

- [ ] Permits: one row per agency check from `permits` (agency, document, lines that trigger it, plain-English rule, status, source link). BTRC import NOC for the router is the single stamp-red "Missing: shipment will stall" row; "check" items in carbon; on-file items neutral with document numbers. Actions: "Open BSW" (external link `https://bswnbr.gov.bd/`), "Mark as applied".
- [ ] Bill of Entry: full SAD-style form (general boxes + one item block per line) from `sadBoxes`, BoxTags everywhere; validation list (pass/warn/fail) beside it; "Print draft" (`window.print()` with a clean print layout) and "Copy for ASYCUDA" (copies a plain-text box list). Stamp "Ready to file" only when no fail remains (BTRC applied).
- [ ] Verify build; commit `feat: permit check and Bill of Entry draft`.

### Task 6: Integrate, inspect, review, document, deploy

- [ ] `npm run build` clean (types + lint); serve `out/`; Playwright captures `desktop.png` (1440 wide, full page) and `mobile.png` (390 wide) of `/` and each app route into `.impeccable/review/`; walk the demo flow end to end.
- [ ] Run the impeccable detector on changed targets; fix mechanical findings; run the unslop checklist; one fix batch, one confirm round.
- [ ] impeccable finish reviewer → act on disposition; impeccable documenter → `DESIGN.md` + `.impeccable/design.json`.
- [ ] README links + structure; create private GitHub repo `ahmed3142/clearpath`, push; `vercel --prod` from the repo (static `out/`), record URL in `../HACKATHON.md`.
