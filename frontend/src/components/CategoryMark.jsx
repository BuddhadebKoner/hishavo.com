import {
  Banknote, BriefcaseBusiness, Car, CreditCard, Gift, Heart, House, Landmark, LifeBuoy,
  Percent, PiggyBank, Shield, ShoppingBag, Tag, Target, TrendingUp, Tv, Utensils, Wallet, Zap,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const namedIcons = {
  banknote: Banknote,
  'briefcase-business': BriefcaseBusiness,
  car: Car,
  'credit-card': CreditCard,
  gift: Gift,
  heart: Heart,
  home: House,
  house: House,
  landmark: Landmark,
  'life-buoy': LifeBuoy,
  percent: Percent,
  'piggy-bank': PiggyBank,
  shield: Shield,
  'shopping-bag': ShoppingBag,
  target: Target,
  'trending-up': TrendingUp,
  tv: Tv,
  utensils: Utensils,
  wallet: Wallet,
  zap: Zap,
}

export default function CategoryMark({ category, fallback: FallbackIcon = Tag, className }) {
  const icon = category?.icon?.trim() ?? ''
  const color = category?.color?.trim()
  const hasColor = color && CSS.supports('color', color)
  const isEmoji = [...icon].length <= 12 && /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(icon)
  const Icon = Object.hasOwn(namedIcons, icon) ? namedIcons[icon] : FallbackIcon

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center text-lg leading-none',
        category && 'size-7 rounded-lg bg-muted',
        hasColor && 'category-mark-gloss',
        className,
      )}
      style={hasColor ? { '--category-color': color } : undefined}
      aria-hidden="true"
    >
      {isEmoji ? icon : <Icon className="size-5 shrink-0" />}
      {hasColor && <span className="absolute right-0 bottom-0 size-2.5 rounded-full ring-1 ring-background" style={{ backgroundColor: color }} />}
    </span>
  )
}
