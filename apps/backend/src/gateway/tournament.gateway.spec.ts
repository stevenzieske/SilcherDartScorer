import type { Server, Socket } from 'socket.io'
import { EVENTS } from '@dart/shared'
import { TournamentGateway } from './tournament.gateway'

const pins = { role: (pin: unknown) => pin === 'ok' ? 'judge' as const : null } as never

describe('TournamentGateway judge claims', () => {
    let gateway: TournamentGateway
    let emit: jest.Mock

    const socket = (id: string) => ({ id, join: jest.fn(), emit: jest.fn(), data: {}, handshake: { headers: {} } }) as unknown as Socket
    const claim = (client: Socket, judgeId: string, matchId = 'm1') =>
        gateway.handleJudgeClaim({ matchId, judgeId, pin: 'ok' }, client)
    const claims = () => emit.mock.calls.filter(c => c[0] === EVENTS.JUDGE_CLAIMS_UPDATED).at(-1)?.[1]

    beforeEach(() => {
        emit = jest.fn()
        gateway = new TournamentGateway({} as never, {} as never, pins, { required: true } as never)
        gateway.server = { to: () => ({ emit }) } as unknown as Server
    })

    // Claims live in module state, so every test frees what it took
    afterEach(() => {
        for (const id of ['a', 'b', 'a2']) gateway.handleDisconnect(socket(id))
    })

    it('refuses a match another judge holds', () => {
        expect(claim(socket('a'), 'judge-a')).toEqual({ ok: true })
        expect(claim(socket('b'), 'judge-b')).toEqual({ ok: false })
        expect(claims()).toEqual({ m1: 'judge-a' })
    })

    it('lets the same judge reclaim from a new socket, which the old one cannot release', () => {
        claim(socket('a'), 'judge-a')
        expect(claim(socket('a2'), 'judge-a')).toEqual({ ok: true })

        gateway.handleDisconnect(socket('a'))
        expect(claim(socket('b'), 'judge-b')).toEqual({ ok: false })
    })

    it('ignores a release from a judge who does not hold the match', () => {
        claim(socket('a'), 'judge-a')
        gateway.handleJudgeRelease({ matchId: 'm1' }, socket('b'))
        expect(claim(socket('b'), 'judge-b')).toEqual({ ok: false })
    })

    it('frees the match on release and on disconnect', () => {
        const a = socket('a')
        claim(a, 'judge-a')
        gateway.handleJudgeRelease({ matchId: 'm1' }, a)
        expect(claim(socket('b'), 'judge-b')).toEqual({ ok: true })

        gateway.handleDisconnect(socket('b'))
        expect(claim(a, 'judge-a')).toEqual({ ok: true })
    })

    it('releases the previous match when a socket claims another', () => {
        const a = socket('a')
        claim(a, 'judge-a', 'm1')
        claim(a, 'judge-a', 'm2')
        expect(claims()).toEqual({ m2: 'judge-a' })
    })
})

describe('TournamentGateway judge names', () => {
    let gateway: TournamentGateway
    let update: jest.Mock
    let emit: jest.Mock
    const client = { id: 'n', join: jest.fn(), emit: jest.fn(), data: {}, handshake: { headers: {} } } as unknown as Socket
    const claim = (judgeName: unknown) =>
        gateway.handleJudgeClaim({ matchId: 'm1', judgeId: 'j', judgeName: judgeName as string, pin: 'ok' }, client)

    beforeEach(() => {
        emit = jest.fn()
        update = jest.fn().mockReturnValue({ exec: () => Promise.resolve({ tournamentId: 't1' }) })
        gateway = new TournamentGateway({ findOneAndUpdate: update } as never, {} as never, pins, { required: true } as never)
        gateway.server = { to: () => ({ emit }) } as unknown as Server
    })
    afterEach(() => gateway.handleDisconnect(client))

    it('stores the name with the match and tells the spectators', async () => {
        claim(`  Kim ${'x'.repeat(50)}`)
        await new Promise(setImmediate)

        const judgeName = `Kim ${'x'.repeat(26)}`
        expect(update).toHaveBeenCalledWith({ _id: 'm1', isQuickMatch: false, status: { $ne: 'completed' } }, { judgeName })
        expect(emit).toHaveBeenCalledWith(EVENTS.MATCH_JUDGE, { matchId: 'm1', judgeName })
    })

    it('ignores a missing, empty or malformed name', () => {
        for (const name of [undefined, '   ', { $gt: '' }]) claim(name)
        gateway.handleJudgeClaim({ matchId: { $ne: 'x' } as never, judgeId: 'j', judgeName: 'Kim', pin: 'ok' }, client)
        expect(update).not.toHaveBeenCalled()
    })

    it.each([
        ['leaves the match screen', () => gateway.handleJudgeRelease({ matchId: 'm1' }, client)],
        ['loses the connection', () => gateway.handleDisconnect(client)],
    ])('removes the name when the judge %s', async (_, leave) => {
        claim('Kim')
        leave()
        await new Promise(setImmediate)

        expect(update).toHaveBeenLastCalledWith({ _id: 'm1', isQuickMatch: false, status: { $ne: 'completed' } }, { judgeName: '' })
        expect(emit).toHaveBeenLastCalledWith(EVENTS.MATCH_JUDGE, { matchId: 'm1', judgeName: '' })
    })

    it('removes a judge the admin throws out and frees the match', async () => {
        const to = jest.fn().mockReturnValue({ emit })
        gateway.server = { to } as unknown as Server
        claim('Kim')

        gateway.handleJudgeRemoved({ matchId: 'm1' })
        await new Promise(setImmediate)

        expect(to).toHaveBeenCalledWith('n')
        expect(emit).toHaveBeenCalledWith(EVENTS.JUDGE_REMOVED, { matchId: 'm1' })
        expect(update).toHaveBeenLastCalledWith(expect.anything(), { judgeName: '' })
        expect(gateway.handleJudgeClaim({ matchId: 'm1', judgeId: 'other', pin: 'ok' }, client)).toEqual({ ok: true })
    })

    it('keeps the name when the same judge claims the match again', async () => {
        claim('Kim')
        claim('Kim')
        await new Promise(setImmediate)

        expect(update).not.toHaveBeenCalledWith(expect.anything(), { judgeName: '' })
    })
})

describe('TournamentGateway without the judge PIN', () => {
    let gateway: TournamentGateway
    let emit: jest.Mock
    let quick: boolean
    const judging = { required: true }
    const client = () => ({ id: 'x', data: {}, handshake: { headers: {} } }) as unknown as Socket
    const dart = { matchId: 'm1', darts: [{ notation: 'T20', score: 60 }], playerId: 'p', remainingBefore: 501 }

    beforeEach(() => {
        emit = jest.fn()
        gateway = new TournamentGateway({ exists: () => Promise.resolve(quick ? { _id: 'm1' } : null) } as never, {} as never, pins, judging as never)
        gateway.server = { to: () => ({ emit }) } as unknown as Server
    })

    it('refuses the claim', () => {
        expect(gateway.handleJudgeClaim({ matchId: 'm1', judgeId: 'j', pin: 'no' }, client())).toEqual({ ok: false, reason: 'pin' })
    })

    it('shows no darts for a tournament match, but does for a quick match', async () => {
        quick = false
        await gateway.handleDartThrown(dart, client())
        expect(emit).not.toHaveBeenCalled()

        quick = true
        await gateway.handleDartThrown(dart, client())
        expect(emit).toHaveBeenCalledWith(EVENTS.DART_IN_PROGRESS, expect.objectContaining({ matchId: 'm1' }))
    })

    it('takes anyone while the admin has switched the PIN off', async () => {
        quick = false
        judging.required = false
        expect(gateway.handleJudgeClaim({ matchId: 'm1', judgeId: 'free' }, client())).toEqual({ ok: true })
        await gateway.handleDartThrown(dart, client())
        expect(emit).toHaveBeenCalledWith(EVENTS.DART_IN_PROGRESS, expect.objectContaining({ matchId: 'm1' }))
        judging.required = true
        gateway.handleDisconnect(client())
    })
})
