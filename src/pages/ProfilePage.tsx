import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client/react';

import { useAuth } from '../context/AuthContext';
import { MyTransactionsDocument, RefundPaymentDocument } from '../graphql/__generated__/graphql';
import { avatarUrl } from '../lib/images';
import { paths } from '../lib/paths';
import { Icons } from '../components/Icons';
import { Card } from '../components/Card';
import { Button, buttonStyles } from '../components/Button';
import { ErrorMessage } from '../components/PageStatus';
import { errorMessage } from '../lib/error-message';
import { PaymentTransactionStatus } from '../enums/payment-status.enum';
import type { PaymentTransactionEntity } from '../lib/types';

const STATUS_BADGE: Record<PaymentTransactionStatus, string> = {
  [PaymentTransactionStatus.Succeeded]: 'bg-green-50 text-green-700 border-green-100',
  [PaymentTransactionStatus.Pending]: 'bg-yellow-50 text-yellow-700 border-yellow-100',
  [PaymentTransactionStatus.Failed]: 'bg-red-50 text-red-700 border-red-100',
  [PaymentTransactionStatus.Refunded]: 'bg-slate-50 text-slate-500 border-slate-200',
};

const STATUS_LABEL: Record<PaymentTransactionStatus, string> = {
  [PaymentTransactionStatus.Succeeded]: 'Paid',
  [PaymentTransactionStatus.Pending]: 'Pending',
  [PaymentTransactionStatus.Failed]: 'Failed',
  [PaymentTransactionStatus.Refunded]: 'Refunded',
};

function formatAmount(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

function TransactionRow({ transaction }: { transaction: PaymentTransactionEntity }) {
  const [refundPayment] = useMutation(RefundPaymentDocument);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const canRefund = transaction.status === PaymentTransactionStatus.Succeeded;

  async function handleRefund() {
    if (pending) {
      return;
    }
    setPending(true);
    setError(undefined);
    try {
      // The refunded transaction comes back with its new status; Apollo merges it into the cached
      // entity by id, so this row re-renders without touching the list.
      await refundPayment({ variables: { transactionId: transaction.id } });
    } catch (refundError) {
      setError(errorMessage(refundError, 'Could not refund this payment.'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-100 last:border-0">
      <div className="text-left min-w-0">
        <p className="text-sm font-semibold text-slate-800 truncate">{transaction.post.title}</p>
        <p className="text-xs text-slate-400 mt-0.5">{new Date(transaction.createdAt).toLocaleDateString()}</p>
        {transaction.status === PaymentTransactionStatus.Failed && transaction.failureReason && (
          <p className="text-xs text-red-500 mt-0.5">{transaction.failureReason}</p>
        )}
        {error && <p className="text-xs text-red-500 mt-0.5">{error}</p>}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-sm font-bold text-slate-800">
          {formatAmount(transaction.amount, transaction.currency)}
        </span>
        <span
          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${STATUS_BADGE[transaction.status]}`}
        >
          {STATUS_LABEL[transaction.status]}
        </span>
        {canRefund && (
          <Button type="button" variant="danger" size="sm" disabled={pending} onClick={handleRefund}>
            {pending ? 'Refunding…' : 'Refund'}
          </Button>
        )}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  const { data, error: queryError } = useQuery(MyTransactionsDocument, { fetchPolicy: 'cache-and-network' });
  const transactions = data?.myTransactions;
  const error = queryError && errorMessage(queryError, 'Could not load your transactions.');

  if (!user) {
    return null;
  }

  return (
    <div className="max-w-xl space-y-6">
      <Card className="p-8 text-center">
        <img
          src={user.avatar?.url ?? avatarUrl(user.id)}
          alt={user.name}
          className="h-24 w-24 rounded-full object-cover mx-auto ring-4 ring-blue-50"
        />
        <h1 className="text-2xl font-black text-slate-900 mt-4">{user.name}</h1>
        <p className="text-slate-500">{user.email}</p>

        <dl className="mt-6 grid grid-cols-2 gap-4 text-left">
          <div className="bg-slate-50 rounded-xl p-4">
            <dt className="text-xs font-semibold text-slate-400 uppercase">Age</dt>
            <dd className="text-sm font-bold text-slate-800 mt-1">{user.age ?? '—'}</dd>
          </div>
          <div className="bg-slate-50 rounded-xl p-4">
            <dt className="text-xs font-semibold text-slate-400 uppercase">Role</dt>
            <dd className="text-sm font-bold text-slate-800 mt-1 capitalize">{user.role.toLowerCase()}</dd>
          </div>
        </dl>

        <Link to={paths.profileEdit()} className={buttonStyles({ size: 'lg', className: 'mt-6' })}>
          <Icons.Edit />
          Edit Profile
        </Link>
      </Card>

      <Card className="p-8">
        <h2 className="text-lg font-black text-slate-900 mb-4">Transactions</h2>
        {error ? (
          <ErrorMessage message={error} />
        ) : !transactions || transactions.length === 0 ? (
          <p className="text-slate-400 text-sm">{transactions ? 'No payments yet.' : 'Loading…'}</p>
        ) : (
          <div>
            {transactions.map((transaction) => (
              <TransactionRow key={transaction.id} transaction={transaction} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
