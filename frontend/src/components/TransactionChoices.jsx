import { useId } from 'react'

export default function TransactionChoices({
  label, name, options, value, onChange, error, disabled, equalWidth = false, compact = false, children,
}) {
  const errorId = useId()
  const segmented = equalWidth && compact
  const layout = equalWidth
    ? segmented ? 'grid grid-cols-3 gap-1 rounded-xl bg-muted p-1' : 'grid grid-cols-3 gap-2 sm:gap-3'
    : 'flex flex-wrap gap-2'
  const shape = equalWidth && !compact
    ? 'min-h-20 w-full flex-col justify-center rounded-xl px-2 py-3 sm:min-h-24'
    : segmented ? 'min-h-11 w-full justify-center rounded-lg border-transparent px-1 text-xs' : 'min-h-11 rounded-full px-3 py-2'
  const surface = segmented
    ? 'text-muted-foreground peer-checked:border-border peer-checked:bg-background peer-checked:text-foreground'
    : 'border-input bg-background text-foreground peer-checked:border-selection-border peer-checked:bg-selection-surface peer-checked:text-selection'

  return (
    <fieldset
      className={compact ? 'min-w-0' : 'min-w-0 sm:col-span-2 lg:col-span-3'}
      disabled={disabled}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className="mb-2 p-0 text-sm font-semibold">{label}</legend>
      <div className={layout}>
        {options.map(({ value: optionValue, label: optionLabel, Icon, glyph, detail }) => (
          <label key={optionValue} className="relative flex min-w-0 max-w-full">
            <input
              className="peer sr-only"
              type="radio"
              name={name}
              value={optionValue}
              checked={value === optionValue}
              aria-invalid={error ? true : undefined}
              onChange={() => onChange(optionValue)}
            />
            <span className={`flex max-w-full cursor-pointer items-center gap-2 border font-medium transition-colors hover:bg-muted peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background peer-disabled:cursor-default peer-disabled:opacity-60 motion-reduce:transition-none ${surface} ${shape} ${segmented ? '' : 'text-sm'}`}>
              {!segmented && (glyph
                ? <span className="flex size-4 shrink-0 items-center justify-center text-sm" aria-hidden="true">{glyph}</span>
                : <Icon className={equalWidth ? 'size-5 shrink-0' : 'size-4 shrink-0'} aria-hidden="true" />)}
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {optionLabel}
                {detail && <span className="ms-2 inline-block text-xs opacity-80">{detail}</span>}
              </span>
            </span>
          </label>
        ))}
      </div>
      {children}
      {error && <p id={errorId} role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </fieldset>
  )
}
