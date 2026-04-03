# Technology Stack

**Analysis Date:** 2026-04-03

## Languages

**Primary:**

- TypeScript - frontend application code in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx), [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes.ts), and [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx)
- Python 3.11 - backend stub code in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py) with runtime pinned in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/.python-version](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/.python-version)

**Secondary:**

- CSS - Tailwind-driven app styling in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css)
- Markdown - scaffold documentation in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/README.md](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/README.md) and an empty backend README at [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/README.md](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/README.md)
- Generated TypeScript declaration files - route and build types in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+routes.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types/+routes.ts) and related files under [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/types)

## Runtime

**Environment:**

- Node.js 20 in the production container defined by [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile)
- Browser + server-side rendering runtime via React Router SSR enabled in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts)
- Python >=3.11 required by [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml)

**Package Managers:**

- npm with lockfileVersion 3 in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package-lock.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package-lock.json)
- uv is implied for backend dependency management by [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/uv.lock](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/uv.lock)
- Lockfiles present: [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package-lock.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package-lock.json), [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/uv.lock](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/uv.lock)

## Frameworks

**Core:**

- React 19.2.4 - UI rendering dependency declared in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json)
- React Router 7.12.0 - full-stack routing and SSR runtime declared in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json) and configured in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts)
- Pydantic 2.12.5 - only backend library currently declared in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml)

**Testing:**

- Not detected in first-party code. No Jest, Vitest, Pytest, Playwright, or other test configuration files are present under backend, frontend, desktop, or mobile.

**Build/Dev:**

- Vite 7.1.7 - frontend dev server and bundler declared in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json) and configured in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts)
- Tailwind CSS 4.1.13 - styling pipeline configured through the Vite plugin in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts) and imported in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/app.css)
- TypeScript 5.9.2 - strict frontend type checking in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json)
- vite-tsconfig-paths - path alias support for `~/*` mapped to `./app/*` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/tsconfig.json)
- Docker multi-stage build - frontend containerization in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile)

## Key Dependencies

**Critical:**

- `react`, `react-dom`, `react-router`, `@react-router/node`, `@react-router/serve` - define the only implemented application runtime in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json)
- `@react-router/dev` - drives route-based build and type generation from [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json)
- `pydantic` - backend data-modeling dependency declared in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml) but not yet used by [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py)

**Infrastructure:**

- `@tailwindcss/vite` and `tailwindcss` - CSS tooling only; no component library or design system package is installed
- `isbot` - present in frontend dependencies but not referenced in first-party app files yet
- `@types/node`, `@types/react`, `@types/react-dom` - typing support for the frontend toolchain

## Configuration

**Environment:**

- No `.env` files were found at the repository root during this scan
- Frontend code references only `import.meta.env.DEV` in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/root.tsx); no custom application environment variables are implemented
- Backend has no environment-variable access in first-party code; configuration is effectively absent today

**Build:**

- Frontend build and run scripts are defined in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json)
- Frontend bundler config lives in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/vite.config.ts)
- React Router SSR mode is configured in [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/react-router.config.ts)
- Backend build/dev automation is not implemented beyond dependency metadata in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/pyproject.toml)

## Platform Requirements

**Development:**

- Frontend: Node.js and npm are required to run `npm install`, `npm run dev`, `npm run build`, and `npm run typecheck` from [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/package.json)
- Backend: Python 3.11 and uv-compatible lockfile support are implied by [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/.python-version](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/.python-version) and [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/uv.lock](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/uv.lock)
- Desktop and mobile: directories exist at [/Users/jonathancalixte/Desktop/collab/document-organizer/desktop](/Users/jonathancalixte/Desktop/collab/document-organizer/desktop) and [/Users/jonathancalixte/Desktop/collab/document-organizer/mobile](/Users/jonathancalixte/Desktop/collab/document-organizer/mobile) but contain no first-party files, so no runtime or toolchain is implemented there

**Production:**

- Frontend is prepared for Node-based container deployment via [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/Dockerfile)
- Backend has no web server, worker, database client, or deployment configuration; production backend behavior is not implemented

## Notable Gaps And Placeholders

- The frontend is close to the default React Router starter: [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/README.md](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/README.md) remains template documentation and [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx) still uses starter metadata
- [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app/routes/home.tsx) imports `../welcome/welcome`, but no corresponding source file exists under [/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app](/Users/jonathancalixte/Desktop/collab/document-organizer/frontend/app)
- The backend consists of a single print script in [/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py](/Users/jonathancalixte/Desktop/collab/document-organizer/backend/hello.py); Pydantic is declared but no API framework, database layer, or service code is present
- Desktop and mobile are placeholders only; there is no Electron, Tauri, React Native, Expo, Capacitor, Swift, Kotlin, or Flutter configuration in the current repo state
- A committed virtual environment exists under `backend/.venv`; that indicates local development state is present in the repo, but it is not part of the first-party application stack

---

_Stack analysis: 2026-04-03_
