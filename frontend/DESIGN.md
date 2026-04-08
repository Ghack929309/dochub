# Chat with Documents — UI/UX Design Specification

## Feature Overview

A conversational AI interface that lets users ask questions across all their documents or within a single document. The AI searches, aggregates, calculates, and synthesizes answers from the user's document library — transforming passive document storage into an active knowledge assistant.

**Two modes:**
- **Global Chat** — accessible from anywhere, queries all documents
- **Document Chat** — scoped to a single document, accessed from the document detail page

---

## Design Tokens (existing palette — no new colors)

| Token | Value | Usage in Chat |
|-------|-------|---------------|
| `--color-bg` | `#0A0A0F` | Chat screen background |
| `--color-surface` | `#111118` | User message bubbles, input bar background |
| `--color-surface-2` | `#1A1A24` | AI message bubbles, source cards |
| `--color-border` | `#1E1E2E` | Input border, dividers |
| `--color-accent` | `#6366F1` | Send button, AI thinking indicator, links |
| `--color-accent-light` | `#A78BFA` | AI avatar glow, sparkle icon, citations |
| `--color-text-primary` | `#F1F5F9` | User messages, headings |
| `--color-text-secondary` | `#94A3B8` | AI messages, timestamps |
| `--color-text-muted` | `#475569` | Placeholder text, helper labels |
| `--color-success` | `#34D399` | Positive insights (savings, valid status) |
| `--color-warning` | `#FBBF24` | Caution insights (expiring, approaching limits) |
| `--color-danger` | `#F87171` | Negative insights (overdue, expired) |

---

## Entry Points

### 1. Global Chat — TabBar Integration

**Location:** Replace nothing. Add a floating chat pill on the dashboard and documents pages.

**Design:** A small pill-shaped button anchored above the TabBar, horizontally centered.

```
┌─────────────────────────────────────┐
│                                     │
│         (page content)              │
│                                     │
│                                     │
│       ┌─────────────────┐           │
│       │ ✨ Ask DocAI... │           │  ← Chat pill (centered, above TabBar)
│       └─────────────────┘           │
│  ┌─────────────────────────────┐    │
│  │ HOME  DOCS  SEARCH  ...    │    │  ← TabBar
│  └─────────────────────────────┘    │
└─────────────────────────────────────┘
```

**Chat Pill specs:**
- Height: 40px
- Border radius: full (rounded-full)
- Background: `surface` with 1px `border` border
- Left icon: sparkles icon in `accent-light` (#A78BFA), 14px
- Text: "Ask DocAI..." in `text-muted`, 13px, font-medium
- Position: fixed, bottom 108px (above TabBar + spacing), centered horizontally (left-1/2 -translate-x-1/2)
- Shadow: `0 4px 16px rgba(99, 102, 241, 0.15)` (subtle indigo glow)
- Tap: opens the full-screen chat view
- Hides when: the FAB is open, a BottomSheet is open, or user is on the chat page itself

### 2. Document Chat — Document Detail Page

**Location:** Inside the document detail page, below the action buttons.

**Design:** A section card that acts as an inline chat entry point.

```
┌─────────────────────────────────────┐
│  [View Document]                    │
│  [Download]                         │
│  [Share]         [Delete]           │
│                                     │
│  ┌─────────────────────────────┐    │
│  │ ✨ Chat with this document  │    │
│  │                             │    │
│  │  "What are the key dates?"  │    │  ← suggestion chips
│  │  "Summarize this document"  │    │
│  │  "Extract all amounts"      │    │
│  │                             │    │
│  │  ┌──────────────────┐  ➤   │    │  ← inline input field
│  │  │ Ask a question...│      │    │
│  │  └──────────────────┘      │    │
│  └─────────────────────────────┘    │
└─────────────────────────────────────┘
```

**Card specs:**
- Background: `surface`
- Border radius: 2xl (rounded-2xl, 16px)
- Padding: 20px
- Header: sparkles icon (14px, `accent-light`) + "Chat with this document" (13px, font-semibold, `accent-light`)
- Suggestion chips: 3 contextual suggestions based on document type, styled as small bordered pills (`surface-2` background, `border` border, 12px text, `text-secondary`)
- Input field: same style as the global chat input (described below)
- Tap on input or any chip: opens full-screen chat view scoped to this document

---

## Full-Screen Chat View

### Layout Structure

```
┌─────────────────────────────────────┐
│  ← DocAI          [scope badge]  ⋯  │  ← Header (sticky)
├─────────────────────────────────────┤
│                                     │
│  ┌─ Welcome Card ───────────────┐   │  ← Only shown on first message
│  │  ✨                          │   │
│  │  Ask me anything about       │   │
│  │  your documents              │   │
│  │                              │   │
│  │  [suggestion] [suggestion]   │   │
│  │  [suggestion] [suggestion]   │   │
│  └──────────────────────────────┘   │
│                                     │
│             (messages)              │
│                                     │
│  ┌──────────────┐                   │  ← AI message (left-aligned)
│  │ AI response   │                  │
│  └──────────────┘                   │
│                                     │
│                ┌──────────────┐     │  ← User message (right-aligned)
│                │ User message │     │
│                └──────────────┘     │
│                                     │
├─────────────────────────────────────┤
│  ┌──────────────────────────┐  ➤   │  ← Input bar (sticky bottom)
│  │ Ask about your docs...   │      │
│  └──────────────────────────┘      │
└─────────────────────────────────────┘
```

### Header Bar

- Height: 56px
- Background: `bg` with `bg/80 backdrop-blur-sm` (matches document detail header style)
- Border bottom: 1px `border/50`
- Sticky top, z-20
- **Left:** Back arrow (24px, `text-primary`) — returns to previous screen
- **Center:** "DocAI" text (16px, font-semibold, `text-primary`)
- **Right side — Scope badge:**
  - Global mode: pill with globe icon + "All Documents" (11px, `accent` text, `accent/10` bg, rounded-full)
  - Document mode: pill with file-text icon + truncated document title (max 20 chars) (11px, `accent` text, `accent/10` bg, rounded-full). Tapping the badge shows the document title in a tooltip.
- **Far right:** Three-dot menu icon (20px, `text-muted`) with options: "Clear conversation", "Switch to all documents" (only in document mode)

### Welcome Card (shown before first message)

- Centered vertically in the message area
- Background: `surface`
- Border radius: 2xl
- Padding: 24px
- Max width: 320px, centered
- **Icon:** sparkles (32px, `accent-light`) inside a 56px circle with `accent-light/10` background
- **Heading:** "Ask me anything about your documents" (16px, font-semibold, `text-primary`, text-center)
- **Subtext (global mode):** "I can search, summarize, calculate, and find patterns across all your documents." (13px, `text-secondary`, text-center)
- **Subtext (document mode):** "I can answer questions about this specific document — dates, amounts, terms, and more." (13px, `text-secondary`, text-center)
- **Suggestion chips (2x2 grid):**
  - Global suggestions: "What are my expenses this month?", "Find my passport number", "Summarize my tax documents", "Latest bank statement balance"
  - Document suggestions (contextual — vary by document category):
    - Tax: "What's the total income?", "What deductions are listed?"
    - Legal: "When does this expire?", "Who are the parties involved?"
    - Medical: "What was prescribed?", "When is the follow-up?"
    - Financial: "What's the total amount?", "What's the due date?"
    - Default: "Summarize this document", "What are the key dates?", "Extract all amounts", "Who issued this?"
  - Chip style: `surface-2` background, 1px `border` border, rounded-xl, padding 12px 16px, 13px font-medium `text-secondary`
  - Tapping a chip inserts the text into the input and auto-sends

### Message Bubbles

#### User Messages (right-aligned)
- Background: `accent` (#6366F1)
- Text: white (#FFFFFF), 14px, leading-relaxed
- Border radius: 20px top-left, 20px top-right, 4px bottom-right, 20px bottom-left (flat corner on sender side)
- Max width: 80% of screen
- Padding: 12px 16px
- Margin: 4px right, 16px left (auto)
- Timestamp: below bubble, right-aligned, 10px, `text-muted`

#### AI Messages (left-aligned)
- Background: `surface-2` (#1A1A24)
- Text: `text-secondary` (#94A3B8), 14px, leading-relaxed
- Bold/emphasized text within: `text-primary` (#F1F5F9)
- Border radius: 4px top-left, 20px top-right, 20px bottom-right, 20px bottom-left (flat corner on AI side)
- Max width: 85% of screen
- Padding: 14px 16px
- Margin: 4px left, 16px right (auto)
- **AI avatar:** 28px circle, `accent-light/15` background, sparkles icon (14px, `accent-light`), positioned to the left of the bubble, vertically aligned to top

#### AI Thinking State
- Same position as AI message
- 28px AI avatar on left
- Bubble: `surface-2` background, 48px wide, contains 3 animated dots
- Dots: 6px circles, `accent-light` color, animating with a staggered bounce (0ms, 150ms, 300ms delay)
- Below dots: "Searching your documents..." text (12px, `text-muted`, italic) — changes based on what the AI is doing:
  - "Searching your documents..."
  - "Reading 4 documents..."
  - "Calculating totals..."
  - "Preparing your answer..."

### Rich AI Response Elements

AI messages are not plain text. They can contain structured blocks:

#### 1. Insight Cards (for aggregated answers)

When the AI calculates or aggregates data (expenses, totals, counts), it renders an insight card inside the message bubble.

```
┌─────────────────────────────────┐
│  💰 Monthly Expenses            │
│                                 │
│  ┌─────────┐  ┌─────────┐      │
│  │  $2,340  │  │   23    │      │
│  │  Total   │  │  Items  │      │
│  └─────────┘  └─────────┘      │
│                                 │
│  Top Categories:                │
│  ▓▓▓▓▓▓▓▓░░ Food     $890     │
│  ▓▓▓▓▓░░░░░ Transport $520    │
│  ▓▓▓░░░░░░░ Shopping  $410    │
│                                 │
│  ⚡ You spent 15% more than     │
│     last month                  │
└─────────────────────────────────┘
```

**Specs:**
- Background: `surface` (one shade lighter than the message bubble)
- Border radius: xl (12px)
- Border: 1px `border`
- Padding: 16px
- Title: 14px, font-semibold, `text-primary`, with a relevant emoji prefix
- Stat boxes: inline-flex, `surface-2` background, rounded-xl, padding 12px, value in 20px font-bold `text-primary`, label in 11px `text-muted`
- Progress bars: 4px height, rounded-full, `accent` fill on `border` track
- Insight callout: small card with lightning bolt icon (`warning` color), 12px `text-secondary`, `warning/10` background, rounded-lg, padding 8px 12px

#### 2. Source Citations (documents referenced)

When the AI references specific documents, it shows tappable citation cards below the answer.

```
┌─ Sources ────────────────────────┐
│                                  │
│  📄 T4 – Employment 2025        │  ← tappable, navigates to doc
│     Tax · Apr 2, 2026            │
│                                  │
│  📄 Hydro-Québec Invoice Jan     │
│     Invoices · Jan 15, 2026      │
│                                  │
└──────────────────────────────────┘
```

**Specs:**
- Section label: "Sources" in 11px, font-semibold, `text-muted`, uppercase tracking-wider, with a horizontal rule after
- Each source: flex row, tappable (navigates to `/documents/:id`)
  - Left: category icon (16px) in its category color, inside a 32px rounded-lg with category `bg` color
  - Title: 13px, font-medium, `text-primary`, truncate single line
  - Subtitle: category name + dot + date, 11px, `text-muted`
  - Right: chevron-right (14px, `text-muted`)
- Background: `surface` (lighter than bubble)
- Border radius: xl
- Border: 1px `border`
- Dividers between sources: 1px `border/50`

#### 3. Key-Value Extractions

When the user asks for a specific data point ("what's my passport number"), the AI highlights it.

```
┌─────────────────────────────────┐
│  Your passport number is:       │
│                                 │
│  ┌─────────────────────────┐    │
│  │  🔑 Passport Number     │    │
│  │     AB 123456            │    │  ← large, copyable
│  │                          │    │
│  │  📅 Valid Until          │    │
│  │     December 2028        │    │
│  │     ✓ Currently valid    │    │  ← green badge
│  └─────────────────────────┘    │
│                                 │
│  📄 Source: Passport – J. Cal...│
└─────────────────────────────────┘
```

**Specs:**
- Extraction card: `surface` background, rounded-xl, 1px `border`, padding 16px
- Each field:
  - Label: 11px, `text-muted`, uppercase, with small icon prefix
  - Value: 18px, font-bold, `text-primary`, with a copy button (clipboard icon, 14px, `text-muted`, tap copies to clipboard and shows a brief "Copied!" toast)
  - Status badge (optional): small pill, 10px font-semibold
    - Valid/Active: `success` text, `success/10` bg
    - Expiring soon: `warning` text, `warning/10` bg
    - Expired: `danger` text, `danger/10` bg

#### 4. Document List (when AI finds multiple relevant docs)

When the response involves listing documents (e.g., "show me all my receipts from March"):

```
│  I found 5 receipts from March: │
│                                  │
│  📄 Amazon Purchase – $45.99     │
│  📄 Uber Eats – $32.50          │
│  📄 Costco Membership – $120    │
│  📄 Netflix – $22.99            │
│  📄 Spotify – $16.99            │
│                                  │
│  Total: $238.47                  │
│  [View all in Documents →]       │
```

- Each item: compact row (40px height), icon + title + amount
- "View all" link: `accent` color, 13px, font-medium, navigates to documents page with pre-applied filters

### Input Bar

- Position: fixed bottom, full width
- Background: `bg`
- Padding: 12px 16px, with extra bottom padding for safe area: `pb-[calc(12px+env(safe-area-inset-bottom))]`
- Border top: 1px `border`

**Input field:**
- Height: 44px (grows to max 120px for multi-line)
- Background: `surface`
- Border: 1px `border`, focus: 1px `accent`
- Border radius: 22px (pill shape for single line, rounded-2xl when multi-line)
- Padding: 12px left, 48px right (room for send button)
- Text: 15px, `text-primary`
- Placeholder: "Ask about your docs..." (in `text-muted`)

**Send button:**
- Position: absolute right inside the input, vertically centered
- Size: 36px circle
- Background: `accent` when input has text, `surface-2` when empty
- Icon: arrow-up (18px, white when active, `text-muted` when inactive)
- Disabled when: input is empty or AI is responding
- Tap: sends message, clears input, scrolls to bottom

**Attachment indicator (document mode only):**
- Small pill below the input field: file-text icon (12px) + document title (truncated, 11px, `text-muted`), `surface-2` bg, rounded-full
- Shows which document the chat is scoped to
- Has an "x" button to switch to global mode

---

## Navigation & Transitions

### Opening Chat (from pill)
- The chat pill scales down slightly (0.95) on press
- Full-screen chat view slides up from bottom (300ms ease-out, same as BottomSheet)
- Background page remains underneath but is covered

### Opening Chat (from document detail)
- Same slide-up transition
- The document context is pre-loaded (document title shown in scope badge)

### Closing Chat
- Back arrow: slides the chat view down (300ms ease-out)
- Conversation is preserved in memory — reopening returns to the same conversation
- Conversation persists for the session (cleared on logout or explicit "Clear conversation")

### Navigating to a Document
- Tapping a source citation or document link in a response pushes to `/documents/:id`
- Chat view remains in the navigation stack — back returns to chat

---

## Conversation Behavior

### Context Awareness
- **Global mode:** AI has access to all document metadata (title, category, summary, tags, dates, amounts, extracted text chunks). It queries the vector database and document metadata to build answers.
- **Document mode:** AI has access to the full extracted text and all metadata of the scoped document. No cross-document queries unless the user explicitly asks ("compare this with my other invoices").

### Conversation Memory
- The chat maintains context within a session (up to 20 message pairs)
- Follow-up questions work naturally: "What about last month?" after asking about expenses
- Each new session starts fresh (no persistence across page reloads in v1)

### Smart Suggestions (after each AI response)
- After the AI responds, 2-3 contextual follow-up suggestions appear as small tappable pills below the AI message
- Example after an expense summary: "Break down by week", "Compare to last month", "Show the largest expense"
- Style: `surface-2` bg, `border` border, rounded-full, 12px `text-secondary`, padding 6px 12px
- Tapping auto-sends that follow-up

### Error States
- **No documents:** "You don't have any documents yet. Upload some documents to start chatting!" with an [Upload] button
- **Search returned nothing:** "I couldn't find any documents matching your question. Try rephrasing or check if the relevant documents have been uploaded."
- **API error:** "Something went wrong. Please try again." with a [Retry] button
- **Rate limit:** "You've reached the limit for AI questions. Please wait a moment before asking again."
- All error states use the same centered layout as the search page errors: icon (48px circle), message, action button

---

## Responsive Behavior

### Mobile (< 768px) — Primary target
- Full-screen chat view (as described above)
- Input bar fixed at bottom with safe area padding
- Messages take full width with 16px horizontal padding

### Tablet (768px–1024px)
- Chat view is a right-side panel (400px wide) that slides in from the right
- Main content remains visible on the left (dimmed with overlay)
- No TabBar visible when panel is open

### Desktop (> 1024px)
- Chat is a persistent right sidebar (420px wide)
- No overlay — content and chat coexist
- Chat pill becomes a fixed bottom-right button (56px circle, same as FAB style)

---

## Animations & Micro-interactions

| Interaction | Animation |
|-------------|-----------|
| Chat pill hover/press | Scale 0.97, 100ms ease |
| Chat view open | Slide up from bottom, 300ms ease-out |
| Chat view close | Slide down, 250ms ease-in |
| New user message | Fade in + slide from right, 200ms |
| New AI message | Fade in + slide from left, 300ms |
| AI thinking dots | 3 dots with staggered vertical bounce (4px), 600ms loop |
| Send button activation | Scale pop (1.0 → 1.1 → 1.0), 150ms |
| Suggestion chip tap | Scale 0.95, 100ms, then sends |
| Source card tap | Background darkens briefly (active:bg-surface), 100ms |
| Copy to clipboard | Brief checkmark replaces clipboard icon, 1.5s |
| Insight card numbers | Count-up animation from 0, 400ms ease-out |

---

## Example Conversations

### Example 1: "What are my expenses this month?"

**User:** What are my expenses this month?

**AI (thinking):** "Searching your documents..." → "Reading 12 documents..." → "Calculating totals..."

**AI response:**

> Here's your expense summary for April 2026:
>
> [Insight Card]
> Total: $2,340.47 | 23 Items
>
> Top Categories:
> - Food & Dining: $890.00 (38%)
> - Transportation: $520.00 (22%)
> - Shopping: $410.00 (18%)
> - Subscriptions: $285.48 (12%)
> - Other: $234.99 (10%)
>
> Insight: You spent 15% more than March. Food & Dining increased the most (+$210).
>
> [Sources: 12 receipts and invoices cited]

**Follow-up suggestions:** "Break down by week" · "Compare to March" · "Show largest single expense"

### Example 2: "What's my valid passport number?"

**User:** What's my valid passport number?

**AI (thinking):** "Searching your documents..." → "Reading 2 documents..."

**AI response:**

> I found your passport information:
>
> [Key-Value Card]
> Passport Number: AB 123456 [copy]
> Country: Canada
> Valid Until: December 15, 2028
> Status: Currently valid (2+ years remaining) [green badge]
>
> [Source: Passport – Jonathan Calixte]

**Follow-up suggestions:** "When does it expire?" · "Find other ID documents" · "Show all government docs"

### Example 3: Document-scoped — "What are the payment terms?"

**(On a contract document)**

**User:** What are the payment terms?

**AI response:**

> Based on this contract, the payment terms are:
>
> [Key-Value Card]
> Payment Schedule: Net 30
> Amount: $5,000/month
> Start Date: January 1, 2026
> Late Fee: 1.5% per month after 15 days overdue
>
> The contract specifies that invoices must be submitted by the 1st of each month, with payment due within 30 calendar days of receipt.

**Follow-up suggestions:** "When does this contract end?" · "Who are the parties?" · "Any termination clauses?"

---

## Technical Notes for Implementation

### API Requirements (new backend endpoints)

1. **POST `/api/chat`** — Send a message and get an AI response
   - Body: `{ message, conversation_id?, document_id?, history[] }`
   - Response: streaming (SSE) or JSON with `{ response, sources[], suggestions[], insights? }`

2. **POST `/api/chat/document/:id`** — Document-scoped chat
   - Same as above but automatically scopes to a single document's chunks

### Frontend State
- Conversation stored in React state (useState array of messages)
- Persisted to sessionStorage keyed by `chat-global` or `chat-doc-{id}`
- Messages cleared on "Clear conversation" or session end

### AI Pipeline (backend)
1. Parse user intent (is this a search, aggregation, extraction, or general question?)
2. Query relevant document chunks via vector search (global) or direct chunk access (document mode)
3. Build context from retrieved chunks + document metadata
4. Send to LLM (GPT-4o-mini) with system prompt for document Q&A
5. Parse structured response (text + optional insight data + source citations)
6. Return to frontend

---

## Accessibility

- All interactive elements have `aria-label`
- Messages have `role="log"` container with `aria-live="polite"`
- Input has `aria-label="Chat message input"`
- Source citations are `role="link"` with descriptive labels
- Keyboard: Enter sends, Shift+Enter for newline
- Focus management: auto-focus input on chat open, return focus to trigger on close
- Screen readers: AI thinking state announced as "AI is thinking"
