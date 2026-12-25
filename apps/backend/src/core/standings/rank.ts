import type { LeagueStanding } from '@dart/shared'

export interface Result { winner: string; loser: string }

const byTable = (a: LeagueStanding, b: LeagueStanding) =>
    b.points - a.points || b.legDifference - a.legDifference || b.legsWon - a.legsWon

/** Wins in the direct matches of a tied group, or nothing if not every pair of it has played. */
function directWins(tied: LeagueStanding[], results: Result[]): Map<string, number> {
    const ids = new Set(tied.map(s => s.playerId))
    const among = results.filter(r => ids.has(r.winner) && ids.has(r.loser))
    const pairs = new Set(among.map(r => [r.winner, r.loser].sort().join()))
    const wins = new Map<string, number>()
    if (pairs.size === (tied.length * (tied.length - 1)) / 2) {
        for (const r of among) wins.set(r.winner, (wins.get(r.winner) ?? 0) + 1)
    }
    return wins
}

/** Points, leg difference, legs won, direct matches, 3-dart average, then the order given. */
export function rankStandings(standings: LeagueStanding[], results: Result[]): LeagueStanding[] {
    const table = [...standings].sort(byTable)
    const ranked: LeagueStanding[] = []
    for (let i = 0; i < table.length;) {
        const tied = table.filter(s => byTable(table[i], s) === 0)
        const wins = directWins(tied, results)
        ranked.push(...[...tied].sort((a, b) =>
            (wins.get(b.playerId) ?? 0) - (wins.get(a.playerId) ?? 0) || b.average - a.average))
        i += tied.length
    }
    return ranked
}
