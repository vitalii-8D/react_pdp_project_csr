import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { skipToken, useMutation, useQuery } from '@apollo/client/react';

import { SearchUsersDocument, StartDirectMessageDocument } from '../graphql/__generated__/graphql';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { paths } from '../lib/paths';
import { MIN_QUERY_LENGTH } from '../lib/search-constants';
import { errorMessage } from '../lib/error-message';

const DEBOUNCE_MS = 300;

interface UserSearchProps {
  // Which chat room route a newly started DM lands on - Chat (Socket.IO) and Chat V2 (GraphQL
  // subscriptions) share the same rooms but have their own room pages.
  roomPath?: (id: string) => string;
}

export function UserSearch({ roomPath = paths.chatRoom }: UserSearchProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [isStartingDm, setIsStartingDm] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [startDirectMessage] = useMutation(StartDirectMessageDocument);

  const trimmedQuery = query.trim();
  const debouncedQuery = useDebouncedValue(trimmedQuery, DEBOUNCE_MS);
  const canSearch = debouncedQuery.length >= MIN_QUERY_LENGTH;

  // Changing variables starts a new request and Apollo only ever returns the result for the
  // current ones, so a slow response for an older query can't overwrite a newer one.
  const {
    data,
    loading,
    error: searchError,
  } = useQuery(SearchUsersDocument, canSearch ? { variables: { input: { query: debouncedQuery } } } : skipToken);
  const results = canSearch && debouncedQuery === trimmedQuery ? (data?.searchUsers.items ?? []) : [];
  const isSearching = loading || debouncedQuery !== trimmedQuery;
  const shownError = error ?? (searchError && errorMessage(searchError, 'Could not search users.'));

  function handleQueryChange(value: string) {
    setQuery(value);
    setError(undefined);
  }

  async function handleSelect(userId: string) {
    if (isStartingDm) {
      return;
    }
    setIsStartingDm(true);
    setError(undefined);
    try {
      const { data: dmData } = await startDirectMessage({ variables: { userId } });
      if (dmData) {
        navigate(roomPath(dmData.startDirectMessage.id));
      }
    } catch (startError) {
      setError(errorMessage(startError, 'Could not start the conversation.'));
    } finally {
      setIsStartingDm(false);
    }
  }

  return (
    <div>
      <input
        value={query}
        onChange={(event) => handleQueryChange(event.target.value)}
        placeholder="Search users to message (type at least 3 letters)..."
        className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />

      {shownError && <p className="mt-2 text-sm text-red-600">{shownError}</p>}

      {trimmedQuery.length >= MIN_QUERY_LENGTH && (
        <div className="mt-2 border border-slate-200 rounded-xl overflow-hidden">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-400">{isSearching ? 'Searching...' : 'No users found.'}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {results.map((user) => (
                <li key={user.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(user.id)}
                    disabled={isStartingDm}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-slate-50 transition-colors disabled:opacity-60"
                  >
                    <span className="font-semibold text-slate-800">{user.name}</span>
                    <span className="text-slate-400 ml-2">{user.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
