import type { PlayerDraft } from './playerDraft'
import { isValidHex, randomHex } from './hex'

export function PlayerFields({ draft, onChange, onSubmit, autoFocus }: {
    draft: PlayerDraft
    onChange: (draft: PlayerDraft) => void
    onSubmit: () => void
    autoFocus?: boolean
}) {
    const set = (key: keyof PlayerDraft, value: string) => onChange({ ...draft, [key]: value })
    const onEnter = (e: React.KeyboardEvent) => { if (e.key === 'Enter') onSubmit() }

    return (
        <>
            <label className="field">
                <span className="field-label">Name</span>
                <input className="input" value={draft.name} maxLength={50} autoFocus={autoFocus}
                    onChange={e => set('name', e.target.value)} onKeyDown={onEnter} />
            </label>
            <label className="field">
                <span className="field-label">Nickname (optional)</span>
                <input className="input" value={draft.nickname} maxLength={30}
                    onChange={e => set('nickname', e.target.value)} onKeyDown={onEnter} />
            </label>
            <div className="field">
                <span className="field-label">Color</span>
                <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-full shrink-0 border border-line-strong"
                        style={{ background: isValidHex(draft.color) ? draft.color : 'var(--surface-2)' }} />
                    <input className="input flex-1 font-mono" aria-label="Color as hex code" maxLength={7}
                        value={draft.color} onChange={e => set('color', e.target.value)} />
                    <button type="button" className="btn btn-outline" onClick={() => set('color', randomHex())}>Random</button>
                </div>
            </div>
        </>
    )
}
