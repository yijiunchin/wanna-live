---
title: Deployment and CI/CD
description: The single Cloudflare Worker deployment, the build and assemble pipeline, and the planned GitHub Actions setup.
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

Other settings: `compatibility_date` `2026-12-01`, `compatibility_flags: ["nodejs_compat"]`, cron trigger `*/15 * * * *` (planned for reminders) and `observability.enabled: true`. The domain is bound with a `custom_domain` route.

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

## CI/CD (planned)

Per `CONTRIBUTING.md`, `main` is always deployable, and pushing to `main` triggers a GitHub Actions deployment to `wannalive.yijiun.com`. The workflow file isn't in the repo yet. The plan:

```mermaid
flowchart LR
  pr["Pull request"] --> ci["CI<br/>pnpm typecheck<br/>pnpm test<br/>pnpm build"]
  ci -->|"squash merge after passing"| main["main"]
  main --> cd["Deploy job<br/>pnpm deploy"]
  cd --> cf["Cloudflare Worker"]
```

Text version:

1. Every pull request runs `pnpm typecheck`, `pnpm test` and `pnpm build`; all must pass before merging.
2. Pull requests are always squash-merged into `main`.
3. When `main` gets a new commit, a deploy job runs `pnpm deploy`.

Secrets such as the Cloudflare API token live only in GitHub Actions secrets or Workers secrets, never in the repo.
