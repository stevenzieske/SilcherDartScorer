export default function Switch({ label, hint, checked, onChange }: {
    label: string
    hint: string
    checked: boolean
    onChange: (checked: boolean) => void
}) {
    return (
        <div className="flex items-center justify-between gap-4">
            <div>
                <p className="font-semibold">{label}</p>
                <p className="field-hint">{hint}</p>
            </div>
            <button type="button" role="switch" aria-checked={checked} aria-label={label}
                className="switch shrink-0" onClick={() => onChange(!checked)} />
        </div>
    )
}
