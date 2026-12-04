import { useMutation } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'
import { changePassword } from '@/services/authService'

export default function DashboardPage() {
  const { user } = useAuth()
  const passwordMutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }) =>
      changePassword(currentPassword, newPassword),
    onSuccess: () => toast.success('Password changed successfully.'),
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
    <main className="mx-auto grid max-w-5xl gap-6 p-4 sm:p-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <h1 className="text-xl font-semibold">Your profile</h1>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <p className="text-sm text-muted-foreground">Name</p>
            <p className="font-medium">{user?.name}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Email</p>
            <p className="font-medium">{user?.email}</p>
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
          <h2 className="text-xl font-semibold">Change password</h2>
          <p className="text-sm text-muted-foreground">
            Confirm your current password before choosing a new one.
          </p>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handlePasswordSubmit}>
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
              className="min-h-11 w-full"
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
    </main>
  )
}
