import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  ChartNoAxesCombined,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  Settings,
  Tags,
  Wallet,
  WalletCards,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import ThemeToggle from '@/components/ThemeToggle'
import { useAuth } from '@/context/AuthContext'

export default function RootLayout() {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuDialogRef = useRef(null)

  useEffect(() => {
    const dialog = menuDialogRef.current
    if (!dialog) return

    if (menuOpen && !dialog.open) {
      dialog.showModal()
    } else if (!menuOpen && dialog.open) {
      dialog.close()
    }
  }, [menuOpen])

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      setMenuOpen(false)
      navigate('/login', { replace: true })
    },
  })

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Open navigation menu"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <Menu aria-hidden="true" />
        </Button>
        <Link className="font-semibold" to="/dashboard">Finance App</Link>
      </header>

      <dialog
        ref={menuDialogRef}
        aria-labelledby="navigation-title"
        className="fixed inset-0 m-0 h-dvh w-screen max-w-none border-0 bg-transparent p-0 text-foreground backdrop:bg-black/50"
        onClose={() => setMenuOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu()
        }}
      >
        <aside
          className="flex h-full w-[min(20rem,85vw)] flex-col border-r bg-background p-5 shadow-xl"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="mb-6 flex items-center justify-between">
            <h2 id="navigation-title" className="text-lg font-semibold">Finance App</h2>
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Close navigation menu"
              onClick={closeMenu}
            >
              <X aria-hidden="true" />
            </Button>
          </div>

          <nav className="flex flex-1 flex-col gap-1 overflow-y-auto" aria-label="Main navigation">
            <NavLink
              to="/dashboard"
              onClick={closeMenu}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted ${
                  isActive ? 'bg-muted text-foreground' : 'text-muted-foreground'
                }`
              }
            >
              <LayoutDashboard className="size-4" aria-hidden="true" />
              Dashboard
            </NavLink>
            <NavLink
              to="/cycles"
              onClick={closeMenu}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted ${
                  isActive ? 'bg-muted text-foreground' : 'text-muted-foreground'
                }`
              }
            >
              <WalletCards className="size-4" aria-hidden="true" />
              Salary cycles
            </NavLink>
            <NavLink
              to="/accounts"
              onClick={closeMenu}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted ${
                  isActive ? 'bg-muted text-foreground' : 'text-muted-foreground'
                }`
              }
            >
              <Wallet className="size-4" aria-hidden="true" />
              Accounts
            </NavLink>
            <NavLink
              to="/transactions"
              onClick={closeMenu}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted ${
                  isActive ? 'bg-muted text-foreground' : 'text-muted-foreground'
                }`
              }
            >
              <ReceiptText className="size-4" aria-hidden="true" />
              Transactions
            </NavLink>
            <NavLink
              to="/categories"
              onClick={closeMenu}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted ${
                  isActive ? 'bg-muted text-foreground' : 'text-muted-foreground'
                }`
              }
            >
              <Tags className="size-4" aria-hidden="true" />
              Categories
            </NavLink>
            <NavLink
              to="/analysis"
              onClick={closeMenu}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted ${
                  isActive ? 'bg-muted text-foreground' : 'text-muted-foreground'
                }`
              }
            >
              <ChartNoAxesCombined className="size-4" aria-hidden="true" />
              Analysis
            </NavLink>
            <NavLink
              to="/settings"
              onClick={closeMenu}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted ${
                  isActive ? 'bg-muted text-foreground' : 'text-muted-foreground'
                }`
              }
            >
              <Settings className="size-4" aria-hidden="true" />
              Settings
            </NavLink>
          </nav>

          <div className="mt-auto space-y-3 border-t pt-4">
            {logoutMutation.isError && (
              <p className="text-sm text-destructive" role="alert">
                {logoutMutation.error.response?.data?.msg || 'Unable to sign out. Please try again.'}
              </p>
            )}
            <div className="flex min-h-11 items-center justify-between rounded-lg px-3">
              <span className="text-sm font-medium">Theme</span>
              <ThemeToggle />
            </div>
            <Button
              variant="outline"
              className="min-h-11 w-full justify-start"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
            >
              <LogOut aria-hidden="true" />
              {logoutMutation.isPending ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </aside>
      </dialog>

      <Outlet />
    </div>
  )
}
