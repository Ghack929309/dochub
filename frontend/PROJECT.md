# DocOrganizer

## Complete Product Description — All Features

---

## What It Is

DocOrganizer is an AI-powered personal document management SaaS. It ingests documents from multiple sources — direct uploads, camera scans, email attachments, and cloud storage — and automatically reads, understands, and organizes them using AI. Users never rename a file, create a folder, or manually tag a document. Instead, they get a searchable, structured, intelligent archive of every document in their life, accessible from any device.

The core promise: **ask for any document in plain English and get it back in seconds**, regardless of how or when it was added.

## Core Pillars

1. **Ingest** — Get documents in from anywhere, automatically
2. **Understand** — Extract meaning, not just text
3. **Organize** — Structure without manual effort
4. **Retrieve** — Find anything in plain language
5. **Act** — Insights, reminders, and exports built on top of structured data

---

## Feature Set

---

### 1. Document Ingestion

#### 1.1 Manual Upload

Users can upload files directly from their device. Supported formats: PDF, DOCX, JPG, PNG, TIFF, WEBP, any type of document. Maximum file size: 100MB per file. Multiple files can be selected and uploaded in a single session. Each uploaded file enters the processing queue immediately.

#### 1.2 Camera Scan (PWA / Mobile)

Users can scan physical documents using their device camera directly from the app without installing anything beyond the PWA. The scanner provides:

- A real-time document boundary detection overlay that highlights the document edges automatically
- Visual feedback when a clean document is detected (green corner markers + "hold still" prompt)
- Flash toggle for low-light environments
- Multi-page scanning — users scan one page at a time and accumulate them into a single document before submitting
- Post-capture review screen where individual pages can be removed or re-scanned before processing
- Automatic image processing with docling in the /backend

The scanned output is treated identically to an uploaded PDF once submitted.

#### 1.3 Gmail Integration

Users connect their Gmail account via OAuth 2.0. Once connected, DocOrganizer:

- Scans the inbox for emails with attachments matching any document.
- Extracts and ingests those attachments automatically
- Tags each ingested document with its Gmail source metadata (sender email, email date, subject line)
- Runs continuously in the background — new emails with attachments are processed within minutes of arrival
- Deduplicates: an attachment that was previously ingested is never processed twice, even if the email appears in multiple labels
- Respects minimal OAuth scopes: only `gmail.readonly` — DocOrganizer never reads email body content, only attachment files

#### 1.4 Outlook Integration

Same as Gmail but via Microsoft OAuth (Microsoft Graph API). Ingests attachments from the Outlook mailbox. Supports both personal Microsoft accounts and Microsoft 365 work accounts.

#### 1.5 Dropbox Integration

Users connect their Dropbox account. DocOrganizer monitors a designated folder (default: `/DocOrganizer/`) for new files and ingests them automatically. Users can change the watched folder path in settings. Existing files in the folder are ingested on first connection.

#### 1.6 OneDrive Integration

Same as Dropbox but via Microsoft Graph API. Monitors a designated OneDrive folder and ingests supported files continuously.

#### 1.7 Deduplication Engine

Every ingested document is fingerprinted using a SHA-256 hash of its raw bytes. Before processing, the pipeline checks this hash against previously processed documents for the same user. Exact duplicates are silently skipped. Near-duplicates (same content, different file names or sources) are flagged with a "possible duplicate" indicator in the UI. Users can review and merge or dismiss duplicates.

#### 1.8 Processing Queue

All ingestion sources feed into a shared background processing queue. Each document goes through extraction → classification → embedding in sequence. If any step fails, the job retries with exponential backoff up to 3 times before being marked as failed. Failed documents appear in the Notifications screen with a retry option. Users receive a notification when processing completes.

---

### 2. AI Document Understanding

#### 2.1 Text Extraction

All the document will be extracted by docling in the python backend

Extracted text is stored in full in PostgreSQL and powers both keyword search and the AI classification step.

#### 2.2 AI Classification (gpt-4o-mini)

Once text is extracted, 3/4 of the document content is sent to gpt-4o-mini with a structured classification prompt. The model returns a validated Pydantic schema (via `instructor`) containing:

**Generated title**: A human-readable, descriptive title following the format `Type – Detail – Year/Amount`. Examples:

- `T4 – Employment Income 2024 – $6,200`
- `Hydro-Québec Invoice – January 2024 – $134.50`
- `Lease Agreement – 4523 Rue Saint-Denis – March 2023`
- `RAMQ Health Insurance Card – Renewal Notice`

**Category** (one of): Tax, Banking, Legal, Medical, Employment, Government, Insurance, Real Estate, Education, Receipts, Invoices, Contracts, Other

**Document type**: The specific form or document type — T4, T1, RL-1, NOA, invoice, receipt, bank statement, pay stub, lease, medical report, insurance policy, etc.

**Summary**: One sentence describing what this document is and why it matters.

**Issuing organization**: The company, government body, or institution that created the document (e.g., "Revenu Québec", "TD Bank", "Hydro-Québec").

**Document date**: The explicit date stated within the document (e.g., issue date, tax year, statement period). Separate from the upload date.

**Extracted amounts**: All monetary values found in the document as a list of floats.

**Detected entities**: Key named entities — organization names, government agencies, account numbers, policy numbers, reference numbers.

**Confidence score**: The model's confidence in its classification (0–1). Low-confidence classifications are flagged visually in the UI for user review.

The classification prompt is tuned for Canadian and French-language documents. The model understands Québec-specific terminology, French government forms, and bilingual documents.

#### 2.3 Embedding Generation (text-embedding-3-small)

After classification, a 512-dimensional vector embedding is generated for each document using OpenAI's `text-embedding-3-small` model. The embedding is computed from a combination of the extracted text and the AI-generated metadata (title, category, document type, entities), giving the embedding richer semantic signal than raw text alone.

The 512-dimension size uses Matryoshka truncation from the model's native 1536 dimensions — no quality loss, 3x smaller index, 3x faster vector search queries.

Embeddings are stored in PostgreSQL via pgvector and indexed with an HNSW index for sub-100ms similarity queries.

---

### 3. Document Organization

#### 3.1 Automatic Categorization

Every document is placed into one of the predefined categories automatically. No user input required. Categories are:

| Category    | Examples                                        |
| ----------- | ----------------------------------------------- |
| Tax         | T4, T1, RL-1, NOA, tax receipts                 |
| Banking     | Bank statements, cheques, wire transfers        |
| Legal       | Contracts, court documents, notarized documents |
| Medical     | Prescriptions, lab results, RAMQ correspondence |
| Employment  | Pay stubs, offer letters, ROE                   |
| Government  | Passport, driver's license, SIN correspondence  |
| Insurance   | Policy documents, claim receipts                |
| Real Estate | Leases, mortgage statements, property tax       |
| Education   | Transcripts, diplomas, tuition receipts         |
| Receipts    | Store receipts, purchase confirmations          |
| Invoices    | Supplier invoices, service bills                |
| Contracts   | Service agreements, NDAs, freelance contracts   |
| Other       | Uncategorized or ambiguous documents            |

#### 3.2 User Correction & Feedback Loop

When the AI categorizes a document incorrectly, users can correct it in two taps from the Document Detail screen. The correction is saved and the document is recategorized. Corrections are logged anonymously to improve future prompt tuning. Users can also edit the AI-generated title if it is inaccurate.

#### 3.3 Document Date vs Upload Date

Every document tracks two separate dates: the date it was uploaded to DocOrganizer and the date explicitly stated within the document itself (e.g., the tax year on a T4, the issue date on an invoice). Both dates are stored, indexed, and available as independent filter dimensions. This allows queries like "show me all invoices from 2022" to return documents from 2022 even if they were uploaded in 2024.

---

### 4. Search & Retrieval

#### 4.1 Natural Language Search

The primary search interface accepts plain English (or French, or any language) queries. Users describe what they're looking for the way they would ask a colleague:

- _"Find my T4 from last year"_
- _"Show all invoices from Revenu Québec over $500"_
- _"Medical documents from 2023"_
- _"Find the lease for my apartment on Rue Saint-Denis"_
- _"What was my employment income in 2022?"_

The search engine interprets intent, not just keywords. A query for "tax forms over five thousand" finds documents with `extracted_amounts` containing values ≥ 5000 within the Tax category, even if the word "five thousand" doesn't appear verbatim in any document.

#### 4.2 Hybrid Search Engine

Behind every query, the search pipeline runs two searches simultaneously and merges results using Reciprocal Rank Fusion (RRF):

**Semantic search (pgvector HNSW)**: The query is embedded into a 512-dim vector and compared against all document embeddings using cosine similarity. Finds documents that are conceptually related to the query even when no exact keywords match. A query for "income proof" returns T4s, pay stubs, and employment letters.

**Full-text search (PostgreSQL tsvector)**: The query is run as a PostgreSQL `plainto_tsquery` against the full extracted text and AI-generated title. Finds exact keyword and phrase matches. Handles stemming (searching "invoiced" finds "invoice").

RRF combines the ranked results from both systems. A document that ranks well in both searches scores higher than one that only ranks well in one. This produces more robust results than either approach alone.

#### 4.3 Structured Filters

Structured filters narrow results before or after the semantic search. Available filters:

- **Category** — single or multi-select from the category list
- **Document date range** — from / to date pickers based on the date extracted from the document content
- **Upload date range** — from / to based on when the document was added to DocOrganizer
- **Source** — filter by Gmail, Dropbox, OneDrive, manual upload, or camera scan
- **Amount range** — minimum and/or maximum monetary value found in the document
- **Document type** — specific form type (T4, invoice, receipt, etc.)

Filters can be combined freely. The search UI dynamically generates suggested filter chips from the natural language query — if a user types "T4 from 2023 over $5,000", the filter chips "Tax", "2023", "> $5,000" automatically appear pre-filled above the results.

#### 4.4 Instant Result Preview

Each search result shows a context snippet — a short excerpt from the document with the matching terms highlighted, plus the matched metadata fields (category, date, amounts) displayed as chips. Users can see why a document matched without opening it.

---

### 5. Dashboard & Home Screen

#### 5.1 Quick Stats

The home screen shows at a glance:

- Total documents in the library
- Number of active categories
- Number of connected sources
- Documents added this week

#### 5.2 Recently Added

A list of the 4 most recently processed documents with their AI-generated title, category, source, and upload date. Tapping navigates directly to the document detail.

#### 5.3 Category Grid

A visual grid of all categories with document counts. Tapping a category opens a pre-filtered document library showing only documents in that category.

#### 5.4 Connected Sources Status

A summary of all configured integrations with their sync status (connected, syncing, error) and the time of last successful sync.

---

### 6. Document Library

#### 6.1 List and Grid Views

The full document library supports two display modes — a compact list view (high information density, ideal for scanning many documents) and a card grid view (visual previews, ideal for photo-heavy documents). The preference is persisted per user.

#### 6.2 Sorting

Documents can be sorted by: date added (newest/oldest), document date (newest/oldest), category (alphabetical), file name (alphabetical).

#### 6.3 Filtering

The same structured filter system from search is available as a filter panel in the library — filter by category, date range, source, and amount range without entering a search query.

#### 6.4 Bulk Actions

Users can select multiple documents and apply bulk actions: move to a different category, delete, or download as a zip archive.

---

### 7. Document Detail

#### 7.1 Document Preview

In-app preview of the document — rendered PDF pages (scrollable horizontally for multi-page) or image display. A full-screen preview mode is available. No download required to view content.

#### 7.2 AI Metadata Panel

All AI-extracted fields displayed in a structured panel below the preview:

- Title (editable)
- Category (editable with correction flow)
- Document type
- Issuing organization
- Document date
- Extracted amounts (as formatted currency)
- Detected entities (as interactive chips)
- Summary
- Confidence score (shown as a visual indicator — low confidence prompts the user to review)
- Extraction method (OCR vs digital — shown as a small badge so users understand if the text quality may be limited)

#### 7.3 File Information

Below the AI panel: original filename, file size, file type, upload date, source (with icon), processing date.

#### 7.4 Actions

From the document detail: Download original file, Share (generates a temporary signed URL), Move to category, Rename (AI-generated title), Reprocess (re-run the full AI pipeline — useful after OCR improvements or prompt updates), Delete (with confirmation).

---

### 8. Notifications & Activity

#### 8.1 Processing Notifications

When a document finishes processing, the user receives an in-app notification with the AI-generated title and category. If processing fails after all retries, a failure notification appears with a "Retry" action.

#### 8.2 Sync Notifications

When a connected source (Gmail, Dropbox, etc.) syncs and imports new documents, a grouped notification shows how many new documents were found and processed.

#### 8.3 Live Processing Status

Documents currently being processed appear as special status cards in the notifications screen with a live progress indicator showing which step is in progress (extracting, classifying, embedding).

#### 8.4 Server-Sent Events (SSE)

Real-time updates are delivered to the active browser session via SSE. When the background pipeline completes a document, the SSE pushes an event that triggers the UI to refresh without requiring a manual page reload. Works across all tabs the user has open.

---

### 9. Connected Sources Management

#### 9.1 OAuth Connection Flow

Each integration uses a standard OAuth 2.0 authorization code flow. The user taps "Connect" in settings, is redirected to the provider's consent screen in an in-app browser (or redirect), grants the minimum required permissions, and is returned to DocOrganizer. Tokens are stored encrypted in PostgreSQL. Refresh tokens are used to maintain access without re-authorization.

#### 9.2 Per-Integration Settings

For each connected integration users can configure:

- **Gmail / Outlook**: Filter to specific labels or folders; option to only process attachments from certain senders
- **Dropbox / OneDrive**: Choose which folder to watch; option to process the entire account or a specific path
- **Sync frequency**: Real-time (webhook where supported), hourly, or daily for polling-based sources

#### 9.3 Sync History

Each integration shows its sync history — last sync time, number of documents imported in each sync run, and any errors encountered.

#### 9.4 Disconnection

Users can disconnect any integration at any time. Disconnecting removes the stored OAuth tokens. Previously imported documents remain in the library.

---

### 10. User Account & Settings

#### 10.1 Authentication

Email and password registration with email verification. Social login via Google and Microsoft OAuth. Password reset via email link. All sessions use secure HTTP-only cookies. Session tokens expire after 30 days of inactivity.

#### 10.2 Multi-User Single Account

A single DocOrganizer account supports multiple members (e.g., a household). The account owner can invite additional members by email. Each member has their own login but shares the same document library, categories, and integrations. Role-based access: Owner (full access including billing and member management), Member (full document access, cannot manage billing or other members), Viewer (read-only access to the library and search).

#### 10.3 Profile Settings

Display name, email address, profile photo (used as avatar in the app header), password change, connected social login providers.

#### 10.4 Notification Preferences

Toggle notifications for: document processing completed, sync completed, processing errors, weekly digest (summary of documents added that week).

#### 10.5 Appearance

Light mode, dark mode, or system default. The setting is persisted per device.

#### 10.6 Storage Usage

A visual indicator showing how much of the user's allocated storage is used (total file size of all stored documents). Storage quota varies by plan tier.

#### 10.7 AI Settings

- **Reprocess All Documents**: Triggers a bulk re-run of the classification pipeline on all documents. Useful after prompt improvements or model upgrades.
- **AI Language**: Primary language preference for classification — English or French. Affects the prompt used for classification.

#### 10.8 Data Export

Users can export their entire library: a zip file containing all original files plus a `metadata.json` file with all AI-extracted fields for every document. Export is generated asynchronously and delivered as a download link via notification.

#### 10.9 Account Deletion

Permanently deletes the account, all documents, and all stored OAuth tokens. Requires typing the account email to confirm. Data is purged from storage and database within 24 hours.

---

### 11. PWA & Mobile Experience

#### 11.1 Installable PWA

DocOrganizer is a fully installable Progressive Web App. On mobile, a custom "Add to Home Screen" prompt appears after the third session. Once installed, the app runs in standalone mode (no browser chrome), has its own home screen icon, and launches directly to the app.

#### 11.2 Offline Support

A service worker caches the app shell and the most recently viewed documents list. When the device goes offline, users see an offline banner but can still browse their cached document list. Uploads queued while offline are held by the service worker and submitted automatically when connectivity is restored (background sync).

#### 11.3 Push Notifications

Installed PWA users receive push notifications for document processing completion and sync events, even when the app is not open.

#### 11.4 Responsive Design

The same application serves all screen sizes. Mobile uses a bottom tab bar navigation. Tablet and desktop switch to a sidebar navigation layout. The document library switches from a 1-column list on mobile to a 3-column grid on desktop. The document detail view uses a side-by-side layout on desktop (preview left, metadata right).

---

### 12. Security & Privacy

#### 12.1 Encrypted Storage

All documents stored in Tigris object storage are encrypted at rest (AES-256, managed by Tigris). Files are stored with private ACLs — direct access requires a signed URL with an expiry time. Signed URLs for download and preview expire after 15 minutes.

#### 12.2 Encrypted OAuth Tokens

OAuth access and refresh tokens for connected integrations are encrypted with AES-256-GCM before being stored in PostgreSQL. The encryption key is stored separately as an environment secret.

#### 12.3 Minimal OAuth Scopes

Each integration requests the minimum scope required:

- Gmail: `gmail.readonly` — read attachments only
- Microsoft: `Mail.Read`, `Files.Read`, `offline_access` — no write access
- Dropbox: `files.metadata.read`, `files.content.read` — no write access

#### 12.4 Tenant Isolation

All database queries are scoped to the authenticated user's account ID. It is architecturally impossible for one account to access another account's documents.

#### 12.5 Audit Log

Every significant action is logged: document upload, document deletion, integration connected, integration disconnected, data export requested, account deletion requested. Logs are retained for 90 days and visible to the account owner in settings.

---

## MVP Scope vs Future Phases

### MVP (Launch)

- Manual upload and camera scan
- Gmail integration
- AI classification, metadata extraction, embedding
- Hybrid search (semantic + keyword + filters)
- Document detail with AI metadata panel
- User correction / feedback on categorization
- Basic account management (email + password, Google OAuth)
- Multi-user single account (owner + member roles)
- Real-time processing status via SSE
- PWA with offline support
- Dark mode / light mode

### Phase 2

- Outlook integration
- Dropbox integration
- OneDrive integration
- Viewer role
- Push notifications
- Data export
- Bulk actions
- Audit log

### Phase 3

- Auto expense tracking (aggregate receipts + invoices by vendor, month, category)
- Financial insights dashboard (income totals, expense breakdown by year)
- Tax preparation export (structured CSV/PDF of tax-relevant documents by year)
- Smart reminders (contract expiry alerts, document renewal notices)
- AI document summary (full-page summary generated on demand)
- Business profile mode (separate from personal, different categories)
- Google Drive integration
- Sharing (share a single document with a non-member via a secure link)
