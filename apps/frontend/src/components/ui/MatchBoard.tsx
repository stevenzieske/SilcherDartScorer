import type { Ref } from 'react'
import type { TurnData, buildCheckoutDisplay } from '@dart/shared'

/** Darts thrown and three-dart average in one leg. */
export function playerStats(turns: TurnData[], playerId: string) {
    const mine = turns.filter(t => t.playerId === playerId)
    const darts = mine.reduce((sum, t) => sum + t.darts.length, 0)
    const average = darts === 0 ? '—' : ((mine.reduce((sum, t) => sum + t.turnScore, 0) / darts) * 3).toFixed(1)
    return { darts, average }
}

/** One player's score on a live match screen (judge and spectator). */
export function ScorePanel({ name, score, active, playerId, turns, legs, sets, ref }: {
    name: string
    score: number | string
    active: boolean
    playerId: string
    turns: TurnData[]
    legs: string
    sets?: number
    ref?: Ref<HTMLDivElement>
}) {
    const { darts, average } = playerStats(turns, playerId)
    const bust = active && typeof score === 'number' && score < 0

    return (
        <div ref={ref} aria-current={active || undefined}
            className={`card flex-1 min-w-[150px] text-center bg-bg ${active ? 'border-accent' : 'text-muted'}`}>
            <p className="truncate">{name}</p>
            <p key={score} className={`text-5xl font-bold tabular-nums leading-tight animate-pop ${bust ? 'text-danger' : ''}`}>
                {score}
            </p>
            <div className="flex flex-wrap justify-center gap-x-3 text-xs text-muted">
                <span>{legs} legs</span>
                {sets !== undefined && <span>{sets} sets</span>}
                <span>{darts} darts</span>
                <span>avg {average}</span>
            </div>
        </div>
    )
}

export function CheckoutBar({ hint, fallback }: {
    hint: ReturnType<typeof buildCheckoutDisplay>
    fallback?: string
}) {
    return (
        <div className={`px-4 py-2 border-b border-line flex items-center justify-center gap-2 min-h-[40px] shrink-0 ${hint ? 'bg-accent-soft' : ''}`}>
            {hint ? (
                <>
                    <span className="font-semibold text-success">Checkout</span>
                    {hint.map((d, i) => (
                        <span key={i} className={`badge badge-success ${d.done ? 'line-through' : ''}`}>{d.notation}</span>
                    ))}
                </>
            ) : <span className="text-muted">{fallback}</span>}
        </div>
    )
}

export function DartSlots({ darts }: { darts: string[] }) {
    return (
        <div className="flex justify-center gap-3 px-4 py-2 border-b border-line shrink-0">
            {[0, 1, 2].map(i => (
                <div key={`${i}:${darts[i] ?? ''}`} className={`flex-1 max-w-[80px] h-12 rounded-[var(--radius)] flex items-center justify-center font-bold border ${
                    darts[i] ? 'bg-surface-2 border-line-strong animate-pop' : 'border-line text-muted'
                }`}>
                    {darts[i] ?? '—'}
                </div>
            ))}
        </div>
    )
}
