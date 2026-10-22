import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client/react';

import { MyPostsDocument } from '../graphql/__generated__/graphql';
import { errorMessage } from '../lib/error-message';
import { paths } from '../lib/paths';
import { PostCard } from '../components/PostCard';
import { Icons } from '../components/Icons';
import { Card } from '../components/Card';
import { buttonStyles } from '../components/Button';
import { ErrorMessage, PageSkeleton } from '../components/PageStatus';
import { useAuth } from '../context/AuthContext';

export default function MyPostsPage() {
  const { user } = useAuth();
  // `cache-and-network`: show the cached list straight away (e.g. after creating a post) and
  // refresh it, since posts' payment status can change server-side via the Stripe webhook.
  const { data, error: queryError } = useQuery(MyPostsDocument, { fetchPolicy: 'cache-and-network' });
  const posts = data?.me.posts;
  const error = queryError && errorMessage(queryError, 'Could not load your posts.');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900">My Posts</h1>
          <p className="text-slate-500 mt-1">Manage the posts you&apos;ve written.</p>
        </div>
        <Link to={paths.myPostsNew()} className={buttonStyles({ size: 'lg', className: 'self-start' })}>
          <Icons.Plus />
          Create Post
        </Link>
      </div>

      {error ? (
        <ErrorMessage message={error} />
      ) : !posts ? (
        <PageSkeleton />
      ) : posts.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="text-slate-400 text-lg">You haven&apos;t written any posts yet.</p>
          <Link to={paths.myPostsNew()} className={buttonStyles({ size: 'lg', className: 'mt-4' })}>
            <Icons.Plus /> Create your first post
          </Link>
        </Card>
      ) : (
        <div className="space-y-6">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} currentUserId={user?.id} />
          ))}
        </div>
      )}
    </div>
  );
}
