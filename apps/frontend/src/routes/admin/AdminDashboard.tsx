import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTournamentStore } from '../../stores/tournament.store'
import http from '../../api/client'
import type { Tournament } from '@dart/shared'
import { serverMessage } from '../../api/serverMessage'
import PageHeader from '../../components/ui/PageHeader'
import { ConfirmDialog } from '../../components/ui/Dialog'
import TournamentStatusBadge from '../../components/ui/TournamentStatusBadge'
import NetworkAccess from '../../components/spectator/NetworkAccess'
import JudgeAccess from '../../components/admin/JudgeAccess'

const NUKE_CONFIRM_WORD = 'DELETE'

export default function AdminDashboard() {
    const navigate = useNavigate()
    const { tournaments, setTournaments } = useTournamentStore()

    // backup state
    const [exporting, setExporting] = useState(false)
    const [importing, setImporting] = useState(false)
    const [importFile, setImportFile] = useState<File | null>(null)
    const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)

    // tournament delete state
    const [confirmDelete, setConfirmDelete] = useState<Tournament | null>(null)
    const [deleting, setDeleting] = useState(false)

    // nuke state
    const [showNuke, setShowNuke] = useState(false)
    const [nukeInput, setNukeInput] = useState('')
    const [nuking, setNuking] = useState(false)

    useEffect(() => {
        http.get<Tournament[]>('/tournaments').then(r => setTournaments(r.data))
    }, [])

    async function handleExport() {
        setExporting(true)
        setFeedback(null)
        try {
            const res = await http.get('/admin/backup/export')
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `silcher-dart-backup-${new Date().toISOString().slice(0, 10)}.json`
            a.click()
            URL.revokeObjectURL(url)
        } catch {
            setFeedback({ ok: false, msg: 'Export failed' })
        } finally {
            setExporting(false)
        }
    }

    async function handleImportConfirm() {
        if (!importFile) return
        setImporting(true)
        setFeedback(null)
        try {
            const text = await importFile.text()
            const data = JSON.parse(text)
            await http.post('/admin/backup/import', data)
            setImportFile(null)
            setFeedback({ ok: true, msg: 'Imported. Reloading…' })
            setTimeout(() => window.location.reload(), 1200)
        } catch (e) {
            setFeedback({ ok: false, msg: serverMessage(e, 'Import failed. Check the file and try again.') })
            setImporting(false)
            setImportFile(null)
        }
    }

    async function handleDeleteTournament() {
        if (!confirmDelete) return
        setDeleting(true)
        try {
            await http.delete(`/tournaments/${confirmDelete._id}`)
            setTournaments(tournaments.filter(t => t._id !== confirmDelete._id))
            setConfirmDelete(null)
        } catch {
            setConfirmDelete(null)
        } finally {
            setDeleting(false)
        }
    }

    async function handleNuke() {
        if (nukeInput !== NUKE_CONFIRM_WORD) return
        setNuking(true)
        try {
            await http.delete('/admin/backup/nuke')
            setFeedback({ ok: true, msg: 'All data deleted. Reloading…' })
            setShowNuke(false)
            setTimeout(() => window.location.reload(), 1200)
        } catch {
            setFeedback({ ok: false, msg: 'Could not delete the data' })
            setNuking(false)
            setShowNuke(false)
        }
    }

    return (
        <div className="min-h-screen bg-bg text-fg">
            <PageHeader title="Tournaments" back="/" backLabel="Home">
                <button type="button" onClick={() => navigate('/admin/players')} className="btn btn-outline">Players</button>
            </PageHeader>
            <main className="max-w-2xl mx-auto p-4 flex flex-col gap-3">
                <button type="button" onClick={() => navigate('/admin/tournaments/new')} className="btn btn-primary self-end">
                    New tournament
                </button>

                {tournaments.length === 0 ? (
                    <p className="card p-8 text-center text-muted">No tournaments yet</p>
                ) : tournaments.map(t => (
                    <div key={t._id} className="card flex items-center gap-3">
                        <button type="button" onClick={() => navigate(`/admin/tournaments/${t._id}`)}
                            className="min-w-0 flex-1 text-left cursor-pointer">
                            <span className="block font-semibold truncate">{t.name}</span>
                            <span className="block text-muted">{t.players.length} players</span>
                        </button>
                        <TournamentStatusBadge status={t.status} />
                        <button type="button" onClick={() => setConfirmDelete(t)} className="btn btn-danger btn-sm shrink-0">Delete</button>
                    </div>
                ))}

                <NetworkAccess />

                <JudgeAccess />

                <section className="mt-6 pt-4 border-t border-line">
                    <h2 className="font-bold mb-3">Data</h2>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={handleExport} disabled={exporting} className="btn btn-outline flex-1">
                            {exporting ? 'Exporting…' : 'Export'}
                        </button>
                        <button type="button" onClick={() => { setFeedback(null); fileInputRef.current?.click() }} className="btn btn-outline flex-1">
                            Import
                        </button>
                        <button type="button" onClick={() => { setFeedback(null); setNukeInput(''); setShowNuke(true) }} className="btn btn-danger flex-1">
                            Delete all data
                        </button>
                        <input ref={fileInputRef} type="file" accept=".json" className="hidden"
                            onChange={e => { const f = e.target.files?.[0]; if (f) { setImportFile(f); e.target.value = '' } }} />
                    </div>
                    {feedback && (
                        <p className={`mt-3 text-center ${feedback.ok ? 'text-success' : 'text-danger'}`} role="status">{feedback.msg}</p>
                    )}
                </section>
            </main>

            {confirmDelete && (
                <ConfirmDialog title="Delete tournament?" confirmLabel={deleting ? 'Deleting…' : 'Delete'} busy={deleting}
                    onConfirm={handleDeleteTournament} onCancel={() => setConfirmDelete(null)}>
                    <p><strong>{confirmDelete.name}</strong> and its unfinished matches will be permanently deleted. Finished matches stay in the player stats.</p>
                </ConfirmDialog>
            )}

            {importFile && (
                <ConfirmDialog title="Replace all data?" confirmLabel={importing ? 'Importing…' : 'Replace and import'} busy={importing}
                    onConfirm={handleImportConfirm} onCancel={() => setImportFile(null)}>
                    <p>Importing <strong>{importFile.name}</strong> replaces all current players, tournaments, matches and stats.</p>
                    <p className="text-muted">This cannot be undone. Export first if you want to keep the current state.</p>
                </ConfirmDialog>
            )}

            {showNuke && (
                <ConfirmDialog title="Delete all data?" confirmLabel={nuking ? 'Deleting…' : 'Delete everything'} busy={nuking}
                    confirmDisabled={nukeInput !== NUKE_CONFIRM_WORD} onConfirm={handleNuke} onCancel={() => setShowNuke(false)}>
                    <p>This permanently deletes every player, tournament, match and stat.</p>
                    <label className="field">
                        <span className="field-label">Type {NUKE_CONFIRM_WORD} to confirm</span>
                        <input className="input font-mono" autoFocus value={nukeInput}
                            onChange={e => setNukeInput(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleNuke()} />
                    </label>
                </ConfirmDialog>
            )}
        </div>
    )
}
