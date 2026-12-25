import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import http from '../../api/client'
import type { Player } from '@dart/shared'
import PageHeader from '../../components/ui/PageHeader'
import Switch from '../../components/ui/Switch'
import ScorePicker from '../../components/ui/ScorePicker'
import PlayerSelectRow from '../../components/ui/PlayerSelectRow'
import { Check } from 'lucide-react'
import CreatePlayerModal from '../../components/ui/CreatePlayerModal'

export default function TournamentNew() {
    const navigate = useNavigate()
    const [players, setPlayers] = useState<Player[]>([])
    const [name, setName] = useState('')
    const [selectedIds, setSelectedIds] = useState<string[]>([])
    const [knockoutSize, setKnockoutSize] = useState<4 | 8>(4)
    const [boardCount, setBoardCount] = useState('2')
    const [startingScore, setStartingScore] = useState<301 | 501 | 701>(501)
    const [doubleIn, setDoubleIn] = useState(false)
    const [doubleOut, setDoubleOut] = useState(true)
    const [matchesPerPlayer, setMatchesPerPlayer] = useState('3')
    const [groupLegsToWin, setGroupLegsToWin] = useState('2')
    const [knockoutLegsToWin, setKnockoutLegsToWin] = useState('3')
    const [error, setError] = useState('')
    const [showCreatePlayer, setShowCreatePlayer] = useState(false)

    useEffect(() => {
        http.get<Player[]>('/players').then(r => setPlayers(r.data))
    }, [])

    function onPlayerCreated(player: Player) {
        setPlayers(prev => [...prev, player])
        setSelectedIds(prev => [...prev, player._id])
        setShowCreatePlayer(false)
    }

    function togglePlayer(id: string) {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id])
    }

    async function submit() {
        if (!name.trim()) return setError('Tournament name is required')
        if (selectedIds.length < knockoutSize) return setError(`Select at least ${knockoutSize} players`)
        const boards = parseInt(boardCount)
        if (!boards || boards < 1) return setError('Board count must be at least 1')
        const mpp = parseInt(matchesPerPlayer)
        if (!mpp || mpp < 1) return setError('Matches per player must be at least 1')
        const lgLegs = parseInt(groupLegsToWin)
        if (!lgLegs || lgLegs < 1) return setError('League legs to win must be at least 1')
        const koLegs = parseInt(knockoutLegsToWin)
        if (!koLegs || koLegs < 1) return setError('Knockout legs to win must be at least 1')
        try {
            await http.post('/tournaments', {
                name: name.trim(),
                playerIds: selectedIds,
                rules: {
                    startingScore,
                    doubleIn,
                    doubleOut,
                    matchesPerPlayer: mpp,
                    groupLegsToWin: lgLegs,
                    knockoutLegsToWin: koLegs,
                    boardCount: boards,
                    knockoutSize,
                },
            })
            navigate('/admin')
        } catch {
            setError('Could not create the tournament')
        }
    }

    const numberField = (label: string, value: string, onChange: (v: string) => void) => (
        <label className="field">
            <span className="field-label">{label}</span>
            <input type="number" inputMode="numeric" min={1} value={value}
                onChange={e => onChange(e.target.value)} className="input w-full mt-auto" />
        </label>
    )

    return (
        <div className="min-h-screen bg-bg text-fg">
            <PageHeader title="New tournament" back="/admin" backLabel="Admin" />
            <main className="max-w-lg mx-auto p-4 flex flex-col gap-4 animate-slide-up">
                <label className="field">
                    <span className="field-label">Tournament name</span>
                    <input value={name} maxLength={100} onChange={e => setName(e.target.value)} className="input" />
                </label>

                <ScorePicker value={startingScore} onChange={setStartingScore} />

                <div className="grid grid-cols-2 gap-3">
                    {numberField('Boards', boardCount, setBoardCount)}
                    <label className="field">
                        <span className="field-label">Knockout</span>
                        <select value={knockoutSize} onChange={e => setKnockoutSize(Number(e.target.value) as 4 | 8)}
                            className="input mt-auto">
                            <option value={4}>Top 4</option>
                            <option value={8}>Top 8</option>
                        </select>
                    </label>
                </div>

                <div className="grid grid-cols-3 gap-3">
                    {numberField('Matches per player', matchesPerPlayer, setMatchesPerPlayer)}
                    {numberField('League legs', groupLegsToWin, setGroupLegsToWin)}
                    {numberField('Knockout legs', knockoutLegsToWin, setKnockoutLegsToWin)}
                </div>

                <div className="card py-3 flex flex-col gap-4">
                    <Switch label="Double in" hint="Must hit a double to start scoring" checked={doubleIn} onChange={setDoubleIn} />
                    <Switch label="Double out" hint="Must finish on a double or bullseye" checked={doubleOut} onChange={setDoubleOut} />
                </div>

                <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                        <h2 className="font-bold">Players ({selectedIds.length} selected)</h2>
                        <button type="button" onClick={() => setShowCreatePlayer(true)} className="btn btn-outline btn-sm">New player</button>
                    </div>
                    <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                        {players.map(p => {
                            const selected = selectedIds.includes(p._id)
                            return (
                                <PlayerSelectRow key={p._id} player={p} selected={selected} onToggle={() => togglePlayer(p._id)}>
                                    <Check size={16} className="text-accent" />
                                </PlayerSelectRow>
                            )
                        })}
                    </div>
                </div>

                {error && <p className="text-danger" role="alert">{error}</p>}

                <div className="flex gap-2">
                    <button type="button" onClick={() => navigate('/admin')} className="btn btn-outline flex-1">Cancel</button>
                    <button type="button" onClick={submit} className="btn btn-primary flex-1">Create tournament</button>
                </div>
            </main>
            {showCreatePlayer && (
                <CreatePlayerModal onClose={() => setShowCreatePlayer(false)} onCreated={onPlayerCreated} />
            )}
        </div>
    )
}
