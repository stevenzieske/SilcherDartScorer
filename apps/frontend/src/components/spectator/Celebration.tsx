/** How long the winner stays on screen. */
export const CELEBRATION_MS = 5000

const COLORS = ['var(--accent)', 'var(--warning)', 'var(--info)', 'var(--danger)', 'var(--success)']

/** Winner reveal with confetti, shown when a match ends while someone is watching. */
export default function Celebration({ winner }: { winner: string }) {
    return (
        <div data-testid="celebration" className="relative overflow-hidden flex flex-col items-center justify-center gap-2 p-6 md:p-8 min-h-[200px] text-center">
            <div aria-hidden className="absolute inset-0 pointer-events-none">
                {Array.from({ length: 40 }, (_, i) => (
                    <span key={i} className="confetti" style={{
                        left: `${(i * 37) % 100}%`,
                        background: COLORS[i % COLORS.length],
                        animationDelay: `${(i % 10) * 0.12}s`,
                        animationDuration: `${1.8 + (i % 5) * 0.3}s`,
                    }} />
                ))}
            </div>
            <p className="winner-star text-warning-text" aria-hidden>★</p>
            <p className="text-xs font-bold text-warning-text">Match complete</p>
            <p className="text-3xl md:text-4xl font-bold winner-name">{winner}</p>
            <p className="text-sm text-warning-text font-semibold">Winner!</p>
        </div>
    )
}
