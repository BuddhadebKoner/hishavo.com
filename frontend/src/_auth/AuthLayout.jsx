import { Outlet } from 'react-router-dom'
import ThemeToggle from '@/components/ThemeToggle'

export default function AuthLayout() {
  return (
    <main className="flex min-h-dvh flex-col px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 py-2 sm:px-2">
        <span className="text-sm font-semibold tracking-tight">Finance App</span>
        <ThemeToggle />
      </div>
      <div className="flex flex-1 items-center justify-center py-6">
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </div>
    </main>
  )
}
