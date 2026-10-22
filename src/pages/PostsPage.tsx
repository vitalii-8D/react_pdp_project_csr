import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { NetworkStatus } from '@apollo/client';
import { skipToken, useQuery } from '@apollo/client/react';

import { CategoriesDocument, SearchPostsDocument } from '../graphql/__generated__/graphql';
import { PostCard } from '../components/PostCard';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { ErrorMessage, PageSkeleton } from '../components/PageStatus';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/error-message';
import { MIN_QUERY_LENGTH } from '../lib/search-constants';
import type { SearchPostsInput } from '../lib/types';

const READING_TIME_BUCKETS = [
  { label: 'Any length', value: '' },
  { label: 'Under 5 min', value: '5' },
  { label: 'Under 15 min', value: '15' },
];

export default function PostsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get('q') ?? '';
  const isQueryTooShort = q.length > 0 && q.length < MIN_QUERY_LENGTH;
  const categories = searchParams.getAll('category');
  const selectedCategories = new Set(categories);
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';
  const maxReading = searchParams.get('maxReading') ?? '';

  // Categories are near-static reference data: the default `cache-first` policy means this request
  // runs once per session and the post form reuses the cached list.
  const { data: categoriesData } = useQuery(CategoriesDocument);
  const allCategories = categoriesData?.categories ?? [];

  const [queryDraft, setQueryDraft] = useState(q);
  const trimmedQueryDraft = queryDraft.trim();
  const isSearchDisabled = trimmedQueryDraft.length > 0 && trimmedQueryDraft.length < MIN_QUERY_LENGTH;
  const [loadMoreError, setLoadMoreError] = useState<string | undefined>(undefined);

  const searchInput: SearchPostsInput = {
    ...(q && { query: q }),
    ...(categories.length > 0 && { categories }),
    ...((from || to) && {
      createdAt: { ...(from && { from }), ...(to && { to }) },
    }),
    ...(maxReading && { readingTime: { max: Number(maxReading) } }),
  };

  // A too-short `q` (e.g. typed straight into the URL) skips the search entirely instead of
  // sending a query the backend would reject or match too broadly. Each filter combination is its
  // own cache entry (see `searchPosts` in lib/apollo/cache.ts): going back to a previous search
  // renders it from the cache at once while `cache-and-network` refreshes it in the background.
  const {
    data,
    error: searchError,
    loading,
    networkStatus,
    fetchMore,
  } = useQuery(
    SearchPostsDocument,
    isQueryTooShort ? skipToken : { variables: { input: searchInput }, fetchPolicy: 'cache-and-network' },
  );
  const items = data?.searchPosts.items ?? [];
  const nextCursor = data?.searchPosts.nextCursor;
  const isSearching = loading && !data;
  const isLoadingMore = networkStatus === NetworkStatus.fetchMore;
  const error = searchError ? errorMessage(searchError, 'Could not load posts.') : loadMoreError;

  const canLoadMore = Boolean(nextCursor) && !loading;
  function loadMore() {
    if (!nextCursor || loading) {
      return;
    }
    setLoadMoreError(undefined);
    // The field policy appends the next page to the cached list.
    fetchMore({ variables: { input: { ...searchInput, cursor: nextCursor } } }).catch((fetchMoreError: unknown) =>
      setLoadMoreError(errorMessage(fetchMoreError, 'Could not load more posts.')),
    );
  }
  const sentinelRef = useInfiniteScroll(loadMore, canLoadMore);

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSearchDisabled) {
      return;
    }

    const formData = new FormData(event.currentTarget);
    const nextParams = new URLSearchParams();
    const newQ = String(formData.get('q') ?? '');
    const newFrom = String(formData.get('from') ?? '');
    const newTo = String(formData.get('to') ?? '');
    const newMaxReading = String(formData.get('maxReading') ?? '');

    if (newQ) {
      nextParams.set('q', newQ);
    }
    if (newFrom) {
      nextParams.set('from', newFrom);
    }
    if (newTo) {
      nextParams.set('to', newTo);
    }
    if (newMaxReading) {
      nextParams.set('maxReading', newMaxReading);
    }

    for (const value of formData.getAll('category')) {
      nextParams.append('category', String(value));
    }

    setLoadMoreError(undefined);
    setSearchParams(nextParams);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight text-slate-900">Community Posts</h1>
        <p className="text-slate-500 mt-1">Explore what other creators have shared.</p>
      </div>

      <Card className="p-5 sm:p-6">
        <form onSubmit={handleFilterSubmit} className="space-y-4">
          <div className="space-y-1">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-grow">
                <TextField
                  id="q"
                  label="Search"
                  name="q"
                  type="text"
                  value={queryDraft}
                  onChange={(event) => setQueryDraft(event.target.value)}
                  placeholder="Search title, content, author..."
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" disabled={isSearchDisabled}>
                  Search
                </Button>
              </div>
            </div>
            <p className="text-xs text-slate-400">Type at least {MIN_QUERY_LENGTH} characters to search.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <TextField id="from" label="From" name="from" type="date" defaultValue={from} />
            <TextField id="to" label="To" name="to" type="date" defaultValue={to} />
            <div>
              <label htmlFor="maxReading" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Reading time
              </label>
              <select
                id="maxReading"
                name="maxReading"
                defaultValue={maxReading}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {READING_TIME_BUCKETS.map((bucket) => (
                  <option key={bucket.value} value={bucket.value}>
                    {bucket.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {allCategories.length > 0 && (
            <div>
              <p className="block text-sm font-semibold text-slate-700 mb-1.5">Categories</p>
              <div className="flex flex-wrap gap-3">
                {allCategories.map((category) => (
                  <label key={category.id} className="inline-flex items-center gap-1.5 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      name="category"
                      value={category.name}
                      defaultChecked={selectedCategories.has(category.name)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    {category.name}
                  </label>
                ))}
              </div>
            </div>
          )}
        </form>
      </Card>

      {error ? (
        <ErrorMessage message={error} />
      ) : isSearching && items.length === 0 ? (
        <PageSkeleton />
      ) : items.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="text-slate-400 text-lg">
            {isQueryTooShort
              ? `Type at least ${MIN_QUERY_LENGTH} characters to search.`
              : 'No posts match your search.'}
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {items.map((post) => (
            <PostCard key={post.id} post={post} currentUserId={user?.id} />
          ))}
        </div>
      )}

      <div ref={sentinelRef} />
      {isLoadingMore && <p className="text-center text-sm text-slate-400 py-2">Loading more…</p>}
    </div>
  );
}
