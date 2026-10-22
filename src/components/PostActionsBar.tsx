import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApolloClient, useMutation } from '@apollo/client/react';

import { Icons } from './Icons';
import { ShareModal } from './ShareModal';
import { ConfirmDialog } from './ConfirmDialog';
import { Button, buttonStyles } from './Button';
import { useAuth } from '../context/AuthContext';
import { paths } from '../lib/paths';
import { redirectToCheckout } from '../lib/checkout';
import { errorMessage } from '../lib/error-message';
import { PublishPostDocument, RemovePostDocument, RetryPostPaymentDocument } from '../graphql/__generated__/graphql';
import { PostStatus } from '../enums/post-status.enum';
import { PostPaymentStatus } from '../enums/payment-status.enum';

interface PostActionsBarProps {
  postId: string;
  postSlug: string;
  postTitle: string;
  isOwner: boolean;
  status?: PostStatus;
  paymentStatus?: PostPaymentStatus;
  // The post's own page has nothing left to show after a delete; lists just drop the card.
  navigateAfterDelete?: boolean;
}

export function PostActionsBar({
  postId,
  postSlug,
  postTitle,
  isOwner,
  status,
  paymentStatus,
  navigateAfterDelete = false,
}: PostActionsBarProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const client = useApolloClient();
  // Both return the post's new status/paymentStatus - Apollo merges them into the cached post.
  const [publishPost] = useMutation(PublishPostDocument);
  const [retryPostPayment] = useMutation(RetryPostPaymentDocument);
  const [removePost] = useMutation(RemovePostDocument);
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  const needsFirstPublish = status !== undefined && status !== PostStatus.Published;
  const isFailedPayment = paymentStatus === PostPaymentStatus.Failed;
  const isPendingPayment = paymentStatus === PostPaymentStatus.Pending;

  async function handlePublishOrRetry() {
    if (!user || isPublishing) {
      return;
    }
    setIsPublishing(true);
    setError(undefined);
    try {
      const variables = { postId };
      const checkoutUrl = isFailedPayment
        ? (await retryPostPayment({ variables })).data?.retryPostPayment.checkoutUrl
        : (await publishPost({ variables })).data?.publishPost.checkoutUrl;
      if (checkoutUrl) {
        await redirectToCheckout(checkoutUrl);
      } else {
        navigate(paths.myPosts());
      }
    } catch (publishError) {
      setError(errorMessage(publishError, 'Could not start the payment.'));
    } finally {
      setIsPublishing(false);
    }
  }

  async function handleDelete() {
    setConfirmOpen(false);
    if (!user) {
      return;
    }
    setError(undefined);
    try {
      await removePost({ variables: { id: postId } });
    } catch (deleteError) {
      setError(errorMessage(deleteError, 'Could not delete the post.'));

      return;
    }
    // Leave the post's own page first, so its query doesn't try to refetch the evicted post.
    if (navigateAfterDelete) {
      navigate(paths.myPosts());
    }
    // Evicting the post removes it from every cached list (feed pages, My Posts) at once - Apollo
    // filters dangling references out of list fields - so nothing needs refetching.
    const { cache } = client;
    cache.evict({ id: cache.identify({ __typename: 'PostEntity', id: postId }) });
    cache.gc();
  }

  return (
    <div className="pt-4 border-t border-slate-100">
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      <div className="flex items-center justify-between">
        <Button type="button" variant="chip" size="sm" onClick={() => setShareOpen(true)}>
          <Icons.Share />
          Share
        </Button>

        {isOwner && (
          <div className="flex items-center space-x-2">
            {isPendingPayment && (
              <span className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-yellow-50 text-yellow-700 border border-yellow-100">
                Payment Pending
              </span>
            )}

            {needsFirstPublish && !isPendingPayment && (
              <Button type="button" variant="chip" size="sm" disabled={isPublishing} onClick={handlePublishOrRetry}>
                {isPublishing ? 'Redirecting…' : isFailedPayment ? 'Retry Payment' : 'Publish'}
              </Button>
            )}

            <Link to={paths.myPostEdit(postId)} className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
              <Icons.Edit />
              Edit
            </Link>
            <Button type="button" variant="danger" size="sm" onClick={() => setConfirmOpen(true)} title="Delete post">
              <Icons.Delete />
              <span className="ml-1">Delete</span>
            </Button>
          </div>
        )}

        <ShareModal
          postId={postId}
          postSlug={postSlug}
          postTitle={postTitle}
          open={shareOpen}
          onClose={() => setShareOpen(false)}
        />

        <ConfirmDialog
          open={confirmOpen}
          title="Delete this post?"
          message="This action cannot be undone."
          confirmLabel="Delete"
          onCancel={() => setConfirmOpen(false)}
          onConfirm={handleDelete}
        />
      </div>
    </div>
  );
}
