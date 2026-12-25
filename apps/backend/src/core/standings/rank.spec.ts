import type { LeagueStanding } from '@dart/shared'
import { rankStandings } from './rank'

const row = (playerId: string, over: Partial<LeagueStanding> = {}): LeagueStanding => ({
    playerId, played: 2, won: 1, lost: 1, points: 2, legsWon: 2, legsLost: 2, legDifference: 0, average: 50, ...over,
})
const order = (rows: LeagueStanding[], results: [string, string][] = []) =>
    rankStandings(rows, results.map(([winner, loser]) => ({ winner, loser }))).map(s => s.playerId)

describe('rankStandings', () => {
    it('ranks by points, then leg difference, then legs won', () => {
        expect(order([
            row('c', { legsWon: 2 }), row('d', { points: 0 }), row('a', { points: 4 }),
            row('b', { legDifference: 1 }), row('e', { legsWon: 3 }),
        ])).toEqual(['a', 'b', 'e', 'c', 'd'])
    })

    it('puts the winner of the direct match first', () => {
        expect(order([row('a', { average: 90 }), row('b')], [['b', 'a']])).toEqual(['b', 'a'])
    })

    it('counts the matches among three tied players', () => {
        expect(order([row('a'), row('b'), row('c')], [['c', 'a'], ['c', 'b'], ['b', 'a']])).toEqual(['c', 'b', 'a'])
    })

    it('uses the average when the direct matches do not decide', () => {
        const circle: [string, string][] = [['a', 'b'], ['b', 'c'], ['c', 'a']]
        expect(order([row('a', { average: 40 }), row('b', { average: 60 }), row('c')], circle)).toEqual(['b', 'c', 'a'])
    })

    it('ignores direct matches unless all tied players have met', () => {
        expect(order([row('a', { average: 40 }), row('b', { average: 60 }), row('c')], [['a', 'b']])).toEqual(['b', 'c', 'a'])
    })

    it('keeps the draw order when nothing separates two players', () => {
        expect(order([row('a'), row('b')])).toEqual(['a', 'b'])
    })
})
