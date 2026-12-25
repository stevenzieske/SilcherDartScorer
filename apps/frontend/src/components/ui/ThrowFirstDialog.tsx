import { Dialog } from './Dialog'

export default function ThrowFirstDialog({ players, getName, onPick, onCancel }: {
    players: string[]
    getName: (id: string) => string
    onPick: (index: 0 | 1) => void
    onCancel: () => void
}) {
    return (
        <Dialog title="Who throws first?" subtitle={players.map(getName).join(' vs ')} onClose={onCancel}
            footer={<button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>}>
            <div className="flex flex-col gap-2">
                {players.map((id, i) => (
                    <button key={id} type="button" onClick={() => onPick(i as 0 | 1)} className="btn btn-secondary btn-block py-4">
                        {getName(id)}
                    </button>
                ))}
            </div>
        </Dialog>
    )
}
