import { LoaderCircle } from 'lucide-react'
import AppLogo from '@/components/AppLogo'

export default function SplashScreen() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="flex w-full max-w-xs flex-col items-center gap-6">
        <AppLogo className="h-auto w-56 max-w-full rounded-xl" />
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          Checking your session…
        </p>
      </div>
    </main>
  )
}
