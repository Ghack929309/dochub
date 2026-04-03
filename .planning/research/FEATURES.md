# Feature Landscape: AI Document Management SaaS

**Domain:** AI-powered personal/team document management
**Researched:** 2026-04-03
**Sources:** Adobe Acrobat Studio, Dropbox, Google Drive/Workspace, Notion, Dokkio, Mayan EDMS, DocuSign Rooms, Paperless-ngx community

---

## ## Ingest

### Multi-format file upload (drag-and-drop, file picker) [TABLE STAKES]

Users have been trained by Dropbox/Drive. Any friction here kills conversion.
**Complexity:** Low

### Camera scan / mobile document capture [TABLE STAKES]

Expected on every modern doc product. iOS/Android users scan receipts, IDs, contracts directly. PWA MediaDevices API makes this feasible in browser.
**Complexity:** Medium

### Cloud storage sync (Google Drive, Dropbox, OneDrive) [TABLE STAKES]

Dokkio's entire value prop is this. Google Drive and Dropbox both pull in content from connected sources. Users have existing document homes — the product must go fetch.
**Complexity:** Medium–High (OAuth flows + webhook polling per provider)

### Email attachment ingestion (Gmail, Outlook) [DIFFERENTIATOR]

Paperless-ngx has an email rule engine; Dokkio auto-tags email attachments. Most competitors don't connect to email natively. This surfaces documents users didn't know needed managing (invoices, tickets, confirmations).
**Complexity:** High (OAuth + IMAP/Gmail API + deduplication logic)

### Batch upload with progress tracking [TABLE STAKES]

Multi-file drag-and-drop is expected. No visible progress = apparent hang. Users uploading 200 scanned docs will abandon without feedback.
**Complexity:** Low–Medium

### Duplicate detection on ingest [DIFFERENTIATOR]

Paperless-ngx does content-hash dedup. Mayan EDMS supports document checksums. Without this, cloud sync + direct upload create duplicates silently.
**Complexity:** Medium (perceptual hash + content hash)

### URL / web clip ingestion [ANTI-FEATURE for v1]

Dokkio has a full browser sidebar for web clipping. This is a feature direction that turns the product into a bookmarking tool — detracts from the "document archive" identity and significantly broadens scope.
**Complexity:** High; avoid

### Webhook / API ingest endpoint [DIFFERENTIATOR]

Power users and small businesses want to pipe documents from Zapier / n8n / custom code. A POST-to-ingest endpoint unlocks this with minimal UI work.
**Complexity:** Low–Medium (auth + async queue trigger)

---

## ## Understanding

### Auto-classification by document type [TABLE STAKES]

Dokkio, Paperless-ngx, and Adobe Acrobat all classify documents automatically (invoice, contract, receipt, resume, medical, etc.). In 2026 this is baseline for any "AI" document product. GPT-4o vision handles scanned images and structured PDFs natively.
**Complexity:** Medium (prompt engineering + taxonomy definition)

### Structured data extraction (amounts, dates, parties, IDs) [TABLE STAKES]

Mayan EDMS has a metadata extraction rule engine. Adobe Acrobat AI extracts key fields. Users expect an invoice to surface total, vendor, and due date — not just be labelled "invoice."
**Complexity:** Medium–High (per-type extraction schemas + validation)

### Plain-language document summary [TABLE STAKES]

Dokkio generates summaries for every doc. Google Drive Gemini summarizes documents. Adobe Acrobat Studio summarizes on demand. This is now the minimum bar for any AI document product.
**Complexity:** Low (single prompt + caching)

### Auto-tagging with searchable labels [TABLE STAKES]

Dokkio, Paperless-ngx, and Mayan EDMS all auto-tag. Tags without human input are the core AI-native promise. Manual tagging as the primary UX is now an anti-feature.
**Complexity:** Medium (LLM tag extraction + deduplication against tag library)

### Expiry / deadline extraction and surfacing [DIFFERENTIATOR]

Insurance policies, contracts, and IDs have expiry dates. Paperless-ngx allows custom metadata fields. Extracting and surfacing "expires 2026-08-15" proactively is valuable but rare. Most tools store it without surfacing.
**Complexity:** Medium (extraction + display; alerting deferred)

### Entity extraction (people, companies, addresses) [DIFFERENTIATOR]

Dokkio explicitly extracts people and companies from document content. Linking a contract to "Acme Corp" enables cross-document queries like "all documents related to Acme." This adds a graph-like dimension.
**Complexity:** High (NER + entity disambiguation + linkage)

### Confidence / uncertainty flagging [DIFFERENTIATOR]

When AI classification or extraction are low-confidence, surfacing that to the user ("uncertain: might be a receipt or order confirmation") prevents silent misclassification. Rare in consumer products today.
**Complexity:** Low–Medium (confidence scores already in LLM output)

### Manual override of AI classification/tags [TABLE STAKES]

Dokkio, Paperless-ngx, and Mayan EDMS all allow humans to correct AI. Without this, wrong classifications are permanent. The UX must make correction trivial without turning into a manual workflow.
**Complexity:** Low (edit UI + feedback loop)

### Document Q&A / chat over content [ANTI-FEATURE for v1]

Adobe Acrobat AI, Notion AI, and many others offer "ask questions about this document." This is the most expensive AI feature (large context windows per query, latency, cost) and blurs identity. Deferred to v2 in PROJECT.md. Confirmed anti-feature for v1.
**Complexity:** Very High; defer

### Auto-OCR for scanned images and photo documents [TABLE STAKES]

Paperless-ngx runs Tesseract on every document. Mayan EDMS has a full OCR pipeline. Without OCR, camera-scanned docs are unsearchable and can't have data extracted. This is infrastructure, not a feature.
**Complexity:** Medium (pipeline integration, not model work — GPT-4o vision handles this natively)

---

## ## Retrieval

### Natural language search across all documents [TABLE STAKES]

Google Drive Gemini, Notion Enterprise Search, and Dokkio all offer semantic/NL search. In 2026 keyword-only search on an AI product is disqualifying. Vector search with pgvector is the standard implementation.
**Complexity:** Medium (embedding pipeline + pgvector query)

### Ranked results with document snippet / preview [TABLE STAKES]

Dropbox, Google Drive, and Notion all show ranked result snippets. Returning a flat list with just filenames is 2010 behavior. Users need enough context to pick the right result without opening it.
**Complexity:** Medium (snippet extraction + relevance scoring)

### Faceted filtering (type, date range, source, tags) [TABLE STAKES]

Paperless-ngx and Mayan EDMS have rich filter sidebars. Google Drive and Dropbox both filter by type/date. Facets are the standard complement to free-text search.
**Complexity:** Medium (filter UI + Postgres query composition)

### Saved searches / smart folders [DIFFERENTIATOR]

Paperless-ngx has saved views. Dokkio has auto-organized project/customer views. Users with repeat queries ("all invoices from last quarter") benefit from persistent saved searches that feel like smart folders.
**Complexity:** Low–Medium

### Recent document activity feed [TABLE STAKES]

Dropbox surfaces recent/modified. Google Drive has activity view. Users expect to see what arrived recently and what was processed.
**Complexity:** Low

### Cross-document relationship discovery [DIFFERENTIATOR]

Dokkio shows "related pages." Mayan EDMS supports manual document linking. Automatically surfacing "this contract references the same parties as these 3 other documents" is genuinely novel and not common.
**Complexity:** High

### Keyword (BM25) fallback search [TABLE STAKES]

Vector search alone fails for exact strings (invoice number "INV-2024-00187"). Hybrid BM25 + vector (pgvector + pg_search or tsvector) is the correct architecture. Purely semantic search frustrates users with known-item queries.
**Complexity:** Medium

---

## ## Organization

### Auto-organized library with AI-inferred categories [TABLE STAKES]

Dokkio auto-organizes by project/customer/topic. Paperless-ngx organizes by type. In 2026 a document product that requires the user to create folders has lost the plot. The absence of manual folder creation is itself the value proposition.
**Complexity:** Medium (taxonomy + grouping logic)

### Document detail view (summary, fields, tags, source, metadata) [TABLE STAKES]

Paperless-ngx shows full extracted metadata. Adobe Acrobat shows document properties. Mayan EDMS shows all metadata. Every document needs a detail view showing what AI understood about it.
**Complexity:** Low

### Manual folder / collection creation [ANTI-FEATURE]

This is the core anti-feature for an AI-native product. Dropbox and Google Drive require manual organization. Offering this undermines the promise ("you never create a folder"). If added, it signals the AI is unreliable. Post-v2 at earliest, only if user research absolutely demands it.
**Complexity:** Low but philosophically wrong

### Document versioning [DIFFERENTIATOR]

Mayan EDMS has full document versioning. Dropbox charges for extended version history. Useful for contracts and legal documents where edits matter. Not expected by most personal users but valued by teams.
**Complexity:** Medium

### Bulk operations (delete, re-tag, re-classify) [TABLE STAKES]

Paperless-ngx and Mayan EDMS both support bulk actions. Users importing 500 old receipts need to bulk-correct a bad AI classification without clicking 500 times.
**Complexity:** Medium

### Trash / soft delete with restore [TABLE STAKES]

Dropbox restores for 30 days. Google Drive trash. Users accidentally delete things. Permanent immediate delete is a trust-destroyer.
**Complexity:** Low

### OCR text view / raw extracted text [DIFFERENTIATOR]

Paperless-ngx shows the raw OCR output per document. Power users (accountants, legal) want to see and copy the extracted text, not just search it. Differentiates from consumer-grade products.
**Complexity:** Low

---

## ## Auth & Teams

### Email + password authentication [TABLE STAKES]

Basic requirement. No product ships without it.
**Complexity:** Low

### Google / Apple OAuth [TABLE STAKES]

Dropbox, Notion, and all modern SaaS support social login. Email+password-only increases friction by ~30%.
**Complexity:** Low

### Persistent session across devices [TABLE STAKES]

Standard JWT/session cookie behavior. Expected.
**Complexity:** Low

### Team workspace with shared library [DIFFERENTIATOR]

Mayan EDMS is inherently multi-user. Paperless-ngx can run shared. Google Drive Teams is table stakes at enterprise. For personal-first users this is a differentiator; for small-team buyers it becomes table stakes.
**Complexity:** High (multi-tenancy, data isolation, billing association)

### Per-member document access controls (view/edit/admin roles) [TABLE STAKES for Teams]

Dropbox and Google Drive both have role-based sharing. Teams without RBAC are a security gap. Simple 3-role model (viewer/editor/admin) is sufficient for v1.
**Complexity:** Medium

### SSO / SAML / enterprise identity [ANTI-FEATURE for v1]

Enterprise SSO is a deployment-blocker at large orgs, but it's entirely out of scope for personal/SMB beta. Adding it without a sales motion is engineering overhead with no return.
**Complexity:** Very High; defer to enterprise tier

### Two-factor authentication [DIFFERENTIATOR → TABLE STAKES]

Not yet universally enforced on SMB SaaS in 2026, but quickly becoming expected especially for products holding sensitive documents (tax, medical, legal). Medium priority.
**Complexity:** Low–Medium (TOTP + backup codes)

---

## ## Platform (PWA / Mobile)

### Web app installable as PWA [TABLE STAKES]

Google Drive, Notion, and Dokkio are all PWA-capable. An installable PWA with offline viewing is the minimum mobile story before native apps.
**Complexity:** Low (manifest + service worker)

### Offline document viewing (cached) [DIFFERENTIATOR]

Most web document tools are online-only. PWA service worker caching of recently accessed documents provides a usable offline experience that exceeds competitor baselines.
**Complexity:** Medium (service worker cache strategy + IndexedDB)

### Mobile camera scan within PWA [TABLE STAKES]

MediaDevices API + canvas-based edge detection/crop. Expected if the product offers scanning at all.
**Complexity:** Medium

### Responsive / mobile-optimized layout [TABLE STAKES]

Non-negotiable in 2026. Any layout that requires desktop is disqualifying.
**Complexity:** Low (Tailwind responsive utilities)

### Native iOS / Android app [ANTI-FEATURE for v1]

Separate milestone in PROJECT.md. Building native before the web product is validated wastes resources. A good PWA is the correct v1 mobile story.
**Complexity:** Very High; defer

### Desktop Electron app [ANTI-FEATURE for v1]

Separate milestone in PROJECT.md. Same rationale.
**Complexity:** Very High; defer

### Push notifications (browser/service worker) [DIFFERENTIATOR]

Dropbox sends activity notifications. Dokkio has an information feed. Web push for "3 new documents ingested" or "sync complete" is achievable via service worker and doesn't require native apps.
**Complexity:** Medium

---

## ## Notifications

### In-app notification feed (activity log) [TABLE STAKES]

Dropbox and Google Drive both surface activity streams. Users need to know when sync ran, what was ingested, what AI processed.
**Complexity:** Low

### Email digest (daily/weekly summary of ingested documents) [DIFFERENTIATOR]

Not standard on consumer document products. A weekly "here's what arrived: 3 invoices, 1 contract, 5 receipts" email is genuinely useful and drives retention without requiring push notifications. Rare.
**Complexity:** Low–Medium

### Expiry / deadline alerts [ANTI-FEATURE for v1]

Explicitly deferred in PROJECT.md. Requires notification infrastructure + user timezone management + scheduling. Revisit in v2 after expiry extraction is validated.
**Complexity:** High; defer

### Real-time processing status (ingest queue progress) [TABLE STAKES]

When a user uploads 50 documents, they need to know processing is happening. Polling or WebSocket-based status updates prevent "did it work?" anxiety.
**Complexity:** Medium

---

## ## Sharing & Export

### Share individual document via link (view-only) [TABLE STAKES]

Dropbox, Google Drive, Notion, and DocuSign Rooms all support shareable links. Users need to share a document with someone who doesn't have an account.
**Complexity:** Low

### Shareable link permissions (expiry, password, view-only) [DIFFERENTIATOR]

Dropbox supports expiring links and password protection. Google Drive supports expiry dates. Adding these controls to shares is a meaningful trust feature for sensitive documents.
**Complexity:** Medium

### Export document with extracted metadata (JSON/CSV) [DIFFERENTIATOR]

Mayan EDMS exports metadata. Paperless-ngx exports to archive ZIP. Power users (accountants, ops) need structured data export for downstream workflows.
**Complexity:** Low–Medium

### Download original document [TABLE STAKES]

Fundamental. Users must be able to get their own files back.
**Complexity:** Low

### Print document [TABLE STAKES]

PDF in-browser print. Expected.
**Complexity:** Low

### E-signature workflow [ANTI-FEATURE for v1]

Adobe Acrobat, DocuSign Rooms, and Dropbox Sign all offer this. It's a separate product category (contract lifecycle management). Adding e-signatures to a document organizer blurs product identity and introduces legal/compliance surface area.
**Complexity:** Very High; never for personal tier

### Real-time collaborative editing [ANTI-FEATURE]

Explicitly out of scope in PROJECT.md. DocuSign Rooms and Notion support this. It requires operational transform / CRDT infrastructure and reframes the product as a collaborative workspace, not a document archive.
**Complexity:** Extremely High; fundamentally incompatible with product identity

### Public embed of documents [ANTI-FEATURE for v1]

DocuSign Rooms and Notion pages can be embedded. Not relevant for personal document management — expands attack surface with no user value.
**Complexity:** Medium; avoid

---

## MVP Recommendation

**Build first (table stakes that gate adoption):**

1. Multi-format upload + camera scan
2. Auto-classification + extraction + summary + auto-tags
3. Natural language search with BM25 hybrid fallback
4. OCR pipeline (GPT-4o vision covers this)
5. Auto-organized library view (no folder creation)
6. Document detail view with extracted fields
7. Email + Google OAuth auth
8. Persistent session
9. In-app activity feed
10. Download original + view-only share link
11. PWA installable + responsive layout

**Build second (differentiators that drive retention):**

1. Cloud storage sync (Drive/Dropbox/OneDrive)
2. Email attachment ingestion
3. Duplicate detection
4. Saved searches / smart folders
5. Expiry/deadline extraction (display only, no alerts)
6. Bulk operations
7. Webhook / API ingest endpoint
8. Team workspace + RBAC

**Never build (anti-features that erode AI-native identity):**

- Manual folder creation (the whole point is you don't do this)
- Document Q&A / chat (v2 only, too expensive in v1)
- Manual tagging as primary UX (auto-tag with override is correct; manual-first inverts the value prop)
- URL/web clip ingestion (turns product into a bookmarking tool)
- E-signature workflows (separate product)
- Real-time collaborative editing (wrong product identity)
- Enterprise SSO for v1 (no sales motion yet)
- Native iOS/Android/Electron before web is validated

---

## Feature Dependencies

```
OCR pipeline → NL search, extraction, classification, auto-tags
Upload → OCR → classification → auto-tags → search index
Camera scan → OCR pipeline
Cloud sync → dedup detection
Email ingest → cloud sync infrastructure (shared OAuth + queue)
Team workspace → per-member RBAC
Share links → expiry/password controls
```

## Sources

- Adobe Acrobat Studio features page (2026)
- Dropbox features page (2026)
- Google Drive/Workspace product page (2026)
- Notion product page (2026)
- Dokkio features page (2025–2026)
- Mayan EDMS feature list and documentation
- Paperless-ngx documentation and community patterns
- DocuSign Rooms product overview
