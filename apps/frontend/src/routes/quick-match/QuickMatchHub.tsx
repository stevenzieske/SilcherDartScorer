import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import http from '../../api/client'
import type { Match } from '@dart/shared'
import PageHeader from '../../components/ui/PageHeader'
import { ConfirmDialog } from '../../components/ui/Dialog'
import Loading from '../../components/ui/Loading'
import { usePlayers } from '../../hooks/usePlayers'

export default function QuickMatchHub() {
    const navigate = useNavigate()
    const [matches, setMatches] = useState<Match[]>([])
    const [loading, setLoading] = useState(true)
    const [confirmDelete, setConfirmDelete] = useState<Match | null>(null)
    const { getName } = usePlayers()

    function load() {
        http.get<Match[]>('/matches?isQuickMatch=true&status=active')
            .then(r => setMatches(r.data))
            .catch(() => setMatches([]))
            .finally(() => setLoading(false))
    }

    useEffect(() => { load() }, [])

    async function deleteMatch(match: Match) {
        setConfirmDelete(null)
        await http.delete(`/matches/quick/${match._id}`).catch(() => {})
        load()
    }

    return (
        <div className="min-h-screen bg-bg text-fg">
            <PageHeader title="Quick match" back="/" backLabel="Home" />
            <main className="max-w-lg mx-auto p-4 flex flex-col gap-3">
                <button type="button" onClick={() => navigate('/quick-match/new')} className="btn btn-primary btn-block py-3">
                    New quick match
                </button>

                {loading ? <Loading /> : matches.length === 0 ? (
                    <p className="text-muted text-center mt-4">No active quick matches</p>
                ) : (
                    <>
                        <h2 className="font-bold mt-2">Active matches</h2>
                        {matches.map(match => (
                            <div key={match._id} className="card flex items-center justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                    <p className="font-semibold truncate">{match.players.map(p => getName(p)).join(' vs ')}</p>
                                    <p className="text-muted">{match.ruleStartingScore ?? 501} · Leg {match.currentLegNumber}</p>
                                </div>
                                <div className="flex gap-2 shrink-0">
                                    <button type="button" onClick={() => navigate(`/judge/matches/${match._id}`)} className="btn btn-primary btn-sm">Join</button>
                                    <button type="button" onClick={() => setConfirmDelete(match)} className="btn btn-danger btn-sm">Delete</button>
                                </div>
                            </div>
                        ))}
                    </>
                )}
            </main>

            {confirmDelete && (
                <ConfirmDialog title="Delete match?" confirmLabel="Delete"
                    onConfirm={() => deleteMatch(confirmDelete)} onCancel={() => setConfirmDelete(null)}>
                    <p>{confirmDelete.players.map(p => getName(p)).join(' vs ')} will be permanently deleted.</p>
                </ConfirmDialog>
            )}
        </div>
    )
}
