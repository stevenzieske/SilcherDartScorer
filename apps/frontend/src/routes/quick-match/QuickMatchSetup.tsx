import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import http from '../../api/client'
import type { Match, Player } from '@dart/shared'
import PageHeader from '../../components/ui/PageHeader'
import Switch from '../../components/ui/Switch'
import ScorePicker from '../../components/ui/ScorePicker'
import PlayerSelectRow from '../../components/ui/PlayerSelectRow'
import { ArrowDown, ArrowUp } from 'lucide-react'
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
            <button type="button" className="btn btn-outline btn-icon" aria-label="Decrease"
                onClick={() => onChange(Math.max(min, value - 1))}>−</button>
            <span className="font-bold text-lg w-6 text-center tabular-nums">{value}</span>
            <button type="button" className="btn btn-outline btn-icon" aria-label="Increase"
                onClick={() => onChange(value + 1)}>+</button>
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

    const screen = (stepText: string, content: React.ReactNode, footer: React.ReactNode) => (
        <div className="min-h-screen bg-bg text-fg flex flex-col">
            <PageHeader title="New quick match" back="/quick-match" backLabel="Quick match" />
            <main className="flex-1 w-full max-w-lg mx-auto p-4 flex flex-col gap-3">
                <p className="text-muted">{stepText}</p>
                {content}
            </main>
            <div className="sticky bottom-0 bg-bg border-t border-line p-3">
                <div className="max-w-lg mx-auto flex gap-2">{footer}</div>
            </div>
        </div>
    )

    // Step 1 — Player selection
    if (step === 'players') {
        return (
            <>
                {screen('Step 1 of 3: select players', <>
                    <button type="button" onClick={() => setShowCreatePlayer(true)} className="btn btn-outline btn-block">New player</button>
                    {allPlayers.length === 0 ? (
                        <p className="text-muted text-center mt-4">No players yet. Create one above.</p>
                    ) : (
                        allPlayers.map(player => {
                            const selected = selectedIds.includes(player._id)
                            return (
                                <PlayerSelectRow key={player._id} player={player} selected={selected} onToggle={() => togglePlayer(player._id)}>
                                    <span className="badge badge-accent">#{selectedIds.indexOf(player._id) + 1}</span>
                                </PlayerSelectRow>
                            )
                        })
                    )}
                </>,
                <button type="button" onClick={proceedToSettings} disabled={selectedIds.length < 2} className="btn btn-primary btn-block py-3">
                    Continue ({selectedIds.length} selected)
                </button>)}
                {showCreatePlayer && (
                    <CreatePlayerModal onClose={() => setShowCreatePlayer(false)} onCreated={onPlayerCreated} />
                )}
            </>
        )
    }

    // Step 2 — Settings
    if (step === 'settings') {
        return screen('Step 2 of 3: rules', <>
            <ScorePicker value={settings.startingScore} onChange={startingScore => setSettings(s => ({ ...s, startingScore }))} />
            <Switch label="Double in" hint="Start scoring on a double" checked={settings.doubleIn}
                onChange={doubleIn => setSettings(s => ({ ...s, doubleIn }))} />
            <Switch label="Double out" hint="Must finish on a double" checked={settings.doubleOut}
                onChange={doubleOut => setSettings(s => ({ ...s, doubleOut }))} />
            <div className="flex items-center justify-between">
                <p className="font-semibold">Legs to win</p>
                <Stepper value={settings.legsToWin} min={1} onChange={v => setSettings(s => ({ ...s, legsToWin: v }))} />
            </div>
            <div className="flex items-center justify-between">
                <div>
                    <p className="font-semibold">Sets to win</p>
                    <p className="field-hint">0 = legs only (no sets)</p>
                </div>
                <Stepper value={settings.setsToWin} min={0} onChange={v => setSettings(s => ({ ...s, setsToWin: v }))} />
            </div>
        </>, <>
            <button type="button" onClick={() => setStep('players')} className="btn btn-outline flex-1">Back</button>
            <button type="button" onClick={proceedToOrder} className="btn btn-primary flex-1">Continue</button>
        </>)
    }

    // Step 3 — Player order
    return screen('Step 3 of 3: player order', <>
        <button type="button" onClick={randomOrder} className="btn btn-outline btn-block">Random order</button>
        {orderedPlayers.map((player, index) => (
            <div key={player._id} className="card flex items-center gap-3">
                <span className="text-muted font-bold w-5 text-center">{index + 1}</span>
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: player.avatarColor }} />
                <span className="flex-1 font-semibold">{player.name}</span>
                <button type="button" onClick={() => moveUp(index)} disabled={index === 0}
                    className="btn btn-outline btn-icon" aria-label={`Move ${player.name} up`}><ArrowUp size={16} /></button>
                <button type="button" onClick={() => moveDown(index)} disabled={index === orderedPlayers.length - 1}
                    className="btn btn-outline btn-icon" aria-label={`Move ${player.name} down`}><ArrowDown size={16} /></button>
            </div>
        ))}
        <p className="card text-center text-muted">
            {settings.startingScore} · {settings.legsToWin} legs
            {settings.setsToWin > 0 ? ` · ${settings.setsToWin} sets` : ''}
            {settings.doubleIn ? ' · Double in' : ''}
            {settings.doubleOut ? ' · Double out' : ''}
        </p>
        {error && <p className="text-danger text-center" role="alert">{error}</p>}
    </>, <>
        <button type="button" onClick={() => setStep('settings')} className="btn btn-outline flex-1">Back</button>
        <button type="button" onClick={startMatch} disabled={submitting} className="btn btn-primary flex-1">
            {submitting ? 'Starting…' : 'Start match'}
        </button>
    </>)
}
