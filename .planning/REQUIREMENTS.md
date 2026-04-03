# Requirements: DocOrganizer

**Defined:** 2026-04-03
**Core Value:** Ask for any document in plain natural language and get it back in seconds, regardless of how or when it was added.

---

## v1 Requirements

### Ingest

- [ ] **ING-01**: User can upload documents via drag-and-drop or file picker (PDF, DOCX, XLSX, images, TXT, CSV)
- [ ] **ING-02**: User can capture a document using device camera via in-browser getUserMedia, with live crop and perspective correction
- [ ] **ING-03**: User can connect a Gmail or Outlook account so email attachments are automatically ingested
- [ ] **ING-04**: User can connect Google Drive, Dropbox, or OneDrive so documents are synced automatically
- [ ] **ING-05**: System detects and surfaces duplicates on ingest, letting user merge or dismiss

### Understand

- [ ] **UND-01**: System extracts full text from PDF, DOCX, XLSX, and image files (OCR for scans and photos)
- [ ] **UND-02**: System classifies every document into a type — invoice, contract, medical, receipt, ID, bank statement, tax, lease, other
- [ ] **UND-03**: System extracts structured fields from documents: dates, monetary amounts, counterparty names, expiry dates, and reference numbers
- [ ] **UND-04**: System generates a 2-3 sentence plain-language summary for each document
- [ ] **UND-05**: System generates searchable auto-tags for each document; no manual tagging required

### Retrieve

- [ ] **RET-01**: User can search all documents using plain natural language (semantic + keyword hybrid search)
- [ ] **RET-02**: Search results show document title, type, source, a matching snippet, and a relevance score
- [ ] **RET-03**: User can filter search results by document type, date range, source (upload / email / cloud), and auto-tags

### Organize

- [ ] **ORG-01**: Document library auto-organizes by AI-inferred document type — no manual folder creation required
- [ ] **ORG-02**: User can view a document detail page with: preview, summary, extracted structured fields, tags, and source metadata
- [ ] **ORG-03**: User can rename or correct auto-generated metadata on any document

### Auth

- [ ] **AUTH-01**: User can sign up with email and password
- [ ] **AUTH-02**: User can sign in with Google or Apple OAuth
- [ ] **AUTH-03**: User session persists across browser refresh and across devices
- [ ] **AUTH-04**: User can reset password via email link
- [ ] **AUTH-05**: User can verify email address after signup

### Teams

- [ ] **TEAM-01**: User can create a named workspace
- [ ] **TEAM-02**: Workspace owner can invite members by email
- [ ] **TEAM-03**: Workspace member has roles: owner, member, viewer — with appropriate document-level access controls
- [ ] **TEAM-04**: Workspace has a shared document library accessible to all members per their role

### Platform

- [ ] **PLAT-01**: Web app is installable as a PWA with a valid app manifest and service worker
- [ ] **PLAT-02**: Previously accessed documents are viewable offline
- [ ] **PLAT-03**: UI is fully responsive and usable on mobile and tablet screen sizes

---

## v2 Requirements

### AI — Advanced

- **AI2-01**: User can have a conversational Q&A session with the document archive (RAG chat)
- **AI2-02**: System identifies action items and deadlines across documents and surfaces them in a unified view
- **AI2-03**: System generates side-by-side comparison of two documents (contracts, versions, quotes)

### Notifications

- **NOTF-01**: User receives in-app notification when a long-running ingest completes
- **NOTF-02**: User can set a reminder on any document (e.g., contract renewal 30 days before expiry)
- **NOTF-03**: User can configure notification channels (email, push) per notification type

### Integrations

- **INT-01**: iOS/Android share-target support via PWA manifest (receive files from other apps)
- **INT-02**: Zapier / webhook output — trigger workflows when a document matches a pattern

### Platform

- **PLT2-01**: React Native mobile app (separate `/mobile` milestone)
- **PLT2-02**: Electron desktop app (separate `/desktop` milestone)

### Monetization

- **MON-01**: Stripe subscription billing — free tier + paid plan post-beta
- **MON-02**: Usage metering per workspace (document count, storage, AI calls)

---

## Out of Scope

| Feature | Reason |
|---------|--------|
| Chat / Q&A over documents (RAG) | Significant LLM context cost per query; deferred to v2 |
| Reminders and deadline alerts | Requires notification infrastructure not built in v1 |
| Payments / subscriptions | Free beta first; Stripe integration post-beta |
| iOS/Android share-target (PWA) | Complex manifest plus OS-level permissions; deferred to v2 |
| React Native mobile app | Separate `/mobile` milestone |
| Electron desktop app | Separate `/desktop` milestone |
| Real-time collaboration (co-editing) | Not a document organizer primitive |
| Manual folders and manual tagging | Anti-feature — undermines the AI-native promise |
| Per-document permissions (beyond team roles) | v2; team role model is sufficient for v1 |
| Audit log / compliance exports | Enterprise feature, deferred beyond v1 |

---

## Traceability

*Populated by roadmapper during roadmap creation.*

| Requirement | Phase | Status |
|-------------|-------|--------|
| ING-01 | — | Pending |
| ING-02 | — | Pending |
| ING-03 | — | Pending |
| ING-04 | — | Pending |
| ING-05 | — | Pending |
| UND-01 | — | Pending |
| UND-02 | — | Pending |
| UND-03 | — | Pending |
| UND-04 | — | Pending |
| UND-05 | — | Pending |
| RET-01 | — | Pending |
| RET-02 | — | Pending |
| RET-03 | — | Pending |
| ORG-01 | — | Pending |
| ORG-02 | — | Pending |
| ORG-03 | — | Pending |
| AUTH-01 | — | Pending |
| AUTH-02 | — | Pending |
| AUTH-03 | — | Pending |
| AUTH-04 | — | Pending |
| AUTH-05 | — | Pending |
| TEAM-01 | — | Pending |
| TEAM-02 | — | Pending |
| TEAM-03 | — | Pending |
| TEAM-04 | — | Pending |
| PLAT-01 | — | Pending |
| PLAT-02 | — | Pending |
| PLAT-03 | — | Pending |

**Coverage:**
- v1 requirements: 28 total
- Mapped to phases: 0 (populated by roadmapper)
- Unmapped: 28 ⚠️

---
*Requirements defined: 2026-04-03*
*Last updated: 2026-04-03 after initial definition*
