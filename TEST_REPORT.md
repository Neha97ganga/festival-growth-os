# Test report

Run date: 27 November 2026. Windows 11, Node 22.14.0, npm 10.9.2.

## Automated results

| Check | Command | Result |
|---|---|---|
| Clean dependency install (copy of project) | `npm ci` | Passed; 1 high advisory (`xlsx`, dev only) |
| Production dependencies audit | `npm audit --omit=dev` | 0 vulnerabilities |
| Lint | `npm run lint` | Passed |
| Tests | `npm test` | **32 passed, 0 failed** (current code) |
| Production build | `npm run build` | Passed; chunk-size warning (~790 kB) |
| Production-only install and start | `npm ci --omit=dev`, `node server/index.js` | `/api/health` ok, dashboard returned 2,050, `/` returned 200 |
| Docker image | `docker build` | **Not run**: Docker daemon was not running |

The clean-install run with tests happened earlier (27 tests); the current 32 were run in the project folder. The deploy rehearsal below used a fresh copy.

## Final corrections round

| Check | Result |
|---|---|
| Lint, tests, production build | Passed |
| `npm run check-ai` with no key | Reports NOT VERIFIED (exit 2). **No real model was called** |
| Model IDs in provider public documentation | `claude-opus-5-5` and `gemini-3.6-flash` listed; account access unverified |
| Screenshots | Captured from the production build with headless Edge: temporary data folder, simulated data, rule-based analyst |
| Task confirmation during capture | 0 tasks before confirm, 1 after |
| Deck | 3 slides; exported by Microsoft PowerPoint to a 3-page PDF; every page visually inspected; no text outside page bounds |
| PPTX schema validator | Not run (`defusedxml` not installed) |

## Reallocation, funding and experiment round

| Check | Result |
|---|---|
| Tests and lint | 32 passed; lint clean; production build passed |
| Reallocation cap | ₹10,000 request refused when ₹4,000 is left; commitments of ₹3,000 reduce it to ₹1,000; ₹4,000 committed blocks it |
| Pilot protection | No money added to referrals in week 6 |
| Scale funding | ₹8,000 college scale blocked with ₹5,000; funded after retargeting is paused; released money not counted twice |
| Experiment arms | Referrals 118 (152 full rollout), ambassadors 52 (67), no-show 55 (69), retargeting 47 (59) |
| Deploy rehearsal on a fresh copy | `npm ci --include=dev`, `npm run build`, start with `NODE_ENV=production`: health ok, page 200, demo data loaded |
| `start-demo.cmd` | Written; **not executed** (it opens a browser on the desktop). The commands inside it were run individually |
| `npm run check-ai` | NOT VERIFIED: no key. **No real model has been called** |
| Public deployment | **None.** No accessible URL exists |

## Coverage of requested scenarios

| Scenario | Evidence |
|---|---|
| Historical snapshot accuracy | Benchmarks, 15 Feb / 14-15 Mar / 12 Apr snapshots, target revision boundary |
| No future leakage | Deleting all later records gives identical snapshots on 4 dates |
| Duplicate handling | Expected removals; doubling every source row leaves metrics unchanged |
| External-only metrics | Internal/staff/test and unverified attempts excluded |
| Campaign comparisons | Per-campaign benchmarks; worst/best diagnosis; follow-up comparison |
| Changed campaign spend | Totals, forecast, over-budget warning and AI answer update |
| Changed registrations | Verdict for Creator Partners changes; persists |
| Changed targets | Plan warnings and operational targets update; reset works |
| AI follow-up questions | "Why?", "and what about Organic Search?" (rule-based) |
| Unavailable information | Gender, sponsor revenue, colleges, weather, nonsense all declined; causal claim refused |
| Confirmed task creation | No task before confirm; confirm is single-use |
| Persistence after restart | New app instance on the same file; also real server restarts in the browser run |
| Invalid input | Bad dates, negative values, unknown fields, bad JSON, read-only history, corrupt store |
| Concurrent writes | 15 parallel task creations, none lost |
| LLM adapters | Tool loop, tool errors, no create tool, safe fallback — **with fake clients only** |

## Manual browser run

Scripted by hand in the Claude desktop built-in browser against the production build, rule-based mode, temporary data folder.

Verified: historical dashboard values; snapshot and campaign filters; operational mode and simulated data; analyst follow-ups and what-if; draft → confirm → task on Tasks tab; status change; campaign validation message and edit flowing into pacing, forecast and analyst; budget change producing a warning; records surviving server restarts; mobile width 375 px without horizontal page scroll.

One console error was seen (HTTP 400). It is consistent with the deliberate invalid-input step.

## Defects found during testing, then fixed

| Defect | Fix |
|---|---|
| Original import dated all 483 marketing rows one day early | Timezone-independent importer + test |
| "How many attendees were female?" answered with the attendee total | Demographic refusal pattern + test |
| "and what about Organic Search?" lost the comparison | Follow-up pattern + test |
| "what was conversion" refused | Intent pattern + test |
| Show-up displayed as 0% before the event | Returns unknown + test |
| No-show recovery contributed 0 to the run-rate forecast | Attendance-only campaigns use their target |
| Confirmed or cancelled proposal reappeared as pending after switching tabs | State stored with the message |
| Failing API test left a server open and hung the run | Servers closed after every test |
| Analyst answered a ₹10,000 move when only ₹4,000 remained | Historical what-if labelled; executable amount capped + test |
| Analyst offered to add money to a line mid-pilot | Pilot lines excluded until their gate + test |
| Scale actions assumed money that was not available | Funding ledger from reserve and paused lines + test |
| Pilot and holdout arms not deducted from referral, ambassador and retargeting impact | Model corrected + test |

## Not tested

- Any call to a real Claude or Gemini model (no API key).
- Deployment to a host; Docker image. No public URL exists.
- Automated cross-browser tests, load tests, accessibility audit, security penetration test.
- Behaviour with multiple server instances sharing one data file (not supported).
