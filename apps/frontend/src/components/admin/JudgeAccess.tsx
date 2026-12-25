import { useEffect, useState } from 'react'
import http from '../../api/client'
import { serverMessage } from '../../api/serverMessage'

/** The switch for the judge PIN. Off means anyone in the network can score. */
export default function JudgeAccess() {
    const [required, setRequired] = useState<boolean>()
    const [error, setError] = useState('')

    useEffect(() => {
        http.get<{ judgePinRequired: boolean }>('/auth/settings')
            .then(r => setRequired(r.data.judgePinRequired))
            .catch(() => {})
    }, [])

    async function toggle() {
        setError('')
        try {
            const res = await http.patch<{ judgePinRequired: boolean }>('/auth/settings', { judgePinRequired: !required })
            setRequired(res.data.judgePinRequired)
        } catch (e) {
            setError(serverMessage(e, 'Could not change the setting'))
        }
    }

    if (required === undefined) return null

    return (
        <section className="mt-6 pt-4 border-t border-line">
            <h2 className="font-bold mb-3">Judges</h2>
            <label className="flex items-center justify-between gap-3">
                <span>Judges need a PIN</span>
                <button type="button" role="switch" aria-checked={required} onClick={toggle} className="switch shrink-0" />
            </label>
            {!required && (
                <p className="note note-warning mt-3">Without the PIN, anyone on your network can start, score, undo and reset matches.</p>
            )}
            {error && <p className="text-danger mt-2" role="alert">{error}</p>}
        </section>
    )
}
