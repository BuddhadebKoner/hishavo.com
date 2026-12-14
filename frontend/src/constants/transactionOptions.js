import {
  ArrowDown, ArrowUp, Banknote, BriefcaseBusiness, Car, CreditCard, Gift, Heart, House, Landmark,
  LifeBuoy, Percent, PiggyBank, Shield, ShoppingBag, Tag, Target, TrendingUp, Tv, Utensils, Wallet, Zap,
} from 'lucide-react'

export const transactionTypes = [
  { value: 'expense', label: 'Expense', Icon: ArrowDown },
  { value: 'income', label: 'Income', Icon: ArrowUp },
  { value: 'saving', label: 'Savings', Icon: PiggyBank },
]

export const accountIcons = {
  bank: Landmark,
  cash: Banknote,
  savings: PiggyBank,
  credit_card: CreditCard,
}

const categoryIcons = {
  '🏠': House,
  '🛍': ShoppingBag,
  '🍴': Utensils,
  '🍽': Utensils,
  '💼': BriefcaseBusiness,
  '🛟': LifeBuoy,
  banknote: Banknote,
  car: Car,
  gift: Gift,
  heart: Heart,
  home: House,
  house: House,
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

export function categoryIcon(icon = '') {
  const glyph = icon?.trim() ?? ''
  const iconName = glyph.replaceAll('\uFE0F', '')
  return {
    Icon: Object.hasOwn(categoryIcons, iconName) ? categoryIcons[iconName] : Tag,
    glyph: [...glyph].length <= 8 && /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(glyph) ? glyph : undefined,
  }
}

export function transactionCategoryOptions(categories, type) {
  return categories.flatMap((category) => [category, ...(category.subcategories ?? [])])
    .filter((category) => category.type === type)
    .map((category) => ({
      value: String(category.id),
      label: category.name,
      ...categoryIcon(category.icon),
    }))
}
