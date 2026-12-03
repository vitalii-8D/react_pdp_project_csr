# React CSR (SPA) — best practices for design and implementation

Shared instructions for the `design-first`, `implement` and `code-review-detailed` skills (`.claude/skills/`). They tell you **which best-practice sources to load** for a client-side-rendered React single-page app (Vite or similar, no SSR) that talks to a separate backend API, and **how to read Vercel's Next.js-oriented rules** in this kind of app.

Nothing here is specific to one repository. The router, the data layer (Apollo, React Query / SWR, plain `fetch`, tRPC…), auth, URL helpers, form-field constants, UI kit, styling and test setup are named generically; find the project's actual ones in its `CLAUDE.md`, `package.json` and code.

Order of authority when rules conflict:

1. The project's own `CLAUDE.md` (and the docs it points to): house rules always win.
2. The docs of the libraries the project installed (React Router: `node_modules/react-router/docs/`, reached through the `react-router` skill; others: their own docs). They match the installed version exactly.
3. This file.
4. The `react-best-practices` skill (Vercel), read through the mapping in §5.

Record every place a lower source was overridden by a higher one (in the design doc's / DFA's best-practices section).

---

## 1. Preconditions

Confirm before applying anything below:

| Check | Where | If it fails |
|---|---|---|
| Client-side rendered React app | `package.json` (`react`, `react-dom`, a bundler such as Vite), an `index.html` entry, no server entry | An SSR / framework app (React Router Framework Mode, Next.js) needs the SSR instructions instead; tell the user |
| Router and mode | `package.json`: `react-router` / `react-router-dom` and its version; the entry file: `<BrowserRouter>` + `<Routes>` = **declarative**, `createBrowserRouter` + `RouterProvider` = **data** mode. Another router (TanStack Router…) → this file's router rows don't apply | Pick the matching `react-router` reference in §2; for another router, use its docs and say so |
| Data layer | `CLAUDE.md`, the API client / hooks the code uses | Read it before designing. Items written for "the data layer" below apply to whichever one it is |
| Test setup | `package.json` scripts and dev dependencies (Vitest, Jest, Testing Library, Playwright…) | None → note "no test suite"; tests are still only written when the user asks |
| App location | The package folder in a monorepo | Use the real paths everywhere below; run scripts from the app's package folder |

## 2. Sources to load

| Source | How | What it is for |
|---|---|---|
| `react-router` skill (official) | `Skill` tool → `react-router`, then **one** reference: `references/declarative-mode.md` (`<BrowserRouter>`) or `references/data-mode.md` (`createBrowserRouter`) | Router correctness: routes, navigation, URL params, and in data mode loaders / actions / fetchers / pending UI |
| Installed RR docs | `node_modules/react-router/docs/…` (paths in §4) | Version-exact API details. Check the `[MODES: …]` marker; apply only docs marked `declarative` or `data` |
| Data-layer docs | The installed library's own docs (Apollo Client, TanStack Query…) | Caching, invalidation and optimistic updates. Skip when the project has no such library |
| `react-best-practices` rules (Vercel) | **Don't invoke the skill** (its `SKILL.md` is only a rule index). `Read` the rule files §4 names directly: `.claude/skills/react-best-practices/rules/<rule>.md`. For a topic §4 doesn't map, list `rules/` (files are named `<section>-<rule>.md`; sections are described in `rules/_sections.md`) and pick by name | React performance: waterfalls, bundle size, re-renders, JS hot paths |

**A skill isn't installed** → tell the user once and offer to install it into the project's `.claude/skills/`:

- `react-router`: `npx skills add remix-run/react-router@react-router`.
- `react-best-practices`: `npx skills add vercel-labs/agent-skills@vercel-react-best-practices`.

If the user declines, continue with this file, the installed docs and `CLAUDE.md`.

Don't read everything. Pick the topics the task actually touches (§4) and read those docs and rules in full.

---

## 3. React CSR checklist

"Client" is everything: the browser runs all of the app's code, so **anything bundled is public**.

### Data fetching and state

- **One data layer.** Reach the backend only through the project's data layer (hooks, query documents, API client modules), never ad-hoc `fetch` inside components. Types come from the contract (§Types), not hand-written duplicates.
- **Fetch in the right place**: route loaders in data mode, or the data layer's hooks (`useQuery`, `useSuspenseQuery`…) in the page component. Don't hand-roll `useEffect` + `fetch` + `useState` for server data: you lose caching, dedup, cancellation and race protection. Genuinely client-only sources (sockets, browser APIs, direct uploads to storage) are the exception; the design says why. *(Vercel: `client-swr-dedup`)*
- **No request waterfalls.** Start independent requests together (parallel queries, `Promise.all`) and don't gate a child's fetch on the parent's render unless it needs the parent's data. Prefetch on link hover or focus where it helps. *(Vercel: `async-parallel`, `async-defer-await`, `bundle-preload`)*
- **Server state in the data layer's cache**, not copied into `useState` / context. Derive what you can during render. *(Vercel: `rerender-derived-state-no-effect`)*
- **Cache policy is a decision.** Pick per query how fresh the data must be (cache-first for reference data, cache-and-network or short stale time for lists, network-only for forms and payment results), and say which in the design.
- **Invalidate or update after every mutation** so no screen shows stale data: normalised-cache updates, refetch / invalidate the affected queries, or a manual cache write. Optimistic updates need a rollback on error.
- **Search / filter / pagination / tab state lives in the URL** (`useSearchParams`), not in component state, so it survives reload and sharing. Docs: `how-to/search-params.md`.
- **Handle every state of every async view**: loading (skeleton / spinner), empty, error (with a retry where sensible), success. Plus partial failure: one failing section shouldn't blank the page.
- **Race conditions.** Ignore or cancel stale responses (the data layer usually does). In data mode, `explanation/race-conditions.md`.
- **Mutations**: use the data layer's mutation hook or, in data mode, route `action`s with `<Form>` / `useFetcher`. Pending and optimistic UI comes from the mutation's / fetcher's state, not hand-rolled flags. Docs (data mode): `start/data/actions.md`, `start/data/pending-ui.md`, `how-to/fetchers.md`, `explanation/form-vs-fetcher.md`.
- **Validate before sending (UX) and render server errors** from the response next to the fields they belong to. The backend remains the authority; never rely on client validation for security. Docs: `how-to/form-validation.md`.

### Routing

- **Routes are declared in one place** (the route config or the `<Routes>` tree). URLs are built through the project's path helpers, never hand-written strings, and params are read with typed hooks.
- **Code-split by route**: lazy-load pages (`React.lazy` + `<Suspense>`, or route `lazy`), with a fallback. Don't import heavy, route-specific dependencies (charts, editors, SDKs) from shared modules (app shell, layouts, shared components) or every route pays for them. *(Vercel: `bundle-dynamic-imports` → `React.lazy`, `bundle-barrel-imports`, `bundle-conditional`, `bundle-defer-third-party`)* Docs: `explanation/code-splitting.md`.
- **Protected routes** use a guard / wrapper around the route tree, with a post-login redirect back. A guard is UX only: the backend must enforce access on every request.
- **Not-found route and an error boundary per route tree** (data mode: route `errorElement` / `ErrorBoundary`; declarative: a React error boundary around routes). Unexpected errors are reported, not swallowed.
- **Navigation blocking** for unsaved forms. Docs: `how-to/navigation-blocking.md`.
- **Focus and titles**: manage focus and the document title on navigation (an SPA doesn't reload the page). Docs: `how-to/accessibility.md`.

### Auth and security

- **Everything in the bundle is public.** No secrets, private keys or admin-only logic. Only `VITE_*`-style public env values (the bundler's client-exposed prefix) reach the client; the design lists any new one and `.env.example` documents it.
- **Token storage is a decision.** An `httpOnly` cookie set by the backend is the safest. `localStorage` / `sessionStorage` tokens are readable by any script (XSS), so keep them short-lived, never log them, and clear them on logout and on a 401. Follow the project's existing choice and flag any change.
- **Handle 401 / 403 centrally** (in the data layer's error link / interceptor): clear the session and redirect to login once, with no per-call boilerplate.
- **XSS.** No `dangerouslySetInnerHTML` with user or backend content unless it's sanitised. Never build `href` / `src` from untrusted input without validating the scheme (`javascript:`). Respect the project's Content-Security-Policy if it has one.
- **Redirect targets from user input** (query params, form fields) go through the project's safe-redirect helper, or are validated as same-origin relative paths.
- **State changes are never GETs.** Mutations are POST/PUT/DELETE (or mutation operations); logging out or deleting must not be triggerable by a link or image.
- **Authorization in the UI is cosmetic.** Hiding a button isn't access control; the backend decides.

### Rendering and performance

- **Don't derive state in effects**; compute in render, use `useMemo` only for measured cost, and don't define components inside components. *(Vercel: `rerender-derived-state-no-effect`, `rerender-no-inline-components`, `rerender-memo`)*
- **Effects are for syncing with external systems** (subscriptions, timers, DOM). Set up and clean up together, with correct dependencies; event-driven logic belongs in handlers. Real-time connections (sockets, subscriptions) have one owner and are torn down on unmount or when their key changes. *(Vercel: `rerender-move-effect-to-event`, `advanced-effect-event-deps`, `client-event-listeners`)*
- **Stable list keys and cheap lists**: key by id; virtualise or paginate long lists. *(Vercel: `rendering-content-visibility`)*
- **Transitions for non-urgent updates** (`useTransition`, `useDeferredValue`) on filters and search-as-you-type. *(Vercel: `rerender-transitions`, `rerender-use-deferred-value`)*
- **Bundle hygiene**: no barrel-import bloat, no whole-library imports, heavy libraries lazy-loaded, and every new dependency justified in the design (size, maintenance, overlap with an existing one). Check `build` output sizes only when the task adds a dependency.
- **SEO and sharing.** An SPA has no server-rendered HTML. Per-route titles come from the router or a head manager; link previews / SEO-critical pages need pre-rendering or a server, which is outside this stack. Flag it if the feature needs it.
- **Accessibility**: labelled controls, errors tied to their inputs, keyboard and focus handling in modals and menus, no click handlers on non-interactive elements.
- **Localization**: if the project is localised, new copy goes into its translation files, and formatting uses its i18n helpers.

### Errors and observability

- Unexpected errors reach the project's error reporting (error boundaries, the data layer's error link) and are never swallowed silently. Docs: `how-to/error-reporting.md`.
- User-facing error messages are readable, never raw GraphQL / HTTP / stack text.

### Types and generated code

- **API types come from the API contract** when the project generates them (GraphQL codegen, OpenAPI client generators, tRPC router types). Regenerate them; never hand-edit them or hand-write duplicates. Use the project's domain type aliases in components.
- **No `any`, no casts that paper over an unclear invariant.**
- **Data mode only**: generated route types (`./+types/<route>`) exist only in Framework Mode, so they don't apply here. Type loader data with the data layer's types.

### Tests (only when the user asks, or the project's conventions require them)

- Test behaviour through the UI the way a user does (Testing Library: roles, labels, text), not implementation details.
- Reuse the project's render helper (providers, router, mocked data layer) and fixtures instead of building new wiring.
- Mock at the network / data-layer boundary, not inside components. Cover loading, empty, error and success states and each mutation's cache effect.

---

## 4. Topic → what to read

| The task touches… | RR docs (`node_modules/react-router/docs/`) | Vercel rules (`.claude/skills/react-best-practices/rules/<rule>.md`) |
|---|---|---|
| New/changed route, layout, URL | declarative: `start/declarative/routing.md`, `start/declarative/url-values.md` · data: `start/data/routing.md`, `start/data/route-object.md` | — |
| Navigation / links | `start/declarative/navigating.md` or `start/data/navigating.md` | `bundle-preload` |
| Fetching data | data mode: `start/data/data-loading.md` · otherwise the data layer's docs | `async-parallel`, `async-defer-await`, `client-swr-dedup`, `async-suspense-boundaries` |
| Form / mutation | data mode: `start/data/actions.md`, `how-to/form-validation.md`, `explanation/form-vs-fetcher.md`, `how-to/fetchers.md` · otherwise the data layer's mutation docs | `rerender-move-effect-to-event`, `rerender-functional-setstate` |
| Pending / optimistic UI | data mode: `start/data/pending-ui.md` | `rendering-usetransition-loading`, `rerender-transitions` |
| Revalidation / race conditions | data mode: `how-to/optimize-revalidation.md`, `explanation/race-conditions.md` | — |
| Auth / session / protected route | `explanation/sessions-and-cookies.md` (concepts), `how-to/security.md` | — |
| Error states / reporting | `how-to/error-boundary.md` (data mode), `how-to/error-reporting.md` | — |
| Heavy library / bundle size | `explanation/code-splitting.md` | `bundle-dynamic-imports`, `bundle-conditional`, `bundle-defer-third-party`, `bundle-barrel-imports`, `bundle-analyzable-paths` |
| Component state / effects | — | `rerender-derived-state-no-effect`, `rerender-dependencies`, `rerender-no-inline-components`, `rerender-lazy-state-init`, `advanced-effect-event-deps` |
| Long lists / infinite scroll | `how-to/fetchers.md` (data mode) | `rendering-content-visibility`, `client-passive-event-listeners`, `rerender-use-deferred-value` |
| Real-time / sockets / global listeners | — | `client-event-listeners`, `advanced-event-handler-refs`, `rerender-use-ref-transient-values` |
| Browser storage | — | `client-localstorage-schema`, `js-cache-storage` |
| Search params / filters | `how-to/search-params.md` | `rerender-use-deferred-value` |
| Navigation blocking (unsaved changes) | `how-to/navigation-blocking.md` | — |
| Accessibility | `how-to/accessibility.md` | — |

---

## 5. Vercel rules in a React CSR app

The `react-best-practices` skill was written for Next.js (App Router, RSC, server-side rendering). Rules in the `server-*` section and the SSR parts of `rendering-*` don't apply to an SPA. The rest are plain React / JS and apply unchanged. These need translating:

| Vercel rule | In a React CSR app |
|---|---|
| `server-*` (all of them) | **Don't apply**: there is no server in this app. Where the idea survives, it moves to the data layer: dedupe and cache requests (`server-cache-react`, `server-dedup-props` → the cache / query keys), parallel fetching (`server-parallel-fetching` → parallel queries) |
| `server-auth-actions` | Authorization is the backend's job. In the client, guard routes for UX and handle 401/403 centrally (§3) |
| `async-api-routes` | Start promises early, await late, in loaders, mutation handlers and data-layer calls |
| `async-suspense-boundaries` | Suspense around lazy pages and, with a Suspense-enabled data layer, around queries |
| `async-dependencies` (`better-all`) | Don't add the library. Chain dependent calls inside one `Promise.all` entry (`a.then(b)`), or use dependent queries |
| `bundle-dynamic-imports` (`next/dynamic`) | `React.lazy` + `<Suspense>`, route-level `lazy`, or dynamic `import()` in a handler / effect |
| `client-swr-dedup` (SWR) | Use the project's data layer (Apollo, React Query…) for dedup. Don't add a second one |
| `rendering-hydration-no-flicker`, `rendering-hydration-suppress-warning` | Apply only if the app is hydrated from pre-rendered HTML; a plain SPA has no hydration step. Reading `localStorage` during the first render is fine in a pure SPA |
| `rendering-resource-hints`, `rendering-script-defer-async` | Edit `index.html` or the bundler config; there's no document component |
| `client-localstorage-schema`, `js-cache-storage` | Apply: version the stored schema, guard against parse errors, never store secrets beyond the project's token decision (§3) |
| `rendering-activity` | Applies (React 19.2 `<Activity>`) |

Every other rule applies as written.
