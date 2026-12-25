/**
 * Plays whole tournaments through the HTTP API against a real MongoDB.
 * Run with `pnpm test:tournament` in the repository root, which starts a throwaway database.
 */
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { countTurns, getCheckout } from '@dart/shared';
import type { BracketRound, LeagueStanding, MatchState } from '@dart/shared';
import { AppModule } from '../src/app.module';

interface Rules {
  startingScore: 301 | 501 | 701;
  doubleIn: boolean;
  doubleOut: boolean;
  groupLegsToWin: number;
  knockoutLegsToWin: number;
  knockoutSize: 4 | 8;
  matchesPerPlayer: number;
}
interface Match {
  _id: string;
  players: string[];
  status: string;
  leagueRound: number | null;
  winnerId: string | null;
  legsWon: number[];
}
interface Tournament {
  _id: string;
  status: string;
  phase: string;
  standings: LeagueStanding[];
  knockoutRounds: BracketRound[];
  placements: Record<string, number>;
}

const DEFAULTS: Rules = {
  startingScore: 301, doubleIn: false, doubleOut: true,
  groupLegsToWin: 1, knockoutLegsToWin: 1, knockoutSize: 4, matchesPerPlayer: 3,
};

let app: INestApplication;
let db: Connection;

/** The same "random" results on every run, so a failure can be repeated. */
let seed = 1;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

const http = () => request(app.getHttpServer());
process.env.ADMIN_PIN = '1234';
process.env.JUDGE_PIN = '4321';
const admin = { Authorization: 'Bearer 1234' };
const judge = { Authorization: 'Bearer 4321' };

async function get<T>(path: string): Promise<T> {
  return (await http().get(path).set(admin).expect(200)).body as T;
}
async function post<T>(path: string, body: object = {}): Promise<T> {
  const res = await http().post(path).set(admin).send(body);
  if (res.status >= 300) throw new Error(`POST ${path} -> ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as T;
}

async function createTournament(count: number, over: Partial<Rules> = {}) {
  const rules = { ...DEFAULTS, ...over };
  const playerIds: string[] = [];
  for (let i = 0; i < count; i++) {
    playerIds.push((await post<{ _id: string }>('/players', { name: `Player ${i + 1}`, avatarColor: '#123456' }))._id);
  }
  const { _id } = await post<Tournament>('/tournaments', { name: 'Simulation', playerIds, rules: { ...rules, boardCount: 2 } });
  await post(`/tournaments/${_id}/start`);
  return { id: _id, playerIds, rules };
}

const matches = (tid: string) => get<Match[]>(`/matches?tournamentId=${tid}`);
const tournament = (id: string) => get<Tournament>(`/tournaments/${id}`);
const state = (id: string) => get<MatchState>(`/matches/${id}/state`);

const throwBody = (s: MatchState, darts: string[]) => ({
  ...s.rules, judgeId: 'simulation', darts, expectedTurn: countTurns(s),
});

/** The winner scores as fast as the rules allow, the loser scores 26 a turn. */
function darts(s: MatchState, winnerIndex: number): string[] {
  const i = s.currentLeg.currentPlayerIndex;
  if (i !== winnerIndex) return ['20', '1', '5'];
  const left = s.currentLeg.remaining[i];
  if (s.rules.doubleIn && left === s.rules.startingScore) return ['D20', 'T20', 'T20'];
  return getCheckout(left) ?? (left > 181 ? ['T20', 'T20', 'T20'] : ['20', '20', '20']);
}

/** Plays a match to the end with the given winner. */
async function play(matchId: string, winnerIndex = random() < 0.5 ? 0 : 1) {
  let s = await state(matchId);
  const match = await get<Match>(`/matches/${matchId}`);
  if (match.status === 'pending') {
    await post(`/matches/${matchId}/start`, { startingPlayerIndex: random() < 0.5 ? 0 : 1 });
    s = await state(matchId);
  }
  for (let turns = 0; s.status !== 'match_complete'; turns++) {
    if (turns > 200) throw new Error('The match does not end');
    await post(`/matches/${matchId}/throw`, throwBody(s, darts(s, winnerIndex)));
    s = await state(matchId);
  }
  return get<Match>(`/matches/${matchId}`);
}

async function playLeague(tid: string) {
  for (const match of await matches(tid)) await play(match._id);
}

async function playKnockout(tid: string) {
  for (;;) {
    const open = (await matches(tid)).filter(m => m.leagueRound === null && m.status !== 'completed');
    if (!open.length) return;
    for (const match of open) await play(match._id);
  }
}

/** Standings worked out from the match results alone. */
async function checkStandings(tid: string, playerIds: string[]) {
  const played = (await matches(tid)).filter(m => m.leagueRound !== null && m.status === 'completed');
  const { standings } = await tournament(tid);
  expect(standings.map(s => s.playerId).sort()).toEqual([...playerIds].sort());

  for (const row of standings) {
    const mine = played.filter(m => m.players.includes(row.playerId));
    const legs = (own: boolean) => mine.reduce((sum, m) => {
      const i = m.players.indexOf(row.playerId);
      return sum + m.legsWon[own ? i : 1 - i];
    }, 0);
    const won = mine.filter(m => m.winnerId === row.playerId).length;
    expect(row).toMatchObject({
      played: mine.length, won, lost: mine.length - won, points: won * 2,
      legsWon: legs(true), legsLost: legs(false), legDifference: legs(true) - legs(false),
    });
  }

  const keys = standings.map(s => [s.points, s.legDifference, s.legsWon]);
  expect(keys).toEqual([...keys].sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]));
}

/** Every player plays the same number of matches (one less if a bye falls on them), never the same opponent twice. */
function checkSchedule(league: Match[], playerIds: string[], matchesPerPlayer: number) {
  const n = playerIds.length;
  const rounds = Math.min(matchesPerPlayer, n % 2 ? n : n - 1);
  for (const id of playerIds) {
    const count = league.filter(m => m.players.includes(id)).length;
    expect(count).toBeGreaterThanOrEqual(n % 2 ? rounds - 1 : rounds);
    expect(count).toBeLessThanOrEqual(rounds);
  }
  const pairs = league.map(m => [...m.players].sort().join());
  expect(new Set(pairs).size).toBe(pairs.length);
  for (const round of new Set(league.map(m => m.leagueRound))) {
    const busy = league.filter(m => m.leagueRound === round).flatMap(m => m.players);
    expect(new Set(busy).size).toBe(busy.length);
  }
}

beforeAll(async () => {
  const uri = process.env.MONGO_URI ?? '';
  if (!/\/[^/?]*test[^/?]*(\?|$)/.test(uri)) {
    throw new Error('MONGO_URI must name a database containing "test": this suite deletes it.');
  }
  process.env.ADMIN_PIN = '1234';
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication();
  await app.listen(0); // parallel requests need one listening server
  db = app.get<Connection>(getConnectionToken());
});

beforeEach(async () => {
  seed = 1;
  await db.dropDatabase();
});

afterAll(async () => {
  await db?.dropDatabase();
  await app?.close();
});

describe('a whole tournament', () => {
  it.each<[number, Partial<Rules>]>([
    [4, { startingScore: 501, groupLegsToWin: 2, knockoutLegsToWin: 3 }],
    [5, {}],
    [7, { doubleOut: false }],
    [8, { knockoutSize: 8 }],
    [9, { knockoutSize: 8, doubleIn: true, knockoutLegsToWin: 2, matchesPerPlayer: 4 }],
    [12, { knockoutSize: 8, startingScore: 701 }],
    [16, { knockoutSize: 8, startingScore: 501 }],
  ])('with %i players %o', async (count, over) => {
    const { id, playerIds, rules } = await createTournament(count, over);
    checkSchedule(await matches(id), playerIds, rules.matchesPerPlayer);

    await playLeague(id);
    await checkStandings(id, playerIds);

    const seeds = (await tournament(id)).standings.map(s => s.playerId);
    await post(`/tournaments/${id}/advance-knockout`);
    const first = (await tournament(id)).knockoutRounds[0].slots.map(s => [s.player1, s.player2]);
    const pairs = rules.knockoutSize === 4 ? [[0, 3], [1, 2]] : [[0, 7], [3, 4], [1, 6], [2, 5]];
    expect(first).toEqual(pairs.map(([a, b]) => [seeds[a], seeds[b]]));

    await playKnockout(id);

    const done = await tournament(id);
    expect(done.status).toBe('completed');
    expect(Object.values(done.placements).sort((a, b) => a - b))
      .toEqual(Array.from({ length: rules.knockoutSize }, (_, i) => i + 1));
    expect(Object.keys(done.placements).sort()).toEqual(seeds.slice(0, rules.knockoutSize).sort());

    // The winner of each placement match holds that place
    for (const slot of done.knockoutRounds.flatMap(r => r.slots).filter(s => s.playsFor)) {
      const match = await get<Match>(`/matches/${slot.matchId}`);
      expect(done.placements[match.winnerId!]).toBe(slot.playsFor);
    }
    await get(`/stats/tournament/${id}`);
    for (const player of playerIds) await get(`/stats/player/${player}`);
  });
});

describe('matchmaking and operation', () => {
  it('does not put a player on two boards at once', async () => {
    const { id } = await createTournament(4);
    const [first, ...rest] = await matches(id);
    await post(`/matches/${first._id}/start`);
    const overlapping = rest.find(m => m.players.some(p => first.players.includes(p)))!;

    await http().post(`/matches/${overlapping._id}/start`).set(judge).send({}).expect(400);

    await play(first._id);
    await post(`/matches/${overlapping._id}/start`);
  });

  it('does not reopen a match while its player is on another board', async () => {
    const { id } = await createTournament(4);
    const [first, ...rest] = await matches(id);
    await play(first._id);
    const next = rest.find(m => m.players.some(p => first.players.includes(p)))!;
    await post(`/matches/${next._id}/start`);
    const { rules } = await state(first._id);

    await http().post(`/matches/${first._id}/undo`).set(judge).send(rules).expect(400);

    await play(next._id);
    await post(`/matches/${first._id}/undo`, rules);
  });

  it('needs a PIN to score a tournament match, and locks a guesser out', async () => {
    const { id } = await createTournament(4);
    const [match] = await matches(id);
    const start = (auth: object, from: string) =>
      http().post(`/matches/${match._id}/start`).set({ ...auth, 'x-client-ip': from }).send({ startingPlayerIndex: 0 });

    await start({}, 'audience').expect(401);
    await http().post(`/matches/${match._id}/reset`).expect(401);
    await http().get('/auth/judge').set(judge).expect(200);
    await http().get('/admin/backup/export').set(judge).expect(401);
    for (let i = 0; i < 10; i++) await start({ Authorization: 'Bearer 0000' }, 'guesser').expect(401);
    await start(judge, 'guesser').expect(429);
    await start(judge, 'table').expect(201);
  });

  it('lets the admin switch the judge PIN off and on', async () => {
    const { id } = await createTournament(4);
    const [match] = await matches(id);
    const toggle = (judgePinRequired: unknown, auth: object) => http().patch('/auth/settings').set(auth).send({ judgePinRequired });

    await toggle(false, judge).expect(401);
    await toggle('no', admin).expect(400);
    await toggle(false, admin).expect(200);
    expect((await http().get('/auth/settings').expect(200)).body).toEqual({ judgePinRequired: false });
    await http().post(`/matches/${match._id}/start`).send({ startingPlayerIndex: 0 }).expect(201);
    await http().patch(`/matches/${match._id}/pause`).expect(401);

    await toggle(true, admin).expect(200);
    await http().post(`/matches/${match._id}/reset`).expect(401);
  });

  it('lets only the admin remove a judge', async () => {
    const { id } = await createTournament(4);
    const [match] = await matches(id);
    await http().delete(`/matches/${match._id}/judge`).set(judge).expect(401);
    await http().delete(`/matches/${match._id}/judge`).set(admin).expect(200);
  });

  it('gives running matches their own board and frees it again', async () => {
    const { id } = await createTournament(6);
    const all = await matches(id) as (Match & { board: number | null })[];
    const [first, ...rest] = all;
    const busy = new Set(first.players);
    const others = rest.filter(m => !m.players.some(p => busy.has(p)));
    const second = others[0];
    const third = others.find(m => !m.players.some(p => second.players.includes(p)))!;
    const board = async (m: Match) => (await get<{ board: number | null }>(`/matches/${m._id}`)).board;
    const start = (m: Match) => post(`/matches/${m._id}/start`, { startingPlayerIndex: 0 });

    await start(first);
    await start(second);
    await start(third);
    expect([await board(first), await board(second), await board(third)]).toEqual([1, 2, null]);

    await post(`/matches/${first._id}/reset`);
    expect(await board(first)).toBeNull();
    await start(first);
    expect(await board(first)).toBe(1);
  });

  it('keeps a player who is in a running tournament', async () => {
    const { id, playerIds } = await createTournament(4);
    await http().delete(`/players/${playerIds[0]}`).set(admin).expect(400);

    await http().delete(`/tournaments/${id}`).set(admin).expect(200);
    await http().delete(`/players/${playerIds[0]}`).set(admin).expect(200);
  });

  it('records results entered on several boards at the same moment', async () => {
    const { id, playerIds } = await createTournament(8);
    const round1 = (await matches(id)).filter(m => m.leagueRound === 1);
    await Promise.all(round1.map(m => play(m._id, 0)));

    await checkStandings(id, playerIds);
    expect((await tournament(id)).standings.filter(s => s.points === 2)).toHaveLength(4);
  });

  it('counts a turn once when it is sent twice', async () => {
    const { id } = await createTournament(4);
    const [match] = await matches(id);
    await post(`/matches/${match._id}/start`);
    const body = throwBody(await state(match._id), ['T20', 'T20', 'T20']);

    const answers = await Promise.all([1, 2].map(() => http().post(`/matches/${match._id}/throw`).set(judge).send(body)));

    expect(answers.map(a => a.status).sort()).toEqual([201, 409]);
    expect((await state(match._id)).currentLeg.turns).toHaveLength(1);
  });

  it('refuses a throw while a match is paused', async () => {
    const { id } = await createTournament(4);
    const [match] = await matches(id);
    await post(`/matches/${match._id}/start`);
    await http().patch(`/matches/${match._id}/pause`).set(admin).expect(200);

    await http().post(`/matches/${match._id}/throw`).set(judge).send(throwBody(await state(match._id), ['20'])).expect(400);

    await http().patch(`/matches/${match._id}/resume`).set(admin).expect(200);
    await play(match._id);
  });
});

describe('correcting mistakes', () => {
  it('takes a league result back and counts it again', async () => {
    const { id, playerIds } = await createTournament(4);
    const [match] = await matches(id);
    const { winnerId } = await play(match._id, 0);

    await post(`/matches/${match._id}/undo`, (await state(match._id)).rules);
    expect((await tournament(id)).standings.every(s => s.played === 0)).toBe(true);

    await play(match._id, 1);
    await checkStandings(id, playerIds);
    expect((await get<Match>(`/matches/${match._id}`)).winnerId).not.toBe(winnerId);
  });

  it('takes a semi-final back until the final has started', async () => {
    const { id } = await createTournament(4);
    await playLeague(id);
    await post(`/tournaments/${id}/advance-knockout`);
    const [semi1, semi2] = (await matches(id)).filter(m => m.leagueRound === null);
    await play(semi1._id, 0);
    await play(semi2._id, 0);

    await post(`/matches/${semi1._id}/reset`);
    expect((await matches(id)).filter(m => m.leagueRound === null)).toHaveLength(2);
    await play(semi1._id, 1);

    const final = (await tournament(id)).knockoutRounds.find(r => r.roundName === 'Final')!.slots[0];
    await post(`/matches/${final.matchId}/start`);
    await http().post(`/matches/${semi1._id}/reset`).set(judge).expect(400);
  });

  it('leaves the league alone once the knockout is seeded from it', async () => {
    const { id } = await createTournament(4);
    await playLeague(id);
    const [league] = await matches(id);
    await post(`/tournaments/${id}/advance-knockout`);

    await http().post(`/matches/${league._id}/reset`).set(judge).expect(400);
    await http().post(`/matches/${league._id}/undo`).set(judge).send((await state(league._id)).rules).expect(400);
  });

  it('continues a tournament restored from a backup', async () => {
    const { id, playerIds } = await createTournament(5);
    const all = await matches(id);
    await play(all[0]._id);
    await post(`/matches/${all[1]._id}/start`);
    await post(`/matches/${all[1]._id}/throw`, throwBody(await state(all[1]._id), ['T20', '20', '5']));
    const backup = await get<object>('/admin/backup/export');

    await http().delete('/admin/backup/nuke').set(admin).expect(200);
    await post('/admin/backup/import', backup);

    expect((await state(all[1]._id)).currentLeg.turns).toHaveLength(1);
    for (const match of all.slice(1)) await play(match._id);
    await checkStandings(id, playerIds);
    await post(`/tournaments/${id}/advance-knockout`);
    await playKnockout(id);
    expect((await tournament(id)).status).toBe('completed');
  });
});
