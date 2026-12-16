import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTheme } from 'next-themes'
import { Bell, CalendarDays, LoaderCircle, Save, Settings } from 'lucide-react'
import { toast } from 'sonner'
import PageHeader from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getSettings, updateSettings } from '@/services/settingsService'

const commonTimezones = ['Asia/Kolkata', 'UTC', 'America/New_York', 'Europe/London', 'Asia/Dubai']
const themeOptions = ['system', 'light', 'dark']

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const { theme, setTheme } = useTheme()
  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: getSettings,
    staleTime: 60_000,
  })
  const settings = settingsQuery.data?.data

  useEffect(() => {
    if (settingsQuery.isError) {
      toast.error(settingsQuery.error.response?.data?.msg || 'Unable to load settings.')
    }
  }, [settingsQuery.isError, settingsQuery.error])

  useEffect(() => {
    if (!themeOptions.includes(settings?.theme)) return
    try {
      // Use the account preference when the browser has no choice saved yet.
      if (!themeOptions.includes(localStorage.getItem('theme'))) setTheme(settings.theme)
    } catch {
      // The active theme can still be changed when storage is unavailable.
    }
  }, [settings?.theme, setTheme])

  const saveMutation = useMutation({
    mutationFn: updateSettings,
    onSuccess: async (response) => {
      queryClient.setQueryData(['settings'], response)
      if (themeOptions.includes(response.data?.theme)) {
        setTheme(response.data.theme)
      }
      toast.success('Settings saved.')
      await queryClient.invalidateQueries({ queryKey: ['settings'] })
    },
    onError: (error) => toast.error(error.response?.data?.msg || 'Unable to save settings.'),
  })

  function handleSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    saveMutation.mutate({
      currency: String(formData.get('currency')),
      timezone: String(formData.get('timezone')),
      date_format: String(formData.get('dateFormat')),
      salary_day: Number(formData.get('salaryDay')),
      cycle_duration: Number(formData.get('cycleDuration')),
      auto_carry_forward: formData.get('autoCarryForward') === 'on',
      budget_alert_threshold: Number(formData.get('budgetAlertThreshold')),
      notifications_enabled: formData.get('notificationsEnabled') === 'on',
      theme: String(formData.get('theme')),
    })
  }

  return (
    <main className="finance-page max-w-3xl">
      <PageHeader icon={Settings} title="Settings" description="Manage your account preferences." />

      {settingsQuery.isPending && (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Loading settings…
        </div>
      )}
      {settingsQuery.isError && (
        <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
          {settingsQuery.error.response?.data?.msg || 'The settings service is currently unavailable.'}
        </p>
      )}
      {settings && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold tracking-tight">Regional and display preferences</h2>
          </CardHeader>
          <CardContent>
            <form key={JSON.stringify(settings)} className="space-y-6" onSubmit={handleSubmit}>
              <section className="grid gap-4 sm:grid-cols-2" aria-label="Regional preferences">
                <div className="space-y-2">
                  <Label htmlFor="currency">Currency</Label>
                  <Input id="currency" name="currency" value={settings.currency || 'INR'} className="h-11" readOnly />
                  <p className="text-xs text-muted-foreground">The current account ledger supports INR.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="timezone">Timezone</Label>
                  <select
                    id="timezone"
                    name="timezone"
                    defaultValue={settings.timezone || 'Asia/Kolkata'}
                    className="finance-select"
                  >
                    {!commonTimezones.includes(settings.timezone) && (
                      <option value={settings.timezone}>{settings.timezone}</option>
                    )}
                    {commonTimezones.map((timezone) => (
                      <option key={timezone} value={timezone}>{timezone}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="dateFormat">Date format</Label>
                  <select
                    id="dateFormat"
                    name="dateFormat"
                    defaultValue={settings.date_format || 'DD-MM-YYYY'}
                    className="finance-select"
                  >
                    {['DD-MM-YYYY', 'MM-DD-YYYY', 'YYYY-MM-DD'].map((format) => (
                      <option key={format} value={format}>{format}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="theme">Theme</Label>
                  <select
                    key={theme}
                    id="theme"
                    name="theme"
                    defaultValue={themeOptions.includes(theme) ? theme : settings.theme || 'system'}
                    className="finance-select"
                  >
                    {themeOptions.map((option) => (
                      <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </section>

              <section className="grid gap-4 border-t pt-5 sm:grid-cols-2" aria-labelledby="cycle-preferences">
                <h2 id="cycle-preferences" className="flex items-center gap-2 text-base font-semibold tracking-tight sm:col-span-2"><CalendarDays className="size-5" aria-hidden="true" /> Salary cycles</h2>
                <div className="space-y-2">
                  <Label htmlFor="salaryDay">Usual salary day</Label>
                  <Input id="salaryDay" name="salaryDay" type="number" min="1" max="31" defaultValue={settings.salary_day ?? 1} className="h-11" required />
                  <p className="text-xs text-muted-foreground">A reminder/default for the day your salary arrives.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cycleDuration">Default cycle length (days)</Label>
                  <Input id="cycleDuration" name="cycleDuration" type="number" min="1" max="366" defaultValue={settings.cycle_duration ?? 30} className="h-11" required />
                </div>
              </section>

              <section className="space-y-4 border-t pt-5" aria-labelledby="notification-preferences">
                <h2 id="notification-preferences" className="flex items-center gap-2 text-base font-semibold tracking-tight"><Bell className="size-5" aria-hidden="true" /> Notifications and budgeting</h2>
                <div className="space-y-2">
                  <Label htmlFor="budgetAlertThreshold">Budget alert threshold (%)</Label>
                  <Input
                    id="budgetAlertThreshold"
                    name="budgetAlertThreshold"
                    type="number"
                    min="1"
                    max="100"
                    defaultValue={settings.budget_alert_threshold ?? 80}
                    className="h-11 sm:max-w-xs"
                    required
                  />
                </div>
                <label className="flex min-h-11 items-center gap-3 rounded-xl border bg-muted/30 px-3 py-2 text-sm">
                  <input type="checkbox" name="autoCarryForward" className="size-4 shrink-0 accent-primary" defaultChecked={settings.auto_carry_forward === true} />
                  Carry a cycle's closing balance into the next cycle by default
                </label>
                <label className="flex min-h-11 items-center gap-3 rounded-xl border bg-muted/30 px-3 py-2 text-sm">
                  <input type="checkbox" name="notificationsEnabled" className="size-4 shrink-0 accent-primary" defaultChecked={settings.notifications_enabled === true} />
                  Enable budget and cycle notifications
                </label>
              </section>

              <Button className="h-12 w-full rounded-xl px-4 sm:w-auto" type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending
                  ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  : <Save className="size-4" aria-hidden="true" />}
                {saveMutation.isPending ? 'Saving settings…' : 'Save settings'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </main>
  )
}
