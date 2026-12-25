import { useState, type FormEvent } from 'react'
import axios from 'axios'
import { serverMessage } from '../../api/serverMessage'

/** Asks for the judge's name, and for the PIN while none is stored. */
export default function JudgeForm({ name, pin, pinRequired, onSave }: {
    name: string; pin: string; pinRequired: boolean; onSave: (name: string, pin: string) => void
}) {
    const [value, setValue] = useState(name)
    const [entered, setEntered] = useState('')
    const [error, setError] = useState('')
    const needsPin = pinRequired && !pin
    const complete = value.trim() && (!needsPin || entered.trim())

    async function submit(e: FormEvent) {
        e.preventDefault()
        if (!complete) return
        const next = pin || entered.trim()
        if (needsPin) {
            try {
                await axios.get('/api/auth/judge', { headers: { Authorization: `Bearer ${next}` } })
            } catch (err) {
                const wrong = (err as { response?: { status: number } }).response?.status === 401
                return setError(wrong ? 'Incorrect PIN' : serverMessage(err, 'Could not check the PIN'))
            }
        }
        onSave(value.trim(), next)
    }

    return (
        <form onSubmit={submit} className="card flex flex-col gap-3 p-4">
            <label className="flex flex-col gap-1 font-semibold">
                Your name
                <input className="input" value={value} onChange={e => setValue(e.target.value)}
                    maxLength={30} autoFocus autoComplete="name" />
            </label>
            <p className="text-sm text-muted">Spectators see it above the matches you judge.</p>
            {needsPin && (
                <label className="flex flex-col gap-1 font-semibold">
                    Judge PIN
                    <input className="input" type="password" inputMode="numeric" value={entered}
                        onChange={e => setEntered(e.target.value)} />
                </label>
            )}
            {error && <p className="text-danger" role="alert">{error}</p>}
            <button type="submit" disabled={!complete} className="btn btn-primary">Continue</button>
        </form>
    )
}
