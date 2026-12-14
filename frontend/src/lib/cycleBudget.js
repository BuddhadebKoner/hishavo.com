const currencyFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const summaryCurrencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
})

export function formatBudgetAmount(paise, { trimTrailingZeros = false } = {}) {
  const formatter = trimTrailingZeros ? summaryCurrencyFormatter : currencyFormatter
  return paise == null ? '—' : formatter.format(paise / 100)
}

export function formatCycleDate(value, { locale, includeYear = true } = {}) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(locale, {
    year: includeYear ? 'numeric' : undefined,
    month: 'short',
    day: 'numeric',
  })
}
