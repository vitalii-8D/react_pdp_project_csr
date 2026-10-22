import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { skipToken, useApolloClient, useMutation, useQuery } from '@apollo/client/react';

import { CreateUserDocument, LoginDocument, MeDocument } from '../graphql/__generated__/graphql';
import type { CreateUserInput } from '../graphql/__generated__/graphql';
import { setUnauthorizedHandler } from '../lib/apollo/client';
import { clearToken, readToken, writeToken } from '../lib/token-storage';
import { errorMessage, isUnauthorized } from '../lib/error-message';
import type { CurrentUser } from '../lib/types';

export interface AuthContextValue {
  token: string | null;
  user: CurrentUser | null;
  isLoading: boolean;
  // Set when a stored token could not be verified for a reason other than it being invalid (e.g.
  // the API is down) - the token is kept so a reload can recover, but there is no user.
  error: string | undefined;
  login: (email: string, password: string) => Promise<void>;
  register: (input: CreateUserInput) => Promise<void>;
  logout: () => void;
}

// Exported for tests, which provide a fixed value instead of running the real `me` query.
export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useApolloClient();
  const [token, setToken] = useState<string | null>(readToken);

  // The current user lives in the Apollo cache as the normalized `UserEntity` behind `me`, so any
  // mutation that returns this user (profile edit, avatar upload) updates it here automatically.
  const { data, loading, error: meError } = useQuery(MeDocument, token ? {} : skipToken);
  const [loginMutation] = useMutation(LoginDocument);
  const [createUserMutation] = useMutation(CreateUserDocument);

  const logout = useCallback(() => {
    clearToken();
    setToken(null);
  }, []);

  // A 401 on any request that carried the token (see the ErrorLink) ends the session.
  useEffect(() => {
    setUnauthorizedHandler(logout);

    return () => setUnauthorizedHandler(undefined);
  }, [logout]);

  // After the logout render (when queries for the signed-in user are already skipped), drop the
  // user's cached data and refetch whatever is still on screen as an anonymous visitor.
  const previousToken = useRef(token);
  useEffect(() => {
    if (previousToken.current && !token) {
      void client.resetStore();
    }
    previousToken.current = token;
  }, [token, client]);

  const login = useCallback(
    async (email: string, password: string) => {
      const { data: loginData } = await loginMutation({ variables: { loginInput: { email, password } } });
      if (!loginData) {
        throw new Error('Login failed.');
      }

      const { accessToken, user } = loginData.login;
      writeToken(accessToken);
      // Nothing cached as an anonymous visitor should leak into the session. Seeding `me` from the
      // login response means the `me` query is answered from the cache - no extra round-trip.
      await client.clearStore();
      client.writeQuery({ query: MeDocument, data: { me: user } });
      setToken(accessToken);
    },
    [client, loginMutation],
  );

  const register = useCallback(
    async (input: CreateUserInput) => {
      await createUserMutation({ variables: { createUserInput: input } });
      await login(input.email, input.password);
    },
    [createUserMutation, login],
  );

  const user = token ? (data?.me ?? null) : null;
  const isLoading = token !== null && loading && !data;
  const error =
    token && meError && !isUnauthorized(meError) ? errorMessage(meError, 'Could not load your account.') : undefined;

  const value = useMemo(
    () => ({ token, user, isLoading, error, login, register, logout }),
    [token, user, isLoading, error, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
}
