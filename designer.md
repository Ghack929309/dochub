# DocSavvy — Premium Landing Page Design Brief

> A complete blueprint for a premium, fully interactive, motion-rich landing page rebuild of `frontend/app/routes/site/home.tsx`.
> **Goal:** Make the page look and feel **100× more premium** while keeping the existing color palette and information architecture.
>
> **Phrasing inspiration:** [docsense.net](https://docsense.net) — confident, plain-spoken, value-forward, anchored in human moments.
> **Motion + interactivity inspiration:** [docuwriter.ai](https://www.docuwriter.ai) — layered scroll storytelling, sequential reveals, cinematic stage transitions, breathing UI mocks.
>
> **For:** Visual designer + motion designer.
> Treat this as a contract — every numbered step is intentional.

---

## 0. North Star

DocSavvy is the **AI vault that ends paper chaos**. The landing page must feel like:

1. A **premium product demo** — not a marketing page. The reader is *watching it work* as they scroll.
2. **Calm confidence** — luxury black canvas, never busy, never shouty. One idea at a time.
3. **Always alive** — every section has *one* hero motion that loops subtly. Nothing static.
4. **Earned scroll** — each section pays the reader back with a new visual surprise. No two demos animate the same way.

If we did our job, a visitor should hit `/auth/login` because they **felt** the product before they tried it.

---

## 1. Brand DNA — Locked

### 1.1 Colors (DO NOT CHANGE)

| Role | Token | Hex |
|---|---|---|
| Canvas | `bg-[#050505]` | `#050505` |
| Surface 1 | `bg-white/[0.03]` | white at 3% |
| Surface 2 | `bg-white/[0.06]` | white at 6% |
| Hairline | `border-white/10` | white at 10% |
| Text primary | `text-white` | `#FFFFFF` |
| Text secondary | `text-white/60` | white at 60% |
| Text tertiary / mono | `text-white/40` | white at 40% |
| **Brand violet** (primary) | violet-500 | `#8B5CF6` |
| **Brand indigo** | indigo-500 | `#6366F1` |
| **Brand cyan** | cyan-400 | `#22D3EE` |
| Accent emerald | emerald-400 | `#34D399` |
| Accent amber | amber-400 | `#FBBF24` |
| Accent rose | rose-400 | `#F87171` |
| Accent sky | sky-400 | `#60A5FA` |
| Accent pink | pink-400 | `#F472B6` |
| Accent slate | slate-400 | `#94A3B8` |

**The hero gradient** (use sparingly — logo, primary CTA halos, key word highlights):
`linear-gradient(135deg, #8B5CF6 0%, #6366F1 55%, #22D3EE 100%)`

### 1.2 Typography (locked)

- **Display + body:** `Geist` — wt 300/400/500/600/700.
- **Mono micro-labels:** `Geist Mono` — wt 400/500.
- **Italic accent:** `Instrument Serif` — used for **one or two words** per heading to create a romantic counterpoint (e.g., *just*, *we're*, *reads*, *another*, *friend*, *your*, *Stay*).
- **Mono labels** are always uppercase, letter-spacing `0.22em`, size `10–11px`, opacity 30–45%.

### 1.3 Surface system (locked → expand)

We already have `.bezel` / `.bezel-inner`. Treat this as **the** premium container. Expand with:

- `.bezel-glow` — adds a soft animated brand-gradient outline that **rotates around the bezel edge** at 18s/loop (use `conic-gradient` masked to a 1px border).
- `.glass-card` — for floating sub-cards inside a bezel: `backdrop-blur(20px)` + `bg-white/[0.04]` + `border-white/[0.08]` + a 1px highlight on top edge only.
- `.depth-shadow` — multi-layer shadow for elevated UI mocks:
  ```
  box-shadow:
    0 1px 0 rgba(255,255,255,0.06) inset,
    0 -1px 0 rgba(0,0,0,0.4) inset,
    0 8px 24px -8px rgba(0,0,0,0.6),
    0 32px 80px -32px rgba(139,92,246,0.25);
  ```

---

## 2. Motion Principles — Read Before Animating Anything

These are non-negotiable. Every animation in this page must obey them.

### 2.1 Easing library

```ts
EASE_OUT_EXPO   = [0.16, 1, 0.30, 1]    // entrance reveals — feels like a deep breath out
EASE_IO         = [0.32, 0.72, 0, 1]    // hover, stage transitions — Apple-style
EASE_SPRING_SOFT = { type: "spring", stiffness: 180, damping: 24, mass: 0.9 } // hover lifts
EASE_SPRING_BOUNCY = { type: "spring", stiffness: 260, damping: 18 }          // chips, badges
EASE_LINEAR_AMBIENT = "linear"          // ambient loops only (orbiting glows, marquee)
```

### 2.2 The five timings (use these — don't invent new ones)

| Name | Duration | Use for |
|---|---|---|
| Flash | 180ms | Cursor-tracked highlights, click feedback |
| Snap | 320ms | Hover state changes, chip flips |
| Reveal | 700ms | Single-element entrance |
| Story | 950ms | Section heading entrance, hero copy |
| Cinematic | 1400ms | Hero demo, big stage transitions |

### 2.3 Entrance grammar

**Every entrance combines four things, in this order:**

1. **Opacity** 0 → 1
2. **Y translate** +28px → 0 (smaller items: +14px)
3. **Filter** `blur(10px)` → `blur(0)`
4. **Scale** 0.985 → 1 (only for cards/bezels; not text)

→ Use `EASE_OUT_EXPO`. Stagger children at **80ms**.

### 2.4 Scroll-linked motion (DocuWriter borrow)

DocuWriter's signature is that **the UI mock evolves as you scroll past it**. We adopt this in three sections (Understand, Organize, Retrieve) — see §6 for choreography.

**Implementation pattern (Framer Motion):**

```tsx
const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
const stage = useTransform(scrollYProgress, [0.2, 0.5, 0.8], [0, 1, 2]); // 3 stages
```

Each demo cycles through **3 visible "stages"** as the user scrolls past. The reader controls the demo with their scroll wheel.

### 2.5 Cursor parallax (subtle)

On every bezel-wrapped UI mock, attach a `useMotionValue` for `mouseX/Y` and tilt the card **max 4° on each axis** with `transform-style: preserve-3d`. Inside, child elements move at parallax depths (background −6px, content 0, foreground +10px). Spring it with `stiffness: 80, damping: 18`.

### 2.6 Reduced motion

`useReducedMotion()` is already wired. When true:

- All ambient loops freeze.
- Scroll-linked stages snap (no transitions).
- Entrance animations collapse to **opacity-only**, 200ms.
- Hover scale/tilt disabled.

### 2.7 What to never do

- ❌ No emoji-based motion. No spinning rainbow rings.
- ❌ No animations longer than 1.4s for a single element.
- ❌ No more than **three concurrent loops** on screen at once.
- ❌ No autoplay videos. Every "demo" is hand-built motion in DOM.
- ❌ No parallax on text. Only on container surfaces.

---

## 3. Page Architecture

```
┌──────────────────────────────────────────┐
│  Ambient layer (fixed)                   │
│  ├ Three radial glows, scroll-parallax   │
│  ├ Dot grid (3px, 4.5% opacity)          │
│  └ NEW: Subtle film grain (10% mix)      │
├──────────────────────────────────────────┤
│  NavIsland (floating capsule, top center)│
├──────────────────────────────────────────┤
│  HERO                                    │
├──────────────────────────────────────────┤
│  TRUST STRIP (source connectors)         │
├──────────────────────────────────────────┤
│  01 · INGEST           (left copy)       │
│  02 · UNDERSTAND       (right copy)      │
│  03 · ORGANIZE         (left copy)       │
│  04 · RETRIEVE         (right copy)      │
├──────────────────────────────────────────┤
│  NEW: 05 · PROOF       (metrics ribbon)  │
├──────────────────────────────────────────┤
│  MULTILINGUAL STRIP                      │
├──────────────────────────────────────────┤
│  NEW: 06 · TESTIMONIALS (vertical mar.)  │
├──────────────────────────────────────────┤
│  PRICING                                 │
├──────────────────────────────────────────┤
│  NEW: 07 · FAQ                           │
├──────────────────────────────────────────┤
│  FINAL CTA (massive headline)            │
├──────────────────────────────────────────┤
│  Footer                                  │
└──────────────────────────────────────────┘
```

Two new sections are added (**Proof**, **Testimonials**, **FAQ**) — keep them lean, they earn their place.

---

## 4. Ambient Background — Make the Canvas Breathe

### 4.1 Visual

Three radial glows already exist. Upgrade to:

1. **Glow A — Violet** (`#785BFF`, 55% alpha): top-left, 960×720, blur 140px.
2. **Glow B — Emerald** (`#34D399`, 35% alpha): center-left, 720×620.
3. **Glow C — Indigo** (`#6366F1`, 45% alpha): bottom-right, 640×520.
4. **NEW Glow D — Cyan** (`#22D3EE`, 25% alpha): mid-right, 480×420 — only appears at scroll progress 30–80%.

### 4.2 Motion

- Glows **drift** on scroll (already wired) — keep `useTransform(scrollYProgress, [0,1], [0, ±240])`.
- **NEW:** Each glow also independently **breathes** — `scale: [1, 1.08, 1]` over 12s, infinite, easeInOut. Each glow offset by 4s so they pulse out of phase.
- **NEW:** Add a single very slow `rotate: [0, 360]` over 90s on Glow A (just enough that you'd never see it move staring directly).

### 4.3 Dot grid

Existing `radial-gradient(rgba(255,255,255,0.8) 0.5px, transparent 0.5px) 3px 3px` at 4.5% opacity is good.
**NEW:** Add a **subtle mask** so the dots fade in/out across two horizontal "bands" as you scroll — creates the impression of moving through space. Mask: `linear-gradient(180deg, transparent 0, black 20%, black 80%, transparent 100%)`.

### 4.4 Film grain

Add an absolutely-positioned SVG noise overlay at `mix-blend-mode: overlay`, 8% opacity, fixed. This is the single biggest "premium tell" upgrade — it kills the digital flatness instantly.

```html
<svg style="position:fixed;inset:0;width:100%;height:100%;opacity:0.08;mix-blend-mode:overlay;pointer-events:none;z-index:1">
  <filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2"/></filter>
  <rect width="100%" height="100%" filter="url(#n)"/>
</svg>
```

---

## 5. Section-by-Section Specification

> Format for each section: **(A) Copy upgrade** — phrasing in DocSense voice. **(B) Layout** — what the reader sees. **(C) Hero motion** — the one thing that loops/animates. **(D) Interactions** — what happens on hover / scroll / click.

---

### 5.1 NavIsland — Floating capsule

**(A) Copy** — keep `DocSavvy` wordmark. Nav links: `Product` · `How it works` · `Pricing` · `Customers`. CTA stays `Start free`.

**(B) Layout** — Same fluid pill, top-center, fixed.

**(C) Hero motion** —
- On scroll past 80px: pill **shrinks** from 100% → 92% width, the brand gradient softly **bleeds** behind the wordmark for 1px-of-color.
- Spring: `stiffness: 220, damping: 28`.
- Backdrop-blur intensifies: `12px → 24px`.

**(D) Interactions** —
- Each nav link has a **magnetic hover** — within 60px, the link tracks the cursor at 18% strength.
- Underneath each link, a 2px capsule background materializes on hover via `layoutId="navIndicator"` (Framer shared layout) — so the highlight slides smoothly from link to link.
- The CTA `Start free` button has a permanent ambient shimmer (hairline white sweep, 6s loop) and a `+1px Y` lift on hover with a soft purple glow growing under it.
- Logo mark on hover: the gradient slowly **rotates** through its hue over 1.2s.

---

### 5.2 HERO — "Stop filing. *Just* ask."

This is the make-or-break section. Get this right and the rest is gravity.

**(A) Copy** — keep the current eyebrow + headline. Refresh the subhead in DocSense voice:

> **Eyebrow:** `THE END OF PAPER CHAOS`
> **H1:** `Stop filing. Just ask.`
> **Subhead (NEW):** `One quiet AI vault for every receipt, contract, prescription, and invoice you'll ever own. Snap it, email it, drop it in — DocSavvy reads, files, and remembers. Then you ask, in any language, and the answer's already waiting.`
> **CTAs:** `Start free — no card` · `Watch the 90-second demo`
> **Microcopy:** `FREE FOREVER · 100 DOCUMENTS · NO CREDIT CARD`

**(B) Layout** — Identical structure to current: eyebrow → H1 → subhead → CTAs → microcopy → hero chat demo. The chat demo card ("docsavvy.app / ask") sits centered below.

**(C) Hero motion — the entrance choreography**

Timeline (T=0 is page load):

| T (ms) | Element | Animation |
|---|---|---|
| 200 | NavIsland | slides down from `-20px`, fades in (1000ms, EASE_OUT_EXPO) |
| 350 | Eyebrow pill | fadeUp + blur clear (700ms) |
| 480 | H1 line 1 (`Stop filing.`) | per-word fade up + blur (each word offset 60ms) |
| 800 | Italic word (`Just`) | the **italic word does an extra micro-rotation** -3deg → 0 + scale 0.92 → 1 |
| 920 | H1 line 2 (`ask.`) | fade up |
| 1100 | Subhead | fade up, 950ms |
| 1500 | CTAs | fade up, plus the primary CTA's purple glow **swells in from 0%** |
| 1700 | Microcopy | fade up |
| 1900 | Hero demo bezel | scale 0.96 → 1, opacity, blur, Y +60 → 0, 1400ms cinematic |
| 2900 | Inside demo: typing begins | 30ms/char typing |

**(D) Interactions**

1. **Cursor-tracked spotlight** — A subtle radial brightness follows the cursor across the hero (max 280px radius, 6% white). Implemented with a `pointermove` handler updating CSS `--mx`/`--my` on the section, used by `radial-gradient(circle at var(--mx) var(--my), white 0%, transparent 60%)` overlay at 6% opacity.

2. **Italic-word watercolor** — The serif italic words (`Just`, etc.) get a *very slow* watercolor wash behind them — a soft violet → cyan gradient at 8% opacity, scale 1.4, blur 60px, that drifts horizontally over 14s, infinite. Adds richness to that one accent.

3. **Hero demo card — the loop**
   - The chat demo currently runs once. Make it a **3-stage cyclic story** that loops every 14 seconds:
     - **Stage 1 (4s):** Type "Find my tax return from last year and tell me the total income" → answer (already exists).
     - **Stage 2 (5s):** Erase, type "Show me every receipt over $200 from March" → answer reveals 3 receipt cards stacked with totals.
     - **Stage 3 (5s):** Erase, type "Quel était mon loyer en janvier?" (French) → French answer with the language flag chip swapping in real-time.
   - Between stages: **300ms backspace effect** (chars deleted right-to-left) before re-typing.
   - Each stage's answer cards animate in with **stagger 80ms, blur clear, Y +12 → 0**.
   - The sidebar's `Ask anything` row keeps a faint pulsing border throughout.
   - Citation chips pop in with a **spring scale 0.6 → 1**.

4. **Demo card cursor parallax** — 3° tilt max, sidebar moves −4px parallax, chat content +0px, answer chips +8px. Sets the entire bezel as a "real" floating object.

5. **Demo card hover-zone trick** — When hover enters the bezel, an extra `box-shadow: 0 60px 120px -40px rgba(139,92,246,0.55)` blooms in over 320ms. When it leaves, the bezel **subtly rocks once** (rotateX -1° → 1° → 0°) like a leaf settling.

6. **CTA primary** — Already has `boxShadow` purple-tint. Add:
   - On hover: the purple glow **doubles** in radius and the arrow does a 4px outward dash, then springs back.
   - On press: scale to 0.97 with haptic-style spring (stiffness 400, damping 26).

7. **Watch demo** — On hover: the play triangle inside the dot rotates 360° in 600ms. On click: opens a lightbox (out of scope for this brief — design Phase 2).

---

### 5.3 TRUST STRIP — "It shows up however your paperwork does"

**(A) Copy** — Keep label `IT SHOWS UP HOWEVER YOUR PAPERWORK DOES`. Connectors: Upload, Camera, Gmail, Outlook, Dropbox, OneDrive, **NEW: WhatsApp**, **NEW: AirDrop**, **NEW: iCloud**.

**(B) Layout** — Single horizontal row of pill connectors, centered. On mobile, two-row wrap.

**(C) Hero motion**

- The whole row enters with **stagger 60ms**.
- After entrance, the row slowly **drifts horizontally** with a 0.5px-amplitude breath — barely perceptible, infinite, 18s loop.
- Above the row, a thin animated horizontal hairline (1px, 280px wide, brand gradient) **slides left → right → left** under the section label, 8s loop, looping infinitely. This signals "active connection".

**(D) Interactions**

1. **Connector hover** — Pill brightens (`bg-white/[0.08]`), and a 1px violet ring expands behind it (scale 1 → 1.15, opacity 0.4 → 0). Spring `stiffness: 240, damping: 22`.
2. **Connector hover** also makes the icon **gain its native brand color** for 500ms (Gmail → red, Dropbox → blue, etc.) by transitioning `color` from white/55 to the brand. Reverses on mouse-leave.
3. **NEW: When hovered, a live preview tooltip** floats above the pill: a tiny mocked notification card showing "📥 New email · invoice-march.pdf" or similar. Spring in, 8px Y offset, 220ms. Helps the visitor *imagine* the connector working.

---

### 5.4 SECTION 01 · INGEST — "However your papers show up, *we're* already there."

**(A) Copy upgrade** —
> **Eyebrow:** `01 · HOW IT ARRIVES`
> **H2:** `However your papers show up, we're already there.`
> **Lead (DocSense voice, NEW):** `Documents arrive in chaos — Gmail at 2am, a CVS receipt at the checkout, a lease in your dad's iCloud, a tax form in actual mail. DocSavvy meets every channel where it lives. Connect once. Forget about it. We handle the rest before you've put your phone down.`

**(B) Layout** — Two-column grid inside the bezel.
- Left (4/12): Vertical list of 4 source cards (Gmail, Dropbox, Camera, Upload).
- Right (8/12): A "processing pipeline" panel with 4 queue rows showing live status (READING / FILING / LEARNING / READY).

**(C) Hero motion — *the conveyor belt***

This is the section's signature visual.

1. **Live source cards** (left column) — Each has its own pulsing accent dot in its corner (color matches the brand: Gmail #EA4335, Dropbox #0061FF, Camera #A78BFA, Upload #34D399). Pulse: 1.8s loop.

2. **Particle stream** — Between left cards and the pipeline panel, a continuous animated **particle stream** flows: small 4×4px squares (representing documents) emerge from each source card's right edge and travel in a smooth Bezier curve into the pipeline panel. Each particle:
   - Has a tiny icon glyph (mail, image, doc) at 70% opacity.
   - Travels over 2.4s, eased.
   - Fades in at 10% of journey, fades out at 95%.
   - One particle per source per 1.6s (out of phase).
   - Small box-shadow glow in the source's brand color.

3. **Pipeline rows** — Each queue row shows a progress bar that fills based on `stage` (extract → classify → embed → done). Currently fills once on mount; **make it a continuous loop**:
   - Every 6 seconds, reset all rows and re-fill them sequentially.
   - When a row completes (`done`), a tiny **green checkmark spring-pops** (scale 0 → 1.4 → 1, 400ms).
   - The row that just completed gets a 280ms rim-light (white border at 25% opacity that fades out) — celebrates the moment.

4. **`LIVE` indicator** — green pulse dot already exists. Keep.

**(D) Interactions**

- **Hover a source card** (left) — Its associated pipeline row in the right panel **lights up** with a matching colored border (1px, brand color, 60% opacity). Connecting line between them animates a brighter pulse.
- **Hover a pipeline row** — A small tooltip floats up: `Reading every word · 3.2s avg`. The progress bar's fill momentarily speeds up to 100% (preview).
- **Cursor parallax** on the whole bezel: 3° tilt; left column moves +6px Z, right column 0.

---

### 5.5 SECTION 02 · UNDERSTAND — "It actually *reads* your documents."

**(A) Copy upgrade** —
> **Eyebrow:** `02 · WHAT IT SEES`
> **H2:** `It actually reads your documents.`
> **Lead (DocSense voice, REFRESHED):** `No filename guesses. No keyword hacks. DocSavvy reads each page the way a brilliant assistant would — picking out the dates, the amounts, the sender, the purpose — and writing you a one-line summary so you know exactly what something is before you open it.`

**(B) Layout** — Already strong: paper preview on left (5/12), "fields found" reveal panel on right (7/12).

**(C) Hero motion — *the OCR sweep***

1. **The paper itself.** Make it look real. Add:
   - A subtle paper texture (a noise SVG mask at 6% opacity).
   - A faint top-edge curl shadow.
   - Page number `1 / 4` in tiny type bottom-right.

2. **OCR scan beam** (already exists — upgrade it):
   - Currently a vertical violet gradient sweeping top → bottom every 2.6s.
   - **NEW:** Add **horizontal scan lines** that draw left → right *through* the document text as the beam passes — 40% opacity violet hairlines that fade after 600ms. Creates the impression of OCR actively parsing.
   - Inside the document, simulate text "lighting up" as the beam crosses it: each text bar transitions from `bg-black/60` → `bg-violet-500/80` → `bg-black/60` over 800ms.

3. **Field extraction reveal** (right column) — Currently fields stagger in. **Upgrade:**
   - Each field's value first appears as a **monospaced ghost** (white at 30%) that "resolves" character-by-character into the real value over 400ms, like the AI is *writing* it as it reads.
   - The `CONFIDENCE` bar fills last (already wired). When it reaches 98%, it **pulses once** (scale 1.04 → 1) and a tiny `verified` checkmark slides in.
   - Numbers in `AMOUNTS` ($72,400.00 etc.) **count up** from $0 to their final value over 1.2s with a count-up animation.

**(D) Interactions**

1. **Hover a text region in the document** — The corresponding field on the right **glows** (border highlights to violet, scale 1.02). Establishes the link between input ↔ extracted output.
2. **Hover a field on the right** — The corresponding text region in the document gets a violet **bracket overlay** — like a search highlight box materializing around the source text. 200ms fade in.
3. **Click a field** — Copies value to clipboard, shows toast: `Copied · $72,400.00`. Confirms the values are *real* and pluckable.
4. **Cursor parallax** — 4° tilt; document at +12px Z (foreground), fields at 0px.

---

### 5.6 SECTION 03 · ORGANIZE — "Never name *another* folder."

**(A) Copy upgrade** —
> **Eyebrow:** `03 · WHERE IT GOES`
> **H2:** `Finally. Never name another folder.`
> **Lead (DocSense voice, REFRESHED):** `Every document finds its own home the second it lands. Taxes with taxes. Receipts with receipts. Medical with medical. You never drag, you never rename, you never click "New Folder" again. Wrong guess? Two taps, and it learns the rule for life.`

**(B) Layout** — Strong already: incoming pill at top → routing fan-out → 13-tile category grid.

**(C) Hero motion — *the auto-filer***

This loops every ~6 seconds and tells the same story with a different document each cycle:

| Cycle | Doc | Destination |
|---|---|---|
| 1 | `tax-return-2024.pdf` | Tax (amber) |
| 2 | `cvs-receipt-march.pdf` | Receipts (orange) |
| 3 | `mri-report.pdf` | Medical (blue) |
| 4 | `apartment-lease.pdf` | Legal (rose) |
| 5 | `paystub-april.pdf` | Employment (violet) |

Sequence (~5s per doc):

1. **0.0s** — Incoming pill drops in from above with a small bounce, sweep shimmer plays.
2. **0.4s** — Five SVG paths illuminate from the pill toward 5 candidate categories (each a different color, 60% opacity).
3. **0.9s** — Four paths **fade out**, leaving only the chosen one. The chosen path's stroke does a `pathLength: 0 → 1` draw-in animation in the destination's brand color (1.1s).
4. **1.6s** — The incoming pill **glides** along that path into the destination tile. As it arrives:
   - Tile **scales to 1.06**, gains a colored ring + glow.
   - Tile's count number ticks up by +1 with a flip animation.
   - A **tiny sparkle particle burst** (3–5 dots in tile's brand color) explodes outward, fades in 800ms.
5. **2.4s** — Tile settles back to 1.0 over 600ms.
6. **3.0s** — Pause / breathe. Tile keeps a subtle ambient glow.
7. **4.5s** — Reset for next cycle.

**(D) Interactions**

1. **Hover a category tile** — Tile lifts (Y -3px), a faint vertical hairline runs from top → bottom of the tile (drawing through), and a tooltip shows: `Banking · 31 documents · last added 2h ago`. Tooltip shows a stack of 3 tiny doc thumbnails.
2. **Click a tile** — Tile expands inline into a "preview drawer" showing a 2×3 grid of the most recent doc thumbnails inside that category, with file names. 320ms expansion. Click again to collapse. (Optional Phase 2 — designer can prototype.)
3. **Hover the incoming pill** — Time scrubs: the routing slows down so you can see the decision happen.
4. **Cursor parallax** on bezel: 3° tilt, paths and tiles parallax at slightly different depths.

---

### 5.7 SECTION 04 · RETRIEVE — "Ask it the way you'd ask a *friend*."

**(A) Copy upgrade** —
> **Eyebrow:** `04 · HOW YOU FIND IT`
> **H2:** `Ask it the way you'd ask a friend.`
> **Lead (DocSense voice, REFRESHED):** `Forget folder trees. Forget exact filenames. Forget the words you used. Ask "last year's rent receipts" or "that thing from the doctor in Spanish" — DocSavvy understands meaning *and* keywords at the same time, and lays the right answer at the top. Every time. In 38 milliseconds.`

**(B) Layout** — Three-column hybrid search demo (semantic / keyword / fused) with snippet preview at bottom.

**(C) Hero motion — *the fusion***

This is the most cerebral demo on the page — sell the *intelligence*.

1. **Search query** types in: `show me proof of income for 2024` (already wired). Cursor blinks.
2. **38ms latency** — A monospace counter under the search bar counts up `0 → 38ms` over 38ms (yes, real-time), with a tiny lightning bolt icon. Sells speed.
3. **Filter chips** (`Taxes`, `2024`, `Income`) **spring in** sequentially — each starts at scale 0.6, springs to 1 with bounce. Subtitle types in: `· picked out from what you asked`.
4. **The two analytical columns** (`BY MEANING`, `BY KEYWORDS`) populate in parallel — each row drawing in with a draw-on progress bar.
5. **The fusion moment** — After both columns are populated, animated SVG arcs **leap from each row in column 1 and column 2 over to the matching row in column 3** (the answer column). Arcs are violet/emerald hairlines that draw on, then fade out 600ms after meeting at the answer.
6. **Answer column rows** — Each row's confidence bar fills, score number counts up.
7. **Snippet preview** at bottom — fades in last (1.1s delay). Highlighted spans (`$72,400.00` etc.) **pulse once** when revealed.
8. **Loop** — entire sequence resets every 12s with a different query each cycle:
   - "show me proof of income for 2024"
   - "all my health stuff from last year"
   - "everything from the city council"

**(D) Interactions**

1. **Hover a result row** — Snippet at bottom *swaps* to that document's preview snippet. The rest of the column rows dim to 60%. Active row's confidence bar grows to full and back.
2. **Click search bar** — Bar gains a violet ring, the placeholder erases, and a soft suggestion list drops below (`💡 Try: "what did I spend on dining in March?"`). Pure visual — non-functional in this brief but designer should mock it.
3. **Hover snippet highlights** — Mark element scales to 1.05 with brand-color glow.
4. **Cursor parallax** — 3° tilt; columns parallax at staggered depths so the trio feels like cards in space.

---

### 5.8 NEW SECTION 05 · PROOF — Metrics ribbon

A full-width section that pauses the demos and gives the reader **hard numbers** to feel the product's scale.

**(A) Copy** —
> **Eyebrow:** `05 · WHAT IT'S DONE`
> **H2:** `Numbers don't lie. Neither do *we*.`
> **Lead:** `Across every vault we power, this is what DocSavvy does on a quiet Tuesday.`

Four metric cards (in a row, 1×4 desktop, 2×2 tablet, 1×4 mobile):

| Number | Label |
|---|---|
| **3.2M** | Documents read this month |
| **38ms** | Average answer latency |
| **96.4%** | Auto-filing accuracy |
| **57** | Languages spoken |

**(B) Layout** — `bezel-glow` outer, `bezel-inner` inner with 4 cards separated by hairlines. Each card has a tiny brand-tinted icon, a giant number, a label below.

**(C) Hero motion**

- On scroll into view, each number **counts up** from 0 to final value over 1.6s, easeOutExpo. The decimal/percent symbols pop in at the end with a tiny spring.
- Subtle **rolling odometer** effect on each digit (each digit slides up its own digit-strip column, like vintage flip clocks).
- Around the bezel: the `bezel-glow` conic-gradient outline rotates infinitely — only on this section to mark it as "the proof".

**(D) Interactions**

- Hover a metric card: the giant number **pulses brand color** (3.2M → violet, 38ms → cyan, 96.4% → emerald, 57 → amber). Card lifts Y -2px.

---

### 5.9 MULTILINGUAL STRIP — "It speaks *your* language."

**(A) Copy upgrade** —
> **Eyebrow:** `WHEREVER YOU ARE`
> **H3:** `It speaks your language.`
> **Lead (DocSense voice, REFRESHED):** `Mortgage in English. Tax return in French. Doctor's note in Spanish. Utility bill in Portuguese. It doesn't matter. DocSavvy reads more than 50 languages natively — no clumsy translation step, no meaning lost. Ask in your language, get the answer back the same way.`

**(B) Layout** — Same two-col bezel: copy left, language pill cloud right.

**(C) Hero motion — *the language carousel***

- Language pills **fade in with a stagger 50ms cascade** (already wired).
- After they're in, **each pill independently breathes** — its native greeting (`Bonjour`, `你好`, etc.) gently fades out and **swaps to a different word in the same language** every 4 seconds (e.g., `Bonjour` → `Merci` → `Bonsoir` → `Bonjour`). Cycle out of phase across pills.
- Beneath the pill cloud, a thin animated **typing line** in monospace shows a rolling sentence translation:
  ```
  "What's my rent?" → "¿Cuánto pago de alquiler?" → "Quel est mon loyer?" → "我的房租是多少?"
  ```
  Each translation **types in** char by char, holds 2s, then erases and types the next. Infinite loop. Sells multilingual viscerally.

**(D) Interactions**

- **Hover a language pill** — The native greeting **morphs** into the English equivalent for 1.5s before reverting (`Bonjour` → `Hello` → `Bonjour`). Pill ring brightens to violet.
- Click a pill — A confetti burst in the pill's cultural color (TBD by designer).

---

### 5.10 NEW SECTION 06 · TESTIMONIALS — Vertical marquee, two columns

Make the page feel **inhabited**. People said yes to this.

**(A) Copy** —
> **Eyebrow:** `06 · WHAT PEOPLE SAY`
> **H2:** `Built for the *anxiously* organized.`
> **Lead:** `From freelancers tracking 200 receipts a month to families managing five years of medical history — DocSavvy is the quietest tool they own.`

Six quotes (designer can finalize):

1. *"I haven't typed a filename in six months. I genuinely don't know how I lived before."* — **Nina K.**, freelance designer
2. *"My accountant asked for last year's W-2. Twelve seconds later, sent."* — **Marcus T.**, software engineer
3. *"Every medical record for my mom, in one place, in two languages."* — **Sofia R.**, family caregiver
4. *"It found a $640 reimbursement I'd forgotten about. The app paid for itself in week one."* — **James L.**, small business owner
5. *"I scan a receipt with one thumb in the parking lot. By the time I'm home, it's filed."* — **Priya S.**, mom of three
6. *"It just… reads. Like a real assistant who never sleeps."* — **Daniel A.**, lawyer

**(B) Layout** — Two vertical columns of quote cards. Left column scrolls **up** infinitely, right column scrolls **down** — both at ~30s/loop. Cards hover-pause on mouse-enter.

**(C) Hero motion**

- Standard `marquee` infinite loop (use `transform: translateY` keyframes; duplicate the list 2× to loop seamlessly).
- Each card: glass-card surface, hairline border, name + role + tiny avatar.
- The whole testimonial section is **masked top-and-bottom** with vertical fades (`mask-image: linear-gradient(180deg, transparent 0, black 12%, black 88%, transparent 100%)`) so cards fade in/out at the edges.

**(D) Interactions**

- **Hover a card** — Both columns **pause**. Hovered card lifts Y -4px, gains a violet ring + glow. Other cards dim to 50%.
- **Hover within section but not on a card** — Both columns slow to 30% speed.
- Cursor parallax on the whole testimonial bezel: 2° tilt.

---

### 5.11 PRICING — "Start free. *Stay* free if you like."

**(A) Copy** — keep current. Refine each tier:

> **Starter — $0 forever**
> *The free plan that never ends.*
> - 100 documents to play with
> - Ask anything, as often as you want
> - Phone camera + drag-and-drop
> - Gmail and Dropbox, connected
> - The same smart search as Pro

> **Pro — $9 / month** ★ MOST PICKED
> *When your paper life gets real.*
> - Every document you'll ever own
> - All 6 sources — Outlook + OneDrive too
> - Your files jump the queue
> - One-click tax-season export
> - Nudges before anything expires

> **Household — $19 / month**
> *One vault. Everyone under your roof.*
> - Everything in Pro
> - Bring up to 4 people in
> - You choose who can see what
> - A shared history of every action
> - Download everything, any time

**(B) Layout** — Three cards, middle one elevated -8px and ringed.

**(C) Hero motion**

- Cards enter with stagger 120ms.
- The middle (Pro) card has a **slow ambient gradient sweep** behind it — `bezel-glow` style (conic-gradient rotates 90s/loop) — only on this card.
- The price `$9` on the Pro card has a faint **chromatic-aberration shimmer** (offset cyan/magenta layers ±0.5px) — a luxe typography flourish.

**(D) Interactions**

- **Card hover** — Lifts Y -6px, ring intensifies.
- **Hover Pro card** — The conic-gradient sweep speeds up 2×.
- **Hover any feature line** — A tiny `i` info-circle materializes at the right; click reveals an inline expansion with one extra sentence of detail (e.g., `One-click tax-season export → "Filtered to your tax category, exported as a single ZIP with cover sheet"`). 220ms expansion.
- **Toggle (NEW): annual / monthly** — A small pill toggle above the cards: `Monthly / Annual (save 20%)`. On toggle, prices count down from current to discounted with the odometer roll.

---

### 5.12 NEW SECTION 07 · FAQ

**(A) Copy** —
> **Eyebrow:** `07 · STILL WONDERING`
> **H2:** `Everything you'd ask before you trust us.`

Six questions. Use this exact phrasing:

1. **Is it secure?**
   *Bank-grade encryption at rest and in transit. We never train on your documents. Delete your vault any time — it's gone in seconds.*
2. **What happens if it gets a category wrong?**
   *Two taps and it learns forever. The next time it sees anything similar, it remembers what you'd want.*
3. **Can I export everything?**
   *Yes. One click, any time, any plan. Your documents are yours. Always.*
4. **Does it work with my old documents?**
   *Drop a folder, an inbox, a Dropbox — even 10,000 files. DocSavvy reads them all overnight. Wake up to a sorted vault.*
5. **What languages does it understand?**
   *Over 50, natively. From English to Hindi. From Mandarin to Arabic. Ask in any of them, get the answer back the same way.*
6. **What if I cancel?**
   *Two clicks. Your free 100-doc Starter plan keeps working. We never hold your files hostage.*

**(B) Layout** — Two columns of accordion items, hairline-divided.

**(C) Hero motion**

- Each FAQ item enters with fadeUp.
- Accordion expand: the answer height eases from 0 → auto over 320ms `EASE_IO`. Plus the answer text **fade-blurs in** (opacity 0 + blur 6px → 1 + blur 0) over 480ms.
- The chevron icon rotates 0 → 90° smoothly.

**(D) Interactions**

- Hover an FAQ row — chevron lifts 2px, text gets a subtle ` ` (3% white) background.
- Only one FAQ open at a time per column? Designer's call — recommend yes.

---

### 5.13 FINAL CTA — "Stop searching. *Start* asking."

**(A) Copy** — keep current. Tighten:

> **Eyebrow:** `YOUR PAPER CHAOS ENDS HERE`
> **H2:** `Stop searching. Start asking.`
> **Lead:** `Three minutes to set up. Your first answer before your coffee cools. No credit card. No commitment. No catch.`
> **CTAs:** `Claim your free vault` · `See a quick walkthrough →`

**(B) Layout** — Centered, max-width 1040px. A radial violet glow behind it (already wired).

**(C) Hero motion — *the cinematic finish***

- Headline enters per-word from below with stagger 80ms, blur clear.
- The italic `Start` does an extra serif flourish — letter-spacing tightens from `0.08em` to `0`, and a single hairline underline draws under it L→R over 700ms (220ms after word arrives).
- CTA button enters with a slow purple **bloom** behind it — radial-gradient grows from 0 → 80% radius over 1.4s.
- Background radial-gradient **breathes** (scale 1 → 1.04 → 1, 8s loop).

**(D) Interactions**

- CTA hover: the bloom doubles, button lifts 2px, the inner arrow detaches (translates +6px) then re-attaches.
- Long hover (>1.5s): tiny floating `Start free →` pill ghosts appear around the cursor like benign moths. Easter-egg-y but on-brand.

---

### 5.14 FOOTER

Keep current structure. Two motion adds:

1. **`All systems nominal`** — green pulse dot already exists. Add a hover state that swaps it to `99.98% uptime · last 30 days` for 2s, then reverts.
2. The `DocSavvy` wordmark in footer: hover does the **logo gradient rotate** mentioned in §5.1.
3. Footer links use the same magnetic hover from the nav.

---

## 6. Scroll Choreography Master Map

How sections hand off to one another. Use IntersectionObserver thresholds (Framer's `viewport: { margin: "-12%" }` already does this).

| Scroll % | Visible | Ambient state |
|---|---|---|
| 0 – 8 | Hero entry | Glows static-ish; ambient row drift starts |
| 8 – 16 | Hero demo loops cycle 1 | First glow tilts left |
| 16 – 24 | Trust strip | Connector tooltips primed |
| 24 – 36 | Ingest | Particle stream active; left glow drifts down |
| 36 – 50 | Understand | OCR sweep active; cyan glow appears (Glow D) |
| 50 – 62 | Organize | Auto-filer cycles; emerald glow surges |
| 62 – 74 | Retrieve | Fusion arcs animate; indigo glow surges |
| 74 – 80 | Proof metrics | All glows dim 30%; bezel-glow rotates only here |
| 80 – 86 | Multilingual | Carousel + typing line active |
| 86 – 92 | Testimonials | Marquee active |
| 92 – 96 | Pricing | Pro card glow active |
| 96 – 100 | FAQ + Final CTA | All glows brighten +10%; bloom blooms |

**Section transitions** — Between every two sections, add a 96px "breath" — pure background, no content. Reader's eyes get to rest. This is where premium sites cheat that's worth borrowing.

---

## 7. Micro-interactions Library

Standardize these so every component speaks the same body language.

### 7.1 Button — primary

```
Resting:        bg-white, text-#050505, soft purple shadow
Hover:          shadow doubles, +1px Y, arrow capsule slides +2px X
Press:          scale 0.97, shadow halves
Loading state:  arrow → spinner, label dimmed, shimmer overlay
Success state:  arrow → check, button background pulses emerald 320ms
```

### 7.2 Button — ghost

```
Resting:        border-white/15, bg-white/[0.04]
Hover:          bg-white/[0.08], 1px violet ring expands behind (then fades)
Press:          scale 0.98
```

### 7.3 Chip / pill

```
Resting:        small, hairline border
Hover:          +1px Y, brand color border gains 10% saturation
Click:          scale 0.94 → 1.06 → 1 (spring bouncy)
```

### 7.4 Card / bezel

```
Resting:        bezel + bezel-inner, depth-shadow
Hover (cursor):  3° max tilt, inner parallax, glow bloom underneath
Click:          scale 0.99 (very subtle)
```

### 7.5 Toast / notification (NEW)

When copy or success events fire (e.g., copying a value):
- Slides up from bottom-right, 320ms.
- 4-second auto-dismiss with progress bar.
- Glass-card surface, brand violet accent.

### 7.6 Tooltip (NEW)

- Spring in (`stiffness: 280, damping: 22`) Y -4px.
- 8px arrow notch.
- Glass-card with hairline.
- Auto-position (above by default, flip below if cropped).

### 7.7 Cursor follower (OPTIONAL — designer's call)

A subtle 16×16px circle outline that follows the cursor across the entire page, scales 1.6 on hoverable elements, scales 0.6 on text-selectable. Adds another layer of premium polish. **Skip on mobile.**

---

## 8. Responsive Behavior

| Breakpoint | Behavior |
|---|---|
| ≥ 1280px | Full design as specified |
| 1024–1279 | Reduce H1 to `clamp(2.4rem, 6vw, 5.5rem)`; demos keep full height |
| 768–1023 | Two-column sections collapse to single column with copy stacked above demo. Sticky copy disabled. Cursor parallax disabled. |
| 480–767 | Trust strip wraps 2 rows. Pricing cards stack. Testimonials becomes 1 column, vertical scroll. |
| < 480 | All cinematic motion preserved but durations cut by 30% to feel snappier on slower devices. Particle counts halved. |

---

## 9. Performance Budget

- All ambient loops use `transform` + `opacity` only (GPU). **Never animate `top/left/width/height`.**
- Particle streams: max 12 concurrent particles in DOM at any time.
- Pause all infinite loops when their section is **off-screen** (`useInView({ amount: 0 })`).
- Defer heavy SVG filters (`feTurbulence`) — pre-compose noise as a static PNG/AVIF.
- Lazy-load testimonials section (it has a loop of cards) — render only when within 200px of viewport.
- Aim for **< 50ms scroll handler cost**, **< 16ms paint** on mid-range laptop. Use `requestAnimationFrame` throttling for cursor parallax.

---

## 10. Accessibility

- `prefers-reduced-motion: reduce` → as detailed in §2.6. Every loop must collapse.
- Color contrast: all body text ≥ AA. Mono micro-labels ≥ 11px even at 30% opacity (use `font-feature-settings: "ss01"`).
- All interactive elements: 44×44px tap target on mobile, focus-visible 2px violet ring.
- Decorative animations: `aria-hidden="true"` and `pointer-events: none`.
- Live regions for the typing-loop demo so screen readers don't get spammed (`aria-live="off"` on the chat output).
- Skip-to-content link in nav for keyboard users.

---

## 11. Asset Checklist for Designer

- [ ] Hero noise / film grain SVG (or a 1024×1024 noise tile).
- [ ] 9 connector logo glyphs (Gmail, Outlook, Dropbox, OneDrive, Camera, Upload, WhatsApp, AirDrop, iCloud) in a single white-line set + brand-color set.
- [ ] 6 testimonial avatars (illustrated or initials in glass-card style).
- [ ] 4 metric icons for Proof section.
- [ ] Document mock illustrations for the 5 Organize cycles (tax return, CVS receipt, MRI report, lease, paystub).
- [ ] FAQ chevron + tooltip arrow SVGs.
- [ ] Cursor follower circle (optional).

---

## 12. Motion Designer Deliverables

1. **Lottie or Rive file** for the Hero chat demo's 3-stage loop (or React-only with Framer Motion — recommended).
2. **Lottie or Rive file** for the Organize auto-filer cycle (5 docs × 5s each).
3. **Lottie or SVG-animation** for the Retrieve fusion arcs.
4. **CSS keyframe pack** for ambient glows + film grain.
5. **Storybook entries** for each micro-interaction in §7.

---

## 13. The "Premium Tells" Checklist

Before shipping, verify the page has every one of these — they're what separate a designer-y page from a *premium* page.

- [ ] Film grain at 8% opacity, fixed, overlay blend.
- [ ] At least 3 ambient breathing loops on screen at any time (glows, marquees, pulsing dots).
- [ ] Every CTA has a *sub*-pixel-detail in its shadow (multi-layer with one inset highlight).
- [ ] At least one piece of typography uses character-by-character motion (the OCR-resolve trick in §5.5).
- [ ] At least one number counts up on scroll (Proof section).
- [ ] At least one element responds to cursor distance, not just hover (magnetic nav links).
- [ ] At least one piece of motion *only happens on second view* (e.g., the second scroll past Hero changes the demo's query — rewards the curious).
- [ ] All caps mono labels at 30% opacity in every section.
- [ ] At least one italic Instrument Serif word per section heading.
- [ ] No two demos animate the same way.

If 9 of 10 boxes tick, you've shipped premium.

---

## 14. The voice we're writing in

DocSense's lesson: **don't sell, demonstrate**. Every line of copy on this page should be:

1. **Confident, not boastful.** "Two clicks." not "Just two clicks!"
2. **Concrete, not abstract.** "$640 reimbursement" not "save money".
3. **About the reader's life,** not the product's features. "That shoebox of receipts." not "Multi-source ingestion."
4. **Punctuated by italic restraint** — Instrument Serif on one word per heading. The eye lingers on it. That word *is* the page.
5. **Math-honest.** "38ms" not "lightning fast". "96.4%" not "incredibly accurate". Numbers earn trust faster than adjectives.

If the headline can't fit on a coffee mug, it's too long.

---

> **Final note to the designer:** This document is the contract. If something in here can't be built in 5s of motion, simplify it. If something here can be built and you can imagine a *better* version, build that version and tell us why. The page must feel **calm** at rest and **alive** under attention. Keep the dark canvas sacred. Keep the violet rare enough that it feels like punctuation. Make the reader want to ask DocSavvy a question before they finish scrolling.
