import {
  ArrowDown, ArrowUp, Banknote, CreditCard, Landmark, PiggyBank,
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

export function flattenCategories(categories) {
  return categories.flatMap((category) => [category, ...(category.subcategories ?? [])])
}

export function transactionCategoryOptions(categories, type) {
  return flattenCategories(categories)
    .filter((category) => category.type === type)
    .map((category) => ({
      value: String(category.id),
      label: category.name,
      category,
    }))
}
