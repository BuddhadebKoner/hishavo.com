import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ChevronRight, LoaderCircle, LockKeyhole, TrendingUp, UserRound, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import ActiveCycleActivity from '@/components/ActiveCycleActivity'
import PageHeader from '@/components/PageHeader'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'
import { changePassword } from '@/services/authService'

export default function DashboardPage() {
  const { user } = useAuth()
  const passwordDialogRef = useRef(null)
  const passwordFormRef = useRef(null)
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false)

  useEffect(() => {
    const dialog = passwordDialogRef.current
    if (!dialog) return

    if (passwordDialogOpen && !dialog.open) {
      dialog.showModal()
    } else if (!passwordDialogOpen && dialog.open) {
      dialog.close()
    }
  }, [passwordDialogOpen])

  const passwordMutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }) =>
      changePassword(currentPassword, newPassword),
    onSuccess: () => {
      toast.success('Password changed successfully.')
      passwordFormRef.current?.reset()
      passwordDialogRef.current?.close()
    },
    onError: (error) => {
      toast.error(error.response?.data?.msg || 'Unable to change password. Please try again.')
    },
  })

  function handlePasswordSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const newPassword = formData.get('newPassword')

    if (newPassword !== formData.get('confirmPassword')) {
      toast.error('New passwords do not match.')
      return
    }

    passwordMutation.mutate({
      currentPassword: formData.get('currentPassword'),
      newPassword,
    })
  }

  return (
    <main className="finance-page">
      <PageHeader icon={TrendingUp} title="Dashboard" description="Track actual spending against your cycle plan." action={(
        <Link to="/analysis" className={buttonVariants({ variant: 'outline', className: 'min-h-11 gap-2 rounded-xl' })}>
          Detailed analysis <ChevronRight aria-hidden="true" />
        </Link>
      )} />
      <div className="grid gap-4 md:grid-cols-2">
        <ActiveCycleActivity />
        <Card>
          <CardHeader>
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><UserRound className="size-5" aria-hidden="true" /> Your profile</h2>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-sm text-muted-foreground">Name</p>
              <p className="font-medium [overflow-wrap:anywhere]">{user?.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium [overflow-wrap:anywhere]">{user?.email}</p>
            </div>
            {user?.created_at && (
              <div>
                <p className="text-sm text-muted-foreground">Member since</p>
                <p className="font-medium">
                  {new Date(user.created_at).toLocaleDateString()}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><LockKeyhole className="size-5" aria-hidden="true" /> Password and security</h2>
            <p className="text-sm text-muted-foreground">
              Update your password securely.
            </p>
          </CardHeader>
          <CardContent>
            <Button
              className="min-h-11 rounded-xl"
              variant="outline"
              onClick={() => setPasswordDialogOpen(true)}
            >
              <LockKeyhole className="size-4" aria-hidden="true" />
              Change password
            </Button>
          </CardContent>
        </Card>
      </div>

      <dialog
        ref={passwordDialogRef}
        aria-labelledby="change-password-title"
        className="finance-dialog surface-popover"
        onClose={() => setPasswordDialogOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) passwordDialogRef.current?.close()
        }}
      >
        <Card className="rounded-none border-0 bg-transparent bg-none shadow-none">
          <CardHeader className="flex items-start justify-between gap-4">
            <div>
              <h2 id="change-password-title" className="text-lg font-semibold tracking-tight">
                Change password
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Confirm your current password before choosing a new one.
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="size-11 shrink-0"
              aria-label="Close change password dialog"
              onClick={() => passwordDialogRef.current?.close()}
            >
              <X aria-hidden="true" />
            </Button>
          </CardHeader>
          <CardContent>
            <form ref={passwordFormRef} className="space-y-4" onSubmit={handlePasswordSubmit}>
              <div className="space-y-2">
                <Label htmlFor="currentPassword">Current password</Label>
                <Input
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  className="h-11"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newPassword">New password</Label>
                <Input
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  className="h-11"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm new password</Label>
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  className="h-11"
                  required
                />
              </div>
              <Button
                className="h-12 w-full rounded-xl"
                type="submit"
                disabled={passwordMutation.isPending}
              >
                {passwordMutation.isPending && (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                )}
                {passwordMutation.isPending ? 'Updating password…' : 'Update password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </dialog>
    </main>
  )
}
