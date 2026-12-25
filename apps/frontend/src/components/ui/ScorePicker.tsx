export type StartingScore = 301 | 501 | 701

export default function ScorePicker({ value, onChange }: { value: StartingScore; onChange: (value: StartingScore) => void }) {
    return (
        <div className="field">
            <span className="field-label">Starting score</span>
            <div className="segments segments-block">
                {([301, 501, 701] as const).map(score => (
                    <button key={score} type="button" className="segment" aria-pressed={value === score} onClick={() => onChange(score)}>
                        {score}
                    </button>
                ))}
            </div>
        </div>
    )
}
