---
title: Development workflow
description: Monorepo commands, parallel work with git worktrees, Conventional Commits and docs tooling.
sidebar:
  order: 7
---

## Monorepo layout

The pnpm workspace includes `apps/*` and `packages/*`, and Turborepo runs the tasks.

| Path | Content |
|---|---|
| `apps/site` | Product site and app (Astro + React) |
| `apps/docs` | Docs site (Astro Starlight, served at `/docs`) |
| `apps/api` | Cloudflare Worker (Hono, D1, R2, Workers AI) |
| `packages/brand` | Design tokens and logos |
| `packages/care` | Care domain types and Lu's (pseudonym) de-identified seed data |
| `packages/finance` | Treatment cost model; `reference/` holds the earlier R model used as reference answers |
| `docs/` | Markdown sources (`user/`, `tech/`, `glossary.json`) |

`CONTRACT.md` defines every cross-package interface.

## Common commands

| Command | What it does |
|---|---|
| `pnpm install` | Installs dependencies |
| `pnpm dev` | `turbo run dev`; starts each app's dev server, see [Running locally](#running-locally) |
| `pnpm build` | `turbo run build`, then `scripts/assemble.mjs` builds `dist/public` |
| `pnpm test` | `turbo run test` |
| `pnpm typecheck` | `turbo run typecheck` |
| `pnpm lint` | `turbo run lint` |
| `pnpm deploy` | Builds, then deploys the Worker from `apps/api` |
| `pnpm --filter @wannalive/docs build` | Builds only the docs site |

## Running locally

You need Node.js and pnpm (see `packageManager` in the root `package.json` for the version). Run `pnpm install` at the repo root first, then pick one of the following.

### Just the site (fastest)

```sh
pnpm --filter @wannalive/site dev
```

Open <http://localhost:4321/app/> and pick a demo role.

This dev server has no API behind it. When a request to `/api` fails, the site switches to offline demo mode (`apps/site/src/app/lib/offline.ts`) and shows a banner saying so. It simulates the API in the browser using the seed data in `packages/care` and keeps changes in `localStorage`. Code changes reload instantly, which makes it the right choice for UI work; you can't sign up or sign in with your own account.

### With the API and a local database

```sh
pnpm build                                          # builds dist/public, which the Worker serves
pnpm --filter @wannalive/api run db:migrate:local   # first time, or after a new migration
pnpm --filter @wannalive/api dev                    # wrangler dev
```

Open <http://localhost:8787/app/>. The same Worker now serves the pages and `/api`; demo sign-in, sign-up and sign-in all write to a local D1 database (stored under `apps/api/.wrangler/state/`).

- The Worker serves whatever the last `pnpm build` produced. After changing site code, run `pnpm build` again to see it on 8787.
- `env.AI` (Workers AI) reaches Cloudflare even locally, so it needs `npx wrangler login` first and may incur charges. Without it, everything except the AI features still works.
- Scheduled jobs (reminders every 15 minutes) don't run on their own locally. To trigger one: `curl "http://localhost:8787/cdn-cgi/local/scheduled"`.

### Docs site

```sh
pnpm --filter @wannalive/docs dev
```

Open <http://localhost:4321/docs/>. The sources in `docs/` are synced into Starlight on start.

### `pnpm dev`

`pnpm dev` uses turbo to start all three dev servers: the site on 4321, the docs on 4322 once it finds 4321 taken (<http://localhost:4322/docs/>), and the API on 8787. Port 8787 still serves the last `pnpm build`, and the site on 4321 stays in offline demo mode; it doesn't talk to the API on 8787.

## Branches and worktrees

- `main` is always deployable.
- Start new work from `main`: `feat/<scope>-<topic>`, `fix/<scope>-<topic>` or `docs/<topic>`.
- When several people or AI agents work in parallel, each gets a git worktree:

  ```sh
  git worktree add ../wanna-live-api -b feat/api-auth
  ```

- A branch changes only the directories it owns. Shared files (`CONTRACT.md`, the root `package.json`, `pnpm-workspace.yaml`, `docs/glossary.json`) are changed by the integrator; propose changes in your PR description.

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/) and are checked by commitlint (`commitlint.config.cjs`):

```text
<type>(<scope>): <subject>
```

- `type`: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `ci`, `perf`
- `scope`: `site`, `app`, `docs`, `api`, `db`, `ai`, `care`, `finance`, `brand`, `deliverables`, `ci`, `repo`, `aidlc`, `deps`
- `subject`: an English imperative sentence, at most 72 characters, no trailing period.

## Pull requests

1. Use the commit format for the title.
2. In the description, say what changed, why, and how you verified it (paste commands and results).
3. CI must pass: `pnpm typecheck`, `pnpm test` and `pnpm build`.
4. Always squash-merge, then delete the branch.
5. When you touch medical numbers, cite the source; when you touch calculation logic, include a hand-worked example.

## Docs tooling

| Tool | Location | What it does |
|---|---|---|
| Content sync | `apps/docs/scripts/sync-content.mjs` | Copies sources from `docs/user/` and `docs/tech/` into the Starlight content collection before each build |
| Glossary | `docs/glossary.json` | The single source of terms |
| Term tooltips | `apps/docs/src/plugins/remark-glossary.mjs` | Adds an explanation tooltip to the first occurrence of each term on a page at build time |
| Formatting | PostToolUse hook in `.claude/settings.json` | Runs `autocorrect --fix` and `markdownlint-cli2 --fix` after a `.md` file is edited, if installed |
| New ADR | `/doc-adr` (`.claude/commands/doc-adr.md`) | Creates `docs/tech/adr/NNNN-title.md` in MADR format |
| Changelog | `/doc-changelog` (`.claude/commands/doc-changelog.md`) | Updates `CHANGELOG.md` per Keep a Changelog from the git log since the last release |

Before writing docs, read `docs/user/AGENTS.md` or `docs/tech/AGENTS.md`.

## Don'ts

- Don't commit real personal data, medical images or keys.
- Don't open PRs, issues or comments in bulk with scripts.
- Don't force-push `main`.
