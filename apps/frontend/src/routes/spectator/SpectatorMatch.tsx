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
import Celebration from '../../components/spectator/Celebration'
import Celebrations, { MATCH_WIN_MS } from '../../components/spectator/Celebrations'
import { useShows } from '../../stores/show.store'
import LegThrows from '../../components/spectator/LegThrows'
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

    const legWin = useShows(s => s.queue[0]?.kind === 'leg' && s.queue[0].matchId === matchId ? s.queue[0] : undefined)

    useEffect(() => {
        if (matchState?.status !== 'match_complete' || !id || alreadyCompleteOnLoad.current) return
        const { play, drop } = useShows.getState()
        play({
            id: `match-${matchId}`, kind: 'match', matchId: matchId!, playerId: matchState.winnerId ?? '', ms: MATCH_WIN_MS,
            done: () => navigate(`/spectator/tournaments/${id}`),
        })
        return () => drop(`match-${matchId}`)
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

        const handleReset = (data: { matchId: string }) => {
            if (data.matchId !== matchId) return
            setInProgress(null)
            setMatch(m => m && { ...m, judgeName: null })
            http.get<MatchState>(`/matches/${matchId}/state`).then(r => setMatchState(r.data)).catch(() => {})
        }

        const handleJudge = (data: { matchId: string; judgeName: string }) => {
            if (data.matchId === matchId) setMatch(m => m && { ...m, judgeName: data.judgeName })
        }

        socket.on(EVENTS.MATCH_JUDGE, handleJudge)
        socket.on(EVENTS.MATCH_RESET, handleReset)
        socket.on(EVENTS.MATCH_STATE, handleMatchState)
        socket.on(EVENTS.DART_IN_PROGRESS, handleInProgress)

        return () => {
            socket.off(EVENTS.MATCH_JUDGE, handleJudge)
            socket.off(EVENTS.MATCH_RESET, handleReset)
            socket.off(EVENTS.MATCH_STATE, handleMatchState)
            socket.off(EVENTS.DART_IN_PROGRESS, handleInProgress)
        }
    }, [matchId])

    useOnReconnect(() => {
        setInProgress(null)
        socket.emit(EVENTS.SUBSCRIBE_MATCH, matchId!)
        if (id) socket.emit(EVENTS.SUBSCRIBE_TOURNAMENT, id)
        http.get<MatchState>(`/matches/${matchId}/state`).then(r => setMatchState(r.data)).catch(() => {})
        http.get<Match>(`/matches/${matchId}`).then(r => setMatch(r.data)).catch(() => {})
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
            <Celebrations states={matchState ? [matchState] : []} getName={getName} />
            <PageHeader back backLabel="Tournament" title={leg ? `Leg ${leg.legNumber}` : 'Match'} />

            {match.judgeName && <p className="bg-surface text-xs text-muted text-center pt-2 shrink-0">Judge: {match.judgeName}</p>}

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
                {legWin && (
                    <div className="border-b border-line">
                        <Celebration winner={getName(legWin.playerId)} score={legWin.score ?? ''} />
                    </div>
                )}

                {matchState?.winnerId && (
                    <div className="py-5 text-center border-b border-line animate-slide-up">
                        <p className="text-muted mb-1">Winner</p>
                        <p className="text-2xl font-bold">{getName(matchState.winnerId)}</p>
                        {matchState.status === 'match_complete' && !alreadyCompleteOnLoad.current && (
                            <p className="text-xs text-muted mt-1">Returning to overview…</p>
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
                            <LegThrows turns={legData.turns} players={match.players} getName={getName}
                                getColor={id => players.find(p => p._id === id)?.avatarColor ?? '#6b7280'} />
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
