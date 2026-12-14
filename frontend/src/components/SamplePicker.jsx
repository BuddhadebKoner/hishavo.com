import { useId, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

export default function SamplePicker({ label, samples, onLoad, isPending, disabled }) {
  const inputId = useId()
  const [sampleIndex, setSampleIndex] = useState(0)

  return (
    <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-muted/40 p-3">
      <div className="min-w-36 flex-1 space-y-2">
        <Label htmlFor={inputId}>{label}</Label>
        <select
          id={inputId}
          className="finance-select"
          value={sampleIndex}
          disabled={disabled || isPending}
          onChange={(event) => setSampleIndex(Number(event.target.value))}
        >
          {samples.map((sample, index) => (
            <option key={sample.name} value={index}>{sample.name}</option>
          ))}
        </select>
      </div>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 rounded-xl"
        disabled={disabled || isPending}
        onClick={() => onLoad(samples[sampleIndex])}
      >
        {isPending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
        {isPending ? 'Loading sample…' : 'Load sample'}
      </Button>
    </div>
  )
}
