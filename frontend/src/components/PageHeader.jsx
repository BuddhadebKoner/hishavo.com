import { cn } from 'cn'

export default function PageHeader({ icon: Icon, title, description, action, className }) {
  return (
    <header className={cn('flex flex-wrap items-center justify-between gap-3', className)}>
      <div className="flex min-w-0 max-w-full items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-foreground">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
          {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
        </div>
      </div>
      {action}
    </header>
  )
}
