# ClearPath

An AI customs-clearance co-pilot for Bangladesh. It reads a shipping invoice and drafts the Bill of Entry: HS codes, a duty estimate and the Single Window permits the goods need, ready to key into ASYCUDA World.

[Live prototype](TODO) · [Video pitch](TODO) · [Project Idea Doc](TODO)

<!-- TODO(submission): replace the three TODO links with the public Vercel URL, the YouTube link and the Google Drive PDF link. -->

> **Round 1 prototype.** This repo holds a static frontend mockup and docs. Every AI result on screen is precomputed sample data. There is no OCR, LLM or backend code yet. See [What's real and what's sample data](#whats-real-and-whats-sample-data).

Built by Team TI_TS for Aethermind 2026 (BRAC University Computer Club), track 2.5 Industry & Enterprise Automation.

## The problem

- Clearing an import container at Chattogram takes 11 to 13 days. NBR's 2022 Time Release Study measured 11 days 6 hours. NBR's April 2026 study put it at 13.2 days, as reported by The Daily Star (Oct 2026).
- More than half the clearance cycle, 7.4 of 13.2 days, passes before the Bill of Entry is even filed (NBR April 2026 study, via The Daily Star).
- In NBR's 2022 study, about three-quarters of clearance time at Chattogram (75%) sat with importers and their C&F agents. The port accounted for 14% and customs for 8%.
- Since 1 July 2025, certificates, licences and permits from 19 organisations must be submitted through the Bangladesh Single Window (BSW). Paper permits are no longer accepted. A missing permit stalls the shipment.

Free local tools (DutyBD, dutycalculatorbd, the NBR duty calculator) work out the duty once you already know the HS code. ClearPath starts one step earlier, from the invoice, and ends at a checked declaration.

Sources are listed under [Data sources](#data-sources).

## What it does

Six steps on one consignment:

1. **Upload.** Drop in the commercial invoice and packing list, plus the bill of lading and L/C.
2. **Extract.** Line items (description, quantity, unit price, value, country of origin) go into a table. Click a row to see its source text on the document.
3. **Classify.** Each line gets the top 3 HS codes from the NBR tariff, each with a confidence score and a one-line reason. Low-confidence lines are flagged. The agent confirms every code.
4. **Duty.** CD, RD, SD, VAT, AT and AIT per line and in total (SAD Box 47 order), worked out from the assessable value, plus the landed cost.
5. **BSW permits.** Which Single Window permits the goods need, which agency issues them, and why each one was flagged.
6. **Bill of Entry.** A draft laid out in SAD boxes, with a validation checklist, ready to key into ASYCUDA World. Print it, or copy the box values as plain text.

ClearPath prepares and checks the declaration. It does not submit anything to ASYCUDA World.

## What's real and what's sample data

### Not built yet

- There is no OCR, LLM, HS model, rule engine, backend, database or API call in this repo. Competition rule 5.3 bans backend, database, API integration and AI/ML code before 11 Dec 2026, 12:00 PM. We build those parts from 11 to 20 Dec 2026.
- The upload step simulates progress. It does not read your files.
- Every extraction, HS suggestion, confidence score, duty figure and permit flag on screen is precomputed and stored as static data. App screens carry a "Round 1 prototype · sample data" label.
- The confidence scores are illustrative. We have no accuracy measurements yet. We will measure HS accuracy on a test set during the build and report the result.

### Invented for the demo

- The consignment: a Dhaka electronics importer shipping six product lines from Shenzhen to Chattogram.
- All company names, BIN, IRC, AIN, LC, invoice and Bill of Entry numbers. They follow the official formats but are made up.
- The declarations queue on the dashboard and its numbers.
- Any persona or scenario on the landing page. It is marked as illustrative.

### Real, checked against official sources on 4 Dec 2026

**HS codes and duty rates** for the six sample lines are FY2026-27 values (1 July 2026 to 30 June 2027) from NBR's Operative Tariff and the Bangladesh Customs duty calculator. Descriptions and statutory CD match the NBR First Schedule for FY2026-27. Rates are percentages of assessable value. AIT and AT assume a commercial importer.

| # | Sample item | HS code | CD | RD | SD | VAT | AT | AIT | TTI | Check it |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Wi-Fi 6 router, dual-band | 8517.62.30 | 10 | 0 | 0 | 0 (see note) | 7.5 | 2 | 20.25% | [calculator](https://bangladeshcustoms.gov.bd/trade_info/duty_calculator?hscode=85176230) |
| 2 | Bluetooth earbuds | 8518.30.00 | 25 | 5 | 0 | 15 | 7.5 | 5 | 64.25% | [calculator](https://bangladeshcustoms.gov.bd/trade_info/duty_calculator?hscode=85183000) |
| 3 | LED bulbs | 8539.52.00 | 25 | 5 | 0 | 15 | 7.5 | 5 | 64.25% | [calculator](https://bangladeshcustoms.gov.bd/trade_info/duty_calculator?hscode=85395200) |
| 4 | Li-ion power bank | 8507.80.10 | 10 | 0 | 0 | 15 | 7.5 | 5 | 39.75% | [calculator](https://bangladeshcustoms.gov.bd/trade_info/duty_calculator?hscode=85078010) |
| 5 | USB-C PD wall charger, 20 W or more | 8504.40.90 | 10 | 0 | 0 | 15 | 7.5 | 5 | 39.75% | [calculator](https://bangladeshcustoms.gov.bd/trade_info/duty_calculator?hscode=85044090) |
| 6 | Smartwatch | 8517.62.70 | 25 | 5 | 0 | 15 | 7.5 | 5 | 64.25% | [calculator](https://bangladeshcustoms.gov.bd/trade_info/duty_calculator?hscode=85176270) |

Notes on the rates:

- **Router VAT.** The Operative Tariff shows 0% VAT for 8517.62.30. The current VAT exemption, SRO 127-Ain/2026/332-Mushak, names only "computer modem" for this code at the import stage. If customs charges 15% VAT, the TTI rises from 20.25% to 36.75%. The mockup flags this gap rather than hiding it.
- **Charger code.** A 20 W PD charger is above the 10 VA limit of 8504.40.10, so 8504.40.90 is our reading of the tariff text. It is not an NBR ruling.
- **Smartwatch.** 8517.62.70 "Smart watch" is a new national line in FY2026-27.
- **TTI formula.** TTI = CD + RD + SD×(1+CD+RD) + VAT×(1+CD+RD+SD) + AIT + AT×(1+CD+RD+SD), with rates as fractions. It reproduces every duty calculator value above.
- **Assessable value** = CIF + a landing charge of 1%, under Customs Valuation Rules 2000, rule 10(2).
- **Exchange rate.** USD 1 = BDT 124.75 is illustrative. It is Bangladesh Bank's weighted average on 2 Dec 2026, not a published customs rate.

**Permit flags** follow the BSW, BTRC, BSTI and Import Policy Order sources below.

| Sample item | Flag shown | Basis |
|---|---|---|
| Wi-Fi router | Required: BTRC import NOC and radio equipment enlistment certificate. Must be dual-band and support IPv6. | BTRC radio equipment guideline 2024 (wireless routers named under §8, prior NOC under §12, IPv6 under §9); BTRC single-band ban reported by The Financial Express, 10 Aug 2025 |
| Bluetooth earbuds | Likely: BTRC NOC. Confirm before filing. | The guideline covers 2.4 GHz radio equipment with no low-power exemption. Whether customs demands it at clearance is not confirmed. |
| Smartwatch | Likely: BTRC NOC. Confirm before filing. | Same as earbuds |
| LED bulbs | Required: BSTI, BDS IEC 62612:2015 | BSTI mandatory product list, item 301; Import Policy Order 2026–2029, Appendix-4, item 73 |
| Power bank | No agency permit found | BSTI's list covers primary batteries only. No DoE or DoEX permit found. |
| USB-C charger | No agency permit found | Not on BSTI's list. No BTRC requirement found. |

**Bill of Entry layout.** Box numbers and labels follow NBR's ASYCUDA World "Detailed Declaration" SAD hardcopy form. Customs office code 301 is Customs House, Chattogram.

Tariffs change with every June budget and with mid-year SROs. ClearPath is a prototype, not customs or legal advice. Do not file using these figures. Check the live tariff.

## How it will work

This is the plan for the build phase, 11 to 20 Dec 2026. None of it is in this repo yet. The stack is proposed and may change.

```
Upload (web app)
   │
   ▼
OCR + extraction ──▶ HS code engine ──▶ Bill of Entry generator (SAD)
(text → line items)  (RAG over NBR tariff,          │
                      top 3 + confidence)           ▼
                                        Duty engine + BSW permit checker
                                                    │
                                                    ▼
                                    Agent review (confirms HS codes, edits)
                                                    │
                                                    ▼
                                    Export: draft B/E + permit/error checklist
```

| Part | Plan |
|---|---|
| OCR | Tesseract and/or a cloud OCR API. English documents first, Bangla later. |
| Extraction | An LLM with structured output turns raw text into normalised line items. |
| HS code engine | Embeddings and vector search (RAG) over the NBR operative tariff's 8-digit lines. Returns the top 3 codes with confidence. The agent confirms. |
| Duty engine | Rule-based CD, RD, SD, VAT, AT and AIT from the tariff and current SROs. |
| Permit checker | Rules that map HS codes and product attributes to BSW permits. |
| SAD generator | Fills the Bill of Entry boxes from confirmed data and runs the validation checklist. |
| Backend | Python, FastAPI |
| Data | PostgreSQL and a vector store |
| Frontend | This Next.js app, connected to the API |

## Tech stack of this mockup

- Next.js 16.5, App Router, static export (`output: "export"`, `trailingSlash: true`)
- React 19.3
- TypeScript 5
- Tailwind CSS 4.3
- Anek Latin and Anek Bangla from Google Fonts, loaded with `next/font` and served from the site
- lucide-react 1.87 for icons
- motion 14.14 for the landing hero animation
- Vercel for static hosting

## Run locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev     # dev server at http://localhost:3000
npm run build   # static export to out/
npx serve out   # preview the export (npm start does not apply to a static export)
```

## Project structure

Routes (every one is a static page; the demo keeps its progress in `sessionStorage`):

| Route | Screen |
|---|---|
| `/` | Landing page |
| `/app/` | Declarations queue (sample data) |
| `/app/declaration/upload/` | Step 1: the four shipping documents |
| `/app/declaration/extract/` | Step 2: line items traced to the invoice |
| `/app/declaration/classify/` | Step 3: HS codes, top 3 with confidence; the agent confirms |
| `/app/declaration/duty/` | Step 4: CD, RD, SD, VAT, AT and AIT per line |
| `/app/declaration/permits/` | Step 5: BSW permit checks |
| `/app/declaration/bill-of-entry/` | Step 6: the SAD-format draft and the checks before filing |

Source:

- `src/app/`: routes and layouts
- `src/components/landing/`: landing page sections
- `src/components/app/`: the app shell, the Bill of Entry rail and one folder per step
- `src/components/sad/`: SAD form pieces (box tag, cell, stamp)
- `src/lib/sample-data.ts`: every value on screen (sample consignment, FY2026-27 tariff lines, BSW permits, SAD boxes, checks)
- `src/lib/demo-store.tsx`: demo progress in `sessionStorage`

Docs in this repo:

- `PRODUCT.md`: product brief, users and principles
- `docs/`: Round 1 design notes

## AI and tools used

Listed as required by Aethermind 2026 rule 7.2.

### AI tools

| Tool | What we used it for |
|---|---|
| Claude Code (Anthropic) | Helped write the mockup code, the UI copy, this README and the sample data. |
| Claude Code (Anthropic) | Helped with desk research on tariffs, BSW permits, the SAD form and the problem figures. A person checked every figure we use against its cited source. |
| macOS built-in text-to-speech | Narration of the video pitch. The video labels it as an AI voiceover. |
| Claude Code (Anthropic) | Helped write the video pitch: the Remotion project that assembles it and the script that records the prototype footage. The end card says so. |

- The mockup calls no AI service at runtime.
- Any AI-made image or video we use carries a visible label.

### Video tools

The video pitch is assembled in code. The footage is screen capture of this prototype; the narration is the AI voice above.

| Name | Used for | License |
|---|---|---|
| [Remotion](https://www.remotion.dev) 4.0.548 | Video assembly: scenes, captions, timing | Remotion License, free for individuals and teams of 3 or fewer |
| [Playwright](https://playwright.dev) | Footage capture: drives the prototype in Chromium and records it | Apache-2.0 |
| [FFmpeg](https://ffmpeg.org) | Encoding the footage and the voice (H.264, loudness normalisation) | LGPL-2.1 / GPL |
| [Anek Latin](https://fonts.google.com/specimen/Anek+Latin) and [Anek Bangla](https://fonts.google.com/specimen/Anek+Bangla) | Type in the video, same as the app | SIL Open Font License 1.1 |

### Open-source libraries and fonts

| Name | Used for | License |
|---|---|---|
| [Next.js](https://nextjs.org) | Framework and static export | MIT |
| [React](https://react.dev) | UI | MIT |
| [TypeScript](https://www.typescriptlang.org) | Language | Apache-2.0 |
| [Tailwind CSS](https://tailwindcss.com) | Styling | MIT |
| [lucide-react](https://lucide.dev) | Icons | ISC |
| [motion](https://motion.dev) | Animation | MIT |
| [Anek Latin](https://fonts.google.com/specimen/Anek+Latin) and [Anek Bangla](https://fonts.google.com/specimen/Anek+Bangla) by Ek Type | Latin and Bangla type | SIL Open Font License 1.1 |
| [@tailwindcss/turbopack](https://tailwindcss.com) (dev) | Tailwind CSS build integration | MIT |
| [ESLint](https://eslint.org) and [eslint-config-next](https://nextjs.org/docs/app/api-reference/config/eslint) (dev) | Linting | MIT |
| [@types/node, @types/react, @types/react-dom](https://github.com/DefinitelyTyped/DefinitelyTyped) (dev) | Type definitions | MIT |

### Services

- **Vercel**: hosts the static mockup.
- **Google Fonts**: font files. `next/font` downloads them at build time and serves them from our own site.
- **GitHub**: code hosting.

### Planned for the build phase

FastAPI, PostgreSQL, a vector store, Tesseract or a cloud OCR API, and an LLM API. We will list the exact choices here when we add them.

## Data sources

Tariff, duty and the Bill of Entry:

- Bangladesh Customs Operative Tariff, per-code search, e.g. [85176230](https://bangladeshcustoms.gov.bd/users/search_operative_tariff?description=85176230)
- [Bangladesh Customs duty calculator](https://bangladeshcustoms.gov.bd/trade_info/duty_calculator)
- NBR First Schedule FY2026-27: [Chapter 85](https://nbr.gov.bd/uploads/tariff_schedule/Chapter_851.pdf), [Chapter 91](https://nbr.gov.bd/uploads/tariff_schedule/Chapter_91.pdf), [Chapter 94](https://nbr.gov.bd/uploads/tariff_schedule/Chapter_94.pdf)
- [Regulatory duty SRO 248-Ain/2026/78](https://nbr.gov.bd/uploads/sros/248._%E2%80%8DSRO-RD-2026-New_.pdf) (5% RD on 25% CD lines from 1 Jul 2026)
- [VAT exemption SRO 127-Ain/2026/332-Mushak](https://nbr.gov.bd/uploads/sros/VAT_SRO-127.pdf)
- [Finance Bill 2026-27](https://bangladeshcustoms.gov.bd/budget/Finance-BILL-2026-2027.pdf) (SD Table-1)
- [Customs Valuation Rules 2000](https://bangladeshcustoms.gov.bd/sro/9._SRO57-Law-2000-1821-Cus_2000_CustomsValuation(DeterminationOfValueForImportedGoods)Rules-2000_.pdf), rule 10(2)
- [Bill of Entry SAD form](https://bangladeshcustoms.gov.bd/download/Bill_of_Entry_SAD_form.pdf), linked from the [Customs Clearance page](https://bangladeshcustoms.gov.bd/trade_info/customs_clearance)
- [Customs office codes](https://customs.gov.bd/portal/services/billTracking/billTracking.jsf) (bill tracking dropdown)
- [Bangladesh Bank exchange rate, 2 Dec 2026](https://www.bb.org.bd/econdata/exchange_rate/exchange_rate_02_12_2026.pdf)

Bangladesh Single Window and permits:

- [NBR press release, 30 Jun 2025](https://nbr.gov.bd/uploads/public-notice/%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A7%87%E0%A6%B8_%E0%A6%B0%E0%A6%BF%E0%A6%B2%E0%A6%BF%E0%A6%9C-NSW_30062025.pdf) (BSW mandatory from 1 Jul 2025, 19 organisations)
- [BSW CLP type list](https://bswnbr.gov.bd/trade-server/wp-content/uploads/2024/02/CLP-in-Prod.pdf) and the [BSW downloads page](https://bswnbr.gov.bd/en/downloads/downloads)
- [BTRC BSW submission manual](https://bswnbr.gov.bd/trade-server/wp-content/uploads/2026/04/CLP-380138023803-38053811-3813-Submission-Manual.pdf)
- [BTRC guideline for import of radio equipment, 2024](https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-btrc/2026/7/7290ebc4-0992-4ddb-ac5c-38d9fe5c20c6.pdf)
- [The Financial Express, 10 Aug 2025](https://thefinancialexpress.com.bd/trade/btrc-reinstates-ban-on-single-band-router-import-production) (single-band router ban)
- [Import Policy Order 2026–2029](https://mincom.gov.bd/pages/policies)
- [BSTI list of mandatory products](https://bsti.gov.bd/pages/static-pages/6922dcba933eb65569e11af8)

Problem figures:

- [NBR Time Release Study 2022](https://nbr.gov.bd/uploads/publications/TRS_2022.pdf) (11 days 6 hours at Chattogram; 75% importers and C&F agents, 14% port, 8% customs)
- [The Daily Star, 23 Oct 2026](https://www.thedailystar.net/business/economy/news/ctg-port-clearance-slows-post-declaration-delays-double-4305231) (NBR April 2026 study: 13.2 days; 7.4 days before filing)
- [The Business Standard, 30 Jun 2025](https://www.tbsnews.net/node/1177691) (paper permits no longer valid)

## Team

Team TI_TS

## Competition

Aethermind 2026, the National Innovation Challenge by BRAC University Computer Club. Track 2.5, Industry & Enterprise Automation. UN SDG targets: 9.4 (primary), 8.2 (secondary), 16.6.

## License

MIT. See [LICENSE](LICENSE).
