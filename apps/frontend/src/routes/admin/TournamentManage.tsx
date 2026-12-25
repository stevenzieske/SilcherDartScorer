import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import http from '../../api/client'
import { useTournamentStore } from '../../stores/tournament.store'
import { usePlayers } from '../../hooks/usePlayers'
import type { Match, Tournament } from '@dart/shared'
import { MatchStatus, TournamentPhase, TournamentStatus } from '@dart/shared'
import { serverMessage } from '../../api/serverMessage'
import PageHeader from '../../components/ui/PageHeader'
import { ConfirmDialog } from '../../components/ui/Dialog'
import ThrowFirstDialog from '../../components/ui/ThrowFirstDialog'
import Loading from '../../components/ui/Loading'
import TournamentStatusBadge from '../../components/ui/TournamentStatusBadge'

function statusBadge(m: Match) {
    if (m.status === MatchStatus.Completed) {
        const winner = m.winnerId === m.players[0] ? 0 : 1
        const score = winner === 0
            ? `${m.legsWon[0]}–${m.legsWon[1]}`
            : `${m.legsWon[1]}–${m.legsWon[0]}`
        return <span className="text-muted tabular-nums">{score}</span>
    }
    if (m.status === MatchStatus.Active) return <span className="badge badge-success">Live</span>
    return null
}

export default function TournamentManage() {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const { setActiveTournament, activeTournament } = useTournamentStore()
    const { getName } = usePlayers()
    const [matchDocs, setMatchDocs] = useState<Match[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [confirmStart, setConfirmStart] = useState<Match | null>(null)
    const [confirmReset, setConfirmReset] = useState<Match | null>(null)
    const [busy, setBusy] = useState<string | null>(null)
    const [confirmAdvance, setConfirmAdvance] = useState(false)
    const [koLegsInput, setKoLegsInput] = useState('')
    const [confirmComplete, setConfirmComplete] = useState(false)

    function refreshMatches() {
        http.get<Tournament>(`/tournaments/${id}`).then(r => setActiveTournament(r.data))
        http.get<Match[]>(`/matches?tournamentId=${id}`).then(r => setMatchDocs(r.data))
    }

    useEffect(() => { refreshMatches() }, [id])

    const matchMap = new Map(matchDocs.map(m => [m._id, m]))

    async function startMatch(match: Match, startingPlayerIndex: 0 | 1) {
        setBusy(match._id)
        setConfirmStart(null)
        try {
            await http.post(`/matches/${match._id}/start`, { startingPlayerIndex })
            refreshMatches()
        } catch (e) {
            setError(serverMessage(e, 'Could not start the match'))
        } finally {
            setBusy(null)
        }
    }

    async function resetMatch(match: Match) {
        setBusy(match._id)
        setConfirmReset(null)
        try {
            await http.post(`/matches/${match._id}/reset`)
            refreshMatches()
        } catch (e) {
            setError(serverMessage(e, 'Could not reset the match'))
        } finally {
            setBusy(null)
        }
    }

    async function startTournament() {
        setLoading(true)
        setError('')
        try {
            const r = await http.post<Tournament>(`/tournaments/${id}/start`)
            setActiveTournament(r.data)
            const mr = await http.get<Match[]>(`/matches?tournamentId=${id}`)
            setMatchDocs(mr.data)
        } catch {
            setError('Could not start the tournament')
        } finally {
            setLoading(false)
        }
    }

    async function advanceToKnockout() {
        setConfirmAdvance(false)
        setLoading(true)
        setError('')
        const koLegs = parseInt(koLegsInput)
        try {
            const r = await http.post<Tournament>(`/tournaments/${id}/advance-knockout`, {
                ...(koLegs >= 1 ? { knockoutLegsToWin: koLegs } : {}),
            })
            setActiveTournament(r.data)
            const mr = await http.get<Match[]>(`/matches?tournamentId=${id}`)
            setMatchDocs(mr.data)
        } catch {
            setError('Could not advance to the knockout phase')
        } finally {
            setLoading(false)
        }
    }

    async function completeTournament() {
        setConfirmComplete(false)
        setLoading(true)
        setError('')
        try {
            const r = await http.post<Tournament>(`/tournaments/${id}/complete`)
            setActiveTournament(r.data)
        } catch {
            setError('Could not complete the tournament')
        } finally {
            setLoading(false)
        }
    }

    if (!activeTournament) return <Loading />

    const t = activeTournament

    const actions = (match: Match | undefined) => match && (
        <div className="flex gap-2 shrink-0">
            {match.status === MatchStatus.Pending && (
                <button type="button" onClick={() => setConfirmStart(match)} disabled={busy === match._id} className="btn btn-primary btn-sm">
                    {busy === match._id ? '…' : 'Start'}
                </button>
            )}
            {(match.status === MatchStatus.Active || match.status === MatchStatus.Completed) && (
                <button type="button" onClick={() => setConfirmReset(match)} disabled={busy === match._id} className="btn btn-danger btn-sm">
                    {busy === match._id ? '…' : 'Reset'}
                </button>
            )}
            <button type="button" onClick={() => navigate(`/judge/matches/${match._id}`)} className="btn btn-outline btn-sm">Score</button>
        </div>
    )

    return (
        <div className="min-h-screen bg-bg text-fg">
            <PageHeader title={t.name} back="/admin" backLabel="Admin">
                <TournamentStatusBadge status={t.status} />
            </PageHeader>
            <main className="max-w-2xl mx-auto p-4">
                {t.status === TournamentStatus.Draft && (
                    <button type="button" onClick={startTournament} disabled={loading} className="btn btn-primary btn-block mb-4">
                        {loading ? 'Starting…' : 'Start tournament'}
                    </button>
                )}
                {t.status === TournamentStatus.Active && (
                    <div className="flex justify-end mb-4">
                        <button type="button" onClick={() => setConfirmComplete(true)} disabled={loading} className="btn btn-outline">
                            Complete tournament
                        </button>
                    </div>
                )}

                {error && <p className="text-danger mb-4" role="alert">{error}</p>}

                {t.standings.length > 0 && (
                    <div className="table-card mb-6">
                        <table className="table [&_th]:px-2 [&_td]:px-2">
                            <caption>Standings</caption>
                            <thead>
                                <tr>
                                    <th>#</th><th>Player</th>
                                    <th className="text-center">P</th><th className="text-center">W</th>
                                    <th className="text-center">L</th><th className="text-center">Pts</th>
                                </tr>
                            </thead>
                            <tbody>
                                {t.standings.map((s, i) => (
                                    <tr key={s.playerId} className={i === (t.rules.knockoutSize ?? 4) ? '[&>td]:border-t-danger' : ''}>
                                        <td className="text-muted">{i + 1}</td>
                                        <td className="font-semibold">{getName(s.playerId)}</td>
                                        <td className="text-center text-muted">{s.played}</td>
                                        <td className="text-center text-success">{s.won}</td>
                                        <td className="text-center text-danger">{s.lost}</td>
                                        <td className="text-center font-bold">{s.points}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* League matches — only in league phase */}
                {(t.phase === TournamentPhase.League || !t.phase) && t.leagueRounds.length > 0 && (() => {
                    const allSlots = t.leagueRounds.flatMap(r => r.matches)
                    const leagueMatchDocs = matchDocs.filter(m => m.leagueRound !== null)
                    const leagueComplete = leagueMatchDocs.length > 0 &&
                        leagueMatchDocs.every(m => m.status === MatchStatus.Completed)
                    const isLeaguePhase = t.phase === TournamentPhase.League || !t.phase

                    return (
                        <div>
                            <div className="flex items-center justify-between mb-3">
                                <h2 className="font-bold">League matches</h2>
                                {leagueComplete && isLeaguePhase && t.status === TournamentStatus.Active && (
                                    <button type="button" onClick={() => { setKoLegsInput(String(t.rules.knockoutLegsToWin)); setConfirmAdvance(true) }} disabled={loading}
                                        className="btn btn-primary btn-sm">
                                        Advance to knockout
                                    </button>
                                )}
                            </div>
                            <div className="flex flex-col gap-2">
                                {allSlots.map(sm => {
                                    const match = matchMap.get(sm.matchId)
                                    return (
                                        <div key={sm.matchId} className="card flex items-center justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <p className="font-semibold truncate">
                                                    {match ? match.players.map(pid => getName(pid)).join(' vs ') : `Match ${sm.matchOrder}`}
                                                    {match?.judgeName && <span className="block text-xs text-muted">Judge: {match.judgeName}</span>}
                                                </p>
                                                {match && <div>{statusBadge(match)}</div>}
                                            </div>
                                            {actions(match)}
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )
                })()}

                {/* Knockout bracket — only in knockout phase */}
                {t.phase === TournamentPhase.Knockout && t.knockoutRounds.length > 0 && (() => {
                    const roundNumbers = [...new Set(t.knockoutRounds.map(r => r.roundNumber))].sort((a, b) => a - b)
                    return (
                        <div className="flex flex-col gap-6">
                            {roundNumbers.map(rn => {
                                const rounds = t.knockoutRounds.filter(r => r.roundNumber === rn)
                                return (
                                    <div key={rn}>
                                        {rounds.map(round => (
                                            <div key={`${rn}-${round.bracketSide}`} className="mb-4">
                                                <h2 className="font-bold mb-2">{round.roundName}</h2>
                                                <div className="flex flex-col gap-2">
                                                    {round.slots.map(slot => {
                                                        const match = slot.matchId ? matchMap.get(slot.matchId) : undefined
                                                        const p1Name = slot.player1 === 'TBD' || slot.player1 === 'BYE'
                                                            ? slot.player1
                                                            : getName(slot.player1 as string)
                                                        const p2Name = slot.player2 === 'TBD' || slot.player2 === 'BYE'
                                                            ? slot.player2
                                                            : getName(slot.player2 as string)
                                                        return (
                                                            <div key={slot.slotIndex}
                                                                className="card flex items-center justify-between gap-3">
                                                                <div className="min-w-0 flex-1">
                                                                    <p className={`font-semibold truncate ${
                                                                        slot.player1 === 'TBD' ? 'text-muted' : ''
                                                                    }`}>
                                                                        <span className={slot.winnerId === slot.player1 ? 'text-warning-text' : ''}>{p1Name}</span>
                                                                        <span className="text-muted mx-2">vs</span>
                                                                        <span className={slot.winnerId === slot.player2 ? 'text-warning-text' : ''}>{p2Name}</span>
                                                                    </p>
                                                                    {match && <div className="mt-0.5">{statusBadge(match)}</div>}
                                                                    {slot.winnerId && !match && (
                                                                        <p className="text-xs text-warning-text">
                                                                            Winner: {getName(slot.winnerId)}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                {actions(match)}
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )
                            })}
                        </div>
                    )
                })()}
            </main>

            {confirmStart && (
                <ThrowFirstDialog players={confirmStart.players} getName={getName}
                    onPick={i => startMatch(confirmStart, i)} onCancel={() => setConfirmStart(null)} />
            )}

            {confirmReset && (
                <ConfirmDialog title="Reset match?" confirmLabel="Reset"
                    onConfirm={() => resetMatch(confirmReset)} onCancel={() => setConfirmReset(null)}>
                    <p>All scores of {confirmReset.players.map(pid => getName(pid)).join(' vs ')} will be deleted and the match returns to upcoming.</p>
                </ConfirmDialog>
            )}

            {confirmAdvance && (
                <ConfirmDialog title="Advance to knockout?" confirmLabel="Advance" danger={false}
                    onConfirm={advanceToKnockout} onCancel={() => setConfirmAdvance(false)}>
                    <p>The top {t.rules.knockoutSize} players advance. This cannot be undone.</p>
                    <label className="field">
                        <span className="field-label">Legs to win (knockout)</span>
                        <input type="number" inputMode="numeric" min={1} className="input"
                            placeholder={String(t.rules.knockoutLegsToWin)} value={koLegsInput}
                            onChange={e => setKoLegsInput(e.target.value)} />
                    </label>
                </ConfirmDialog>
            )}

            {confirmComplete && (
                <ConfirmDialog title="Complete tournament?" confirmLabel="Complete"
                    onConfirm={completeTournament} onCancel={() => setConfirmComplete(false)}>
                    <p>This marks the tournament as completed. This cannot be undone.</p>
                </ConfirmDialog>
            )}
        </div>
    )
}
