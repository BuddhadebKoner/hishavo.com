import { Navigate, Outlet } from 'react-router-dom'
import AppLogo from '@/components/AppLogo'
import ThemeToggle from '@/components/ThemeToggle'
import { useAuth } from '@/context/AuthContext'

export default function AuthLayout() {
  const { isAuthenticated } = useAuth()
  if (isAuthenticated) return <Navigate to="/home" replace />

  return (
    <main className="flex min-h-dvh flex-col px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 py-2 sm:px-2">
        <AppLogo />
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
