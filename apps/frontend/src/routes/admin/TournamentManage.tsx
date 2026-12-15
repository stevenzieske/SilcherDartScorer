import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import http from '../../api/client'
import { useTournamentStore } from '../../stores/tournament.store'
import { usePlayers } from '../../hooks/usePlayers'
import type { Match, Tournament } from '@dart/shared'
import { MatchStatus, TournamentPhase, TournamentStatus } from '@dart/shared'
import BackButton from '../../components/ui/BackButton'

function ConfirmModal({ title, message, confirmLabel, onConfirm, onCancel }: {
    title: string
    message: string
    confirmLabel: string
    onConfirm: () => void
    onCancel: () => void
}) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 animate-fade-in">
            <div className="bg-surface border border-line-strong rounded-2xl p-6 w-full max-w-sm animate-scale-in">
                <h2 className="text-lg font-bold mb-2">{title}</h2>
                <p className="text-muted text-sm mb-6">{message}</p>
                <div className="flex gap-3">
                    <button onClick={onCancel}
                        className="flex-1 bg-surface-2 hover:bg-hover text-fg font-semibold text-sm py-2.5 rounded-xl transition-colors">
                        Cancel
                    </button>
                    <button onClick={onConfirm}
                        className="flex-1 bg-danger hover:bg-danger text-accent-fg font-semibold text-sm py-2.5 rounded-xl transition-colors">
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    )
}

function statusBadge(m: Match) {
    if (m.status === MatchStatus.Completed) {
        const winner = m.winnerId === m.players[0] ? 0 : 1
        const score = winner === 0
            ? `${m.legsWon[0]}–${m.legsWon[1]}`
            : `${m.legsWon[1]}–${m.legsWon[0]}`
        return <span className="text-xs text-muted tabular-nums">{score}</span>
    }
    if (m.status === MatchStatus.Active) {
        return (
            <span className="flex items-center gap-1 text-xs text-success font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-success inline-block" />
                Live
            </span>
        )
    }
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
        } catch {
            setError('Failed to start match')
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
        } catch {
            setError('Failed to reset match')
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
            setError('Failed to start tournament')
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
            setError('Failed to advance to knockout phase')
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
            setError('Failed to complete tournament')
        } finally {
            setLoading(false)
        }
    }

    if (!activeTournament) {
        return (
            <div className="min-h-screen bg-bg text-fg flex items-center justify-center">
                <p className="text-muted">Loading…</p>
            </div>
        )
    }

    const t = activeTournament

    return (
        <div className="min-h-screen bg-bg text-fg">
            <div className="max-w-2xl mx-auto px-4 pb-6"
                style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
                <div className="mb-6">
                    <BackButton to="/admin" label="Admin" />
                </div>

                <div className="flex items-center justify-between mb-6 gap-4">
                    <div className="min-w-0">
                        <h1 className="text-2xl font-bold truncate">{t.name}</h1>
                        <span className={`text-xs font-semibold uppercase tracking-wider mt-1 inline-block ${
                            t.status === 'active' ? 'text-success' : 'text-muted'
                        }`}>{t.status}</span>
                    </div>
                    {t.status === TournamentStatus.Draft && (
                        <button onClick={startTournament} disabled={loading}
                            className="shrink-0 bg-accent hover:bg-accent-dark disabled:opacity-50 text-accent-fg px-5 py-2.5 rounded-xl font-semibold text-sm transition-colors">
                            {loading ? 'Starting…' : 'Start Tournament'}
                        </button>
                    )}
                    {t.status === TournamentStatus.Active && (
                        <button onClick={() => setConfirmComplete(true)} disabled={loading}
                            className="shrink-0 bg-surface-2 hover:bg-danger-soft hover:text-danger disabled:opacity-50 text-muted border border-line-strong px-4 py-2.5 rounded-xl font-semibold text-sm transition-colors">
                            Complete
                        </button>
                    )}
                </div>

                {error && <p className="text-danger text-sm mb-4">{error}</p>}

                {/* Standings */}
                {t.standings.length > 0 && (
                    <div className="mb-6">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted mb-3">Standings</p>
                        <div className="bg-surface border border-line rounded-2xl overflow-hidden">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="text-muted text-xs border-b border-line">
                                        <th className="text-left px-4 py-3">#</th>
                                        <th className="text-left px-4 py-3">Player</th>
                                        <th className="text-center px-3 py-3">P</th>
                                        <th className="text-center px-3 py-3">W</th>
                                        <th className="text-center px-3 py-3">L</th>
                                        <th className="text-center px-3 py-3">Pts</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(() => {
                                        const cutoff = t.rules.knockoutSize ?? 4
                                        return t.standings.flatMap((s, i) => {
                                            const rows = []
                                            if (i === cutoff && cutoff < t.standings.length) {
                                                rows.push(
                                                    <tr key="cutoff">
                                                        <td colSpan={6} className="p-0">
                                                            <div className="h-px bg-danger" />
                                                        </td>
                                                    </tr>
                                                )
                                            }
                                            rows.push(
                                                <tr key={s.playerId} className={i > 0 && i !== cutoff ? 'border-t border-line' : ''}>
                                                    <td className="px-4 py-3 text-muted">{i + 1}</td>
                                                    <td className="px-4 py-3 font-medium">{getName(s.playerId)}</td>
                                                    <td className="px-3 py-3 text-center text-muted">{s.played}</td>
                                                    <td className="px-3 py-3 text-center text-success">{s.won}</td>
                                                    <td className="px-3 py-3 text-center text-danger">{s.lost}</td>
                                                    <td className="px-3 py-3 text-center font-bold">{s.points}</td>
                                                </tr>
                                            )
                                            return rows
                                        })
                                    })()}
                                </tbody>
                            </table>
                        </div>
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
                                <p className="text-xs font-semibold uppercase tracking-wider text-muted">League Matches</p>
                                {leagueComplete && isLeaguePhase && t.status === TournamentStatus.Active && (
                                    <button onClick={() => { setKoLegsInput(String(t.rules.knockoutLegsToWin)); setConfirmAdvance(true) }} disabled={loading}
                                        className="text-xs bg-warning hover:bg-warning disabled:opacity-50 text-accent-fg font-bold px-3 py-1.5 rounded-lg transition-colors">
                                        Advance to Knockout →
                                    </button>
                                )}
                            </div>
                            <div className="flex flex-col gap-2">
                                {allSlots.map(sm => {
                                    const match = matchMap.get(sm.matchId)
                                    const isBusy = busy === sm.matchId
                                    return (
                                        <div key={sm.matchId}
                                            className="bg-surface border border-line rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <p className="font-medium text-sm truncate">
                                                    {match
                                                        ? match.players.map(pid => getName(pid)).join(' vs ')
                                                        : `Match ${sm.matchOrder}`
                                                    }
                                                </p>
                                                {match && <div className="mt-0.5">{statusBadge(match)}</div>}
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                {match?.status === MatchStatus.Pending && (
                                                    <button
                                                        onClick={() => setConfirmStart(match)}
                                                        disabled={isBusy}
                                                        className="text-xs bg-accent hover:bg-accent-dark disabled:opacity-50 text-accent-fg font-semibold px-3 py-1.5 rounded-lg transition-colors">
                                                        {isBusy ? '…' : 'Start'}
                                                    </button>
                                                )}
                                                {(match?.status === MatchStatus.Active || match?.status === MatchStatus.Completed) && (
                                                    <button
                                                        onClick={() => setConfirmReset(match)}
                                                        disabled={isBusy}
                                                        className="text-xs bg-surface-2 hover:bg-danger-soft hover:text-danger disabled:opacity-50 text-muted border border-line-strong px-3 py-1.5 rounded-lg transition-colors">
                                                        {isBusy ? '…' : 'Reset'}
                                                    </button>
                                                )}
                                                {match && (
                                                    <button
                                                        onClick={() => navigate(`/judge/matches/${sm.matchId}`)}
                                                        className="text-xs bg-surface-2 hover:bg-hover border border-line-strong px-3 py-1.5 rounded-lg transition-colors">
                                                        View
                                                    </button>
                                                )}
                                            </div>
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
                                                <p className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">
                                                    {round.roundName}
                                                </p>
                                                <div className="flex flex-col gap-2">
                                                    {round.slots.map(slot => {
                                                        const match = slot.matchId ? matchMap.get(slot.matchId) : undefined
                                                        const isBusy = busy === slot.matchId
                                                        const p1Name = slot.player1 === 'TBD' || slot.player1 === 'BYE'
                                                            ? slot.player1
                                                            : getName(slot.player1 as string)
                                                        const p2Name = slot.player2 === 'TBD' || slot.player2 === 'BYE'
                                                            ? slot.player2
                                                            : getName(slot.player2 as string)
                                                        return (
                                                            <div key={slot.slotIndex}
                                                                className="bg-surface border border-line rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                                                                <div className="min-w-0 flex-1">
                                                                    <p className={`font-medium text-sm truncate ${
                                                                        slot.player1 === 'TBD' ? 'text-faint' : ''
                                                                    }`}>
                                                                        <span className={slot.winnerId === slot.player1 ? 'text-warning-text' : ''}>{p1Name}</span>
                                                                        <span className="text-faint mx-2">vs</span>
                                                                        <span className={slot.winnerId === slot.player2 ? 'text-warning-text' : ''}>{p2Name}</span>
                                                                    </p>
                                                                    {match && <div className="mt-0.5">{statusBadge(match)}</div>}
                                                                    {slot.winnerId && !match && (
                                                                        <p className="text-xs text-warning-text mt-0.5">
                                                                            Winner: {getName(slot.winnerId)}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    {match?.status === MatchStatus.Pending && (
                                                                        <button
                                                                            onClick={() => setConfirmStart(match)}
                                                                            disabled={isBusy}
                                                                            className="text-xs bg-accent hover:bg-accent-dark disabled:opacity-50 text-accent-fg font-semibold px-3 py-1.5 rounded-lg transition-colors">
                                                                            {isBusy ? '…' : 'Start'}
                                                                        </button>
                                                                    )}
                                                                    {(match?.status === MatchStatus.Active || match?.status === MatchStatus.Completed) && (
                                                                        <button
                                                                            onClick={() => setConfirmReset(match)}
                                                                            disabled={isBusy}
                                                                            className="text-xs bg-surface-2 hover:bg-danger-soft hover:text-danger disabled:opacity-50 text-muted border border-line-strong px-3 py-1.5 rounded-lg transition-colors">
                                                                            {isBusy ? '…' : 'Reset'}
                                                                        </button>
                                                                    )}
                                                                    {match && (
                                                                        <button
                                                                            onClick={() => navigate(`/judge/matches/${slot.matchId!}`)}
                                                                            className="text-xs bg-surface-2 hover:bg-hover border border-line-strong px-3 py-1.5 rounded-lg transition-colors">
                                                                            View
                                                                        </button>
                                                                    )}
                                                                </div>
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
            </div>

        {/* Who throws first? */}
        {confirmStart && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 animate-fade-in">
                <div className="bg-surface border border-line-strong rounded-2xl p-6 w-full max-w-sm animate-scale-in">
                    <h2 className="text-lg font-bold mb-1">Who throws first?</h2>
                    <p className="text-muted text-sm mb-5">
                        {confirmStart.players.map(pid => getName(pid)).join(' vs ')}
                    </p>
                    <div className="flex flex-col gap-3">
                        {confirmStart.players.map((pid, i) => (
                            <button key={pid}
                                onClick={() => startMatch(confirmStart, i as 0 | 1)}
                                className="bg-surface-2 hover:bg-accent hover:text-accent-fg border border-line-strong hover:border-accent rounded-xl py-4 font-semibold transition-colors">
                                {getName(pid)}
                            </button>
                        ))}
                        <button onClick={() => setConfirmStart(null)}
                            className="text-faint hover:text-fg text-sm py-2 transition-colors">
                            Cancel
                        </button>
                    </div>
                </div>
            </div>
        )}

        {confirmReset && (
            <ConfirmModal
                title="Reset match?"
                message={`Reset ${confirmReset.players.map(pid => getName(pid)).join(' vs ')}? All scores will be deleted and the match returns to upcoming.`}
                confirmLabel="Reset"
                onConfirm={() => resetMatch(confirmReset)}
                onCancel={() => setConfirmReset(null)}
            />
        )}

        {confirmAdvance && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 animate-fade-in">
                <div className="bg-surface border border-line-strong rounded-2xl p-6 w-full max-w-sm flex flex-col gap-4 animate-scale-in">
                    <div>
                        <h2 className="text-lg font-bold mb-1">Advance to Knockout?</h2>
                        <p className="text-muted text-sm">The top {t.rules.knockoutSize} players will advance. This cannot be undone.</p>
                    </div>
                    <label className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold uppercase tracking-wider text-muted">Legs to win (knockout)</span>
                        <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            placeholder={String(t.rules.knockoutLegsToWin)}
                            value={koLegsInput}
                            onChange={e => setKoLegsInput(e.target.value)}
                            className="bg-surface-2 border border-line-strong rounded-xl px-4 py-3 text-fg placeholder-gray-500 outline-none focus:border-line-strong transition-colors"
                        />
                    </label>
                    <div className="flex gap-3">
                        <button onClick={() => setConfirmAdvance(false)}
                            className="flex-1 bg-surface-2 hover:bg-hover text-fg font-semibold text-sm py-2.5 rounded-xl transition-colors">
                            Cancel
                        </button>
                        <button onClick={advanceToKnockout}
                            className="flex-1 bg-warning hover:bg-warning text-accent-fg font-semibold text-sm py-2.5 rounded-xl transition-colors">
                            Advance
                        </button>
                    </div>
                </div>
            </div>
        )}

        {confirmComplete && (
            <ConfirmModal
                title="Complete tournament?"
                message="Manually mark this tournament as completed. This cannot be undone."
                confirmLabel="Complete"
                onConfirm={completeTournament}
                onCancel={() => setConfirmComplete(false)}
            />
        )}
        </div>
    )
}
