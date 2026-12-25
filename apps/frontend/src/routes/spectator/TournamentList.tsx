import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import http from '../../api/client'
import { useTournamentStore } from '../../stores/tournament.store'
import type { Tournament } from '@dart/shared'
import { TournamentStatus } from '@dart/shared'
import PageHeader from '../../components/ui/PageHeader'
import TournamentStatusBadge from '../../components/ui/TournamentStatusBadge'

export default function TournamentList() {
    const navigate = useNavigate()
    const { tournaments, setTournaments } = useTournamentStore()

    useEffect(() => {
        http.get<Tournament[]>('/tournaments').then(r => {
            setTournaments(r.data)
            const active = r.data.find(t => t.status === TournamentStatus.Active)
            if (active) navigate(`/spectator/tournaments/${active._id}`, { replace: true })
        })
    }, [])

    return (
        <div className="min-h-screen bg-bg text-fg">
            <PageHeader title="Tournaments" back="/" backLabel="Home" />
            <main className="max-w-lg mx-auto p-4 flex flex-col gap-2 animate-slide-up">
                {tournaments.length === 0 ? (
                    <p className="card p-8 text-center text-muted">No tournaments available</p>
                ) : tournaments.map(t => (
                    <button key={t._id} type="button" onClick={() => navigate(`/spectator/tournaments/${t._id}`)}
                        className="card flex items-center justify-between gap-3 text-left cursor-pointer">
                        <span>
                            <span className="block font-semibold">{t.name}</span>
                            <span className="block text-muted">{t.players.length} players</span>
                        </span>
                        <TournamentStatusBadge status={t.status} />
                    </button>
                ))}
            </main>
        </div>
    )
}
