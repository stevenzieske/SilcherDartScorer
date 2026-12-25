import type { BracketRound, Match } from '@dart/shared'

type Side = { name: string; legs?: number; won: boolean }
type Box = { matchId?: string | null; live: boolean; sides: Side[] }
type Column = { title: string; boxes: Box[] }

const seeded = (...pairs: [string, string][]): Box[] =>
    pairs.map(pair => ({ live: false, sides: pair.map(name => ({ name, won: false })) }))

/** The tree before the knockout exists: the same pairings the backend seeds. */
function placeholder(size: 4 | 8): Column[] {
    const open: [string, string] = ['TBD', 'TBD']
    return size === 4
        ? [{ title: 'Semi-Finals', boxes: seeded(['1st', '4th'], ['2nd', '3rd']) }, { title: 'Final', boxes: seeded(open) }]
        : [
            { title: 'Quarter-Finals', boxes: seeded(['1st', '8th'], ['4th', '5th'], ['2nd', '7th'], ['3rd', '6th']) },
            { title: 'Semi-Finals', boxes: seeded(open, open) },
            { title: 'Final', boxes: seeded(open) },
        ]
}

function MatchBox({ box, onOpen }: { box: Box; onOpen: (matchId: string) => void }) {
    const body = box.sides.map((side, i) => (
        <span key={i} className={`match-side ${side.name === 'TBD' ? 'text-muted' : ''}`} data-won={side.won || undefined}>
            <span className="truncate">{side.name}</span>
            <span className="tabular-nums">{side.legs}</span>
        </span>
    ))

    return box.matchId
        ? <button type="button" data-testid={`bracket-${box.matchId}`} data-live={box.live || undefined}
            onClick={() => onOpen(box.matchId!)} className="match-box text-sm cursor-pointer">{body}</button>
        : <div className="match-box text-sm">{body}</div>
}

export default function Bracket({ rounds, size, matches, getName, onOpen }: {
    rounds: BracketRound[]
    size: 4 | 8
    matches: Match[]
    getName: (id: string) => string
    onOpen: (matchId: string) => void
}) {
    const toBox = (slot: BracketRound['slots'][number]): Box => {
        const match = matches.find(m => m._id === slot.matchId)
        return {
            matchId: match?.status === 'pending' ? null : match?._id,
            live: match?.status === 'active',
            sides: [slot.player1, slot.player2].map(id => {
                const i = match?.players.indexOf(id) ?? -1
                return {
                    name: id === 'TBD' || id === 'BYE' ? id : getName(id),
                    legs: match && match.status !== 'pending' && i >= 0 ? match.legsWon?.[i] : undefined,
                    won: slot.winnerId === id,
                }
            }),
        }
    }
    const column = (r: BracketRound): Column => ({ title: r.roundName, boxes: r.slots.map(toBox) })
    const columns = rounds.length ? rounds.filter(r => r.bracketSide === 'winners').map(column) : placeholder(size)
    const places = rounds.filter(r => r.bracketSide === 'consolation').map(column)

    return (
        <div data-testid="bracket" className="overflow-x-auto pb-2">
            <div className="flex gap-4 min-w-max">
                {columns.map(c => (
                    <div key={c.title} className="w-44 flex flex-col">
                        <p className="text-xs font-bold text-muted mb-2">{c.title}</p>
                        <div className="flex-1 flex flex-col justify-around gap-2">
                            {c.boxes.map((box, i) => <MatchBox key={i} box={box} onOpen={onOpen} />)}
                        </div>
                    </div>
                ))}
            </div>
            {places.length > 0 && (
                <div className="flex gap-4 min-w-max mt-4">
                    {places.map(c => (
                        <div key={c.title} className="w-44 flex flex-col gap-2">
                            <p className="text-xs font-bold text-muted">{c.title}</p>
                            {c.boxes.map((box, i) => <MatchBox key={i} box={box} onOpen={onOpen} />)}
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
