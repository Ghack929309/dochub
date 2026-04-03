# Architecture

**Analysis Date:** 2026-04-03

## Pattern Overview

**Overall:** Multi-surface repository with one active web application and three scaffolded surfaces.

**Key Characteristics:**

- The active application is the React Router SSR frontend under [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L1) and [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1).
- The backend exists as a Python package skeleton under [backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml#L1) with a single CLI-style script in [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1).
- The desktop and mobile surfaces currently stop at empty directories: `/Users/jonathancalixte/Desktop/collab/document-organizer/desktop` and `/Users/jonathancalixte/Desktop/collab/document-organizer/mobile`.

## Layers

**Repository Surface Layer:**

- Purpose: Separate the project into backend, frontend, desktop, and mobile app boundaries.
- Location: `/Users/jonathancalixte/Desktop/collab/document-organizer`
- Contains: Top-level app directories and `.planning` documentation.
- Depends on: Each surface owning its own runtime and dependency manifest.
- Used by: Current development work; only `frontend` and `backend` contain tracked code.

**Frontend Runtime Layer:**

- Purpose: Render the user-facing web app through React Router with server-side rendering enabled.
- Location: [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L1), [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1), [frontend/react-router.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts#L1), [frontend/vite.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts#L1)
- Contains: Root document shell, route table, route modules, CSS, SSR and build configuration.
- Depends on: `react-router`, `react`, `react-dom`, Vite, and generated route types declared in [frontend/types/+routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+routes.ts#L1).
- Used by: `npm run dev`, `npm run build`, and the container entrypoint in [frontend/Dockerfile](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile#L1).

**Frontend Route Module Layer:**

- Purpose: Define URL-to-component mapping and route-specific metadata.
- Location: [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1), [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L1)
- Contains: An index route declaration and a single `Home` route module exporting `meta` and the default component.
- Depends on: Generated `Route` helper types and a `Welcome` UI module imported from `../welcome/welcome` in [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L2).
- Used by: The root `<Outlet />` in [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L37).

**Generated Type Layer:**

- Purpose: Mirror the route tree and server-build contracts for type-safe React Router development.
- Location: [frontend/types/+routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+routes.ts#L1), [frontend/types/+future.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+future.ts#L1), [frontend/types/+server-build.d.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+server-build.d.ts#L1), [frontend/types/app/+types/root.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/app/+types/root.ts#L1), [frontend/types/app/routes/+types/home.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/app/routes/+types/home.ts#L1)
- Contains: Generated declarations for pages, route modules, future flags, and route-specific props.
- Depends on: React Router type generation and the `rootDirs` wiring in [frontend/tsconfig.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json#L1).
- Used by: Authored frontend files importing `./+types/...` modules.

**Backend Scaffold Layer:**

- Purpose: Reserve a Python backend surface, but not yet serve application traffic.
- Location: [backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml#L1), [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1)
- Contains: Dependency declaration for `pydantic` and a `main()` function that prints a greeting.
- Depends on: Python 3.11+ and the backend virtual environment under `backend/.venv`.
- Used by: Local smoke execution only; no frontend integration is present.

## Data Flow

**Frontend Request Flow:**

1. The dev server or production server starts from `react-router dev` or `react-router-serve ./build/server/index.js` declared in [frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json#L1).
2. React Router loads the route config from [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1) and resolves the root document from [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L1).
3. The root `App` component renders `<Outlet />`, which mounts the index route implemented in [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L1).
4. The `Home` route delegates page content to a `Welcome` component imported from a module path that is not present in the tracked repository, so the current route tree is incomplete at the UI leaf.

**Backend Execution Flow:**

1. Python resolves dependencies from [backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml#L1).
2. Running [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1) executes `main()` and prints a static message.
3. No HTTP server, API router, persistence layer, or frontend-to-backend call path exists in the tracked backend code.

**State Management:**

- Frontend state is currently route-driven and component-local only; no loaders, actions, context providers, or client state stores are defined in the tracked app files.
- Backend state is nonexistent beyond process-local execution of `hello.py`.

## Backend/Frontend Relationship

**Current relationship:**

- The backend and frontend are adjacent repository surfaces, not integrated runtime layers.
- The frontend has no fetch calls, loaders, actions, or API client modules referencing the backend.
- The backend provides no HTTP entrypoint or shared contract that the frontend can consume.
- Current coordination happens only at the repository layout level.

## Key Abstractions

**Root Document Shell:**

- Purpose: Own the HTML document, shared head tags, scripts, scroll restoration, and error boundary.
- Examples: [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L1)
- Pattern: Single top-level layout with route outlet and route-level error handling.

**Route Table:**

- Purpose: Describe the navigable page tree.
- Examples: [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1)
- Pattern: Central static route config that maps the index page to a single route module.

**Generated Route Contracts:**

- Purpose: Supply typed route metadata and generated module registration.
- Examples: [frontend/types/+routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+routes.ts#L1), [frontend/types/app/routes/+types/home.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/app/routes/+types/home.ts#L1)
- Pattern: Generated declarations checked into the repo and merged into TypeScript compilation through `rootDirs`.

**Backend Script Entry:**

- Purpose: Establish a Python executable surface.
- Examples: [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1)
- Pattern: Minimal CLI script, not a service abstraction.

## Entry Points

**Web App Root:**

- Location: [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L1)
- Triggers: Every frontend request resolved by React Router.
- Responsibilities: Render the HTML shell, inject shared assets, and host the outlet plus error boundary.

**Frontend Route Registry:**

- Location: [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1)
- Triggers: React Router build and runtime route discovery.
- Responsibilities: Register the index route for `/`.

**Frontend Home Route:**

- Location: [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L1)
- Triggers: Navigation to `/`.
- Responsibilities: Define page metadata and delegate rendering to the missing `Welcome` UI module.

**Backend Script:**

- Location: [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1)
- Triggers: Direct Python execution.
- Responsibilities: Print `Hello from backend!` and verify the Python environment can run.

**Container Startup Path:**

- Location: [frontend/Dockerfile](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile#L1)
- Triggers: Docker build and container runtime.
- Responsibilities: Install dependencies, build the frontend, and run `npm run start` against the built server bundle.

## Error Handling

**Strategy:** Localized route-boundary handling in the frontend; no backend error strategy exists yet.

**Patterns:**

- The root route defines an `ErrorBoundary` in [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L41) that distinguishes route responses from development exceptions.
- Development-only stack traces are rendered when `import.meta.env.DEV` is true in [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L50).
- The backend contains no exception handling, API status translation, or logging middleware.

## Cross-Cutting Concerns

**Logging:** No repository-wide logging layer is implemented. The backend prints one static line in [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1), and the frontend does not log.

**Validation:** Backend dependencies include `pydantic` in [backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml#L1), but no models or validation flows exist. The frontend currently relies on TypeScript only.

**Authentication:** Not implemented in backend or frontend.

## Notable Missing Pieces

- The only route module depends on a missing UI leaf: [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L2) imports `../welcome/welcome`, but no tracked file under `frontend/app` satisfies that import.
- The backend has no web framework, router, API endpoints, persistence layer, or request/response abstractions beyond [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1).
- The frontend has no data loaders, actions, API client modules, or shared domain layer connecting it to the backend.
- The desktop and mobile app boundaries exist only as empty directories with no manifests, source trees, or runtime entrypoints.
- No root-level workspace manifest ties the four surfaces together; each app boundary is expected to manage itself.

---

_Architecture analysis: 2026-04-03_
