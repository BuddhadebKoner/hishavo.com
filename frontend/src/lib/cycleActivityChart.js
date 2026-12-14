const dayMilliseconds = 86_400_000
const dateFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const axisAmountFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1,
})

function dayNumber(date) {
  return Date.parse(`${date}T00:00:00Z`) / dayMilliseconds
}

export function formatActivityDay(day) {
  return dateFormatter.format(day * dayMilliseconds)
}

export function activityDayISO(day) {
  return new Date(day * dayMilliseconds).toISOString().slice(0, 10)
}

function axisTick(peak) {
  const target = Math.max(100, peak / 4)
  const magnitude = 10 ** Math.floor(Math.log10(target))
  return [1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= target) * magnitude
}

export function createActivityPlot(cycle, activity) {
  const start = dayNumber(cycle.start_date)
  const end = dayNumber(cycle.end_date)
  const today = dayNumber(activity.today)
  const duration = end - start + 1
  const allocated = cycle.total_allocated
  const dailyPlan = allocated / duration
  const dailyOutflows = new Map()
  let first = start
  let peak = dailyPlan

  for (const row of activity.days) {
    const day = dayNumber(row.day)
    if (day > today) continue
    const amount = row.expenses + row.savings
    dailyOutflows.set(day, amount)
    first = Math.min(first, day)
    peak = Math.max(peak, amount)
  }

  const last = Math.max(today, end)
  const plottedDays = new Set()
  if (today >= first) {
    plottedDays.add(first)
    plottedDays.add(today)
    // Adjacent zero points show gaps without allocating a point for every quiet day.
    for (const day of dailyOutflows.keys()) {
      plottedDays.add(day)
      if (day > first) plottedDays.add(day - 1)
      if (day < today) plottedDays.add(day + 1)
    }
  }

  const dailyPoints = [...plottedDays].sort((a, b) => a - b).map((day) => [day, dailyOutflows.get(day) ?? 0])
  let totalOutflow = 0
  const cumulativePoints = dailyPoints.map(([day, amount]) => {
    totalOutflow += amount
    return [day, totalOutflow]
  })
  return {
    start, end, first, last, today, dailyPlan, dailyOutflows, allocated, totalOutflow,
    dailyPoints, cumulativePoints,
    dailyTick: axisTick(peak),
    cumulativeTick: axisTick(Math.max(allocated, totalOutflow)),
  }
}

export function activityValues(plot, day, cumulative) {
  const planned = day < plot.start || day > plot.end
    ? null
    : cumulative ? plot.dailyPlan * (day - plot.start + 1) : plot.dailyPlan
  if (day > plot.today) return { actual: null, planned }
  if (!cumulative) return { actual: plot.dailyOutflows.get(day) ?? 0, planned }

  const points = plot.cumulativePoints
  let low = 0
  let high = points.length
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (points[middle][0] <= day) low = middle + 1
    else high = middle
  }
  return { actual: points[low - 1]?.[1] ?? 0, planned }
}

export function activityChartBounds(width, height) {
  return { left: 54, top: 12, right: width - 12, bottom: height - 28 }
}

export function drawActivityPlot(canvas, plot, day, cumulative) {
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  const bounds = activityChartBounds(width, height)
  if (bounds.right <= bounds.left || bounds.bottom <= bounds.top) return

  const context = canvas.getContext('2d')
  if (!context) return
  const pixelRatio = window.devicePixelRatio || 1
  canvas.width = Math.round(width * pixelRatio)
  canvas.height = Math.round(height * pixelRatio)
  context.scale(canvas.width / width, canvas.height / height)

  const style = getComputedStyle(canvas)
  const color = (name) => style.getPropertyValue(name).trim()
  const actualColor = color('--foreground')
  const planColor = color('--muted-foreground')
  const plotWidth = bounds.right - bounds.left
  const plotHeight = bounds.bottom - bounds.top
  const span = plot.last - plot.first
  const x = (value) => bounds.left + (span > 0 ? (value - plot.first) / span : 0.5) * plotWidth
  const tick = cumulative ? plot.cumulativeTick : plot.dailyTick
  const y = (value) => bounds.bottom - (value / (tick * 4)) * plotHeight

  context.font = `11px ${style.fontFamily}`
  context.fillStyle = planColor
  context.strokeStyle = color('--border')
  context.textAlign = 'right'
  context.textBaseline = 'middle'
  for (let step = 0; step <= 4; step += 1) {
    const amount = step * tick
    const lineY = y(amount)
    context.beginPath()
    context.moveTo(bounds.left, lineY)
    context.lineTo(bounds.right, lineY)
    context.stroke()
    context.fillText(axisAmountFormatter.format(amount / 100), bounds.left - 8, lineY)
  }

  context.textBaseline = 'top'
  const intervals = Math.min(Math.max(2, Math.floor(plotWidth / 90)), span)
  for (let index = 0; index <= intervals; index += 1) {
    const tickDay = plot.first + (intervals ? Math.round(index * span / intervals) : 0)
    context.textAlign = intervals === 0 ? 'center' : index === 0 ? 'left' : index === intervals ? 'right' : 'center'
    context.fillText(formatActivityDay(tickDay), x(tickDay), bounds.bottom + 10)
  }

  function drawLine(points, stroke, dash = []) {
    if (points.length === 0) return
    const [[firstDay, firstAmount]] = points
    if (points.length === 1) {
      context.fillStyle = stroke
      context.beginPath()
      context.arc(x(firstDay), y(firstAmount), 3, 0, 2 * Math.PI)
      context.fill()
      return
    }
    context.strokeStyle = stroke
    context.lineWidth = 2
    context.lineJoin = 'round'
    context.setLineDash(dash)
    context.beginPath()
    context.moveTo(x(firstDay), y(firstAmount))
    for (const [index, amount] of points.slice(1)) context.lineTo(x(index), y(amount))
    context.stroke()
    context.setLineDash([])
  }

  drawLine(cumulative ? plot.cumulativePoints : plot.dailyPoints, actualColor)
  drawLine([[plot.start, plot.dailyPlan], [plot.end, cumulative ? plot.allocated : plot.dailyPlan]], planColor, [5, 4])

  const selectedX = x(day)
  context.strokeStyle = color('--ring')
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(selectedX, bounds.top)
  context.lineTo(selectedX, bounds.bottom)
  context.stroke()

  function drawMarker(amount, colorValue) {
    context.beginPath()
    context.arc(selectedX, y(amount), 4, 0, 2 * Math.PI)
    context.fillStyle = colorValue
    context.strokeStyle = color('--card')
    context.lineWidth = 2
    context.fill()
    context.stroke()
  }

  const { actual, planned } = activityValues(plot, day, cumulative)
  if (planned !== null) drawMarker(planned, planColor)
  if (actual !== null) drawMarker(actual, actualColor)
}
