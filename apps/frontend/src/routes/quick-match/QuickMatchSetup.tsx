import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import http from '../../api/client'
import type { Match, Player } from '@dart/shared'
import BackButton from '../../components/ui/BackButton'
import CreatePlayerModal from '../../components/ui/CreatePlayerModal'

type Step = 'players' | 'settings' | 'order'

interface Settings {
    startingScore: 301 | 501 | 701
    doubleIn: boolean
    doubleOut: boolean
    legsToWin: number
    setsToWin: number
}

function Stepper({
    value,
    min,
    onChange,
}: {
    value: number
    min: number
    onChange: (v: number) => void
}) {
    return (
        <div className="flex items-center gap-3">
            <button
                onClick={() => onChange(Math.max(min, value - 1))}
                className="w-9 h-9 rounded-xl bg-surface-2 hover:bg-hover border border-line-strong text-fg font-bold flex items-center justify-center transition-colors">
                −
            </button>
            <span className="text-fg font-bold text-lg w-6 text-center tabular-nums">{value}</span>
            <button
                onClick={() => onChange(value + 1)}
                className="w-9 h-9 rounded-xl bg-surface-2 hover:bg-hover border border-line-strong text-fg font-bold flex items-center justify-center transition-colors">
                +
            </button>
        </div>
    )
}

export default function QuickMatchSetup() {
    const navigate = useNavigate()
    const [step, setStep] = useState<Step>('players')
    const [allPlayers, setAllPlayers] = useState<Player[]>([])
    const [selectedIds, setSelectedIds] = useState<string[]>([])
    const [settings, setSettings] = useState<Settings>({
        startingScore: 501,
        doubleIn: false,
        doubleOut: true,
        legsToWin: 2,
        setsToWin: 0,
    })
    const [orderedPlayers, setOrderedPlayers] = useState<Player[]>([])
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [showCreatePlayer, setShowCreatePlayer] = useState(false)

    useEffect(() => {
        http.get<Player[]>('/players')
            .then(r => setAllPlayers(r.data))
            .catch(() => {})
    }, [])

    function togglePlayer(id: string) {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        )
    }

    function onPlayerCreated(player: Player) {
        setAllPlayers(prev => [...prev, player])
        setSelectedIds(prev => [...prev, player._id])
        setShowCreatePlayer(false)
    }

    function proceedToSettings() {
        const players = allPlayers.filter(p => selectedIds.includes(p._id))
        setOrderedPlayers(players)
        setStep('settings')
    }

    function proceedToOrder() {
        setStep('order')
    }

    function moveUp(index: number) {
        if (index === 0) return
        setOrderedPlayers(prev => {
            const next = [...prev]
            ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
            return next
        })
    }

    function moveDown(index: number) {
        setOrderedPlayers(prev => {
            if (index >= prev.length - 1) return prev
            const next = [...prev]
            ;[next[index], next[index + 1]] = [next[index + 1], next[index]]
            return next
        })
    }

    function randomOrder() {
        setOrderedPlayers(prev => {
            const next = [...prev]
            for (let i = next.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1))
                ;[next[i], next[j]] = [next[j], next[i]]
            }
            return next
        })
    }

    async function startMatch() {
        setSubmitting(true)
        setError('')
        try {
            const res = await http.post<Match>('/matches/quick', {
                players: orderedPlayers.map(p => p._id),
                startingScore: settings.startingScore,
                doubleIn: settings.doubleIn,
                doubleOut: settings.doubleOut,
                legsToWin: settings.legsToWin,
                setsToWin: settings.setsToWin,
            })
            navigate(`/judge/matches/${res.data._id}`)
        } catch {
            setError('Failed to create match. Please try again.')
            setSubmitting(false)
        }
    }

    // Step 1 — Player selection
    if (step === 'players') {
        return (
            <div className="min-h-screen bg-bg text-fg flex flex-col">
                <div className="bg-surface border-b border-line px-4 pb-4"
                    style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
                    <div className="mb-3"><BackButton to="/quick-match" label="Quick Match" /></div>
                    <h1 className="text-xl font-bold">New Quick Match</h1>
                    <p className="text-muted text-xs mt-1">Step 1 of 3 — Select players</p>
                </div>

                <div className="flex-1 p-4 flex flex-col gap-3 overflow-y-auto">
                    <button
                        onClick={() => setShowCreatePlayer(true)}
                        className="w-full bg-surface hover:bg-surface-2 border border-dashed border-line-strong hover:border-line-strong text-muted hover:text-fg font-medium py-3 rounded-2xl text-sm transition-colors">
                        + New Player
                    </button>
                    {allPlayers.length === 0 ? (
                        <p className="text-muted text-sm text-center mt-4">No players yet — create one above</p>
                    ) : (
                        allPlayers.map(player => {
                            const selected = selectedIds.includes(player._id)
                            return (
                                <button
                                    key={player._id}
                                    onClick={() => togglePlayer(player._id)}
                                    className={`flex items-center gap-3 p-4 rounded-2xl border transition-colors text-left ${
                                        selected
                                            ? 'bg-surface-2 border-line-strong ring-1 ring-line-strong'
                                            : 'bg-surface border-line hover:border-line-strong'
                                    }`}>
                                    <div
                                        className="w-3 h-3 rounded-full flex-shrink-0"
                                        style={{ backgroundColor: player.avatarColor }}
                                    />
                                    <span className="font-semibold text-sm flex-1">{player.name}</span>
                                    {selected && (
                                        <span className="text-muted text-xs">
                                            #{selectedIds.indexOf(player._id) + 1}
                                        </span>
                                    )}
                                </button>
                            )
                        })
                    )}
                </div>

                <div className="p-4 border-t border-line">
                    <button
                        onClick={proceedToSettings}
                        disabled={selectedIds.length < 2}
                        className="w-full bg-accent hover:bg-accent-dark disabled:opacity-30 text-accent-fg font-semibold py-4 rounded-2xl text-base transition-colors">
                        Continue ({selectedIds.length} selected)
                    </button>
                </div>
                {showCreatePlayer && (
                    <CreatePlayerModal
                        onClose={() => setShowCreatePlayer(false)}
                        onCreated={onPlayerCreated}
                    />
                )}
            </div>
        )
    }

    // Step 2 — Settings
    if (step === 'settings') {
        return (
            <div className="min-h-screen bg-bg text-fg flex flex-col">
                <div className="bg-surface border-b border-line px-4 pb-4"
                    style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
                    <div className="mb-3"><BackButton to="/quick-match" label="Quick Match" /></div>
                    <h1 className="text-xl font-bold">New Quick Match</h1>
                    <p className="text-muted text-xs mt-1">Step 2 of 3 — Settings</p>
                </div>

                <div className="flex-1 p-4 flex flex-col gap-5 overflow-y-auto">
                    {/* Starting score */}
                    <div>
                        <p className="text-sm font-semibold text-fg mb-2">Mode</p>
                        <div className="grid grid-cols-3 gap-2">
                            {([301, 501, 701] as const).map(score => (
                                <button
                                    key={score}
                                    onClick={() => setSettings(s => ({ ...s, startingScore: score }))}
                                    className={`py-3 rounded-xl font-bold text-sm border transition-colors ${
                                        settings.startingScore === score
                                            ? 'bg-accent text-accent-fg border-accent'
                                            : 'bg-surface border-line text-fg hover:border-line-strong'
                                    }`}>
                                    {score}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Double In */}
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-semibold text-fg">Double In</p>
                            <p className="text-xs text-faint mt-0.5">Start scoring on a double</p>
                        </div>
                        <button
                            onClick={() => setSettings(s => ({ ...s, doubleIn: !s.doubleIn }))}
                            className={`w-12 h-6 rounded-full border transition-colors relative ${
                                settings.doubleIn
                                    ? 'bg-accent border-accent'
                                    : 'bg-surface-2 border-line-strong'
                            }`}>
                            <span className={`absolute top-0.5 w-5 h-5 rounded-full transition-all ${
                                settings.doubleIn
                                    ? 'left-6 bg-bg'
                                    : 'left-0.5 bg-faint'
                            }`} />
                        </button>
                    </div>

                    {/* Double Out */}
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-semibold text-fg">Double Out</p>
                            <p className="text-xs text-faint mt-0.5">Must finish on a double</p>
                        </div>
                        <button
                            onClick={() => setSettings(s => ({ ...s, doubleOut: !s.doubleOut }))}
                            className={`w-12 h-6 rounded-full border transition-colors relative ${
                                settings.doubleOut
                                    ? 'bg-accent border-accent'
                                    : 'bg-surface-2 border-line-strong'
                            }`}>
                            <span className={`absolute top-0.5 w-5 h-5 rounded-full transition-all ${
                                settings.doubleOut
                                    ? 'left-6 bg-bg'
                                    : 'left-0.5 bg-faint'
                            }`} />
                        </button>
                    </div>

                    {/* Legs to win */}
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-semibold text-fg">Legs to win</p>
                        </div>
                        <Stepper
                            value={settings.legsToWin}
                            min={1}
                            onChange={v => setSettings(s => ({ ...s, legsToWin: v }))}
                        />
                    </div>

                    {/* Sets to win */}
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-semibold text-fg">Sets to win</p>
                            <p className="text-xs text-faint mt-0.5">0 = legs only (no sets)</p>
                        </div>
                        <Stepper
                            value={settings.setsToWin}
                            min={0}
                            onChange={v => setSettings(s => ({ ...s, setsToWin: v }))}
                        />
                    </div>
                </div>

                <div className="p-4 border-t border-line flex gap-3">
                    <button
                        onClick={() => setStep('players')}
                        className="flex-1 bg-surface hover:bg-surface-2 border border-line text-fg font-semibold py-4 rounded-2xl text-base transition-colors">
                        Back
                    </button>
                    <button
                        onClick={proceedToOrder}
                        className="flex-1 bg-accent hover:bg-accent-dark text-accent-fg font-semibold py-4 rounded-2xl text-base transition-colors">
                        Continue
                    </button>
                </div>
            </div>
        )
    }

    // Step 3 — Player order
    return (
        <div className="min-h-screen bg-bg text-fg flex flex-col">
            <div className="bg-surface border-b border-line px-4 pb-4"
                style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
                <div className="mb-3"><BackButton to="/quick-match" label="Quick Match" /></div>
                <h1 className="text-xl font-bold">New Quick Match</h1>
                <p className="text-muted text-xs mt-1">Step 3 of 3 — Player order</p>
            </div>

            <div className="flex-1 p-4 flex flex-col gap-3">
                <button
                    onClick={randomOrder}
                    className="bg-surface hover:bg-surface-2 border border-line hover:border-line-strong text-fg font-semibold py-3 rounded-xl text-sm transition-colors">
                    Random Order
                </button>

                <div className="flex flex-col gap-2 mt-1">
                    {orderedPlayers.map((player, index) => (
                        <div
                            key={player._id}
                            className="flex items-center gap-3 bg-surface border border-line rounded-2xl px-4 py-3">
                            <span className="text-muted text-sm font-bold w-5 text-center">{index + 1}</span>
                            <div
                                className="w-3 h-3 rounded-full flex-shrink-0"
                                style={{ backgroundColor: player.avatarColor }}
                            />
                            <span className="flex-1 font-semibold text-sm">{player.name}</span>
                            <div className="flex gap-1">
                                <button
                                    onClick={() => moveUp(index)}
                                    disabled={index === 0}
                                    className="w-8 h-8 rounded-lg bg-surface-2 hover:bg-hover disabled:opacity-20 border border-line-strong text-fg text-xs flex items-center justify-center transition-colors">
                                    ↑
                                </button>
                                <button
                                    onClick={() => moveDown(index)}
                                    disabled={index === orderedPlayers.length - 1}
                                    className="w-8 h-8 rounded-lg bg-surface-2 hover:bg-hover disabled:opacity-20 border border-line-strong text-fg text-xs flex items-center justify-center transition-colors">
                                    ↓
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="bg-surface border border-line rounded-2xl p-3 mt-1">
                    <p className="text-xs text-muted text-center">
                        {settings.startingScore} · {settings.legsToWin} legs
                        {settings.setsToWin > 0 ? ` · ${settings.setsToWin} sets` : ''}
                        {settings.doubleIn ? ' · DI' : ''}
                        {settings.doubleOut ? ' · DO' : ''}
                    </p>
                </div>
            </div>

            {error && <p className="text-danger text-center text-xs px-4 py-2">{error}</p>}

            <div className="p-4 border-t border-line flex gap-3">
                <button
                    onClick={() => setStep('settings')}
                    className="flex-1 bg-surface hover:bg-surface-2 border border-line text-fg font-semibold py-4 rounded-2xl text-base transition-colors">
                    Back
                </button>
                <button
                    onClick={startMatch}
                    disabled={submitting}
                    className="flex-1 bg-accent hover:bg-accent-dark disabled:opacity-50 text-accent-fg font-semibold py-4 rounded-2xl text-base transition-colors">
                    {submitting ? 'Starting…' : 'Start Match'}
                </button>
            </div>
        </div>
    )
}
