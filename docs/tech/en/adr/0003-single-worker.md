---
title: 0003 Serve the site, app, docs and API from a single Worker
description: One Cloudflare Worker serves the product site, app, docs site and API.
sidebar:
  order: 3
---

- Status: Accepted
- Date: 2026-12-10

## Context and problem statement

WannaLive has four public parts: the product site, the signed-in app, the docs site and the API. They could be deployed to separate services and subdomains, or together. How should we deploy them?

## Decision drivers

- One person can deploy and maintain it.
- The sign-in cookie must work between the app and the API without cross-domain cookies or CORS.
- One deployment keeps every part on the same version.

## Considered options

1. A single Worker: static assets serve the site, app and docs; Hono handles `/api/*`
2. Separate deployments: Cloudflare Pages for the site and docs, a separate Worker for the API, each on a subdomain
3. Separate site and API, with docs on a third-party docs platform

## Decision outcome

Chosen option 1.

- The `wannalive` Worker is bound to `wannalive.yijiun.com`.
- `scripts/assemble.mjs` combines `apps/site/dist` and `apps/docs/dist` into `dist/public`, served as static assets.
- `run_worker_first: ["/api/*"]` sends API requests to the Worker first; other paths are served from static files.

## Consequences

Good:

- One domain, so the `wl_session` cookie can use `SameSite=Lax` and no CORS is needed.
- `pnpm deploy` ships everything at once.
- One set of bindings and one `wrangler.jsonc`.

Bad:

- If any app fails to build, nothing deploys.
- The docs site needs the `/docs` base, and every internal link carries that prefix.

## More information

- [Deployment and CI/CD](/docs/en/tech/deployment/)
