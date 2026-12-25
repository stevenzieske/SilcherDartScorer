import { useState, type FormEvent } from 'react'

export default function JudgeNameForm({ initial, onSave }: { initial: string; onSave: (name: string) => void }) {
    const [value, setValue] = useState(initial)

    function submit(e: FormEvent) {
        e.preventDefault()
        if (value.trim()) onSave(value.trim())
    }

    return (
        <form onSubmit={submit} className="card flex flex-col gap-3 p-4">
            <label className="flex flex-col gap-1 font-semibold">
                Your name
                <input className="input" value={value} onChange={e => setValue(e.target.value)}
                    maxLength={30} autoFocus autoComplete="name" />
            </label>
            <p className="text-sm text-muted">Spectators see it above the matches you judge.</p>
            <button type="submit" disabled={!value.trim()} className="btn btn-primary">Continue</button>
        </form>
    )
}
