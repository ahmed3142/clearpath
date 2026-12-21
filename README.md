# ClearPath

An AI customs-clearance co-pilot for Bangladesh. It reads a shipping invoice and drafts the Bill of Entry: HS codes, a duty estimate and the Single Window permits the goods need, ready to key into ASYCUDA World.

[Live prototype](https://clearpath-bd.vercel.app) · [Video pitch](https://www.youtube.com/watch?v=Nkv7dcJVKDE) · [Pitch deck](https://drive.google.com/file/d/17kUBS5kPfuTA2uoa-Q1FDIX3quEtEDyu/view?usp=drivesdk) · [API docs (Swagger UI)](https://api-production-7cdcb901.up.railway.app/docs)

> **Build phase, 11 to 20 Dec 2026.** The backend in [`backend/`](backend/README.md) reads an invoice, suggests HS codes, works out the taxes and permits, and drafts the Bill of Entry. The API has been online since 20 Dec, and every step of the live site uses it, for the sample consignment or an invoice you upload. The live site reads invoices with the offline reader until an AI reader is chosen. See [What's real and what's sample data](#whats-real-and-whats-sample-data).
>
> **Joining the build?** Start with [Set up the whole project](#set-up-the-whole-project), then [What's left, and how to do it](#whats-left-and-how-to-do-it).

Built by Team TI_TO for Aethermind 2026 (BRAC University Computer Club), track 2.5 Industry & Enterprise Automation.

## The problem

- Clearing an import container at Chattogram takes 11 to 13 days. NBR's 2022 Time Release Study measured 11 days 6 hours. NBR's April 2026 study put it at 13.2 days, as reported by The Daily Star (Oct 2026).
- More than half the clearance cycle, 7.4 of 13.2 days, passes before the Bill of Entry is even filed (NBR April 2026 study, via The Daily Star).
- In NBR's 2022 study, about three-quarters of clearance time at Chattogram (75%) sat with importers and their C&F agents. The port accounted for 14% and customs for 8%.
- Since 1 July 2025, certificates, licences and permits from 19 organisations must be submitted through the Bangladesh Single Window (BSW). Paper permits are no longer accepted. A missing permit stalls the shipment.

Free local tools (DutyBD, dutycalculatorbd, the NBR duty calculator) work out the duty once you already know the HS code. ClearPath starts one step earlier, from the invoice, and ends at a checked declaration.

Sources are listed under [Data sources](#data-sources).

## What it does

Six steps on one consignment:

1. **Upload.** Drop in the commercial invoice (PDF, PNG or JPEG). The packing list, bill of lading and L/C are not read yet; you type in the details they carry.
2. **Extract.** Line items (description, quantity, unit price, value, country of origin) go into a table. Click a row to see its source text on the document.
3. **Classify.** Each line gets the top 3 HS codes from the NBR tariff, each with its official wording, a one-line reason and the tax it would carry. You can also type a code. The agent confirms every code.
4. **Duty.** CD, RD, SD, VAT, AT and AIT per line and in total (SAD Box 47 order), worked out from the assessable value, plus the landed cost.
5. **BSW permits.** Which Single Window permits the goods need, which agency issues them, and why each one was flagged.
6. **Bill of Entry.** A draft laid out in SAD boxes, with a validation checklist, ready to key into ASYCUDA World. Print it, or copy the box values as plain text.

ClearPath prepares and checks the declaration. It does not submit anything to ASYCUDA World.

## What's real and what's sample data

### Built so far in the build phase

- **Duty engine and API** (`backend/`, from 13 Dec 2026). Works out CD, RD, SD, VAT, AT and AIT for each line. It reproduces every figure the Round 1 mockup published, to the taka. The Duty step shows its figures when the site is connected to the API.
- **Full tariff** (`backend/app/tariff/`). All 7,446 lines of the FY2026-27 Operative Tariff, fetched from Bangladesh Customs on 13 Dec 2026. The duty API needs only an HS code.
- **Lines it refuses to calculate.** 33 lines are marked for manual duty, nearly all because they are taxed in taka, not as a percentage: BDT 4000 per tonne of sugar, BDT 25 per ml of vape liquid. The Operative Tariff shows these as bare numbers that can look like percentages, so we read them from NBR's First Schedule.
- **Minimum customs values.** The API warns on 394 lines where customs may tax a value other than the invoice price, mostly from NBR's minimum value order (SRO 189-Ain/2026/44). It does not work out the minimum yet.
- **Permit checker** (`backend/app/permits/`, from 16 Dec 2026). Flags the Single Window and agency documents a consignment needs, from 24 rules covering 12 agencies and the importer's bank. Each rule cites the official text it follows and the date we checked it. A rule marked "check" asks the agent to confirm, for example where the source is unsure or the tariff lines are our own reading. Lines no rule covers get "none found in the rules we checked", never "not needed". The BSW permits step shows its checks when the site is connected to the API (below).
- **HS code model** (`backend/app/hs/`, from 17 Dec 2026). Our fine-tuned model ranks the tariff's lines for an invoice line, offline on the CPU (`POST /v1/hs/suggest`). Its scores put the codes in order; they are not probabilities, and the screens never show them. The Classify step shows its top 3 when the site is connected to the API.
- **Bill of Entry builder** (`backend/app/boe/`, from 17 Dec 2026). Fills the boxes of NBR's SAD form, works out each line's taxes with the duty engine, and runs 9 checks before filing (`POST /v1/boe/draft`).
- **Reading invoices** (`backend/app/extract/`, from 19 Dec 2026). `POST /v1/extract` reads one invoice (PDF, PNG or JPEG; up to 10 MB and 10 pages) with Claude or OpenAI when the server has a key, and otherwise with an offline reader on the server. Every value carries its place on the page. Line sums and FOB + freight + insurance = CIF are checked; a mismatch is flagged, never corrected. Document text is treated as data, never as instructions. If the AI reader fails, the offline reader answers and the screen says so.
- **Website connected to the API** (from 17 Dec 2026; Upload, Extract, Classify and Duty from 19 Dec). When the site is built with `NEXT_PUBLIC_API_URL`, every step is worked out by the API: you upload your own invoice or use the sample, correct what was read, and add the shipment details an invoice does not carry. Classify offers the top 3 codes or one you type, checked against the tariff, and no line starts confirmed. Duty, BSW permits, the Bill of Entry, the draft rail and the queue row follow your choices. If the API cannot be reached, the screens say so and show the sample results.
- **Choosing Claude or OpenAI** (`backend/eval/documents/`, `backend/tools/compare_readers.py`). Ten made-up test invoices (4 clean PDFs, 3 simulated scans, 3 simulated photos) with hand-checked answers, and a tool that runs both readers on them. No paid run has been made yet, so neither is chosen.
- **Limits.** 120 requests a minute per address, 10 of them uploads; bodies up to 512 KB, uploads up to 12 MB. PDFs are opened in a separate process with time and memory limits.
- **One laptop, offline.** `docker-compose.yml` runs the API and the website together. [`docs/deploy.md`](docs/deploy.md) explains how to put both online.
- **Checked against official sources.** Each check has its own limits:
  - Our total tax incidence (%) matches the Bangladesh Customs duty calculator on 300 of 300 random codes ([report](backend/reports/duty-verification.json)). This checks the six rates taken together, not each one.
  - Our customs duty column matches NBR's First Schedule on 7,426 codes. Two cashew nut lines are lower in the live tariff, and 14 are fixed amounts ([report](backend/reports/schedule-crosscheck.json)).
  - Our list of codes is identical to the First Schedule in 95 of 96 chapters. In chapter 84 the live tariff has four codes where the schedule has two. NBR's list of files leaves out chapter 63, so we read it from the same folder as the other chapters, after checking it is this year's file.

- **HS accuracy at 8 digits, scored once** (20 Dec 2026, [report](backend/reports/hs-accuracy.json)). On 191 invoice-style products our model had never seen, the right code was **first for 51 (27%)** and **in the top 3 for 88 (46%)**. With this few products, the true rates could be 21 to 33% and 39 to 53% (95% interval). So the top 3 misses more often than it hits, and the agent confirms every code. How we tested, and the limits: [task 5](#5-finish-and-freeze-the-test-set).

### Not built yet

- There is no database. The server keeps no invoice after answering; your upload, corrections and choices stay in the browser tab (`sessionStorage`, and page images in memory only). Competition rule 5.3 banned backend, database, API integration and AI/ML code before 11 Dec 2026, 12:00 PM, so all of it was written from then on.
- Only the commercial invoice is read. The packing list, bill of lading and L/C are not.
- Reading with Claude or OpenAI needs a key on the server. Neither is chosen yet (above).
- **Without the API** (the default build), every extraction, HS suggestion, confidence score, Duty-step figure, permit flag, check and Bill of Entry box is precomputed in `src/lib/sample-data.ts`, and app screens carry a "Round 1 prototype · sample data" label. The upload step then uses only the sample documents. Confirming an HS code or marking a permit switches between precomputed states; a code other than the preset pick is worked out in the browser from its sample rates (`dutyFor()`, plain arithmetic). The confidence scores there are made-up numbers, not measured accuracy, and the live Classify step shows none.

### Invented for the demo

- The consignment: a Dhaka electronics importer shipping six product lines from Shenzhen to Chattogram.
- All company names, addresses and vessels, and every BIN, IRC, AIN, LC, invoice and Bill of Entry number. They follow published formats where we found one, but they are made up. Notes in `src/lib/sample-data.ts` say which formats we could not confirm.
- The declarations queue on the dashboard and its numbers. Free days before demurrage are sample values; port free-time rules were not checked. B/E references are dummy numbers, zero-padded so they cannot match a real Chattogram filing.
- The people and workflows on the landing page. They are marked as illustrative, not customer stories.
- The pricing on the landing page. It is a proposal. Nothing is charged in the prototype.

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

This was the plan at the start of the build phase. What is built is listed under [Built so far](#built-so-far-in-the-build-phase). Two things changed: there is no database or vector store, because the tariff, the rules and the model's vectors ship as files; and the HS engine is our own model, which ranks the tariff lines itself, with no LLM and no confidence score.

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
- TypeScript 5.9
- Tailwind CSS 4.3
- Anek Latin and Anek Bangla from Google Fonts, loaded with `next/font` and served from the site
- lucide-react 1.87 for icons
- motion 14.14 for the landing hero animation
- Vercel for static hosting
- Vitest 4.1 for unit tests

## Set up the whole project

Everything needed to run, test and change ClearPath is in this repo and its [releases](https://github.com/ahmed3142/clearpath/releases). Only keys and the team's private files are not: see [What is not in the repo](#what-is-not-in-the-repo).

### Tools

| Tool | Used for |
|---|---|
| Git and the GitHub CLI (`gh`) | Code and pull requests |
| Node.js 24 and npm (Node.js 20.19 is the minimum) | The website |
| [uv](https://docs.astral.sh/uv/) | The backend and `ml/`; it installs Python 3.12 for you |
| Docker, or Colima on a Mac (optional) | The backend's container, as CI builds it |
| A Kaggle account and the Kaggle CLI (optional) | Only to train the model again |

On a Mac with Homebrew: `brew install node@24 uv gh`, and `brew install colima docker` for containers. To read scans and photos with the offline reader outside the container, also `brew install tesseract`.

### 1. Get the code

```bash
git clone https://github.com/ahmed3142/clearpath.git
cd clearpath
```

### 2. The website

```bash
npm ci          # install the exact versions in package-lock.json
npm run dev     # dev server at http://localhost:3000 (the demo starts at /app/)
npm run build   # static export to out/
npx serve out   # preview the export (npm start does not apply to a static export)
npm run lint    # ESLint
npm test        # unit tests (Vitest)
```

`npm run build` writes plain HTML, CSS and JavaScript to `out/`. Any static host can serve that folder.

### 3. The backend

```bash
cd backend
uv sync                                    # Python 3.12 and the locked packages
cp .env.example .env                       # local settings; never commit .env
uv run uvicorn app.main:app --reload       # http://localhost:8000/docs
```

The tariff and the HS model (`app/hs/data/model.onnx`, 67 MB) are in the repo. The API needs no download, no database and no internet, and about 1 GB of memory. Endpoints and data: [`backend/README.md`](backend/README.md).

To read invoices with Claude or OpenAI, put `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` in `backend/.env` (see `backend/.env.example`). Without a key, use the container (step 5), which has the offline reader built in.

### 4. The website with the backend

To work the Bill of Entry and permits out with the API, start it (step 3) and set its address before you run or build the site. Next.js writes `NEXT_PUBLIC_` values into the JavaScript at build time, so change it and build again. `.env.example` shows the setting.

```bash
cp .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
CLEARPATH_API_URL=http://localhost:8000 npm test   # also runs the tests against the API
```

The API accepts calls only from the origins in its `CLEARPATH_ALLOWED_ORIGINS` (default `http://localhost:3000`).

### 5. The container

```bash
colima start --cpu 2 --memory 4            # on a Mac with Colima; skip with Docker Desktop
docker build -t clearpath-api backend
docker run --rm -p 8000:8000 -e CLEARPATH_ALLOWED_ORIGINS=http://localhost:3000 clearpath-api
colima stop                                # when you are done
```

This is the image a host runs. It reads `PORT` when the host sets one.

### The whole stack on one laptop, offline

```bash
docker compose build        # once, with internet
docker compose up -d        # then works with Wi-Fi off: http://localhost:3000
docker compose down
```

The website is built with the API's address and served by nginx. The compose file passes the API no key, so it reads uploads with the offline reader.

### 6. The HS model

The app serves `backend/app/hs/data/model.onnx` and needs nothing else. To export or train the model again:

- the release [`hs-model-v1`](https://github.com/ahmed3142/clearpath/releases/tag/hs-model-v1) holds the full-precision trained model and the prepared training data, with how to use each;
- the steps are in [`ml/README.md`](ml/README.md). Training runs on Kaggle's GPU from your own Kaggle account. Your Kaggle token stays in `~/.kaggle/`, never in the repo or a chat.

### 7. Checks before every pull request

CI runs these on every pull request (`.github/workflows/ci.yml`). Run them first:

```bash
npm run lint && npx next typegen && npx tsc --noEmit && npm test && npm run build
(cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest --cov=app --cov-fail-under=80)
(cd ml && uv run ruff check . && uv run ruff format --check . && uv run pytest --cov=hsmodel --cov-fail-under=100)
docker build -t clearpath-api backend
```

Keep the backend's `app/` at 100% coverage; CI fails below 80%.

### What is not in the repo

- **Keys.** Claude, OpenAI, Kaggle and the host each need one. Make your own in the team's accounts. Keep it in `backend/.env` on your machine, or in the host's settings; never in git, a chat or a screenshot. A key pasted anywhere counts as exposed: revoke it and make a new one. To store a key without it showing on screen: `read -rs KEY; printf 'OPENAI_API_KEY=%s\n' "$KEY" >> backend/.env; unset KEY`. Set a spending limit on every API account.
- **The 200 test products,** their label sheets and their answers. They stay inside the team. They are never uploaded anywhere (Kaggle included) and never used for training: see [task 5](#5-finish-and-freeze-the-test-set).
- **The team's planning notes and pitch files,** shared inside the team.

## What's left, and how to do it

Status on 20 Dec 2026. The build window closes on 20 Dec at 11:59 PM. Demo Day is 21 Dec, with the code frozen at 2:00 PM.

| Part | Status |
|---|---|
| Backend: tariff, duty, permits, HS model, Bill of Entry, reading invoices | Done |
| Website: every step worked out by the API, for an uploaded invoice or the sample | Done, and live since 20 Dec |
| Backend online and the live site connected to it | Done on 20 Dec: [task 1](#1-put-the-backend-online). The AI reader needs its key on the host |
| Small fixes on the Duty and Classify steps | Done: tasks [2](#2-connect-the-duty-step) and [3](#3-connect-the-classify-step) |
| Choose Claude or OpenAI for reading invoices | To do: [task 4](#4-read-real-documents); needs keys |
| Test set labelled, frozen and scored | Done on 20 Dec: the right code is in the top 3 for 46% ([task 5](#5-finish-and-freeze-the-test-set)). To do: [task 6](#6-measure-the-8-digit-choice) |
| A product, proof and release | Partly done: tasks [7](#7-make-it-a-product) to [9](#9-release) |

### How we work

- **Small pull requests** from your own GitHub account, merged only when CI is green. Merge with **a merge commit**: squash and rebase erase who wrote what, and when.
- **Push every day until 20 Dec.** Competition rule 5.2 counts the days with commits. GitHub counts days in UTC, so push between 6 AM and 10 PM Bangladesh time. Never backdate a commit.
- **Say who takes a task before starting it,** so two people don't build the same thing.
- **List every new AI tool, API and library** under [AI tools, APIs and open-source software used](#ai-tools-apis-and-open-source-software-used) (rule 7.2).
- **Taxes, permits and checks stay plain code,** never an LLM. The app never says "no permit needed"; it says none was found in the rules checked.
- **A model score is not a probability.** Never show it as a percentage or call it confidence.

### 1. Put the backend online

**Done on 20 Dec.** The API runs on Railway (Singapore) at https://api-production-7cdcb901.up.railway.app, and [the live site](https://clearpath-bd.vercel.app) is built with that address. Neither host deploys from GitHub by itself: after merging to `main`, deploy again as [`docs/deploy.md`](docs/deploy.md#deploying-again) says. The steps below are how it was done.

The site on Vercel is static files; the backend runs on its own server and keeps the HS model in memory. The full steps, with the host's settings and a checklist, are in [`docs/deploy.md`](docs/deploy.md).

1. Choose a host that runs a Docker image with **1 CPU and 2 GB of memory** and **does not sleep when idle**. Under the worst crafted upload we tried, the API reached 841 MB of 1 GB ([`docs/deploy.md`](docs/deploy.md)), so 2 GB leaves room. A sleeping server takes too long to wake on stage, so check the plan's rule on sleeping before you pay.
2. Deploy `backend/` with its `Dockerfile`.
3. On the host, set `CLEARPATH_ALLOWED_ORIGINS=https://clearpath-bd.vercel.app`. To test from a Vercel preview, add its address after a comma.
4. Check that `https://<your-host>/health` answers and `https://<your-host>/docs` opens.
5. On Vercel, in the repo owner's account: connect the project to this repo, with `main` as the production branch. Under Settings → Environment Variables, set `NEXT_PUBLIC_API_URL=https://<your-host>`. Then redeploy, since Next.js writes the value in at build time.
6. Open `/app/declaration/bill-of-entry/` on the live site. Under the title it should say "Worked out by the ClearPath API".

**Before you put a Claude or OpenAI key on the host,** set a monthly spending limit in that provider's console. The API caps paid reads at 150 a day in all and 15 per address, then reads offline; lower the caps if the budget is small. Also set `CLEARPATH_CLIENT_IP_HEADER` as `docs/deploy.md` says; without it, every visitor shares one rate limit.

### 2. Connect the Duty step

Done. The draft rail's Box 42 now counts the same lines as the Duty step: one with no tax worked out is left out and named.

### 3. Connect the Classify step

Done in PR #17: the top 3 with their wording, reason, total tax and tax in taka, or a code the agent types, checked against the tariff. No score is shown, and no line starts confirmed. Every line whose codes differ in tax now shows by how much ("declared as X, these goods carry ৳… more tax than as Y"), from the tax each code carries. It doesn't say which code is right. Once the agent confirms the most taxed code, it shows no comparison, because naming a cheaper code could read as a hint to misdeclare. Left:

- The right code is in the top 3 for 46% of our test products (task 5), so the agent's confirmation stays required. The choice between the 8-digit lines inside a subheading still needs its own dev set (task 6).

### 4. Read real documents

Built in PRs #17 and #18: the reader in `backend/app/extract/` (Claude, OpenAI and an offline reader), the 10 test invoices in `backend/eval/documents/`, the comparison tool, and the Upload and Extract steps. Left:

1. Done (20 Dec): the scoring no longer lets a `value-not-on-page` warning excuse a wrong total, and an answer that broke the form counts in the cost per usable answer.
2. **Set a spending limit on both accounts, then run it:** `uv run python -m tools.compare_readers` in `backend/`. Try `--only clean-01-router-earbuds --runs 1` first, which is cheap. Check the prices file (`--prices`) against the official pricing pages on the day. The full run reads each document 3 times with each reader and writes the report.
3. **Choose** on field accuracy first, then cost per document, then speed. A reader that gets a total wrong without flagging it loses. The targets are at least 95% of fields right on clean PDFs, at least 85% on photos, and every bad total flagged.
4. Put the result, with the prices used and their date, in this README, and set `CLEARPATH_READER` on the host.

### 5. Finish and freeze the test set

**Done on 20 Dec, scored once** ([report](backend/reports/hs-accuracy.json)), at 8 digits, through the same search as the Classify step:

| 191 products | Right code | Share | 95% interval |
|---|---|---|---|
| Ranked first | 51 | 27% | 21 to 33% |
| In the top 3 | 88 | 46% | 39 to 53% |
| In the top 10 | 121 | 63% | 56 to 70% |

Nine of the 200 were left out before anything was scored: eight that are, or may be, the same product as a line in our public test invoices, and one that has no agreed code. The limits: the products and first labels were drafted by AI, the sample is small, and no customs officer has checked the codes.

How it was made: we test the HS search on 200 invoice-style lines that no model has seen. AI drafted the lines and their first labels. Each team member gives a second label, blind, to 50 lines; it takes about an hour.

- **All four sheets are back (19 Dec).** The second labels agree with the first on 199 of the 200 lines. The other was marked "Can't tell" and left out. The labellers chose between four close codes that included the first label, so this is easier than finding a code from nothing: say so whenever you quote it. The sheets are shared inside the team, not in this repo.
- **Labelling rules:** no AI, and no comparing with teammates. Search the web only to learn what a product is. Read the neighbouring lines on the "All lines" tab.
- **It is frozen and has had its one score.** A changed model must not be scored on it again: use the dev set from task 6. The report holds the SHA-256 of the frozen file and of the model.
- **Never** train on the 200, upload them anywhere (Kaggle included), or choose between versions by their score on them. The 50 public lines in PR #5 overlap them, so never tune on those either.

### 6. Measure the 8-digit choice

The model learned from US rulings, which stop at 6 digits. How well it picks Bangladesh's 8-digit line inside a subheading is only partly known. In the one-time test (task 5), the right 6-digit subheading was among the top 3 codes for 92 of 191 products, and the exact 8-digit code for 88. For "WIFI ROUTER AX3000", for example, it ranks the Wi-Fi card line (8517.62.50) above the router line (8517.62.30).

Build a separate dev set of Bangladesh invoice lines with 8-digit answers. Never take them from the 200, and check new lines against the 200 before using them. Measure on it, and improve the choice on that dev set only.

### 7. Make it a product

- Done: limits on file type, size, pages and requests; clear messages for a bad file and an AI timeout, with the offline reader taking over. No keys in the browser, and invoice text treated as data. Crafted files (a huge see-through PNG, a PDF that draws one shape 200,000 times, a 10-page scan, four photos at once) were sent to the container at 1 CPU and 1 GB: none crashed it, and a normal upload kept working ([`docs/deploy.md`](docs/deploy.md)).
- Done: a daily cap on paid AI reads, 150 a day in all and 15 per address (`CLEARPATH_AI_READS_PER_DAY`, `CLEARPATH_AI_READS_PER_ADDRESS_PER_DAY`). Past it, the offline reader answers and the screen says so.
- Left: a login that keeps each firm's data apart, or, if time runs short, a private link per declaration. The sample consignment already needs no login.
- Targets, still to be checked: the whole flow in under 60 seconds, and the whole stack running on one laptop with Wi-Fi off (`docker-compose.yml`).

### 8. Prove it

- Done: the final accuracy run on the frozen test set (task 5).
- A time study: 5 or more people new to ClearPath prepare the same invoice by hand (tariff PDFs and NBR's calculator) and with ClearPath. Report them as non-experts, with how many took part, never as customs agents.
- The real cost of each draft, from the API logs.
- A bug bash: everyone tries to break the main flow for two hours, and every crash is fixed.

### 9. Release

- Deploy, tag `v1.0.0`, and bring this README up to date: what's real and what's sample, the tools list, and the accuracy results.
- Rehearse the full demo on the live site, and record a backup video of it working.
- Keep a laptop ready with the backend and website running locally, in case the venue's internet fails.

### 10. Tidy up

- Done: PR #5 is closed. Its keyword search now lives in `backend/app/hs/`, and `ml/` holds training only.
- The repo owner invites the third coder, so all three coders commit from their own accounts.
- Permit rules marked "check" (medicines, food, chemicals) become "required" only with an official source that ties them to HS codes. They are in `backend/app/permits/rules/`.

## Project structure

Routes (every one is a static page; the demo keeps its progress in `sessionStorage`):

| Route | Screen |
|---|---|
| `/` | Landing page |
| `/app/` | Declarations queue (sample data) |
| `/app/declaration/` | Start of the demo declaration |
| `/app/declaration/upload/` | Step 1: the four shipping documents |
| `/app/declaration/extract/` | Step 2: line items traced to the invoice |
| `/app/declaration/classify/` | Step 3: HS codes, top 3 with wording, reason and tax; the agent confirms |
| `/app/declaration/duty/` | Step 4: CD, RD, SD, VAT, AT and AIT per line |
| `/app/declaration/permits/` | Step 5: BSW permit checks |
| `/app/declaration/bill-of-entry/` | Step 6: the SAD-format draft and the checks before filing |

Source, two levels deep:

```
src/
├── app/                  routes (App Router); every page is prerendered to static HTML
│   ├── app/              the demo: declarations queue, then declaration/ with one folder per step
│   ├── globals.css       design tokens and the Tailwind theme
│   ├── icon.svg          favicon
│   ├── layout.tsx        root layout; loads Anek Latin and Anek Bangla
│   └── page.tsx          landing page
├── components/
│   ├── app/              app shell, step nav, Bill of Entry rail; one folder per step
│   │                     (upload, extract, classify, duty, permits, boe) plus queue
│   ├── brand/            wordmark
│   ├── landing/          landing page sections and the sources they cite
│   ├── sad/              SAD form pieces: box tag, cell, stamp
│   └── ui/               button and the "Round 1 prototype · sample data" label
└── lib/
    ├── api/              ClearPath API client; Bill of Entry request and answer
    ├── cx.ts             class-name helper
    ├── declaration.ts    declaration state derived from the sample data or the API's answer
    ├── demo-store.tsx    demo progress in sessionStorage; "Reset demo" clears it
    ├── format.ts         number formatting for taka, dollars and kilograms
    ├── live-declaration.tsx  asks the API for the draft when your choices change
    ├── sad-labels.ts     SAD box labels in English and Bangla
    ├── sample-data.ts    every value on screen, with the source for each tariff and permit figure
    └── steps.ts          the six steps and their routes
```

Other files:

- `backend/`: the API: tariff, duty, permits, HS model, Bill of Entry ([README](backend/README.md))
- `ml/`: training the HS model ([README](ml/README.md))
- `.github/workflows/ci.yml`: the checks every pull request must pass
- `next.config.ts`: static export settings
- `vercel.json`: tells Vercel to use the Next.js preset
- `PRODUCT.md`: product brief, users and principles
- `DESIGN.md`: design system (colours, type, layout, components)
- `docs/superpowers/`: Round 1 design spec and implementation plan
- `.impeccable/surfaces/`: design brief for the landing page and the demo app
- `AGENTS.md`: notes for coding agents, written by `next dev`

## AI tools, APIs and open-source software used

Listed as required by Aethermind 2026 rule 7.2.

### AI tools used to build ClearPath

| Tool | Maker | What we used it for |
|---|---|---|
| Claude Code, running Claude Opus 5.5 | Anthropic | Code: helped write the mockup code, the sample data module, and the backend code and its tests. |
| Claude Code, running Claude Opus 5.5 | Anthropic | Copy: drafts of the UI copy and this README. |
| Claude Code, running Claude Opus 5.5 | Anthropic | Research: helped with desk research on tariffs, BSW permits, the SAD form and the problem figures. A person checked every figure we use against its cited source. |
| Claude Code, running Claude Opus 5.5 | Anthropic | Design review: reviewed the screens for layout, accessibility and copy problems. |
| Claude Code, running Claude Opus 5.5 | Anthropic | Video pitch: helped write the narration script, the Remotion project that assembles the video, the script that records the prototype footage, and `make_bed.py`, which synthesises the background music bed (an original pad from sine tones, no samples or third-party music). The end card says so. |
| Claude Code, running Claude Opus 5.5 | Anthropic | Project Idea Doc: helped draft the text, the HTML/CSS layout, and the Python scripts that capture the prototype screenshots and print the PDF. |
| Claude Code, running Claude Opus 5.5 | Anthropic | Test invoices: wrote the 10 made-up test invoices in `backend/eval/documents/`, the script that draws them, and their expected answers, and the tool that compares the readers on them. |
| Claude Code, running Claude Opus 5.5 | Anthropic | Pitch deck: helped write the slide text and the Node.js script that builds the slides and exports the PDF. |
| Claude Code plugins and skills: superpowers, frontend-design, impeccable, ui-ux-pro-max, unslop | Their authors (frontend-design is by Anthropic); they run inside Claude Code | Planning and design: the spec and plan in `docs/superpowers/`, the design brief in `.impeccable/`, `PRODUCT.md` and `DESIGN.md`, and the design reviews. |
| macOS text-to-speech, voice "Rishi" | Apple | The narration of the video pitch. It is an AI voiceover, and the video labels it "AI voiceover" on every frame. |

- The website calls no AI service itself. The backend calls Claude or OpenAI only to read an uploaded invoice, and only when the server has a key (below).
- Any AI-made image or video we use carries a visible label.

### External APIs used at runtime

| API | Maker | Used for | When |
|---|---|---|---|
| Claude API, model `claude-sonnet-5-5` | Anthropic | Reading an uploaded invoice into fields and line items (`POST /v1/extract`) | Only when the server has `ANTHROPIC_API_KEY` |
| OpenAI API, model `gpt-6.2-sol` | OpenAI | The same, for the comparison with Claude | Only when the server has `OPENAI_API_KEY` |

- Our HS model, the duty engine, the permit rules and the Bill of Entry checks run inside our own backend. They call no outside service.
- The website sends requests only to our own backend, and only when it is built with `NEXT_PUBLIC_API_URL`. Without it, the site is static HTML, CSS and JavaScript and sends no requests to any API, AI service or analytics service.
- Links to NBR, BSW, BTRC and other official pages open those sites like any link; the app fetches nothing from them.

### Open-source libraries in this repo

Every dependency and devDependency in `package.json`. Versions are the ones locked in `package-lock.json`; licenses are from each package's own `package.json`.

| Package | Version | Type | Used for | License |
|---|---|---|---|---|
| [next](https://nextjs.org) | 16.5.0 | dependency | Framework and static export | MIT |
| [react](https://react.dev) | 19.3.1 | dependency | UI | MIT |
| [react-dom](https://react.dev) | 19.3.1 | dependency | Renders React in the browser | MIT |
| [lucide-react](https://lucide.dev) | 1.87.0 | dependency | Icons | ISC |
| [motion](https://motion.dev) | 14.14.0 | dependency | Landing hero animation | MIT |
| [tailwindcss](https://tailwindcss.com) | 4.3.3 | devDependency | Styling | MIT |
| [@tailwindcss/turbopack](https://tailwindcss.com) | 4.3.3 | devDependency | Tailwind CSS build integration | MIT |
| [typescript](https://www.typescriptlang.org) | 5.9.3 | devDependency | Language | Apache-2.0 |
| [eslint](https://eslint.org) | 10.16.0 | devDependency | Linting | MIT |
| [eslint-config-next](https://nextjs.org/docs/app/api-reference/config/eslint) | 16.5.0 | devDependency | Next.js lint rules | MIT |
| [@types/node](https://github.com/DefinitelyTyped/DefinitelyTyped) | 20.19.43 | devDependency | Type definitions | MIT |
| [@types/react](https://github.com/DefinitelyTyped/DefinitelyTyped) | 19.3.3 | devDependency | Type definitions | MIT |
| [@types/react-dom](https://github.com/DefinitelyTyped/DefinitelyTyped) | 19.3.0 | devDependency | Type definitions | MIT |
| [vitest](https://vitest.dev) | 4.1.12 | devDependency | Unit tests | MIT |

Their own dependencies are listed in `package-lock.json`. We run them on [Node.js](https://nodejs.org) (MIT) with npm (Artistic-2.0). The preview command `npx serve out` uses [serve](https://github.com/vercel/serve) (MIT).

### Fonts and icons

| Name | Source | License |
|---|---|---|
| [Anek Latin](https://fonts.google.com/specimen/Anek+Latin) and [Anek Bangla](https://fonts.google.com/specimen/Anek+Bangla) by Ek Type | Google Fonts, through `next/font`; downloaded at build time and served from our site | SIL Open Font License 1.1 |
| [Lucide](https://lucide.dev) icons | lucide-react | ISC |

### Video pitch toolchain

The video pitch is assembled in code, in a separate Remotion project kept outside this repo. The footage is screen capture of this prototype, the narration is the AI voice listed above, and the quiet music bed is synthesised in code for this video (no third-party music).

| Tool | Version | Used for | License |
|---|---|---|---|
| [Remotion](https://www.remotion.dev): remotion, @remotion/cli, @remotion/media | 4.0.548 | Scenes, timing, audio and rendering to H.264 | Remotion License. Source-available, not an OSI open-source license. Free for individuals, for-profit companies with up to 3 employees and non-profits; larger companies need a paid Company License. We are a student team, not a company, and use the Free License. |
| @remotion/captions, @remotion/google-fonts | 4.0.548 | Captions; loading Anek Latin and Anek Bangla | MIT |
| [React](https://react.dev), react-dom | 19.3.1 | Remotion scenes | MIT |
| [Playwright for Python](https://playwright.dev/python/) | 1.60.0 | Drives the prototype in Chromium and captures the footage | Apache-2.0 |
| [FFmpeg](https://ffmpeg.org) | 8.1.1 | Encoding the footage, the voice and the music bed (H.264, AAC, loudness normalisation) | LGPL-2.1-or-later; the Homebrew build we used is GPL-3.0-or-later |
| [Python](https://www.python.org) with [NumPy](https://numpy.org) and [SciPy](https://scipy.org) | 3.12 / 2.4.6 / 1.18.1 | `make_bed.py`: synthesises the music bed, a quiet pad from sine partials (no samples, no third-party music) | PSF-2.0 (Python), BSD-3-Clause (NumPy, SciPy) |
| macOS `say`, voice "Rishi" | | Text-to-speech for the AI voiceover | Part of macOS (Apple software license) |
| [Anek Latin](https://fonts.google.com/specimen/Anek+Latin) and [Anek Bangla](https://fonts.google.com/specimen/Anek+Bangla) | | Type in the video, same as the app | SIL Open Font License 1.1 |
| TypeScript, ESLint, Prettier, @remotion/eslint-config-flat, @types/react, @types/web | | Type checks and formatting for the video project | Apache-2.0 (TypeScript, @types/web), MIT (the rest) |

### Project Idea Doc toolchain

The Idea Doc PDF is laid out in HTML and CSS and printed to A4, in a build folder kept outside this repo. Its screenshots are of the live prototype.

| Tool | Version | Used for | License |
|---|---|---|---|
| [Playwright for Python](https://playwright.dev/python/) with Chromium | 1.60.0 | Prints the layout to PDF; captures the three prototype screenshots from the live site | Apache-2.0 (Playwright), BSD-3-Clause (Chromium) |
| [Pillow](https://python-pillow.org) | 10.4.0 | Crops the screenshots | HPND |
| [pypdf](https://github.com/py-pdf/pypdf) | 6.14.2 | Checks the page count and links | BSD-3-Clause |
| [Poppler](https://poppler.freedesktop.org) (pdffonts, pdftoppm) | 26.04.0 | Font check and page previews | GPL-2.0-or-later |
| [Anek Latin](https://fonts.google.com/specimen/Anek+Latin) and [Anek Bangla](https://fonts.google.com/specimen/Anek+Bangla) | | Type, same as the app | SIL Open Font License 1.1 |

### Pitch deck toolchain

The pitch deck PDF is built by a Node.js script kept outside this repo and exported to PDF. Its screenshot is of the live prototype.

| Tool | Version | Used for | License |
|---|---|---|---|
| [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) on [Node.js](https://nodejs.org) | 3.12.0 / 26.7.0 | Builds the slides | MIT |
| [react-icons](https://react-icons.github.io/react-icons/) ([Lucide](https://lucide.dev) set) with React | 5.4.0 / 18.3.1 | Slide icons | MIT (react-icons, React), ISC (Lucide) |
| [sharp](https://sharp.pixelplumbing.com) | 0.33.5 | Renders the icons to PNG; crops the prototype screenshot | Apache-2.0 |
| [LibreOffice](https://www.libreoffice.org) | 26.8.3 | Exports the slides to PDF | MPL-2.0 |
| [Poppler](https://poppler.freedesktop.org) (pdftoppm) | 26.07.0 | Page previews for checking | GPL-2.0-or-later |
| Arial | | Type | Bundled with macOS (Monotype) |

### Backend

| Tool | Used for | License |
|---|---|---|
| [FastAPI](https://fastapi.tiangolo.com) with [Uvicorn](https://www.uvicorn.org) | The API | MIT (FastAPI), BSD-3-Clause (Uvicorn) |
| [Pydantic](https://docs.pydantic.dev) and pydantic-settings | Checking input and settings | MIT |
| [uv](https://docs.astral.sh/uv/) and [Ruff](https://docs.astral.sh/ruff/) | Dependencies, linting, formatting | MIT or Apache-2.0 (uv), MIT (Ruff) |
| [pytest](https://docs.pytest.org) and pytest-cov | Tests and coverage | MIT |
| [pypdf](https://github.com/py-pdf/pypdf) | Reads NBR's First Schedule PDFs for the cross-check | BSD-3-Clause |
| [ONNX Runtime](https://onnxruntime.ai), [tokenizers](https://github.com/huggingface/tokenizers) and [NumPy](https://numpy.org) | Running our HS model on the CPU | MIT (ONNX Runtime), Apache-2.0 (tokenizers), BSD-3-Clause (NumPy) |
| [Anthropic Python SDK](https://github.com/anthropics/anthropic-sdk-python) and [OpenAI Python SDK](https://github.com/openai/openai-python) | Calling Claude or OpenAI to read an invoice | Apache-2.0 |
| [pypdfium2](https://github.com/pypdfium2-team/pypdfium2), with PDFium | Opening uploaded PDFs: the text layer and page images | BSD-3-Clause or Apache-2.0 (pypdfium2), BSD-3-Clause (PDFium) |
| [Pillow](https://python-pillow.org) | Checking and shrinking uploaded images | MIT-CMU |
| [python-multipart](https://github.com/Kludex/python-multipart) | Receiving uploads | Apache-2.0 |
| [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) | Text recognition for the offline reader, installed in the container | Apache-2.0 |
| [ReportLab](https://www.reportlab.com/opensource/) | Making the 10 test invoices (development only) | BSD-3-Clause |
| httpx2 | API test client (development only) | BSD-3-Clause |
| [Docker Engine](https://github.com/moby/moby) and [Docker Compose](https://github.com/docker/compose), with [Colima](https://github.com/abiosoft/colima) on a Mac | The backend's container, and the whole stack on one laptop | Apache-2.0 (Docker Engine, Compose), MIT (Colima) |
| The image `ghcr.io/astral-sh/uv:python3.12-bookworm-slim` | The base of the backend's container: Python 3.12 and uv on Debian | MIT or Apache-2.0 (uv), PSF-2.0 (Python) |
| [Node.js](https://nodejs.org), image `node:24-slim` | Builds the website in the laptop stack (`Dockerfile.web`) | MIT |
| [nginx](https://nginx.org), image `nginx:1.28-alpine` | Serves the built website in the laptop stack | BSD-2-Clause |

Exact versions are in `backend/uv.lock`.

### HS code model

Trained on Kaggle and served from this repo. Steps and numbers: [`ml/README.md`](ml/README.md) and [`ml/reports/hs-model-v1.md`](ml/reports/hs-model-v1.md). The trained model and the prepared data are in the release [`hs-model-v1`](https://github.com/ahmed3142/clearpath/releases/tag/hs-model-v1).

| What | Used for | License |
|---|---|---|
| [BAAI/bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) | The open model we fine-tuned (33M parameters) | MIT |
| [Dayanand314Krishna/cross_rulings_hts_dataset_for_tariffs](https://huggingface.co/datasets/Dayanand314Krishna/cross_rulings_hts_dataset_for_tariffs), revision `0a66ad3` | Training data: 18,254 US customs rulings, each a product and its code | Apache-2.0 |
| [Sentence Transformers](https://sbert.net), [Transformers](https://github.com/huggingface/transformers), [Datasets](https://github.com/huggingface/datasets) and [PyTorch](https://pytorch.org) | Fine-tuning, on Kaggle's GPU | Apache-2.0 (the first three), BSD-3-Clause (PyTorch) |
| ONNX Runtime | Exporting the model for the CPU | MIT |
| [openpyxl](https://openpyxl.readthedocs.io) | Reading only the product column of our label sheets, to drop near matches from training (development only) | MIT |

### Data

Tariff lines, rates and permit rules in the sample data come from public NBR, Bangladesh Customs, Bangladesh Bank, BSW, BTRC, BSTI and Ministry of Commerce documents. The problem figures come from NBR studies and Bangladeshi newspapers. Every source is listed under [Data sources](#data-sources).

### Services

- **Vercel**: hosts the static mockup.
- **Google Fonts**: font files. `next/font` downloads them at build time and serves them from our own site.
- **GitHub**: code hosting, and the release that holds the trained model.
- **Kaggle**: one GPU to train the HS model, in a private notebook and dataset.
- **YouTube**: hosts the video pitch.
- **Google Drive**: hosts the pitch deck PDF and the Project Idea Doc PDF.

### Not used

We planned PostgreSQL and a vector store and use neither: the tariff, the rules and the model's vectors ship as files in this repo.

## Data sources

Tariff, duty and the Bill of Entry:

- Bangladesh Customs Operative Tariff, per-code search, e.g. [85176230](https://bangladeshcustoms.gov.bd/users/search_operative_tariff?description=85176230)
- [Bangladesh Customs duty calculator](https://bangladeshcustoms.gov.bd/trade_info/duty_calculator)
- NBR First Schedule FY2026-27: [Chapter 85](https://nbr.gov.bd/uploads/tariff_schedule/Chapter_851.pdf), [Chapter 91](https://nbr.gov.bd/uploads/tariff_schedule/Chapter_91.pdf), [Chapter 94](https://nbr.gov.bd/uploads/tariff_schedule/Chapter_94.pdf)
- [Regulatory duty SRO 248-Ain/2026/78](https://nbr.gov.bd/uploads/sros/248._%E2%80%8DSRO-RD-2026-New_.pdf) (5% RD on 25% CD lines from 1 Jul 2026)
- [VAT exemption SRO 127-Ain/2026/332-Mushak](https://nbr.gov.bd/uploads/sros/VAT_SRO-127.pdf)
- [AT exemption SRO 139-Ain/2026/344-Mushak](https://nbr.gov.bd/uploads/sros/VAT_SRO-139.pdf)
- [Finance Bill 2026-27](https://bangladeshcustoms.gov.bd/budget/Finance-BILL-2026-2027.pdf) (SD Table-1)
- [Customs Valuation Rules 2000](https://bangladeshcustoms.gov.bd/sro/9._SRO57-Law-2000-1821-Cus_2000_CustomsValuation(DeterminationOfValueForImportedGoods)Rules-2000_.pdf), rule 10(2)
- [Customs Act 2023](https://bdlaws.minlaw.gov.bd/upload/act/2026-01-18-15-26-57-124.-Customs-Act,-2023.pdf) (s.27, s.30)
- [Bill of Entry SAD form](https://bangladeshcustoms.gov.bd/download/Bill_of_Entry_SAD_form.pdf), linked from the [Customs Clearance page](https://bangladeshcustoms.gov.bd/trade_info/customs_clearance)
- [NBR Order 120/2001](https://bangladeshcustoms.gov.bd/download/11._ORDER120-2001-Cus_2001_PrescribedBillOfEntryAndBillOfExportOrder-2001_.pdf) (documents filed with the Bill of Entry)
- [CPC national codes](https://customs.gov.bd/files/CPC_New_2022.pdf)
- [Customs office codes](https://customs.gov.bd/portal/services/billTracking/billTracking.jsf) (bill tracking dropdown)
- [Bangladesh Bank exchange rate, 2 Dec 2026](https://www.bb.org.bd/econdata/exchange_rate/exchange_rate_02_12_2026.pdf)
- [KPMG, Bangladesh Tax 2026](https://assets.kpmg.com/content/dam/kpmg/bd/pdf/Tax/Bangladesh_Tax_2026.pdf) (the base each tax is charged on)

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
- [The Financial Express, 17 Aug 2026](https://today.thefinancialexpress.com.bd/public/last-page/capital-machinery-faces-longest-port-delays-1786905133) and [The Business Standard, 12 Oct 2026](https://www.tbsnews.net/bangladesh/pay-48-more-container-cargo-clearance-time-drags-11-days-1569816) (about 2,205 import Bills of Entry a day at Chattogram Custom House)

Free tools compared on the landing page:

- [DutyBD](https://dutybd.app/), [dutycalculatorbd](https://www.dutycalculatorbd.com/) and the [NBR duty calculator](https://bangladeshcustoms.gov.bd/trade_info/duty_calculator) (public pages)

## Competition compliance

- **Repo created after 25 Nov 2026** (rules 3.2 and 5.3). The repository was created on 4 Dec 2026. The first commit is dated 4 Dec 2026, 18:52 (UTC+6).
- **Static mockup and docs only before 11 Dec 2026, 12:00 PM** (rules 3.2 and 5.3). `next.config.ts` sets `output: "export"`, and the build is plain HTML, CSS and JavaScript in `out/`. Up to commit `fba4138` (5 Dec 2026) there were no API routes, server actions, middleware, database schemas, API integrations or AI/ML code, and every AI result was precomputed sample data. The first backend commit is dated 13 Dec 2026.
- **Open-source license** (rule 7.1). MIT, see [LICENSE](LICENSE).
- **AI and outside tools listed** (rule 7.2). See [AI tools, APIs and open-source software used](#ai-tools-apis-and-open-source-software-used). The AI voiceover is labelled in the video.
- **Public links** (rule 3.2). The repo, the live prototype, the video pitch and the pitch deck are public at submission.

## Team

Team TI_TO

## Competition

Aethermind 2026, the National Innovation Challenge by BRAC University Computer Club. Track 2.5, Industry & Enterprise Automation. UN SDG targets: 9.4 (primary), 8.2 (secondary), 16.6.

## License

MIT. See [LICENSE](LICENSE).
