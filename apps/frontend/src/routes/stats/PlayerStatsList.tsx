import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import http from '../../api/client'
import type { Player } from '@dart/shared'
import PageHeader from '../../components/ui/PageHeader'
import { ChevronRight } from 'lucide-react'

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
            <PageHeader title="Player stats" back="/" backLabel="Home" />
            <main className="max-w-lg mx-auto p-4 flex flex-col gap-2">
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search players…"
                    aria-label="Search players" className="input w-full mb-2" />

                {filtered.length === 0 && (
                    <p className="text-muted text-center py-6">
                        {players.length === 0 ? 'No players yet' : 'No players match your search'}
                    </p>
                )}

                {filtered.map(p => (
                    <button key={p._id} type="button" onClick={() => navigate(`/stats/players/${p._id}`)}
                        className="card flex items-center gap-3 text-left cursor-pointer">
                        <span className="w-9 h-9 rounded-full shrink-0" style={{ background: p.avatarColor }} />
                        <span className="min-w-0">
                            <span className="block font-semibold truncate">{p.name}</span>
                            {p.nickname && <span className="block text-xs text-muted truncate">{p.nickname}</span>}
                        </span>
                        <ChevronRight size={16} className="text-muted ml-auto shrink-0" />
                    </button>
                ))}
            </main>
        </div>
    )
}
