import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { NetworkStatus } from '@apollo/client';
import { skipToken, useQuery } from '@apollo/client/react';

import { useAuth } from '../context/AuthContext';
import { SearchUsersDocument } from '../graphql/__generated__/graphql';
import { avatarUrl } from '../lib/images';
import { paths } from '../lib/paths';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { MIN_QUERY_LENGTH } from '../lib/search-constants';
import { Card } from '../components/Card';
import { TextField } from '../components/TextField';
import { buttonStyles } from '../components/Button';
import { ErrorMessage, PageSkeleton } from '../components/PageStatus';
import { errorMessage } from '../lib/error-message';
import type { SearchUsersInput } from '../lib/types';

const RADIUS_OPTIONS = [
  { label: 'Any distance', value: '' },
  { label: 'Within 5 km', value: '5' },
  { label: 'Within 25 km', value: '25' },
  { label: 'Within 100 km', value: '100' },
];

function decodeCursor(cursor: string | null): string[] | undefined {
  if (!cursor) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(atob(cursor));

    return Array.isArray(parsed) ? (parsed as string[]) : undefined;
  } catch {
    return undefined;
  }
}

export default function UsersPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get('q') ?? '';
  const isQueryTooShort = q.length > 0 && q.length < MIN_QUERY_LENGTH;
  const radiusKm = searchParams.get('radiusKm') ?? '';
  const hasLocation = user?.latitude != null && user?.longitude != null;

  const [queryDraft, setQueryDraft] = useState(q);
  const trimmedQueryDraft = queryDraft.trim();
  const isSearchDisabled = trimmedQueryDraft.length > 0 && trimmedQueryDraft.length < MIN_QUERY_LENGTH;
  const [loadMoreError, setLoadMoreError] = useState<string | undefined>(undefined);

  const searchInput: SearchUsersInput = {
    ...(q && { query: q }),
    ...(radiusKm && hasLocation && { useMyLocation: true, radiusKm: Number(radiusKm) }),
  };
  // A shared link can carry a starting cursor; it is only sent if it decodes to a valid one.
  const initialCursor = searchParams.get('cursor');
  const startInput: SearchUsersInput = {
    ...searchInput,
    ...(decodeCursor(initialCursor) && { cursor: initialCursor }),
  };

  // Same cursor-pagination field policy as the posts feed (lib/apollo/cache.ts): one cached list
  // per filter combination, extended by `fetchMore`.
  const {
    data,
    error: searchError,
    loading,
    networkStatus,
    fetchMore,
  } = useQuery(
    SearchUsersDocument,
    isQueryTooShort ? skipToken : { variables: { input: startInput }, fetchPolicy: 'cache-and-network' },
  );
  const items = data?.searchUsers.items ?? [];
  const nextCursor = data?.searchUsers.nextCursor;
  const isSearching = loading && !data;
  const isLoadingMore = networkStatus === NetworkStatus.fetchMore;
  const error = searchError ? errorMessage(searchError, 'Could not load users.') : loadMoreError;

  const canLoadMore = Boolean(nextCursor) && !loading;
  const loadMore = () => {
    if (!nextCursor || loading) {
      return;
    }
    setLoadMoreError(undefined);
    fetchMore({ variables: { input: { ...searchInput, cursor: nextCursor } } }).catch((fetchMoreError: unknown) =>
      setLoadMoreError(errorMessage(fetchMoreError, 'Could not load more users.')),
    );
  };
  const sentinelRef = useInfiniteScroll(loadMore, canLoadMore);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSearchDisabled) {
      return;
    }
    const formData = new FormData(event.currentTarget);
    const nextParams = new URLSearchParams();
    const nextQ = String(formData.get('q') ?? '');
    const nextRadius = String(formData.get('radiusKm') ?? '');
    if (nextQ) {
      nextParams.set('q', nextQ);
    }
    if (nextRadius) {
      nextParams.set('radiusKm', nextRadius);
    }
    setLoadMoreError(undefined);
    setSearchParams(nextParams);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight text-slate-900">Users</h1>
        <p className="text-slate-500 mt-1">Find people in the community, near you or anywhere.</p>
      </div>

      <Card className="p-5 sm:p-6">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-grow">
            <TextField
              id="q"
              label="Search"
              name="q"
              type="text"
              value={queryDraft}
              onChange={(event) => setQueryDraft(event.target.value)}
              placeholder="Name, email, city..."
            />
          </div>
          <div className="w-full sm:w-56">
            <label htmlFor="radiusKm" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Near me
            </label>
            <select
              id="radiusKm"
              name="radiusKm"
              defaultValue={radiusKm}
              disabled={!hasLocation}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-60"
            >
              {RADIUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={isSearchDisabled} className={buttonStyles()}>
            Search
          </button>
        </form>
        <p className="text-xs text-slate-400 mt-3">Type at least {MIN_QUERY_LENGTH} characters to search.</p>
        {!hasLocation && (
          <p className="text-xs text-slate-400 mt-1">
            <Link to={paths.profileEdit()} className="text-blue-600 hover:underline">
              Add your location in your profile
            </Link>{' '}
            to search for people nearby.
          </p>
        )}
      </Card>

      {error ? (
        <ErrorMessage message={error} />
      ) : isSearching && items.length === 0 ? (
        <PageSkeleton />
      ) : items.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="text-slate-400 text-lg">
            {isQueryTooShort ? `Type at least ${MIN_QUERY_LENGTH} characters to search.` : 'No users found.'}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((item) => (
            <Card key={item.id} className="cv-auto-sm p-5 flex items-center space-x-4">
              <div className="relative shrink-0">
                <img
                  className="h-12 w-12 rounded-full object-cover ring-2 ring-slate-100"
                  src={item.avatar?.url ?? avatarUrl(item.id)}
                  alt={item.name}
                />
                {item.isOnline && (
                  <span
                    title="Online"
                    className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-green-500 ring-2 ring-white"
                  />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{item.name}</p>
                <p className="text-xs text-slate-400 truncate">{item.email}</p>
                {item.city && <p className="text-xs text-slate-400 truncate">{item.city}</p>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <div ref={sentinelRef} />
      {isLoadingMore && <p className="text-center text-sm text-slate-400 py-2">Loading more…</p>}
    </div>
  );
}
