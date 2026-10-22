# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

PostShare CSR frontend: React 19 + React Router 7 (declarative `<BrowserRouter>`/`<Routes>`, no SSR) + Vite 8 + Tailwind 4, talking to a separate NestJS GraphQL API (`../graph_ql_project`) via Apollo Client 4. The sibling `../react_pdp_project` is the SSR/router-framework variant of the same app.

## Commands

```bash
npm run dev               # Vite dev server on 0.0.0.0:3003
npm run build             # tsc -b && vite build
npm run typecheck         # tsc -b
npm test                  # vitest run (jsdom, setup in src/test/setup.ts)
npx vitest run src/pages/PostDetailPage.test.tsx   # single file
npx vitest run -t "rolls back"                     # single test by name
npm run codegen           # regenerate src/graphql/__generated__/graphql.ts
npm run schema:download   # refresh schema.graphql from the running API (then run codegen)
npm run format            # Prettier (single quotes, trailing commas, width 120)
```

Env: `VITE_SERVER_URL` (default `http://localhost:3000`; GraphQL HTTP/WS URLs are derived from it in `src/lib/config.ts`), `VITE_STRIPE_PUBLISHABLE_KEY`.

## Architecture

### GraphQL is the only data layer
- Operations live in `src/graphql/<domain>/{fragments,queries,mutations,subscriptions}.graphql`. After editing any of them run `npm run codegen`; import the generated `XxxDocument` and pass it to Apollo hooks from `@apollo/client/react` — types are inferred, don't hand-write result types.
- `src/graphql/__generated__/graphql.ts` is generated — never edit it. Codegen reads the local `schema.graphql` snapshot (offline), not the live API.
- Schema enums are generated as native TS enums; files in `src/enums/` for API enums just re-export them (e.g. `post-status.enum.ts`). Other enums there (form fields, socket events) are app-only.
- `src/lib/types.ts` gives domain names (`PostEntity`, `CurrentUser`, …) to generated fragment types. Use these in components.

### Apollo client (`src/lib/apollo/`)
- Link chain: `ErrorLink` → `SetContextLink` (reads token from localStorage per request) → split: subscriptions to `GraphQLWsLink` (graphql-ws, same `/graphql` endpoint), everything else to `HttpLink`.
- A 401 on a request that carried a token calls the handler registered by `AuthProvider` via `setUnauthorizedHandler` → logout.
- `ws-status.ts` is a `useSyncExternalStore` store exposing graphql-ws connection state to the UI.
- `cache.ts` (`createCache`) holds the type policies: cursor pagination for `searchPosts`/`searchUsers` (all args except cursor are keyArgs; `fetchMore` appends), a `post(id)` cache redirect, and inline storage for id-less types. Tests use the same `createCache()`, so changing it affects tests.
- Fetch policies are chosen per query: `cache-first` for reference data (categories, share links), `cache-and-network` for lists/feeds/analytics, `network-only` for the edit form and payment result.
- Mutations rely on normalization where they return the entity; otherwise cache is updated manually (`updateQuery`, `evict`+`gc`, `modify`, `writeFragment`). Comment create/edit/delete use `optimisticResponse` built from `readFragment` of post aggregates.

### Auth (`src/context/AuthContext.tsx`)
- Token in localStorage (`src/lib/token-storage.ts`). Current user is the `me` query in the Apollo cache (skipped via `skipToken` when no token), so mutations returning the user update auth state automatically.
- Login clears the store and seeds `me` with `writeQuery` from the login response; logout triggers `client.resetStore()` after the logged-out render.
- `RequireAuth` (`src/guards/`) wraps protected routes; `requireAdmin` gates `/analytics`.

### Routing
- Routes are defined in `src/App.tsx`; pages are lazy-loaded in `src/routes.ts`, which also exports `loadXxxPage` loaders so links can preload chunks on hover/focus.
- Build URLs with the helpers in `src/lib/paths.ts`, not hardcoded strings.

### Two chat implementations
- **Chat** (`/chat`, `ChatWindow.tsx`): Socket.IO (`socket.io-client`) for live events; history via GraphQL.
- **Chat V2** (`/chat-v2`, `ChatWindowV2.tsx`): history via `useQuery` + `subscribeToMore` on `chatMessageAdded`, presence via `useSubscription`, sending/broadcasting via mutations.
- `useChatRoom` is shared by both room pages.

### Testing
- Render components with `renderWithProviders` (`src/test/render.tsx`): `MockedProvider` with the real cache, `MemoryRouter` (`route`/`path` options for `useParams`), and a fixed `AuthContext` value (`user` option) — no `me` query runs.
- Mocks are keyed by generated documents: `{ request: { query: PostDocument, variables }, result: { data } }`. Build `__typename`-complete objects with `src/test/fixtures.ts`.

## Code style

Always wrap the body of an `if` in braces, even for a single statement:

```ts
// Avoid
if (sentToken && isUnauthorized(error)) handleUnauthorized?.();

// Prefer
if (sentToken && isUnauthorized(error)) {
  handleUnauthorized?.();
}
```

Always put an empty line before a `return` statement (unless it is the first statement in its block):

```ts
// Avoid
const token = readToken();
return token ? { authorization: `Bearer ${token}` } : {};

// Prefer
const token = readToken();

return token ? { authorization: `Bearer ${token}` } : {};
```

## Repo skills
`.claude/skills/react-best-practices` (Vercel React performance rules) and `.claude/skills/refactor-plan` (produces a prioritized refactoring plan against those rules, analysis only).
