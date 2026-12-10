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
| `pnpm dev` | `turbo run dev`; starts each app's dev server |
| `pnpm build` | `turbo run build`, then `scripts/assemble.mjs` builds `dist/public` |
| `pnpm test` | `turbo run test` |
| `pnpm typecheck` | `turbo run typecheck` |
| `pnpm lint` | `turbo run lint` |
| `pnpm deploy` | Builds, then deploys the Worker from `apps/api` |
| `pnpm --filter @wannalive/docs build` | Builds only the docs site |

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
