import { Test } from '@nestjs/testing'
import { getModelToken } from '@nestjs/mongoose'
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { MatchesService } from './matches.service'
import { MatchModel } from './match.schema'
import { TournamentModel } from '../tournaments/tournament.schema'
import { MatchEventsService } from '../match-events/match-events.service'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { MatchEventType, MatchStatus } from '@dart/shared'
import type { MatchEvent, MatchRules, TurnData } from '@dart/shared'

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeEventDoc(partial: Partial<MatchEvent> & { sequence: number; type: MatchEventType }) {
    const obj: MatchEvent = {
        _id: `evt-${partial.sequence}`,
        matchId: 'match1',
        legNumber: 1,
        actorId: 'system',
        data: null,
        timestamp: new Date().toISOString(),
        ...partial,
    }
    return { ...obj, toObject: jest.fn().mockReturnValue(obj) }
}

function makeMockMatch(overrides: Record<string, unknown> = {}) {
    const legsWon: number[] = [...((overrides.legsWon as number[]) ?? [0, 0])]
    const setsWon: number[] = [...((overrides.setsWon as number[]) ?? [0, 0])]
    const base = {
        _id: { toString: () => 'match1' },
        tournamentId: 'tour1',
        status: MatchStatus.Active,
        players: ['p1', 'p2'],
        legsWon,
        setsWon,
        currentLegNumber: 1,
        winnerId: null,
        leagueRound: 1,
        roundNumber: null,
        slotIndex: null,
        board: 1,
        judgeId: null,
        startedAt: null,
        endedAt: null,
        startingPlayerIndex: 0,
        isQuickMatch: false,
        ruleStartingScore: null,
        ruleDoubleIn: null,
        ruleDoubleOut: null,
        ruleLegsToWin: null,
        ruleSetsToWin: null,
        ...overrides,
        markModified: jest.fn(),
    }
    const mock = {
        ...base,
        save: jest.fn(),
        toObject: jest.fn().mockReturnValue({ ...base, _id: 'match1' }),
    }
    mock.save.mockResolvedValue(mock)
    return mock
}

const DEFAULT_RULES: MatchRules = {
    startingScore: 501,
    legsToWin: 2,
    doubleIn: false,
    doubleOut: true,
    setsToWin: 0,
}

// ── Setup ────────────────────────────────────────────────────────────────────

describe('MatchesService', () => {
    let service: MatchesService
    let mockFindById: jest.Mock
    let mockMatchEventsService: {
        findAllForMatch: jest.Mock
        append: jest.Mock
        deleteLastThrow: jest.Mock
    }
    let mockEventEmitter: { emit: jest.Mock }
    let tournamentModel: { findById: jest.Mock }
    let matchModel: object

    beforeEach(async () => {
        mockFindById = jest.fn()
        mockMatchEventsService = {
            findAllForMatch: jest.fn(),
            append: jest.fn().mockResolvedValue({}),
            deleteLastThrow: jest.fn(),
        }
        mockEventEmitter = { emit: jest.fn() }

        const MockMatchModel = jest.fn().mockImplementation((data) => ({ ...data, save: jest.fn().mockResolvedValue(data) }))
        Object.assign(MockMatchModel, {
            findById: mockFindById,
            find: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([]) }),
            exists: jest.fn().mockResolvedValue(null),
        })

        const MockTournamentModel = jest.fn()
        Object.assign(MockTournamentModel, {
            findById: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
        })

        const module = await Test.createTestingModule({
            providers: [
                MatchesService,
                { provide: getModelToken(MatchModel.name), useValue: MockMatchModel },
                { provide: getModelToken(TournamentModel.name), useValue: MockTournamentModel },
                { provide: MatchEventsService, useValue: mockMatchEventsService },
                { provide: EventEmitter2, useValue: mockEventEmitter },
            ],
        }).compile()

        service = module.get(MatchesService)
        tournamentModel = module.get(getModelToken(TournamentModel.name))
        matchModel = module.get(getModelToken(MatchModel.name))
    })

    // ── findOne ───────────────────────────────────────────────────────────────

    describe('findOne', () => {
        it('returns the match when found', async () => {
            const match = makeMockMatch()
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
            expect(await service.findOne('match1')).toBe(match)
        })

        it('throws NotFoundException when match does not exist', async () => {
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) })
            await expect(service.findOne('missing')).rejects.toThrow(NotFoundException)
        })
    })

    // ── submitThrow ───────────────────────────────────────────────────────────

    describe('submitThrow', () => {
        function setupMatch(matchOverrides = {}, events: ReturnType<typeof makeEventDoc>[] = []) {
            const match = makeMockMatch(matchOverrides)
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
            // Provide a MatchStarted event so rebuildMatchState has a valid starting state
            const defaultEvents = [
                makeEventDoc({ sequence: 1, type: MatchEventType.MatchStarted }),
                ...events,
            ]
            mockMatchEventsService.findAllForMatch.mockResolvedValue(defaultEvents)
            return match
        }

        const submit = (darts: string[], expectedTurn: number) =>
            service.submitThrow('match1', 'judge1', darts,
                DEFAULT_RULES.startingScore, DEFAULT_RULES.legsToWin, DEFAULT_RULES.doubleIn, DEFAULT_RULES.doubleOut, 0, expectedTurn)

        /** An event log that keeps what is appended, like the database does. */
        function liveLog(matchOverrides = {}) {
            setupMatch(matchOverrides)
            const log = [makeEventDoc({ sequence: 1, type: MatchEventType.MatchStarted })]
            mockMatchEventsService.findAllForMatch.mockImplementation(async () => [...log])
            mockMatchEventsService.append.mockImplementation(async (_m, legNumber, type, actorId, data) => {
                log.push(makeEventDoc({ sequence: log.length + 1, legNumber, type, actorId, data }))
                return {}
            })
            return log
        }

        it('counts a re-sent turn once', async () => {
            const log = liveLog()
            await submit(['20', '20', '20'], 0)
            await expect(submit(['20', '20', '20'], 0)).rejects.toThrow(ConflictException)
            expect(log).toHaveLength(2)
        })

        it('counts a turn once when both requests run at the same time', async () => {
            const log = liveLog()
            const results = await Promise.allSettled([submit(['20'], 0), submit(['20'], 0)])
            expect(results.map(r => r.status)).toEqual(['fulfilled', 'rejected'])
            expect(log).toHaveLength(2)
        })

        it('answers a re-sent match-winning turn with a conflict', async () => {
            const log = liveLog()
            log.push(makeEventDoc({
                sequence: 2, type: MatchEventType.Throw, data: {
                    playerId: 'p1', legNumber: 1, darts: [], turnScore: 461,
                    remainingBefore: 501, remainingAfter: 40, isBust: false, isCheckout: false,
                },
            }))
            setupMatch({ status: MatchStatus.Completed })
            mockMatchEventsService.findAllForMatch.mockImplementation(async () => [...log])
            await expect(submit(['D20'], 0)).rejects.toThrow(ConflictException)
        })

        it('appends a Throw event for a normal turn', async () => {
            setupMatch()
            await service.submitThrow('match1', 'judge1', ['T20', 'T19', 'T18'],
                DEFAULT_RULES.startingScore, DEFAULT_RULES.legsToWin, DEFAULT_RULES.doubleIn, DEFAULT_RULES.doubleOut, 0, 0)
            expect(mockMatchEventsService.append).toHaveBeenCalledWith(
                'match1', 1, MatchEventType.Throw, 'judge1', expect.any(Object)
            )
        })

        it('appends a Bust event when the score exceeds remaining', async () => {
            // Set up state: player 0 has 5 remaining (501 - 496 scored)
            const priorThrow: TurnData = {
                playerId: 'p1', legNumber: 1, darts: [],
                turnScore: 496, remainingBefore: 501, remainingAfter: 5,
                isBust: false, isCheckout: false,
            }
            setupMatch({}, [
                makeEventDoc({ sequence: 2, type: MatchEventType.Throw, data: priorThrow }),
                // Player 1 throws, switches back to player 0
                makeEventDoc({
                    sequence: 3, type: MatchEventType.Throw, data: {
                        playerId: 'p2', legNumber: 1, darts: [],
                        turnScore: 100, remainingBefore: 501, remainingAfter: 401,
                        isBust: false, isCheckout: false,
                    }
                }),
            ])
            // Player 0 has 5 remaining, throws T20 (60) — busts
            await service.submitThrow('match1', 'judge1', ['T20'],
                DEFAULT_RULES.startingScore, DEFAULT_RULES.legsToWin, DEFAULT_RULES.doubleIn, DEFAULT_RULES.doubleOut, 0, 2)
            expect(mockMatchEventsService.append).toHaveBeenCalledWith(
                'match1', 1, MatchEventType.Bust, 'judge1', expect.any(Object)
            )
        })

        it('appends Checkout + LegEnded and increments legsWon on checkout', async () => {
            // Player 0 has 40 remaining → D20 checks out
            const priorThrow: TurnData = {
                playerId: 'p1', legNumber: 1, darts: [],
                turnScore: 461, remainingBefore: 501, remainingAfter: 40,
                isBust: false, isCheckout: false,
            }
            const match = setupMatch({}, [
                makeEventDoc({ sequence: 2, type: MatchEventType.Throw, data: priorThrow }),
                makeEventDoc({
                    sequence: 3, type: MatchEventType.Throw, data: {
                        playerId: 'p2', legNumber: 1, darts: [],
                        turnScore: 100, remainingBefore: 501, remainingAfter: 401,
                        isBust: false, isCheckout: false,
                    }
                }),
            ])

            await service.submitThrow('match1', 'judge1', ['D20'],
                DEFAULT_RULES.startingScore, DEFAULT_RULES.legsToWin, DEFAULT_RULES.doubleIn, DEFAULT_RULES.doubleOut, 0, 2)

            expect(mockMatchEventsService.append).toHaveBeenCalledWith(
                'match1', 1, MatchEventType.Checkout, 'judge1', expect.any(Object)
            )
            expect(mockMatchEventsService.append).toHaveBeenCalledWith(
                'match1', 1, MatchEventType.LegEnded, 'system', { winnerId: 'p1' }
            )
            expect(match.legsWon[0]).toBe(1)
            expect(match.save).toHaveBeenCalled()
        })

        it('appends MatchEnded and sets winnerId when legsToWin is reached', async () => {
            // p2 already won leg 1. In leg 2, p2 (index 1) starts first (alternates from leg 1).
            // p2 throws to leave 40 remaining, p1 throws, then p2 checkouts with D20 → match over.
            const baseEvents = [
                makeEventDoc({ sequence: 1, type: MatchEventType.MatchStarted }),
                makeEventDoc({ sequence: 2, type: MatchEventType.LegEnded, data: { winnerId: 'p2' } }),
                makeEventDoc({ sequence: 3, type: MatchEventType.LegStarted }),
                // Leg 2: p2 (index 1) starts — throws to leave 40 remaining
                makeEventDoc({
                    sequence: 4, type: MatchEventType.Throw, data: {
                        playerId: 'p2', legNumber: 2, darts: [],
                        turnScore: 461, remainingBefore: 501, remainingAfter: 40,
                        isBust: false, isCheckout: false,
                    }
                }),
                // p1 (index 0) throws — switches back to p2
                makeEventDoc({
                    sequence: 5, type: MatchEventType.Throw, data: {
                        playerId: 'p1', legNumber: 2, darts: [],
                        turnScore: 100, remainingBefore: 501, remainingAfter: 401,
                        isBust: false, isCheckout: false,
                    }
                }),
            ]

            // After the Checkout event is appended, the second findAllForMatch call
            // (for postLegState) must include it plus the LegEnded event so the
            // rebuilt state reflects legsWon[1] = 2 and triggers match completion.
            const checkoutTurn: TurnData = {
                playerId: 'p2', legNumber: 2,
                darts: [{ notation: 'D20', score: 40 }],
                turnScore: 40, remainingBefore: 40, remainingAfter: 0,
                isBust: false, isCheckout: true,
            }
            const eventsWithCheckout = [
                ...baseEvents,
                makeEventDoc({ sequence: 6, type: MatchEventType.Checkout, data: checkoutTurn }),
                makeEventDoc({ sequence: 7, type: MatchEventType.LegEnded, data: { winnerId: 'p2' } }),
            ]

            const match = makeMockMatch({ legsWon: [0, 1] })
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
            mockMatchEventsService.findAllForMatch
                .mockResolvedValueOnce(baseEvents)        // initial state rebuild
                .mockResolvedValue(eventsWithCheckout)    // postLegState + final broadcast

            await service.submitThrow('match1', 'judge1', ['D20'],
                DEFAULT_RULES.startingScore, DEFAULT_RULES.legsToWin, DEFAULT_RULES.doubleIn, DEFAULT_RULES.doubleOut, 0, 2)

            expect(mockMatchEventsService.append).toHaveBeenCalledWith(
                'match1', expect.any(Number), MatchEventType.MatchEnded, 'system', { winnerId: 'p2' }
            )
            expect(match.winnerId).toBe('p2')
            expect(match.status).toBe(MatchStatus.Completed)
        })

        it('throws BadRequestException if match is not active', async () => {
            setupMatch({ status: MatchStatus.Paused })
            await expect(
                service.submitThrow('match1', 'judge1', ['T20'],
                    DEFAULT_RULES.startingScore, DEFAULT_RULES.legsToWin, DEFAULT_RULES.doubleIn, DEFAULT_RULES.doubleOut, 0, 0)
            ).rejects.toThrow(BadRequestException)
        })
    })

    // ── undo ─────────────────────────────────────────────────────────────────

    describe('undo', () => {
        it('throws BadRequestException if nothing to undo', async () => {
            const match = makeMockMatch()
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
            mockMatchEventsService.deleteLastThrow.mockResolvedValue(null)
            mockMatchEventsService.findAllForMatch.mockResolvedValue([])
            await expect(service.undo('match1', DEFAULT_RULES)).rejects.toThrow(BadRequestException)
        })

        it('returns undoneNotations after successful undo', async () => {
            const match = makeMockMatch()
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
            const deletedTurn: TurnData = {
                playerId: 'p1', legNumber: 1,
                darts: [{ notation: 'T20', score: 60 }],
                turnScore: 60, remainingBefore: 501, remainingAfter: 441,
                isBust: false, isCheckout: false,
            }
            mockMatchEventsService.deleteLastThrow.mockResolvedValue({ _id: 'evt1', data: deletedTurn })
            mockMatchEventsService.findAllForMatch.mockResolvedValue([])
            const result = await service.undo('match1', DEFAULT_RULES)
            expect(result.undoneNotations).toEqual(['T20'])
        })
    })

    // ── pause / resume ────────────────────────────────────────────────────────

    describe('pause', () => {
        it('sets status to Paused', async () => {
            const match = makeMockMatch()
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
            await service.pause('match1')
            expect(match.status).toBe(MatchStatus.Paused)
        })

        it('throws if match is not active', async () => {
            const match = makeMockMatch({ status: MatchStatus.Paused })
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
            await expect(service.pause('match1')).rejects.toThrow(BadRequestException)
        })
    })

    describe('resume', () => {
        it('sets status back to Active', async () => {
            const match = makeMockMatch({ status: MatchStatus.Paused })
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
            await service.resume('match1')
            expect(match.status).toBe(MatchStatus.Active)
        })

        it('throws if match is not paused', async () => {
            const match = makeMockMatch({ status: MatchStatus.Active })
            mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
            await expect(service.resume('match1')).rejects.toThrow(BadRequestException)
        })
    })

    // ── knockout reset / undo ─────────────────────────────────────────────────

    describe('knockout results', () => {
        const slot = (matchId: string, winnerId: string | null, playsFor: number | null = null) =>
            ({ slotIndex: 1, matchId, player1: 'p1', player2: 'p2', winnerId, loserId: winnerId && 'p2', isBye: false, playsFor })

        function setup(finalStatus: MatchStatus) {
            const semi = makeMockMatch({ status: MatchStatus.Completed, winnerId: 'p1', leagueRound: null, roundNumber: 1, slotIndex: 1 })
            const final = makeMockMatch({ status: finalStatus })
            mockFindById.mockImplementation((id: string) => ({ exec: jest.fn().mockResolvedValue(id === 'final' ? final : semi) }))
            const tournament = {
                status: 'active', phase: 'knockout', rules: { knockoutSize: 4 }, placements: {},
                knockoutRounds: [
                    { roundNumber: 1, roundName: 'Semi-Finals', bracketSide: 'winners', slots: [slot('match1', 'p1')] },
                    { roundNumber: 2, roundName: 'Final', bracketSide: 'winners', slots: [slot('final', null, 1)] },
                ],
                markModified: jest.fn(),
                save: jest.fn(),
            }
            tournamentModel.findById.mockReturnValue({ exec: jest.fn().mockResolvedValue(tournament) })
            mockMatchEventsService.findAllForMatch.mockResolvedValue([])
            Object.assign(mockMatchEventsService, { deleteAllForMatch: jest.fn() })
            Object.assign(matchModel, { findByIdAndDelete: jest.fn().mockReturnValue({ exec: jest.fn() }) })
            return { tournament, semi }
        }

        it('reset removes the winner from the bracket', async () => {
            const { tournament } = setup(MatchStatus.Pending)
            await service.reset('match1')
            expect(tournament.knockoutRounds[0].slots[0].winnerId).toBeNull()
            expect(tournament.knockoutRounds[1].slots[0].matchId).toBeNull()
        })

        it.each(['reset', 'undo'] as const)('%s is refused once a follow-up match has started', async (action) => {
            setup(MatchStatus.Completed)
            const run = action === 'reset' ? service.reset('match1') : service.undo('match1', DEFAULT_RULES)
            await expect(run).rejects.toThrow(BadRequestException)
            expect(mockMatchEventsService.deleteLastThrow).not.toHaveBeenCalled()
            expect((mockMatchEventsService as unknown as { deleteAllForMatch: jest.Mock }).deleteAllForMatch).not.toHaveBeenCalled()
        })
    })

    it('starting a match twice at once records one start', async () => {
        // Like the database: every read is a new document, a save changes what later reads see
        let stored = MatchStatus.Pending
        mockFindById.mockImplementation(() => {
            const match = makeMockMatch({ status: stored })
            match.save.mockImplementation(async function (this: { status: MatchStatus }) { stored = this.status })
            return { exec: jest.fn().mockResolvedValue(match) }
        })
        const results = await Promise.allSettled([service.start('match1'), service.start('match1')])
        expect(results.map(r => r.status)).toEqual(['fulfilled', 'rejected'])
        expect(mockMatchEventsService.append).toHaveBeenCalledTimes(1)
    })

    it('undo of a leg-winning turn goes back to that leg', async () => {
        const match = makeMockMatch({ currentLegNumber: 2 })
        mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
        mockMatchEventsService.deleteLastThrow.mockResolvedValue({ data: null })
        mockMatchEventsService.findAllForMatch.mockResolvedValue([])
        await service.undo('match1', DEFAULT_RULES)
        expect(match.currentLegNumber).toBe(1)
    })

    it('a reset forgets who judged', async () => {
        const match = makeMockMatch({ status: MatchStatus.Active, judgeName: 'Kim' })
        mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
        mockMatchEventsService.findAllForMatch.mockResolvedValue([])
        Object.assign(mockMatchEventsService, { deleteAllForMatch: jest.fn() })
        await service.reset('match1')
        expect((match as { judgeName?: string | null }).judgeName).toBeNull()
    })

    it('puts a started tournament match on the lowest free board', async () => {
        const match = makeMockMatch({ status: MatchStatus.Pending, tournamentId: 't1' })
        mockFindById.mockReturnValue({ exec: jest.fn().mockResolvedValue(match) })
        tournamentModel.findById.mockReturnValue({ exec: jest.fn().mockResolvedValue({ rules: { boardCount: 3 } }) })
        const taken = jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([{ board: 1 }, { board: 3 }]) })
        Object.assign(matchModel, { find: taken })

        await service.start('match1')

        expect((match as { board?: number | null }).board).toBe(2)
        expect(taken).toHaveBeenCalledWith({ tournamentId: 't1', status: { $in: [MatchStatus.Active, MatchStatus.Paused] } })
    })
})
