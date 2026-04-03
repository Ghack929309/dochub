# Coding Conventions

**Analysis Date:** 2026-04-03

## Naming Patterns

**Files:**

- Frontend source files use lowercase names for route modules and config files, such as [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx), [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx), and [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts).
- Route file names follow React Router file-based routing conventions, with route registration centralized in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts).
- Backend files currently follow simple snake_case friendly Python naming, but the only first-party module is [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py).
- Desktop and mobile have no files yet. The directories [/Users/jonathancalixte/Desktop/collab/document-organizer/desktop](/Users/jonathancalixte/Desktop/collab/document-organizer/desktop) and [/Users/jonathancalixte/Desktop/collab/document-organizer/mobile](/Users/jonathancalixte/Desktop/collab/document-organizer/mobile) are empty.

**Functions:**

- Frontend function components and exported helpers use PascalCase for components and camelCase for helpers: `Layout`, `App`, `ErrorBoundary`, `meta`, and `links` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx) and [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx).
- Backend entrypoints use small top-level functions with imperative names, currently `main` in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py).

**Variables:**

- Local variables are short and descriptive, with mutable `let` used only when values are intentionally reassigned inside error handling branches, as in `message`, `details`, and `stack` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx).
- Constant-return helpers favor inline literals rather than extracted constants, as seen in `links` and `meta` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx) and [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx).

**Types:**

- Frontend route modules consume generated React Router types from the local `./+types/*` modules, for example `Route.LinksFunction` and `Route.ErrorBoundaryProps` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx).
- Config modules use the `satisfies` operator to validate object shape without widening inferred types, as seen in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts) and [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts).
- The backend declares a dependency on Pydantic in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml), but no Pydantic models or typed domain schemas exist in first-party code yet.

## Code Style

**Formatting:**

- The frontend follows the default style produced by the React Router template: semicolons, double quotes, trailing commas where multiline formatting requires them, and grouped imports at the top of each module.
- No dedicated formatting config file is present in the repo root, frontend, or backend. Prettier is only indirectly present through frontend dependencies, not as an explicit project convention file.
- Python style conventions are not codified with Ruff, Black, or isort. The only backend module is too small to infer anything beyond standard PEP 8 spacing.

**Linting:**

- No ESLint config is present for the frontend.
- No Ruff, mypy, or pyright config is present for the backend.
- The only enforced static validation configured in first-party package scripts is `npm run typecheck` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json).

## Import Organization

**Order:**

1. External framework imports first, for example `react-router` imports in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx).
2. Local type imports next, for example `import type { Route } from "./+types/root"` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx).
3. Local CSS or component imports last, such as `./app.css` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx) and `../welcome/welcome` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx).

**Path Aliases:**

- TypeScript defines the `~/*` alias to `./app/*` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json).
- Current first-party frontend code still prefers relative imports instead of the alias.

## Typing Patterns

**Frontend:**

- Strict TypeScript is enabled in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json) with `strict: true`, `noEmit: true`, `moduleResolution: bundler`, and generated route types included through `.react-router/types`.
- Route modules are expected to type metadata, links, loaders, and error boundaries through generated `Route` namespaces rather than hand-authored interfaces.
- Function props are typed inline when they are simple and local, such as `{ children: React.ReactNode }` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx).

**Backend:**

- No backend typing pattern is established beyond default Python syntax. There are no type hints, models, or validation helpers in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py).

## Styling Patterns

**Framework:**

- Styling is Tailwind-first through `@import "tailwindcss";` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css) and the Vite Tailwind plugin in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts).

**Patterns:**

- Global theme tokens are defined in CSS using Tailwind 4 `@theme`, currently only `--font-sans` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css).
- Utility classes are applied inline in JSX for layout and spacing, for example `pt-16 p-4 container mx-auto` in the error boundary of [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx).
- Dark mode handling is global and media-query driven, not application-state driven, in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css).
- The root document injects Google Fonts preconnect and stylesheet tags in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx), so typography is configured at the document shell rather than inside components.

## Error Handling

**Patterns:**

- Frontend route-level errors are normalized through a React Router `ErrorBoundary` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx).
- HTTP-like route errors use `isRouteErrorResponse(error)` and map 404s to a custom message before falling back to generic status text.
- Development-only stack rendering is gated behind `import.meta.env.DEV`, which keeps raw stack traces out of non-development output.
- No backend error-handling convention is established yet.

## Logging

**Framework:**

- No logging framework is present.
- The backend uses plain `print` in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py).

**Patterns:**

- No structured logging, client telemetry, or server request logging is implemented in first-party code.

## Comments

**When to Comment:**

- First-party source is mostly self-documenting and nearly comment-free.
- Config files keep template comments when they explain framework behavior, such as the SSR note in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts).

**JSDoc/TSDoc:**

- Not used in first-party code.

## Function Design

**Size:**

- Functions are small and single-purpose. The main exception is the root error boundary, which still remains compact and focused on presentation logic in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx).

**Parameters:**

- Route-specific handlers consume framework-provided typed argument objects, such as `Route.MetaArgs` and `Route.ErrorBoundaryProps`.
- Simple component props are typed inline instead of through extracted interfaces.

**Return Values:**

- Frontend modules return JSX or framework descriptor arrays.
- Backend entrypoints currently return nothing and perform side effects directly.

## Module Design

**Exports:**

- Each route module exports one default component and optional named framework hooks, as shown in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx).
- Root-level document shell code follows the same pattern with named exports for `links`, `Layout`, and `ErrorBoundary`, plus a default `App` export in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx).

**Barrel Files:**

- Not used in first-party code.

## File Organization

**Frontend:**

- Current production code is concentrated under [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app).
- Route registration is isolated in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts).
- Checked-in generated types live under [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types), separate from source routes.

**Backend:**

- Backend currently has no package or layered module structure. Logic sits directly in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py).

## Schema and Service Boundaries

**Current State:**

- No explicit service layer exists in frontend, backend, desktop, or mobile.
- No domain schemas, API contracts, repository layer, or validation objects are implemented in first-party code.
- The frontend route component in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx) directly imports a feature component path that does not exist, which indicates the current module boundary is still template-derived rather than stable.
- The backend declares Pydantic but does not yet use it for schema boundaries in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml).

**Practical Guidance For New Code:**

- Keep route files thin and place reusable UI or logic under a real feature folder in `frontend/app/...` before adding more pages.
- Introduce schemas next to boundary crossings only: route input parsing in frontend loaders or actions, and request or domain models in backend modules once APIs exist.
- Do not rely on committed generated route types as hand-maintained source. Regenerate or ignore them consistently.

## Implicit Conventions Visible Today

- The frontend is still close to the upstream React Router starter, so new code should follow starter patterns rather than inventing a separate architecture prematurely.
- Validation is currently static and compile-time oriented on the frontend, not runtime oriented.
- Desktop and mobile should be treated as uninitialized workspaces, not partial implementations.
- Backend conventions are effectively unformed until more than a single script exists.

---

_Convention analysis: 2026-04-03_
