import { useState } from 'react'
import http from '../../api/client'
import type { Player } from '@dart/shared'
import { Dialog } from './Dialog'
import { PlayerFields } from './PlayerFields'
import { draftError, newDraft, toPlayerBody } from './playerDraft'

export default function CreatePlayerModal({ onClose, onCreated }: {
    onClose: () => void
    onCreated: (player: Player) => void
}) {
    const [draft, setDraft] = useState(newDraft)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    async function submit() {
        const invalid = draftError(draft)
        if (invalid) return setError(invalid)
        setLoading(true)
        setError('')
        try {
            const res = await http.post<Player>('/players', toPlayerBody(draft))
            onCreated(res.data)
        } catch {
            setError('Could not create the player')
            setLoading(false)
        }
    }

    return (
        <Dialog title="New player" onClose={onClose} footer={<>
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={submit} disabled={loading}>
                {loading ? 'Creating…' : 'Create player'}
            </button>
        </>}>
            <div className="flex flex-col gap-3">
                <PlayerFields draft={draft} onChange={setDraft} onSubmit={submit} autoFocus />
                {error && <p className="text-danger">{error}</p>}
            </div>
        </Dialog>
    )
}
