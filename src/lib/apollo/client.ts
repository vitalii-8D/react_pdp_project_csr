import { ApolloClient, ApolloLink, HttpLink } from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import { ErrorLink } from '@apollo/client/link/error';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { OperationTypeNode } from 'graphql';
import { createClient } from 'graphql-ws';

import { GRAPHQL_HTTP_URL, GRAPHQL_WS_URL } from '../config';
import { readToken } from '../token-storage';
import { isUnauthorized } from '../error-message';
import { createCache } from './cache';
import { setWsConnected } from './ws-status';

// Set by AuthProvider: a 401 on a request that carried a token means the session is gone.
let handleUnauthorized: (() => void) | undefined;

export function setUnauthorizedHandler(handler: (() => void) | undefined): void {
  handleUnauthorized = handler;
}

// The token is read per request (not captured once), so login/logout take effect immediately.
const authLink = new SetContextLink(({ headers }) => {
  const token = readToken();

  return {
    headers: { ...headers, ...(token && { authorization: `Bearer ${token}` }) },
  };
});

const errorLink = new ErrorLink(({ error, operation }) => {
  const sentToken = Boolean(operation.getContext().headers?.authorization);

  if (sentToken && isUnauthorized(error)) {
    handleUnauthorized?.();
  }
});

const httpLink = new HttpLink({ uri: GRAPHQL_HTTP_URL });

// Subscriptions share the /graphql endpoint over a WebSocket. graphql-ws connects lazily on the
// first subscription and closes when the last one ends; `connectionParams` runs per connection, so
// each new socket authenticates with the current token.
const wsLink = new GraphQLWsLink(
  createClient({
    url: GRAPHQL_WS_URL,
    connectionParams: () => {
      const token = readToken();

      return token ? { authorization: `Bearer ${token}` } : {};
    },
    on: {
      connected: () => setWsConnected(true),
      closed: () => setWsConnected(false),
    },
  }),
);

// Subscriptions go over the WebSocket; queries and mutations over HTTP.
const transportLink = ApolloLink.split(
  ({ operationType }) => operationType === OperationTypeNode.SUBSCRIPTION,
  wsLink,
  httpLink,
);

export const apolloClient = new ApolloClient({
  link: ApolloLink.from([errorLink, authLink, transportLink]),
  cache: createCache(),
  devtools: { enabled: import.meta.env.DEV },
});
