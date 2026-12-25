const COLORS = ['var(--accent)', 'var(--success)', 'var(--accent-contrast)']

/** Confetti in the match card for a won leg. */
export default function Celebration({ winner, score }: { winner: string; score: string }) {
    return (
        <div data-testid="leg-win" role="status" className="relative overflow-hidden flex flex-col items-center justify-center gap-2 p-6 md:p-8 min-h-[200px] text-center">
            <div aria-hidden className="absolute inset-0 pointer-events-none">
                {Array.from({ length: 40 }, (_, i) => (
                    <span key={i} className="confetti" style={{
                        left: `${(i * 37) % 100}%`,
                        background: COLORS[i % COLORS.length],
                        animationDelay: `${(i % 10) * 0.08}s`,
                        animationDuration: `${1.4 + (i % 5) * 0.2}s`,
                    }} />
                ))}
            </div>
            <p className="winner-star text-success" aria-hidden>★</p>
            <p className="text-xs font-bold text-success">Leg complete</p>
            <p className="text-3xl md:text-4xl font-bold winner-name">{winner}</p>
            <p className="text-lg text-success font-bold tabular-nums">{score}</p>
        </div>
    )
}
