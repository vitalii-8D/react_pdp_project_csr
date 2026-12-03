# DFA - Design first approach (React CSR frontend)

## DFA blueprint

1. **Feature description**
    1. **1.1 Why?**
    1. **1.2 Goal**
    1. **1.3 Challenges / Risks**
1. **Non-functional requirements**
1. **Sequence diagram**
1. **Routes & data flow**
1. **API operations consumed**
1. **Backend requirements**
1. **UI states & components**
1. **Client runtime, SEO & bundle**
1. **Actions**
1. **Best practices applied / overridden**
1. **C4 diagrams** (only when the architecture changes)
1. **Verification scenarios**
1. **Impact summary**

Header of the produced file (before section 1):

```markdown
# <Feature title>

- Date: <YYYY-MM-DD>
- Source: <prompt | file path | URL | issue reference>
```

Write `n/a — <reason>` for a section that doesn't apply rather than deleting it, so the reader knows it was considered.

### 1. Feature description

#### 1.1. Why?

The business reason for the feature. What problem does it solve, for whom? Keep it short.

#### 1.2. Goal

The expected result, from the user's point of view: what they can do after this ships. Keep it short.

#### 1.3. Challenges / Risks

Possible blockers, risks and challenges: backend gaps, async behaviour (webhooks, sockets), auth edge cases, cache-staleness after mutations, token / session edge cases, heavy dependencies.

### 2. Non-functional requirements

Only what makes sense for this feature. Typical frontend topics:

- **Performance:** no new request waterfalls; no heavy dependency in the initial bundle (lazy-load route-specific libraries); sensible cache policy per query.
- **Security:** which routes are guarded and how (guard component / route config); the backend enforces access, the UI guard is UX only; no secrets in the bundle; token handling; redirect targets sanitized; XSS considerations.
- **SEO / sharing:** an SPA has no server-rendered HTML: per-route titles only; link previews or SEO-critical pages are flagged as a limitation.
- **Accessibility:** keyboard flow, focus, labelled controls, error announcements.
- **Resilience:** what still renders when the backend fails part of the page.

The default assumption is that the feature doesn't change the non-functional requirements. Don't make the app slower or less secure in general.

### 3. Sequence diagram

The flow across Browser (page / data layer) → backend API (and any third party, socket or subscription). Use [Mermaid sequenceDiagram](https://mermaid.js.org/syntax/sequenceDiagram.html). Show the initial load, the user action, cache updates and async confirmations. Write as many diagrams as needed.

Example:

```mermaid
sequenceDiagram
    actor U as User
    participant P as Page (React)
    participant D as Data layer (cache)
    participant API as Backend API
    U->>P: open /orders/42
    P->>P: route guard (token present?)
    par
        P->>D: query order 42
        D->>API: get order 42
    and
        P->>D: query order 42 timeline
        D->>API: get timeline
    end
    API-->>D: order, timeline
    D-->>P: data (loading → success)
    U->>P: click "Confirm"
    P->>D: mutation confirmOrder (optimistic update)
    D->>API: confirm order 42
    API-->>D: Order
    D-->>P: cache updated → UI re-renders
```

### 4. Routes & data flow

One row per route / page added or changed, as the project registers it (the `<Routes>` tree, route object config or a routes file). File names below are examples; follow the project's naming convention.

| URL | Page / component | Kind | Access | Data & code-splitting | Notes |
|---|---|---|---|---|---|
| `/orders/:orderId` | `pages/OrderPage.tsx` | page (inside the app layout) | protected / public | `useQuery(OrderDocument)`, lazy-loaded | |
| `/orders/new` | `pages/NewOrderPage.tsx` | page | protected | mutation `createOrder`, lazy-loaded | |

Then, per route:

- **Reads:** what the page reads (params, search params, auth state), which queries it runs, which run in parallel, the fetch / cache policy for each, and the loading, empty and error states.
- **Writes:** the form fields (by the project's form-field constants), client-side validation, the mutation, how server errors are shown, and the success result (redirect target or cache update).
- **Cache effects:** after each mutation, which cache entries are updated, refetched or evicted, and whether the update is optimistic (with its rollback).
- **Navigation:** new links and redirects, built through the project's URL helpers; guard / redirect behaviour for anonymous users; preloading of the lazy chunk on hover or focus.
- **Client-only sources** (sockets, subscriptions, direct uploads): who owns the connection, and its teardown.
- **Data mode only:** if the project uses route `loader` / `action`, describe them here instead (what each reads, returns, and which `shouldRevalidate` applies).

### 5. API operations consumed

How the frontend talks to the backend, in the project's API style: GraphQL operations and fragments, REST endpoints, tRPC procedures, or another client. List them where the project keeps them (operation documents, API client modules, hooks).

#### New

- GraphQL: `query OrderDetails($id: ID!)` using fragment `OrderFields`, plus a `useOrder(id)` hook if the project wraps its queries
- REST: `GET /orders/:id` → `Order`, plus an API client function / query hook

#### Changed

- `OrderFields` / the `Order` response type: now also reads `confirmedAt`

#### Removed

- …

For each operation: the fields / properties it relies on, and whether each exists in the **API contract source** (GraphQL schema snapshot, OpenAPI spec, tRPC router types, or the backend's documented contract). Anything that doesn't exist goes to §6.

Note any client or type generation step the change requires (GraphQL codegen, OpenAPI generator), and cache-config changes (type policies, query keys) the operations need.

### 6. Backend requirements

What the frontend needs from the API that the API doesn't provide today. `none — everything exists in <contract source>` is a valid and common answer.

Write them **from the frontend's perspective only**: the contract the UI needs and how it uses the data. Don't prescribe how the backend implements it (database, services, jobs); that's the backend team's design.

| # | Kind | Contract the frontend needs | Needed for | Status |
|---|---|---|---|---|
| BR1 | field / operation / endpoint / event / enum value | `Order.confirmedAt: DateTime` (nullable) | AC2, order page | missing / exists in backend, contract snapshot stale / agreed |

For each requirement: the request and response shape the frontend will send and expect (GraphQL SDL, or an HTTP method + path + JSON example), how the UI uses the data, who calls it from the UI's point of view (anonymous / logged-in / role), the error cases the UI must distinguish, and async expectations (e.g. "status may stay PENDING; the UI re-fetches on return").

**Decision:** how the frontend proceeds until it lands: wait / build against a mock or feature flag / descope. The user decides.

This section is the source of the `be_handoff.md` the `implement` skill writes.

### 7. UI states & components

- **Components:** new and changed components, with their props. Follow the project's split between page components (own the data) and presentational components (receive props); no raw API calls in presentational components. Name the existing shared components reused (per the project's `CLAUDE.md`) before proposing new ones; new style variants follow the project's existing pattern.
- **States** for every view: loading / pending (query or mutation), empty, error (error boundary vs inline degraded section, with retry), success, optimistic.
- **Forms:** fields, client-side hints vs server-side validation, disabled/submitting state.
- **Accessibility:** focus after submit / navigation and in modals, labels, error association.
- **Styling:** follow the project's styling conventions (design tokens, utility classes, CSS modules, …); name any new token or global style here.
- **Copy / i18n:** new user-facing text, and translation keys if the project is localized.

### 8. Client runtime, SEO & bundle

- **Bundle:** new dependencies (size, maintenance, overlap with existing ones), which route(s) pull them in, and how heavy libraries are lazy-loaded.
- **Code-splitting:** new pages are lazy-loaded; shared modules don't import route-specific heavy code.
- **Browser storage / env:** anything stored in `localStorage` / `sessionStorage` / cookies (schema, lifetime, secrets: none), and new client env vars (public by definition) with their `.env.example` entries.
- **Real-time:** sockets / subscriptions: connection owner, reconnection, teardown, and cache effects of incoming events.
- **SEO / sharing:** per-route document title; any need for link previews or crawlable content is flagged as a limitation of a CSR app.
- **Caching:** query cache policy and invalidation (§4); nothing user-specific persisted beyond the session.

### 9. Actions

The exact work to do, in implementation order: which code units are created or changed. The more detailed the better. Example:

> - Add the order-details and confirm-order operations to the API layer (operation documents / client module); regenerate API types
> - Add cache type policy / query keys if the new operations need them
> - Register `/orders/:orderId` in the route config (lazy-loaded, inside the auth guard); add a URL helper
> - Create the order page: fetch order + timeline in parallel, loading / empty / error states, document title
> - Create `OrderConfirmButton` (mutation, pending state, optimistic update with rollback, inline error)
> - Update the cache after the mutation so the order list shows the new status

This must make sense to a developer who has never seen the feature.

### 10. Best practices applied / overridden

The rules from the loaded best-practice sources (see `.claude/instructions/react-csr-practices.md`) that shape this design, and every house-rule override:

| Rule (source) | How it shapes this design |
|---|---|
| `async-parallel` (Vercel) | order + timeline queries start together, no waterfall |
| Handle 401 / 403 centrally (instructions §3) | the page relies on the data layer's error link, no per-call handling |

**Overrides:** <generic rule → repo convention that wins, and why>

### 11. C4 diagrams

Only if the architecture changes: a new external system (third-party SDK, socket server, storage), a new backend dependency, a new rendering strategy (e.g. pre-rendering). Use the [C4 model](https://c4model.com) in Mermaid C4 or PlantUML, kept next to the DFA (`.mmd` / `.puml`). Otherwise: `n/a — no architectural change`.

### 12. Verification scenarios

How to prove the feature works: manual / QA scenarios, plus which existing automated tests cover the touched code (if the project has a test runner). New tests are planned only if the user asks for them.

| # | Scenario | Route / steps | Expected |
|---|---|---|---|
| V1 | Happy path | … | … |
| V2 | Server validation error | … | inline error, entered values kept |
| V3 | Anonymous user | open protected URL | redirect to login with return path |
| V4 | Backend error / missing record | … | error state with retry / not-found page / degraded section |
| V5 | Reload / deep link | hard reload the page | the page restores its state from the URL and session, no console errors |

Cover the happy path, validation errors, authorization, empty / error states, and a hard reload of the page (deep link, session restored from storage) as well as client navigation.

### 13. Impact summary

**Which modules are impacted by this change.** One row per impacted module. Name modules exactly; "various components updated" is unusable.

| Module | Change | Notes |
| --- | --- | --- |
| route config | two new routes | contract: new URLs |
| order page route module | new page | owner of the change |
| `OrderFields` fragment / `Order` client type | gains `confirmedAt` | every operation using it now reads it; cache normalization unaffected |
| `OrderCard` component | renders `confirmedAt`; behaviour otherwise unchanged | only touched |
| Backend (`Order.confirmedAt`) | BR1 | backend requirement, see §6 |

Include modules you only **touch** (shared API fragments / types, layouts, shared components), not only the ones you own. Their other consumers are the likeliest regression.

---

_P.S. If the feature needs more sections, add them, e.g. a **0. Glossary**, or **14. Additional information** for anything not covered above._
