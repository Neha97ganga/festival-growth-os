# Festival Growth OS

A growth command centre for **Challenge A: Attendee Growth** (RISA Labs Growth APM assignment). The outcome that matters is **verified external attendance**, not registrations or reach.

| Document | Contents |
|---|---|
| [STRATEGY.md](STRATEGY.md) | Full model, five bets, prioritisation, experiments, thresholds, sources (generated from the code) |
| [TEST_REPORT.md](TEST_REPORT.md) | What was tested, results, what was not tested |

## 1. Problem and city

Maximise the number of people who actually attend a two-day college festival with limited budget (₹3,00,000) and a small team.

**City: Bengaluru.** Bengaluru Urban has 1,106 colleges, the most of any Indian district (Hyderabad 491, Pune 475; AISHE 2021-22). At the national average of ~735 students per college that suggests roughly 8 lakh students (a derived estimate, not a district enrolment figure). The trade-off is competition from established fests, for example IIM Bangalore's Unmaad (27 Feb to 1 Mar in 2026). Venue, capacity, permissions and the college calendar are **not verified**.

## 2. Headline numbers

| Tier | Verified external attendees | Against the model |
|---|---|---|
| Conditional external commitment | **2,200** | Base clears it; **downside misses it** |
| Internal growth target | **2,400** | Base is 59 short |
| Ambitious stretch | **2,700** | Modelled stretch is 99 short |

| Modelled scenario | Verified external attendees |
|---|---|
| 2025 actual (synthetic dataset) | 2,050 (2025 goal 2,200, short by 150) |
| 2027 downside | 1,994 |
| 2027 base | 2,341 |
| 2027 stretch | 2,601 |

The commitment is conditional: it needs college partnerships to deliver (without them the base is 2,094), at least 73% of base bet impact, and a re-check at the week-5 and week-8 gates. The model counts the attendance forgone in experiment control arms; assumptions were not adjusted to reach the targets.

## 3. Quick start

Requires Node.js 20.19+ (developed on 22.14).

```bash
npm install
npm run build
npm start
```

Open http://localhost:5000 (on Windows, `start-demo.cmd` does install, build, start and opens the page). Screenshots of the running app are in `submission/screenshots/`. For development run `npm run server` and `npm run dev` in two terminals (Vite proxies `/api` to port 5000).

| Command | Purpose |
|---|---|
| `npm test` | 32 unit, API, adapter and document-sync tests |
| `npm run check-ai` | Confirm your API key and model with the provider (`-- --chat` runs two real questions) |
| `npm run lint` | ESLint |
| `npm run import-data` | Rebuild `src/data/historicalData.json` from the workbook (read-only on the workbook) |
| `npm run strategy` | Regenerate STRATEGY.md |

### AI configuration

> **Status: no real LLM call has been made.** No API key was supplied. Both adapters are tested only against fake clients. Without a key the app uses a rule-based analyst, which is **not** an LLM.

1. Create a key: Claude at https://platform.claude.com (API keys), or Gemini at https://aistudio.google.com (Get API key). A claude.ai chat subscription is not an API key.
2. In the project folder copy the example file: `copy .env.example .env` (PowerShell: `Copy-Item .env.example .env`).
3. Open `.env` and set **one** provider:

   ```
   AI_PROVIDER=anthropic
   ANTHROPIC_API_KEY=your-key
   ANTHROPIC_MODEL=claude-opus-5-5
   ```
   or
   ```
   AI_PROVIDER=gemini
   GEMINI_API_KEY=your-key
   GEMINI_MODEL=gemini-3.6-flash
   ```
4. Verify the model with your key: `npm run check-ai`, then `npm run check-ai -- --chat` (uses quota). Read the two answers yourself.
5. Restart `npm start`. The console and the label above each analyst answer show the model.

**Model availability:** on 27 November 2026 the providers' public documentation listed `claude-opus-5-5` and `gemini-3.6-flash` (marked Stable; a newer `gemini-3.8-flash` is also listed). Availability **to your account** is unverified until step 4 passes.

**Key security:** `.env` is git-ignored and excluded from the Docker image; the key is read only by the server. Never put it in a `VITE_` variable (those are shipped to the browser), in `render.yaml`, in screenshots or in chat. Set a spending limit, and revoke the key after the review period.

### Demo script (about 3 minutes)

1. **Overview → Historical 2025**: benchmarks, funnel, diagnosis. Set the snapshot to 2025-03-14 to see that nothing from the future appears.
2. Switch to **Operational planning** → *Load SIMULATED week-6 data*. Creator Partners shows "stop or change".
3. **AI Analyst**: "Why is Creator Partners underperforming?" → "Move Rs 10,000 from Creator Partners to Student Referrals" (labelled historical; says only ₹4,000 is movable and values that) → "What can we actually move from Creator Partners?" → "How many attendees were female?" (it declines).
4. "Create a task to fix Creator Partners" → edit owner or deadline → **Confirm and create** → see it on **Tasks**.
5. **Campaigns**: edit Creator Partners (registrations 90, confirmations 82, spend 18,000) → the pacing, forecast and the analyst's answer change.
6. Restart the server: campaigns and tasks are still there.

## 4. Data audit and metric definitions

The original workbook is unchanged (SHA-256 `d63f3e013e9a…`). Benchmarks were recomputed independently in Python and then by the app's engine; both agree.

| Measure | Value |
|---|---|
| Identified external people | 3,625 |
| Registered external people / registration records | 2,800 / 2,800 |
| Verified external attendees | 2,050 (1,925 registered + 125 walk-ins) |
| Registration → attendance | 68.75% |
| Net marketing spend | ₹2,74,000 (₹2,76,500 as of the event days; ₹2,500 vendor credits posted later) |
| Latest targets | 2,200 attendance, 3,200 registrations, ₹3,00,000 (revised 15 March) |

**Handling**
- Duplicate source IDs count once: 2 daily-marketing, 4 status-history, 20 check-in rows.
- 40 internal, 10 staff and 10 test identities are excluded from external metrics.
- 60 external people had only denied or unverified admission attempts: not attendees.
- A snapshot date means end of that day in Asia/Kolkata; the latest status version at or before it applies.
- Before the event, show-up is "unknown", not 0%.
- Targets are event-wide, so progress is hidden when a campaign or start-date filter is on.

**Defect found in the original import:** all 483 daily-marketing rows were stored one day early, because Excel dates were converted through machine-timezone `Date` objects. The importer now converts serial values directly and a test guards it.

**Definitions** (also shown in the app and returned by the analyst):

| Metric | Definition |
|---|---|
| Identified | Distinct external `person_id` by `first_seen_at` |
| Registered | Distinct external people with a registration |
| Confirmed | Registration whose latest eligible status is `confirmed` |
| Verified attendee | Distinct external person with an `admitted` + `verified` check-in |
| Registration → attendance | Registered people who attended / registered people (walk-ins excluded) |
| Walk-in | Verified attendee with no registration |
| Cost per registration / attendee | Campaign net spend / its registrations or attendees (average, not incremental) |
| Reach-days | Sum of daily platform reach. **Not unique people** |

**Attribution limits.** Each registration carries one `campaign_id`, identical to the person's first touch; no person has touches from two campaigns, so multi-touch models cannot be compared. There is no control group. Campaign figures show association, **not incremental causal impact**. Walk-ins are unattributed.

## 5. Funnel and campaign calculations (2025)

| Stage | Volume | Conversion |
|---|---|---|
| Reach-days / impressions | 6,66,297 / 10,29,015 | |
| Clicks | 32,070 | 3.12% of impressions |
| Landing-page sessions | 24,645 | 76.85% of clicks |
| Registration starts (anonymous events) | 5,548 | 22.51% of sessions |
| Completed registrations | 2,800 | 50.47% of starts (mixed units) |
| Confirmed | 2,500 | 89.29% |
| Registered and attended | 1,925 | 68.75% of registered; 77.0% of confirmed |

| Campaign | Spend | Registrations | Attended | Show-up | Cost / attendee |
|---|---|---|---|---|---|
| Campus Ambassadors | ₹42,000 | 520 | 390 | 75.0% | ₹108 |
| Paid Social | ₹93,000 | 680 | 340 | 50.0% | ₹274 |
| Creator Partners | ₹59,000 | 350 | 175 | 50.0% | ₹337 |
| College Partnerships | ₹31,000 | 450 | 385 | 85.6% | ₹81 |
| Student Referrals | ₹19,000 | 350 | 275 | 78.6% | ₹69 |
| Organic Search | ₹14,000 | 250 | 195 | 78.0% | ₹72 |
| Community Groups | ₹16,000 | 200 | 165 | 82.5% | ₹97 |

## 6. Strategy summary

Base bridge: 2,050 (2025) − 228 (lost by cutting Paid Social and Creator spend) + 519 (five bets, net of overlap and experiment arms) = **2,341**. Budget: ₹2,95,000 of lines + ₹5,000 reserve.

| Rank | Bet | Net attendees (full rollout) | Extra budget | Score | Scale cost | Scale / stop (otherwise change) |
|---|---|---|---|---|---|---|
| 1 | College partnership expansion | 247 (247) | ₹39,000 | 12.5 | ₹8,000 | ≥6 per college and ≥85% confirm / <3 or <70% confirm |
| 2 | No-show recovery | 55 (69) | ₹15,000 | 11.0 | ₹0 | Reconfirm ≥55% and opt-out <2% / opt-out >5% |
| 3 | Verified-attendance referrals | 118 (152) | ₹31,000 | 8.3 | ₹0 | ≥1.30× and flags <5% / <1.10× or flags >10% |
| 4 | Performance ambassadors | 52 (67) | ₹3,000 (₹45,000 line) | 5.9 | ₹5,000 | ≥10 and confirm ≥70% / <5 or confirm <70% |
| 5 | High-intent retargeting | 47 (59) | ₹20,000 (₹6,000 first) | 4.7 | ₹5,000 | ≤₹150, lift >0, audience validated / >₹250 after ₹6,000, or no lift |

Score = (net attendees × confidence) ÷ (extra budget in ₹10k + person-weeks).

**Experiment arms:** referrals and ambassadors run a 50% control for 4 of 9 active weeks, then roll out (77.8% of full impact, assuming even accrual and a passed gate). No-show and retargeting keep a 20% permanent holdout; their 80% and 70% reach rates apply to the exposed arm only.

**Money:** scale actions use only the ₹5,000 reserve plus unspent money of paused or completed lines. A reallocation is capped at the source line's unspent, uncommitted budget. The 2025 what-if is historical and not an instruction.

**Precedence when signals conflict:** safety and compliance stop → conversion-quality stop → cost stop → scale (all conditions, money and capacity) → otherwise change.

**Retargeting audience:** 2,000 is an expansion assumption (700 identified non-registrants observed). Release ₹14,000 of the ₹20,000 only after it is validated; at 700 the base would be about 2,311.

**Capacity:** the 2,500 limit is *unique visitors per day*, an assumption. It is **not** simultaneous occupancy, which is not modelled. **Reach-days** are non-unique, and the upper funnel is back-calculated.

Full detail is in [STRATEGY.md](STRATEGY.md). All bet rates, overlaps, elasticities, capacity and dates are **assumptions**.

## 7. Architecture

```
Attendee Dataset.xlsx ──import──► src/data/historicalData.json (read-only)
                                        │
server/analytics/engine.js   historical metrics (pure functions)
server/analytics/planning.js operational pacing and forecast ◄── store.json (editable)
server/strategy/model.js     scenarios and prioritisation
        │
server/app.js (Express REST, validation) ──► React + Recharts UI
        │
server/ai/  tools.js ◄── anthropic.js | gemini.js | fallback.js
```

- **Historical and operational data are separate.** Historical endpoints are read-only; campaign ids C01–C07 reject writes.
- **Persistence:** JSON with serialised, atomic writes and an audit list. A corrupt file is reported, never overwritten. The original `{campaigns, tasks}` shape is migrated.
- **Validation:** unknown fields rejected; non-negative integers; confirmations and attendance ≤ registrations; end date ≥ start date.
- **Warnings:** over budget, spend above 90%, peak day above capacity, forecast below target, campaign pacing, confirmation rate, cost per registration.

### AI analyst
- The model interprets and explains; **all arithmetic runs in backend tools** (overview, campaigns, diagnosis, trends, reallocation, operational status, plan, scenario, tasks, definitions, propose task).
- Tools re-read the store on every call.
- **There is no create-task tool.** `propose_task` stores a draft; only the user's confirm button writes, once.
- Multi-turn: the last 12 turns are sent. Provider failures fall back to rules without exposing error details.
- Chat is rate-limited per IP.
- Campaign names and notes reach the model as tool data; the prompt tells it not to treat them as instructions. This reduces but does not remove prompt-injection risk.

Money moves are checked by `check_feasible_reallocation`, which caps any recommendation at unspent, uncommitted budget.

The rule-based fallback is keyword and pattern matching. It handles the question types listed in its refusal message and can misread unusual phrasing.

## 8. Deployment

**Nothing has been deployed and no public URL exists.** You need to do these steps yourself. For a local demo run `start-demo.cmd` (Windows). The Render build and start commands were rehearsed on a fresh copy, not on Render itself.

**Render (blueprint included)**
1. Create an empty private GitHub repository and push this folder. `.env`, `node_modules`, `dist` and `server/store.json` are ignored by `.gitignore`; confirm with `git status` before committing.
2. Render → New → Blueprint → select the repository (`render.yaml`).
3. In the Render dashboard add `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` as secret environment variables.
4. Open `https://<your-service>/api/health`: `ok: true` and the AI provider you expect.
5. Open the app in a private window, load the simulated data, and run the demo script. Only then share the link.

**Persistence.** Campaigns, tasks and settings live in one JSON file. On Render's free plan the disk is ephemeral: everything resets on redeploy or restart, and the service sleeps when idle. Reload the demo data before a review, or use a paid persistent disk and set `DATA_DIR` to its mount path. Run one instance only.

**Docker** (`Dockerfile` provided; **not built or tested**, the Docker daemon was not running)
```bash
docker build -t growth-os .
docker run -p 5000:5000 -v growth-data:/app/data --env-file .env growth-os
```

**Security.** The app has **no authentication**: anyone with the link can edit or delete operational records and use your AI quota (rate-limited per IP, which does not cap total spend). Share the link only with reviewers.

## 9. Tools, ownership and AI assistance

**Tools used**
- **Claude Code** (Anthropic): data audit, much of the application code, tests, web research, the strategy model, these documents and the slide deck.
- **ChatGPT**: also used on this assignment.
- **Libraries:** React, Vite, Tailwind CSS, Recharts, Lucide, Axios, Express, `@anthropic-ai/sdk`, SheetJS `xlsx` (import only). Deck: `python-pptx`, exported with Microsoft PowerPoint. Screenshots: headless Microsoft Edge.

**What I reviewed** (Ganagalla Neha Sri): the historical calculations, the strategy decisions, the slides and documents, and I ran the application myself.

**Decisions I made:** Challenge A; keep the existing design; the 2,200 / 2,400 / 2,700 tiers; keep the experiment holdout and recalculate rather than preserve earlier figures.

**Reused:** the earlier prototype's visual design, navigation, campaign and task screens and template assets. Analytics, API, persistence, analyst and dashboard were extended or rewritten with AI assistance.

**Data:** the supplied workbook is synthetic. External facts are cited in STRATEGY.md; planning figures are assumptions.

**Verification:** see [TEST_REPORT.md](TEST_REPORT.md). No real LLM call has been made and nothing is deployed.

## 10. Sources

Full list with links is in [STRATEGY.md](STRATEGY.md#sources): AISHE 2021-22 coverage (Siasat, Careers360, South First/PTI), PheedLoop no-show benchmark, Cochrane reminder review, upGrowth ad-cost estimates, and Unmaad context. Vendor and press sources are weaker than primary data; the official AISHE PDF could not be retrieved automatically.

## 11. Known limitations

- The dataset is synthetic and has one season; no forecast is statistical and no scenario has a probability.
- Experiments at this size are mostly underpowered (the no-show holdout detects ~5.9 points against 2.2 planned).
- The product flags pacing, confirmation, spend and cost thresholds. Registrations per college, referral treatment/control ratio and reconfirm rate are **not captured** and must be tracked by hand.
- Operational records are entered by hand; no ad-platform, registration or gate integration.
- Reallocation estimates use run-rate cost per registration and assumed marginal-cost factors; commitments count only if recorded. Moves are applied by editing campaigns, not automatically.
- In the app, a scale action is "triggered" by pacing only; each bet's own threshold metrics are judged by the team.
- No authentication or roles; single-server JSON storage.
- `xlsx` has known high-severity advisories with no fix. It is a development dependency used only on the trusted local workbook; `npm audit --omit=dev` reports 0.
- The front-end bundle is ~790 kB (Vite warns above 500 kB).
- No automated browser test suite; accessibility not audited.
- A deployment link and a live LLM test are still to be done.
