<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## App continuity

Before changing this app, read [APP_HANDOVER.md](APP_HANDOVER.md). It records the current features, owner decisions, database/API contracts, setup and verification history. The original design document predates several approved changes.

- Preserve the approved admin/dealer interior layout, navigation, tabs, cards, status displays and existing behavior. Ask before material design, navigation or workflow changes, clarifying whether the scope is admin, dealer/salesman or both.
- Inspect the working tree and target database first. Preserve uncommitted work and existing records; never reset/seed a retained database as a routine resume or test step. Mutating integration/security/browser tests require a separate disposable environment.
- Follow current source and applied migrations. Add migrations for new schema changes; do not rewrite history or restore removed legacy modules from old specifications.
- Update the handover when an approved change alters behavior, schema, setup or operations. Never include private environment values or production passwords.
