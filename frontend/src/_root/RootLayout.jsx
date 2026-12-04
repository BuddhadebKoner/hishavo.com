import { useMutation } from '@tanstack/react-query'
import { Link, Outlet, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import ThemeToggle from '@/components/ThemeToggle'
import { useAuth } from '@/context/AuthContext'

export default function RootLayout() {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => navigate('/login', { replace: true }),
  })

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b px-4 py-3">
        <Link className="font-semibold" to="/dashboard">Finance App</Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button
            variant="outline"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
          >
            {logoutMutation.isPending ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </header>
      {logoutMutation.isError && (
        <p className="px-4 pt-3 text-sm text-destructive" role="alert">
          {logoutMutation.error.response?.data?.msg || 'Unable to sign out. Please try again.'}
        </p>
      )}
      <Outlet />
    </div>
  )
}