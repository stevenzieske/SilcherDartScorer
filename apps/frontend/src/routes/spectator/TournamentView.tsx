import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { QRCode } from 'react-qr-code'
import http from '../../api/client'
import { socket } from '../../socket/socket.client'
import { usePlayers } from '../../hooks/usePlayers'
import type { Tournament, Match, MatchState, DartInProgressData, LeagueStanding } from '@dart/shared'
import { EVENTS, MatchStatus, TournamentStatus } from '@dart/shared'
import PageHeader from '../../components/ui/PageHeader'
import { useOnReconnect } from '../../socket/useOnReconnect'
import TournamentStatusBadge from '../../components/ui/TournamentStatusBadge'
import LiveMatchCard from '../../components/spectator/LiveMatchCard'
import { CELEBRATION_MS } from '../../components/spectator/Celebration'
import OneEighty from '../../components/spectator/OneEighty'
import LegWin from '../../components/spectator/LegWin'
import Bracket from '../../components/spectator/Bracket'
import { networkUrl, useNetworkStatus } from '../../hooks/useNetworkStatus'

export default function TournamentView() {
    const { id } = useParams<{ id?: string }>()
    const navigate = useNavigate()
    const { getName } = usePlayers()

    const [tournamentId, setTournamentId] = useState<string | undefined>(id)
    const [tournament, setTournament] = useState<Tournament | null>(null)
    const [allMatches, setAllMatches] = useState<Match[]>([])
    const [matchStates, setMatchStates] = useState<Record<string, MatchState>>({})
    const [inProgressByMatch, setInProgressByMatch] = useState<Record<string, DartInProgressData>>({})
    const network = useNetworkStatus()
    const joinUrl = network?.seenRemote && network.lanIp ? networkUrl(network.lanIp, network.port) : null
    const [celebratingMatches, setCelebratingMatches] = useState<Record<string, { winnerId: string; exiting: boolean }>>({})

    const celebrationTimers = useRef<Record<string, number[]>>({})

    // An undo or a reset during the celebration must not be overwritten when it would have ended
    function endCelebration(matchId: string) {
        celebrationTimers.current[matchId]?.forEach(clearTimeout)
        delete celebrationTimers.current[matchId]
        setCelebratingMatches(prev => { const n = { ...prev }; delete n[matchId]; return n })
    }

    useEffect(() => () => { Object.values(celebrationTimers.current).flat().forEach(clearTimeout) }, [])

    // Resolve tournament ID — from URL or find active
    useEffect(() => {
        if (id) { setTournamentId(id); return }
        http.get<Tournament[]>('/tournaments').then(r => {
            const active = r.data.find(t => t.status === TournamentStatus.Active)
            if (active) setTournamentId(active._id)
        })
    }, [id])

    function load() {
        if (!tournamentId) return
        http.get<Tournament>(`/tournaments/${tournamentId}`).then(r => setTournament(r.data))
        http.get<Match[]>(`/matches?tournamentId=${tournamentId}`).then(r => {
            setAllMatches(r.data)
            r.data.filter(m => m.status === MatchStatus.Active).forEach(m => {
                http.get<MatchState>(`/matches/${m._id}/state`)
                    .then(s => setMatchStates(prev => ({ ...prev, [m._id]: s.data })))
                    .catch(() => {})
            })
        })
    }

    // Load tournament + all matches
    useEffect(load, [tournamentId])

    // Match rooms are re-joined by the effect below once the matches are reloaded
    useOnReconnect(() => {
        if (!tournamentId) return
        socket.emit(EVENTS.SUBSCRIBE_TOURNAMENT, tournamentId)
        setInProgressByMatch({})
        load()
    })

    // Socket subscriptions
    useEffect(() => {
        if (!tournamentId) return
        if (!socket.connected) socket.connect()
        socket.emit(EVENTS.SUBSCRIBE_TOURNAMENT, tournamentId)

        const handleStandings = (standings: LeagueStanding[]) =>
            setTournament(prev => prev ? { ...prev, standings } : prev)

        const handleMatchState = (state: MatchState) => {
            setMatchStates(prev => ({ ...prev, [state.matchId]: state }))
            setInProgressByMatch(prev => { const n = { ...prev }; delete n[state.matchId]; return n })
            endCelebration(state.matchId)
            if (state.status === 'match_complete') {
                setCelebratingMatches(prev => ({ ...prev, [state.matchId]: { winnerId: state.winnerId ?? '', exiting: false } }))
                const fade = window.setTimeout(() => {
                    setCelebratingMatches(prev => {
                        if (!prev[state.matchId]) return prev
                        return { ...prev, [state.matchId]: { ...prev[state.matchId], exiting: true } }
                    })
                }, CELEBRATION_MS - 500)
                const finish = window.setTimeout(() => {
                    endCelebration(state.matchId)
                    setAllMatches(prev => prev.map(m =>
                        m._id === state.matchId
                            ? { ...m, legsWon: state.legsWon, status: MatchStatus.Completed, winnerId: state.winnerId ?? m.winnerId ?? null }
                            : m
                    ))
                }, CELEBRATION_MS)
                celebrationTimers.current[state.matchId] = [fade, finish]
            } else {
                setAllMatches(prev => prev.map(m =>
                    m._id === state.matchId
                        ? { ...m, status: MatchStatus.Active, winnerId: state.winnerId, legsWon: state.legsWon }
                        : m
                ))
            }
        }

        const handleJudge = ({ matchId, judgeName }: { matchId: string; judgeName: string }) =>
            setAllMatches(prev => prev.map(m => m._id === matchId ? { ...m, judgeName } : m))

        const handleInProgress = (data: DartInProgressData) =>
            setInProgressByMatch(prev => ({ ...prev, [data.matchId]: data }))

        const handleMatchStarted = ({ matchId }: { matchId: string; tournamentId: string }) => {
            setAllMatches(prev => prev.map(m =>
                m._id === matchId ? { ...m, status: MatchStatus.Active } : m
            ))
            socket.emit(EVENTS.SUBSCRIBE_MATCH, matchId)
            http.get<MatchState>(`/matches/${matchId}/state`)
                .then(s => setMatchStates(prev => ({ ...prev, [matchId]: s.data })))
                .catch(() => {})
        }

        const handleReset = ({ matchId }: { matchId: string }) => {
            endCelebration(matchId)
            setAllMatches(prev => prev.map(m =>
                m._id === matchId ? { ...m, status: MatchStatus.Pending, winnerId: null, judgeName: null, legsWon: [0, 0] } : m
            ))
            setMatchStates(prev => { const n = { ...prev }; delete n[matchId]; return n })
            setInProgressByMatch(prev => { const n = { ...prev }; delete n[matchId]; return n })
        }

        const handleKnockoutBracket = () => {
            http.get<Match[]>(`/matches?tournamentId=${tournamentId}`).then(r => {
                setAllMatches(prev => {
                    const prevById = new Map(prev.map(m => [m._id, m]))
                    return r.data.map(m => {
                        const existing = prevById.get(m._id)
                        // Keep Active status if the match is currently in celebration (timer will complete it)
                        if (existing?.status === MatchStatus.Active && m.status === MatchStatus.Completed) {
                            return existing
                        }
                        return m
                    })
                })
            })
            http.get<Tournament>(`/tournaments/${tournamentId}`).then(r => setTournament(r.data))
        }

        const handleTournamentUpdated = ({ status }: { tournamentId: string; status: string }) => {
            setTournament(prev => prev ? { ...prev, status: status as Tournament['status'] } : prev)
        }

        socket.on(EVENTS.LEAGUE_STANDINGS, handleStandings)
        socket.on(EVENTS.MATCH_STATE, handleMatchState)
        socket.on(EVENTS.MATCH_JUDGE, handleJudge)
        socket.on(EVENTS.DART_IN_PROGRESS, handleInProgress)
        socket.on(EVENTS.MATCH_STARTED, handleMatchStarted)
        socket.on(EVENTS.MATCH_RESET, handleReset)
        socket.on(EVENTS.KNOCKOUT_BRACKET, handleKnockoutBracket)
        socket.on(EVENTS.PHASE_CHANGED, handleKnockoutBracket)
        socket.on(EVENTS.TOURNAMENT_UPDATED, handleTournamentUpdated)

        return () => {
            socket.off(EVENTS.LEAGUE_STANDINGS, handleStandings)
            socket.off(EVENTS.MATCH_STATE, handleMatchState)
            socket.off(EVENTS.MATCH_JUDGE, handleJudge)
            socket.off(EVENTS.DART_IN_PROGRESS, handleInProgress)
            socket.off(EVENTS.MATCH_STARTED, handleMatchStarted)
            socket.off(EVENTS.MATCH_RESET, handleReset)
            socket.off(EVENTS.KNOCKOUT_BRACKET, handleKnockoutBracket)
            socket.off(EVENTS.PHASE_CHANGED, handleKnockoutBracket)
            socket.off(EVENTS.TOURNAMENT_UPDATED, handleTournamentUpdated)
        }
    }, [tournamentId])

    // Subscribe to each active match room
    useEffect(() => {
        allMatches.filter(m => m.status === MatchStatus.Active)
            .forEach(m => socket.emit(EVENTS.SUBSCRIBE_MATCH, m._id))
    }, [allMatches])

    const standings: LeagueStanding[] = tournament?.standings ?? []
    const liveMatches = allMatches.filter(m => m.status === MatchStatus.Active)
    const upcomingMatches = allMatches.filter(m => m.status === MatchStatus.Pending)
    const completedMatches = allMatches.filter(m => m.status === MatchStatus.Completed)

    const isKnockout = (m: Match) => m.leagueRound === null

    // Build matchId → roundName from the bracket for matches that predate the roundName field
    const bracketRoundNameById = useMemo(() => {
        const map: Record<string, string> = {}
        for (const round of tournament?.knockoutRounds ?? []) {
            for (const slot of round.slots) {
                if (slot.matchId) map[slot.matchId] = round.roundName
            }
        }
        return map
    }, [tournament?.knockoutRounds])

    const matchRoundLabel = (m: Match) =>
        m.roundName ?? bracketRoundNameById[m._id] ?? ''

    const placementOrder = (label: string) => {
        if (label === 'Final') return 1
        const n = label.match(/^(\d+)/)
        return n ? parseInt(n[1]) : 99
    }

    const liveKo = liveMatches.filter(isKnockout)
    const liveLg = liveMatches.filter(m => !isKnockout(m))
    const upcomingKo = upcomingMatches.filter(isKnockout)
    const upcomingLg = upcomingMatches.filter(m => !isKnockout(m))
    const completedKo = [...completedMatches.filter(isKnockout)].sort((a, b) => {
        const rnDiff = (b.roundNumber ?? 0) - (a.roundNumber ?? 0)
        if (rnDiff !== 0) return rnDiff
        return placementOrder(matchRoundLabel(a)) - placementOrder(matchRoundLabel(b))
    })
    const completedLg = completedMatches.filter(m => !isKnockout(m))

    const openMatch = (matchId: string) => tournamentId && navigate(`/spectator/tournaments/${tournamentId}/matches/${matchId}`)

    const liveCard = (m: Match) => (
        <LiveMatchCard key={m._id} match={m} state={matchStates[m._id]} inProgress={inProgressByMatch[m._id]}
            celebrating={celebratingMatches[m._id]} label={isKnockout(m) ? matchRoundLabel(m) : undefined}
            getName={getName} onOpen={() => openMatch(m._id)} />
    )

    return (
        <div className="min-h-screen bg-bg text-fg flex flex-col">
            <LegWin states={Object.values(matchStates)} getName={getName} />
            <OneEighty states={Object.values(matchStates)} getName={getName} />
            <PageHeader title={tournament?.name ?? 'Tournament'} back="/" backLabel="Home">
                {tournament && <TournamentStatusBadge status={tournament.status} />}
            </PageHeader>

            {/* Body */}
            <div className="flex flex-col lg:flex-row flex-1">

                {/* Live + Upcoming + Completed */}
                <div className="flex-1 p-4 md:p-6 order-1 lg:order-2">

                    {/* Live matches */}
                    {liveMatches.length > 0 && (
                        <div className="mb-6">
                            <h2 className="font-bold mb-3">Live</h2>

                            {liveKo.length > 0 && (
                                <div className={liveLg.length > 0 ? 'mb-4' : ''}>
                                    {liveLg.length > 0 && (
                                        <p className="text-xs font-bold text-warning-text mb-2">Knockout</p>
                                    )}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{liveKo.map(liveCard)}</div>
                                </div>
                            )}

                            {liveLg.length > 0 && (
                                <div>
                                    {liveKo.length > 0 && (
                                        <p className="text-xs font-bold text-muted mb-2">League</p>
                                    )}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{liveLg.map(liveCard)}</div>
                                </div>
                            )}
                        </div>
                    )}

                    {tournament && (
                        <div className="mb-6">
                            <h2 className="font-bold mb-3">Knockout tree</h2>
                            <Bracket rounds={tournament.knockoutRounds ?? []} size={tournament.rules.knockoutSize}
                                matches={allMatches} getName={getName} onOpen={openMatch} />
                        </div>
                    )}

                    {/* Upcoming matches */}
                    {upcomingMatches.length > 0 && (
                        <div className="mb-6">
                            <h2 className="font-bold mb-3">Upcoming</h2>

                            {upcomingKo.length > 0 && (
                                <div className={upcomingLg.length > 0 ? 'mb-3' : ''}>
                                    {upcomingLg.length > 0 && (
                                        <p className="text-xs font-bold text-warning-text mb-2">Knockout</p>
                                    )}
                                    <div className="flex flex-col gap-2">
                                        {upcomingKo.map(m => (
                                            <div key={m._id} className="card border-warning flex items-center justify-between">
                                                <p className="font-medium text-sm">
                                                    {m.players.map((pid, i) => (
                                                        <span key={pid}>
                                                            {getName(pid)}
                                                            {i === 0 && <span className="text-muted mx-2">vs</span>}
                                                        </span>
                                                    ))}
                                                </p>
                                                <div className="flex items-center gap-2 shrink-0 ml-3">
                                                    {m.board && <span className="text-xs text-muted">Board {m.board}</span>}
                                                    <span className="badge badge-warning">
                                                        {matchRoundLabel(m)}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {upcomingLg.length > 0 && (
                                <div>
                                    {upcomingKo.length > 0 && (
                                        <p className="text-xs font-bold text-muted mb-2">League</p>
                                    )}
                                    <div className="flex flex-col gap-2">
                                        {upcomingLg.map(m => (
                                            <div key={m._id} className="card flex items-center justify-between">
                                                <p className="font-medium text-sm">
                                                    {m.players.map((pid, i) => (
                                                        <span key={pid}>
                                                            {getName(pid)}
                                                            {i === 0 && <span className="text-muted mx-2">vs</span>}
                                                        </span>
                                                    ))}
                                                </p>
                                                {m.board && <span className="text-xs text-muted shrink-0 ml-3">Board {m.board}</span>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Completed matches */}
                    {completedMatches.length > 0 && (
                        <div>
                            <h2 className="font-bold mb-3">Completed</h2>

                            {completedKo.length > 0 && (
                                <div className={completedLg.length > 0 ? 'mb-3' : ''}>
                                    {completedLg.length > 0 && (
                                        <p className="text-xs font-bold text-warning-text mb-2">Knockout</p>
                                    )}
                                    <div className="flex flex-col gap-2">
                                        {completedKo.map(m => (
                                            <div key={m._id}
                                                onClick={() => tournamentId && navigate(`/spectator/tournaments/${tournamentId}/matches/${m._id}`)}
                                                className="card border-warning cursor-pointer transition-colors">
                                                {m.judgeName && <p className="text-xs text-muted mb-1">Judge: {m.judgeName}</p>}
                                                <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1 text-sm">
                                                    {m.players.map((pid, i) => (
                                                        <span key={pid} className={`font-medium ${m.winnerId === pid ? 'text-warning-text' : 'text-muted'}`}>
                                                            {getName(pid)}{i === 0 && <span className="text-muted mx-2">vs</span>}
                                                        </span>
                                                    ))}
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0 ml-3">
                                                    <span className="text-xs text-muted">{m.legsWon?.[0]}–{m.legsWon?.[1]}</span>
                                                    <span className="badge badge-warning">
                                                        {matchRoundLabel(m)}
                                                    </span>
                                                </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {completedLg.length > 0 && (
                                <div>
                                    {completedKo.length > 0 && (
                                        <p className="text-xs font-bold text-muted mb-2">League</p>
                                    )}
                                    <div className="flex flex-col gap-2">
                                        {completedLg.map(m => (
                                            <div key={m._id}
                                                onClick={() => tournamentId && navigate(`/spectator/tournaments/${tournamentId}/matches/${m._id}`)}
                                                className="card cursor-pointer transition-colors">
                                                {m.judgeName && <p className="text-xs text-muted mb-1">Judge: {m.judgeName}</p>}
                                                <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1 text-sm">
                                                    {m.players.map((pid, i) => (
                                                        <span key={pid} className={`font-medium ${m.winnerId === pid ? 'text-fg' : 'text-muted'}`}>
                                                            {getName(pid)}{i === 0 && <span className="text-muted mx-2">vs</span>}
                                                        </span>
                                                    ))}
                                                </div>
                                                <span className="text-xs text-muted shrink-0 ml-3">
                                                    {m.legsWon?.[0]}–{m.legsWon?.[1]}
                                                </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {liveMatches.length === 0 && upcomingMatches.length === 0 && completedMatches.length === 0 && (
                        <p className="text-muted text-sm">No matches yet</p>
                    )}
                </div>

                {/* Standings — bottom on mobile, left sidebar on lg+ */}
                <div className="lg:w-72 xl:w-80 border-t border-line lg:border-t-0 lg:border-r p-4 md:p-6 order-2 lg:order-1">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="font-bold">Standings</h2>
                        {tournamentId && (
                            <Link
                                to={`/stats/tournaments/${tournamentId}`}
                                className="btn btn-outline btn-sm no-underline">
                                Tournament stats
                            </Link>
                        )}
                    </div>
                    {standings.length === 0 ? (
                        <p className="text-muted">No standings yet</p>
                    ) : (
                        <div className="table-card"><table className="table [&_th]:px-1.5 [&_td]:px-1.5">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Player</th>
                                    <th className="text-center">P</th>
                                    <th className="text-center">W</th>
                                    <th className="text-center">L</th>
                                    <th className="text-center">LD</th>
                                    <th className="text-center">Pts</th>
                                </tr>
                            </thead>
                            <tbody>
                                {standings.map((s, i) => {
                                    const ld = s.legDifference ?? 0
                                    const belowCutoff = i === (tournament?.rules.knockoutSize ?? 4)
                                    return (
                                        <tr key={s.playerId} onClick={() => navigate(`/stats/players/${s.playerId}`)}
                                            className={`cursor-pointer ${belowCutoff ? '[&>td]:border-t-danger' : ''}`}>
                                            <td className="text-muted">{i + 1}</td>
                                            <td className="font-semibold">{getName(s.playerId)}</td>
                                            <td className="text-center text-muted">{s.played}</td>
                                            <td className="text-center text-success">{s.won}</td>
                                            <td className="text-center text-danger">{s.lost}</td>
                                            <td className={`text-center ${ld > 0 ? 'text-success' : ld < 0 ? 'text-danger' : 'text-muted'}`}>
                                                    {ld > 0 ? `+${ld}` : ld}
                                            </td>
                                            <td className="text-center font-bold">{s.points}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table></div>
                    )}
                    {joinUrl && (
                        <div className="hidden lg:flex items-center gap-3 mt-6">
                            <div className="bg-accent p-2 rounded-[var(--radius)]"><QRCode value={joinUrl} size={72} /></div>
                            <div>
                                <p className="text-muted">Scan to join</p>
                                <p className="text-xs font-mono text-muted">{joinUrl}</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
