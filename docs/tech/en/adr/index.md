---
title: Architecture decision records
description: WannaLive's architecture decision records (ADRs) in MADR format.
sidebar:
  order: 0
---

Architecture decision records (ADRs) capture important technical choices: the problem at the time, the options considered, the decision and its consequences. They use the [MADR](https://adr.github.io/madr/) format.

| Number | Decision | Status |
|---|---|---|
| [0001](/docs/en/tech/adr/0001-typescript-workers-monorepo/) | Build a TypeScript monorepo on Cloudflare Workers | Accepted |
| [0002](/docs/en/tech/adr/0002-free-ai-byok/) | Free AI by default, with bring-your-own-key (BYOK) | Accepted |
| [0003](/docs/en/tech/adr/0003-single-worker/) | Serve the site, app, docs and API from a single Worker | Accepted |
| [0004](/docs/en/tech/adr/0004-deidentified-pseudonym-data/) | Use de-identified real data under a pseudonym for the demo | Accepted |

## Add an ADR

In Claude Code, run `/doc-adr <title>` (defined in `.claude/commands/doc-adr.md`). The command takes the next number in `docs/tech/adr/` and creates `NNNN-title.md` from the MADR template. Afterward:

1. Add the English version at `docs/tech/en/adr/NNNN-title.md`.
2. Update the list on this page and its Chinese version.
3. Don't edit accepted ADRs. When a decision changes, add a new ADR and set the old one's status to "Superseded by NNNN".
