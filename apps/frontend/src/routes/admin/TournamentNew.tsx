import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import http from '../../api/client'
import type { Player } from '@dart/shared'
import BackButton from '../../components/ui/BackButton'
import CreatePlayerModal from '../../components/ui/CreatePlayerModal'

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
    return (
        <button
            type="button"
            onClick={() => onChange(!value)}
            className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${value ? 'bg-accent' : 'bg-hover'}`}>
            <span className={`absolute top-1 left-1 w-4 h-4 rounded-full transition-transform ${value ? 'translate-x-4 bg-bg' : 'translate-x-0 bg-faint'}`} />
        </button>
    )
}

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
        if (selectedIds.length < 4) return setError('Select at least 4 players')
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
            setError('Failed to create tournament')
        }
    }

    const inputClass = "bg-surface-2 border border-line-strong rounded-xl px-4 py-3 text-fg placeholder-gray-500 outline-none focus:border-line-strong transition-colors w-full"

    return (
        <div className="min-h-screen bg-bg text-fg">
            <div className="max-w-lg mx-auto px-4 pb-6"
                style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
                <div className="mb-6">
                    <BackButton to="/admin" label="Admin" />
                </div>

                <h1 className="text-2xl font-bold mb-6">New Tournament</h1>

                <div className="flex flex-col gap-4 animate-slide-up">
                    <input
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder="Tournament name"
                        className={inputClass}
                    />

                    {/* Starting score */}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold uppercase tracking-wider text-muted">Starting Score</span>
                        <div className="grid grid-cols-3 gap-2">
                            {([301, 501, 701] as const).map(s => (
                                <button key={s} type="button" onClick={() => setStartingScore(s)}
                                    className={`py-3 rounded-xl font-semibold text-sm transition-colors border ${
                                        startingScore === s
                                            ? 'bg-accent text-accent-fg border-accent'
                                            : 'bg-surface-2 text-fg border-line-strong hover:border-line-strong'
                                    }`}>
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Boards + Knockout size */}
                    <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted">Boards</span>
                            <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={boardCount}
                                onChange={e => setBoardCount(e.target.value)}
                                className={inputClass}
                            />
                        </label>
                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted">Knockout</span>
                            <select value={knockoutSize} onChange={e => setKnockoutSize(Number(e.target.value) as 4 | 8)}
                                className="bg-surface-2 border border-line-strong rounded-xl px-4 py-3 text-fg outline-none h-full">
                                <option value={4}>Top 4</option>
                                <option value={8}>Top 8</option>
                            </select>
                        </label>
                    </div>

                    {/* Matches per player + Legs to win */}
                    <div className="grid grid-cols-3 gap-3">
                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted">Matches / player</span>
                            <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={matchesPerPlayer}
                                onChange={e => setMatchesPerPlayer(e.target.value)}
                                className={inputClass}
                            />
                        </label>
                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted">League legs</span>
                            <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={groupLegsToWin}
                                onChange={e => setGroupLegsToWin(e.target.value)}
                                className={inputClass}
                            />
                        </label>
                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted">Knockout legs</span>
                            <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={knockoutLegsToWin}
                                onChange={e => setKnockoutLegsToWin(e.target.value)}
                                className={inputClass}
                            />
                        </label>
                    </div>

                    {/* Double in / Double out */}
                    <div className="bg-surface border border-line rounded-2xl divide-y divide-line">
                        <div className="flex items-center justify-between px-4 py-3.5">
                            <div>
                                <p className="font-medium text-sm">Double In</p>
                                <p className="text-xs text-muted">Must hit a double to start scoring</p>
                            </div>
                            <Toggle value={doubleIn} onChange={setDoubleIn} />
                        </div>
                        <div className="flex items-center justify-between px-4 py-3.5">
                            <div>
                                <p className="font-medium text-sm">Double Out</p>
                                <p className="text-xs text-muted">Must finish on a double or bullseye</p>
                            </div>
                            <Toggle value={doubleOut} onChange={setDoubleOut} />
                        </div>
                    </div>

                    {/* Player selection */}
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                                Players <span className="text-muted normal-case">({selectedIds.length} selected)</span>
                            </p>
                            <button
                                type="button"
                                onClick={() => setShowCreatePlayer(true)}
                                className="text-xs text-muted hover:text-fg transition-colors">
                                + New Player
                            </button>
                        </div>
                        <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                            {players.map(p => (
                                <div key={p._id} onClick={() => togglePlayer(p._id)}
                                    className={`cursor-pointer rounded-xl px-4 py-3 flex items-center gap-3 border transition-colors ${
                                        selectedIds.includes(p._id)
                                            ? 'bg-surface-2 border-accent/20'
                                            : 'bg-surface border-line hover:border-line-strong'
                                    }`}>
                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: p.avatarColor }} />
                                    <span className="font-medium">{p.name}</span>
                                    {selectedIds.includes(p._id) && <span className="ml-auto text-fg text-xs">✓</span>}
                                </div>
                            ))}
                        </div>
                    </div>

                    {error && <p className="text-danger text-sm">{error}</p>}

                    <div className="flex gap-3 pt-2">
                        <button onClick={() => navigate('/admin')}
                            className="flex-1 bg-surface hover:bg-surface-2 border border-line py-3 rounded-xl font-semibold transition-colors">
                            Cancel
                        </button>
                        <button onClick={submit}
                            className="flex-1 bg-accent hover:bg-accent-dark text-accent-fg py-3 rounded-xl font-semibold transition-colors">
                            Create
                        </button>
                    </div>
                </div>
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
