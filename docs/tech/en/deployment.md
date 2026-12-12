---
title: Deployment and CI/CD
description: The single Cloudflare Worker deployment, the build and assemble pipeline, and GitHub Actions CI/CD.
sidebar:
  order: 6
---

WannaLive serves the whole domain `wannalive.yijiun.com` from one Cloudflare Worker (`wannalive`, in `apps/api`). See [ADR 0003](/docs/en/tech/adr/0003-single-worker/) for the reasoning.

## Paths

| Path | Content | Source |
|---|---|---|
| `/`, `/en/` | Product site | `apps/site` (Astro) |
| `/app/` | The signed-in app, HashRouter, for example `/app/#/timeline` | React SPA in `apps/site` |
| `/docs/` | Docs site | `apps/docs` (Starlight, base `/docs`) |
| `/api/*` | API | `apps/api` (Hono) |

The `assets` settings in `apps/api/wrangler.jsonc`:

- `directory`: `../../dist/public`
- `binding`: `ASSETS`
- `not_found_handling`: `404-page`
- `run_worker_first`: `["/api/*"]`, so only API requests run Worker code; every other path is served from static files.

## Bindings and resources

| Binding | Resource |
|---|---|
| `DB` | D1 `wannalive-db`, migrations in the `migrations` directory |
| `UPLOADS` | R2 `wannalive-uploads` |
| `AI` | Workers AI |
| `ASSETS` | Static assets (`dist/public`) |

Other settings: `compatibility_date` `2026-12-01`, `compatibility_flags: ["nodejs_compat"]`, cron trigger `*/15 * * * *` (generates reminders and cleans up expired data; see [Architecture](/docs/en/tech/architecture/#scheduled-job)) and `observability.enabled: true`. The domain is bound with a `custom_domain` route.

## Build and assemble

```mermaid
flowchart LR
  site["apps/site<br/>astro build"] --> sdist["apps/site/dist"]
  docs["apps/docs<br/>sync-content + astro build"] --> ddist["apps/docs/dist"]
  sdist --> asm["scripts/assemble.mjs"]
  ddist --> asm
  asm --> pub["dist/public<br/>docs in dist/public/docs"]
  pub --> deploy["wrangler deploy<br/>apps/api"]
  deploy --> cf["Cloudflare<br/>wannalive.yijiun.com"]
```

Text version:

1. `pnpm build` runs `turbo run build` to build every app and package. Before the docs site builds, `apps/docs/scripts/sync-content.mjs` syncs the Markdown sources from `docs/` into Starlight.
2. It then runs `node scripts/assemble.mjs`, which empties `dist/public`, copies `apps/site/dist` into it and copies `apps/docs/dist` to `dist/public/docs`.
3. `pnpm deploy` runs `pnpm build` and then `pnpm --filter @wannalive/api run deploy`, which deploys the Worker and `dist/public` with Wrangler.

Deploy from your machine:

```sh
pnpm install
pnpm deploy
```

## Database migrations

`apps/api/package.json` provides these scripts:

| Command | What it does |
|---|---|
| `pnpm --filter @wannalive/api run db:generate` | Generates migrations from the schema with `drizzle-kit generate` |
| `pnpm --filter @wannalive/api run db:migrate:local` | Applies migrations to local D1 |
| `pnpm --filter @wannalive/api run db:migrate:remote` | Applies migrations to the remote `wannalive-db` |

## CI/CD

`.github/workflows/ci.yml` defines one workflow, `CI`, which runs on every pull request and on every push to `main`. A newer run on the same ref cancels the one still in progress. `main` is always deployable, and pushing to `main` deploys to `wannalive.yijiun.com` automatically.

```mermaid
flowchart LR
  pr["Pull request"] --> check["check job<br/>commitlint, lint, typecheck<br/>test, UTC+14 test<br/>coverage, build"]
  check -->|"squash merge after passing"| main["main"]
  main --> check2["check job<br/>upload dist/public"]
  check2 --> deploy["deploy job<br/>D1 migrations<br/>wrangler deploy"]
  deploy --> cf["Cloudflare Worker"]
```

Text version:

1. The `check` job runs on Ubuntu with Node.js 24 and pnpm. After `pnpm install --frozen-lockfile`, it runs, in order:
   - Pull requests only: `pnpm exec commitlint` checks that the PR's commit messages follow Conventional Commits.
   - `pnpm lint`, `pnpm typecheck` and `pnpm test`.
   - `pnpm --filter @wannalive/site test` again with `TZ=Pacific/Kiritimati` (UTC+14), so the app is tested far from UTC.
   - `pnpm coverage --min 85`; coverage must stay at 85% or above.
   - `pnpm build`. On pushes to `main`, `dist/public` is uploaded as the `public` artifact.
2. Once every check passes, pull requests are squash-merged into `main`.
3. The `deploy` job runs only on pushes to `main`, after `check` passes, in the GitHub `production` environment:
   1. It downloads the `public` artifact into `dist/public` instead of building again.
   2. In `apps/api`, it runs `pnpm exec wrangler d1 migrations apply wannalive-db --remote` to apply D1 migrations.
   3. In `apps/api`, it runs `pnpm exec wrangler deploy` to deploy the Worker and static assets.

Both Wrangler steps read the Cloudflare API token from the GitHub Actions secret `CLOUDFLARE_API_TOKEN`.

Secrets such as the Cloudflare API token live only in GitHub Actions secrets or Workers secrets, never in the repo.
