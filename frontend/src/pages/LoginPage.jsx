import { useMutation } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'

export default function LoginPage() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const loginMutation = useMutation({
    mutationFn: ({ email, password }) => login(email, password),
    onSuccess: () => navigate('/dashboard', { replace: true }),
    onError: (error) => {
      toast.error(error.response?.data?.msg || 'Unable to log in. Please try again.')
    },
  })

  function handleSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    loginMutation.mutate({
      email: formData.get('email'),
      password: formData.get('password'),
    })
  }

  return (
    <Card className="w-full">
      <CardHeader className="space-y-1">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="text-sm text-muted-foreground">Sign in to your account.</p>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              className="h-11"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              className="h-11"
              required
            />
          </div>
          <Button className="min-h-11 w-full" type="submit" disabled={loginMutation.isPending}>
            {loginMutation.isPending && (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            )}
            {loginMutation.isPending ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center border-t py-4">
        <p className="text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{' '}
          <Link className="font-medium text-foreground underline" to="/register">Register</Link>
        </p>
      </CardFooter>
    </Card>
  )
}
