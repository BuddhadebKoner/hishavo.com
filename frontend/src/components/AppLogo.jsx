import { useTheme } from 'next-themes'
import { cn } from '@/lib/utils'

export default function AppLogo({ compact = false, alt = 'hishavo', className }) {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'
  const icon = isDark ? '/Dark_mode.png' : '/Light_mode.png'
  const wordmark = isDark ? '/Hishavo_dark.png' : '/Hishavo_light.png'

  return (
    <img
      src={compact ? icon : wordmark}
      alt={alt}
      width={compact ? 1254 : 2172}
      height={compact ? 1254 : 724}
      className={cn(compact ? 'size-9 shrink-0 rounded-md' : 'h-11 w-auto rounded-lg', className)}
    />
  )
}
