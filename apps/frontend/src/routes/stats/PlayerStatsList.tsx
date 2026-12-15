import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import http from '../../api/client'
import type { Player } from '@dart/shared'
import BackButton from '../../components/ui/BackButton'

export default function PlayerStatsList() {
    const navigate = useNavigate()
    const [players, setPlayers] = useState<Player[]>([])
    const [search, setSearch] = useState('')

    useEffect(() => {
        http.get<Player[]>('/players').then(r => setPlayers(r.data))
    }, [])

    const filtered = players.filter(p =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.nickname ?? '').toLowerCase().includes(search.toLowerCase())
    )

    return (
        <div className="min-h-screen bg-bg text-fg">
            <div className="max-w-lg mx-auto px-4 pb-6"
                style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
                <div className="mb-6"><BackButton to="/" label="Home" /></div>
                <h1 className="text-2xl font-bold mb-5">Player Stats</h1>

                <input
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Search players…"
                    className="w-full bg-surface border border-line rounded-2xl px-4 py-3 text-fg placeholder-gray-600 outline-none focus:border-line-strong transition-colors mb-4"
                />

                {filtered.length === 0 && (
                    <p className="text-faint text-sm text-center py-6">
                        {players.length === 0 ? 'No players yet' : 'No players match your search'}
                    </p>
                )}

                <div className="flex flex-col gap-2">
                    {filtered.map(p => (
                        <button
                            key={p._id}
                            onClick={() => navigate(`/stats/players/${p._id}`)}
                            className="bg-surface border border-line hover:border-line-strong rounded-2xl px-4 py-3 flex items-center gap-3 text-left transition-colors w-full">
                            <div className="w-9 h-9 rounded-full shrink-0" style={{ background: p.avatarColor }} />
                            <div className="min-w-0">
                                <p className="font-semibold truncate">{p.name}</p>
                                {p.nickname && <p className="text-xs text-muted truncate">{p.nickname}</p>}
                            </div>
                            <span className="text-faint ml-auto text-lg">›</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    )
}
