import { Outlet } from 'react-router-dom'
import ThemeToggle from '@/components/ThemeToggle'

export default function AuthLayout() {
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4">
      <div className="fixed right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="mx-auto w-full max-w-sm">
        <Outlet />
      </div>
    </main>
  )
}