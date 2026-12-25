import { useEffect, useState } from 'react'
import { serverMessage } from '../../api/serverMessage'
import http from '../../api/client'
import type { Player } from '@dart/shared'
import PageHeader from '../../components/ui/PageHeader'
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog'
import { PlayerFields } from '../../components/ui/PlayerFields'
import { draftError, newDraft, toPlayerBody, type PlayerDraft } from '../../components/ui/playerDraft'

export default function PlayerList() {
    const [players, setPlayers] = useState<Player[]>([])

    const [draft, setDraft] = useState<PlayerDraft>(newDraft)
    const [createError, setCreateError] = useState('')
    const [createLoading, setCreateLoading] = useState(false)

    const [editingPlayer, setEditingPlayer] = useState<Player | null>(null)
    const [edit, setEdit] = useState<PlayerDraft>({ name: '', nickname: '', color: '' })
    const [editError, setEditError] = useState('')
    const [editLoading, setEditLoading] = useState(false)

    const [deleting, setDeleting] = useState<Player | null>(null)

    function load() {
        http.get<Player[]>('/players').then(r => setPlayers(r.data))
    }

    useEffect(() => { load() }, [])

    function openEdit(player: Player) {
        setEditingPlayer(player)
        setEdit({ name: player.name, nickname: player.nickname ?? '', color: player.avatarColor })
        setEditError('')
    }

    async function saveEdit() {
        if (!editingPlayer) return
        const invalid = draftError(edit)
        if (invalid) return setEditError(invalid)
        setEditLoading(true)
        setEditError('')
        try {
            await http.patch(`/players/${editingPlayer._id}`, toPlayerBody(edit))
            setEditingPlayer(null)
            load()
        } catch {
            setEditError('Could not save the changes')
        } finally {
            setEditLoading(false)
        }
    }

    async function createPlayer() {
        const invalid = draftError(draft)
        if (invalid) return setCreateError(invalid)
        setCreateLoading(true)
        setCreateError('')
        try {
            await http.post('/players', toPlayerBody(draft))
            setDraft(newDraft())
            load()
        } catch {
            setCreateError('Could not create the player')
        } finally {
            setCreateLoading(false)
        }
    }

    async function deletePlayer(id: string) {
        try {
            await http.delete(`/players/${id}`)
            load()
        } catch (e) {
            setCreateError(serverMessage(e, 'Could not delete the player'))
        }
    }

    return (
        <div className="min-h-screen bg-bg text-fg">
            <PageHeader title="Players" back />
            <main className="max-w-lg mx-auto p-4 flex flex-col gap-4">
                <section className="card p-4 flex flex-col gap-3">
                    <h2 className="font-bold">Add player</h2>
                    <PlayerFields draft={draft} onChange={setDraft} onSubmit={createPlayer} />
                    {createError && <p className="text-danger" role="alert">{createError}</p>}
                    <button type="button" onClick={createPlayer} disabled={createLoading} className="btn btn-primary btn-block">
                        {createLoading ? 'Adding…' : 'Add player'}
                    </button>
                </section>

                <div className="flex flex-col gap-2">
                    {players.length === 0 && <p className="text-muted text-center py-4">No players yet</p>}
                    {[...players].sort((a, b) => a.name.localeCompare(b.name)).map(p => (
                        <div key={p._id} className="card flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-8 h-8 rounded-full shrink-0" style={{ background: p.avatarColor }} />
                                <div className="min-w-0">
                                    <p className="font-semibold truncate">{p.name}</p>
                                    {p.nickname && <p className="text-xs text-muted truncate">{p.nickname}</p>}
                                </div>
                            </div>
                            <div className="flex gap-2 shrink-0">
                                <button type="button" onClick={() => openEdit(p)} className="btn btn-outline btn-sm">Edit</button>
                                <button type="button" onClick={() => setDeleting(p)} className="btn btn-danger btn-sm">Delete</button>
                            </div>
                        </div>
                    ))}
                </div>
            </main>

            {editingPlayer && (
                <Dialog title="Edit player" onClose={() => setEditingPlayer(null)} footer={<>
                    <button type="button" className="btn btn-outline" onClick={() => setEditingPlayer(null)}>Cancel</button>
                    <button type="button" className="btn btn-primary" onClick={saveEdit} disabled={editLoading}>
                        {editLoading ? 'Saving…' : 'Save'}
                    </button>
                </>}>
                    <div className="flex flex-col gap-3">
                        <PlayerFields draft={edit} onChange={setEdit} onSubmit={saveEdit} />
                        {editError && <p className="text-danger" role="alert">{editError}</p>}
                    </div>
                </Dialog>
            )}

            {deleting && (
                <ConfirmDialog title="Delete player?" confirmLabel="Delete" onCancel={() => setDeleting(null)}
                    onConfirm={() => { deletePlayer(deleting._id); setDeleting(null) }}>
                    <p><strong>{deleting.name}</strong> will be removed. This cannot be undone.</p>
                </ConfirmDialog>
            )}
        </div>
    )
}
