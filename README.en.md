<p align="center"><a href="README.md">繁體中文</a> · <b>English</b></p>

<p align="center">
  <img src="packages/brand/logo.svg" alt="WannaLive" width="320">
</p>

<p align="center">
  Lu (a pseudonym) is on our team. Lu had a stem cell transplant on 11 March 2026.<br>
  During chemotherapy Lu had two whole-body allergic reactions. A transplant was coming and his allergens would change afterwards, so the reactions never went into his chart. They lived only on a page he drew by hand.<br>
  WannaLive is so the next family doesn't have to remember everything on their own.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-f26b3a"></a>
  <a href="https://wannalive.yijiun.com/en/"><img alt="Website" src="https://img.shields.io/badge/site-wannalive.yijiun.com-f7b32b"></a>
  <a href="https://wannalive.yijiun.com/docs/en/"><img alt="Docs" src="https://img.shields.io/badge/docs-%2Fdocs-5b7fd6"></a>
</p>

<p align="center">
  <a href="https://wannalive.yijiun.com/en/">Website</a> ·
  <a href="https://wannalive.yijiun.com/docs/en/">Docs</a> ·
  <a href="https://wannalive.yijiun.com/docs/en/user/quick-start/">Quick start</a>
</p>

---

## Positioning

WannaLive is an AI case manager in your pocket, plus a care circle. Patients, family, case managers, doctors, caregivers and friends share one circle, and each person sees only what the patient allows.

The AI organises, reminds and drafts; the warmth comes from real people. It can nudge family to check in, or deliver a message from the wall at the right moment, but it never writes on a family member's behalf.

## Core mechanisms

| Mechanism | What it does |
|---|---|
| Care circle and roles | Six roles: `patient`, `family`, `case_manager`, `doctor`, `caregiver`, `friend`. Each role has default visibility scopes (timeline, medicines, labs, nutrition, allergies, mood, wall, finance); only the patient can change them. Family join with an invite code. |
| Medicines and reminders | Record medicines, doses and times, and log each dose as taken, missed or skipped on the doctor's advice; after a missed dose, it uses the leaflet rule to tell you whether you can still take it. A scheduled job generates reminders every 15 minutes for medicines, meals, appointments, wall post delivery and family nudges; with reminder notifications on, the open app shows browser notifications. |
| Nutrition planning | Generates a one-day menu from preferences, food restrictions and the current treatment phase, and records how much of each meal was eaten. |
| Symptoms and allergies | Log allergies, nausea, fever, mood and more with a 0–5 severity and an optional photo; generate a one-page allergy summary for the doctor. |
| AI case manager | Called "WannaLive case manager". It never pretends to be human and labels every reply as AI-generated and not a substitute for medical judgement. It does not diagnose or change doses; for red-flag symptoms, its first sentence tells you to seek care or call the ward. An assist mode drafts for a human case manager, who confirms before anything is sent. |
| Free AI, or bring your own key | Uses Cloudflare Workers AI by default at no cost. You can bring your own OpenRouter, Anthropic, OpenAI or Gemini key; it is used for that request only and never written to the database or logs. |
| Treatment cost estimate | From the number of days, starting cash, daily drug cost, monthly income and living costs, one-off events and the reserve floor you want to keep, it works out the required starting cash, the largest shortfall and the first day of a shortfall. |
| Demo mode | Sign in with a demo account to Lu's care circle. Demo data resets to the same de-identified seed data every hour. |

## Architecture summary

One Cloudflare Worker (`wannalive`) serves the whole `wannalive.yijiun.com` domain:

```mermaid
flowchart LR
  U["Browser"] --> W["Cloudflare Worker wannalive"]
  W -->|"/ and /en/"| S["Website apps/site"]
  W -->|"/app/"| A["App: React SPA"]
  W -->|"/docs/"| D["Docs apps/docs"]
  W -->|"/api/*"| H["Hono API apps/api"]
  H --> DB[("D1 wannalive-db")]
  H --> R2[("R2 wannalive-uploads")]
  H --> AI["Workers AI or BYOK provider"]
```

Text version: every request reaches the same Worker. `/`, `/en/`, `/app/` and `/docs/` are served as static assets; `/api/*` goes to Hono, which reads and writes the D1 database and R2 file storage, and calls Workers AI or the user's own AI provider.

| Path | Contents |
|---|---|
| `apps/site` | Website and app (Astro + React) |
| `apps/docs` | Docs site (Astro Starlight, base `/docs`) |
| `apps/api` | Cloudflare Worker (Hono, D1, R2, Workers AI) |
| `packages/brand` | "Sunrise" design tokens and logo |
| `packages/care` | Care domain types, default role scopes, Lu's seed data |
| `packages/finance` | Treatment cost model; `reference/` holds the earlier R actuarial model used as reference answers |
| `docs/` | Docs source (`user/`, `tech/`, `glossary.json`) |

See the [architecture docs](https://wannalive.yijiun.com/docs/en/tech/architecture/) and [architecture decision records](https://wannalive.yijiun.com/docs/en/tech/adr/).

## Quick start

You need Node.js and pnpm (the pnpm version is pinned in the root `package.json` `packageManager` field).

```sh
pnpm install   # install dependencies for every workspace
pnpm dev       # start each app's dev server through turbo
pnpm build     # build all apps, then assemble dist/public with scripts/assemble.mjs
pnpm test      # run all tests
pnpm lint      # check the code with Biome
pnpm coverage  # run every test and combine coverage across packages
pnpm deploy    # build, then deploy the apps/api Worker with wrangler (needs Cloudflare access)
```

Run the site locally:

```sh
pnpm --filter @wannalive/site dev     # http://localhost:4321/app/ , offline demo mode, no API
```

To run it with the API and a local database (so you can sign up and sign in), run `pnpm build`, then `pnpm --filter @wannalive/api run db:migrate:local` and `pnpm --filter @wannalive/api dev`, and open <http://localhost:8787/app/>. See [Development workflow: running locally](https://wannalive.yijiun.com/docs/en/tech/development-workflow/#running-locally).

Working on docs only:

```sh
pnpm --filter @wannalive/docs dev     # http://localhost:4321/docs/
pnpm --filter @wannalive/docs build
pnpm --filter @wannalive/docs test    # unit tests for the glossary remark plugin
```

Docs source lives in `docs/` and is synced into Starlight on every dev or build start. When you push to `main`, GitHub Actions (`.github/workflows/ci.yml`) runs the checks, applies D1 migrations and deploys to Cloudflare (see the [deployment docs](https://wannalive.yijiun.com/docs/en/tech/deployment/)).

## Data and model limitations

- The demo data covers one patient: Lu's (a pseudonym) Ph+ ALL treatment. Medicine rules, food restrictions and red-flag symptoms come from the hospital's leaflets and **do not represent other conditions or other hospitals' instructions**.
- The maintenance targeted drug costs NT$2,009 per pill, from Lu's November 2026 inpatient self-pay statement (21 pills, NT$42,189, no insurance co-pay). This is one patient's receipt and **does not represent other drugs or coverage terms**.
- Receipts from the first hospital stay (2025-08-27 to 10-19, 54 days): insurance covered about 688,000 points with no co-pay, yet the family paid NT$187,913, of which NT$180,000 was the ward room. Lu also paid NT$12,000 to freeze sperm before chemo, and a family member paid NT$520 for a matching blood test. The originals contain personal data and stay out of the repo; the seed keeps only dates and amounts.
- The NHI health passbook (Dec 2024 to Dec 2026) shows that in the four months before diagnosis, Lu made 10 visits to 6 clinics and hospitals for rib and back pain. After diagnosis, 7 hospital stays were claimed at 2,275,889 points, 1,073,208 of them for the transplant stay alone, all with no co-pay. White-cell and platelet counts from 76 blood draws, plus BCR-ABL1 and STR results, are on the app's "rebirth curve" page, from 143,460 white cells at diagnosis to 3,090 at the latest draw. Facility names and ID numbers stay out of the repo.
- The cost estimate is a cash-flow projection; its results depend on the numbers you enter. The probability weights in the earlier R model are demo settings and have not been calibrated against data from Taiwanese ALL families.
- AI replies can be wrong, and quality varies between the free default model and any model you bring your own key for.

## Privacy

- The seed data is de-identified: names, chart numbers, birthdays, doctors' names, phone numbers and QR codes are removed, and the person consented to publishing it under a pseudonym. No real personal data may enter the repo.
- Each care-circle member sees only the scopes the patient allows.
- Sessions use an HttpOnly, Secure, SameSite=Lax cookie; the database stores only the SHA-256 hash of the random token.
- Your own AI key is used for that request only and never written to the database or logs. Secrets live only in Workers secrets or GitHub Actions secrets.

See [privacy and de-identification](https://wannalive.yijiun.com/docs/en/tech/privacy/).

## Disclaimer

WannaLive **is not a medical device**. It does not diagnose and never adjusts medicine doses; follow your care team for every medical decision. The cost estimate **is not financial advice**. In an emergency, call 119 (Taiwan) or contact the ward right away. Full text: [disclaimer](https://wannalive.yijiun.com/docs/en/user/disclaimer/).

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md) first:

- Branch from `main` with a short-lived branch (`feat/<scope>-<topic>`); use one git worktree per parallel task.
- Commits follow Conventional Commits; scopes are listed in `commitlint.config.cjs`.
- PRs are squash-merged and must pass `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`.
- `CONTRACT.md` is the source of truth for cross-package interfaces. Docs describe only what exists in code.

## License

[GNU Affero General Public License v3.0](LICENSE)
