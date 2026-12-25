import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import http from '../../api/client'
import { socket } from '../../socket/socket.client'
import type { Match } from '@dart/shared'
import { EVENTS } from '@dart/shared'
import { serverMessage } from '../../api/serverMessage'
import JudgeForm from '../../components/ui/JudgeForm'
import { useJudge } from '../../hooks/useJudge'
import PageHeader from '../../components/ui/PageHeader'
import { ConfirmDialog } from '../../components/ui/Dialog'
import ThrowFirstDialog from '../../components/ui/ThrowFirstDialog'
import { useOnReconnect } from '../../socket/useOnReconnect'
import { usePlayers } from '../../hooks/usePlayers'

export default function MatchSelect() {
    const navigate = useNavigate()
    const [pending, setPending] = useState<Match[]>([])
    const [active, setActive] = useState<Match[]>([])
    const [claims, setClaims] = useState<Record<string, string>>({})
    const [busy, setBusy] = useState<string | null>(null)
    const [error, setError] = useState('')
    const [confirmStart, setConfirmStart] = useState<Match | null>(null)
    const [confirmReset, setConfirmReset] = useState<Match | null>(null)
    const { getName } = usePlayers()
    const judge = useJudge()
    const [renaming, setRenaming] = useState(false)
    const needsName = !judge.signedIn || renaming

    async function fetchMatches() {
        const [pendingRes, activeRes] = await Promise.all([
            http.get<Match[]>('/matches?status=pending&isQuickMatch=false'),
            http.get<Match[]>('/matches?status=active&isQuickMatch=false'),
        ])
        setPending(pendingRes.data)
        setActive(activeRes.data)
    }

    useOnReconnect(() => {
        socket.emit(EVENTS.SUBSCRIBE_JUDGES)
        fetchMatches()
    })

    useEffect(() => {
        fetchMatches()
        if (!socket.connected) socket.connect()
        socket.emit(EVENTS.SUBSCRIBE_JUDGES)

        const refresh = () => fetchMatches()
        socket.on(EVENTS.JUDGE_CLAIMS_UPDATED, setClaims)
        socket.on(EVENTS.MATCH_STARTED, refresh)
        socket.on(EVENTS.MATCH_RESET, refresh)
        socket.on(EVENTS.MATCH_ENDED, refresh)

        return () => {
            socket.off(EVENTS.JUDGE_CLAIMS_UPDATED, setClaims)
            socket.off(EVENTS.MATCH_STARTED, refresh)
            socket.off(EVENTS.MATCH_RESET, refresh)
            socket.off(EVENTS.MATCH_ENDED, refresh)
        }
    }, [])

    async function startMatch(match: Match, startingPlayerIndex: 0 | 1) {
        setBusy(match._id)
        setConfirmStart(null)
        setError('')
        try {
            await http.post(`/matches/${match._id}/start`, { startingPlayerIndex })
            navigate(`/judge/matches/${match._id}`)
        } catch (e) {
            setError(serverMessage(e, 'Could not start the match'))
            setBusy(null)
            fetchMatches()
        }
    }

    async function resetMatch(match: Match) {
        setBusy(match._id)
        setConfirmReset(null)
        setError('')
        try {
            await http.post(`/matches/${match._id}/reset`)
            await fetchMatches()
        } catch (e) {
            setError(serverMessage(e, 'Could not reset the match'))
        } finally {
            setBusy(null)
        }
    }

    const matchLabel = (m: Match) => m.players.map(id => getName(id)).join(' vs ')

    const hasPending = !needsName && pending.length > 0
    const hasActive = !needsName && active.length > 0

    const names = (m: Match) => (
        <span className="min-w-0">
            <span className="block font-semibold">{matchLabel(m)}</span>
            {m.board && <span className="block text-muted">Board {m.board}</span>}
        </span>
    )

    return (
        <div className="min-h-screen bg-bg text-fg">
            <PageHeader title="Select match" back="/" backLabel="Home" />
            <main className="max-w-lg mx-auto p-4 flex flex-col gap-6">
                {error && <p className="text-danger" role="alert">{error}</p>}
                {needsName ? (
                    <JudgeForm name={judge.name} pin={judge.pin} pinRequired={judge.pinRequired} onSave={(name, pin) => { judge.save(name, pin); setRenaming(false) }} />
                ) : (
                    <p className="flex items-center justify-between gap-3 text-muted">
                        <span className="truncate">Judging as {judge.name}</span>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setRenaming(true)}>Change</button>
                    </p>
                )}
                {!needsName && !hasPending && !hasActive && <p className="card p-8 text-center text-muted">No matches available right now</p>}

                {hasPending && (
                    <section className="flex flex-col gap-2">
                        <h2 className="font-bold">Upcoming</h2>
                        {pending.map(m => (
                            <div key={m._id} className="card flex items-center justify-between gap-4">
                                {names(m)}
                                <button type="button" onClick={() => setConfirmStart(m)} disabled={busy === m._id}
                                    className="btn btn-primary shrink-0">
                                    {busy === m._id ? 'Starting…' : 'Start'}
                                </button>
                            </div>
                        ))}
                    </section>
                )}

                {hasActive && (
                    <section className="flex flex-col gap-2">
                        <h2 className="font-bold">Live</h2>
                        {active.map(m => {
                            const claimed = !!claims[m._id]
                            return (
                                <div key={m._id} className="card flex items-center justify-between gap-3">
                                    <button type="button" disabled={claimed} onClick={() => navigate(`/judge/matches/${m._id}`)}
                                        className="flex-1 min-w-0 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-50">
                                        {names(m)}
                                    </button>
                                    <span className={`badge shrink-0 ${claimed ? '' : 'badge-success'}`}>{claimed ? 'In use' : 'Live'}</span>
                                    <button type="button" onClick={() => setConfirmReset(m)} disabled={busy === m._id}
                                        className="btn btn-danger btn-sm shrink-0">
                                        Reset
                                    </button>
                                </div>
                            )
                        })}
                    </section>
                )}
            </main>

            {confirmStart && (
                <ThrowFirstDialog players={confirmStart.players} getName={getName}
                    onPick={i => startMatch(confirmStart, i)} onCancel={() => setConfirmStart(null)} />
            )}

            {confirmReset && (
                <ConfirmDialog title="Reset match?" confirmLabel="Reset"
                    onConfirm={() => resetMatch(confirmReset)} onCancel={() => setConfirmReset(null)}>
                    <p>All scores of {matchLabel(confirmReset)} will be deleted and the match returns to upcoming.</p>
                </ConfirmDialog>
            )}
        </div>
    )
}
