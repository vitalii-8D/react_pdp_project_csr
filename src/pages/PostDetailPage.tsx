import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client/react';

import { CommentsByPostDocument, IncrementPostViewCountDocument, PostDocument } from '../graphql/__generated__/graphql';
import { Icons } from '../components/Icons';
import { PostAuthorMeta } from '../components/PostAuthorMeta';
import { CategoryList } from '../components/CategoryList';
import { PostActionsBar } from '../components/PostActionsBar';
import { CommentList } from '../components/CommentList';
import { CommentForm } from '../components/CommentForm';
import { Card } from '../components/Card';
import { ErrorMessage, PageSkeleton } from '../components/PageStatus';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/error-message';
import { paths } from '../lib/paths';

const backLink = (
  <Link
    to={paths.posts()}
    className="inline-flex items-center text-sm font-semibold text-slate-600 hover:text-blue-600 transition-colors"
  >
    <Icons.ArrowLeft />
    Back to posts
  </Link>
);

export default function PostDetailPage() {
  const { user } = useAuth();
  const { postId = '' } = useParams();

  // Post and comments load in parallel and independently - the back link renders immediately. A post
  // opened from the feed is already in the cache (see the `post` cache redirect), so it renders
  // without waiting for the network.
  const { data: postData, error: postQueryError } = useQuery(PostDocument, { variables: { id: postId } });
  const { data: commentsData, error: commentsQueryError } = useQuery(CommentsByPostDocument, {
    variables: { postId },
    fetchPolicy: 'cache-and-network',
  });
  const [incrementViewCount] = useMutation(IncrementPostViewCountDocument);

  const post = postData?.post;
  const comments = commentsData?.commentsByPost;
  const postError = postQueryError && errorMessage(postQueryError, 'Could not load the post.');
  const commentsError = commentsQueryError && errorMessage(commentsQueryError, 'Could not load comments.');

  // One view per post visit - kept out of the data queries so logging in on this page doesn't count
  // a second view, and guarded so StrictMode's effect re-run doesn't either. The mutation returns
  // the new `viewCount`, which Apollo writes into the cached post.
  const countedPostId = useRef<string | null>(null);
  useEffect(() => {
    if (countedPostId.current === postId) {
      return;
    }
    countedPostId.current = postId;
    incrementViewCount({ variables: { id: postId } }).catch(() => {});
  }, [postId, incrementViewCount]);

  if (postError) {
    return (
      <div className="space-y-6">
        {backLink}
        <ErrorMessage message={postError} />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="space-y-6">
        {backLink}
        <PageSkeleton />
      </div>
    );
  }

  const isOwner = post.author.id === user?.id;
  const coverImage = post.openGraphMetadata?.image;

  return (
    <div className="space-y-6">
      {backLink}

      <Card className="p-6 sm:p-8">
        <div className="mb-4">
          <PostAuthorMeta
            author={post.author}
            createdAt={post.createdAt}
            readingTimeMinutes={post.readingTimeMinutes}
            viewCount={post.viewCount}
          />
        </div>

        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 mb-4 leading-tight">
          {post.title}
        </h1>

        {coverImage && (
          <img
            src={coverImage}
            alt={post.openGraphMetadata?.imageAlt ?? post.title}
            className="w-full max-h-96 object-cover rounded-xl mb-6"
          />
        )}

        <p className="text-slate-600 whitespace-pre-line mb-6 leading-relaxed">{post.content}</p>

        <CategoryList categories={post.categories} />

        <PostActionsBar
          postId={post.id}
          postSlug={post.slug}
          postTitle={post.title}
          isOwner={isOwner}
          status={post.status}
          paymentStatus={post.paymentStatus}
          navigateAfterDelete
        />
      </Card>

      <Card className="p-6 sm:p-8 space-y-4">
        {user && !isOwner && <CommentForm postId={post.id} submitLabel="Post Comment" />}

        {!user && (
          <p className="text-sm text-slate-500">
            <Link to={paths.login(paths.postDetail(post.id, post.slug))} className="text-blue-600 font-semibold">
              Log in
            </Link>{' '}
            to leave a comment.
          </p>
        )}

        {commentsError ? (
          <ErrorMessage message={commentsError} />
        ) : comments ? (
          <CommentList comments={comments} postId={post.id} currentUserId={user?.id} />
        ) : (
          <p className="text-sm text-slate-400">Loading comments…</p>
        )}
      </Card>
    </div>
  );
}
