import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GraphQLError } from 'graphql';
import { describe, expect, it } from 'vitest';

import {
  CommentPostAggregatesFragmentDoc,
  CommentsByPostDocument,
  CreateCommentDocument,
  IncrementPostViewCountDocument,
  PostDocument,
  RemoveCommentDocument,
  UpdateCommentDocument,
} from '../graphql/__generated__/graphql';
import { makeComment, makePost, makeUser } from '../test/fixtures';
import { renderWithProviders } from '../test/render';
import PostDetailPage from './PostDetailPage';

const post = makePost({ id: 'post-1', commentCount: 0, averageRating: null });
const viewer = makeUser({ id: 'user-1', name: 'Bob Buyer' });

const baseMocks = [
  { request: { query: PostDocument, variables: { id: 'post-1' } }, result: { data: { post } } },
  {
    request: { query: IncrementPostViewCountDocument, variables: { id: 'post-1' } },
    result: { data: { incrementPostViewCount: { __typename: 'PostEntity', id: 'post-1', viewCount: 11 } } },
  },
];

function commentsMock(comments: ReturnType<typeof makeComment>[]) {
  return {
    request: { query: CommentsByPostDocument, variables: { postId: 'post-1' } },
    result: { data: { commentsByPost: comments } },
  };
}

const aggregates = (commentCount: number, averageRating: number | null) => ({
  __typename: 'PostEntity' as const,
  id: 'post-1',
  commentCount,
  averageRating,
});

function renderPage(mocks: object[]) {
  return renderWithProviders(<PostDetailPage />, {
    mocks: [...baseMocks, ...mocks] as never,
    user: viewer,
    route: '/posts/post-1/mechanical-keyboard',
    path: '/posts/:postId/:slug',
  });
}

// Comment bodies render as <p>; the textarea holding the draft would otherwise match too.
const commentText = (text: string) => screen.queryByText(text, { selector: 'p' });

async function submitComment(text: string, stars: number) {
  const user = userEvent.setup();
  await user.type(await screen.findByPlaceholderText('Share your thoughts...'), text);
  await user.click(screen.getByRole('button', { name: `Rate ${stars} out of 5` }));
  await user.click(screen.getByRole('button', { name: 'Post Comment' }));
}

describe('PostDetailPage comments', () => {
  it('creates a rated comment, showing it optimistically before the server answers', async () => {
    const created = makeComment({ id: 'comment-42', content: 'Great keyboard', rating: 4 });
    const { cache } = renderPage([
      commentsMock([]),
      {
        request: {
          query: CreateCommentDocument,
          variables: { createCommentInput: { postId: 'post-1', content: 'Great keyboard', rating: 4 } },
        },
        delay: 200,
        result: { data: { createComment: { ...created, post: aggregates(1, 4) } } },
      },
    ]);

    expect(await screen.findByText('Comments (0)')).toBeInTheDocument();
    await submitComment('Great keyboard', 4);

    // Optimistic: listed while the mutation is still in flight.
    expect(commentText('Great keyboard')).toBeInTheDocument();
    expect(screen.getByText('Comments (1)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeInTheDocument();

    // Settled: the server's comment replaced the optimistic one, and the post's aggregates were
    // merged into the normalized post.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Post Comment' })).toBeInTheDocument());
    expect(commentText('Great keyboard')).toBeInTheDocument();
    expect(cache.extract()['CommentEntity:comment-42']).toBeDefined();
    expect(cache.readFragment({ id: 'PostEntity:post-1', fragment: CommentPostAggregatesFragmentDoc })).toMatchObject({
      commentCount: 1,
      averageRating: 4,
    });
  });

  it('rolls the optimistic comment back and shows the error when the mutation fails', async () => {
    renderPage([
      commentsMock([]),
      {
        request: {
          query: CreateCommentDocument,
          variables: { createCommentInput: { postId: 'post-1', content: 'Spam', rating: 1 } },
        },
        delay: 50,
        result: { errors: [new GraphQLError('Comment rejected')] },
      },
    ]);

    await screen.findByText('Comments (0)');
    await submitComment('Spam', 1);

    expect(await screen.findByText('Comment rejected')).toBeInTheDocument();
    expect(screen.getByText('Comments (0)')).toBeInTheDocument();
    expect(commentText('Spam')).not.toBeInTheDocument();
    // The form keeps the text so the user can retry.
    expect(screen.getByPlaceholderText('Share your thoughts...')).toHaveValue('Spam');
  });

  it("updates the viewer's own comment in place", async () => {
    const own = makeComment({ id: 'comment-1', content: 'Good', rating: 3 });
    const user = userEvent.setup();
    renderPage([
      commentsMock([own]),
      {
        request: {
          query: UpdateCommentDocument,
          variables: { updateCommentInput: { id: 'comment-1', content: 'Good - edited', rating: 5 } },
        },
        result: {
          data: {
            updateComment: { ...own, content: 'Good - edited', rating: 5, post: aggregates(1, 5) },
          },
        },
      },
    ]);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const textarea = screen.getAllByPlaceholderText('Share your thoughts...').at(-1)!;
    await user.type(textarea, ' - edited');
    await user.click(screen.getAllByRole('button', { name: 'Rate 5 out of 5' }).at(-1)!);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(commentText('Good - edited')).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument());
  });

  it("deletes the viewer's own comment and decrements the post's comment count", async () => {
    const own = makeComment({ id: 'comment-1', content: 'Changed my mind' });
    const user = userEvent.setup();
    const { cache } = renderWithProviders(<PostDetailPage />, {
      mocks: [
        {
          request: { query: PostDocument, variables: { id: 'post-1' } },
          result: { data: { post: { ...post, commentCount: 1 } } },
        },
        baseMocks[1],
        commentsMock([own]),
        {
          request: { query: RemoveCommentDocument, variables: { id: 'comment-1' } },
          result: { data: { removeComment: { __typename: 'CommentEntity', id: 'comment-1', postId: 'post-1' } } },
        },
      ] as never,
      user: viewer,
      route: '/posts/post-1/mechanical-keyboard',
      path: '/posts/:postId/:slug',
    });

    await screen.findByText('Changed my mind');
    await user.click(screen.getByTitle('Delete comment'));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(commentText('Changed my mind')).not.toBeInTheDocument());
    expect(screen.getByText('Comments (0)')).toBeInTheDocument();
    await waitFor(() =>
      expect(cache.readFragment({ id: 'PostEntity:post-1', fragment: CommentPostAggregatesFragmentDoc })).toMatchObject(
        {
          commentCount: 0,
        },
      ),
    );
  });
});
