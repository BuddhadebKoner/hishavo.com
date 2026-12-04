import { LoaderCircle } from 'lucide-react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'

export default function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <LoaderCircle
          className="size-8 animate-spin text-muted-foreground"
          aria-label="Checking your session"
        />
      </main>
    )
  }

  return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace />
}
