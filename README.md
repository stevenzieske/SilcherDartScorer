# Silcher Dart Scorer

A full-stack, real-time tournament management and live dart scoring system. Designed for use on a local network: one device runs the admin/judge interface, others spectate via any browser.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Requirements](#requirements)
4. [Installation & Setup](#installation--setup)
5. [Configuration](#configuration)
6. [Running the App](#running-the-app)
7. [User Roles & Navigation](#user-roles--navigation)
8. [Tournament Lifecycle](#tournament-lifecycle)
9. [Match Engine](#match-engine)
10. [Data Structures](#data-structures)
11. [API Reference](#api-reference)
12. [WebSocket Events](#websocket-events)
13. [Services](#services)
14. [Frontend Stores](#frontend-stores)
15. [Backup & Restore](#backup--restore)
16. [Project Structure](#project-structure)

---

## Overview

Silcher Dart Scorer manages competitive darts tournaments end-to-end:

- **League phase** — Round-robin scheduler, configurable matches per player, live standings
- **Knockout phase** — Top 4 or 8 players advance; consolation bracket gives every player a second match
- **Live judging** — Mobile-friendly dart input pad; only one judge per match at a time. Judges give their name, shown with the match while they are on it and after it is finished
- **Spectator views** — Live scores, darts and average, checkout hints, knockout tree, winner celebration, 180 animation
- **Stats** — Career averages, 180s, highest checkout, per-tournament history

Match state is derived from an event log, so a turn can be undone and a screen can be reloaded at any time.

---

## Architecture

```mermaid
graph TD
    subgraph Client Devices
        A[Admin / Judge\nbrowser]
        B[Spectator\nbrowser]
        C[Stats\nbrowser]
    end

    subgraph Host Machine
        P[Node.js Proxy\nPort 80\napps/proxy/index.js]
    end

    subgraph Docker
        FE[Frontend\nnginx + built React app\nPort 8880]
        BE[Backend\nNestJS\nPort 3000]
        DB[(MongoDB\nPort 27017)]
    end

    A -- HTTP + WebSocket\ndarts.local / localhost --> P
    B -- HTTP + WebSocket --> P
    C -- HTTP --> P
    P -- localhost:8880 --> FE
    FE -- /api proxy --> BE
    FE -- /socket.io proxy --> BE
    BE -- Mongoose --> DB
```

```mermaid
graph LR
    subgraph Monorepo
        S[packages/shared\nTypes · DTOs · Socket events\nMatch engine types · Checkout table]
        BK[apps/backend\nNestJS]
        FR[apps/frontend\nReact + Vite]
    end
    S --> BK
    S --> FR
```

---

## Requirements

| Tool | Version | Required for |
|------|---------|-------------|
| Docker | 24+ | Running the app |
| Docker Compose | 2.20+ | Running the app |
| Node.js | 22+ | Running the app + dev |
| pnpm | 9+ | Running the app + dev |

Node.js and pnpm are required at runtime because the host-level proxy (`apps/proxy/index.js`) runs outside Docker and handles mDNS registration and LAN routing.

---

## Installation & Setup

### 1 — Clone the repository

```bash
git clone <repo-url>
cd SilcherDartScorer
```

### 2 — PINs

Nothing to do: the first `pnpm start` adds a random `ADMIN_PIN` and `JUDGE_PIN` to `.env` and prints both on every start. To choose your own, put them in `.env` yourself (see Configuration).

### 3 — Install dependencies (the host proxy needs them)

```bash
pnpm install
```

### 4 — Build Docker images

```bash
docker compose build
```

The images contain the built app, so a change to the code takes effect with the next build. `pnpm start` builds first. Without internet the build can fail; `pnpm start` then warns and starts the last built version, so **start once online before the tournament**.

### 5 — Start the app

```bash
pnpm start
```

| Access point | URL |
|--------------|-----|
| This machine | http://localhost |
| Any LAN device | http://darts.local (iOS, macOS, Windows 10+, Linux) |
| Any LAN device (IP) | http://&lt;your-ip&gt; |

The spectator screen shows a QR code for the IP address once another device in the same network has opened the app. The app cannot test this itself, because a firewall lets the host's own requests through. **Admin → Network access** shows the address to try and why the code is hidden.

The proxy answers mDNS queries for `darts.local` itself (pure Node, no `dns-sd` or Avahi needed), so it works on macOS, Linux and Windows. `pnpm start` and `pnpm dev` use Unix shell syntax, so on Windows run the commands from `package.json` one by one. It advertises only the LAN address, not Docker bridges. To use a different hostname, set `MDNS_HOST=myname` before starting.

- **Port 80** needs privileges on Linux and macOS. Either start on another port (`PORT=8080 pnpm start`, then use `http://darts.local:8080`) or allow it once on Linux: `sudo sysctl net.ipv4.ip_unprivileged_port_start=80`.
- **Android** often cannot resolve `.local` names. Use the IP address, or add a DNS entry (for example `darts.lan`) in your router or Pi-hole, with a fixed DHCP lease for the host.
- A firewall on the host must allow the proxy port. **Admin → Network access** shows the `ufw` commands to allow it and to remove the rule again.

---

## Configuration

Docker Compose reads these from `.env` in the project root:

| Variable | Default | Description |
|----------|---------|-------------|
| `ADMIN_PIN` | random | PIN for the admin area: tournaments, editing and deleting players, backup. `pnpm start` refuses `1234` |
| `JUDGE_PIN` | random | PIN judges enter to start, score, undo and reset tournament matches. The admin PIN works too |
| `HOST_IP` | _(auto)_ | LAN IP returned by `GET /network-ip` (the app itself does not use it) |

The host proxy reads these from the shell (`PORT=8080 pnpm start`):

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `80` | Port the proxy listens on |
| `MDNS_HOST` | `darts` | mDNS hostname (advertised as `<name>.local`). The QR code uses the IP address instead |
| `UPSTREAM` | `http://127.0.0.1:8880` (`pnpm start`), `:5173` (`pnpm dev`) | Where the proxy forwards to |

> **Judge PIN off**: **Admin → Judges** can switch the judge PIN off. Then anyone on the network can start, score, undo and reset matches. The setting is kept until switched on again.
>
> **Security note**: PINs travel over plain HTTP, so they keep out guests, not someone who records the network traffic. After 10 wrong PINs a device is refused for five minutes; devices behind one extra router count as one. Quick matches and creating players need no PIN. MongoDB (no password) and the backend listen on this machine only; other devices go through the proxy.

---

## Running the App

### Production (Docker + host proxy)

```bash
pnpm start
```

Starts all Docker services, then launches the host-level proxy on port 80. The proxy handles LAN routing and answers mDNS for `darts.local`. Press **Ctrl+C** to stop everything cleanly.

The app runs as built images: nginx serves the frontend and the backend runs compiled. Editing files or switching branches does not change the running app.

### Development (hot-reload)

The backend needs `MONGO_URI`; the root `.env` is not read outside Docker.

```bash
pnpm install
pnpm --filter @dart/shared build      # re-run after changes in packages/shared
docker compose up -d mongodb
MONGO_URI=mongodb://localhost:27017/dart_tracker pnpm dev
```

`pnpm dev` starts the backend, the frontend dev server and the host proxy together. Backend and frontend reload on file changes; restart it after changing the proxy.

### Run tests

```bash
# Backend unit tests (no database needed)
cd apps/backend && pnpm test

# Backend end-to-end test (needs MongoDB and MONGO_URI)
cd apps/backend && MONGO_URI=mongodb://localhost:27017/dart_test pnpm test:e2e

# Frontend layout and usability tests (Playwright, API and socket are mocked)
# Once: cd apps/frontend && pnpm exec playwright install
cd apps/frontend && pnpm test:ui

# Proxy
cd apps/proxy && pnpm test

# Unit, proxy and UI tests together
pnpm test

# Whole tournaments against a throwaway database (needs Docker): every size and
# correction through the API, then one clicked through admin, judge and spectator
pnpm test:tournament
```

---

## User Roles & Navigation

The landing page (`/`) is the entry point for all roles.

```mermaid
graph TD
    Landing["/\nLanding"]
    Landing --> Spectator["/spectator\nTournament list"]
    Landing --> Judge["/judge\nMatch select"]
    Landing --> QM["/quick-match\nQuick match hub"]
    Landing --> Stats["/stats\nPlayer stats"]
    Stats --> PS["/stats/players/:id\nPlayer detail"]
    TV --> TS["/stats/tournaments/:id\nTournament stats"]
    QM --> QMN["/quick-match/new\nSet up quick match"]
    Landing --> Admin["/admin/login\nAdmin login"]

    Spectator --> TV["/spectator/tournaments/:id\nLive tournament view"]
    TV --> SM["/spectator/tournaments/:id/matches/:matchId\nSingle match view"]

    Judge --> JM["/judge/matches/:id\nJudge input pad"]

    Admin --> AD["/admin\nAdmin dashboard"]
    AD --> TN["/admin/tournaments/new\nCreate tournament"]
    AD --> TM["/admin/tournaments/:id\nManage tournament"]
    AD --> PL["/admin/players\nPlayer management"]
```

### Role descriptions

| Role | Path | Description |
|------|------|-------------|
| **Spectator** | `/spectator` | Read-only live view of matches and standings |
| **Judge** | `/judge` | Input dart throws for a match; claims exclusive access |
| **Quick Match** | `/quick-match` | Instant match between any players, no tournament needed |
| **Stats** | `/stats` | Career and tournament statistics |
| **Admin** | `/admin` | Create/manage tournaments, players, backup/restore |

---

## Tournament Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft : Create tournament
    Draft --> Active : Start → generate league schedule
    Active --> Active : Play league matches\nUpdate standings
    Active --> Knockout : Advance to knockout\n(top N players)
    Knockout --> Knockout : Play knockout matches\nAdvance bracket
    Knockout --> Completed : All finals played\n(auto) or manual Complete
    Completed --> [*]
```

### Step-by-step

**1. Create tournament** (`/admin/tournaments/new`)
- Enter name, select players (minimum 4; a top 8 knockout needs 8)
- Configure rules:
  - Starting score: 301, 501, or 701
  - Double In / Double Out toggles
  - Matches per player (e.g. 3 → each player plays ~3 league games)
  - League legs to win (e.g. 2 → first to 2 legs wins a match)
  - Knockout legs to win (e.g. 3 → best of 5 in knockout)
  - Number of boards (a started match gets the lowest free one; with all in use it starts without a board)
  - Knockout size (top 4 or top 8 advance)

**2. Start tournament**
- Generates league schedule using the circle method
- Creates all match documents up front
- Initialises standings with zero values

**3. Play league matches**
- Admin starts each match (choosing who throws first). A match cannot start while one of its players is still in another one
- Judges enter throws via the judge pad
- The admin can remove a match's judge (**Remove judge**); their device returns to the start screen and the match is free
- Standings update live after each completed match
- Sorted by: points → leg difference → legs won → direct matches (only if all tied players have met) → 3-dart average

**4. Advance to knockout**
- Available when all league matches are complete
- Top N players (by standing) seed into the bracket
- Knockout legs can be overridden at this point (e.g. change from 2 to 3 legs)
- From here on league matches can no longer be undone or reset
- The first round (semi-finals, or quarter-finals with 8) is created immediately; later rounds created automatically as matches complete

**5. Knockout play**
- Winners advance, losers drop to consolation bracket
- Bracket auto-advances when a match completes
- Placements (1st, 3rd, 5th, 7th) recorded automatically
- A finished knockout match can be reset or undone only while the matches that follow from it have not started. Reset those first

**6. Complete**
- Triggered automatically when all bracket positions are decided
- Can also be triggered manually by admin
- A player in an unfinished tournament cannot be deleted
- Deleting a tournament removes its unfinished matches. Finished matches stay in the player stats as "Deleted tournament"

---

## Match Engine

All dart scoring logic lives in `packages/shared` and `apps/backend/src/core/match-engine`.

### Dart notation

| Notation | Score |
|----------|-------|
| `1`–`20` | Face value |
| `D1`–`D20` | Double (×2) |
| `T1`–`T20` | Triple (×3) |
| `25` | Outer bull |
| `BULL` | Bullseye (50) |
| `MISS` | 0 |

### Turn processing

```mermaid
flowchart TD
    Start([Dart thrown]) --> DoubleIn{Double In rule\n& at starting score?}
    DoubleIn -- Yes, not a double --> SkipDart[Score 0 for this dart]
    DoubleIn -- No or already started --> CalcScore[Sum dart scores]
    SkipDart --> CalcScore
    CalcScore --> Remaining[remainingAfter =\nremaining − turnScore]
    Remaining --> BustCheck{Bust?}
    BustCheck -- remainingAfter < 0 --> Bust[Bust: score 0,\nremaining unchanged]
    BustCheck -- doubleOut && remainingAfter == 1 --> Bust
    BustCheck -- doubleOut && remainingAfter == 0\nbut last dart not double/bull --> Bust
    BustCheck -- No --> CheckoutCheck{Checkout?\nremainingAfter == 0}
    CheckoutCheck -- Yes --> Checkout[Leg won]
    CheckoutCheck -- No --> Normal[Turn ends,\nnext player]
```

### Event sourcing

Every turn creates a `MatchEvent` in the database. The current `MatchState` is always rebuilt by replaying events from sequence 1. This means:

- **Undo** = delete last throw event (and any system events after it) → replay remaining events
- **State recovery** = replay from DB at any point (e.g. after page refresh)
- **Reset** = delete all events of the match

```mermaid
sequenceDiagram
    participant J as Judge (browser)
    participant BE as Backend
    participant DB as MongoDB
    participant WS as WebSocket Gateway

    J->>BE: POST /matches/:id/throw {darts: ['T20','T20','D20']}
    BE->>DB: Load all MatchEvents for match
    BE->>BE: rebuildMatchState()
    BE->>BE: computeTurn() → checkout!
    BE->>DB: append THROW event
    BE->>DB: append LEG_ENDED event
    BE->>DB: append LEG_STARTED event (or MATCH_ENDED)
    BE->>BE: rebuildMatchState() again
    BE->>WS: emit match.state.updated
    WS->>J: MATCH_STATE broadcast to match room
    WS->>All: KNOCKOUT_BRACKET / LEAGUE_STANDINGS (if applicable)
```

### Checkout hints

`buildCheckoutDisplay(turnStartRemaining, thrownNotations, currentRemaining)` produces a visual checkout guide:

- Returns `null` if no valid finish exists (e.g. remaining > 170, or impossible score)
- Returns `[{notation, done}, ...]` for each dart in the optimal route
- If the player has already thrown some darts that match the route, those are marked `done: true`
- If the player deviates from the suggested route mid-turn, the display recalculates from `currentRemaining`

---

## Data Structures

### Player

```typescript
interface Player {
  _id: string
  name: string
  nickname?: string
  avatarColor: string        // hex, e.g. "#e74c3c"
  careerStats: {
    matchesPlayed: number
    matchesWon: number
    legsPlayed: number
    legsWon: number
    dartsThrown: number
    turnScoreTotal: number
    turnsPlayed: number
    checkoutAttempts: number
    checkoutHits: number
    oneEighties: number
    highestCheckout: number
    highestTurn: number
  }
  createdAt: string
}
```

### Tournament

```typescript
interface Tournament {
  _id: string
  name: string
  status: 'draft' | 'active' | 'completed'
  phase: 'league' | 'knockout'
  rules: TournamentRules
  players: string[]          // player IDs in seeding order
  leagueRounds: LeagueRound[]
  standings: LeagueStanding[]
  knockoutRounds: BracketRound[]
  placements: Record<string, number>  // playerId → 1st, 2nd, 3rd…
  createdAt: string
  startedAt?: string
  completedAt?: string
}

interface TournamentRules {
  startingScore: 301 | 501 | 701
  doubleIn: boolean
  doubleOut: boolean
  groupLegsToWin: number
  knockoutLegsToWin: number
  boardCount: number
  knockoutSize: 4 | 8
  matchesPerPlayer: number
}
```

### Match

```typescript
interface Match {
  _id: string
  tournamentId: string | null   // null for quick matches
  leagueRound: number | null    // 1–N for league, null for knockout
  roundNumber: number | null    // knockout round
  roundName: string | null      // 'Semi-Finals', 'Final', etc.
  slotIndex: number | null      // position in bracket slot array
  board: number | null          // physical board number
  status: 'pending' | 'active' | 'paused' | 'completed'
  players: string[]             // exactly 2 player IDs
  currentLegNumber: number
  legsWon: number[]             // [p1_legs, p2_legs]
  setsWon: number[]             // [p1_sets, p2_sets] (empty if legs-only)
  winnerId: string | null
  judgeId: string | null
  startedAt: string | null
  endedAt: string | null
  startingPlayerIndex: number
  isQuickMatch: boolean
  ruleStartingScore: number | null
  ruleDoubleIn: boolean | null
  ruleDoubleOut: boolean | null
  ruleLegsToWin: number | null
  ruleSetsToWin: number | null
}
```

### MatchEvent

```typescript
interface MatchEvent {
  _id: string
  matchId: string
  legNumber: number
  sequence: number             // monotonically increasing per match
  type: MatchEventType
  actorId: string              // judgeId or 'system'
  data: TurnData | { winnerId: string } | null
  timestamp: string
}

// Event types in order of a typical match:
// match_started → throw | bust | checkout (one per turn) → leg_ended (after a checkout)
// → leg_started → ... → leg_ended → match_ended
// Defined but never recorded: paused, resumed, undo
```

### MatchState (in-memory, never stored)

```typescript
interface MatchState {
  matchId: string
  status: 'active' | 'leg_complete' | 'match_complete'
  players: string[]
  currentLeg: LegState
  previousLegs: LegState[]
  legsWon: number[]
  legsWonInSet: number[]
  setsWon: number[]
  winnerId: string | null
  rules: MatchRules
}

interface LegState {
  legNumber: number
  remaining: number[]          // current score per player
  currentPlayerIndex: number
  startingPlayerIndex: number
  turns: TurnData[]
}
```

### Knockout bracket structure

```mermaid
graph TD
    subgraph 4-Player Bracket
        SF1[Semi-Final 1\n1v4]
        SF2[Semi-Final 2\n2v3]
        F[Final\nW-SF1 vs W-SF2]
        TP[3rd Place\nL-SF1 vs L-SF2]
        SF1 -- winner --> F
        SF2 -- winner --> F
        SF1 -- loser --> TP
        SF2 -- loser --> TP
    end
```

```mermaid
graph TD
    subgraph 8-Player Bracket
        QF1[QF 1v8] --> SF1[Semi-Final]
        QF2[QF 4v5] --> SF1
        QF3[QF 2v7] --> SF2[Semi-Final]
        QF4[QF 3v6] --> SF2
        QF1 -- loser --> C1[5th-8th A]
        QF2 -- loser --> C1
        QF3 -- loser --> C2[5th-8th B]
        QF4 -- loser --> C2
        SF1 -- winner --> F[Final]
        SF2 -- winner --> F
        SF1 -- loser --> TH[3rd Place]
        SF2 -- loser --> TH
        C1 -- winner --> FI[5th Place]
        C2 -- winner --> FI
        C1 -- loser --> SE[7th Place]
        C2 -- loser --> SE
    end
```

---

## API Reference

All routes are prefixed with `/api` by the Vite server, which forwards them to the backend. Invalid input is answered with `400`, an unknown or malformed id with `404`.

### Auth

| Method | Path | Guard | Description |
|--------|------|-------|-------------|
| `GET` | `/auth/verify` | Admin | Verify PIN; returns `{ok: true}` |
| `GET` | `/auth/judge` | Judge or admin | Verify a PIN. Starting, throwing, undoing and resetting a tournament match need one too |
| `GET` `PATCH` | `/auth/settings` | Public / Admin | `{judgePinRequired}`: whether judges need a PIN |

### Players

| Method | Path | Guard | Body | Description |
|--------|------|-------|------|-------------|
| `GET` | `/players` | — | — | List all players |
| `GET` | `/players/:id` | — | — | Get single player |
| `POST` | `/players` | — | `{name, nickname?, avatarColor}` | Create player (name up to 50, nickname up to 30 characters, color `#rrggbb`) |
| `PATCH` | `/players/:id` | Admin | partial | Update player; an empty `nickname` removes it |
| `DELETE` | `/players/:id` | Admin | — | Delete player |

### Tournaments

| Method | Path | Guard | Body | Description |
|--------|------|-------|------|-------------|
| `GET` | `/tournaments` | — | — | List all tournaments |
| `GET` | `/tournaments/:id` | — | — | Get single tournament |
| `POST` | `/tournaments` | Admin | `CreateTournamentDto` | Create tournament |
| `POST` | `/tournaments/:id/start` | Admin | — | Start league phase |
| `POST` | `/tournaments/:id/advance-knockout` | Admin | `{knockoutLegsToWin?}` | Advance to knockout; `400` while league matches are open |
| `POST` | `/tournaments/:id/complete` | Admin | — | Mark completed |
| `DELETE` | `/tournaments/:id` | Admin | — | Delete tournament |

**CreateTournamentDto**

```jsonc
{
  "name": "Summer Cup",
  "playerIds": ["id1", "id2", "id3", "id4"],
  "rules": {
    "startingScore": 501,     // 301 | 501 | 701
    "doubleIn": false,
    "doubleOut": true,
    "matchesPerPlayer": 3,    // target league matches per player
    "groupLegsToWin": 2,      // legs to win a league match
    "knockoutLegsToWin": 3,   // legs to win a knockout match
    "boardCount": 2,          // matches get a board number when started
    "knockoutSize": 4         // 4 | 8 players advance
  }
}
```

### Matches

| Method | Path | Guard | Body | Description |
|--------|------|-------|------|-------------|
| `GET` | `/matches` | — | `?status&tournamentId&isQuickMatch` | Filter matches |
| `GET` | `/matches/quick/active` | — | — | Active quick matches |
| `POST` | `/matches/quick` | — | `{players, startingScore, doubleIn, doubleOut, legsToWin, setsToWin?}` | Create quick match |
| `DELETE` | `/matches/quick/:id` | — | — | Delete quick match |
| `GET` | `/matches/:id` | — | — | Get match document |
| `GET` | `/matches/:id/state` | — | — | Rebuild and return MatchState |
| `POST` | `/matches/:id/start` | — | `{startingPlayerIndex?: 0\|1}` | Start a pending match |
| `POST` | `/matches/:id/throw` | — | `{judgeId, darts[], expectedTurn, ...rules}` | Submit a turn; `409` if a turn is already recorded in its place |
| `POST` | `/matches/:id/undo` | — | `{...rules}` | Undo last throw |
| `POST` | `/matches/:id/reset` | — | — | Delete all turns; the match is pending again |
| `DELETE` | `/matches/:id/judge` | Admin | — | Remove the judge of a match |
| `PATCH` | `/matches/:id/pause` | Admin | — | Pause match |
| `PATCH` | `/matches/:id/resume` | Admin | — | Resume match |

A quick match needs at least two different players. Undo and reset answer `400` when a follow-up knockout match has started.

**Submit throw body** (`darts`: one to three)

```jsonc
{
  "judgeId": "judge-abc123",
  "darts": ["T20", "T20", "D20"],
  "expectedTurn": 4,          // turns recorded in the match before this one
  "startingScore": 501,
  "doubleIn": false,
  "doubleOut": true,
  "legsToWin": 2,
  "setsToWin": 0
}
```

### Stats

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/stats/player/:playerId` | Career stats + tournament history |
| `GET` | `/stats/tournament/:tournamentId` | Top performers for a tournament |

### Health

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | `{status: 'ok'}` |
| `GET` | `/network-ip` | `{ip}`: `HOST_IP`, or the detected LAN address |

### Host proxy

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/proxy-status` | No `/api` prefix, answered by the proxy: `{lanIp, port, seenRemote}` |

### Backup (Admin only)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/admin/backup/export` | Export full database as JSON |
| `POST` | `/admin/backup/import` | Replace all data from JSON backup |
| `DELETE` | `/admin/backup/nuke` | Wipe all collections |

---

## WebSocket Events

The WebSocket gateway runs on the same port as the HTTP server (multiplexed by socket.io).

### Joining rooms (Client → Server)

| Event | Payload | Joins room |
|-------|---------|------------|
| `subscribe:tournament` | `tournamentId: string` | `tournament:{id}` |
| `subscribe:match` | `matchId: string` | `match:{id}` |
| `subscribe:board` | `board: number` | `board:{n}` (nothing is sent there yet) |
| `subscribe:judges` | — | `judges:lobby` |

### Live dart entry (Client → Server)

| Event | Payload | Description |
|-------|---------|-------------|
| `dart:thrown` | `{matchId, darts: DartThrow[], playerId, remainingBefore}` | Broadcast current turn in progress to spectators |
| `judge:claim` | `{matchId, judgeId}` | Claim exclusive judging rights; acknowledged with `{ok}`, `false` while another judge holds the match. Leaving (`judge:release` or a lost connection) removes the judge's name from a running match |
| `judge:release` | `{matchId}` | Release this socket's claim |

### State updates (Server → Client)

| Event | Room | Payload | Trigger |
|-------|------|---------|---------|
| `match:state` | `match:{id}` | `MatchState` | After every confirmed throw/undo |
| `match:started` | `tournament:{id}` + `judges:lobby` | `{matchId, tournamentId}` | Match starts, or an undo reopens it |
| `match:ended` | `judges:lobby` | `{matchId, winnerId}` | Match completes |
| `match:reset` | `match:{id}` + `tournament:{id}` + `judges:lobby` | `{matchId}` | Match reset |
| `dart:in_progress` | `match:{id}` | `DartInProgressData` | Each dart typed (before confirmed) |
| `judge:claims_updated` | `judges:lobby` | `Record<matchId, judgeId>` | Claim/release |
| `league:standings` | `tournament:{id}` | `LeagueStanding[]` | League match completes |
| `phase:changed` | `tournament:{id}` | `{phase, knockoutRounds}` | Advance to knockout |
| `knockout:bracket` | `tournament:{id}` | `BracketRound[]` | Bracket updated |
| `tournament:updated` | `tournament:{id}` | `{tournamentId, status}` | Tournament completed or reopened |

### Live dart flow

```mermaid
sequenceDiagram
    participant J as Judge
    participant WS as Gateway
    participant S as Spectator

    J->>WS: dart:thrown {darts: [{notation:'T20', score:60}]}
    WS->>S: dart:in_progress {dartsThrown:[...], runningRemaining: 441}

    J->>WS: dart:thrown {darts: [{T20,60},{T20,60}]}
    WS->>S: dart:in_progress {dartsThrown:[...], runningRemaining: 381}

    J->>WS: dart:thrown {darts: [{T20,60},{T20,60},{D20,40}]}
    Note over J: Turn auto-submits (terminal dart)
    J->>BE: POST /matches/:id/throw
    BE->>WS: match.state.updated event
    WS->>J: match:state (confirmed)
    WS->>S: match:state (confirmed)
    Note over WS: dart buffer cleared
```

---

## Services

### MatchesService

The central service. Coordinates event appending, state rebuilding, standings updates, and bracket advancement. Writes to the matches of one tournament run one at a time, because they share the bracket and the standings.

```mermaid
flowchart LR
    C[Controller] --> MS[MatchesService]
    MS --> ME[MatchEventsService\nappend / deleteLastThrow]
    MS --> MEngine[match-engine.ts\nrebuildMatchState\ncomputeTurn]
    MS --> KG[knockout-generator.ts\nadvanceBracket]
    MS --> EE[EventEmitter2\nmatch.state.updated\nmatch.started etc.]
```

Key methods:

| Method | Description |
|--------|-------------|
| `submitThrow` | Validate → parse → compute → append events → check completion → advance bracket/standings → emit |
| `undo` | Delete last throw + system events → resync match doc → reverse bracket if needed → emit |
| `reset` | Delete all events → reinitialise match doc → update standings or reverse bracket |
| `advanceKnockoutBracket` | Find next slot, seed winner/loser, create match doc, record placements, auto-complete tournament |
| `planKnockoutReversal` / `applyKnockoutReversal` | Refuse if a follow-up match has started; else clear slots, delete those matches, recompute placements, reopen the tournament |
| `updateStandings` | Aggregate all completed league match events → sort → save standings |

### LeagueScheduler

Uses the **circle method** (round-robin algorithm):

1. Fix the first player
2. Rotate the remaining players one position per round
3. Pair: fixed vs last, 2nd vs second-to-last, etc.
4. Repeat for `min(n-1, matchesPerPlayer)` rounds

Result: every player plays at most once per round, no pair meets twice within the schedule, and byes (for odd player counts) are distributed as evenly as possible.

Example — 4 players (A B C D), matchesPerPlayer=3:

| Round | Match 1 | Match 2 |
|-------|---------|---------|
| 1 | A vs D | B vs C |
| 2 | A vs C | D vs B |
| 3 | A vs B | C vs D |

For 12 players with `matchesPerPlayer=3`: 3 rounds × 6 simultaneous matches = **18 matches total** (each player plays exactly 3 games).

### KnockoutGenerator

Generates the full bracket skeleton upfront. All `TBD` slots are filled in by `advanceBracket` as matches complete.

Seeding (4-player example, ranked 1st–4th by standings):

| Match | Players | Purpose |
|-------|---------|---------|
| Semi-Final 1 | **1st vs 4th** | Protects top seed |
| Semi-Final 2 | **2nd vs 3rd** | |
| Final | W-SF1 vs W-SF2 | Placement 1st/2nd |
| 3rd Place | L-SF1 vs L-SF2 | Placement 3rd/4th |

### BackupService

Exports raw MongoDB documents (via `.lean()`) — all fields included as-is. Imports by wiping collections and reinserting raw JSON, converting string `_id` values to `ObjectId`. Schema validation is intentionally bypassed on import to preserve historical data that may predate schema changes.

> Import checks the whole file first: all four sections must be there, every entry needs a valid `_id`, and the file must not be empty. If writing fails anyway, the previous data is restored. The old data is held in memory meanwhile, so do not stop the server during an import, and keep an export as your safety copy.

Backups are forward-compatible: new fields added to schemas always have defaults (e.g. `matchesPerPlayer` defaults to `3` if absent from old backup data).

---

## Frontend Stores

All global state is managed with [Zustand](https://github.com/pmndrs/zustand).

| Store | State | Persistence |
|-------|-------|-------------|
| `auth.store` | `pin`, `isAdmin()` | localStorage |
| `players.store` | `players[]`, `getName(id)` | In-memory |
| `match.store` | `matchState`, `inProgress` | In-memory |
| `tournament.store` | `tournaments[]`, `activeTournament` | In-memory |

### usePlayers hook

Fetches the player list from the API on every component mount (no cache). This ensures newly added players always resolve to their name rather than showing raw IDs.

### useMatchSocket hook

Manages the full socket lifecycle for any screen that displays a live match:

1. Connects socket if not already connected
2. Fetches initial `MatchState` via HTTP (fallback only)
3. Subscribes to `match:{id}` (and optionally `tournament:{id}`) rooms
4. Listens to `MATCH_STATE` and `DART_IN_PROGRESS` → updates Zustand stores
5. HTTP result is discarded if a socket event arrives first (prevents stale overwrites)
6. Updates of other matches are ignored (rooms joined by earlier screens stay joined)

---

## Backup & Restore

While the app runs under Docker, a backup is written to `backups/` within a minute of any change (the newest 1000 are kept). Restore one with **Import** below. They are on the same computer as the database, so copy one elsewhere now and then.

Accessible from `/admin` → Data section.

| Action | Description |
|--------|-------------|
| **Export** | Downloads `silcher-dart-backup-YYYY-MM-DD.json` containing all players, tournaments, matches, and match events |
| **Import** | Upload a backup file; replaces **all** current data (confirmation required) |
| **Delete all data** | Wipes the entire database; requires typing `DELETE` to confirm |

---

## Project Structure

```
SilcherDartScorer/
├── docker-compose.yml
├── .env
├── CHANGELOG.md
├── apps/
│   └── proxy/
│       └── index.js              # Host proxy: port 80 → Docker frontend + mDNS (dev + prod)
├── packages/
│   └── shared/                      # compiled TypeScript library (@dart/shared)
│       └── src/
│           ├── types/
│           │   ├── enums.ts          # TournamentStatus, MatchStatus, MatchEventType, etc.
│           │   ├── player.types.ts   # Player, CareerStats
│           │   ├── tournament.types.ts # Tournament, TournamentRules, BracketRound, etc.
│           │   ├── match.types.ts    # Match, MatchEvent, TurnData, DartInProgressData
│           │   ├── match-engine.types.ts # MatchState, LegState, MatchRules
│           │   └── stats.types.ts    # PlayerStatsResponse, TournamentStatsResponse
│           ├── dto/
│           │   ├── create-tournament.dto.ts  # Zod schema + inferred type
│           │   ├── create-player.dto.ts
│           │   ├── submit-throw.dto.ts
│           │   ├── match.dto.ts
│           │   └── admin-login.dto.ts
│           ├── socket-events.ts      # EVENTS constant, typed ClientToServer/ServerToClient
│           ├── checkout-table.ts     # CHECKOUTS map + buildCheckoutDisplay()
│           └── index.ts              # barrel export
└── apps/
    ├── backend/                     # NestJS application
    │   └── src/
    │       ├── main.ts
    │       ├── app.module.ts
    │       ├── config/env.config.ts
    │       ├── common/                # request validation, input errors, lock
    │       ├── core/
    │       │   ├── match-engine/
    │       │   │   ├── dart-parser.ts        # notation → score, throws ParseError
    │       │   │   ├── match-engine.ts       # computeTurn, rebuildMatchState, applyTurnToLeg
    │       │   │   └── *.spec.ts
    │       │   └── scheduler/
    │       │       ├── league-scheduler.ts   # circle-method round-robin generator
    │       │       ├── knockout-generator.ts # bracket generator + advanceBracket
    │       │       └── *.spec.ts
    │       ├── gateway/
    │       │   └── tournament.gateway.ts     # socket.io gateway, all WS logic
    │       └── modules/
    │           ├── auth/            # AdminGuard (PIN check), /auth/verify
    │           ├── backup/          # export / import / nuke
    │           ├── match-events/    # MatchEvent CRUD, deleteLastThrow
    │           ├── matches/         # match lifecycle, throw/undo/reset, bracket logic
    │           ├── players/         # player CRUD
    │           ├── stats/           # career and tournament stats aggregation
    │           └── tournaments/     # tournament lifecycle, standings, knockout advance
    └── frontend/                   # React + Vite application
        └── src/
            ├── api/client.ts        # Axios with /api base, auto-auth header, 401 redirect
            ├── api/serverMessage.ts     # the server's reason for refusing a request
            ├── components/ui/       # PageHeader, Dialog, Switch, PlayerFields, ConnectionBanner, …
            ├── components.css       # T-Rext design system classes (copied from the design system)
            ├── hooks/usePlayers.ts  # always-fresh player list
            ├── socket/
            │   ├── socket.client.ts # typed socket.io-client instance
            │   ├── useMatchSocket.ts # lifecycle hook for live match screens
            │   └── useOnReconnect.ts # re-subscribe after a dropped connection
            ├── stores/              # Zustand: auth, players, match, tournament
            └── routes/
                ├── Landing.tsx
                ├── admin/           # Login, Dashboard, TournamentNew/Manage, PlayerList
                ├── judge/           # MatchSelect, JudgeMatch (dart input pad)
                ├── quick-match/     # QuickMatchHub, QuickMatchSetup
                ├── spectator/       # TournamentList, TournamentView, SpectatorMatch
                └── stats/           # PlayerStatsList, PlayerStatsPage, TournamentStatsPage
```
