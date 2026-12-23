# Instructions for AI coding agents

Silcher Dart Scorer: a real-time darts tournament and live scoring system for a local network. Monorepo (pnpm): `apps/backend` (NestJS, MongoDB, Socket.IO), `apps/frontend` (React 19, Vite, Tailwind 4, Zustand), `apps/proxy` (host proxy, mDNS), `packages/shared` (types, DTOs, checkout logic). `README.md` describes the architecture; read the relevant section before building a feature. If code and README disagree, ask, then fix whichever is wrong.

`AGENTS.md` is a copy of this file for other agents. Keep both identical.

## Core rules

- State is derived from the immutable match event log. Never mutate events; undo appends, it doesn't delete.
- Rules logic (scoring, checkouts, scheduler) lives in `apps/backend/src/core` and `packages/shared`. The frontend never re-implements it.
- Shared types and DTOs (zod) live in `packages/shared`; both apps import them.
- TypeScript strict, ESM in the frontend. No `any` without a `// reason:` comment.
- Frontend components never build URLs themselves: use `apps/frontend/src/api/client.ts` and the socket helpers in `src/socket/`.
- Validate every request at the boundary with the zod DTOs; admin routes sit behind `AdminGuard`.
- No secrets in the repo or logs. `.env*` never gets committed.
- Dependencies: prefer what's in `package.json`. A new one needs a one-line reason.

## Design

All UI follows the design system in `~/Projects/T-Rext-DesignSystem` (github.com/stevenzieske/T-Rext-DesignSystem). Read its `project/README.md` before building or changing UI. This app shows its own "S" tile, not the T-Rext dinosaur.

- Colors, shadows and fonts are tokens: `apps/frontend/src/tokens.css` (generated from the design system's `tokens.json`; dark default, `html.light` for light). Don't hardcode hex values; avatar colors chosen by players are the only exception.
- Tailwind is mapped to the tokens in `src/index.css` (`@theme`). Use the semantic classes: `bg-bg`, `bg-surface`, `bg-surface-2`, `bg-hover`, `text-fg`, `text-muted`, `text-faint`, `border-line`, `border-line-strong`, `bg-accent` + `text-accent-fg` (primary action), `text-danger`, `text-success`, `text-warning-text`, `bg-*-soft`. Never use raw Tailwind palette colors (`gray-*`, `red-*`, …) – they are not defined.
- One brand green for the primary action and the current item; everything else is neutral. Sentence case, buttons are verbs. Plus Jakarta Sans ships in `public/fonts/`; no remote fonts, CDNs or emoji icons.
- Controls use radius 6px, cards 10px, dialogs 14px, pills for badges.
- If a token or component is missing, add it to the design system first, then regenerate `tokens.css`.

**Keep the design system up to date.** A task that changes colors, type, spacing, logos, components or layout is not done until the design system matches, in the same task and without being asked:

1. `~/Projects/T-Rext-DesignSystem`: `git pull`, update `project/`, run `python3 build.py`, commit and push to `main`.
2. claude.ai: publish the changed `project/` files to the artifact https://claude.ai/artifact/L99NrtTZK1s6gtvLmKJxpZ. Read it first (it can be edited on the page) and bring edits into the folder.

If one of the two can't be updated, say so in your reply.

## How to work (skills, models, helpers)

| Phase | Use |
|---|---|
| New feature | `agent-skills:spec-driven-development`, then `agent-skills:planning-and-task-breakdown`; skip both when the request already says everything |
| Understanding code | CodeGraph if `.codegraph/` exists (see below), else grep and line-range reads; don't delegate exploring to a subagent |
| Implementing | **Ponytail** (`/ponytail`, full): the smallest complete change, reusing existing helpers, no speculative options – with `agent-skills:test-driven-development`: the failing test first |
| Bug or failing test | `agent-skills:debugging-and-error-recovery` |
| After implementing | `simplify`, then `code-review` – see *Before you finish* |
| Auth (admin PIN, `AdminGuard`), the proxy, backup/restore import | additionally `security-review` and `agent-skills:security-and-hardening` |
| Documentation | the `docs-writer` subagent |
| Trying a change in the app | the `run` skill |

- Where skills overlap, use `code-review` and `simplify` over the `agent-skills` and `ponytail` review variants, and `docs-writer` over `agent-skills:documentation-and-adrs`.
- A missing skill or plugin: say so and give the install command (`/plugin install ponytail@ponytail`; `/plugin marketplace add addyosmani/agent-skills` → `/plugin install agent-skills@addy-agent-skills`). Don't install it yourself.
- **Reviewer**: spawn the read-only `advisor` subagent (Opus, `~/.claude/agents/advisor.md`) via the Agent tool before committing to an approach for a new feature or security-relevant change, and when the same error comes back twice. Send it the plan or diff path and one exact question.
- **Models**: use the aliases `opus`, `sonnet` and `haiku`, never pinned version IDs, so the newest version of each is used. Sonnet is the main model, Opus reviews and designs, Haiku does mechanical work. Never use Fable, not as main model, subagent model or fallback.
- **Haiku subagents** (`.claude/agents/`) do mechanical work, and this instruction counts as asking for them: `test-runner` (see *Tests*) and `docs-writer` (finished, tested code only; review its result).
- Keep context small: line ranges rather than whole files, no large outputs pasted back. Don't read `CHANGELOG.md` or `README.md` whole; search for the spot.

## Commands

```bash
pnpm install
pnpm dev                                  # backend + frontend + proxy
pnpm start                                # docker compose (production-like) + proxy
pnpm --filter backend test                # jest unit tests
pnpm --filter backend lint
pnpm --filter frontend lint
pnpm --filter frontend test:ui            # Playwright layout tests (mobile + desktop)
cd apps/frontend && npx vite build        # bundle check (see note)
```

Note: `pnpm --filter frontend build` runs `tsc -b` first, which currently fails on a few existing errors (`PlayerList.tsx`, `JudgeMatch.tsx`, `MatchSelect.tsx`). Don't add new ones; fix them when you touch those files.

## Before you finish

After a major change (a feature, a behavior-changing fix, or a refactor across several files – not docs, typos, tests or version bumps), run these without being asked, **before committing**:

1. the `simplify` skill
2. the `code-review` skill with `medium --fix` (for small changes under about 100 lines: `low --fix`)
3. lint and the affected tests (below), run through the `test-runner` subagent
4. for a change someone can see: open it in a browser and try it (mobile width for judge and spectator screens), in both themes. `ui-layout.spec.ts` covers layout.

Report what each step found, and say when one was skipped or done by hand.

### Tests

- Backend: Jest. After a change run only what covers it: `pnpm --filter backend test -- <file>`. Match engine, scheduler and stats logic need unit tests; every bug fix gets a regression test that fails without the fix.
- Frontend: layout changes also run `ui-layout.spec.ts` (`pnpm --filter frontend test:ui`).
- Run each check once; the final checks run in the `test-runner`. Don't rerun what passed unless the code it covers changed.
- **Ask before running the complete suite** (all packages, full Playwright run). Suggest it before a release.
- Report failures honestly, and say which tests you ran and which you did not.

## Documentation

A change is not done until the docs match it, in the same change:

- `README.md`: the matching section (API reference, WebSocket events, data structures, project structure, roles). Keep the table of contents in step.
- `CHANGELOG.md`: Keep a Changelog format, entry under "Unreleased".
- Describe a new or changed socket event or API route in both `packages/shared` types and the README.

## Versioning and Git

- The version (root, frontend and backend `package.json`, CHANGELOG heading) changes only with a release, and only when the user asks for one.
- Branch per task (`feat/<short>`, `fix/<short>`, `chore/<short>`), Conventional Commits, small commits. Commit locally on feature branches without asking, never on `master`. Push, open PRs and merge only when the user asks. Never force-push `master`.
- Never commit `.env*`, `*.local.*`, database dumps or backup exports.
- PR description: what changed, test evidence (which tests ran), docs updated.

## CodeGraph

If a `.codegraph/` directory exists, use CodeGraph before grep or file reads: `codegraph node <name>` (source with callers and callees), `codegraph query <search>`, `codegraph explore "<symbols or question>"` (MCP: `codegraph_explore`) only for an unfamiliar area. There is none at the moment; don't install or init it unless the user asks.

## When to stop and ask

- The README is ambiguous or seems wrong for the task.
- A change touches auth, the event log's shape, or backup/restore (data loss risk).
- Something needs changes outside this repo, or a design-system change the user hasn't seen.
