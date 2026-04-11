# DocOrganizer Frontend

Full-stack React Router 7 application that serves as the web interface for DocOrganizer. Features server-side rendering, Supabase authentication, document management UI, camera scanning via jscanify and OpenCV.js, and AI-powered semantic search.

## Tech Stack

| Component    | Technology                   | Purpose                                 |
| ------------ | ---------------------------- | --------------------------------------- |
| Framework    | React Router 7 (SSR)         | Full-stack routing, loaders, actions    |
| UI Library   | React 19                     | Component rendering                     |
| Language     | TypeScript 5.9               | Static typing                           |
| Styling      | Tailwind CSS 4               | Utility-first CSS (dark theme)          |
| Build Tool   | Vite 7                       | Fast bundling with HMR                  |
| Database ORM | Prisma 7.6                   | PostgreSQL queries in server loaders    |
| Auth         | Supabase (@supabase/ssr)     | Email, Google, Apple OAuth              |
| Icons        | Lucide React                 | 70+ icon components                     |
| Validation   | Zod 4                        | Form schema validation                  |
| Scanning     | jscanify + OpenCV.js + jsPDF | Camera document scanning and PDF export |
| Doc Preview  | docx-preview                 | DOCX file rendering                     |

## Directory Structure

```
frontend/
├── app/
│   ├── components/              # Reusable UI components
│   │   ├── Icon.tsx             # Lucide icon wrapper (70+ icons mapped)
│   │   ├── TabBar.tsx           # Bottom navigation (Home, Docs, Search, Activity, Settings)
│   │   ├── DocumentCard.tsx     # Document list item with status indicator
│   │   ├── CategoryCard.tsx     # Category display with icon and count
│   │   └── FAB.tsx              # Floating action button (Upload/Scan menu)
│   │
│   ├── routes/                  # File-based routing
│   │   ├── site/
│   │   │   └── home.tsx         # Public landing page
│   │   ├── auth/
│   │   │   ├── login.tsx        # Login/signup form (email + OAuth)
│   │   │   ├── callback.tsx     # OAuth callback handler
│   │   │   ├── logout.tsx       # Session termination
│   │   │   └── reset-password.tsx  # Password reset flow
│   │   ├── layouts/
│   │   │   └── auth-guard.tsx   # Protected route wrapper (redirects unauthenticated)
│   │   └── platform/            # Protected routes (require auth)
│   │       ├── dashboard.tsx    # Overview: stats, recent docs, categories
│   │       ├── documents.tsx    # Document list with category filters
│   │       ├── document-detail.tsx  # View, edit, download, delete document
│   │       ├── upload.tsx       # Multi-file drag-and-drop upload
│   │       ├── scan.tsx         # Camera document scanner
│   │       ├── search.tsx       # AI semantic search with history
│   │       ├── notifications.tsx    # Job status and activity feed
│   │       └── settings.tsx     # User preferences, appearance, connected sources
│   │
│   ├── services/                # API and backend services
│   │   ├── api.ts               # REST client (documents, search, jobs)
│   │   ├── supabase.server.ts   # Supabase auth client (server-side, cookie-based)
│   │   ├── db.server.ts         # Prisma database client singleton
│   │   ├── upload.ts            # File upload logic (SHA-256 hash, presigned URLs, progress)
│   │   └── scanner.tsx          # jscanify scanner runtime, modal, and PDF export
│   │
│   ├── schemas/
│   │   └── auth.ts              # Zod schemas for login/signup forms
│   │
│   ├── types/
│   │   └── upload.ts            # Upload state type definitions
│   │
│   ├── utils/
│   │   └── env.server.ts        # Environment variable access
│   │
│   ├── data/
│   │   └── mock.ts              # Demo data (documents, categories, notifications)
│   │
│   ├── root.tsx                 # App root layout, error boundary, meta tags
│   ├── routes.ts                # Route configuration
│   └── app.css                  # Global styles, Tailwind config, CSS variables
│
├── prisma/
│   ├── schema.prisma            # Database schema (all models and enums)
│   ├── migrations/              # Prisma migration history
│   └── generated/               # Auto-generated Prisma client
│
├── public/
│   ├── favicon.ico
│   ├── sw.js                    # Service worker (PWA support)
│
├── package.json                 # Dependencies and scripts
├── tsconfig.json                # TypeScript configuration
├── vite.config.ts               # Vite bundler config (proxy, plugins)
├── react-router.config.ts       # React Router SSR config
├── Dockerfile                   # Multi-stage production build
└── .dockerignore
```

## Setup

### Prerequisites

- Node.js 20+
- Supabase project
- PostgreSQL database (via Supabase)
- Backend API running on port 8000

### Install Dependencies

```bash
cd frontend
npm install
```

### Configure Environment

Create a `.env` file in the frontend directory:

```env
# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=eyJ...
SUPABASE_SECRET_KEY=eyJ...

# Database (Prisma)
DATABASE_URL=postgresql://user:pass@host:6543/postgres?pgbouncer=true
DIRECT_URL=postgresql://user:pass@host:5432/postgres

# App URLs
APP_URL=http://localhost:5173
API_URL=http://localhost:8000

# No additional scanner license key is required
```

### Run Database Migrations

```bash
npx prisma migrate deploy
npx prisma generate
```

### Start Development Server

```bash
npm run dev
```

The app will be available at `http://localhost:5173`. API requests to `/api/*` are proxied to the backend at `http://localhost:8000`.

### Build for Production

```bash
npm run build
npm run start
```

### Type Check

```bash
npm run typecheck
```

### Docker

```bash
docker build -t docorganizer-frontend .
docker run -p 3000:3000 docorganizer-frontend
```

## Pages and Routes

### Public Routes

| Path                   | Component            | Description                                         |
| ---------------------- | -------------------- | --------------------------------------------------- |
| `/`                    | `home.tsx`           | Landing page with feature overview and CTA          |
| `/auth/login`          | `login.tsx`          | Login/signup form with email + Google/Apple OAuth   |
| `/auth/callback`       | `callback.tsx`       | OAuth callback handler (exchanges code for session) |
| `/auth/logout`         | `logout.tsx`         | Signs out and redirects to home                     |
| `/auth/reset-password` | `reset-password.tsx` | Password reset via email                            |

### Protected Routes (require authentication)

All wrapped by `auth-guard.tsx` layout which checks Supabase session and redirects to `/auth/login` if unauthenticated.

| Path             | Component             | Description                                                           |
| ---------------- | --------------------- | --------------------------------------------------------------------- |
| `/dashboard`     | `dashboard.tsx`       | Overview with document stats, recent uploads, category breakdown      |
| `/documents`     | `documents.tsx`       | Full document list with category filter tabs                          |
| `/documents/:id` | `document-detail.tsx` | Single document view with metadata, preview, edit, download, delete   |
| `/upload`        | `upload.tsx`          | Drag-and-drop multi-file upload with duplicate detection and progress |
| `/scan`          | `scan.tsx`            | Camera-based document scanning with jscanify                          |
| `/search`        | `search.tsx`          | AI semantic search with search history (localStorage)                 |
| `/notifications` | `notifications.tsx`   | Ingestion job status and activity feed                                |
| `/settings`      | `settings.tsx`        | Profile, appearance, connected sources, data management               |

## Authentication Flow

1. User visits `/auth/login`
2. Signs in via email/password or OAuth (Google/Apple)
3. Supabase returns JWT + session
4. Session stored in httpOnly cookies via `@supabase/ssr`
5. `auth-guard.tsx` layout checks session on every protected route load
6. JWT passed to backend API as `Authorization: Bearer <token>`
7. Logout clears session and redirects to `/`

### Supported Auth Methods

- Email/password signup and login
- Google OAuth
- Apple OAuth
- Password reset via email link

## Services

### API Client (`services/api.ts`)

Communicates with the Python backend:

| Function                          | Endpoint                     | Description                 |
| --------------------------------- | ---------------------------- | --------------------------- |
| `fetchDocuments(token, params)`   | `GET /api/documents`         | List documents with filters |
| `fetchDocument(token, id)`        | `GET /api/documents/:id`     | Get single document         |
| `updateDocument(token, id, data)` | `PATCH /api/documents/:id`   | Update title/category/tags  |
| `deleteDocument(token, id)`       | `DELETE /api/documents/:id`  | Delete document             |
| `fetchDocumentUrl(token, id)`     | `GET /api/documents/:id/url` | Get presigned download URL  |
| `fetchJobStatus(token, id)`       | `GET /api/jobs/:id/status`   | Check ingestion status      |
| `searchDocuments(token, query)`   | `POST /api/search`           | Semantic search             |

### Upload Service (`services/upload.ts`)

| Function                                    | Description                                  |
| ------------------------------------------- | -------------------------------------------- |
| `computeSHA256(file)`                       | SHA-256 hash using Web Crypto API            |
| `checkDuplicates(token, hashes)`            | Batch duplicate check against existing docs  |
| `requestPresignedUrl(token, params)`        | Get Tigris S3 presigned PUT URL              |
| `uploadFileToTigris(url, file, onProgress)` | Direct upload via XHR with progress callback |
| `confirmUpload(token, params)`              | Finalize upload and trigger ingestion        |

### Supabase Client (`services/supabase.server.ts`)

Server-side only. Creates per-request Supabase client with cookie-based session management.

| Export                                   | Description                               |
| ---------------------------------------- | ----------------------------------------- |
| `createSupabaseClient(request, headers)` | Request-scoped client with cookie parsing |
| `supabaseAdmin`                          | Admin client using service role key       |

### Database Client (`services/db.server.ts`)

Prisma singleton for direct database reads in React Router loaders.

### Scanner Service (`services/scanner.tsx`)

| Function                        | Description                                                   |
| ------------------------------- | ------------------------------------------------------------- |
| `prepareDocumentScanner()`      | Preloads OpenCV.js and jscanify before opening the camera UI  |
| `launchDocumentScanner()`       | Opens camera UI with edge highlighting and multi-page capture |
| `exportDocumentToPdf(document)` | Converts scanned pages to PDF blob                            |

## Components

### TabBar

Fixed bottom navigation with 5 tabs: Home, Documents, Search, Activity, Settings. Active tab highlighted with accent color. Renders on all platform routes.

### DocumentCard

Linked card showing document title, category badge, date, and processing status indicator. Used in document list and dashboard.

### CategoryCard

Displays document category with icon, color coding, and document count. Used on dashboard for category overview.

### FAB (Floating Action Button)

Bottom-right button that expands to show Upload and Scan options with animated appearance. Visible on dashboard and documents pages.

### Icon

Wrapper around Lucide React that maps 70+ icon names to components. Provides consistent sizing and styling.

## Styling

Dark theme with custom color system defined in CSS variables:

| Token        | Value     | Usage                              |
| ------------ | --------- | ---------------------------------- |
| Background   | `#0A0A0F` | Page background                    |
| Surface      | `#111118` | Cards, panels                      |
| Accent       | `#6366F1` | Primary actions, links (indigo)    |
| Accent Light | `#A78BFA` | Secondary accent (purple)          |
| Success      | `#34D399` | Success states (green)             |
| Warning      | `#FBBF24` | Warning states (yellow)            |
| Danger       | `#F87171` | Error states, delete actions (red) |

Mobile-first responsive design with bottom tab navigation for smaller screens.

## Database Schema (Prisma)

### Models

- **Document** — Core document record (title, category, summary, tags, status, file metadata, AI results, chunks)
- **DocumentChunk** — Text chunks with vector embeddings for search
- **IngestionJob** — Background processing job tracking
- **Notification** — User notifications and activity feed
- **UserUsage** — Per-user storage, token, and cost tracking
- **Workspace** / **WorkspaceMember** — Team collaboration (future)
- **SyncHistory** — Cloud source sync tracking (future)
- **AuditLog** — Compliance audit trail (future)

### Key Enums

- `DocumentStatus`: `PENDING_UPLOAD`, `PROCESSING`, `READY`, `FAILED`
- `JobStatus`: `QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`
- `JobStage`: `FETCH`, `EXTRACT`, `CLASSIFY`, `EMBED`
- `SourceProvider`: `GMAIL`, `OUTLOOK`, `DROPBOX`, `ONEDRIVE`, `GOOGLE_DRIVE`
- `WorkspaceRole`: `OWNER`, `MEMBER`, `VIEWER`

## Document Categories

| Category   | Icon          | Color   |
| ---------- | ------------- | ------- |
| Tax        | Receipt       | Emerald |
| Banking    | Landmark      | Blue    |
| Legal      | Scale         | Purple  |
| Medical    | Heart Pulse   | Rose    |
| Employment | Briefcase     | Amber   |
| Government | Building      | Slate   |
| Receipts   | Shopping Cart | Orange  |
| Other      | File Text     | Gray    |

## Vite Configuration

- **React Router Plugin** — SSR, file-based routing, type-safe route generation
- **Tailwind CSS Plugin** — Build-time CSS processing
- **Dev Proxy** — `/api` requests proxied to `http://localhost:8000`
- **Allowed Hosts** — localhost, ngrok tunnels for mobile testing

## State Management

- **React Router loaders/actions** — Server-side data fetching and mutations
- **useOutletContext** — Auth data passed through nested layouts
- **useState/useEffect** — Local component state
- **localStorage** — Search history persistence
- **sessionStorage** — Search result caching

No external state management library. React Router's built-in data patterns handle server state, and local React hooks handle UI state.
