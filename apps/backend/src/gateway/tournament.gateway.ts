import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { InjectModel } from "@nestjs/mongoose";
import { ConnectedSocket, MessageBody, OnGatewayDisconnect, OnGatewayInit, SubscribeMessage, WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import { Model } from "mongoose";
import { Server, Socket } from 'socket.io'
import { clientIp, PinService } from "../modules/auth/pin.service";
import { JudgePinSetting } from "../modules/auth/judge-pin.setting";
import { MatchEventsService } from "../modules/match-events/match-events.service";
import { MatchDocument, MatchModel } from "../modules/matches/match.schema";
import type { DartInProgressData, DartThrow } from "@dart/shared";
import { EVENTS, MatchStatus } from "@dart/shared";

const dartBuffer = new Map<string, DartInProgressData>()
const claims = new Map<string, { judgeId: string; socketId: string }>()  // by matchId

@Injectable()
@WebSocketGateway({ cors: true })
export class TournamentGateway implements OnGatewayInit, OnGatewayDisconnect {
    @WebSocketServer()
    server: Server

    constructor(
        @InjectModel(MatchModel.name)
        private readonly matchModel: Model<MatchDocument>,
        private readonly matchEventsService: MatchEventsService,
        private readonly pins: PinService,
        private readonly judgePin: JudgePinSetting,
    ) { }

    /** One after the other, so leaving and coming back are stored in that order */
    private nameWrites: Promise<void> = Promise.resolve()

    /** Quick matches score without a PIN; remembered, so their darts stay in order. */
    private readonly quickMatches = new Set<string>()

    afterInit(server: Server) {
        this.server = server
    }

    handleDisconnect(client: Socket) {
        const released = this.releaseClaims(client.id)
        released.forEach(matchId => this.setJudgeName(matchId, ''))
        if (released.length) this.broadcastClaims()
    }

    @SubscribeMessage(EVENTS.SUBSCRIBE_TOURNAMENT)
    subscribeTournament(@MessageBody() tournamentId: string, @ConnectedSocket() client: Socket) {
        client.join(`tournament:${tournamentId}`)
    }

    @SubscribeMessage(EVENTS.SUBSCRIBE_MATCH)
    subscribeMatch(@MessageBody() matchId: string, @ConnectedSocket() client: Socket) {
        client.join(`match:${matchId}`)
        const buffered = dartBuffer.get(matchId)
        if (buffered) client.emit(EVENTS.DART_IN_PROGRESS, buffered)
    }

    @SubscribeMessage(EVENTS.SUBSCRIBE_BOARD)
    subscribeBoard(@MessageBody() board: number, @ConnectedSocket() client: Socket) {
        client.join(`board:${board}`)
    }

    @SubscribeMessage(EVENTS.SUBSCRIBE_JUDGES)
    subscribeJudges(@ConnectedSocket() client: Socket) {
        client.join('judges:lobby')
        client.emit(EVENTS.JUDGE_CLAIMS_UPDATED, this.claimedBy())
    }

    @SubscribeMessage(EVENTS.JUDGE_CLAIM_MATCH)
    handleJudgeClaim(
        @MessageBody() data: { matchId: string; judgeId: string; judgeName?: string; pin?: string },
        @ConnectedSocket() client: Socket,
    ): { ok: boolean; reason?: 'pin' | 'locked' } {
        if (this.judgePin.required) {
            // Only tournament matches are claimed. The role stays with the connection, for its darts
            try {
                client.data.role = this.pins.role(data.pin, clientIp(client.handshake.headers, client.handshake.address))
            } catch {
                return { ok: false, reason: 'locked' }
            }
            if (!client.data.role) return { ok: false, reason: 'pin' }
        }

        const holder = claims.get(data.matchId)
        if (holder && holder.judgeId !== data.judgeId) return { ok: false }

        // A socket holds one match; the same judge on a new socket takes the claim with them
        for (const left of this.releaseClaims(client.id)) {
            if (left !== data.matchId) this.setJudgeName(left, '')
        }
        claims.set(data.matchId, { judgeId: data.judgeId, socketId: client.id })
        this.broadcastClaims()
        const name = typeof data.judgeName === 'string' ? data.judgeName.trim().slice(0, 30) : ''
        if (name) this.setJudgeName(data.matchId, name)
        return { ok: true }
    }

    private setJudgeName(matchId: string, judgeName: string) {
        this.nameWrites = this.nameWrites.then(() => this.saveJudgeName(matchId, judgeName))
    }

    /** Only running matches change: a finished one keeps who judged it */
    private async saveJudgeName(matchId: string, judgeName: string) {
        // A matchId that is an object would reach the database as a query operator
        if (typeof matchId !== 'string') return
        try {
            const match = await this.matchModel.findOneAndUpdate({ _id: matchId, isQuickMatch: false, status: { $ne: MatchStatus.Completed } }, { judgeName }).exec()
            if (!match) return
            const payload = { matchId, judgeName }
            this.server.to(`match:${matchId}`).emit(EVENTS.MATCH_JUDGE, payload)
            if (match.tournamentId) this.server.to(`tournament:${match.tournamentId}`).emit(EVENTS.MATCH_JUDGE, payload)
        } catch (e) {
            console.error(`Could not save the judge of match ${matchId}`, e)
        }
    }

    @SubscribeMessage(EVENTS.JUDGE_RELEASE_MATCH)
    handleJudgeRelease(
        @MessageBody() data: { matchId: string },
        @ConnectedSocket() client: Socket,
    ) {
        if (claims.get(data.matchId)?.socketId !== client.id) return
        claims.delete(data.matchId)
        this.setJudgeName(data.matchId, '')
        this.broadcastClaims()
    }

    /** The admin threw the judge out: the match is free, and their screen leaves it */
    @OnEvent('match.judge.removed')
    handleJudgeRemoved({ matchId }: { matchId: string }) {
        const claim = claims.get(matchId)
        claims.delete(matchId)
        this.setJudgeName(matchId, '')
        if (claim) this.server.to(claim.socketId).emit(EVENTS.JUDGE_REMOVED, { matchId })
        this.broadcastClaims()
    }

    private releaseClaims(socketId: string): string[] {
        const released: string[] = []
        for (const [matchId, claim] of claims) {
            if (claim.socketId === socketId && claims.delete(matchId)) released.push(matchId)
        }
        return released
    }

    /** matchId → judgeId, as the clients see it */
    private claimedBy() {
        return Object.fromEntries([...claims].map(([matchId, claim]) => [matchId, claim.judgeId]))
    }

    private broadcastClaims() {
        this.server.to('judges:lobby').emit(EVENTS.JUDGE_CLAIMS_UPDATED, this.claimedBy())
    }

    @SubscribeMessage(EVENTS.DART_THROWN)
    handleDartThrown(
        @MessageBody() data: { matchId: string; darts: DartThrow[]; playerId: string; remainingBefore: number },
        @ConnectedSocket() client: Socket,
    ): void | Promise<void> {
        const { matchId } = data
        if (typeof matchId !== 'string') return
        if (!this.judgePin.required || client.data.role || this.quickMatches.has(matchId)) return this.showDarts(data)
        return this.matchModel.exists({ _id: matchId, isQuickMatch: true }).then(quick => {
            if (!quick) return
            this.quickMatches.add(matchId)
            this.showDarts(data)
        }, () => {})
    }

    private showDarts(data: { matchId: string; darts: DartThrow[]; playerId: string; remainingBefore: number }) {
        const { matchId, darts, playerId, remainingBefore } = data

        if (!darts || darts.length === 0) {
            dartBuffer.delete(matchId)
            const empty: DartInProgressData = {
                matchId, playerId, legNumber: 0,
                dartIndex: -1,
                dart: { notation: '', score: 0 },
                dartsThrown: [],
                remainingBefore,
                runningScore: 0,
                runningRemaining: remainingBefore,
            }
            this.server.to(`match:${matchId}`).emit(EVENTS.DART_IN_PROGRESS, empty)
            return
        }

        const runningScore = darts.reduce((sum, d) => sum + d.score, 0)
        const payload: DartInProgressData = {
            matchId,
            playerId,
            legNumber: 0,
            dartIndex: darts.length - 1,
            dart: darts[darts.length - 1],
            dartsThrown: darts,
            remainingBefore,
            runningScore,
            runningRemaining: remainingBefore - runningScore,
        }

        dartBuffer.set(matchId, payload)
        this.server.to(`match:${matchId}`).emit(EVENTS.DART_IN_PROGRESS, payload)
    }

    broadcastToMatch(matchId: string, event: string, data: unknown) {
        this.server.to(`match:${matchId}`).emit(event, data)
    }

    broadcastToTournament(tournamentId: string, event: string, data: unknown) {
        this.server.to(`tournament:${tournamentId}`).emit(event, data)
    }

    broadcastToBoard(board: number, event: string, data: unknown) {
        this.server.to(`board:${board}`).emit(event, data)
    }

    @OnEvent('match.state.updated')
    handleMatchStateUpdated({ matchId, state }: { matchId: string; state: { status: string; winnerId?: string } }) {
        dartBuffer.delete(matchId)
        this.server.to(`match:${matchId}`).emit(EVENTS.MATCH_STATE, state)
        if (state.status === 'match_complete') {
            this.server.to('judges:lobby').emit(EVENTS.MATCH_ENDED, { matchId, winnerId: state.winnerId ?? null })
        }
    }

    @OnEvent('match.started')
    handleMatchStarted({ matchId, tournamentId }: { matchId: string; tournamentId: string | null }) {
        const payload = { matchId, tournamentId }
        if (tournamentId) {
            this.server.to(`tournament:${tournamentId}`).emit(EVENTS.MATCH_STARTED, payload)
        }
        this.server.to('judges:lobby').emit(EVENTS.MATCH_STARTED, payload)
    }

    @OnEvent('match.reset')
    handleMatchReset({ matchId, tournamentId }: { matchId: string; tournamentId: string | null }) {
        dartBuffer.delete(matchId)
        const payload = { matchId, tournamentId }
        this.server.to(`match:${matchId}`).emit(EVENTS.MATCH_RESET, payload)
        if (tournamentId) {
            this.server.to(`tournament:${tournamentId}`).emit(EVENTS.MATCH_RESET, payload)
        }
        this.server.to('judges:lobby').emit(EVENTS.MATCH_RESET, payload)
    }

    @OnEvent('match.darts.restored')
    handleDartsRestored({ matchId, playerId, darts, remainingBefore, legNumber }: {
        matchId: string; playerId: string; darts: DartThrow[]
        remainingBefore: number; legNumber: number
    }) {
        let running = 0
        for (let i = 0; i < darts.length; i++) {
            const dart = darts[i]
            running += dart.score
            const payload: DartInProgressData = {
                matchId, playerId, legNumber,
                dartIndex: i,
                dart,
                dartsThrown: darts.slice(0, i + 1),
                remainingBefore,
                runningScore: running,
                runningRemaining: remainingBefore - running,
            }
            dartBuffer.set(matchId, payload)
            this.server.to(`match:${matchId}`).emit(EVENTS.DART_IN_PROGRESS, payload)
        }
    }

    @OnEvent('tournament.standings.updated')
    handleStandingsUpdated({ tournamentId, standings }: { tournamentId: string; standings: unknown[] }) {
        this.server.to(`tournament:${tournamentId}`).emit(EVENTS.LEAGUE_STANDINGS, standings)
    }

    @OnEvent('tournament.phase.changed')
    handlePhaseChanged({ tournamentId, bracket }: { tournamentId: string; bracket: unknown[] }) {
        this.server.to(`tournament:${tournamentId}`).emit(EVENTS.PHASE_CHANGED, { phase: 'knockout', knockoutRounds: bracket })
    }

    @OnEvent('tournament.knockout.updated')
    handleKnockoutUpdated({ tournamentId, knockoutRounds }: { tournamentId: string; knockoutRounds: unknown[] }) {
        this.server.to(`tournament:${tournamentId}`).emit(EVENTS.KNOCKOUT_BRACKET, knockoutRounds)
    }

    @OnEvent('tournament.updated')
    handleTournamentUpdated({ tournamentId, status }: { tournamentId: string; status: string }) {
        this.server.to(`tournament:${tournamentId}`).emit(EVENTS.TOURNAMENT_UPDATED, { tournamentId, status })
    }

    clearDartBuffer(matchId: string) {
        dartBuffer.delete(matchId)
    }
}
