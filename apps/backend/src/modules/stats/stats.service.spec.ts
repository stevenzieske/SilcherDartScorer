import { StatsService } from './stats.service'

const found = (value: unknown) => ({ exec: jest.fn().mockResolvedValue(value), sort: () => ({ exec: jest.fn().mockResolvedValue(value) }) })

it('does not list matches of a deleted tournament as quick matches', async () => {
    const match = (id: string, isQuickMatch: boolean) =>
        ({ _id: { toString: () => id }, players: ['p1', 'p2'], tournamentId: null, isQuickMatch, endedAt: '', winnerId: 'p1' })
    const service = new StatsService(
        { findById: () => found({ toObject: () => ({}) }) } as never,
        { find: () => found([match('q', true), match('old', false)]) } as never,
        { find: () => found([]) } as never,
        {} as never,
    )
    const { tournamentHistory } = await service.getPlayerStats('p1')
    expect(tournamentHistory.map(h => [h.tournamentName, h.isQuickMatch]))
        .toEqual([['Quick Match', true], ['Deleted tournament', false]])
})
