# Graph Report - .  (2026-04-23)

## Corpus Check
- 110 files · ~147,422 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 620 nodes · 1034 edges · 75 communities detected
- Extraction: 66% EXTRACTED · 34% INFERRED · 0% AMBIGUOUS · INFERRED: 349 edges (avg confidence: 0.66)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Search and Embedding Engine|Search and Embedding Engine]]
- [[_COMMUNITY_AI Pipeline Services|AI Pipeline Services]]
- [[_COMMUNITY_API Routers and Core Services|API Routers and Core Services]]
- [[_COMMUNITY_Document Extraction and Storage|Document Extraction and Storage]]
- [[_COMMUNITY_Document Scanner Frontend|Document Scanner Frontend]]
- [[_COMMUNITY_Auth Guards and Route Layouts|Auth Guards and Route Layouts]]
- [[_COMMUNITY_App Lifecycle and Task Queue|App Lifecycle and Task Queue]]
- [[_COMMUNITY_API Client Functions|API Client Functions]]
- [[_COMMUNITY_Document Filters and Views|Document Filters and Views]]
- [[_COMMUNITY_Upload Models and Service|Upload Models and Service]]
- [[_COMMUNITY_JWT Auth and Supabase|JWT Auth and Supabase]]
- [[_COMMUNITY_Test Suite and Frontend Loaders|Test Suite and Frontend Loaders]]
- [[_COMMUNITY_Search Confidence UI|Search Confidence UI]]
- [[_COMMUNITY_Search Test Fixtures|Search Test Fixtures]]
- [[_COMMUNITY_Cross-Encoder Reranking|Cross-Encoder Reranking]]
- [[_COMMUNITY_Upload Client Logic|Upload Client Logic]]
- [[_COMMUNITY_Query Expansion Service|Query Expansion Service]]
- [[_COMMUNITY_SQL Migration Scripts|SQL Migration Scripts]]
- [[_COMMUNITY_App Root Layout|App Root Layout]]
- [[_COMMUNITY_Cloud Storage Connectors|Cloud Storage Connectors]]
- [[_COMMUNITY_Document Card Component|Document Card Component]]
- [[_COMMUNITY_Usage and Settings View|Usage and Settings View]]
- [[_COMMUNITY_Upload Sheet Component|Upload Sheet Component]]
- [[_COMMUNITY_Prisma DB Client|Prisma DB Client]]
- [[_COMMUNITY_Prisma Class Helpers|Prisma Class Helpers]]
- [[_COMMUNITY_Jscanify Type Definitions|Jscanify Type Definitions]]
- [[_COMMUNITY_Env Config Validation|Env Config Validation]]
- [[_COMMUNITY_Back Button Component|Back Button Component]]
- [[_COMMUNITY_Bottom Sheet Component|Bottom Sheet Component]]
- [[_COMMUNITY_Icon Component|Icon Component]]
- [[_COMMUNITY_Category Card Component|Category Card Component]]
- [[_COMMUNITY_Tab Bar Component|Tab Bar Component]]
- [[_COMMUNITY_Document Scan Route|Document Scan Route]]
- [[_COMMUNITY_Platform Layout|Platform Layout]]
- [[_COMMUNITY_Health Check Endpoint|Health Check Endpoint]]
- [[_COMMUNITY_Camera Scanner Runtime|Camera Scanner Runtime]]
- [[_COMMUNITY_React Router Config|React Router Config]]
- [[_COMMUNITY_Prisma Config|Prisma Config]]
- [[_COMMUNITY_Vite Config|Vite Config]]
- [[_COMMUNITY_Route Definitions|Route Definitions]]
- [[_COMMUNITY_Upload Type Definitions|Upload Type Definitions]]
- [[_COMMUNITY_Auth Schemas|Auth Schemas]]
- [[_COMMUNITY_Filter Sheet Component|Filter Sheet Component]]
- [[_COMMUNITY_FAB Component|FAB Component]]
- [[_COMMUNITY_Scan FAB Component|Scan FAB Component]]
- [[_COMMUNITY_Mock Data|Mock Data]]
- [[_COMMUNITY_Prisma Browser Client|Prisma Browser Client]]
- [[_COMMUNITY_Prisma Client Init|Prisma Client Init]]
- [[_COMMUNITY_Prisma Models|Prisma Models]]
- [[_COMMUNITY_Prisma Input Types|Prisma Input Types]]
- [[_COMMUNITY_Prisma Enums|Prisma Enums]]
- [[_COMMUNITY_Prisma Namespace|Prisma Namespace]]
- [[_COMMUNITY_Prisma Browser Namespace|Prisma Browser Namespace]]
- [[_COMMUNITY_Search Analytics Model|Search Analytics Model]]
- [[_COMMUNITY_Workspace Model|Workspace Model]]
- [[_COMMUNITY_WorkspaceMember Model|WorkspaceMember Model]]
- [[_COMMUNITY_DocumentChunk Model|DocumentChunk Model]]
- [[_COMMUNITY_Document Model|Document Model]]
- [[_COMMUNITY_SyncHistory Model|SyncHistory Model]]
- [[_COMMUNITY_AuditLog Model|AuditLog Model]]
- [[_COMMUNITY_UserUsage Model|UserUsage Model]]
- [[_COMMUNITY_Notification Model|Notification Model]]
- [[_COMMUNITY_ConnectedSource Model|ConnectedSource Model]]
- [[_COMMUNITY_IngestionJob Model|IngestionJob Model]]
- [[_COMMUNITY_Service Worker|Service Worker]]
- [[_COMMUNITY_Test Fixtures Config|Test Fixtures Config]]
- [[_COMMUNITY_Supabase Key Resolution|Supabase Key Resolution]]
- [[_COMMUNITY_Backend Init Module|Backend Init Module]]
- [[_COMMUNITY_Router Init Module|Router Init Module]]
- [[_COMMUNITY_Services Init Module|Services Init Module]]
- [[_COMMUNITY_Tasks Init Module|Tasks Init Module]]
- [[_COMMUNITY_Tests Init Module|Tests Init Module]]
- [[_COMMUNITY_Embedding Query Strategy|Embedding Query Strategy]]
- [[_COMMUNITY_Keyword Query Enrichment|Keyword Query Enrichment]]
- [[_COMMUNITY_DocumentCard Design Spec|DocumentCard Design Spec]]

## God Nodes (most connected - your core abstractions)
1. `EmbeddingService` - 36 edges
2. `StorageService` - 36 edges
3. `QueryUnderstandingService` - 25 edges
4. `RerankerService` - 24 edges
5. `SearchResultItem` - 23 edges
6. `SearchService` - 23 edges
7. `get_settings()` - 22 edges
8. `DocumentService` - 20 edges
9. `JobService` - 19 edges
10. `process_document()` - 17 edges

## Surprising Connections (you probably didn't know these)
- `Claude.pdf (Frontend Documentation PDF)` --references--> `DocSavvy / DocHub — AI Document Management Platform`  [AMBIGUOUS]
  frontend/Claude.pdf → README.md
- `Caddy (Reverse Proxy + TLS Terminator)` --semantically_similar_to--> `Coolify (Self-Hosted Deployment Platform)`  [INFERRED] [semantically similar]
  DEPLOY.md → DEPLOY_HETZNER_COOLIFY.md
- `Better Auth (Planned Supabase Auth Replacement)` --semantically_similar_to--> `supabase.server.ts (Server-Side Cookie Auth Client)`  [INFERRED] [semantically similar]
  DEPLOY.md → frontend/README.md
- `CRUD operations for the documents table.` --uses--> `DocumentRecord`  [INFERRED]
  backend/services/document_service.py → backend/models.py
- `Update document status (used internally by ingestion pipeline).` --uses--> `DocumentRecord`  [INFERRED]
  backend/services/document_service.py → backend/models.py

## Hyperedges (group relationships)
- **Document Ingestion Pipeline: Extract → Classify → Embed → Index** — project_ingestion_pipeline, backend_readme_extraction_service, project_ai_classification, project_embedding_generation, search_analysis_hybrid_search [EXTRACTED 0.95]
- **Hybrid Search Pipeline: Vector + Keyword → RRF → Cross-Encoder → Confidence** — search_analysis_vector_search, search_analysis_keyword_search, search_analysis_rrf_merge, search_analysis_cross_encoder, search_analysis_confidence_scoring [EXTRACTED 0.98]
- **Auth Stack Migration: Supabase Auth → Better Auth (Hetzner Target)** — readme_supabase, frontend_readme_supabase_server, frontend_readme_auth_guard, deploy_better_auth [EXTRACTED 0.88]

## Communities

### Community 0 - "Search and Embedding Engine"
Cohesion: 0.06
Nodes (57): EmbeddingResult, EmbeddingService, Pre-warm the async OpenAI connection (TLS handshake + HTTP/2).          Call onc, Generate embeddings via OpenAI text-embedding-3-large.      Exposes both synchro, Truncate text to fit within OpenAI's embedding token limit.          Fast path:, Embed a batch of texts. Returns vectors + token usage., Embed a single text string (sync)., Embed a single text using the async OpenAI client.          Avoids ``run_in_exec (+49 more)

### Community 1 - "AI Pipeline Services"
Cohesion: 0.04
Nodes (72): ClassificationService (classification_service.py — GPT-4o-mini), DocumentService (document_service.py — CRUD via Supabase), EmbeddingService (embedding_service.py — OpenAI Async), ExtractionService (extraction_service.py — Docling + Vision), Ingest Task (tasks/ingest.py — Full Pipeline ARQ Job), JobService (job_service.py — Job Lifecycle), QueryExpansionService (query_expansion_service.py — Multilingual), RerankingService (reranking_service.py — Cross-Encoder) (+64 more)

### Community 2 - "API Routers and Core Services"
Cohesion: 0.07
Nodes (38): ClassificationResult, ClassificationService, Classify documents using GPT-4o., Classify a document from its extracted text. Truncates to ~500 words., DocumentService, CRUD operations for the documents table., Update document status (used internally by ingestion pipeline)., bulk_delete_documents() (+30 more)

### Community 3 - "Document Extraction and Storage"
Cohesion: 0.09
Nodes (28): get_document_url(), ExtractionResult, ExtractionService, _get_chunker(), _get_converter(), _quiet_stderr(), QuietHuggingFaceTokenizer, Capture stderr at the fd level, filter out known image-library noise. (+20 more)

### Community 4 - "Document Scanner Frontend"
Cohesion: 0.09
Nodes (23): angleBetween(), captureFrame(), detachOpenCvThen(), detectCorners(), drawEdgeOverlay(), ensureOpenCvScript(), ensureScannerRuntime(), getFrameCanvas() (+15 more)

### Community 5 - "Auth Guards and Route Layouts"
Cohesion: 0.06
Nodes (10): loader(), loader(), loader(), poll(), loader(), action(), loader(), action() (+2 more)

### Community 6 - "App Lifecycle and Task Queue"
Cohesion: 0.11
Nodes (27): lifespan(), Exception, archive_job(), close_queue_pool(), delete_job(), _get_pool(), init_queue_pool(), QueueMessage (+19 more)

### Community 7 - "API Client Functions"
Cohesion: 0.11
Nodes (17): authHeaders(), deleteDocument(), deleteDocuments(), fetchDocument(), fetchDocuments(), fetchDocumentUrl(), fetchJobHistory(), fetchJobStatus() (+9 more)

### Community 8 - "Document Filters and Views"
Cohesion: 0.1
Nodes (12): loader(), formatDateTime(), expandFileTypes(), formatDate(), getCreatedAtFilter(), loader(), buildPreservedDocumentSearchParams(), getDefaultDocumentFilters() (+4 more)

### Community 9 - "Upload Models and Service"
Cohesion: 0.16
Nodes (18): BaseModel, ConfirmUploadRequest, DocumentRecord, DuplicateCheckRequest, DuplicateCheckResponse, DuplicateMatch, PresignRequest, PresignResponse (+10 more)

### Community 10 - "JWT Auth and Supabase"
Cohesion: 0.1
Nodes (14): get_current_user(), _get_jwks_client(), get_me(), get_supabase_client(), JWKS client that fetches public keys from Supabase's discovery endpoint.      Py, UserInfo, BaseSettings, get_settings() (+6 more)

### Community 11 - "Test Suite and Frontend Loaders"
Cohesion: 0.1
Nodes (14): create_app(), loader(), client(), _mock_user(), test_auth_me_returns_401_with_invalid_token(), test_auth_me_returns_401_with_malformed_header(), test_auth_me_returns_401_without_token(), test_auth_me_returns_user_with_valid_token() (+6 more)

### Community 12 - "Search Confidence UI"
Cohesion: 0.28
Nodes (4): clampConfidence(), getConfidenceMeta(), getCat(), SearchResultCard()

### Community 13 - "Search Test Fixtures"
Cohesion: 0.25
Nodes (2): _result_row(), test_apply_confidence_scores_is_monotonic_and_normalized()

### Community 14 - "Cross-Encoder Reranking"
Cohesion: 0.28
Nodes (6): _get_model(), _preview_text(), Lazy-init singleton CrossEncoder (loads ~100MB model on first call)., Pre-load the cross-encoder model so the first search is fast.      Call this exp, Re-rank results by cross-encoder score.          Args:             query: The us, warmup_reranker()

### Community 15 - "Upload Client Logic"
Cohesion: 0.43
Nodes (4): authHeaders(), checkDuplicates(), confirmUpload(), requestPresignedUrl()

### Community 16 - "Query Expansion Service"
Cohesion: 0.29
Nodes (3): QueryUnderstandingResult, Query Understanding Service — multilingual, domain-aware query rewriting.  Trans, Result of query understanding — provides separate queries for keyword and vector

### Community 17 - "SQL Migration Scripts"
Cohesion: 0.47
Nodes (5): main(), process_insert(), Tokenize a SQL values string into individual tokens, respecting:     - single-qu, Given the full INSERT statement text, remove GENERATED_COLUMNS from     the colu, tokenize_values()

### Community 18 - "App Root Layout"
Cohesion: 0.4
Nodes (0): 

### Community 19 - "Cloud Storage Connectors"
Cohesion: 0.4
Nodes (5): ConnectedSource Model (OAuth Cloud Connectors), Dropbox Integration (Watched Folder Sync), Gmail Integration (OAuth 2.0 gmail.readonly), OneDrive Integration (Microsoft Graph API), Outlook Integration (Microsoft Graph API)

### Community 20 - "Document Card Component"
Cohesion: 0.67
Nodes (2): DocumentCard(), getCategoryStyle()

### Community 21 - "Usage and Settings View"
Cohesion: 0.5
Nodes (0): 

### Community 22 - "Upload Sheet Component"
Cohesion: 0.67
Nodes (0): 

### Community 23 - "Prisma DB Client"
Cohesion: 1.0
Nodes (2): createPrismaClient(), getPool()

### Community 24 - "Prisma Class Helpers"
Cohesion: 0.67
Nodes (0): 

### Community 25 - "Jscanify Type Definitions"
Cohesion: 1.0
Nodes (1): Jscanify

### Community 26 - "Env Config Validation"
Cohesion: 1.0
Nodes (0): 

### Community 27 - "Back Button Component"
Cohesion: 1.0
Nodes (0): 

### Community 28 - "Bottom Sheet Component"
Cohesion: 1.0
Nodes (0): 

### Community 29 - "Icon Component"
Cohesion: 1.0
Nodes (0): 

### Community 30 - "Category Card Component"
Cohesion: 1.0
Nodes (0): 

### Community 31 - "Tab Bar Component"
Cohesion: 1.0
Nodes (0): 

### Community 32 - "Document Scan Route"
Cohesion: 1.0
Nodes (0): 

### Community 33 - "Platform Layout"
Cohesion: 1.0
Nodes (0): 

### Community 34 - "Health Check Endpoint"
Cohesion: 1.0
Nodes (0): 

### Community 35 - "Camera Scanner Runtime"
Cohesion: 1.0
Nodes (2): jscanify + OpenCV.js + jsPDF (Camera Scanner Runtime), Camera Scan Feature (PWA, Edge Detection, Multi-Page PDF)

### Community 36 - "React Router Config"
Cohesion: 1.0
Nodes (0): 

### Community 37 - "Prisma Config"
Cohesion: 1.0
Nodes (0): 

### Community 38 - "Vite Config"
Cohesion: 1.0
Nodes (0): 

### Community 39 - "Route Definitions"
Cohesion: 1.0
Nodes (0): 

### Community 40 - "Upload Type Definitions"
Cohesion: 1.0
Nodes (0): 

### Community 41 - "Auth Schemas"
Cohesion: 1.0
Nodes (0): 

### Community 42 - "Filter Sheet Component"
Cohesion: 1.0
Nodes (0): 

### Community 43 - "FAB Component"
Cohesion: 1.0
Nodes (0): 

### Community 44 - "Scan FAB Component"
Cohesion: 1.0
Nodes (0): 

### Community 45 - "Mock Data"
Cohesion: 1.0
Nodes (0): 

### Community 46 - "Prisma Browser Client"
Cohesion: 1.0
Nodes (0): 

### Community 47 - "Prisma Client Init"
Cohesion: 1.0
Nodes (0): 

### Community 48 - "Prisma Models"
Cohesion: 1.0
Nodes (0): 

### Community 49 - "Prisma Input Types"
Cohesion: 1.0
Nodes (0): 

### Community 50 - "Prisma Enums"
Cohesion: 1.0
Nodes (0): 

### Community 51 - "Prisma Namespace"
Cohesion: 1.0
Nodes (0): 

### Community 52 - "Prisma Browser Namespace"
Cohesion: 1.0
Nodes (0): 

### Community 53 - "Search Analytics Model"
Cohesion: 1.0
Nodes (0): 

### Community 54 - "Workspace Model"
Cohesion: 1.0
Nodes (0): 

### Community 55 - "WorkspaceMember Model"
Cohesion: 1.0
Nodes (0): 

### Community 56 - "DocumentChunk Model"
Cohesion: 1.0
Nodes (0): 

### Community 57 - "Document Model"
Cohesion: 1.0
Nodes (0): 

### Community 58 - "SyncHistory Model"
Cohesion: 1.0
Nodes (0): 

### Community 59 - "AuditLog Model"
Cohesion: 1.0
Nodes (0): 

### Community 60 - "UserUsage Model"
Cohesion: 1.0
Nodes (0): 

### Community 61 - "Notification Model"
Cohesion: 1.0
Nodes (0): 

### Community 62 - "ConnectedSource Model"
Cohesion: 1.0
Nodes (0): 

### Community 63 - "IngestionJob Model"
Cohesion: 1.0
Nodes (0): 

### Community 64 - "Service Worker"
Cohesion: 1.0
Nodes (0): 

### Community 65 - "Test Fixtures Config"
Cohesion: 1.0
Nodes (0): 

### Community 66 - "Supabase Key Resolution"
Cohesion: 1.0
Nodes (1): Resolve the best available Supabase key.          Prefers service_role key (bypa

### Community 67 - "Backend Init Module"
Cohesion: 1.0
Nodes (0): 

### Community 68 - "Router Init Module"
Cohesion: 1.0
Nodes (0): 

### Community 69 - "Services Init Module"
Cohesion: 1.0
Nodes (0): 

### Community 70 - "Tasks Init Module"
Cohesion: 1.0
Nodes (0): 

### Community 71 - "Tests Init Module"
Cohesion: 1.0
Nodes (0): 

### Community 72 - "Embedding Query Strategy"
Cohesion: 1.0
Nodes (1): Query for embedding — use the English translation for consistency.

### Community 73 - "Keyword Query Enrichment"
Cohesion: 1.0
Nodes (1): Query for keyword/fuzzy search — enriched terms.

### Community 74 - "DocumentCard Design Spec"
Cohesion: 1.0
Nodes (1): DocumentCard Component (List Item with Status)

## Ambiguous Edges - Review These
- `DocSavvy / DocHub — AI Document Management Platform` → `Claude.pdf (Frontend Documentation PDF)`  [AMBIGUOUS]
  frontend/Claude.pdf · relation: references

## Knowledge Gaps
- **73 isolated node(s):** `Jscanify`, `PGMQ queue helpers — thin async wrapper around pgmq SQL functions via psycopg.`, `Raised when the PGMQ connection pool is not initialised or unavailable.`, `Create the shared async connection pool used for queue operations.`, `Gracefully close the queue pool.` (+68 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Jscanify Type Definitions`** (2 nodes): `jscanify-client.d.ts`, `Jscanify`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Env Config Validation`** (2 nodes): `required()`, `env.server.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Back Button Component`** (2 nodes): `BackButton()`, `backButton.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Bottom Sheet Component`** (2 nodes): `handler()`, `BottomSheet.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Icon Component`** (2 nodes): `Icon.tsx`, `Icon()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Category Card Component`** (2 nodes): `CategoryCard()`, `CategoryCard.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Tab Bar Component`** (2 nodes): `TabBar.tsx`, `TabBar()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Document Scan Route`** (2 nodes): `scan.tsx`, `meta()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Platform Layout`** (2 nodes): `platform-layout.tsx`, `PlatformLayout()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Health Check Endpoint`** (2 nodes): `health.py`, `health_check()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Camera Scanner Runtime`** (2 nodes): `jscanify + OpenCV.js + jsPDF (Camera Scanner Runtime)`, `Camera Scan Feature (PWA, Edge Detection, Multi-Page PDF)`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `React Router Config`** (1 nodes): `react-router.config.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Prisma Config`** (1 nodes): `prisma.config.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Vite Config`** (1 nodes): `vite.config.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Route Definitions`** (1 nodes): `routes.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Upload Type Definitions`** (1 nodes): `upload.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Auth Schemas`** (1 nodes): `auth.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Filter Sheet Component`** (1 nodes): `FilterSheet.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `FAB Component`** (1 nodes): `FAB.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Scan FAB Component`** (1 nodes): `ScanFAB.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Mock Data`** (1 nodes): `mock.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Prisma Browser Client`** (1 nodes): `browser.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Prisma Client Init`** (1 nodes): `client.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Prisma Models`** (1 nodes): `models.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Prisma Input Types`** (1 nodes): `commonInputTypes.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Prisma Enums`** (1 nodes): `enums.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Prisma Namespace`** (1 nodes): `prismaNamespace.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Prisma Browser Namespace`** (1 nodes): `prismaNamespaceBrowser.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Search Analytics Model`** (1 nodes): `SearchAnalytics.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Workspace Model`** (1 nodes): `Workspace.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `WorkspaceMember Model`** (1 nodes): `WorkspaceMember.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `DocumentChunk Model`** (1 nodes): `DocumentChunk.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Document Model`** (1 nodes): `Document.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `SyncHistory Model`** (1 nodes): `SyncHistory.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `AuditLog Model`** (1 nodes): `AuditLog.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `UserUsage Model`** (1 nodes): `UserUsage.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Notification Model`** (1 nodes): `Notification.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `ConnectedSource Model`** (1 nodes): `ConnectedSource.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `IngestionJob Model`** (1 nodes): `IngestionJob.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Service Worker`** (1 nodes): `sw.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Test Fixtures Config`** (1 nodes): `conftest.py`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Supabase Key Resolution`** (1 nodes): `Resolve the best available Supabase key.          Prefers service_role key (bypa`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Backend Init Module`** (1 nodes): `__init__.py`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Router Init Module`** (1 nodes): `__init__.py`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Services Init Module`** (1 nodes): `__init__.py`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Tasks Init Module`** (1 nodes): `__init__.py`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Tests Init Module`** (1 nodes): `__init__.py`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Embedding Query Strategy`** (1 nodes): `Query for embedding — use the English translation for consistency.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Keyword Query Enrichment`** (1 nodes): `Query for keyword/fuzzy search — enriched terms.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `DocumentCard Design Spec`** (1 nodes): `DocumentCard Component (List Item with Status)`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `DocSavvy / DocHub — AI Document Management Platform` and `Claude.pdf (Frontend Documentation PDF)`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._
- **Why does `parsePreservedDocumentFilters()` connect `Document Filters and Views` to `Test Suite and Frontend Loaders`?**
  _High betweenness centrality (0.100) - this node is a cross-community bridge._
- **Why does `detectCorners()` connect `Document Scanner Frontend` to `API Routers and Core Services`, `Test Suite and Frontend Loaders`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Why does `loader()` connect `Document Filters and Views` to `Auth Guards and Route Layouts`, `API Client Functions`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **Are the 28 inferred relationships involving `EmbeddingService` (e.g. with `Stream search results as Server-Sent Events (SSE).      Proxies (Vite dev proxy,` and `Ingestion pipeline task — runs inside the PGMQ worker.  Flow: download → extract`) actually correct?**
  _`EmbeddingService` has 28 INFERRED edges - model-reasoned connections that need verification._
- **Are the 26 inferred relationships involving `StorageService` (e.g. with `UpdateDocumentRequest` and `BulkDeleteRequest`) actually correct?**
  _`StorageService` has 26 INFERRED edges - model-reasoned connections that need verification._
- **Are the 21 inferred relationships involving `QueryUnderstandingService` (e.g. with `Stream search results as Server-Sent Events (SSE).      Proxies (Vite dev proxy,` and `_EmbeddingCache`) actually correct?**
  _`QueryUnderstandingService` has 21 INFERRED edges - model-reasoned connections that need verification._