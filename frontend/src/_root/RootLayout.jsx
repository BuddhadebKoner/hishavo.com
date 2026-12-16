import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  ChartNoAxesCombined,
  Grid2X2,
  History,
  House,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  Settings,
  Tags,
  TrendingUp,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useMatch, useNavigate } from 'react-router-dom'
import AppLogo from '@/components/AppLogo'
import FinanceActionDialog from '@/components/FinanceActionDialog'
import { Button } from '@/components/ui/button'
import ThemeToggle from '@/components/ThemeToggle'
import { useAuth } from '@/context/AuthContext'

const allPages = [
  { label: 'Home', to: '/home', Icon: House },
  { label: 'Transactions', to: '/transactions', Icon: ReceiptText },
  { label: 'Transaction history', to: '/transactions/history', Icon: History },
  { label: 'Accounts', to: '/accounts', Icon: Landmark },
  { label: 'Salary cycles', to: '/cycles', Icon: CalendarDays },
  { label: 'Categories', to: '/categories', Icon: Tags },
  { label: 'Dashboard', to: '/dashboard', Icon: LayoutDashboard },
  { label: 'Analysis', to: '/analysis', Icon: ChartNoAxesCombined },
  { label: 'Settings', to: '/settings', Icon: Settings },
]

const mobileNavigation = [
  { label: 'Home', to: '/home', Icon: House },
  { label: 'Activity', to: '/transactions', Icon: ArrowLeftRight },
  { label: 'Add', Icon: Plus },
  { label: 'Budget', to: '/cycles#active-budget', Icon: ChartNoAxesColumnIncreasing },
  { label: 'Analytics', to: '/dashboard', Icon: TrendingUp },
]
const mobileItemClass = 'flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium leading-tight hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-safe:transition-colors'

export default function RootLayout() {
  const navigate = useNavigate()
  const { key: locationKey } = useLocation()
  const isHome = Boolean(useMatch('/home'))
  const { logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [panel, setPanel] = useState(null)
  const menuDialogRef = useRef(null)
  const nextPanelId = useRef(0)
  const activePanel = panel?.locationKey === locationKey ? panel : null

  useEffect(() => {
    setPanel((current) => current?.locationKey === locationKey ? current : null)
  }, [locationKey])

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

  function openMenu() {
    setMenuOpen(true)
  }

  function openPanel(content, trigger = document.activeElement) {
    setPanel({
      ...content,
      id: ++nextPanelId.current,
      open: true,
      mobile: !window.matchMedia('(min-width: 48rem)').matches,
      trigger,
      locationKey,
    })
  }

  function openTransaction(type = 'expense', category = '', trigger) {
    openPanel({ kind: 'transaction', type, category }, trigger)
  }

  function openCategoryPicker(trigger) {
    openPanel({ kind: 'categories' }, trigger)
  }

  function openTransactionDetails(transaction, trigger) {
    openPanel({ kind: 'details', transaction }, trigger)
  }

  function closePanel(id) {
    setPanel((current) => current?.id === id && current.open ? { ...current, open: false } : current)
  }

  return (
    <div className="min-h-screen pt-[env(safe-area-inset-top)] pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="surface-navigation border-b bg-popover text-popover-foreground">
        <div className="mx-auto flex min-w-0 max-w-5xl items-center gap-2 px-4 py-2 sm:px-6">
          <div className="hidden md:block">
            <Button variant="ghost" size="icon" className="size-11" aria-label="Open navigation menu" aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls="all-pages" onClick={openMenu}>
              <Menu aria-hidden="true" />
            </Button>
          </div>
          <Link to="/home" aria-label="hishavo home" className="mr-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <AppLogo />
          </Link>
          {!isHome && (
            <Button type="button" variant="ghost" className="h-11 gap-2 rounded-xl px-2 md:hidden" aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls="all-pages" onClick={openMenu}>
              <Grid2X2 className="size-4" aria-hidden="true" /> All
            </Button>
          )}
          <ThemeToggle />
        </div>
      </header>

      <dialog
        id="all-pages"
        ref={menuDialogRef}
        aria-labelledby="navigation-title"
        className="fixed inset-0 m-auto max-h-none w-[calc(100%-2rem)] max-w-sm overflow-hidden rounded-2xl border bg-popover p-0 text-popover-foreground backdrop:bg-scrim md:m-0 md:h-dvh md:w-screen md:max-w-none md:rounded-none md:border-0 md:bg-transparent"
        onClose={() => setMenuOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu()
        }}
      >
        <aside
          className="surface-popover flex max-h-[calc(100dvh_-_max(2rem,calc(env(safe-area-inset-top)_+_env(safe-area-inset-bottom))))] w-full flex-col bg-popover md:h-full md:max-h-none md:w-[min(20rem,85vw)] md:border-r md:px-5 md:pt-[env(safe-area-inset-top)] md:pb-[env(safe-area-inset-bottom)]"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 md:px-0">
            <h2 id="navigation-title" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <AppLogo compact alt="" />
              All pages
            </h2>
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

          <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-4 py-2 md:px-0" aria-label="All pages">
            {allPages.map(({ label, to, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to !== '/accounts'}
                onClick={closeMenu}
                className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring ${isActive ? 'bg-selection-surface text-selection' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'}`}
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto shrink-0 space-y-3 border-t p-4 md:px-0">
            {logoutMutation.isError && (
              <p className="text-sm text-destructive" role="alert">
                {logoutMutation.error.response?.data?.msg || 'Unable to sign out. Please try again.'}
              </p>
            )}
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

      <Outlet context={{ menuOpen, openMenu, openTransaction, openCategoryPicker, openTransactionDetails }} />
      <ScrollRestoration />

      <nav aria-label="Mobile navigation" className="surface-navigation fixed inset-x-0 bottom-0 z-30 border-t bg-popover pb-[env(safe-area-inset-bottom)] supports-[backdrop-filter:blur(12px)]:bg-popover/90 supports-[backdrop-filter:blur(12px)]:backdrop-blur-md md:hidden">
        <div className="mx-auto grid h-[4.5rem] max-w-lg grid-cols-5 items-center px-2">
          {mobileNavigation.map(({ label, to, Icon }) => to ? (
            <NavLink key={label} to={to} className={({ isActive }) => `${mobileItemClass} ${isActive ? 'bg-selection-surface font-semibold text-selection' : 'text-muted-foreground'}`}>
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </NavLink>
          ) : (
            <button key={label} type="button" aria-haspopup="dialog" className={`${mobileItemClass} cursor-pointer gap-0.5 text-muted-foreground`} onClick={(event) => openTransaction('expense', '', event.currentTarget)}>
              <span className="primary-action grid size-12 place-items-center rounded-full bg-primary text-primary-foreground motion-safe:active:scale-95"><Plus className="size-6" aria-hidden="true" /></span>
              {label}
            </button>
          ))}
        </div>
      </nav>

      {activePanel && (
        <FinanceActionDialog
          key={activePanel.id}
          panel={activePanel}
          onClose={() => closePanel(activePanel.id)}
          onClosed={() => setPanel((current) => current?.id === activePanel.id && !current.open ? null : current)}
          onSelectCategory={(category) => setPanel((current) => ({ ...current, kind: 'transaction', type: 'expense', category }))}
        />
      )}
    </div>
  )
}
