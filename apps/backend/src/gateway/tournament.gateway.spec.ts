import type { Server, Socket } from 'socket.io'
import { EVENTS } from '@dart/shared'
import { TournamentGateway } from './tournament.gateway'

describe('TournamentGateway judge claims', () => {
    let gateway: TournamentGateway
    let emit: jest.Mock

    const socket = (id: string) => ({ id, join: jest.fn(), emit: jest.fn() }) as unknown as Socket
    const claim = (client: Socket, judgeId: string, matchId = 'm1') =>
        gateway.handleJudgeClaim({ matchId, judgeId }, client)
    const claims = () => emit.mock.calls.filter(c => c[0] === EVENTS.JUDGE_CLAIMS_UPDATED).at(-1)?.[1]

    beforeEach(() => {
        emit = jest.fn()
        gateway = new TournamentGateway({} as never, {} as never)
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
