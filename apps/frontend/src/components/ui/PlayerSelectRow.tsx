import type { ReactNode } from 'react'
import type { Player } from '@dart/shared'

export default function PlayerSelectRow({ player, selected, onToggle, children }: {
    player: Player
    selected: boolean
    onToggle: () => void
    children?: ReactNode
}) {
    return (
        <button type="button" aria-pressed={selected} onClick={onToggle}
            className={`card shrink-0 flex items-center gap-3 text-left cursor-pointer ${selected ? 'border-accent bg-accent-soft' : ''}`}>
            <span className="w-3 h-3 rounded-full shrink-0" style={{ background: player.avatarColor }} />
            <span className="font-semibold flex-1">{player.name}</span>
            {selected && children}
        </button>
    )
}
