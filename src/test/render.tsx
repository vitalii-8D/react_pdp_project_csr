import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockLink } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';

import { AuthContext, type AuthContextValue } from '../context/AuthContext';
import { createCache } from '../lib/apollo/cache';
import type { CurrentUser } from '../lib/types';

interface RenderOptions {
  mocks?: MockLink.MockedResponse[];
  user?: CurrentUser | null;
  // The URL to start at, and the route pattern the UI is mounted under (for `useParams`).
  route?: string;
  path?: string;
}

// Renders `ui` against MockedProvider (canned GraphQL responses instead of a server) with the app's
// real cache configuration, so type policies and cache updates behave exactly as in the app. Auth
// is a fixed context value - no `me` query runs.
export function renderWithProviders(
  ui: ReactElement,
  { mocks = [], user = null, route = '/', path }: RenderOptions = {},
) {
  const cache = createCache();
  const auth: AuthContextValue = {
    token: user ? 'test-token' : null,
    user,
    isLoading: false,
    error: undefined,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  };

  const result = render(
    <MockedProvider mocks={mocks} cache={cache}>
      <MemoryRouter initialEntries={[route]}>
        <AuthContext.Provider value={auth}>
          {path ? (
            <Routes>
              <Route path={path} element={ui} />
            </Routes>
          ) : (
            ui
          )}
        </AuthContext.Provider>
      </MemoryRouter>
    </MockedProvider>,
  );

  return { ...result, cache };
}
