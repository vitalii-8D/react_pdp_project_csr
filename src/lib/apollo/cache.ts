import { InMemoryCache, type FieldPolicy, type Reference } from '@apollo/client';

interface CursorPage {
  items: Reference[];
  nextCursor: string | null;
}

// Cursor pagination for `searchPosts` / `searchUsers`. Every filter is part of the cache key except
// the cursor itself, so each filter combination keeps one growing list: a request without a cursor
// (new search or refetch) replaces it, `fetchMore({ cursor })` appends the next page.
function cursorPagination(filterKeys: string[]): FieldPolicy<CursorPage> {
  return {
    keyArgs: ['input', filterKeys],
    merge(existing, incoming, { args }) {
      if (!existing || !args?.input?.cursor) {
        return incoming;
      }

      const seen = new Set(existing.items.map((item) => item.__ref));

      return {
        ...incoming,
        items: [...existing.items, ...incoming.items.filter((item) => !seen.has(item.__ref))],
      };
    },
  };
}

export function createCache() {
  return new InMemoryCache({
    typePolicies: {
      Query: {
        fields: {
          searchPosts: cursorPagination(['query', 'categories', 'createdAt', 'readingTime', 'limit']),
          searchUsers: cursorPagination([
            'query',
            'useMyLocation',
            'radiusKm',
            'latitude',
            'longitude',
            'role',
            'limit',
          ]),
          // Cache redirect: a post already normalized by the feed is read straight from the cache, so
          // opening it renders instantly. Any field the feed didn't select still goes to the network.
          post: {
            read(existing, { args, toReference }) {
              return existing ?? toReference({ __typename: 'PostEntity', id: args?.id });
            },
          },
          // Comments live per post - the list is replaced on refetch rather than merged.
          commentsByPost: {
            keyArgs: ['postId'],
            merge: false,
          },
        },
      },
      // Neither type has an id: they only group fields under their parent, so they are stored inline
      // and replaced wholesale instead of being merged field by field.
      AnalyticsDashboard: { keyFields: false, merge: true },
      ShareLinks: { keyFields: false },
      PublishPostResult: { keyFields: false },
      ChatPresenceEvent: { keyFields: false },
    },
  });
}
