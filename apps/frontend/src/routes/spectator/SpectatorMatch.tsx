import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import http from '../../api/client'
import { socket } from '../../socket/socket.client'
import { usePlayers } from '../../hooks/usePlayers'
import { EVENTS, buildCheckoutDisplay } from '@dart/shared'
import type { Match, MatchState, DartInProgressData } from '@dart/shared'
import PageHeader from '../../components/ui/PageHeader'
import { CheckoutBar, DartSlots, ScorePanel } from '../../components/ui/MatchBoard'
import Loading from '../../components/ui/Loading'
import { useOnReconnect } from '../../socket/useOnReconnect'

export default function SpectatorMatch() {
    const { id, matchId } = useParams<{ id: string; matchId: string }>()
    const navigate = useNavigate()
    const [match, setMatch] = useState<Match | null>(null)
    const [matchState, setMatchState] = useState<MatchState | null>(null)
    const [inProgress, setInProgress] = useState<DartInProgressData | null>(null)
    const { players, getName } = usePlayers()
    const alreadyCompleteOnLoad = useRef(false)
    // Prevents a slow HTTP response from overwriting a fresher state already delivered via socket
    const socketStateReceived = useRef(false)

    useEffect(() => {
        if (matchState?.status === 'match_complete' && id && !alreadyCompleteOnLoad.current) {
            const t = setTimeout(() => navigate(`/spectator/tournaments/${id}`), 3000)
            return () => clearTimeout(t)
        }
    }, [matchState?.status, id])

    useEffect(() => {
        http.get<Match>(`/matches/${matchId}`).then(r => setMatch(r.data))
    }, [matchId])

    useEffect(() => {
        socketStateReceived.current = false
        if (!socket.connected) socket.connect()

        http.get<MatchState>(`/matches/${matchId}/state`)
            .then(r => {
                if (socketStateReceived.current) return
                if (r.data.status === 'match_complete') alreadyCompleteOnLoad.current = true
                setMatchState(r.data)
            })
            .catch(() => {})

        socket.emit(EVENTS.SUBSCRIBE_MATCH, matchId!)
        if (id) socket.emit(EVENTS.SUBSCRIBE_TOURNAMENT, id)

        // Rooms joined by earlier screens stay joined, so other matches report here too
        const handleMatchState = (state: MatchState) => {
            if (state.matchId !== matchId) return
            socketStateReceived.current = true
            setMatchState(state)
            setInProgress(null)
        }
        const handleInProgress = (data: DartInProgressData) => { if (data.matchId === matchId) setInProgress(data) }

        socket.on(EVENTS.MATCH_STATE, handleMatchState)
        socket.on(EVENTS.DART_IN_PROGRESS, handleInProgress)

        return () => {
            socket.off(EVENTS.MATCH_STATE, handleMatchState)
            socket.off(EVENTS.DART_IN_PROGRESS, handleInProgress)
        }
    }, [matchId])

    useOnReconnect(() => {
        setInProgress(null)
        socket.emit(EVENTS.SUBSCRIBE_MATCH, matchId!)
        if (id) socket.emit(EVENTS.SUBSCRIBE_TOURNAMENT, id)
        http.get<MatchState>(`/matches/${matchId}/state`).then(r => setMatchState(r.data)).catch(() => {})
    })

    if (!match) return <Loading />

    const leg = matchState?.currentLeg
    const currentPlayerIndex = leg?.currentPlayerIndex ?? 0
    const turns = leg?.turns ?? []
    const setsToWin = matchState?.rules.setsToWin ?? 0
    const previousLegs = matchState?.previousLegs ?? []

    const getDisplayScore = (i: number): number | string => {
        if (i === currentPlayerIndex && inProgress) return inProgress.runningRemaining
        return leg?.remaining[i] ?? '—'
    }

    const turnStartRemaining = inProgress?.remainingBefore ?? (leg?.remaining[currentPlayerIndex] ?? 0)
    const thrownNotations = inProgress?.dartsThrown.map(d => d.notation) ?? []
    const currentRemaining = inProgress?.runningRemaining ?? (leg?.remaining[currentPlayerIndex] ?? 0)
    const checkoutDisplay = buildCheckoutDisplay(turnStartRemaining, thrownNotations, currentRemaining, matchState?.rules.doubleOut ?? true)

    return (
        <div className="h-[100dvh] overflow-hidden bg-bg text-fg flex flex-col">
            <PageHeader back backLabel="Tournament" title={leg ? `Leg ${leg.legNumber}` : 'Match'} />

            <div className="bg-surface border-b border-line p-3 shrink-0 flex gap-2">
                {match.players.map((playerId, i) => (
                    <ScorePanel key={playerId} playerId={playerId} turns={turns} name={getName(playerId)}
                        score={getDisplayScore(i)} active={i === currentPlayerIndex}
                        legs={`${(setsToWin > 0 ? matchState?.legsWonInSet : matchState?.legsWon)?.[i] ?? 0}/${matchState?.rules.legsToWin ?? match.ruleLegsToWin ?? '?'}`}
                        sets={setsToWin > 0 ? matchState?.setsWon[i] ?? 0 : undefined} />
                ))}
            </div>

            <CheckoutBar hint={checkoutDisplay}
                fallback={matchState?.status === 'match_complete' ? undefined : `${getName(match.players[currentPlayerIndex])}'s turn`} />

            {matchState?.status !== 'match_complete' && <DartSlots darts={thrownNotations} />}

            {/* Turn history */}
            <div className="flex-1 overflow-y-auto"
                style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
                {matchState?.winnerId && (
                    <div className="py-5 text-center border-b border-line animate-slide-up">
                        <p className="text-muted mb-1">Winner</p>
                        <p className="text-2xl font-bold">{getName(matchState.winnerId)}</p>
                        {matchState.status === 'match_complete' && (
                            <p className="text-xs text-muted mt-2">Returning to overview…</p>
                        )}
                    </div>
                )}

                {turns.length === 0 && previousLegs.length === 0 && !matchState?.winnerId && (
                    <div className="flex items-center justify-center py-10">
                        <p className="text-muted text-sm">No throws yet</p>
                    </div>
                )}

                {/* All legs newest-first: current leg, then previous legs in reverse */}
                {[leg, ...[...previousLegs].reverse()].map((legData, legIdx) => {
                    if (!legData || legData.turns.length === 0) return null
                    const isCurrentLeg = legIdx === 0
                    return (
                        <div key={legData.legNumber}>
                            <div className="flex items-center gap-3 px-4 py-2 bg-surface/60">
                                <span className="text-xs font-bold text-muted">
                                    Leg {legData.legNumber}
                                </span>
                                {isCurrentLeg && matchState?.status !== 'match_complete' && (
                                    <span className="flex items-center gap-1 text-xs text-success font-medium">
                                        <span className="w-1.5 h-1.5 rounded-full bg-success inline-block animate-pulse" />
                                        Live
                                    </span>
                                )}
                            </div>
                            {[...legData.turns].reverse().map((turn, i) => {
                                const playerColor = players.find(p => p._id === turn.playerId)?.avatarColor ?? '#6b7280'
                                return (
                                    <div key={i} className={`flex items-center gap-3 px-4 py-2.5 border-b border-line ${
                                        turn.isCheckout ? 'bg-accent-soft' : turn.isBust ? 'bg-danger-soft' : ''
                                    }`}>
                                        <div className="w-2 h-2 rounded-full shrink-0" style={{ background: playerColor }} />
                                        <span className="text-sm font-medium text-fg w-16 truncate shrink-0">{getName(turn.playerId)}</span>
                                        <div className="flex gap-1 flex-1 flex-wrap">
                                            {turn.darts.map((d, j) => (
                                                <span key={j} className={`text-xs px-1.5 py-0.5 rounded font-mono font-medium ${
                                                    d.notation === 'MISS' ? 'bg-surface-2 text-muted' : 'bg-surface-2 text-fg'
                                                }`}>{d.notation}</span>
                                            ))}
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {turn.isBust ? (
                                                <span className="text-xs text-danger font-semibold">Bust</span>
                                            ) : turn.isCheckout ? (
                                                <span className="text-xs text-success font-semibold">Checkout</span>
                                            ) : (
                                                <span className="text-sm font-bold tabular-nums text-fg">{turn.turnScore}</span>
                                            )}
                                            <span className="text-xs text-muted tabular-nums w-7 text-right">
                                                {!turn.isBust && turn.remainingAfter > 0 ? turn.remainingAfter : ''}
                                            </span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
