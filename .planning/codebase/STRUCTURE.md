# Codebase Structure

**Analysis Date:** 2026-04-03

## Directory Layout

```text
/Users/jonathancalixte/Desktop/collab/document-organizer/
├── .planning/                 # Planning artifacts written by GSD tooling
│   └── codebase/              # Codebase analysis documents
├── backend/                   # Python backend scaffold
│   ├── .venv/                 # Local virtual environment
│   ├── hello.py               # Minimal executable script
│   ├── pyproject.toml         # Backend package metadata and dependencies
│   ├── README.md              # Empty placeholder readme
│   └── uv.lock                # Python dependency lockfile
├── desktop/                   # Empty placeholder for a desktop app surface
├── frontend/                  # Active React Router SSR application
│   ├── .react-router/         # Generated React Router working artifacts
│   ├── app/                   # Authored route and shell code
│   ├── node_modules/          # Installed frontend dependencies
│   ├── public/                # Static public assets
│   ├── types/                 # Checked-in generated route/type declarations
│   ├── Dockerfile             # Container build and runtime definition
│   ├── package.json           # Frontend scripts and dependencies
│   ├── package-lock.json      # npm lockfile
│   ├── react-router.config.ts # React Router runtime settings
│   ├── README.md              # Template documentation from React Router
│   ├── tsconfig.json          # TypeScript compiler settings
│   └── vite.config.ts         # Vite plugin configuration
└── mobile/                    # Empty placeholder for a mobile app surface
```

## Directory Purposes

**.planning:**

- Purpose: Stores planning and mapping output for the repository.
- Contains: Codebase analysis documents under `.planning/codebase`.
- Key files: [ARCHITECTURE.md](/Users/jonathancalixte/Desktop/collab/document-organizer/.planning/codebase/ARCHITECTURE.md), [STRUCTURE.md](/Users/jonathancalixte/Desktop/collab/document-organizer/.planning/codebase/STRUCTURE.md)

**backend:**

- Purpose: Reserve a Python backend application surface.
- Contains: A package manifest, a lockfile, a virtual environment, and a single script.
- Key files: [backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml#L1), [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1), [backend/README.md](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/README.md)

**frontend:**

- Purpose: Host the active web application.
- Contains: React Router route modules, root shell, CSS, generated types, build config, Docker packaging, and static assets.
- Key files: [frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json#L1), [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L1), [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1), [frontend/vite.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts#L1)

**frontend/app:**

- Purpose: Contain authored application code.
- Contains: The root document component, a central route registry, route modules, and app-level CSS.
- Key files: [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L1), [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1), [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L1), [frontend/app/app.css](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css#L1)

**frontend/types:**

- Purpose: Store generated React Router declarations that are checked into source control.
- Contains: Route registry typing, future flags, server-build declarations, and route-specific generated prop types.
- Key files: [frontend/types/+routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+routes.ts#L1), [frontend/types/+future.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+future.ts#L1), [frontend/types/app/+types/root.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/app/+types/root.ts#L1), [frontend/types/app/routes/+types/home.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/app/routes/+types/home.ts#L1)

**frontend/.react-router:**

- Purpose: Store React Router tool-generated working artifacts inside the frontend project.
- Contains: Generated type files under `.react-router/types`.
- Key files: `/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/.react-router/types/+routes.ts`, `/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/.react-router/types/+future.ts`, `/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/.react-router/types/+server-build.d.ts`

**frontend/public:**

- Purpose: Hold static assets served directly.
- Contains: Only a favicon at the moment.
- Key files: [frontend/public/favicon.ico](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/public/favicon.ico)

**desktop:**

- Purpose: Placeholder directory for a future desktop application.
- Contains: No tracked files.
- Key files: Not applicable.

**mobile:**

- Purpose: Placeholder directory for a future mobile application.
- Contains: No tracked files.
- Key files: Not applicable.

## Key File Locations

**Entry Points:**

- [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1): Current backend executable entry.
- [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L1): Frontend document shell and route outlet.
- [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1): Route registry for the web app.
- [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L1): Current index route module.

**Configuration:**

- [backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml#L1): Backend metadata, Python version, and dependency list.
- [frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json#L1): Frontend commands and dependency graph.
- [frontend/react-router.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts#L1): Enables SSR.
- [frontend/tsconfig.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json#L1): TypeScript path aliasing and generated-type root configuration.
- [frontend/vite.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts#L1): Vite plugin stack.
- [frontend/Dockerfile](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile#L1): Multi-stage container packaging.

**Core Logic:**

- [frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx#L1): Shared shell and error boundary.
- [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L1): Route metadata and component handoff.
- [frontend/app/app.css](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css#L1): Tailwind import and theme base styles.

**Generated-Type Areas:**

- [frontend/types/+routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+routes.ts#L1): Checked-in generated route registration.
- [frontend/types/app/+types/root.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/app/+types/root.ts#L1): Generated root route prop types.
- [frontend/types/app/routes/+types/home.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/app/routes/+types/home.ts#L1): Generated home route prop types.
- `/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/.react-router/types/*`: Tool-managed generated type outputs mirrored for build tooling.

## Naming Conventions

**Files:**

- Frontend route files use lowercase path-oriented names, for example [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L1).
- Frontend config files follow tool-default names such as [frontend/react-router.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts#L1) and [frontend/vite.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts#L1).
- Generated files use `+` prefixes and nested `+types` directories, for example [frontend/types/+future.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+future.ts#L1).
- Backend files currently use generic starter names: [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1) and [backend/README.md](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/README.md).

**Directories:**

- Frontend route organization follows the React Router `app/routes` convention, as shown by [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1) and the `routes/` directory.
- Generated type directories follow React Router defaults: `types/app/+types` and `types/app/routes/+types`.
- Top-level app surfaces use simple product-area names: `backend`, `frontend`, `desktop`, `mobile`.

## Where to Add New Code

**New Web Route or Feature:**

- Primary code: `/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app`
- Route registration: [frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts#L1)
- Route module placement: `/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes`
- Shared UI modules: create a real authored subdirectory under `frontend/app` before importing it from routes, because the current `../welcome/welcome` import referenced by [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L2) has no tracked implementation.

**New Backend Module:**

- Implementation: `/Users/jonathancalixte/Desktop/collab/document-organizer/backend`
- Suggested next split: introduce package directories under `backend` before the current single-file script grows further.

**Utilities:**

- Frontend shared helpers: add them under a dedicated authored folder inside `frontend/app`, then consume them through the `~/*` alias configured in [frontend/tsconfig.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json#L1).
- Backend shared helpers: not established yet; create a package directory rather than adding more unrelated logic to [backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py#L1).

## Special Directories

**frontend/types:**

- Purpose: Generated declarations used during authoring and compilation.
- Generated: Yes.
- Committed: Yes.

**frontend/.react-router:**

- Purpose: Tool-managed React Router artifacts.
- Generated: Yes.
- Committed: Not confirmed from the tracked file list; the directory exists locally and feeds TypeScript through [frontend/tsconfig.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json#L1).

**frontend/node_modules:**

- Purpose: Installed npm packages.
- Generated: Yes.
- Committed: No expectation of source control ownership.

**backend/.venv:**

- Purpose: Local Python environment.
- Generated: Yes.
- Committed: No expectation of source control ownership.

## Empty and Scaffolded Areas

- [backend/README.md](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/README.md) exists but is empty, so the backend surface is documented only by its package file and starter script.
- The frontend still carries template-style starter content in [frontend/README.md](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/README.md#L1) and the route metadata in [frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx#L1).
- The `desktop` directory is empty and has no manifest, source tree, or runtime entrypoint.
- The `mobile` directory is empty and has no manifest, source tree, or runtime entrypoint.
- The index route references an authored UI module that is not present in the repository, which makes `frontend/app` partially scaffolded instead of fully runnable from tracked sources alone.

---

_Structure analysis: 2026-04-03_
