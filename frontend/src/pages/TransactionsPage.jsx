import { ArrowRight, ReceiptText } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import PageHeader from '@/components/PageHeader'
import TransactionForm from '@/components/TransactionForm'
import TransactionList from '@/components/TransactionList'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { useRecentTransactions } from '@/hooks/useTransactionQueries'

export default function TransactionsPage() {
  const transactionsQuery = useRecentTransactions()
  const { openTransactionDetails } = useOutletContext()

  return (
    <main className="finance-page">
      <PageHeader icon={ReceiptText} title="Transactions" description="Record and review account activity." />

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold tracking-tight">Record a transaction</h2>
        </CardHeader>
        <CardContent>
          <TransactionForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="-my-2 flex flex-wrap items-center justify-between gap-x-3">
          <h2 className="text-lg font-semibold tracking-tight">Recent transactions</h2>
          <Link to="/transactions/history" className={buttonVariants({ variant: 'ghost', className: 'min-h-11 px-2 text-muted-foreground' })}>
            View history <ArrowRight aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent>
          <TransactionList query={transactionsQuery} emptyMessage="No transactions recorded yet." showNotes onSelect={openTransactionDetails} />
        </CardContent>
      </Card>
    </main>
  )
}
