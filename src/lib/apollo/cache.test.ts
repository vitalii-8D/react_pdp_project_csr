import { describe, expect, it } from 'vitest';

import { PostDocument, SearchPostsDocument } from '../../graphql/__generated__/graphql';
import { makePost } from '../../test/fixtures';
import { createCache } from './cache';

const firstPage = [makePost({ id: 'post-1' }), makePost({ id: 'post-2', title: 'Desk mat' })];
const secondPage = [makePost({ id: 'post-3', title: 'Wrist rest' })];

function writePage(
  cache: ReturnType<typeof createCache>,
  input: object,
  items = firstPage,
  nextCursor: string | null = 'c1',
) {
  cache.writeQuery({
    query: SearchPostsDocument,
    variables: { input },
    data: { searchPosts: { __typename: 'PostSearchResult', items, nextCursor } },
  });
}

function readTitles(cache: ReturnType<typeof createCache>, input: object) {
  const data = cache.readQuery({ query: SearchPostsDocument, variables: { input } });

  return data?.searchPosts.items.map((post) => post.title);
}

describe('searchPosts cursor pagination', () => {
  it('appends a page fetched with a cursor to the same cached list', () => {
    const cache = createCache();
    writePage(cache, { categories: ['Tech'] });
    writePage(cache, { categories: ['Tech'], cursor: 'c1' }, secondPage, null);

    // Read back without the cursor: the cursor isn't part of the cache key.
    expect(readTitles(cache, { categories: ['Tech'] })).toEqual(['Mechanical keyboard', 'Desk mat', 'Wrist rest']);
    const data = cache.readQuery({ query: SearchPostsDocument, variables: { input: { categories: ['Tech'] } } });
    expect(data?.searchPosts.nextCursor).toBeNull();
  });

  it('keeps a separate list per filter combination', () => {
    const cache = createCache();
    writePage(cache, { categories: ['Tech'] });
    writePage(cache, { categories: ['Food'] }, secondPage);

    expect(readTitles(cache, { categories: ['Tech'] })).toEqual(['Mechanical keyboard', 'Desk mat']);
    expect(readTitles(cache, { categories: ['Food'] })).toEqual(['Wrist rest']);
  });

  it('replaces the list when the first page is fetched again', () => {
    const cache = createCache();
    writePage(cache, {});
    writePage(cache, { cursor: 'c1' }, secondPage, null);
    writePage(cache, {}, [makePost({ id: 'post-9', title: 'Fresh post' })]);

    expect(readTitles(cache, {})).toEqual(['Fresh post']);
  });
});

describe('cache normalization', () => {
  it('serves `post(id)` from a post the feed already cached (cache redirect)', () => {
    const cache = createCache();
    writePage(cache, {});

    const data = cache.readQuery({ query: PostDocument, variables: { id: 'post-2' } });
    expect(data?.post.title).toBe('Desk mat');
  });

  it('updates every list holding an entity when the entity changes', () => {
    const cache = createCache();
    writePage(cache, {});
    writePage(cache, { query: 'desk' }, [firstPage[1]]);

    cache.modify({
      id: cache.identify({ __typename: 'PostEntity', id: 'post-2' }),
      fields: { title: () => 'Desk mat XL' },
    });

    expect(readTitles(cache, {})).toEqual(['Mechanical keyboard', 'Desk mat XL']);
    expect(readTitles(cache, { query: 'desk' })).toEqual(['Desk mat XL']);
  });
});
