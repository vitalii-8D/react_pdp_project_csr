import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GraphQLError } from 'graphql';
import { describe, expect, it } from 'vitest';

import { CategoriesDocument, SearchPostsDocument } from '../graphql/__generated__/graphql';
import { makeCategory, makePost } from '../test/fixtures';
import { renderWithProviders } from '../test/render';
import PostsPage from './PostsPage';

const keyboard = makePost({ id: 'post-1', title: 'Mechanical keyboard' });
const coffee = makePost({
  id: 'post-2',
  title: 'Single-origin coffee',
  slug: 'single-origin-coffee',
  categories: [{ __typename: 'CategoryEntity', id: 'cat-2', name: 'Food' }],
});

const categoriesMock = {
  request: { query: CategoriesDocument },
  result: {
    data: {
      categories: [makeCategory({ id: 'cat-1', name: 'Tech' }), makeCategory({ id: 'cat-2', name: 'Food' })],
    },
  },
};

function searchMock(input: object, items: ReturnType<typeof makePost>[]) {
  return {
    request: { query: SearchPostsDocument, variables: { input } },
    result: { data: { searchPosts: { __typename: 'PostSearchResult' as const, items, nextCursor: null } } },
  };
}

describe('PostsPage', () => {
  it('fetches and lists the posts', async () => {
    renderWithProviders(<PostsPage />, { mocks: [categoriesMock, searchMock({}, [keyboard, coffee])] });

    expect(screen.getByLabelText('Loading')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Mechanical keyboard' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Single-origin coffee' })).toBeInTheDocument();
  });

  it('filters the posts by category', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PostsPage />, {
      mocks: [categoriesMock, searchMock({}, [keyboard, coffee]), searchMock({ categories: ['Food'] }, [coffee])],
    });

    await screen.findByRole('heading', { name: 'Mechanical keyboard' });

    // The filter checkboxes come from the Categories query.
    const filters = screen.getByText('Categories').parentElement!;
    await user.click(within(filters).getByRole('checkbox', { name: 'Food' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));

    // The second request is only answered by the mock with `categories: ['Food']`.
    expect(await screen.findByRole('heading', { name: 'Single-origin coffee' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mechanical keyboard' })).not.toBeInTheDocument();
  });

  it('shows the API error message', async () => {
    renderWithProviders(<PostsPage />, {
      mocks: [
        categoriesMock,
        {
          request: { query: SearchPostsDocument, variables: { input: {} } },
          result: { errors: [new GraphQLError('Search is unavailable')] },
        },
      ],
    });

    expect(await screen.findByText('Search is unavailable')).toBeInTheDocument();
  });
});
