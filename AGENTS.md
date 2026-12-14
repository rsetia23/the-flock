<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## The Flock: rules for this repo

- TypeScript strict mode. No `any`.
- All scoring and validation happens on the server (`lib/server/game.ts`). The client only displays.
- Never send `actual_answer` or crowd data for a question the player has not answered yet. Future questions must look identical to missing ones (404).
- Keep scoring logic in `lib/game/` as pure, tested functions (`npm test`).
- Use Node 24 (`.nvmrc`). Run `npm test`, `npm run typecheck`, `npx eslint .` before calling something done.
