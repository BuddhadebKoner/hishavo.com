import { useMutation } from '@tanstack/react-query'
import { LoaderCircle, UserPlus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import PageHeader from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'

export default function RegisterPage() {
  const navigate = useNavigate()
  const { register } = useAuth()
  const registerMutation = useMutation({
    mutationFn: ({ name, email, password }) => register(name, email, password),
    onSuccess: () => navigate('/home', { replace: true }),
    onError: (error) => {
      toast.error(error.response?.data?.msg || 'Unable to register. Please try again.')
    },
  })

  function handleSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const password = formData.get('password')

    if (password !== formData.get('confirmPassword')) {
      toast.error('Passwords do not match.')
      return
    }

    registerMutation.mutate({
      name: formData.get('name'),
      email: formData.get('email'),
      password,
    })
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <PageHeader icon={UserPlus} title="Create account" />
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              name="name"
              autoComplete="name"
              className="h-11"
              required
            />
          </div>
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
              autoComplete="new-password"
              className="h-11"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm password</Label>
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              className="h-11"
              required
            />
          </div>
          <Button className="h-12 w-full rounded-xl" type="submit" disabled={registerMutation.isPending}>
            {registerMutation.isPending && (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            )}
            {registerMutation.isPending ? 'Creating account…' : 'Register'}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center border-t py-4">
        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4" to="/login">Sign in</Link>
        </p>
      </CardFooter>
    </Card>
  )
}
