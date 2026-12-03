---
title: <name> — design
version: 1.0.0
updated: <YYYY-MM-DD>
status: draft | approved
inputs:
  - prompt@<YYYY-MM-DD>
  - <path/to/input.md>@sha256:<12 chars>
---

# <Name> — design

## 1. Summary

<3–5 lines: what is being built, for whom, and why.>

## 2. Acceptance criteria

| ID | Criterion | Source |
|---|---|---|
| AC1 | "<verbatim>" | <input file / prompt / DERIVED> |

## 3. Modules & files

| Module | File | Layer | Change | AC |
|---|---|---|---|---|
| <route> (new) | `<src dir>/pages/<File>.tsx` | page / layout / guard | create | AC1 |
| <operation> | `<where the project keeps API operations>` | API operation / client module | update | AC1 |
| <hook / client fn> | `<API hook or client module>` | data-layer hook / API client | update | AC1 |
| <component> | `<components dir>/<Component>.tsx` | component / hook | create | AC2 |

<!-- Layers as this project names them (see CLAUDE.md): route config, URL helpers, guard, page, layout, API operation / fragment / client, data-layer hook, cache config, domain types, enums / constants, component, hook, client-only helper, styling, translations, env var. -->

## 4. Routes & data flow

| URL | Page / component | Kind | Access | Data & code-splitting |
|---|---|---|---|---|
| | | page / layout / modal | public / protected / admin (guard) | queries / mutations used · lazy-loaded? · (data mode: `loader`, `action`) |

Per route:

- **Reads:** <inputs (params, search params, auth state) · queries (parallel?) · fetch / cache policy each · loading / empty / error states>
- **Writes:** <form fields · client validation · mutation · server-error display · success (redirect target / cache update)>
- **Cache effects:** <what each mutation updates / refetches / evicts · optimistic + rollback?>
- **Navigation:** <links / redirects (via URL helpers if the project has them) · guard behaviour · chunk preloading>
- **Client-only sources:** <none / sockets / subscriptions / direct uploads: owner and teardown>
- **Data mode only:** <route `loader` / `action` / `shouldRevalidate`, if the project uses them>

## 5. Contract

### API operations consumed

API contract source: <GraphQL schema snapshot / OpenAPI spec / tRPC router types / documented endpoints — path or URL>

| Operation / endpoint | Kind | Defined in | Hook / client fn | Fields relied on | In contract source? |
|---|---|---|---|---|---|
| | query / mutation / subscription / GET / POST / procedure | | | | yes / NO → BR# |

### Route contract (URLs, search params, forms)

| URL | Used by | Params / search params / form fields | Result (data shown / redirect / cache update) | Errors |
|---|---|---|---|---|

### Environment variables

| Var (public, bundled into the client) | Required | Purpose | Example |
|---|---|---|---|

## 6. Backend requirements

`none — everything exists in <contract source>` | the table below. Frontend perspective only: the contract and how the UI uses it, not how the backend implements it. Source of `be_handoff.md`.

| # | Kind | Contract the frontend needs | How the UI uses it | Errors the UI distinguishes | Needed for | Status |
|---|---|---|---|---|---|---|
| BR1 | field / operation / endpoint / event / enum value | | | | AC# | missing / snapshot stale / agreed |

**How the frontend proceeds until it lands:** <wait / mock / feature flag / descope — decided by the user on YYYY-MM-DD>

## 7. UI states & components

| View / component | Pending | Empty | Error | Success / optimistic | Notes (a11y, reused components, styling, copy / i18n) |
|---|---|---|---|---|---|

## 8. Client runtime, security & bundle

- **Security:** <guard per route (UX only; backend enforces) · token storage / 401 handling · XSS (`dangerouslySetInnerHTML`, untrusted URLs?) · CSP changes · redirect sanitizing>
- **Bundle:** <new dependencies, which route pulls them in, lazy-loading plan · none>
- **Browser storage / env:** <what is stored, schema, lifetime · new public env vars · none>
- **Real-time:** <connection owner, reconnect, teardown, cache effects of events · none>
- **SEO / sharing:** <document title per route · link-preview / crawl needs flagged as a CSR limitation · n/a>

## 9. Flows

<Numbered steps or a Mermaid sequence diagram for every non-trivial flow: initial load, form submission, cache updates, redirects, async confirmations (webhooks, sockets), failure paths.>

## 10. Cross-cutting sync

- [ ] <API client / types regenerated (codegen, OpenAPI generator) after contract or operation changes>
- [ ] <cache config / query keys updated for the new operations>
- [ ] <route registered in the route config (+ URL helper)>
- [ ] <domain types / enums / constants>
- [ ] <translations, if localized>
- [ ] <styling tokens / global styles, registered where the project requires>
- [ ] <`.env.example`>
- [ ] <`CLAUDE.md` / architecture doc section>

## 11. Best practices applied / overridden

| Rule (source: react-router / Vercel / instructions / house rule) | How it shapes this design |
|---|---|
| | |

**House-rule overrides:** <generic rule → repo convention that wins, and why>

## 12. Risks & open questions

- <risk / question — owner>

## 13. Assumptions

- <decision made where inputs were silent — needs confirmation at the gate>
