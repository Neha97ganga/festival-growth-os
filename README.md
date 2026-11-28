# Festival Growth OS

**A data-driven growth command centre for Challenge A: Attendee Growth** — built for the RISA Labs Growth APM assignment.

Festival Growth OS helps a team plan, monitor, analyse and optimise college festival attendance campaigns. Its primary success metric is **verified external attendance**, not registrations or marketing reach.

**Live Application:** https://festival-growth-os.onrender.com/

| Documentation | Description |
|---|---|
| [STRATEGY.md](STRATEGY.md) | Quantitative growth model, five growth bets, prioritisation, experiments, thresholds and research sources |
| [TEST_REPORT.md](TEST_REPORT.md) | Automated tests, manual verification, results and known limitations |

---

## 1. Problem Statement and City Selection

The objective is to maximise the number of people who actually attend a two-day college festival with a limited marketing budget of ₹3,00,000 and a small execution team.

**Selected City: Bengaluru, India**

Bengaluru was selected because of its large student population, concentration of educational institutions and strong campus ecosystem.

Bengaluru Urban has 1,106 colleges, compared with Hyderabad (491) and Pune (475), based on AISHE 2021–22 coverage. Applying the national average of approximately 735 students per college gives a derived estimate of roughly 8 lakh students. This is an indicative market-sizing estimate, not an official district enrolment figure.

The trade-off is competition from established college festivals, including IIM Bangalore's Unmaad.

Venue capacity, permissions and the actual festival calendar are planning assumptions that require validation.

## 2. Growth Targets and Quantitative Model

The strategy distinguishes between a conditional external commitment, an internal growth target and an ambitious stretch target.

### Target framework

| Target | Verified external attendees |
|---|---:|
| Conditional external commitment | 2,200 |
| Internal growth target | 2,400 |
| Ambitious stretch target | 2,700 |

### Scenario model

| Scenario | Verified external attendees |
|---|---:|
| 2025 actual (synthetic historical dataset) | 2,050 |
| 2027 downside | 1,994 |
| 2027 base case | 2,341 |
| 2027 stretch case | 2,601 |

The 2,200 commitment is conditional on college partnerships delivering, at least 73% of the base growth-bet impact being achieved, and successful reviews at the week-5 and week-8 decision gates.

Without college partnerships, the base scenario falls to 2,094 attendees.

The model accounts for experiment control groups, overlap between campaigns and the budget required to execute the initiatives.

These are modelled outcomes, not guaranteed attendance figures.

## 3. Getting Started

### Prerequisites

- Node.js 20.19 or higher (developed and tested on Node.js 22.14).
- npm.
- Git (optional, for cloning the repository).

### Installation

Clone the repository:

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd festival-growth-os-main
```

Install dependencies:

```bash
npm install
```

Build the frontend:

```bash
npm run build
```

Start the application:

```bash
npm start
```

Open:

```text
http://localhost:5000
```

**Windows users:** You can alternatively run `start-demo.cmd`, which installs dependencies, builds the frontend, starts the application and opens it in the browser.

### Development mode

Run the backend and frontend separately in two terminals:

Terminal 1:

```bash
npm run server
```

Terminal 2:

```bash
npm run dev
```

Vite proxies API requests to the backend running on port 5000.

### Available commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run server` | Start the Express backend |
| `npm run build` | Build the production frontend |
| `npm start` | Start the production application |
| `npm test` | Run automated tests |
| `npm run lint` | Run ESLint |
| `npm run check-ai` | Check configured AI provider and model |
| `npm run import-data` | Rebuild historical JSON data from the original workbook |
| `npm run strategy` | Regenerate STRATEGY.md |

## 4. Application Features

### 4.1 Historical Analytics Dashboard

Provides a consolidated view of historical festival performance.

Features include:

- Historical attendance and registration benchmarks.
- Complete growth funnel analysis.
- Campaign-level performance comparisons.
- Registration and attendance conversion rates.
- Marketing expenditure and cost-efficiency metrics.
- Historical date snapshots.
- Identification of underperforming campaigns and funnel bottlenecks.

Historical data is read-only to preserve the integrity of the original dataset.

### 4.2 Operational Growth Dashboard

Provides a forward-looking view of campaign execution and expected festival attendance.

Features include:

- Campaign pacing and progress monitoring.
- Actual expenditure versus planned budget.
- Registration and confirmation tracking.
- Attendance forecasts.
- Target-versus-actual comparisons.
- Budget utilisation and over-budget warnings.
- Peak-day capacity monitoring.
- Operational scenario planning.

The dashboard distinguishes historical observations from simulated and team-entered operational data.

### 4.3 Campaign Management

Enables the growth team to manage and optimise individual campaigns.

Features include:

- Create and edit operational campaigns.
- Update registrations, confirmations and expenditure.
- Track campaign status and budget allocation.
- Compare campaign-level performance.
- Identify campaigns requiring intervention.
- Evaluate proposed budget reallocations.

Changes to operational campaign data are reflected in the analytics and forecasts.

Historical campaign records are protected from modification.

### 4.4 Task and Execution Management

Converts growth recommendations into trackable execution activities.

Features include:

- Create tasks from AI-generated proposals.
- Assign task owners.
- Set deadlines and priorities.
- Track task status.
- Update and manage existing tasks.
- Maintain an operational audit trail.

AI-generated tasks require explicit user confirmation before creation.

### 4.5 Embedded AI Growth Analyst

The AI Growth Analyst acts as an analytical copilot for the growth team.

It uses the application's analytics tools and operational data to answer questions about festival performance.

**Key capabilities:**

- **Data understanding:** Accesses historical metrics, campaign performance, budgets, targets and tasks.
- **Performance diagnosis:** Identifies bottlenecks and compares campaign performance.
- **Trend analysis:** Explains changes in metrics and forecasts.
- **Decision support:** Recommends campaigns to scale, change or stop.
- **Budget analysis:** Evaluates feasible reallocations using available funds.
- **Task assistance:** Converts recommendations into task drafts.
- **Follow-up conversations:** Maintains conversational context across multiple questions.
- **Uncertainty handling:** Declines questions when the available dataset cannot support a reliable answer.

The analyst uses backend tools for calculations instead of relying on generated numerical estimates.

#### AI provider configuration

The application supports Anthropic Claude and Google Gemini through optional server-side API integrations.

When no provider is configured, the application uses a rule-based analyst.

The rule-based fallback can answer supported analytical questions using application data, but it is not a large language model.

**Current verification status:** The provider adapters have been tested using simulated clients. A real Claude or Gemini API call has not been independently verified.

To configure a provider:

1. Copy `.env.example` to `.env`.
2. Add the required API key.
3. Select the provider.

Example for Anthropic:

```env
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=your-api-key
ANTHROPIC_MODEL=claude-opus-5-5
```

Example for Gemini:

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your-api-key
GEMINI_MODEL=gemini-3.6-flash
```

To use the configured provider, run:

```bash
npm run check-ai
npm run check-ai -- --chat
```

The second command performs two real questions and consumes provider quota.

Restart the application after configuration.

**Security:** API keys must remain server-side. Never expose them through frontend variables, commit them to GitHub or include them in screenshots.

## 5. Dataset and Metric Definitions

### Historical dataset

The application uses the provided Attendee Growth Excel dataset.

The original workbook is retained as:

`Attendee Dataset.xlsx`

The processed historical data is available in:

`src/data/historicalData.json`

The workbook is unchanged. The processed JSON is generated using the data-import script.

The supplied dataset is synthetic and is used as the historical basis for the assignment's analysis.

### Historical data audit

| Measure | Value |
|---|---:|
| Identified external people | 3,625 |
| Registered external people | 2,800 |
| Registration records | 2,800 |
| Verified external attendees | 2,050 |
| Registered attendees | 1,925 |
| Verified walk-ins | 125 |
| Registration-to-attendance conversion | 68.75% |
| Net marketing spend | ₹2,74,000 |

Latest historical targets:

- Attendance: 2,200
- Registrations: 3,200
- Marketing budget: ₹3,00,000

### Metric definitions

| Metric | Definition |
|---|---|
| Identified | Distinct external people based on first-seen date |
| Registered | Distinct external people with a registration |
| Confirmed | Registrations whose latest eligible status is confirmed |
| Verified attendee | External person with an admitted and verified check-in |
| Registration-to-attendance | Registered attendees divided by registered people |
| Walk-in | Verified attendee without a registration |
| Cost per registration | Campaign net spend divided by registrations |
| Cost per attendee | Campaign net spend divided by verified attendees |
| Reach-days | Sum of daily platform reach; not unique individuals |

### Data handling

- Duplicate source identifiers are deduplicated.
- Internal, staff and test identities are excluded from external metrics.
- Denied or unverified admission attempts do not count as attendance.
- Historical snapshots use the latest eligible status on or before the selected date.
- Before the event, attendance conversion is treated as unknown rather than zero.
- Historical targets are event-wide and are not recalculated using individual campaign filters.

### Attribution limitations

Each registration contains a single campaign identifier corresponding to the person's first touch.

The dataset does not provide sufficient multi-touch attribution or a historical control group.

Therefore, campaign performance represents observed association and should not be interpreted as independently established causal impact.

## 6. Growth Strategy Summary

The strategy prioritises five distinct growth initiatives.

| Rank | Strategy | Modelled net additional attendees | Additional budget |
|---|---|---:|---:|
| 1 | College partnership expansion | 247 | ₹39,000 |
| 2 | No-show recovery | 55 | ₹15,000 |
| 3 | Verified-attendance referrals | 118 | ₹31,000 |
| 4 | Performance ambassadors | 52 | ₹3,000 initially |
| 5 | High-intent retargeting | 47 | ₹20,000 |

### Base-case calculation

```text
2025 historical attendance           2,050
Attendance reduction from cuts        -228
Net contribution from five bets        +519
-------------------------------------------
2027 base-case attendance             2,341
```

Total planned budget:

- Campaign allocations: ₹2,95,000
- Reserve: ₹5,000
- Total: ₹3,00,000

### Experiment design

- Referrals and ambassadors use a 50% control group for four of nine active weeks, followed by rollout if the experiment gate is passed.
- No-show recovery and retargeting maintain a 20% holdout group.
- Experiment control groups are accounted for in the forecast.

### Prioritisation and decision framework

Growth initiatives are ranked using expected net attendance impact, confidence, budget requirements and execution effort.

The team follows the following decision precedence:

1. Safety and compliance stop conditions.
2. Conversion-quality stop conditions.
3. Cost-efficiency stop conditions.
4. Scale when performance, budget and capacity conditions are satisfied.
5. Otherwise, modify and retest the initiative.

Budget reallocations are restricted to unspent and uncommitted funds.

The complete quantitative model, assumptions, experiment design and prioritisation rationale are available in [STRATEGY.md](STRATEGY.md).

## 7. Technical Architecture

### Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite |
| Styling | Tailwind CSS |
| Data visualisation | Recharts |
| Icons | Lucide React |
| Backend | Node.js, Express 5 |
| API communication | REST APIs, Axios |
| AI integration | Anthropic SDK, Gemini API adapter |
| Historical data processing | SheetJS (xlsx) |
| Persistence | JSON-based operational storage |
| Testing | Node.js test runner |
| Deployment | Render |

### Project structure

```text
festival-growth-os-main/
│
├── public/
│   └── favicon.svg
│
├── src/
│   ├── components/
│   │   ├── AIAnalyst.jsx
│   │   ├── CampaignManager.jsx
│   │   ├── HistoricalOverview.jsx
│   │   ├── OperationalOverview.jsx
│   │   ├── Strategy.jsx
│   │   └── TasksManager.jsx
│   │
│   ├── data/
│   │   └── historicalData.json
│   │
│   ├── services/
│   │   └── api.js
│   │
│   ├── App.jsx
│   └── main.jsx
│
├── server/
│   ├── ai/
│   │   ├── analyst.js
│   │   ├── anthropic.js
│   │   ├── fallback.js
│   │   ├── gemini.js
│   │   ├── prompt.js
│   │   └── tools.js
│   │
│   ├── analytics/
│   │   ├── definitions.js
│   │   ├── engine.js
│   │   └── planning.js
│   │
│   ├── strategy/
│   │   └── model.js
│   │
│   ├── app.js
│   ├── index.js
│   ├── store.js
│   └── validation.js
│
├── scripts/
│   ├── check-ai.mjs
│   ├── import-data.mjs
│   └── strategy-report.mjs
│
├── tests/
│   ├── analytics.test.js
│   ├── api.test.js
│   └── llm.test.js
│
├── Attendee Dataset.xlsx
├── STRATEGY.md
├── TEST_REPORT.md
├── package.json
├── package-lock.json
├── render.yaml
├── Dockerfile
└── README.md
```

### Data flow

```text
Attendee Dataset.xlsx
          |
          v
   Data Import Script
          |
          v
historicalData.json
          |
          v
 Historical Analytics Engine
          |
          v
     Express REST API
          |
          v
    React Dashboard
          |
          +--------------------+
          |                    |
          v                    v
 Operational Planning     AI Growth Analyst
          |                    |
          v                    v
    JSON Store          Backend AI Tools
          |                    |
          +---------+----------+
                    |
                    v
             Updated Insights
```

### Backend architecture

**Historical analytics**

- Pure calculation functions for historical metrics.
- Read-only historical endpoints.
- Campaign-level and funnel-level performance calculations.
- Historical date snapshot support.

**Operational planning**

- Forecasting and campaign pacing.
- Budget and capacity checks.
- Target tracking.
- Scenario modelling.
- Budget reallocation feasibility.

**Persistence**

Operational campaigns, tasks, settings, proposals and audit records are stored in JSON.

Writes are serialised and atomic to reduce the risk of concurrent updates overwriting each other.

Historical data is kept separate and cannot be modified through operational endpoints.

**Validation**

- Unknown input fields are rejected.
- Numeric values must be non-negative integers where required.
- Confirmations and attendance cannot exceed registrations.
- Invalid dates and malformed requests are rejected.

### AI tool architecture

The AI analyst can access backend tools for:

- Historical overview.
- Campaign comparisons.
- Performance diagnosis.
- Trend analysis.
- Operational status.
- Budget reallocation.
- Planning and scenarios.
- Task retrieval.
- Metric definitions.
- Task proposal creation.

The model interprets questions and explains results, while calculations are executed by backend functions.

A proposed task is saved as a draft. The user must explicitly confirm the action before it is created.

The system also includes a rule-based fallback when no AI provider is available.

## 8. Deployment

**Live application:**

https://festival-growth-os.onrender.com/

Festival Growth OS is deployed on Render. The public application URL can be used to access the deployed product.

### Deployment configuration

The repository includes a `render.yaml` blueprint.

| Configuration | Value |
|---|---|
| Hosting platform | Render |
| Runtime | Node.js |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Health endpoint | `/api/health` |
| Node version | 22 |
| Plan configured in blueprint | Free |

The frontend production build and Express backend are served through the same application.

### Environment variables

The application supports the following optional environment variables:

| Variable | Purpose |
|---|---|
| `PORT` | Backend port |
| `AI_PROVIDER` | Selects the AI provider |
| `ANTHROPIC_API_KEY` | Anthropic API authentication |
| `ANTHROPIC_MODEL` | Anthropic model selection |
| `GEMINI_API_KEY` | Gemini API authentication |
| `GEMINI_MODEL` | Gemini model selection |
| `AI_EFFORT` | Optional Anthropic effort setting |
| `AI_RATE_LIMIT` | AI request rate limit |
| `DATA_DIR` | Operational JSON storage directory |
| `TRUST_PROXY` | Proxy configuration |
| `CORS_ORIGIN` | Optional cross-origin configuration |

API keys should be configured through the hosting platform's environment settings and never committed to the repository.

### Data persistence considerations

The application uses JSON-based persistence for operational records.

The Render blueprint uses a free-tier service with ephemeral storage. Consequently, operational changes may reset after a service restart or redeployment.

For durable production operation, a persistent disk should be configured and `DATA_DIR` should point to its mount directory.

The application is designed as an assignment demonstration, not a fully production-hardened multi-user system.

### Security considerations

- The application does not currently implement authentication or role-based access control.
- Anyone with access to the public application can interact with operational records.
- AI requests are rate-limited per IP.
- Provider API keys are handled server-side.

The public URL should therefore be shared primarily for evaluation and demonstration.

## 9. Demonstration Workflow

The following workflow demonstrates the main application capabilities.

### Step 1: Explore historical performance

- Open the Historical Overview.
- Review attendance, registration and campaign metrics.
- Change the historical snapshot date.
- Examine the funnel and campaign comparisons.

### Step 2: Load simulated operational data

- Navigate to Operational Planning.
- Select **Load SIMULATED week-6 data**.
- Review campaign pacing and budget utilisation.
- Observe the performance status of Creator Partners.

### Step 3: Investigate with the AI Analyst

Example questions:

```text
Why is Creator Partners underperforming?

Move Rs 10,000 from Creator Partners
to Student Referrals.

What can we actually move from
Creator Partners?

How many attendees were female?
```

The analyst uses available application data, evaluates budget constraints and acknowledges when the requested information is unavailable.

### Step 4: Convert insights into tasks

```text
Create a task to fix Creator Partners.
```

- Review the proposed task.
- Edit the owner or deadline.
- Select Confirm and Create.
- Verify the new task in the Tasks section.

### Step 5: Modify campaign data

- Open Campaign Management.
- Update Creator Partners' registrations, confirmations and expenditure.
- Observe how pacing, forecasts and analyst responses change.

### Step 6: Verify persistence

Restart the local server using the same data directory and verify that saved operational changes remain available.

Note that the Render free-tier filesystem is ephemeral, so hosted changes should not be assumed to survive service restarts or redeployments.

## 10. Testing and Verification

The application has automated tests covering analytics, API behaviour, data validation, persistence and AI adapter workflows.

### Automated verification

| Check | Result |
|---|---|
| ESLint | Passed |
| Automated tests | 32 passed, 0 failed |
| Production build | Passed |
| Production dependency audit | 0 reported vulnerabilities |
| API health endpoint | Passed in local production rehearsal |
| Historical data integrity | Tested |
| Operational data persistence | Tested locally |
| AI tool workflows | Tested with simulated clients |

### Manual verification

The application was also tested through browser workflows.

Verified scenarios include:

- Historical dashboard values and date filtering.
- Operational planning and simulated campaign data.
- AI analyst follow-up questions.
- Unsupported questions and missing-data handling.
- Campaign edits updating analytics.
- Budget warnings and validation.
- Task proposal and explicit confirmation.
- Operational changes persisting across local server restarts.
- Mobile viewport testing.

The automated test report documents the individual test scenarios and results.

**Important limitation:** Real Claude and Gemini API calls have not been independently verified. The AI provider adapters were tested using simulated clients, and the rule-based analyst provides fallback functionality.

For detailed evidence, refer to [TEST_REPORT.md](TEST_REPORT.md).

## 11. Tools, Ownership and AI Assistance

### Tools used

- **Claude Code:** Application development, data auditing, tests, research, strategy modelling and documentation.
- **ChatGPT:** Assignment planning, analysis and development assistance.
- **React and Vite:** Frontend application.
- **Node.js and Express:** Backend and REST APIs.
- **Recharts:** Analytics visualisations.
- **Tailwind CSS:** Styling.
- **Lucide React:** Icons.
- **Axios:** API communication.
- **Anthropic SDK and Gemini API adapter:** Optional AI integrations.
- **SheetJS:** Historical Excel data import.

### Project ownership and decisions

**Ganagalla Neha Sri**

Key decisions included:

- Selecting Challenge A: Attendee Growth.
- Choosing Bengaluru as the target city.
- Establishing the 2,200 / 2,400 / 2,700 attendance target framework.
- Prioritising five growth initiatives.
- Incorporating experimental holdouts.
- Separating historical observations from operational planning.
- Using explicit confirmation for AI-generated task creation.

The earlier prototype's visual design, navigation, campaign and task screens and template assets were reused. The analytics engine, API, persistence, analyst and dashboard were extended or rewritten with AI assistance.

The final strategy and product decisions were reviewed as part of the assignment.

### Data integrity

The supplied historical workbook is synthetic. External research sources are documented in STRATEGY.md. Future attendance, campaign impact, conversion assumptions and budget projections are modelled estimates rather than observed outcomes.

## 12. Known Limitations and Future Improvements

- The historical dataset is synthetic and represents one festival season.
- Forecasts are scenario-based and are not statistical predictions.
- Experiments at the modelled scale may be underpowered.
- Some metrics, including registrations per college, referral treatment/control ratios and reconfirmation rates, require manual tracking.
- No direct integration with advertising platforms, registration systems or gate check-in systems is implemented.
- Attribution is based on a single campaign identifier rather than multi-touch attribution.
- Budget reallocation requires explicit campaign edits and does not automatically transfer funds.
- Some scale decisions require human evaluation of individual experiment thresholds.
- No authentication or role-based access control is implemented.
- Operational persistence currently uses a single-server JSON store.
- Render free-tier storage is ephemeral unless a persistent disk is configured.
- Real LLM provider calls have not been independently verified.
- No automated browser test suite, accessibility audit, load test or security penetration test has been completed.
- The frontend production bundle triggers Vite's chunk-size warning (~790 kB).
- The `xlsx` development dependency has known high-severity advisories; the production-only dependency audit reported zero vulnerabilities.

These limitations are documented to distinguish implemented functionality from future production improvements.

## 13. Research Sources

The complete source list, research links and assumptions are documented in [STRATEGY.md](STRATEGY.md#sources).

Research areas include:

- AISHE 2021–22 higher education statistics.
- College festival and student-market context.
- Event attendance and no-show benchmarks.
- Reminder effectiveness research.
- Digital advertising cost estimates.
- Bengaluru college festival competition.

---

**Festival Growth OS | RISA Labs Growth APM Assignment | Challenge A: Attendee Growth**
