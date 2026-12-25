import type { TurnData } from '@dart/shared'

/** The turns of one leg as a score sheet: a column per player, a row per round, newest first. */
export default function LegThrows({ turns, players, getName, getColor }: {
    turns: TurnData[]
    players: string[]
    getName: (id: string) => string
    getColor: (id: string) => string
}) {
    const columns = players.map(id => turns.filter(t => t.playerId === id))
    const rounds = Math.max(...columns.map(c => c.length))

    return (
        <div className="grid grid-cols-2 gap-2 px-2 py-2">
            {players.map((id, p) => (
                <div key={id} data-testid={`throws-${id}`} className="min-w-0 rounded-[var(--radius-lg)] border border-line border-t-4 bg-surface"
                    style={{ borderTopColor: getColor(id) }}>
                    <p className="truncate px-3 py-1.5 text-sm font-bold border-b border-line">{getName(id)}</p>
                    {Array.from({ length: rounds }, (_, i) => rounds - 1 - i).map(round => {
                        const turn = columns[p][round]
                        return (
                            <div key={round} className={`px-3 py-2 border-b border-line last:border-b-0 min-h-[60px] ${
                                turn?.isCheckout ? 'bg-accent-soft' : turn?.isBust ? 'bg-danger-soft' : ''}`}>
                                {turn && <>
                                    <div className="flex items-baseline justify-between gap-2">
                                        {turn.isBust ? <span className="text-sm text-danger font-bold">Bust</span>
                                            : turn.isCheckout ? <span className="text-sm text-success font-bold">Checkout</span>
                                                : <span className="text-lg font-bold tabular-nums">{turn.turnScore}</span>}
                                        <span className="text-xs text-muted tabular-nums">
                                            {!turn.isBust && turn.remainingAfter > 0 ? `${turn.remainingAfter} left` : ''}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-1 mt-1">
                                        {turn.darts.map((d, j) => (
                                            <span key={j} className={`text-xs px-1.5 py-0.5 rounded font-mono bg-surface-2 ${d.notation === 'MISS' ? 'text-muted' : ''}`}>{d.notation}</span>
                                        ))}
                                    </div>
                                </>}
                            </div>
                        )
                    })}
                </div>
            ))}
        </div>
    )
}
