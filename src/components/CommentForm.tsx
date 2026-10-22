import { useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import { CommentFormField } from '../enums/comment-form-field.enum';
import { StarRating } from './StarRating';
import { Button } from './Button';
import { cardClassName } from './Card';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/error-message';
import {
  CommentFieldsFragmentDoc,
  CommentPostAggregatesFragmentDoc,
  CommentsByPostDocument,
  CreateCommentDocument,
  UpdateCommentDocument,
} from '../graphql/__generated__/graphql';

interface CommentFormProps {
  postId: string;
  commentId?: string;
  initialContent?: string;
  initialRating?: number;
  submitLabel: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function CommentForm({
  postId,
  commentId,
  initialContent = '',
  initialRating = 0,
  submitLabel,
  onSuccess,
  onCancel,
}: CommentFormProps) {
  const { user } = useAuth();
  const client = useApolloClient();
  const [createComment] = useMutation(CreateCommentDocument);
  const [updateComment] = useMutation(UpdateCommentDocument);
  const [rating, setRating] = useState(initialRating);
  const [content, setContent] = useState(initialContent);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  // The post's current aggregates, read straight from the cache - used to predict the server's
  // recomputed values for the optimistic response.
  function readPostAggregates() {
    return client.readFragment({
      id: client.cache.identify({ __typename: 'PostEntity', id: postId }),
      fragment: CommentPostAggregatesFragmentDoc,
    });
  }

  function submitCreate() {
    if (!user) {
      return;
    }
    const now = new Date().toISOString();
    const aggregates = readPostAggregates();
    const commentCount = aggregates?.commentCount ?? 0;
    const averageRating = ((aggregates?.averageRating ?? 0) * commentCount + rating) / (commentCount + 1);

    return createComment({
      variables: { createCommentInput: { postId, content, rating } },
      // Rendered immediately with a temporary id; Apollo swaps it for the server's comment (and drops
      // it again if the mutation fails).
      optimisticResponse: {
        createComment: {
          __typename: 'CommentEntity',
          id: `optimistic-${crypto.randomUUID()}`,
          content,
          rating,
          postId,
          authorId: user.id,
          createdAt: now,
          updatedAt: now,
          author: {
            __typename: 'UserEntity',
            id: user.id,
            name: user.name,
            avatar: user.avatar ? { __typename: 'UserAvatarEntity', id: user.avatar.id, url: user.avatar.url } : null,
          },
          post: { __typename: 'PostEntity', id: postId, commentCount: commentCount + 1, averageRating },
        },
      },
      // A new entity isn't in any list yet - append it to this post's cached comments. Runs once for
      // the optimistic result and again for the real one.
      update(cache, { data }) {
        const created = data?.createComment;
        if (!created) {
          return;
        }
        cache.updateQuery({ query: CommentsByPostDocument, variables: { postId } }, (existing) =>
          existing ? { commentsByPost: [...existing.commentsByPost, created] } : existing,
        );
      },
    });
  }

  function submitUpdate(id: string) {
    const existing = client.readFragment({
      id: client.cache.identify({ __typename: 'CommentEntity', id }),
      fragment: CommentFieldsFragmentDoc,
    });
    const aggregates = readPostAggregates();

    // No `update` needed: the result is a normalized CommentEntity, so Apollo merges it into the
    // cached comment by id and every list holding it re-renders.
    return updateComment({
      variables: { updateCommentInput: { id, content, rating } },
      optimisticResponse:
        existing && aggregates
          ? {
              updateComment: {
                ...existing,
                content,
                rating,
                updatedAt: new Date().toISOString(),
                post: { ...aggregates, __typename: 'PostEntity' },
              },
            }
          : undefined,
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || rating === 0) {
      return;
    }

    setPending(true);
    setError(undefined);
    try {
      await (commentId ? submitUpdate(commentId) : submitCreate());

      if (!commentId) {
        setContent(initialContent);
        setRating(initialRating);
      }
      onSuccess?.();
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={`${cardClassName} p-4 space-y-3`}>
      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">{error}</p>}

      <textarea
        name={CommentFormField.Content}
        required
        rows={3}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder="Share your thoughts..."
        className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <StarRating value={rating} onChange={setRating} />
          <input type="hidden" name={CommentFormField.Rating} value={rating || ''} />
          <p className="text-xs text-slate-400 mt-1">Select a rating (required)</p>
        </div>

        <div className="flex items-center space-x-2">
          {onCancel && (
            <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" size="sm" disabled={pending || rating === 0}>
            {pending ? 'Saving…' : submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
