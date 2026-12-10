---
title: 0001 Build a TypeScript monorepo on Cloudflare Workers
description: Why TypeScript on Cloudflare Workers instead of Python or Go.
sidebar:
  order: 1
---

- Status: Accepted
- Date: 2026-12-10

## Context and problem statement

WannaLive started as a single-file HTML prototype plus a household cash shortfall model written in R. The prototype mixed UI, data and calculations in one file. It was hard to test, hard for several people to change at once, and it had no backend to store data or call AI.

We're rebuilding it as a product with a site, an app, docs and an API, built and maintained by a very small team (plus several AI agents working in parallel) in a short time. Which language and runtime should we use?

## Decision drivers

- The deployment target is Cloudflare: D1, R2 and Workers AI are on the same platform.
- One language for frontend and backend reduces context switching.
- Care domain types (roles, scopes, seed data) and the cost model must be shared by frontend and backend.
- Several agents must work in parallel in their own worktrees and integrate through an explicit interface contract.

## Considered options

1. A TypeScript monorepo running on Cloudflare Workers
2. A Python backend (for example FastAPI) with a JavaScript frontend
3. A Go backend with a JavaScript frontend

## Decision outcome

Chosen option 1: a TypeScript monorepo running on Cloudflare Workers.

- Workers run JavaScript and TypeScript natively and can use the D1, R2 and Workers AI bindings directly.
- The frontend (Astro, React), the backend (Hono) and the shared packages (`packages/care`, `packages/finance`) are all TypeScript, so types are shared end to end.
- The old problem was the single-file HTML structure, not the language. Splitting into `apps/*` and `packages/*`, with interfaces defined in `CONTRACT.md`, fixes testability and parallel development.

Python and Go aren't native to Workers and need a separate runtime, and they would split the codebase into two languages with no shared types.

## Consequences

Good:

- One language and one toolchain (pnpm, Turborepo, Vitest, TypeScript).
- Frontend and backend share the types and `DEFAULT_SCOPES` in `packages/care`.
- The whole product deploys as one Worker (see [ADR 0003](/docs/en/tech/adr/0003-single-worker/)).

Bad:

- The earlier R actuarial model has to be rewritten in TypeScript. The R model stays in `packages/finance/reference/` as reference answers for the new implementation.
- The Workers runtime has limits; some Node.js packages need `nodejs_compat` or don't work at all.

## More information

- `CONTRACT.md`: the cross-package interface contract
- `packages/finance/reference/README.md`: notes on the earlier R model
