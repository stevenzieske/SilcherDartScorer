import { useJudge } from '../../hooks/useJudge'
import { dropJudgePin } from '../../api/judgePin'
import JudgeForm from '../../components/ui/JudgeForm'
import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import http from '../../api/client'
import { useMatchStore } from '../../stores/match.store'
import { useMatchSocket } from '../../socket/useMatchSocket'
import { socket } from '../../socket/socket.client'
import { EVENTS, buildCheckoutDisplay, scoreFromNotation, countTurns, isDoubleNotation, isTurnTerminal as isTurnTerminalShared } from '@dart/shared'
import type { Match, MatchState } from '@dart/shared'
import PageHeader from '../../components/ui/PageHeader'
import { CheckoutBar, DartSlots, ScorePanel } from '../../components/ui/MatchBoard'
import Loading from '../../components/ui/Loading'
import { serverMessage } from '../../api/serverMessage'
import { useOnReconnect } from '../../socket/useOnReconnect'
import { usePlayers } from '../../hooks/usePlayers'

const JUDGE_ID = `judge-${Math.random().toString(36).slice(2, 8)}`
type Modifier = 'Double' | 'Triple'

const VALUES = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]


/** Changes whenever the server has recorded another turn. */
const turnKey = (s: MatchState | null) =>
    s && JSON.stringify([s.status, s.currentLeg.legNumber, s.currentLeg.turns.length, s.legsWon, s.setsWon])

export default function JudgeMatch() {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const store = useMatchStore()
    // The store outlives the screen: ignore what belongs to the previous match
    const matchState = store.matchState?.matchId === id ? store.matchState : null
    const inProgress = store.inProgress?.matchId === id ? store.inProgress : null
    const [match, setMatch] = useState<Match | null>(null)
    const [modifier, setModifier] = useState<Modifier | null>(null)
    const [pendingDarts, setPendingDarts] = useState<string[]>([])
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState('')
    // Set while a turn could not be sent: the match as it was then
    const [unsent, setUnsent] = useState<{ before: string | null; turn: number } | null>(null)
    // Set while another judge holds this match
    const [refused, setRefused] = useState(false)
    const judge = useJudge()
    const { signedIn } = judge
    const { getName } = usePlayers()
    const playerScrollRef = useRef<HTMLDivElement>(null)
    const playerPanelRefs = useRef<(HTMLDivElement | null)[]>([])

    useMatchSocket(id!)

    function claim() {
        socket.emit(EVENTS.JUDGE_CLAIM_MATCH, { matchId: id!, judgeId: JUDGE_ID, judgeName: judge.name, pin: judge.pin }, res => {
            if (res.reason === 'pin') return dropJudgePin()
            if (res.reason === 'locked') return setError('Too many wrong PINs. Wait five minutes.')
            setRefused(!res.ok)
        })
    }

    useOnReconnect(() => {
        if (match && !match.isQuickMatch && signedIn) claim()
    })

    useEffect(() => {
        http.get<Match>(`/matches/${id}`).then(r => setMatch(r.data))
    }, [id])

    useEffect(() => {
        const removed = (data: { matchId: string }) => {
            if (data.matchId === id) navigate('/', { replace: true, state: { removed: true } })
        }
        socket.on(EVENTS.JUDGE_REMOVED, removed)
        return () => { socket.off(EVENTS.JUDGE_REMOVED, removed) }
    }, [id])

    // Only claim/release for non-quick matches
    useEffect(() => {
        if (!match) return
        if (!match.isQuickMatch && signedIn) {
            claim()
            return () => { socket.emit(EVENTS.JUDGE_RELEASE_MATCH, { matchId: id! }) }
        }
    }, [id, match?.isQuickMatch, signedIn, judge.name, judge.pin])


    const leg = matchState?.currentLeg
    const currentPlayerIndex = leg?.currentPlayerIndex ?? 0
    const currentPlayerId = match?.players[currentPlayerIndex] ?? ''
    const remaining = leg?.remaining[currentPlayerIndex] ?? 0
    const doubleIn = matchState?.rules.doubleIn ?? false
    const doubleOut = matchState?.rules.doubleOut ?? true
    const setsToWin = matchState?.rules.setsToWin ?? 0

    const rules = {
        startingScore: matchState?.rules.startingScore ?? 501,
        legsToWin: matchState?.rules.legsToWin ?? 2,
        doubleIn: matchState?.rules.doubleIn ?? false,
        doubleOut: matchState?.rules.doubleOut ?? true,
        setsToWin,
    }

    useEffect(() => {
        const container = playerScrollRef.current
        const panel = playerPanelRefs.current[currentPlayerIndex]
        if (!container || !panel) return
        const containerLeft = container.getBoundingClientRect().left
        const panelLeft = panel.getBoundingClientRect().left
        const scrollTarget = container.scrollLeft + panelLeft - containerLeft
            - (container.clientWidth / 2) + (panel.clientWidth / 2)
        container.scrollTo({ left: scrollTarget, behavior: 'smooth' })
    }, [currentPlayerIndex, pendingDarts.length, inProgress?.dartIndex])

    // The socket can report the turn as saved although its request failed
    if (unsent?.before && turnKey(matchState) !== unsent.before) {
        setUnsent(null)
        setPendingDarts([])
    }

    async function submitTurn(darts: string[], turn = matchState ? countTurns(matchState) : 0) {
        setSubmitting(true)
        setError('')
        setUnsent(null)
        const before = turnKey(matchState)
        try {
            await http.post(`/matches/${id}/throw`, { judgeId: JUDGE_ID, darts, expectedTurn: turn, ...rules })
            setPendingDarts([])
        } catch (e) {
            try {
                if ((e as { response?: { status: number } }).response?.status !== 409) throw e
                // The server has a turn here already: either this one, sent before, or someone else's
                const fresh = await fetchState()
                const saved = [...fresh.previousLegs, fresh.currentLeg].flatMap(l => l.turns)[turn]
                setPendingDarts([])
                if (saved?.darts.map(d => d.notation).join() !== darts.join()) {
                    setError('The match changed. Check the score and enter the turn again')
                }
            } catch {
                setUnsent({ before, turn })
            }
        } finally {
            setSubmitting(false)
        }
    }

    function throwDart(notation: string) {
        if (pendingDarts.length >= 3 || submitting || unsent) return
        const newDarts = [...pendingDarts, notation]
        const dartObjects = newDarts.map(n => ({ notation: n, score: scoreFromNotation(n) }))
        socket.emit(EVENTS.DART_THROWN, { matchId: id!, darts: dartObjects, playerId: currentPlayerId, remainingBefore: remaining })
        setPendingDarts(newDarts)
        setModifier(null)
        if (isTurnTerminalShared(newDarts, remaining, doubleOut, doubleIn, matchState?.rules.startingScore ?? 501)) {
            submitTurn(newDarts)
        }
    }

    async function fetchState() {
        const { data } = await http.get<MatchState>(`/matches/${id}/state`)
        useMatchStore.setState({ matchState: data, inProgress: null })
        return data
    }

    // A request can fail after the server saved the turn; sending it again would count it twice
    async function alreadySaved(): Promise<boolean> {
        const data = await fetchState()
        if (!unsent?.before || turnKey(data) === unsent.before) return false
        setPendingDarts([])
        setUnsent(null)
        return true
    }

    async function undoLast() {
        setError('')
        if (unsent) {
            try {
                if (await alreadySaved()) return
            } catch {
                return
            }
            setUnsent(null)
        }
        if (pendingDarts.length > 0) {
            const newDarts = pendingDarts.slice(0, -1)
            const dartObjects = newDarts.map(n => ({ notation: n, score: scoreFromNotation(n) }))
            socket.emit(EVENTS.DART_THROWN, { matchId: id!, darts: dartObjects, playerId: currentPlayerId, remainingBefore: remaining })
            setPendingDarts(newDarts)
            return
        }
        try {
            const res = await http.post<{ undoneNotations: string[] }>(`/matches/${id}/undo`, rules)
            setPendingDarts(res.data.undoneNotations)
            // Undoing a winning dart can move the match to another board
            http.get<Match>(`/matches/${id}`).then(r => setMatch(r.data)).catch(() => {})
        } catch (e) {
            setError(serverMessage(e, 'Nothing to undo'))
        }
    }

    if (!match) return <Loading />

    if (!match.isQuickMatch && !signedIn) return (
        <div className="min-h-screen bg-bg text-fg">
            <PageHeader title="Judge a match" back="/judge" backLabel="Match list" />
            <main className="max-w-lg mx-auto p-4"><JudgeForm name={judge.name} pin={judge.pin} pinRequired={judge.pinRequired} onSave={judge.save} /></main>
        </div>
    )

    const turns = leg?.turns ?? []
    const disabled = pendingDarts.length >= 3 || submitting || unsent !== null || refused

    const startingScore = matchState?.rules.startingScore ?? 501

    // inProgress from another judge — use it only when this judge hasn't started entering darts
    const hasInProgress = !!inProgress && pendingDarts.length === 0
    const displayDarts = hasInProgress
        ? inProgress!.dartsThrown.map(d => d.notation)
        : pendingDarts

    // When doubleIn is active and the player hasn't doubled in yet (remaining === startingScore),
    // darts before the first double score 0 — don't subtract their face value from the display.
    const liveRemaining = hasInProgress
        ? inProgress!.runningRemaining
        : (() => {
            if (doubleIn && remaining === startingScore) {
                const firstDoubleIdx = pendingDarts.findIndex(n => isDoubleNotation(n))
                if (firstDoubleIdx === -1) return remaining
                return pendingDarts.slice(firstDoubleIdx).reduce((rem, n) => rem - scoreFromNotation(n), remaining)
            }
            return pendingDarts.reduce((rem, n) => rem - scoreFromNotation(n), remaining)
        })()

    const checkoutHint = buildCheckoutDisplay(remaining, displayDarts, liveRemaining, doubleOut)

    // Bull button: 25 normally, DBULL (50) when Double active
    const bullNotation = modifier === 'Double' ? 'BULL' : '25'
    const bullLabel = modifier === 'Double' ? 'DBull' : 'Bull'
    const bullSub = modifier === 'Double' ? '50' : '25'

    const winnerName = matchState?.winnerId ? getName(matchState.winnerId) : ''

    const backTo = match.isQuickMatch ? '/quick-match' : '/judge'

    return (
        <div className="h-[100dvh] overflow-hidden bg-bg text-fg flex flex-col">
            {matchState?.status === 'match_complete' && matchState.winnerId && (
                <div className="fixed inset-0 bg-bg flex flex-col items-center justify-center z-50 gap-10 px-8 animate-fade-in">
                    <div className="text-center">
                        <p className="badge badge-success mb-4">Match complete</p>
                        <p className="text-4xl font-bold mb-2">{winnerName}</p>
                        <p className="text-muted">wins the match</p>
                    </div>
                    <div className="flex flex-col gap-3 w-full max-w-xs">
                        <button type="button" onClick={() => navigate(backTo)} className="btn btn-primary btn-block text-lg">
                            Confirm and continue
                        </button>
                        <button type="button" onClick={undoLast} disabled={submitting || refused} className="btn btn-danger btn-block">
                            Undo last throw
                        </button>
                    </div>
                </div>
            )}

            <PageHeader back={backTo} backLabel={match.isQuickMatch ? 'Quick match' : 'Match list'}
                title={`Leg ${leg?.legNumber ?? 1}${match.board != null ? ` · Board ${match.board}` : ''}`}>
                {doubleIn && remaining === startingScore && <span className="badge badge-warning">Double in</span>}
            </PageHeader>

            <div ref={playerScrollRef} className="overflow-x-auto px-3 py-3 bg-surface border-b border-line shrink-0">
                <div className="flex gap-2 min-w-max justify-center w-full">
                    {match.players.map((p, i) => {
                        const active = i === currentPlayerIndex
                        const displayScore = active && (pendingDarts.length > 0 || hasInProgress)
                            ? liveRemaining
                            : (leg?.remaining[i] ?? '—')
                        return (
                            <ScorePanel key={p} ref={el => { playerPanelRefs.current[i] = el }} playerId={p} turns={turns}
                                name={getName(p)} score={displayScore} active={active}
                                legs={`${(setsToWin > 0 ? matchState?.legsWonInSet : matchState?.legsWon)?.[i] ?? 0}/${matchState?.rules.legsToWin ?? match.ruleLegsToWin ?? '?'}`}
                                sets={setsToWin > 0 ? matchState?.setsWon[i] ?? 0 : undefined} />
                        )
                    })}
                </div>
            </div>

            <CheckoutBar hint={checkoutHint} fallback={`${getName(currentPlayerId)}'s turn`} />
            <DartSlots darts={displayDarts} />

            {refused && (
                <div className="note note-danger mx-3 mt-2 flex items-center justify-between gap-3" role="alert">
                    <span>Another judge is scoring this match.</span>
                    <button type="button" className="btn btn-outline" onClick={claim}>Check again</button>
                </div>
            )}
            {unsent && (
                <div className="note note-danger mx-3 mt-2 flex items-center justify-between gap-3" role="alert">
                    <span>Turn not saved. Check the connection.</span>
                    <button type="button" className="btn btn-outline" onClick={() => submitTurn(pendingDarts, unsent.turn)} disabled={submitting}>Retry</button>
                </div>
            )}
            {error && <p className="text-danger text-center px-4 py-1" role="alert">{error}</p>}

            <div className="px-3 pt-2">
                <div className="segments segments-block">
                    {(['Double', 'Triple'] as const).map(m => (
                        <button key={m} type="button" className="segment" aria-pressed={modifier === m}
                            onClick={() => setModifier(prev => prev === m ? null : m)}>
                            {m}
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex-1 min-h-0 px-3 pt-2" style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }}>
                <div className="grid grid-cols-5 gap-1 h-full" style={{ gridTemplateRows: 'repeat(5, 1fr)' }}>
                    {VALUES.map(v => {
                        const label = modifier === 'Double' ? `D${v}` : modifier === 'Triple' ? `T${v}` : `${v}`
                        return (
                            <button key={v} type="button" onClick={() => throwDart(label)} disabled={disabled}
                                className="btn btn-secondary min-h-0 text-lg">
                                {label}
                            </button>
                        )
                    })}
                    <button type="button" onClick={() => throwDart(bullNotation)} disabled={disabled}
                        className="btn btn-secondary min-h-0 col-span-2 flex-col gap-0">
                        <span>{bullLabel}</span>
                        <span className="text-xs font-normal text-muted">{bullSub}</span>
                    </button>
                    <button type="button" onClick={undoLast} disabled={refused} className="btn btn-danger min-h-0">Undo</button>
                    <button type="button" onClick={() => throwDart('MISS')} disabled={disabled}
                        className="btn btn-secondary min-h-0 col-span-2">
                        Miss
                    </button>
                </div>
            </div>
        </div>
    )
}
