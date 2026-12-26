# Changelog

All notable changes to Silcher Dart Scorer are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- Judges enter their name once per device. The spectator screens and the admin match list show who judges each match.
- A turn of 180 bursts across the spectator screen.
- A won leg is celebrated in its match card, a won match over the whole screen.
- The card of a newly started match is animated in.
- A judge's name leaves a running match when they leave it.
- The admin can remove a match's judge.
- Celebrations on the spectator screens play one after another.
- Scoring tournament matches needs a judge PIN; wrong PINs are limited per device. `pnpm start` creates the PINs and refuses `1234`.
- Automatic backups in `backups/`.
- The admin can switch the judge PIN off.
- `pnpm start` runs a built app; MongoDB is pinned to 9.0.9.
- Matches are assigned to boards. Ties in the standings are decided by the direct matches, then the average.
- The network access hint shows the firewall commands to open the port and to close it again.
- `darts.local` also answers the IPv6 and HTTPS lookups of iPhones, and replies to the asking device directly.
- **Spectator screen**: a knockout tree with results, a winner celebration, darts and average on live cards, and a clear marker for whose turn it is. The throws of a match are shown in one column per player.
- **Network access** in the admin area: whether other devices can open the app, and what to try if not. The QR code is shown only once another device in the network has reached the app, and links to the IP address and port.

### Tournament operation
- A match cannot be started, or reopened by an undo, while one of its players is in another one.
- Players in an unfinished tournament cannot be deleted, and league results are locked once the knockout is seeded.
- The spectator screens follow an undo or reset that happens right after a match ends.
- `pnpm test:tournament` plays whole tournaments against a throwaway database.

### Security
- MongoDB and the backend are reachable from the host only. Before, anyone on the network could read and delete all data without the admin PIN.

### Changed
- **Design system** — the UI now uses the T-Rext design system: design tokens (`src/tokens.css`), Plus Jakarta Sans, brand green accent, light and dark themes. Tailwind colors map to the tokens; the old light-mode override rules are gone. New "S" favicon.
- **T-Rext components and layout** — buttons, fields, dialogs, tables, badges and switches come from the design system; every screen has the same top bar with back and theme switch. Lucide icons replace symbols and emoji. Larger tap targets on touch screens.
- Admin dashboard: "Nuke" is now "Delete all data" and asks you to type `DELETE`. "View" on a tournament match is now "Score".

### Fixed
- Safari shows the admin note that the app was not started through the proxy.
- Deleting a player now asks first.
- An 8-player knockout now finishes: the 5th and 7th place results were written over the 3rd place match.
- Two knockout matches finishing at the same moment no longer lose one result, and a double click on Start no longer creates every match twice.
- Resetting a finished knockout match now takes its result out of the bracket. Reset and undo are refused once a follow-up match has started (before, undo deleted it).
- Live screens no longer show the scores of another match, or of the previous one.
- With sets, the legs shown are those of the current set.
- The tournament view shows the knockout matches and the score of a finished match without a reload.
- A nickname can be removed.
- Invalid requests are refused with `400` or `404`: the server now checks players, tournaments, matches and turns. A top 8 knockout needs 8 players.
- Advancing to the knockout is refused while league matches are open.
- Undo across a leg corrects the leg number, and a reopened match reappears in the judges' list.
- Matches of a deleted tournament are listed as "Deleted tournament" instead of "Quick Match".
- Unknown addresses lead to the start page.
- Importing an incomplete, damaged or empty backup no longer deletes the data: the file is checked first, and the old data is restored if writing fails.
- A re-sent turn is counted once: the server refuses a turn that does not follow the recorded ones (`409`, new `expectedTurn` field on the throw request).
- A second judge can no longer take over a match that is being scored; their screen says so. A dropped old connection no longer releases the judge's new claim.
- A turn that could not be sent keeps its darts and offers "Retry", without counting a turn twice if the server had already saved it.
- After a dropped connection the app shows "Reconnecting…", subscribes again and reloads the screen's data.
- **`darts.local` on Linux and Windows** — the proxy no longer shells out to macOS-only `dns-sd`; it answers mDNS itself (`multicast-dns`) with the LAN address only. Removed the unused `register-mdns.js`.
- **Backend startup** — `main.ts` no longer imports the undeclared `express` package (crashed under pnpm); uses Nest's `useBodyParser`.

### Added
- `CLAUDE.md` / `AGENTS.md` agent instructions and `.claude/agents` (test-runner, docs-writer).

---

## [1.2.0] – 2026-10-08

### Added
- **100+ / 140+ turn stats** — `stats.service.ts` now counts turns scoring ≥ 100 and ≥ 140 (140+ is also included in 100+). Exposed in both player stats and tournament stats endpoints.
- **Player Stats page** — new "100+ Turns" and "140+ Turns" stat cards.
- **Tournament Stats page** — new "Most 140+" and "Most 100+" leaderboard rows.
- **Leg Difference column** in standings tables (`TournamentView`, `BigScreen`) — `LD` column uses `legDifference` from `LeagueStanding`, coloured green/red/gray based on sign.
- **Board number** display in `JudgeMatch` header when `match.board` is set.
- **Double-In badge** in `JudgeMatch` — amber "Double In" badge shown when doubleIn rules are active and the current player hasn't opened yet.
- **Average** column in league standings — computed from all throw events across completed matches.
- **`doubleOut` flag** passed to `buildCheckoutDisplay` throughout (`JudgeMatch`, `SpectatorMatch`, `BigScreen`, `TournamentView`).

### Fixed
- **Score ternary bug** in `TournamentManage.tsx` — both branches of the winner/loser display were showing the same player's score.
- **`D25` / `T25` guard** in `dart-parser.ts` — invalid notations (double/triple 25) now throw a `ParseError` instead of silently computing wrong scores.
- **Empty-darts guard** in `computeTurn` (`match-engine.ts`) — now throws immediately when `darts` array is empty.
- **`liveRemaining` double-in fix** in `JudgeMatch.tsx` — darts thrown before the first double are no longer subtracted from the display remaining.
- **Missing `doubleIn` declaration** in `JudgeMatch.tsx` — `const doubleIn = matchState?.rules.doubleIn ?? false` was referenced but never declared; silent runtime error.
- **`buildCheckoutDisplay` now passes `doubleOut`** everywhere — checkout hints previously ignored the doubleOut rule.
- **Test suite** — fixed all failing specs in `match-events`, `matches`, and `tournaments` service specs.

### Changed
- Checkout table's optional `doubleOut` param returns `null` when `doubleOut` is `false`.

---

## [1.1.0] – 2026-05-19

### Added
- **Knockout bracket** — top 4 or 8 players advance from the league phase; consolation bracket gives every player a second match.
- **Import / Export / Nuke** — admin can export and import full tournament state as JSON; nuke endpoint wipes all data.
- **Quick Match** — standalone matches outside of a tournament with configurable rules (starting score, double-in/out, legs to win, sets to win).
- **Sets mode** — optional sets-to-win rule; match engine tracks `setsWon` and `legsWonInSet`.
- **Backup & Restore** — full data export/import via the admin panel.
- **Match generation** improvements — smarter round-robin scheduling avoids back-to-back matchups on the same board.
- **BigScreen** spectator view — full-screen display optimised for a projected scoreboard.
- **QR code** on the spectator view linking to the local network URL.

### Fixed
- First-run test failures after initial backend implementation.
- Improved match generation to avoid duplicate pairings.

---

## [1.0.0] – 2026-05-18

### Added
- **League phase** — round-robin scheduler, configurable matches per player, live standings.
- **Live judging** — mobile-friendly dart input pad with Double/Triple modifier buttons; only one judge per match at a time (claim/release via WebSocket).
- **Spectator view** (`TournamentView`) — live scores, checkout hints, animated match completion cards.
- **Player management** — create, list, and view players; player stats page with career averages, 180s, highest checkout, per-tournament history.
- **Event-sourced match engine** — all match state rebuilt by replaying `MatchEvent` documents; undo is always safe.
- **Checkout hints** — `buildCheckoutDisplay` shows the optimal checkout path for the current remaining score.
- **WebSocket gateway** — real-time push for match state, dart-in-progress, standings, and bracket updates.
- **NestJS backend** with MongoDB/Mongoose (Docker Compose).
- **React + Vite + Tailwind** frontend.
- **`@dart/shared`** package — shared types, enums, DTOs, and checkout table used by both apps.
- **Race condition protection** — unique compound index on `(matchId, sequence)` in `MatchEvent` schema.

---

[1.2.0]: https://github.com/stevenzieske/SilcherDartScorer/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/stevenzieske/SilcherDartScorer/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/stevenzieske/SilcherDartScorer/releases/tag/v1.0.0
