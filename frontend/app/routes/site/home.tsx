import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Link, redirect } from "react-router";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/home";

/* ============================================================================
 * ROUTE CONFIG
 * ============================================================================ */

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  // Only the weights actually used on the page are requested.
  // `font-display: swap` means fallback text paints immediately — fonts swap in
  // once downloaded, so this stylesheet never blocks first contentful paint.
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500&family=Geist+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&display=swap",
  },
];

export function meta() {
  const title = "DocSavvy — The AI Document Vault for Everything You Own";
  const description =
    "Turn every PDF, scan, and email attachment into a searchable, AI-powered knowledge vault. Connect Gmail, Drive, and iCloud in two clicks — then ask questions and get cited answers in milliseconds.";
  const url = "https://docsavvy.app";
  const ogImage = `${url}/og-image.png`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "DocSavvy",
    applicationCategory: "ProductivityApplication",
    operatingSystem: "Web",
    url,
    description,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };

  return [
    { title },
    { name: "description", content: description },
    // Open Graph
    { property: "og:type", content: "website" },
    { property: "og:url", content: url },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:image", content: ogImage },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: "DocSavvy — AI Document Vault" },
    // Twitter Card
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: ogImage },
    { name: "twitter:image:alt", content: "DocSavvy — AI Document Vault" },
    // Canonical
    { tagName: "link", rel: "canonical", href: url },
    // JSON-LD structured data
    {
      "script:ld+json": jsonLd,
    },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) throw redirect("/dashboard", { headers });
  return Response.json(null, { headers });
}

/* ============================================================================
 * PAGE
 * ============================================================================ */

export default function Home() {
  return (
    <>
      <GlobalStyle />
      <Atmosphere />
      <Nav />
      <main className="ds-main">
        <Hero />
        <TrustStrip />
        <Ingest />
        <Understand />
        <Organize />
        <Retrieve />
        <Proof />
        <Multilingual />
        {/* <Testimonials /> */}
        <Pricing />
        <FAQ />
        <CTA />
      </main>
      <Footer />
    </>
  );
}

/* ============================================================================
 * GLOBAL STYLE — tokens, utilities, keyframes
 * ============================================================================ */

function GlobalStyle() {
  return (
    <style>{`
      :root {
        --canvas: #050505;
        --canvas-2: #0a0a0c;
        --canvas-3: #101014;
        --line: rgba(255,255,255,0.08);
        --line-2: rgba(255,255,255,0.14);
        --ink: #f6f6f7;
        --ink-2: #c8c8cf;
        --ink-3: #8a8a92;
        --ink-4: #5b5b63;

        --violet: #8b5cf6;
        --indigo: #6366f1;
        --cyan: #22d3ee;
        --emerald: #34d399;
        --amber: #fbbf24;
        --rose: #f87171;
        --sky: #60a5fa;

        --ease: cubic-bezier(0.16, 1, 0.3, 1);
        --t1: 180ms; --t2: 320ms; --t3: 700ms; --t4: 950ms; --t5: 1400ms;
      }

      html, body { background: var(--canvas); color: var(--ink); overflow-x: hidden; }
      body {
        margin: 0; min-height: 100vh;
        font-family: "Geist", ui-sans-serif, system-ui, -apple-system, sans-serif;
        font-feature-settings: "ss01", "cv11";
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
      }
      ::selection { background: rgba(139,92,246,0.35); color: #fff; }

      .ds-main { position: relative; z-index: 2; }
      .ds-main section { position: relative; padding: 140px 32px; }
      /*
       * FCP optimization — let the browser skip layout & paint for sections
       * that aren't on screen yet. The hero is excluded so it paints with the
       * first frame. contain-intrinsic-size gives each section a height
       * placeholder so the scrollbar/anchor links stay accurate.
       *
       * Desktop only: on mobile, momentum scroll + dynamic address bar +
       * tall stacked sections make 'content-visibility: auto' freeze
       * keyframe animations and break Reveal's scroll-position checks,
       * which is why the page looked static on phones.
       */
      @media (min-width: 901px) and (hover: hover) {
        .ds-main section:not(:first-child) {
          content-visibility: auto;
          contain-intrinsic-size: 1px 900px;
        }
      }
      .ds-main .container { max-width: 1200px; margin: 0 auto; }
      .ds-main .section-head { display: flex; flex-direction: column; gap: 18px; margin-bottom: 72px; max-width: 760px; }
      .ds-main .section-head h2 {
        font-size: clamp(40px, 4.6vw, 64px);
        line-height: 1.02; letter-spacing: -0.025em; font-weight: 500; margin: 0;
        color: var(--ink);
      }
      .ds-main .section-head p {
        font-size: 19px; line-height: 1.55; color: var(--ink-3); margin: 0; max-width: 560px;
      }

      .ds-serif { font-family: "Instrument Serif", "Times New Roman", serif; font-style: italic; font-weight: 400; }
      .ds-mono { font-family: "Geist Mono", ui-monospace, "SF Mono", Menlo, monospace; font-feature-settings: "ss01"; }
      .ds-label {
        font-family: "Geist Mono", ui-monospace, "SF Mono", Menlo, monospace;
        text-transform: uppercase; font-size: 11px; letter-spacing: 0.18em;
        color: var(--ink); opacity: 0.3; font-weight: 500;
      }

      .ds-grain {
        position: fixed; inset: 0; pointer-events: none; z-index: 60;
        opacity: 0; mix-blend-mode: overlay;
        background-image: url("data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPScyNDAnIGhlaWdodD0nMjQwJz48ZmlsdGVyIGlkPSduJz48ZmVUdXJidWxlbmNlIHR5cGU9J2ZyYWN0YWxOb2lzZScgYmFzZUZyZXF1ZW5jeT0nMC45JyBudW1PY3RhdmVzPScyJyBzdGl0Y2hUaWxlcz0nc3RpdGNoJy8+PGZlQ29sb3JNYXRyaXggdmFsdWVzPScwIDAgMCAwIDEgICAwIDAgMCAwIDEgICAwIDAgMCAwIDEgICAwIDAgMCAwLjcgMCcvPjwvZmlsdGVyPjxyZWN0IHdpZHRoPScxMDAlJyBoZWlnaHQ9JzEwMCUnIGZpbHRlcj0ndXJsKCNuKScvPjwvc3ZnPg==");
        animation: ds-grain-in 400ms 600ms ease-out forwards;
      }
      @keyframes ds-grain-in { to { opacity: 0.08; } }
      @media (prefers-reduced-motion: reduce) {
        .ds-grain { opacity: 0.08; animation: none; }
      }
      .ds-dotgrid {
        position: fixed; inset: 0; pointer-events: none; z-index: 1;
        background-image: radial-gradient(rgba(255,255,255,0.045) 1px, transparent 1px);
        background-size: 28px 28px; background-position: 0 0;
        -webkit-mask-image: radial-gradient(ellipse 90% 60% at 50% 30%, #000 35%, transparent 80%);
        mask-image: radial-gradient(ellipse 90% 60% at 50% 30%, #000 35%, transparent 80%);
      }
      .ds-glows { position: fixed; inset: 0; pointer-events: none; z-index: 0; overflow: hidden; }
      /*
       * FCP optimization — full-viewport blur(80px) gradients are the most
       * expensive paint on this page. We start them invisible and fade in
       * after the first paint so the hero text/CTA appear without the GPU
       * having to composite three giant blurred orbs at the same time.
       * The fade-in animation (ds-glow-in) leaves opacity at 0.5 via
       * fill-mode: forwards, then the per-orb breath animation takes over.
       */
      .ds-glow { position: absolute; border-radius: 50%; filter: blur(80px); opacity: 0; will-change: transform, opacity; }
      @keyframes ds-glow-in { from { opacity: 0; } to { opacity: 0.5; } }
      @media (prefers-reduced-motion: reduce) {
        .ds-glow { opacity: 0.4; animation: none !important; }
      }
      .ds-glow-a {
        width: 720px; height: 720px; left: -160px; top: -120px;
        background: radial-gradient(circle, rgba(139,92,246,0.55), transparent 60%);
        animation: ds-glow-in 600ms 250ms ease-out forwards, ds-breath-a 9s 850ms ease-in-out infinite;
      }
      .ds-glow-b {
        width: 640px; height: 640px; right: -120px; top: 280px;
        background: radial-gradient(circle, rgba(34,211,238,0.32), transparent 60%);
        animation: ds-glow-in 600ms 250ms ease-out forwards, ds-breath-b 11s 850ms ease-in-out infinite;
      }
      .ds-glow-c {
        width: 800px; height: 800px; left: 30%; bottom: -260px;
        background: radial-gradient(circle, rgba(99,102,241,0.4), transparent 60%);
        animation: ds-glow-in 600ms 250ms ease-out forwards, ds-breath-c 13s 850ms ease-in-out infinite;
      }
      @keyframes ds-breath-a { 0%,100%{transform:translate3d(0,0,0) scale(1);opacity:.5} 50%{transform:translate3d(40px,20px,0) scale(1.08);opacity:.65} }
      @keyframes ds-breath-b { 0%,100%{transform:translate3d(0,0,0) scale(1);opacity:.45} 50%{transform:translate3d(-30px,40px,0) scale(1.12);opacity:.6} }
      @keyframes ds-breath-c { 0%,100%{transform:translate3d(0,0,0) scale(1);opacity:.35} 50%{transform:translate3d(20px,-30px,0) scale(1.06);opacity:.5} }

      .ds-pill {
        display: inline-flex; align-items: center; gap: 8px;
        padding: 6px 12px 6px 8px; border-radius: 999px;
        background: rgba(255,255,255,0.04); border: 1px solid var(--line);
        font-family: "Geist Mono", monospace; font-size: 11px;
        letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink-2);
      }
      .ds-pill .ds-dot {
        width: 6px; height: 6px; border-radius: 999px;
        background: var(--emerald); box-shadow: 0 0 0 4px rgba(52,211,153,0.18);
      }

      .ds-btn {
        display: inline-flex; align-items: center; gap: 8px;
        padding: 13px 18px; border-radius: 10px;
        font-size: 14px; font-weight: 500; letter-spacing: -0.005em;
        border: 1px solid transparent; background: transparent; color: var(--ink);
        white-space: nowrap; cursor: pointer; font-family: inherit;
        transition: transform var(--t1) var(--ease), background var(--t2) var(--ease),
          border-color var(--t2) var(--ease), box-shadow var(--t2) var(--ease);
        text-decoration: none;
      }
      .ds-btn-primary {
        background: linear-gradient(180deg, #9b6cff, #7c4ef0); color: #fff;
        border-color: rgba(255,255,255,0.12);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,0.25),
          0 1px 0 rgba(0,0,0,0.4),
          0 8px 24px rgba(124,78,240,0.35),
          0 24px 60px rgba(124,78,240,0.18);
      }
      .ds-btn-primary:hover {
        transform: translateY(-1px);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,0.3),
          0 1px 0 rgba(0,0,0,0.4),
          0 12px 30px rgba(124,78,240,0.45),
          0 30px 80px rgba(124,78,240,0.25);
      }
      .ds-btn-ghost {
        background: rgba(255,255,255,0.03); border-color: var(--line);
        color: var(--ink); backdrop-filter: blur(8px);
      }
      .ds-btn-ghost:hover { background: rgba(255,255,255,0.06); border-color: var(--line-2); }
      .ds-btn-tiny { padding: 8px 12px; font-size: 12.5px; border-radius: 8px; }

      .ds-surface {
        background:
          linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0)),
          var(--canvas-2);
        border: 1px solid var(--line); border-radius: 18px;
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,0.04),
          0 1px 0 rgba(0,0,0,0.4),
          0 30px 60px rgba(0,0,0,0.45);
      }

      .ds-reveal {
        opacity: 0; transform: translate3d(0,28px,0) scale(0.985);
        filter: blur(10px);
        transition: opacity var(--t4) var(--ease), transform var(--t4) var(--ease), filter var(--t4) var(--ease);
      }
      .ds-reveal.in { opacity: 1; transform: translate3d(0,0,0) scale(1); filter: blur(0); }

      /* keyframes used across sections */
      @keyframes ds-blink { 0%,49%{opacity:1} 50%,100%{opacity:0} }
      @keyframes ds-dotPulse { 0%,80%,100%{opacity:.25; transform:translateY(0)} 40%{opacity:1; transform:translateY(-2px)} }
      @keyframes ds-spin { to { transform: rotate(360deg); } }
      @keyframes ds-citeIn { from { opacity:0; transform: translateY(6px) scale(0.96); } to { opacity:1; transform: none; } }
      @keyframes ds-recentIn { from { opacity:0; transform: translateX(-6px); } to { opacity:1; transform: none; } }
      .ds-recent-fade > * { animation: ds-recentIn 420ms cubic-bezier(0.16,1,0.3,1) both; }

      @keyframes ds-flyDoc {
        0% { transform: translate3d(0, var(--ds-y0,0), 0) rotate(-2deg); opacity: 0; }
        8% { opacity: 1; }
        92% { opacity: 1; }
        100% { transform: translate3d(var(--ds-dx,800px), var(--ds-y1,0), 0) rotate(3deg); opacity: 0; }
      }
      @keyframes ds-flyParticle {
        0% { transform: translate3d(0,0,0); opacity: 0; }
        15% { opacity: 1; }
        100% { transform: translate3d(800px,0,0); opacity: 0; }
      }

      @keyframes ds-sweep { 0% { transform: translateY(0); } 100% { transform: translateY(360px); } }
      @keyframes ds-fieldPop { 0% { opacity:0; transform: translateY(4px) scale(0.96); } 100% { opacity:1; transform:none; } }

      @keyframes ds-dashPulse { 0%,100%{opacity:.4} 50%{opacity:1} }
      @keyframes ds-docFly {
        0%{opacity:0; transform: translateY(-8px) scale(0.96);}
        15%{opacity:1; transform: translateY(0) scale(1);}
        85%{opacity:1; transform: translateY(0) scale(1);}
        100%{opacity:0; transform: translateY(20px) scale(0.94);}
      }
      @keyframes ds-sparkle {
        0% { opacity:0; transform: translate(0,0) scale(0); }
        30% { opacity:1; }
        100% { opacity:0; transform: translate(var(--ds-sx), var(--ds-sy)) scale(1); }
      }

      @keyframes ds-dash { to { stroke-dashoffset: -200; } }
      @keyframes ds-chipIn { from{opacity:0; transform: translateX(8px);} to{opacity:1; transform: translateX(0);} }
      @keyframes ds-fusionPulse { 0%,100%{opacity:.5} 50%{opacity:1} }

      @keyframes ds-mUp { from { transform: translateY(0); } to { transform: translateY(-50%); } }
      @keyframes ds-mDown { from { transform: translateY(-50%); } to { transform: translateY(0); } }
      .ds-marquee:hover .ds-marquee-track { animation-play-state: paused; }

      @keyframes ds-rotate { to { transform: rotate(360deg); } }

      .ds-conveyor-arrow { display: none; }
      @keyframes ds-arrowDown {
        0% { transform: translateY(-4px); opacity: 0.4; }
        50% { transform: translateY(0); opacity: 1; }
        100% { transform: translateY(4px); opacity: 0.4; }
      }

      @media (max-width: 900px) {
        .ds-main section { padding: 96px 22px; }
        .ds-main .section-head { margin-bottom: 48px; gap: 14px; }
        .ds-main .section-head p { font-size: 17px; }
        .ds-trust-grid { grid-template-columns: repeat(3, 1fr) !important; }
        .ds-proof-grid { grid-template-columns: repeat(2, 1fr) !important; }
        .ds-price-grid { grid-template-columns: 1fr !important; }
        .ds-foot-grid { grid-template-columns: 1fr 1fr !important; }
        .ds-understand-grid, .ds-retrieve-grid, .ds-faq-grid { grid-template-columns: 1fr !important; gap: 40px !important; }
        .ds-ocr-grid { grid-template-columns: 1fr !important; }
        .ds-nav-links { display: none !important; }
        .ds-hero { padding-top: 120px !important; padding-bottom: 48px !important; }
        .ds-conveyor { height: 320px !important; }
        .ds-conveyor-sources { width: 150px !important; left: 14px !important; }
        .ds-conveyor-vault { width: 160px !important; right: 14px !important; }
        .ds-conveyor-track { padding-left: 180px !important; padding-right: 180px !important; }
        .ds-conveyor-track > div:first-child { left: 180px !important; right: 180px !important; }
        .ds-fusion { min-height: 380px !important; padding: 18px !important; }
      }
      @media (max-width: 800px) {
        .ds-folder-grid { grid-template-columns: repeat(2, 1fr) !important; }
        .ds-marquee-grid { grid-template-columns: 1fr !important; height: 480px !important; }
        .ds-marquee-grid > :nth-child(2) { display: none; }
        .ds-hero-demo-grid { grid-template-columns: 1fr !important; }
        .ds-hero-sidebar { display: none !important; }
      }
      @media (max-width: 640px) {
        .ds-main section { padding: 72px 16px; }
        .ds-main .section-head { margin-bottom: 36px; }
        .ds-main .section-head p { font-size: 16px; }
        .ds-hero { padding-top: 104px !important; }
        .ds-hero-h1 { font-size: clamp(44px, 12vw, 64px) !important; letter-spacing: -0.03em !important; }
        .ds-hero-sub { font-size: 16.5px !important; margin-top: 20px !important; padding: 0 4px; }
        .ds-hero-cta { gap: 10px !important; margin-top: 28px !important; }
        .ds-hero-cta .ds-btn { width: 100%; justify-content: center; }
        .ds-trust-grid { grid-template-columns: repeat(3, 1fr) !important; }
        .ds-trust-grid > div { padding: 18px 8px !important; }
        .ds-proof-grid { grid-template-columns: 1fr 1fr !important; gap: 1px !important; }
        .ds-foot-grid { grid-template-columns: 1fr 1fr !important; gap: 28px 20px !important; }
        .ds-foot-grid > div:first-child { grid-column: 1 / -1 !important; }
        .ds-foot-bottom { flex-direction: column !important; align-items: flex-start !important; gap: 16px !important; }
        .ds-footer { padding: 56px 16px 32px !important; }
        .ds-conveyor {
          height: auto !important;
          min-height: 0 !important;
          padding: 20px !important;
          display: flex !important;
          flex-direction: column !important;
          gap: 18px !important;
        }
        .ds-conveyor-track { display: none !important; }
        .ds-conveyor-sources,
        .ds-conveyor-vault {
          position: static !important;
          width: 100% !important;
          display: flex !important;
          flex-direction: column !important;
          gap: 10px !important;
          inset: auto !important;
        }
        .ds-conveyor-vault .ds-label { text-align: left !important; }
        .ds-conveyor-arrow { display: flex !important; }
        .ds-ocr-grid { grid-template-columns: 1fr !important; }
        .ds-fusion { min-height: 340px !important; padding: 14px !important; }
        .ds-pricing-toggle { transform: scale(0.95); }
        .ds-pill { font-size: 10px !important; padding: 5px 10px 5px 7px !important; }
        .ds-hero-demo-chrome { padding: 12px 14px !important; }
        .ds-hero-chat { padding: 16px !important; }
      }
      @media (max-width: 420px) {
        .ds-main section { padding: 64px 14px; }
        .ds-trust-grid { grid-template-columns: repeat(2, 1fr) !important; }
        .ds-folder-grid { grid-template-columns: 1fr !important; }
        .ds-foot-grid { grid-template-columns: 1fr !important; }
      }

      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation-duration: 0.001ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.001ms !important;
        }
        .ds-reveal { transform: none !important; filter: none !important; transition: opacity 320ms linear !important; }
        .ds-reveal.in { opacity: 1; }
      }
    `}</style>
  );
}

/* ============================================================================
 * HELPERS
 * ============================================================================ */

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Reveal({
  children,
  delay = 0,
  className = "",
  as = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: keyof React.JSX.IntrinsicElements;
}) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced()) {
      setShown(true);
      return;
    }
    const check = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      if (r.top < vh * 0.92) {
        if (delay > 0) setTimeout(() => setShown(true), delay);
        else setShown(true);
        return true;
      }
      return false;
    };
    if (check()) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (check()) cleanup();
      });
    };
    const cleanup = () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return cleanup;
  }, [delay]);

  const Tag = as as "div";
  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement>}
      className={`ds-reveal ${shown ? "in" : ""} ${className}`}
    >
      {children}
    </Tag>
  );
}

function Magnetic({
  children,
  strength = 0.3,
}: {
  children: ReactNode;
  strength?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2;
      const y = e.clientY - r.top - r.height / 2;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transform = `translate3d(${x * strength}px, ${y * strength}px, 0)`;
      });
    };
    const onLeave = () => {
      cancelAnimationFrame(raf);
      el.style.transform = "translate3d(0,0,0)";
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, [strength]);
  return (
    <span
      ref={ref}
      style={{
        display: "inline-block",
        transition: "transform 320ms cubic-bezier(0.16,1,0.3,1)",
      }}
    >
      {children}
    </span>
  );
}

function Tilt({
  children,
  max = 4,
  style,
}: {
  children: ReactNode;
  max?: number;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transform = `perspective(1400px) rotateX(${(-y * max).toFixed(2)}deg) rotateY(${(x * max).toFixed(2)}deg)`;
      });
    };
    const onLeave = () => {
      cancelAnimationFrame(raf);
      el.style.transform = "perspective(1400px) rotateX(0) rotateY(0)";
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, [max]);
  return (
    <div
      ref={ref}
      style={{
        transition: "transform 700ms cubic-bezier(0.16,1,0.3,1)",
        transformStyle: "preserve-3d",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function CountUp({
  to,
  duration = 1400,
  decimals = 0,
  suffix = "",
  prefix = "",
}: {
  to: number;
  duration?: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [val, setVal] = useState(0);
  const started = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting && !started.current) {
            started.current = true;
            if (reduced()) {
              setVal(to);
              return;
            }
            const start = performance.now();
            const tick = (now: number) => {
              const t = Math.min(1, (now - start) / duration);
              const eased = 1 - Math.pow(1 - t, 4);
              setVal(to * eased);
              if (t < 1) requestAnimationFrame(tick);
              else setVal(to);
            };
            requestAnimationFrame(tick);
          }
        });
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [to, duration]);
  const formatted =
    decimals > 0 ? val.toFixed(decimals) : Math.round(val).toLocaleString();
  return (
    <span ref={ref}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

function ResolveText({
  value,
  active = true,
  speed = 30,
}: {
  value: string;
  active?: boolean;
  speed?: number;
}) {
  const [out, setOut] = useState("");
  useEffect(() => {
    if (!active || reduced()) {
      setOut(value);
      return;
    }
    let i = 0;
    setOut("");
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      i++;
      setOut(value.slice(0, i));
      if (i < value.length) timer = setTimeout(tick, speed);
    };
    timer = setTimeout(tick, 80);
    return () => clearTimeout(timer);
  }, [value, active, speed]);
  return <span>{out}</span>;
}

/* ============================================================================
 * ATMOSPHERE
 * ============================================================================ */

function Atmosphere() {
  return (
    <>
      <div className="ds-glows" aria-hidden="true">
        <div className="ds-glow ds-glow-a" />
        <div className="ds-glow ds-glow-b" />
        <div className="ds-glow ds-glow-c" />
      </div>
      <div className="ds-dotgrid" aria-hidden="true" />
      <div className="ds-grain" aria-hidden="true" />
    </>
  );
}

/* ============================================================================
 * LOGO + NAV
 * ============================================================================ */

function Logo({ size = 22 }: { size?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <span
        style={{
          width: size,
          height: size,
          borderRadius: 7,
          background:
            "conic-gradient(from 200deg, #8B5CF6, #6366F1, #22D3EE, #8B5CF6)",
          boxShadow:
            "inset 0 0 0 1px rgba(255,255,255,0.18), 0 6px 16px rgba(139,92,246,0.35)",
          position: "relative",
          display: "inline-block",
        }}
      >
        <span
          style={{
            position: "absolute",
            inset: 4,
            borderRadius: 4,
            background: "#0a0a0c",
            display: "grid",
            placeItems: "center",
            color: "#fff",
            fontFamily: "Geist Mono, monospace",
            fontSize: 9,
            fontWeight: 600,
          }}
        >
          DS
        </span>
      </span>
      <span style={{ fontWeight: 600, letterSpacing: "-0.01em", fontSize: 16 }}>
        DocSavvy
      </span>
    </span>
  );
}

function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navLinks = [
    { href: "#ingest", label: "Ingest" },
    { href: "#understand", label: "Understand" },
    { href: "#organize", label: "Organize" },
    { href: "#retrieve", label: "Retrieve" },
    { href: "#pricing", label: "Pricing" },
  ];

  return (
    <nav
      style={{
        position: "fixed",
        top: 18,
        left: 0,
        right: 0,
        zIndex: 50,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          pointerEvents: "auto",
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "8px 8px 8px 16px",
          borderRadius: 999,
          background: scrolled ? "rgba(10,10,12,0.72)" : "rgba(10,10,12,0.45)",
          border: "1px solid rgba(255,255,255,0.08)",
          backdropFilter: "blur(20px) saturate(140%)",
          WebkitBackdropFilter: "blur(20px) saturate(140%)",
          boxShadow:
            "inset 0 1px 0 rgba(255,255,255,0.05), 0 12px 40px rgba(0,0,0,0.55)",
          transition: "background 320ms cubic-bezier(0.16,1,0.3,1)",
        }}
      >
        <a
          href="#"
          style={{
            paddingRight: 14,
            marginRight: 6,
            borderRight: "1px solid rgba(255,255,255,0.08)",
            color: "inherit",
            textDecoration: "none",
          }}
        >
          <Logo />
        </a>
        <div
          className="ds-nav-links"
          style={{ display: "flex", alignItems: "center", gap: 2 }}
        >
          {navLinks.map((l) => (
            <NavLink key={l.href} href={l.href} label={l.label} />
          ))}
        </div>
        <Link
          to="/auth/login?tab=login"
          className="ds-btn ds-btn-ghost ds-btn-tiny"
          style={{ marginLeft: 8 }}
        >
          Sign in
        </Link>
        <Link to="/auth/login" className="ds-btn ds-btn-primary ds-btn-tiny">
          Get DocSavvy
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M3 6h6m-2.5-2.5L9 6 6.5 8.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
      </div>
    </nav>
  );
}

function NavLink({ href, label }: { href: string; label: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transform = `translate3d(${x * 0.25}px, 0, 0)`;
      });
    };
    const onLeave = () => {
      cancelAnimationFrame(raf);
      el.style.transform = "translate3d(0,0,0)";
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <a
      ref={ref}
      href={href}
      style={{
        padding: "8px 12px",
        borderRadius: 999,
        fontSize: 13.5,
        color: "var(--ink-2)",
        textDecoration: "none",
        transition: "transform 320ms cubic-bezier(0.16,1,0.3,1), color 200ms",
      }}
      onMouseEnter={(e) => (e.currentTarget.style.color = "var(--ink)")}
      onMouseLeave={(e) => (e.currentTarget.style.color = "var(--ink-2)")}
    >
      {label}
    </a>
  );
}

/* ============================================================================
 * HERO — vault-cycling chat demo
 * ============================================================================ */

interface Vault {
  id: string;
  label: string;
  count: string;
  accent: string;
  accentRgb: string;
  q: string;
  a: string;
  scanLine: string;
  ms: number;
  sources: { name: string; tag: string; color: string }[];
  recents: { n: string; t: string }[];
}

const VAULTS: Vault[] = [
  {
    id: "all",
    label: "All documents",
    count: "12,481",
    accent: "var(--violet)",
    accentRgb: "139,92,246",
    q: "Anything I should look at this week?",
    a: "Three things stand out: the lease addendum from your landlord (signature due Friday), a duplicate $214 Amex charge from Ritual you flagged, and Dr. Patel's September MRI follow-up — still unscheduled.",
    scanLine: "scanning 12,481 documents",
    ms: 42,
    sources: [
      {
        name: "lease-amend-2.pdf",
        tag: "Home · Apr 22",
        color: "var(--amber)",
      },
      { name: "amex-mar.pdf", tag: "Finance · Apr 3", color: "var(--emerald)" },
      {
        name: "patel-mri-march.pdf",
        tag: "Health · Mar 14",
        color: "var(--cyan)",
      },
    ],
    recents: [
      { n: "lease-amend-2.pdf", t: "2d" },
      { n: "amex-mar.pdf", t: "3w" },
      { n: "patel-mri-march.pdf", t: "Mar" },
      { n: "united-jan-statement.pdf", t: "Jan" },
    ],
  },
  {
    id: "health",
    label: "Health",
    count: "318",
    accent: "var(--cyan)",
    accentRgb: "34,211,238",
    q: "What did Dr. Patel say about my MRI from last March?",
    a: "Dr. Patel noted a 4mm meniscal tear, recommended six weeks of physical therapy, and flagged a follow-up MRI in September.",
    scanLine: "scanning 318 health docs",
    ms: 38,
    sources: [
      {
        name: "patel-mri-march.pdf",
        tag: "Imaging · Mar 14",
        color: "var(--cyan)",
      },
      {
        name: "Gmail / Dr. Patel",
        tag: "Inbox · Mar 14",
        color: "var(--violet)",
      },
      {
        name: "scan-results.heic",
        tag: "iCloud · Mar 12",
        color: "var(--sky)",
      },
    ],
    recents: [
      { n: "patel-mri-march.pdf", t: "Mar" },
      { n: "scan-results.heic", t: "Mar" },
      { n: "rx-refill-feb.pdf", t: "Feb" },
      { n: "annual-bloodwork.pdf", t: "Jan" },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    count: "1,204",
    accent: "var(--emerald)",
    accentRgb: "52,211,153",
    q: "How much did I spend on coffee in Q1?",
    a: "$487.20 across four vendors. Blue Bottle led at $186, then Sey ($148), Stumptown ($92), and Verve ($61). That's 28% above last year — driven mostly by February.",
    scanLine: "scanning 1,204 finance docs",
    ms: 51,
    sources: [
      {
        name: "amex-jan.pdf",
        tag: "Statement · Feb 2",
        color: "var(--emerald)",
      },
      {
        name: "amex-feb.pdf",
        tag: "Statement · Mar 2",
        color: "var(--emerald)",
      },
      {
        name: "amex-mar.pdf",
        tag: "Statement · Apr 2",
        color: "var(--emerald)",
      },
      { name: "venmo-q1.csv", tag: "Export · Apr 4", color: "var(--violet)" },
    ],
    recents: [
      { n: "amex-mar.pdf", t: "Apr" },
      { n: "schwab-1099.pdf", t: "Feb" },
      { n: "w2-2025.pdf", t: "Jan" },
      { n: "venmo-q1.csv", t: "Apr" },
    ],
  },
  {
    id: "home",
    label: "Home",
    count: "562",
    accent: "var(--amber)",
    accentRgb: "251,191,36",
    q: "When does my lease end and what's the renewal clause?",
    a: "Your lease ends August 31, 2026. Section 14 grants automatic renewal at +4.2% unless you give 60-day written notice. Renewal rent is capped at $3,840/mo.",
    scanLine: "scanning 562 home docs",
    ms: 34,
    sources: [
      { name: "lease-2024.pdf", tag: "p7 · Renewal", color: "var(--amber)" },
      {
        name: "lease-amend-2.pdf",
        tag: "Home · Apr 22",
        color: "var(--amber)",
      },
    ],
    recents: [
      { n: "lease-amend-2.pdf", t: "Apr" },
      { n: "lease-2024.pdf", t: "2024" },
      { n: "comed-mar.pdf", t: "Mar" },
      { n: "renters-policy.pdf", t: "Jan" },
    ],
  },
  {
    id: "travel",
    label: "Travel",
    count: "284",
    accent: "var(--sky)",
    accentRgb: "96,165,250",
    q: "How many United miles do I have, and when do they expire?",
    a: "147,820 United miles and 84,000 SkyMiles. United expires January 14, 2027 — but resets on any qualifying activity. Two open trip reservations in May.",
    scanLine: "scanning 284 travel docs",
    ms: 46,
    sources: [
      {
        name: "united-statement.pdf",
        tag: "Apr · Mileage",
        color: "var(--sky)",
      },
      {
        name: "delta-statement.pdf",
        tag: "Apr · SkyMiles",
        color: "var(--sky)",
      },
      { name: "Gmail / United", tag: "Inbox · Apr 7", color: "var(--violet)" },
    ],
    recents: [
      { n: "united-statement.pdf", t: "Apr" },
      { n: "ord-sfo-itin.pdf", t: "May" },
      { n: "global-entry.pdf", t: "Mar" },
      { n: "passport-2024.heic", t: "2024" },
    ],
  },
  {
    id: "receipts",
    label: "Receipts",
    count: "4,910",
    accent: "var(--violet)",
    accentRgb: "139,92,246",
    q: "Find the AppleCare receipt for the laptop I bought last year.",
    a: 'AppleCare+ for MacBook Pro 16" — $399 — purchased Feb 12, 2025. Order W2814091. Coverage runs through Feb 12, 2028. Original card ending 4421.',
    scanLine: "scanning 4,910 receipts",
    ms: 29,
    sources: [
      {
        name: "apple-w2814091.pdf",
        tag: "Order · Feb 12",
        color: "var(--violet)",
      },
      { name: "Gmail / Apple", tag: "Inbox · Feb 12", color: "var(--violet)" },
    ],
    recents: [
      { n: "apple-w2814091.pdf", t: "2025" },
      { n: "ikea-13384.pdf", t: "Mar" },
      { n: "uber-q1.csv", t: "Apr" },
      { n: "instacart-feb.pdf", t: "Feb" },
    ],
  },
];

function Hero() {
  const [vaultIdx, setVaultIdx] = useState(1);
  const [stage, setStage] = useState(0);
  const [typed, setTyped] = useState("");
  const [paused, setPaused] = useState(false);
  const [userPicked, setUserPicked] = useState(false);
  const [pickTick, setPickTick] = useState(0);
  const isReduced = reduced();
  const vault = VAULTS[vaultIdx];

  useEffect(() => {
    if (isReduced) {
      setStage(2);
      setTyped(vault.q);
      return;
    }
    if (paused || userPicked) return;
    const sched = [
      Math.max(900, vault.q.length * 22),
      550,
      Math.max(1400, vault.a.split(" ").length * 50),
      850,
    ];
    const t = setTimeout(() => {
      setStage((s) => {
        if (s === 3) {
          setVaultIdx((vi) => (vi + 1) % VAULTS.length);
          return 0;
        }
        return s + 1;
      });
    }, sched[stage]);
    return () => clearTimeout(t);
  }, [stage, vaultIdx, isReduced, paused, userPicked, vault.q, vault.a]);

  useEffect(() => {
    if (isReduced) {
      setTyped(vault.q);
      return;
    }
    if (userPicked) {
      setTyped(vault.q);
      return;
    }
    if (stage === 0) {
      let i = 0;
      let alive = true;
      setTyped("");
      const tick = () => {
        if (!alive) return;
        i++;
        setTyped(vault.q.slice(0, i));
        if (i < vault.q.length) setTimeout(tick, 18 + Math.random() * 16);
      };
      const start = setTimeout(tick, 100);
      return () => {
        alive = false;
        clearTimeout(start);
      };
    }
    if (stage > 0) setTyped(vault.q);
  }, [stage, vaultIdx, isReduced, userPicked, vault.q]);

  const pickVault = (i: number) => {
    // Simulate real app interaction: the question appears instantly and
    // the answer begins streaming within ~44ms. Stops the auto-cycle so
    // the user's selection doesn't get overwritten.
    setUserPicked(true);
    setVaultIdx(i);
    setTyped(VAULTS[i].q);
    setStage(2);
    setPickTick((n) => n + 1);
  };

  return (
    <section
      className="ds-hero"
      style={{ paddingTop: 160, paddingBottom: 80 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="container" style={{ maxWidth: 1180 }}>
        <Reveal>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              marginBottom: 28,
            }}
          >
            <span className="ds-pill">
              <span className="ds-dot" />
              <span>The end of paper chaos</span>
            </span>
          </div>
        </Reveal>

        <Reveal delay={80}>
          <h1
            className="ds-hero-h1"
            style={{
              textAlign: "center",
              fontSize: "clamp(56px, 7.8vw, 116px)",
              lineHeight: 0.96,
              letterSpacing: "-0.035em",
              fontWeight: 500,
              margin: "0 auto",
              maxWidth: 980,
              textWrap: "balance",
            }}
          >
            Stop filing. <span className="ds-serif">Just</span> ask.
          </h1>
        </Reveal>

        <Reveal delay={160}>
          <p
            className="ds-hero-sub"
            style={{
              textAlign: "center",
              fontSize: 19,
              lineHeight: 1.55,
              color: "var(--ink-3)",
              maxWidth: 620,
              margin: "26px auto 0",
              textWrap: "pretty",
            }}
          >
            DocSavvy is the AI-powered document vault that{" "}
            <span className="ds-serif" style={{ color: "var(--ink-2)" }}>
              reads
            </span>
            , files, and answers across every PDF, scan, and email attachment
            you own. Connect your sources in two clicks — and turn a decade of
            paperwork into{" "}
            <span className="ds-serif" style={{ color: "var(--ink-2)" }}>
              instant
            </span>
            , cited answers.
          </p>
        </Reveal>

        <Reveal delay={240}>
          <div
            className="ds-hero-cta"
            style={{
              display: "flex",
              gap: 12,
              justifyContent: "center",
              marginTop: 36,
              flexWrap: "wrap",
            }}
          >
            <Magnetic strength={0.25}>
              <Link to="/auth/login" className="ds-btn ds-btn-primary">
                Start free
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path
                    d="M3 7h8m-3-3l3 3-3 3"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </Magnetic>
            <Magnetic strength={0.25}>
              <a href="#understand" className="ds-btn ds-btn-ghost">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <circle
                    cx="7"
                    cy="7"
                    r="6"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    opacity="0.6"
                  />
                  <path d="M5.5 4.5l4 2.5-4 2.5v-5z" fill="currentColor" />
                </svg>
                Watch the 60-second demo
              </a>
            </Magnetic>
          </div>
        </Reveal>

        <Reveal delay={360}>
          <div style={{ marginTop: 64 }}>
            <Tilt max={3}>
              <HeroDemo
                vault={vault}
                vaultIdx={vaultIdx}
                stage={stage}
                typed={typed}
                pickTick={pickTick}
                onPickVault={pickVault}
              />
            </Tilt>
          </div>
        </Reveal>

        <Reveal delay={440}>
          <p
            style={{
              textAlign: "center",
              marginTop: 26,
              color: "var(--ink-4)",
              fontFamily: "Geist Mono, monospace",
              fontSize: 11,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
            }}
          >
            End-to-end encrypted
          </p>
        </Reveal>
      </div>
    </section>
  );
}

function HeroDemo({
  vault,
  vaultIdx,
  stage,
  typed,
  pickTick,
  onPickVault,
}: {
  vault: Vault;
  vaultIdx: number;
  stage: number;
  typed: string;
  pickTick: number;
  onPickVault: (i: number) => void;
}) {
  return (
    <div
      className="ds-surface"
      style={{
        position: "relative",
        padding: 0,
        overflow: "hidden",
        borderRadius: 22,
      }}
    >
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: -1,
          borderRadius: 23,
          padding: 1,
          background: `linear-gradient(180deg, rgba(${vault.accentRgb},0.45), rgba(99,102,241,0.18) 40%, rgba(34,211,238,0.18) 80%, rgba(255,255,255,0.04))`,
          WebkitMask:
            "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
          pointerEvents: "none",
          transition: "background 600ms cubic-bezier(0.16,1,0.3,1)",
        }}
      />

      {/* window chrome */}
      <div
        style={{
          padding: "14px 18px",
          borderBottom: "1px solid var(--line)",
          display: "flex",
          alignItems: "center",
          gap: 10,
          background: "rgba(255,255,255,0.015)",
        }}
      >
        <div style={{ display: "flex", gap: 6 }}>
          <span style={dotStyle("#3a3a3f")} />
          <span style={dotStyle("#3a3a3f")} />
          <span style={dotStyle("#3a3a3f")} />
        </div>
        <span
          className="ds-mono"
          style={{
            fontSize: 11,
            color: "var(--ink-4)",
            marginLeft: 10,
            letterSpacing: "0.06em",
          }}
        >
          docsavvy.app/ask · {vault.label.toLowerCase()}
        </span>
        <span style={{ flex: 1 }} />
        <span className="ds-pill" style={{ padding: "4px 10px 4px 6px" }}>
          <span className="ds-dot" />
          Vault online
        </span>
      </div>

      <div
        className="ds-hero-demo-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "240px 1fr",
          minHeight: 460,
        }}
      >
        {/* sidebar */}
        <aside
          className="ds-hero-sidebar"
          style={{
            borderRight: "1px solid var(--line)",
            padding: 18,
            background: "rgba(255,255,255,0.012)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <span className="ds-label" style={{ marginBottom: 12 }}>
            Vaults
          </span>
          {VAULTS.map((v, i) => (
            <SidebarRow
              key={v.id}
              label={v.label}
              count={v.count}
              active={i === vaultIdx}
              accentRgb={v.accentRgb}
              dot={v.accent}
              onClick={() => onPickVault(i)}
            />
          ))}
          <span
            className="ds-label"
            style={{
              marginTop: 18,
              marginBottom: 12,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            Recent
            <span
              style={{
                width: 4,
                height: 4,
                borderRadius: 999,
                background: "var(--ink-4)",
              }}
            />
            <span
              style={{
                color: vault.accent,
                fontFamily: "Geist Mono, monospace",
                fontSize: 9.5,
                letterSpacing: "0.10em",
                textTransform: "uppercase",
              }}
            >
              {vault.label}
            </span>
          </span>
          <div
            key={vault.id}
            className="ds-recent-fade"
            style={{ display: "flex", flexDirection: "column", gap: 1 }}
          >
            {vault.recents.map((r, i) => (
              <RecentRow
                key={r.n}
                n={r.n}
                t={r.t}
                accent={vault.accent}
                idx={i}
              />
            ))}
          </div>
        </aside>

        {/* chat */}
        <div
          style={{
            padding: 22,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <div
              style={{
                maxWidth: 580,
                padding: "12px 16px",
                borderRadius: "16px 16px 4px 16px",
                background: `linear-gradient(180deg, rgba(${vault.accentRgb},0.22), rgba(${vault.accentRgb},0.10))`,
                border: `1px solid rgba(${vault.accentRgb},0.40)`,
                color: "var(--ink)",
                fontSize: 15,
                lineHeight: 1.45,
                boxShadow: `0 12px 30px rgba(${vault.accentRgb},0.18)`,
                transition:
                  "background 480ms cubic-bezier(0.16,1,0.3,1), border-color 480ms",
              }}
            >
              {typed}
              <span
                aria-hidden
                style={{
                  display: stage === 0 ? "inline-block" : "none",
                  width: 8,
                  height: 16,
                  marginLeft: 2,
                  background: vault.accent,
                  verticalAlign: "-3px",
                  animation: "ds-blink 900ms steps(2) infinite",
                }}
              />
            </div>
          </div>

          <div
            style={{
              display: "flex",
              gap: 10,
              alignItems: "flex-start",
              marginTop: 4,
            }}
          >
            <span
              style={{
                width: 26,
                height: 26,
                borderRadius: 8,
                background:
                  "conic-gradient(from 200deg, #8B5CF6, #6366F1, #22D3EE, #8B5CF6)",
                boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.18)",
                display: "grid",
                placeItems: "center",
                fontFamily: "Geist Mono, monospace",
                fontSize: 9,
                fontWeight: 600,
                animation: stage === 1 ? "ds-spin 6s linear infinite" : "none",
              }}
            >
              <span
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 5,
                  background: "#0a0a0c",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                DS
              </span>
            </span>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                key={`src-${vaultIdx}`}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  marginBottom: 10,
                  opacity: stage >= 1 ? 1 : 0,
                  transform: stage >= 1 ? "translateY(0)" : "translateY(8px)",
                  transition:
                    "opacity 700ms cubic-bezier(0.16,1,0.3,1), transform 700ms cubic-bezier(0.16,1,0.3,1)",
                }}
              >
                {vault.sources.map((s, i) => (
                  <span
                    key={s.name}
                    style={{
                      padding: "6px 10px 6px 8px",
                      borderRadius: 999,
                      border: "1px solid var(--line)",
                      background: "rgba(255,255,255,0.025)",
                      fontSize: 11.5,
                      color: "var(--ink-2)",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      animation:
                        stage >= 1
                          ? `ds-citeIn 320ms cubic-bezier(0.16,1,0.3,1) ${i * 50}ms both`
                          : "none",
                    }}
                  >
                    <svg width="11" height="11" viewBox="0 0 12 12">
                      <rect
                        x="2"
                        y="1.5"
                        width="7"
                        height="9"
                        rx="1"
                        fill="none"
                        stroke={s.color}
                        strokeWidth="1.2"
                      />
                      <path
                        d="M3.5 4.5h4M3.5 6.5h4M3.5 8.5h2.5"
                        stroke={s.color}
                        strokeWidth="1.1"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span
                      style={{
                        color: "var(--ink)",
                        fontFamily: "Geist Mono, monospace",
                        fontSize: 11,
                      }}
                    >
                      {s.name}
                    </span>
                    <span style={{ color: "var(--ink-4)" }}>·</span>
                    <span style={{ color: "var(--ink-3)" }}>{s.tag}</span>
                  </span>
                ))}
              </div>

              <div
                style={{
                  height: stage === 1 ? 24 : 0,
                  overflow: "hidden",
                  transition: "height 320ms cubic-bezier(0.16,1,0.3,1)",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  color: "var(--ink-3)",
                  fontSize: 13,
                }}
              >
                <span style={dotPulseStyle(0, vault.accent)} />
                <span style={dotPulseStyle(150, vault.accent)} />
                <span style={dotPulseStyle(300, vault.accent)} />
                <span
                  style={{
                    marginLeft: 6,
                    fontFamily: "Geist Mono, monospace",
                    fontSize: 11,
                    letterSpacing: "0.08em",
                    color: "var(--ink-4)",
                    textTransform: "uppercase",
                  }}
                >
                  {vault.scanLine}
                </span>
              </div>

              <StreamingAnswer
                key={`ans-${vaultIdx}-${pickTick}`}
                text={vault.a}
                active={stage >= 2}
              />

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginTop: 14,
                  opacity: stage >= 2 ? 1 : 0,
                  transition: "opacity 500ms cubic-bezier(0.16,1,0.3,1) 600ms",
                  fontSize: 12,
                  color: "var(--ink-4)",
                }}
              >
                <span
                  className="ds-mono"
                  style={{
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                  }}
                >
                  {vault.sources.length} sources · {vault.ms}ms
                </span>
                <span
                  style={{
                    width: 1,
                    height: 12,
                    background: "var(--line)",
                  }}
                />
                <span style={{ display: "inline-flex", gap: 8 }}>
                  <button style={iconBtn}>↻</button>
                  <button style={iconBtn}>⎘</button>
                  <button style={iconBtn}>↗</button>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StreamingAnswer({ text, active }: { text: string; active: boolean }) {
  const [out, setOut] = useState("");
  useEffect(() => {
    if (!active) {
      setOut("");
      return;
    }
    if (reduced()) {
      setOut(text);
      return;
    }
    const words = text.split(" ");
    let i = 0;
    let alive = true;
    setOut("");
    const tick = () => {
      if (!alive) return;
      i++;
      setOut(words.slice(0, i).join(" "));
      if (i < words.length) setTimeout(tick, 32 + Math.random() * 28);
    };
    const t = setTimeout(tick, 40);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [active, text]);
  return (
    <p
      style={{
        margin: 0,
        fontSize: 15.5,
        lineHeight: 1.55,
        color: "var(--ink)",
        minHeight: 22,
        textWrap: "pretty",
      }}
    >
      {out}
    </p>
  );
}

function SidebarRow({
  label,
  count,
  active,
  accentRgb,
  dot,
  onClick,
}: {
  label: string;
  count: string;
  active: boolean;
  accentRgb: string;
  dot: string;
  onClick: () => void;
}) {
  const [hover, setHover] = useState(false);
  const bg = active
    ? `linear-gradient(135deg, rgba(${accentRgb},0.20), rgba(${accentRgb},0.08))`
    : hover
      ? "rgba(255,255,255,0.04)"
      : "transparent";
  const border = active
    ? `1px solid rgba(${accentRgb},0.40)`
    : "1px solid transparent";
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        onClick();
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "8px 10px",
        borderRadius: 9,
        background: bg,
        border,
        color: active ? "var(--ink)" : "var(--ink-2)",
        fontSize: 13,
        cursor: "pointer",
        textAlign: "left",
        font: "inherit",
        transition:
          "background 260ms cubic-bezier(0.16,1,0.3,1), border-color 260ms, box-shadow 260ms",
        boxShadow: active
          ? `inset 0 1px 0 rgba(255,255,255,0.06), 0 6px 18px rgba(${accentRgb},0.15)`
          : "none",
      }}
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: 999,
            background: dot,
            boxShadow: active ? `0 0 0 3px rgba(${accentRgb},0.18)` : "none",
            transition: "box-shadow 260ms",
          }}
        />
        {label}
      </span>
      <span
        className="ds-mono"
        style={{
          fontSize: 10.5,
          color: active ? "rgba(255,255,255,0.65)" : "var(--ink-4)",
        }}
      >
        {count}
      </span>
    </button>
  );
}

function RecentRow({
  n,
  t,
  accent,
  idx,
}: {
  n: string;
  t: string;
  accent: string;
  idx: number;
}) {
  const [hover, setHover] = useState(false);
  return (
    <a
      href="#"
      onClick={(e) => e.preventDefault()}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "6px 10px",
        borderRadius: 7,
        background: hover ? "rgba(255,255,255,0.04)" : "transparent",
        color: "var(--ink-2)",
        fontSize: 12.5,
        gap: 8,
        animationDelay: `${idx * 40}ms`,
        textDecoration: "none",
        transition: "background 200ms",
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          minWidth: 0,
        }}
      >
        <svg
          width="10"
          height="11"
          viewBox="0 0 12 13"
          style={{ flexShrink: 0 }}
        >
          <path
            d="M2 1.5h5l3 3v7.5H2z"
            fill="none"
            stroke={accent}
            strokeWidth="1.1"
            strokeLinejoin="round"
            opacity="0.85"
          />
          <path
            d="M7 1.5v3h3"
            fill="none"
            stroke={accent}
            strokeWidth="1.1"
            strokeLinejoin="round"
            opacity="0.85"
          />
        </svg>
        <span
          className="ds-mono"
          style={{
            fontSize: 11,
            color: "var(--ink-2)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {n}
        </span>
      </span>
      <span
        className="ds-mono"
        style={{
          fontSize: 9.5,
          color: "var(--ink-4)",
          letterSpacing: "0.04em",
          flexShrink: 0,
        }}
      >
        {t}
      </span>
    </a>
  );
}

function dotStyle(c: string): CSSProperties {
  return {
    width: 11,
    height: 11,
    borderRadius: 999,
    background: c,
    border: "1px solid rgba(0,0,0,0.4)",
  };
}

function dotPulseStyle(delay: number, color: string): CSSProperties {
  return {
    width: 6,
    height: 6,
    borderRadius: 999,
    background: color,
    animation: `ds-dotPulse 1200ms ${delay}ms ease-in-out infinite`,
  };
}

const iconBtn: CSSProperties = {
  background: "rgba(255,255,255,0.04)",
  border: "1px solid var(--line)",
  borderRadius: 6,
  width: 22,
  height: 22,
  color: "var(--ink-3)",
  fontSize: 12,
  cursor: "pointer",
};

/* ============================================================================
 * TRUST STRIP
 * ============================================================================ */

const CONNECTOR_ICONS: Record<string, string> = {
  // Simple Icons brand paths (24x24)
  Gmail:
    "M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z",
  iCloud:
    "M13.762 4.29a6.51 6.51 0 0 0-5.669 3.332 3.571 3.571 0 0 0-1.558-.36 3.571 3.571 0 0 0-3.516 3A4.918 4.918 0 0 0 0 14.796a4.918 4.918 0 0 0 4.92 4.914 4.93 4.93 0 0 0 .617-.045h14.42c2.305-.272 4.041-2.258 4.043-4.589v-.009a4.594 4.594 0 0 0-3.727-4.508 6.51 6.51 0 0 0-6.511-6.27z",
  Drive:
    "M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.013-.02-1.71-3.001-3.776-6.62l-3.76-6.574zM7.25 3.225a789.828 789.861 0 0 0-3.43 6.073C1.78 12.83.05 15.873.02 15.937c-.05.116.508 1.108 2.682 4.776l.21.357 1.89-3.292 1.892-3.293 1.935-3.397c1.066-1.869 1.939-3.408 1.939-3.422 0-.013-.87-1.555-1.936-3.426a635.13 635.16 0 0 1-1.943-3.427c-.007-.01-1.558 2.69-3.444 6.001zm6.84 10.481c-1.056.005-1.952.013-1.992.018-.058.008-.293.4-1.135 1.886-.585 1.035-1.06 1.892-1.055 1.903.005.013 3.487.022 7.74.022h7.731l.252-.444c.715-1.255 1.323-2.345 1.319-2.359-.014-.013-9.749-.026-12.86-.026z",
  Dropbox:
    "M6 1.807L0 5.629l6 3.822 6-3.822zm12 0l-6 3.822 6 3.822 6-3.822zM0 13.274l6 3.822 6-3.822-6-3.822zm18-3.822l-6 3.822 6 3.822 6-3.822zM6 18.371l6 3.822 6-3.822-6-3.822z",
  Notion:
    "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933z",
  Outlook:
    "M21.386.038H7.116A2.521 2.521 0 0 0 4.59 2.563v.476L13.948 6l9.953-2.961V2.563A2.522 2.522 0 0 0 21.386.038zm2.515 4.097-9.953 6.622L4.59 4.626V18.31l9.953 5.652 9.34-5.337c.003-.06.018-4.69.018-14.49zM5.681 5.292h6.503v6.504H5.681zm0 7.594h6.503v6.503H5.681z",
  OneDrive:
    "M12.041 6.181c.875-.062 1.75 0 2.563.25.812.25 1.562.625 2.25 1.125.687.5 1.25 1.125 1.687 1.812.438.688.75 1.5.875 2.313.625-.063 1.25 0 1.875.187.625.188 1.187.5 1.687.938.5.437.876 1 1.126 1.625.25.625.375 1.312.312 2-.063.687-.25 1.312-.625 1.875-.376.562-.876 1.062-1.501 1.375-.625.312-1.312.5-2 .5H6.665c-.812 0-1.625-.188-2.375-.563-.75-.375-1.376-.875-1.876-1.5-.5-.625-.875-1.375-1.062-2.187-.188-.813-.188-1.625 0-2.438.187-.813.5-1.5 1-2.125.5-.625 1.124-1.125 1.812-1.5-.063-.625 0-1.25.187-1.875.187-.625.5-1.187.937-1.687.438-.5.938-.875 1.563-1.125.625-.25 1.25-.375 1.937-.313.376-.625.876-1.187 1.501-1.625.625-.437 1.312-.75 2.062-.875z",
  Upload: "M12 2L6 8h4v8h4V8h4zm-9 18h18v2H3z",
  Scanner: "M3 4h18v4H3zm2 6h14v10H5zm2 2v6h10v-6zm1 1h8v1H8zm0 2h8v1H8z",
};

const CONNECTORS = [
  { name: "Gmail", c: "#EA4335" },
  { name: "iCloud", c: "#3693F3" },
  { name: "Drive", c: "#FBBC04" },
  { name: "Dropbox", c: "#0061FF" },
  { name: "Notion", c: "#F6F6F7" },
  { name: "Outlook", c: "#0078D4" },
  { name: "Upload", c: "#34D399" },
  { name: "OneDrive", c: "#0364B8" },
  { name: "Scanner", c: "#F87171" },
];

function TrustStrip() {
  return (
    <section style={{ paddingTop: 40, paddingBottom: 60 }}>
      <div className="container">
        <Reveal>
          <p
            className="ds-label"
            style={{ textAlign: "center", marginBottom: 28 }}
          >
            Connects with the tools where your documents already live
          </p>
        </Reveal>
        <Reveal delay={120}>
          <div
            className="ds-trust-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(9, 1fr)",
              gap: 1,
              border: "1px solid var(--line)",
              borderRadius: 16,
              overflow: "hidden",
              background: "rgba(255,255,255,0.012)",
            }}
          >
            {CONNECTORS.map((c, i) => (
              <ConnectorCell key={c.name} {...c} i={i} />
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function ConnectorCell({ name, c, i }: { name: string; c: string; i: number }) {
  const [hover, setHover] = useState(false);
  const path = CONNECTOR_ICONS[name];
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: "var(--canvas-2)",
        outline: "1px solid var(--line)",
        padding: "26px 14px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        position: "relative",
        transition: "background 320ms cubic-bezier(0.16,1,0.3,1)",
      }}
    >
      <span
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          display: "grid",
          placeItems: "center",
          color: hover ? "#fff" : c,
          background: hover
            ? `linear-gradient(180deg, ${c}, ${c}cc)`
            : "rgba(255,255,255,0.04)",
          border: `1px solid ${hover ? c : "var(--line)"}`,
          transition: "all 320ms cubic-bezier(0.16,1,0.3,1)",
          boxShadow: hover ? `0 8px 28px ${c}55` : "none",
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
        >
          <path d={path} />
        </svg>
      </span>
      <span style={{ fontSize: 12.5, color: "var(--ink-2)" }}>{name}</span>
      <span
        className="ds-mono"
        style={{
          position: "absolute",
          top: 10,
          right: 12,
          fontSize: 9.5,
          color: "var(--ink-4)",
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          opacity: hover ? 1 : 0.5,
          transition: "opacity 200ms",
        }}
      >
        0{i + 1}
      </span>
    </div>
  );
}

/* ============================================================================
 * INGEST — flying docs conveyor
 * ============================================================================ */

function Ingest() {
  return (
    <section id="ingest" style={{ paddingTop: 120 }}>
      <div className="container">
        <div className="section-head">
          <span className="ds-label">01 · Ingest</span>
          <h2>
            Ingest from every channel —{" "}
            <span className="ds-serif">automatically</span>.
          </h2>
          <p>
            Connect Gmail, iCloud, Google Drive, Dropbox, or drop in a folder.
            DocSavvy continuously syncs every PDF, image, and email attachment
            in the background — no manual filing, no brittle rules, no missed
            documents.
          </p>
        </div>
        <Reveal>
          <Conveyor />
        </Reveal>
      </div>
    </section>
  );
}

function Conveyor() {
  const sources = ["Gmail", "iCloud", "Drive", "Scanner"];
  const docs = useMemo(() => {
    const names = [
      "lease-2024.pdf",
      "receipt-9472.pdf",
      "patel-mri.heic",
      "tax-Q3.pdf",
      "policy-renewal.pdf",
      "shipping-3344.pdf",
      "patel-followup.eml",
      "xray-scan.png",
      "lease-amend.pdf",
      "warranty-tv.pdf",
      "passport.heic",
      "boarding-pass.pdf",
      "vet-bill.pdf",
      "school-report.pdf",
    ];
    const kinds = ["pdf", "img", "eml", "pdf"] as const;
    return Array.from({ length: 14 }).map((_, i) => ({
      id: i,
      src: sources[i % sources.length],
      kind: kinds[i % 4],
      name: names[i],
      delay: i * 480,
    }));
  }, []);

  return (
    <div
      className="ds-surface ds-conveyor"
      style={{
        position: "relative",
        height: 380,
        overflow: "hidden",
        padding: 0,
      }}
    >
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          background:
            "repeating-linear-gradient(180deg, transparent 0 70px, rgba(255,255,255,0.025) 70px 71px)",
          pointerEvents: "none",
        }}
      />

      <div
        className="ds-conveyor-sources"
        style={{
          position: "absolute",
          left: 24,
          top: 0,
          bottom: 0,
          width: 180,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 14,
          zIndex: 2,
        }}
      >
        <span className="ds-label" style={{ marginBottom: 4 }}>
          Sources
        </span>
        {sources.map((s) => (
          <SourceCard key={s} name={s} />
        ))}
      </div>

      <div
        className="ds-conveyor-track"
        style={{
          position: "absolute",
          inset: 0,
          paddingLeft: 220,
          paddingRight: 220,
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: 220,
            right: 220,
            height: 2,
            background:
              "linear-gradient(90deg, transparent, rgba(139,92,246,0.45), rgba(99,102,241,0.55), rgba(34,211,238,0.45), transparent)",
            transform: "translateY(-50%)",
            filter: "blur(0.4px)",
          }}
        />
        {docs.map((d) => (
          <FlyingDoc key={d.id} doc={d} />
        ))}
        {Array.from({ length: 18 }).map((_, i) => (
          <span
            key={i}
            style={{
              position: "absolute",
              top: `${30 + ((i * 13) % 40)}%`,
              left: 220,
              width: 3,
              height: 3,
              borderRadius: 999,
              background: ["var(--violet)", "var(--cyan)", "var(--indigo)"][
                i % 3
              ],
              boxShadow: "0 0 8px currentColor",
              animation: `ds-flyParticle ${2400 + ((i * 170) % 1400)}ms ${i * 200}ms linear infinite`,
              opacity: 0.7,
            }}
          />
        ))}
      </div>

      <div
        className="ds-conveyor-arrow"
        aria-hidden
        style={{
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          color: "var(--ink-3)",
          fontSize: 12,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          fontFamily: "Geist Mono, monospace",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            animation: "ds-arrowDown 1600ms ease-in-out infinite",
          }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 5v14" />
            <path d="m19 12-7 7-7-7" />
          </svg>
        </span>
        <span style={{ fontSize: 10.5 }}>auto-synced</span>
      </div>

      <div
        className="ds-conveyor-vault"
        style={{
          position: "absolute",
          right: 24,
          top: 0,
          bottom: 0,
          width: 200,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 10,
          zIndex: 2,
        }}
      >
        <span
          className="ds-label"
          style={{ marginBottom: 4, textAlign: "right" }}
        >
          Your vault
        </span>
        <VaultStack />
        <div style={{ marginTop: 10, textAlign: "right" }}>
          <span
            className="ds-mono"
            style={{ fontSize: 11, color: "var(--ink-3)" }}
          >
            <span style={{ color: "var(--emerald)" }}>+</span>{" "}
            <CountUp to={3247} /> this hour
          </span>
        </div>
      </div>
    </div>
  );
}

function SourceCard({ name }: { name: string }) {
  return (
    <div
      style={{
        padding: "10px 12px",
        borderRadius: 10,
        background: "rgba(255,255,255,0.03)",
        border: "1px solid var(--line)",
        display: "flex",
        alignItems: "center",
        gap: 10,
        fontSize: 12.5,
      }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: 999,
          background: "var(--emerald)",
          boxShadow: "0 0 0 3px rgba(52,211,153,0.18)",
        }}
      />
      {name}
      <span style={{ flex: 1 }} />
      <span className="ds-mono" style={{ fontSize: 10, color: "var(--ink-4)" }}>
        SYNC
      </span>
    </div>
  );
}

function FlyingDoc({
  doc,
}: {
  doc: {
    id: number;
    src: string;
    kind: "pdf" | "img" | "eml";
    name: string;
    delay: number;
  };
}) {
  const lane = doc.id % 5;
  const top = 30 + lane * 12 + (doc.id % 2 ? -4 : 4);
  const colors: Record<string, string> = {
    pdf: "var(--rose)",
    img: "var(--cyan)",
    eml: "var(--violet)",
  };
  const c = colors[doc.kind] || "var(--ink-2)";
  return (
    <div
      style={
        {
          position: "absolute",
          top: `${top}%`,
          left: 220,
          "--ds-dx": "calc(100% - 0px)",
          "--ds-y0": `${((doc.id % 3) - 1) * 6}px`,
          "--ds-y1": `${((doc.id % 3) - 1) * -8}px`,
          animation: `ds-flyDoc 5200ms ${doc.delay}ms cubic-bezier(0.16,1,0.3,1) infinite`,
          opacity: 0,
          willChange: "transform, opacity",
        } as CSSProperties
      }
    >
      <div
        style={{
          padding: "8px 12px 8px 8px",
          borderRadius: 10,
          background: "rgba(20,20,24,0.92)",
          border: `1px solid ${c}55`,
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          fontSize: 11.5,
          color: "var(--ink)",
          backdropFilter: "blur(8px)",
          boxShadow: `0 12px 30px rgba(0,0,0,0.45), 0 0 0 1px ${c}22, 0 0 24px ${c}33`,
        }}
      >
        <span
          style={{
            width: 22,
            height: 26,
            borderRadius: 4,
            border: `1px solid ${c}`,
            position: "relative",
            display: "inline-block",
            background: `linear-gradient(180deg, ${c}25, transparent)`,
          }}
        >
          <span
            style={{
              position: "absolute",
              bottom: 4,
              left: 3,
              right: 3,
              height: 2,
              background: c,
              boxShadow: `0 -4px 0 ${c}, 0 -8px 0 ${c}88`,
            }}
          />
        </span>
        <span className="ds-mono" style={{ fontSize: 10.5 }}>
          {doc.name}
        </span>
        <span
          className="ds-mono"
          style={{
            fontSize: 9.5,
            color: "var(--ink-4)",
            textTransform: "uppercase",
          }}
        >
          {doc.src}
        </span>
      </div>
    </div>
  );
}

function VaultStack() {
  return (
    <div
      style={{
        position: "relative",
        height: 180,
        borderRadius: 14,
        border: "1px solid var(--line-2)",
        background:
          "linear-gradient(180deg, rgba(139,92,246,0.10), rgba(99,102,241,0.04))",
        overflow: "hidden",
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,0.05), 0 18px 40px rgba(99,102,241,0.18)",
      }}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          style={{
            position: "absolute",
            left: 16 + i * 3,
            right: 16 - i * 3,
            top: 24 + i * 8,
            height: 22,
            borderRadius: 4,
            background: "rgba(255,255,255,0.04)",
            border: "1px solid var(--line)",
            opacity: 1 - i * 0.12,
          }}
        />
      ))}
      <span
        className="ds-mono"
        style={{
          position: "absolute",
          bottom: 12,
          left: 14,
          fontSize: 11,
          color: "var(--ink-2)",
          letterSpacing: "0.06em",
        }}
      >
        12,481 docs
      </span>
      <span
        style={{
          position: "absolute",
          bottom: 12,
          right: 14,
          width: 10,
          height: 10,
          borderRadius: 999,
          background: "var(--emerald)",
          boxShadow:
            "0 0 0 4px rgba(52,211,153,0.18), 0 0 14px rgba(52,211,153,0.6)",
          animation: "ds-blink 1800ms ease-in-out infinite",
        }}
      />
    </div>
  );
}

/* ============================================================================
 * UNDERSTAND — OCR + extracted fields
 * ============================================================================ */

const FIELDS = [
  { label: "Patient", value: "Maya Chen", color: "var(--cyan)" },
  { label: "Provider", value: "Dr. R. Patel, MD", color: "var(--violet)" },
  { label: "Date of service", value: "Mar 14, 2025", color: "var(--sky)" },
  {
    label: "Finding",
    value: "4mm meniscal tear, medial",
    color: "var(--amber)",
  },
  {
    label: "Recommendation",
    value: "PT × 6 weeks; follow-up MRI Sept",
    color: "var(--emerald)",
  },
];

function Understand() {
  return (
    <section id="understand" style={{ paddingTop: 120 }}>
      <div
        className="container ds-understand-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1.2fr",
          gap: 80,
          alignItems: "center",
        }}
      >
        <Reveal>
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="ds-label">02 · Understand</span>
            <h2>
              Layout-aware AI that <span className="ds-serif">truly</span> reads
              your documents.
            </h2>
            <p>
              Advanced OCR and vision models extract names, amounts, dates, and
              parties — even from crumpled scans, handwritten notes, and
              multi-column layouts. Every field is cited back to its exact pixel
              on the page, so you can trust every answer.
            </p>
            <ul
              style={{
                listStyle: "none",
                padding: 0,
                margin: "8px 0 0",
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              {[
                "Handwriting, tables, and multi-column layouts",
                "32+ languages, including mixed-script documents",
                "Pixel-precise citations on every extracted field",
              ].map((l) => (
                <li
                  key={l}
                  style={{
                    display: "flex",
                    gap: 10,
                    color: "var(--ink-2)",
                    fontSize: 14.5,
                  }}
                >
                  <span
                    style={{
                      marginTop: 7,
                      width: 6,
                      height: 6,
                      borderRadius: 999,
                      background: "var(--cyan)",
                      boxShadow: "0 0 0 4px rgba(34,211,238,0.16)",
                    }}
                  />
                  <span>{l}</span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
        <Reveal delay={120}>
          <Tilt max={3}>
            <OcrDemo />
          </Tilt>
        </Reveal>
      </div>
    </section>
  );
}

function OcrDemo() {
  const [stage, setStage] = useState(0);
  const isReduced = reduced();
  useEffect(() => {
    if (isReduced) {
      setStage(2);
      return;
    }
    const sched = [1400, 700 + FIELDS.length * 220, 1400];
    const t = setTimeout(() => setStage((s) => (s + 1) % 3), sched[stage]);
    return () => clearTimeout(t);
  }, [stage, isReduced]);

  return (
    <div
      className="ds-surface ds-ocr-grid"
      style={{
        padding: 0,
        overflow: "hidden",
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
      }}
    >
      <div
        style={{
          padding: 24,
          borderRight: "1px solid var(--line)",
          position: "relative",
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.02), transparent)",
        }}
      >
        <div
          style={{
            background: "#f8f5ee",
            color: "#1a1a1a",
            borderRadius: 6,
            padding: 22,
            fontFamily: "Geist Mono, monospace",
            fontSize: 10,
            lineHeight: 1.6,
            minHeight: 360,
            position: "relative",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.4), 0 16px 30px rgba(0,0,0,0.4)",
            overflow: "hidden",
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
            NORTHRIDGE IMAGING CENTER
          </div>
          <div style={{ color: "#666", marginBottom: 14 }}>
            Radiology Report · Confidential
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "100px 1fr",
              rowGap: 4,
            }}
          >
            <span style={{ color: "#888" }}>Patient:</span>
            <span>Maya Chen · DOB 04/12/1991</span>
            <span style={{ color: "#888" }}>Provider:</span>
            <span>Dr. R. Patel, MD</span>
            <span style={{ color: "#888" }}>DOS:</span>
            <span>March 14, 2025</span>
            <span style={{ color: "#888" }}>Modality:</span>
            <span>MRI · Right knee, w/o contrast</span>
          </div>
          <div
            style={{
              marginTop: 14,
              paddingTop: 12,
              borderTop: "1px solid #ddd",
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 4 }}>FINDINGS</div>
            <p style={{ margin: 0, color: "#222" }}>
              Small (~4mm) horizontal tear of the medial meniscus posterior
              horn. No ligamentous injury. Mild joint effusion. No bone marrow
              edema.
            </p>
          </div>
          <div style={{ marginTop: 12 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>
              RECOMMENDATION
            </div>
            <p style={{ margin: 0, color: "#222" }}>
              Conservative management: physical therapy 6 weeks. Re-image
              September 2025 if symptoms persist.
            </p>
          </div>

          {/* OCR sweep */}
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                height: 60,
                background:
                  "linear-gradient(180deg, transparent, rgba(34,211,238,0.22), transparent)",
                borderTop: "1px solid rgba(34,211,238,0.6)",
                borderBottom: "1px solid rgba(34,211,238,0.6)",
                animation:
                  stage === 0
                    ? "ds-sweep 1400ms cubic-bezier(0.16,1,0.3,1) forwards"
                    : "none",
                transform: stage === 0 ? undefined : "translateY(360px)",
                opacity: stage === 0 ? 1 : 0,
              }}
            />
            {stage >= 1 &&
              [
                { t: 64, l: 100, w: 180, h: 14 },
                { t: 80, l: 100, w: 130, h: 14 },
                { t: 96, l: 100, w: 150, h: 14 },
                { t: 178, l: 0, w: "100%", h: 38 },
                { t: 244, l: 0, w: "100%", h: 38 },
              ].map((r, i) => (
                <span
                  key={i}
                  style={{
                    position: "absolute",
                    top: r.t + 22,
                    left: typeof r.l === "number" ? r.l + 22 : r.l,
                    width: r.w,
                    height: r.h,
                    border: `1px solid ${FIELDS[i].color}`,
                    background: `${FIELDS[i].color}1a`,
                    borderRadius: 3,
                    opacity: 0,
                    animation: `ds-fieldPop 600ms ${i * 220}ms cubic-bezier(0.16,1,0.3,1) forwards`,
                  }}
                />
              ))}
          </div>
        </div>
        <span
          className="ds-mono"
          style={{
            position: "absolute",
            top: 14,
            right: 18,
            fontSize: 10,
            color: "var(--ink-4)",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
          }}
        >
          page 1/2 · scan
        </span>
      </div>

      <div
        style={{
          padding: 24,
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 6,
          }}
        >
          <span className="ds-label">Resolved fields</span>
          <span
            className="ds-mono"
            style={{ fontSize: 10.5, color: "var(--emerald)" }}
          >
            ● live
          </span>
        </div>
        {FIELDS.map((f, i) => (
          <FieldRow key={f.label} f={f} active={stage >= 1} delay={i * 220} />
        ))}

        <div
          style={{
            marginTop: "auto",
            paddingTop: 16,
            borderTop: "1px solid var(--line)",
            display: "flex",
            gap: 18,
          }}
        >
          <Stat n={32} label="Languages" />
          <Stat n={99.2} suffix="%" decimals={1} label="Accuracy" />
          <Stat n={1.2} suffix="s" decimals={1} label="Per page" />
        </div>
      </div>
    </div>
  );
}

function FieldRow({
  f,
  active,
  delay,
}: {
  f: { label: string; value: string; color: string };
  active: boolean;
  delay: number;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "120px 1fr",
        alignItems: "center",
        gap: 12,
        padding: "10px 12px",
        borderRadius: 10,
        background: "rgba(255,255,255,0.025)",
        border: "1px solid var(--line)",
        opacity: active ? 1 : 0.4,
        transform: active ? "translateY(0)" : "translateY(6px)",
        transition: `opacity 700ms cubic-bezier(0.16,1,0.3,1) ${delay}ms, transform 700ms cubic-bezier(0.16,1,0.3,1) ${delay}ms`,
      }}
    >
      <span
        className="ds-mono"
        style={{
          fontSize: 10.5,
          color: "var(--ink-4)",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        }}
      >
        {f.label}
      </span>
      <span
        style={{
          fontSize: 13.5,
          color: "var(--ink)",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: 999,
            background: f.color,
            boxShadow: `0 0 8px ${f.color}`,
          }}
        />
        {active ? <ResolveText value={f.value} active speed={20} /> : "···"}
      </span>
    </div>
  );
}

function Stat({
  n,
  suffix = "",
  decimals = 0,
  label,
}: {
  n: number;
  suffix?: string;
  decimals?: number;
  label: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ fontSize: 22, fontWeight: 500, letterSpacing: "-0.02em" }}>
        <CountUp to={n} decimals={decimals} suffix={suffix} />
      </span>
      <span
        className="ds-mono"
        style={{
          fontSize: 10,
          color: "var(--ink-4)",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        }}
      >
        {label}
      </span>
    </div>
  );
}

/* ============================================================================
 * ORGANIZE — auto-filer with sparkles
 * ============================================================================ */

const FOLDERS = [
  { name: "Health", color: "var(--cyan)" },
  { name: "Finance", color: "var(--emerald)" },
  { name: "Home", color: "var(--amber)" },
  { name: "Travel", color: "var(--sky)" },
  { name: "Receipts", color: "var(--rose)" },
  { name: "Legal", color: "var(--violet)" },
];
const CYCLE = [
  { doc: "patel-mri.pdf", target: 0 },
  { doc: "amex-aug.pdf", target: 1 },
  { doc: "lease-2024.pdf", target: 2 },
  { doc: "delta-yyz.pdf", target: 3 },
  { doc: "vet-bill.pdf", target: 4 },
];
const FOLDER_COUNTS = [318, 1204, 562, 284, 4910, 211];

function Organize() {
  return (
    <section id="organize" style={{ paddingTop: 120 }}>
      <div className="container">
        <div className="section-head">
          <span className="ds-label">03 · Organize</span>
          <h2>
            Auto-filing that <span className="ds-serif">learns</span> how you
            think.
          </h2>
          <p>
            Every document lands in the right place the moment it arrives.
            Health, Finance, Home, Travel, Receipts — DocSavvy reads what's
            inside and shelves it for you. Nothing to drag, nothing to rename,
            nothing to remember.
          </p>
        </div>
        <Reveal>
          <Filer />
        </Reveal>
      </div>
    </section>
  );
}

function Filer() {
  const [step, setStep] = useState(0);
  const isReduced = reduced();
  useEffect(() => {
    if (isReduced) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % CYCLE.length), 1800);
    return () => clearTimeout(t);
  }, [step, isReduced]);

  const item = CYCLE[step];

  return (
    <div
      className="ds-surface"
      style={{ padding: 28, position: "relative", overflow: "hidden" }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 28,
          minHeight: 90,
        }}
      >
        <DocCard name={item.doc} key={step} />
      </div>

      <div
        className="ds-folder-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(6, 1fr)",
          gap: 14,
        }}
      >
        {FOLDERS.map((f, i) => {
          const active = i === item.target;
          return (
            <div
              key={f.name}
              style={{
                position: "relative",
                padding: "22px 16px 18px",
                borderRadius: 14,
                background: active
                  ? `linear-gradient(180deg, ${f.color}25, rgba(255,255,255,0.02))`
                  : "rgba(255,255,255,0.025)",
                border: `1px solid ${active ? f.color : "var(--line)"}`,
                transition: "all 320ms cubic-bezier(0.16,1,0.3,1)",
                boxShadow: active
                  ? `0 16px 40px ${f.color}33, inset 0 0 0 1px ${f.color}66`
                  : "none",
                overflow: "hidden",
              }}
            >
              <svg
                width="32"
                height="26"
                viewBox="0 0 32 26"
                style={{ marginBottom: 10 }}
              >
                <path
                  d="M2 6 C2 4 3 3 5 3 H11 L14 6 H27 C29 6 30 7 30 9 V21 C30 23 29 24 27 24 H5 C3 24 2 23 2 21 Z"
                  fill={active ? `${f.color}33` : "rgba(255,255,255,0.04)"}
                  stroke={active ? f.color : "var(--line-2)"}
                  strokeWidth="1.2"
                />
              </svg>
              <div
                style={{
                  fontSize: 13.5,
                  color: "var(--ink)",
                  fontWeight: 500,
                }}
              >
                {f.name}
              </div>
              <div
                className="ds-mono"
                style={{
                  fontSize: 10.5,
                  color: "var(--ink-4)",
                  marginTop: 2,
                  letterSpacing: "0.06em",
                }}
              >
                {FOLDER_COUNTS[i]} items
              </div>

              {active && <SparkleBurst color={f.color} />}

              {active && (
                <span
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: 14,
                    pointerEvents: "none",
                    border: `1px dashed ${f.color}`,
                    animation: "ds-dashPulse 1200ms ease-in-out",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      <div
        style={{
          marginTop: 24,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <span
          className="ds-mono"
          style={{
            fontSize: 11,
            color: "var(--ink-3)",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          AI-powered auto-filing · zero folders to manage
        </span>
        <span style={{ display: "inline-flex", gap: 6 }}>
          {CYCLE.map((_, i) => (
            <span
              key={i}
              style={{
                width: 18,
                height: 3,
                borderRadius: 999,
                background:
                  i === step ? "var(--violet)" : "rgba(255,255,255,0.12)",
                transition: "background 320ms",
              }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

function DocCard({ name }: { name: string }) {
  return (
    <div
      style={{
        padding: "12px 16px 12px 12px",
        borderRadius: 12,
        background: "rgba(20,20,24,0.92)",
        border: "1px solid rgba(139,92,246,0.5)",
        display: "inline-flex",
        alignItems: "center",
        gap: 12,
        boxShadow:
          "0 12px 32px rgba(139,92,246,0.25), 0 0 0 1px rgba(139,92,246,0.18)",
        animation: "ds-docFly 1800ms cubic-bezier(0.16,1,0.3,1)",
      }}
    >
      <span
        style={{
          width: 28,
          height: 32,
          borderRadius: 4,
          border: "1px solid var(--violet)",
          background:
            "linear-gradient(180deg, rgba(139,92,246,0.2), transparent)",
          position: "relative",
        }}
      >
        <span
          style={{
            position: "absolute",
            left: 4,
            right: 4,
            top: 8,
            height: 2,
            background: "var(--violet)",
            boxShadow: "0 4px 0 var(--violet), 0 8px 0 rgba(139,92,246,0.6)",
          }}
        />
      </span>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span className="ds-mono" style={{ fontSize: 12, color: "var(--ink)" }}>
          {name}
        </span>
        <span
          className="ds-mono"
          style={{
            fontSize: 10,
            color: "var(--ink-4)",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          analyzing → routing
        </span>
      </div>
    </div>
  );
}

function SparkleBurst({ color }: { color: string }) {
  const sparks = useMemo(
    () =>
      Array.from({ length: 10 }).map((_, i) => ({
        sx: (Math.cos((i / 10) * Math.PI * 2) * 30).toFixed(0) + "px",
        sy: (Math.sin((i / 10) * Math.PI * 2) * 24 - 6).toFixed(0) + "px",
        d: 80 + ((i * 30) % 200),
      })),
    [],
  );
  return (
    <span
      style={{
        position: "absolute",
        left: "50%",
        top: 16,
        pointerEvents: "none",
      }}
    >
      {sparks.map((s, i) => (
        <span
          key={i}
          style={
            {
              position: "absolute",
              left: 0,
              top: 0,
              width: 4,
              height: 4,
              borderRadius: 999,
              background: color,
              boxShadow: `0 0 8px ${color}`,
              "--ds-sx": s.sx,
              "--ds-sy": s.sy,
              animation: `ds-sparkle 950ms ${s.d}ms cubic-bezier(0.16,1,0.3,1)`,
              opacity: 0,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

/* ============================================================================
 * RETRIEVE — fusion arcs
 * ============================================================================ */

function Retrieve() {
  return (
    <section id="retrieve" style={{ paddingTop: 120 }}>
      <div
        className="container ds-retrieve-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "1.2fr 1fr",
          gap: 80,
          alignItems: "center",
        }}
      >
        <Reveal>
          <Tilt max={3}>
            <FusionArcs />
          </Tilt>
        </Reveal>
        <Reveal delay={120}>
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="ds-label">04 · Retrieve</span>
            <h2>
              Ask it like you'd <span className="ds-serif">ask</span> a friend.
            </h2>
            <p>
              Type the way you think. DocSavvy understands what you mean — not
              just what you typed — and points to the exact line in the exact
              document. Answers arrive in a blink, with receipts.
            </p>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 14,
                marginTop: 8,
              }}
            >
              {[
                {
                  c: "var(--violet)",
                  h: "Understands meaning",
                  b: "Ask in plain English — or any of 32 languages — and find what you mean, even when you don't remember the exact words.",
                },
                {
                  c: "var(--cyan)",
                  h: "Catches every detail",
                  b: "Specific names, account numbers, dates, dollar amounts. Nothing slips through, even in 12,000-document vaults.",
                },
                {
                  c: "var(--emerald)",
                  h: "Always cited",
                  b: "Every answer links to the source page. Tap to see the highlighted line in the original document.",
                },
              ].map((r) => (
                <div
                  key={r.h}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "12px 1fr",
                    gap: 12,
                  }}
                >
                  <span
                    style={{
                      marginTop: 7,
                      width: 6,
                      height: 6,
                      borderRadius: 999,
                      background: r.c,
                      boxShadow: `0 0 0 4px ${r.c}1a`,
                    }}
                  />
                  <div>
                    <div
                      style={{
                        fontSize: 14.5,
                        color: "var(--ink)",
                        fontWeight: 500,
                      }}
                    >
                      {r.h}
                    </div>
                    <div
                      style={{
                        fontSize: 13.5,
                        color: "var(--ink-3)",
                        marginTop: 2,
                      }}
                    >
                      {r.b}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function FusionArcs() {
  const isReduced = reduced();
  return (
    <div
      className="ds-surface ds-fusion"
      style={{
        padding: 24,
        position: "relative",
        overflow: "hidden",
        minHeight: 460,
      }}
    >
      <div
        style={{
          padding: "12px 14px",
          borderRadius: 10,
          background: "rgba(255,255,255,0.025)",
          border: "1px solid var(--line)",
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 20,
        }}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.4" />
          <path
            d="M9 9l3 3"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
        <span style={{ fontSize: 13.5, color: "var(--ink)" }}>
          How much did I spend on coffee in Q1?
        </span>
        <span style={{ flex: 1 }} />
        <span
          className="ds-mono"
          style={{
            fontSize: 10,
            color: "var(--ink-4)",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          ⌘ K
        </span>
      </div>

      <svg
        viewBox="0 0 600 320"
        style={{ width: "100%", height: 320, display: "block" }}
      >
        <defs>
          <linearGradient id="ds-arc-v" x1="0" x2="1">
            <stop offset="0" stopColor="#8B5CF6" stopOpacity="0" />
            <stop offset="0.4" stopColor="#8B5CF6" stopOpacity="0.9" />
            <stop offset="1" stopColor="#8B5CF6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ds-arc-c" x1="0" x2="1">
            <stop offset="0" stopColor="#22D3EE" stopOpacity="0" />
            <stop offset="0.4" stopColor="#22D3EE" stopOpacity="0.9" />
            <stop offset="1" stopColor="#22D3EE" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ds-arc-e" x1="0" x2="1">
            <stop offset="0" stopColor="#34D399" stopOpacity="0" />
            <stop offset="0.5" stopColor="#34D399" stopOpacity="1" />
            <stop offset="1" stopColor="#34D399" stopOpacity="0" />
          </linearGradient>
        </defs>

        <g>
          <circle cx="60" cy="160" r="6" fill="#fff" />
          <circle
            cx="60"
            cy="160"
            r="14"
            fill="none"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="1"
          />
          <text
            x="60"
            y="190"
            textAnchor="middle"
            fill="#8a8a92"
            fontSize="10"
            fontFamily="Geist Mono, monospace"
            letterSpacing="1"
          >
            QUERY
          </text>
        </g>

        {[80, 60, 40].map((curve, i) => (
          <path
            key={`s${i}`}
            d={`M 60 160 C 200 ${160 - curve - 30}, 380 ${160 - curve - 30}, 540 ${60 + i * 30}`}
            stroke="url(#ds-arc-v)"
            strokeWidth={1.4}
            fill="none"
            strokeDasharray="4 6"
            style={{
              animation: isReduced
                ? "none"
                : `ds-dash 4s linear infinite ${i * 200}ms`,
            }}
          />
        ))}
        {[80, 60, 40].map((curve, i) => (
          <path
            key={`k${i}`}
            d={`M 60 160 C 200 ${160 + curve + 30}, 380 ${160 + curve + 30}, 540 ${260 - i * 30}`}
            stroke="url(#ds-arc-c)"
            strokeWidth={1.4}
            fill="none"
            strokeDasharray="4 6"
            style={{
              animation: isReduced
                ? "none"
                : `ds-dash 4s linear infinite ${i * 200 + 600}ms`,
            }}
          />
        ))}
        <path
          d="M 60 160 C 220 160, 380 160, 540 160"
          stroke="url(#ds-arc-e)"
          strokeWidth={2.2}
          fill="none"
          style={{
            animation: isReduced
              ? "none"
              : "ds-fusionPulse 1800ms ease-in-out infinite",
          }}
        />

        {[
          { y: 60, c: "#8B5CF6", l: "blue-bottle-recpt.pdf", s: "0.94" },
          { y: 92, c: "#8B5CF6", l: "amex-jan.pdf · row 14", s: "0.91" },
          { y: 124, c: "#8B5CF6", l: "stumptown-feb.pdf", s: "0.88" },
          { y: 160, c: "#34D399", l: "→ Q1 coffee = $312.40", s: "fused" },
          { y: 196, c: "#22D3EE", l: 'kw "starbucks" · 11 hits', s: "BM25" },
          { y: 228, c: "#22D3EE", l: 'kw "blue bottle" · 4 hits', s: "BM25" },
          { y: 260, c: "#22D3EE", l: 'kw "stumptown" · 2 hits', s: "BM25" },
        ].map((r, i) => (
          <g
            key={i}
            style={{
              opacity: 0,
              animation: isReduced
                ? "none"
                : `ds-chipIn 700ms cubic-bezier(0.16,1,0.3,1) ${i * 120 + 600}ms forwards`,
            }}
          >
            <rect
              x="380"
              y={r.y - 12}
              width="220"
              height="24"
              rx="6"
              fill="rgba(255,255,255,0.04)"
              stroke={r.c}
              strokeOpacity="0.4"
            />
            <circle cx="394" cy={r.y} r="3" fill={r.c} />
            <text
              x="404"
              y={r.y + 3.5}
              fill="#f6f6f7"
              fontSize="11"
              fontFamily="Geist Mono, monospace"
            >
              {r.l}
            </text>
            <text
              x="585"
              y={r.y + 3.5}
              fill="#8a8a92"
              fontSize="10"
              fontFamily="Geist Mono, monospace"
              textAnchor="end"
            >
              {r.s}
            </text>
          </g>
        ))}
      </svg>

      <div style={{ display: "flex", gap: 16, marginTop: 4 }}>
        <Legend c="var(--violet)" l="Semantic" />
        <Legend c="var(--cyan)" l="Keyword" />
        <Legend c="var(--emerald)" l="Fused" bold />
        <span style={{ flex: 1 }} />
        <span
          className="ds-mono"
          style={{ fontSize: 11, color: "var(--ink-3)" }}
        >
          p50 38ms · p99 142ms
        </span>
      </div>
    </div>
  );
}

function Legend({ c, l, bold }: { c: string; l: string; bold?: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        fontSize: 11.5,
        color: bold ? "var(--ink)" : "var(--ink-3)",
        fontWeight: bold ? 500 : 400,
      }}
    >
      <span
        style={{
          width: 8,
          height: 2,
          background: c,
          display: "inline-block",
        }}
      />
      {l}
    </span>
  );
}

/* ============================================================================
 * PROOF — live stats
 * ============================================================================ */

function Proof() {
  const stats = [
    {
      v: 3.2,
      suffix: "M",
      decimals: 1,
      label: "Documents in vaults",
      c: "var(--violet)",
    },
    {
      v: 38,
      suffix: "ms",
      label: "Median answer latency",
      c: "var(--cyan)",
    },
    {
      v: 96.4,
      suffix: "%",
      decimals: 1,
      label: "Citation accuracy",
      c: "var(--emerald)",
    },
    {
      v: 57,
      suffix: "",
      label: "Languages understood",
      c: "var(--amber)",
    },
  ];
  return (
    <section style={{ paddingTop: 120 }}>
      <div className="container">
        <Reveal>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              marginBottom: 36,
              flexWrap: "wrap",
              gap: 16,
            }}
          >
            <div className="section-head" style={{ marginBottom: 0 }}>
              <span className="ds-label">Proof · April 2026</span>
              <h2>
                The numbers our customers{" "}
                <span className="ds-serif">count</span> on.
              </h2>
            </div>
            <span
              className="ds-mono"
              style={{
                fontSize: 11,
                color: "var(--ink-4)",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              measured live · updated hourly
            </span>
          </div>
        </Reveal>

        <div
          className="ds-proof-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 16,
          }}
        >
          {stats.map((s, i) => (
            <Reveal key={s.label} delay={i * 80}>
              <ProofCard {...s} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function ProofCard({
  v,
  suffix,
  decimals = 0,
  label,
  c,
}: {
  v: number;
  suffix: string;
  decimals?: number;
  label: string;
  c: string;
}) {
  return (
    <div
      className="ds-surface"
      style={{
        padding: 24,
        position: "relative",
        overflow: "hidden",
        minHeight: 180,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <span
        style={{
          position: "absolute",
          right: -40,
          top: -40,
          width: 160,
          height: 160,
          borderRadius: 999,
          background: `radial-gradient(circle, ${c}40, transparent 60%)`,
          filter: "blur(20px)",
        }}
      />
      <span
        className="ds-mono"
        style={{
          fontSize: 10.5,
          color: "var(--ink-4)",
          textTransform: "uppercase",
          letterSpacing: "0.1em",
          position: "relative",
        }}
      >
        ▲ {label}
      </span>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 4,
          position: "relative",
          marginTop: 12,
        }}
      >
        <span
          style={{
            fontSize: 56,
            fontWeight: 500,
            letterSpacing: "-0.035em",
            lineHeight: 1,
            color: "var(--ink)",
          }}
        >
          <CountUp to={v} decimals={decimals} duration={1400} />
        </span>
        <span style={{ fontSize: 24, color: c, fontWeight: 500 }}>
          {suffix}
        </span>
      </div>
      <div
        style={{
          height: 2,
          background: `linear-gradient(90deg, ${c}, transparent)`,
          marginTop: 16,
          position: "relative",
        }}
      />
    </div>
  );
}

/* ============================================================================
 * MULTILINGUAL
 * ============================================================================ */

const GREETINGS = [
  { lang: "EN", word: "Hello" },
  { lang: "ES", word: "Hola" },
  { lang: "JP", word: "こんにちは" },
  { lang: "FR", word: "Bonjour" },
  { lang: "AR", word: "مرحبا" },
  { lang: "DE", word: "Hallo" },
  { lang: "KO", word: "안녕" },
  { lang: "PT", word: "Olá" },
  { lang: "HI", word: "नमस्ते" },
];

const TYPING_LINES = [
  {
    q: "¿Cuánto pagué de luz en marzo?",
    a: "Pagaste $187.42 a Iberdrola el 14 de marzo.",
  },
  {
    q: "Quand expire mon passeport ?",
    a: "Votre passeport expire le 22 août 2029.",
  },
  { q: "保険の更新日はいつですか？", a: "次の更新は2026年9月3日です。" },
  {
    q: "متى موعد عيادة الطبيب القادم؟",
    a: "موعدك التالي يوم الخميس الساعة 10 صباحًا.",
  },
];

function Multilingual() {
  const [active, setActive] = useState(0);
  const [line, setLine] = useState(0);
  const isReduced = reduced();
  useEffect(() => {
    if (isReduced) return;
    const t = setInterval(
      () => setActive((a) => (a + 1) % GREETINGS.length),
      1100,
    );
    return () => clearInterval(t);
  }, [isReduced]);
  useEffect(() => {
    if (isReduced) return;
    const t = setInterval(
      () => setLine((l) => (l + 1) % TYPING_LINES.length),
      5400,
    );
    return () => clearInterval(t);
  }, [isReduced]);

  return (
    <section style={{ paddingTop: 120 }}>
      <div className="container">
        <div className="section-head">
          <span className="ds-label">05 · Multilingual</span>
          <h2>
            Speaks <span className="ds-serif">every</span> language you do.
          </h2>
          <p>
            Mixed scripts, code-switched sentences, regional dialects, even
            handwritten margins — DocSavvy understands documents in dozens of
            languages and replies in the same language you asked.
          </p>
        </div>

        <Reveal>
          <div className="ds-surface" style={{ padding: 28 }}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
                marginBottom: 28,
              }}
            >
              {GREETINGS.map((g, i) => (
                <span
                  key={g.lang}
                  style={{
                    padding: "8px 14px",
                    borderRadius: 999,
                    background:
                      i === active
                        ? "linear-gradient(180deg, rgba(139,92,246,0.25), rgba(99,102,241,0.12))"
                        : "rgba(255,255,255,0.025)",
                    border:
                      i === active
                        ? "1px solid rgba(139,92,246,0.5)"
                        : "1px solid var(--line)",
                    color: i === active ? "var(--ink)" : "var(--ink-2)",
                    fontSize: 14,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    transition: "all 320ms cubic-bezier(0.16,1,0.3,1)",
                    transform:
                      i === active ? "translateY(-2px)" : "translateY(0)",
                    boxShadow:
                      i === active
                        ? "0 12px 30px rgba(139,92,246,0.25)"
                        : "none",
                  }}
                >
                  <span
                    className="ds-mono"
                    style={{
                      fontSize: 10,
                      color: "var(--ink-4)",
                      letterSpacing: "0.08em",
                    }}
                  >
                    {g.lang}
                  </span>
                  <span>{g.word}</span>
                </span>
              ))}
            </div>

            <TypingLine pair={TYPING_LINES[line]} key={line} />
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function TypingLine({ pair }: { pair: { q: string; a: string } }) {
  const [q, setQ] = useState("");
  const [a, setA] = useState("");
  const isReduced = reduced();
  useEffect(() => {
    if (isReduced) {
      setQ(pair.q);
      setA(pair.a);
      return;
    }
    let i = 0;
    setQ("");
    setA("");
    const tickQ = () => {
      i++;
      setQ(pair.q.slice(0, i));
      if (i < pair.q.length) setTimeout(tickQ, 38);
      else {
        setTimeout(() => {
          let j = 0;
          const tickA = () => {
            j++;
            setA(pair.a.slice(0, j));
            if (j < pair.a.length) setTimeout(tickA, 32);
          };
          tickA();
        }, 700);
      }
    };
    const t = setTimeout(tickQ, 200);
    return () => clearTimeout(t);
  }, [pair, isReduced]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div
        style={{
          padding: "12px 14px",
          borderRadius: 10,
          background: "rgba(255,255,255,0.025)",
          border: "1px solid var(--line)",
          fontSize: 16,
          color: "var(--ink)",
          minHeight: 48,
        }}
      >
        <span
          className="ds-mono"
          style={{
            fontSize: 10,
            color: "var(--ink-4)",
            marginRight: 10,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          You
        </span>
        {q}
        <span
          aria-hidden
          style={{
            display: q.length === pair.q.length ? "none" : "inline-block",
            width: 7,
            height: 14,
            background: "var(--violet)",
            marginLeft: 2,
            verticalAlign: "-2px",
            animation: "ds-blink 800ms steps(2) infinite",
          }}
        />
      </div>
      <div
        style={{
          padding: "12px 14px",
          borderRadius: 10,
          background:
            "linear-gradient(180deg, rgba(34,211,238,0.08), rgba(99,102,241,0.04))",
          border: "1px solid rgba(34,211,238,0.25)",
          fontSize: 16,
          color: "var(--ink)",
          minHeight: 48,
        }}
      >
        <span
          className="ds-mono"
          style={{
            fontSize: 10,
            color: "var(--cyan)",
            marginRight: 10,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          DocSavvy
        </span>
        {a}
      </div>
    </div>
  );
}

/* ============================================================================
 * TESTIMONIALS — dual marquee
 * ============================================================================ */

const QUOTES_A = [
  {
    q: "Two clicks. My entire decade of paperwork, searchable. I haven't opened Finder in three weeks.",
    n: "Maya Chen",
    r: "Architect · Brooklyn",
  },
  {
    q: "I asked it what my MRI said and it told me, with a citation. That's the moment I cancelled Evernote.",
    n: "Daniel R.",
    r: "Marathoner · Austin",
  },
  {
    q: "I run a small clinic. DocSavvy reads insurance EOBs better than my office manager. She agrees.",
    n: "Dr. Aïsha Bah",
    r: "Physician · Dakar",
  },
  {
    q: "Mom died and left 40 years of paper. I asked DocSavvy where the deed was. It found it in 38ms.",
    n: "Tom Park",
    r: "Software · Seoul",
  },
];
const QUOTES_B = [
  {
    q: "The italic accent on every heading is a small thing. The fact that everything works is the bigger thing.",
    n: "Lina Akhtar",
    r: "Designer · Karachi",
  },
  {
    q: "I tested it against Mem, Notion AI, and a Claude project. DocSavvy is the only one that cited line numbers.",
    n: "Greg Holland",
    r: "Researcher · Cambridge",
  },
  {
    q: "It read my grandfather's handwritten notebooks in Spanish and let me ask him questions. I cried.",
    n: "Carlos Vega",
    r: "Filmmaker · Mexico City",
  },
  {
    q: "Filed 11,000 receipts in twenty minutes. My CPA texted to ask what changed.",
    n: "Priya Subramanian",
    r: "Founder · Bengaluru",
  },
];

function Testimonials() {
  return (
    <section style={{ paddingTop: 120, overflow: "hidden" }}>
      <div className="container">
        <div
          className="section-head"
          style={{
            alignItems: "center",
            textAlign: "center",
            margin: "0 auto 48px",
          }}
        >
          <span className="ds-label">
            Loved by people drowning in paperwork
          </span>
          <h2 style={{ textAlign: "center" }}>
            Stories from customers who <span className="ds-serif">stopped</span>{" "}
            filing.
          </h2>
        </div>
      </div>

      <div
        className="ds-marquee-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          maxWidth: 1100,
          margin: "0 auto",
          position: "relative",
          height: 560,
          maskImage:
            "linear-gradient(180deg, transparent 0, #000 12%, #000 88%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(180deg, transparent 0, #000 12%, #000 88%, transparent 100%)",
        }}
      >
        <Marquee items={QUOTES_A} dir="up" speed={48} />
        <Marquee items={QUOTES_B} dir="down" speed={56} />
      </div>
    </section>
  );
}

function Marquee({
  items,
  dir,
  speed,
}: {
  items: { q: string; n: string; r: string }[];
  dir: "up" | "down";
  speed: number;
}) {
  const list = [...items, ...items];
  const isReduced = reduced();
  return (
    <div
      className="ds-marquee"
      style={{ position: "relative", overflow: "hidden", height: "100%" }}
    >
      <div
        className="ds-marquee-track"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 16,
          animation: isReduced
            ? "none"
            : `${dir === "up" ? "ds-mUp" : "ds-mDown"} ${speed}s linear infinite`,
          willChange: "transform",
        }}
      >
        {list.map((q, i) => (
          <Quote key={i} {...q} />
        ))}
      </div>
    </div>
  );
}

function Quote({ q, n, r }: { q: string; n: string; r: string }) {
  return (
    <blockquote
      style={{
        margin: 0,
        padding: 20,
        borderRadius: 14,
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.025), rgba(255,255,255,0))",
        border: "1px solid var(--line)",
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,0.04), 0 18px 40px rgba(0,0,0,0.35)",
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: 15,
          lineHeight: 1.5,
          color: "var(--ink)",
          textWrap: "pretty",
        }}
      >
        "{q}"
      </p>
      <footer
        style={{
          marginTop: 14,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <span
          style={{
            width: 28,
            height: 28,
            borderRadius: 999,
            background: "linear-gradient(135deg, var(--violet), var(--cyan))",
            fontFamily: "Geist Mono, monospace",
            fontSize: 11,
            fontWeight: 600,
            display: "grid",
            placeItems: "center",
          }}
        >
          {n
            .split(" ")
            .map((x) => x[0])
            .slice(0, 2)
            .join("")}
        </span>
        <span style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 13, color: "var(--ink)" }}>{n}</span>
          <span
            className="ds-mono"
            style={{
              fontSize: 10.5,
              color: "var(--ink-4)",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            {r}
          </span>
        </span>
      </footer>
    </blockquote>
  );
}

/* ============================================================================
 * PRICING
 * ============================================================================ */

function Pricing() {
  const [annual, setAnnual] = useState(true);
  const tiers = [
    {
      name: "Free",
      price: 0,
      blurb: "Try the vault — up to 100 documents.",
      feats: ["100 docs", "1 connector", "Ask in 3 languages", "7-day history"],
      cta: "Start free",
      featured: false,
    },
    {
      name: "Pro",
      price: annual ? 12 : 16,
      blurb: "For individuals serious about their paperwork.",
      feats: [
        "Unlimited docs",
        "All 9 connectors",
        "32+ languages",
        "Cited answers",
        "End-to-end encryption",
        "Priority retrieval",
      ],
      cta: "Start 14-day trial",
      featured: true,
    },
    {
      name: "Family",
      price: annual ? 24 : 32,
      blurb: "For households — 5 vaults plus a shared shelf.",
      feats: [
        "Everything in Pro",
        "5 private vaults",
        "Shared shelf",
        "Estate handoff",
        "Priority support",
      ],
      cta: "Get Family",
      featured: false,
    },
  ];

  return (
    <section id="pricing" style={{ paddingTop: 140 }}>
      <div className="container">
        <div
          className="section-head"
          style={{
            alignItems: "center",
            textAlign: "center",
            margin: "0 auto 32px",
          }}
        >
          <span className="ds-label">Pricing</span>
          <h2 style={{ textAlign: "center" }}>
            Simple pricing. <span className="ds-serif">Start</span> free, scale
            when you need to.
          </h2>
        </div>

        <Reveal>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              marginBottom: 36,
            }}
          >
            <div
              style={{
                display: "inline-flex",
                padding: 4,
                borderRadius: 999,
                background: "rgba(255,255,255,0.025)",
                border: "1px solid var(--line)",
              }}
            >
              {[
                { k: false, l: "Monthly" },
                { k: true, l: "Annual · save 25%" },
              ].map((o, i) => (
                <button
                  key={i}
                  onClick={() => setAnnual(o.k)}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 999,
                    border: "none",
                    background:
                      annual === o.k
                        ? "linear-gradient(180deg, #9b6cff, #7c4ef0)"
                        : "transparent",
                    color: annual === o.k ? "#fff" : "var(--ink-3)",
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    boxShadow:
                      annual === o.k
                        ? "0 8px 24px rgba(124,78,240,0.35)"
                        : "none",
                    transition: "all 320ms cubic-bezier(0.16,1,0.3,1)",
                  }}
                >
                  {o.l}
                </button>
              ))}
            </div>
          </div>
        </Reveal>

        <div
          className="ds-price-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1.1fr 1fr",
            gap: 16,
            alignItems: "stretch",
          }}
        >
          {tiers.map((t, i) => (
            <Reveal key={t.name} delay={i * 80}>
              <PriceCard {...t} annual={annual} />
            </Reveal>
          ))}
        </div>

        <Reveal delay={400}>
          <p
            style={{
              textAlign: "center",
              marginTop: 28,
              fontSize: 12.5,
              color: "var(--ink-4)",
            }}
          >
            Cancel anytime. Your vault stays yours — full export to a zip of
            cited markdown plus original files.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

function PriceCard({
  name,
  price,
  blurb,
  feats,
  cta,
  featured,
  annual,
}: {
  name: string;
  price: number;
  blurb: string;
  feats: string[];
  cta: string;
  featured: boolean;
  annual: boolean;
}) {
  return (
    <div
      style={{
        position: "relative",
        padding: featured ? 2 : 1,
        borderRadius: 22,
        isolation: "isolate",
      }}
    >
      {featured && (
        <span
          aria-hidden
          style={{
            position: "absolute",
            inset: -1,
            borderRadius: 23,
            background:
              "conic-gradient(from 0deg, #8B5CF6, #6366F1, #22D3EE, #34D399, #8B5CF6)",
            animation: "ds-rotate 8s linear infinite",
            filter: "blur(0.5px)",
            opacity: 0.9,
            zIndex: -1,
          }}
        />
      )}
      <div
        className="ds-surface"
        style={{
          padding: 28,
          borderRadius: 21,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          gap: 18,
          background: featured
            ? "linear-gradient(180deg, rgba(20,16,32,0.95), rgba(10,10,14,0.95))"
            : undefined,
          border: featured ? "1px solid transparent" : undefined,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span style={{ fontSize: 14, color: "var(--ink)", fontWeight: 500 }}>
            {name}
          </span>
          {featured && (
            <span
              className="ds-mono"
              style={{
                fontSize: 10,
                color: "var(--violet)",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                padding: "3px 8px",
                borderRadius: 999,
                background: "rgba(139,92,246,0.15)",
                border: "1px solid rgba(139,92,246,0.35)",
              }}
            >
              Most chosen
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
          <span
            style={{
              fontSize: 56,
              fontWeight: 500,
              letterSpacing: "-0.035em",
              lineHeight: 1,
            }}
          >
            ${price}
          </span>
          <span style={{ fontSize: 14, color: "var(--ink-3)" }}>
            / {annual ? "mo, billed yearly" : "month"}
          </span>
        </div>
        <p style={{ margin: 0, color: "var(--ink-3)", fontSize: 14 }}>
          {blurb}
        </p>

        <Link
          to="/auth/login"
          className={`ds-btn ${featured ? "ds-btn-primary" : "ds-btn-ghost"}`}
          style={{ justifyContent: "center" }}
        >
          {cta}
        </Link>

        <ul
          style={{
            listStyle: "none",
            padding: 0,
            margin: "8px 0 0",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {feats.map((f) => (
            <li
              key={f}
              style={{
                display: "flex",
                gap: 10,
                fontSize: 13.5,
                color: "var(--ink-2)",
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                style={{ marginTop: 3, flexShrink: 0 }}
              >
                <path
                  d="M3 7.5 L6 10 L11 4"
                  fill="none"
                  stroke={featured ? "var(--violet)" : "var(--ink-3)"}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {f}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ============================================================================
 * FAQ
 * ============================================================================ */

const FAQS = [
  {
    q: "Where do my documents actually live?",
    a: "On infrastructure you control. Every vault is encrypted with your own key — we never hold a copy. Move a vault between devices in a single click.",
  },
  {
    q: "What happens if I cancel?",
    a: "You take everything with you. Vaults export as a zip of cited markdown plus the original files. No lock-in, no hostage data — re-import to anything else.",
  },
  {
    q: "Does DocSavvy train on my documents?",
    a: "Never. Embeddings and answers are generated per-vault, fully isolated, and excluded from any model training. Our threat model is published publicly.",
  },
  {
    q: "Can I share a vault with someone?",
    a: "Yes. The Family plan supports five private vaults plus a shared shelf. Sharing is opt-in at the document level — every member keeps their own private space.",
  },
  {
    q: "How does it handle handwriting and old scans?",
    a: "Layout-aware OCR plus a vision model. Tested on 1970s typewritten leases and 1920s probate filings. Citation accuracy is 96.4% on our public benchmark.",
  },
  {
    q: "What if I have ten thousand receipts?",
    a: "Bulk ingestion runs in parallel — 12,000 documents averages 47 minutes on a fresh account. Pro removes the per-batch cap entirely.",
  },
];

function FAQ() {
  const [open, setOpen] = useState(0);
  return (
    <section style={{ paddingTop: 120 }}>
      <div
        className="container ds-faq-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1.4fr",
          gap: 80,
        }}
      >
        <Reveal>
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="ds-label">FAQ</span>
            <h2>
              Questions, <span className="ds-serif">transparently</span>{" "}
              answered.
            </h2>
            <p>
              No fine print. If we don't know, we say so. When numbers change,
              we update this page.
            </p>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {FAQS.map((f, i) => (
              <FAQItem
                key={i}
                q={f.q}
                a={f.a}
                open={open === i}
                onClick={() => setOpen(open === i ? -1 : i)}
              />
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function FAQItem({
  q,
  a,
  open,
  onClick,
}: {
  q: string;
  a: string;
  open: boolean;
  onClick: () => void;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    if (ref.current) setH(ref.current.scrollHeight);
  }, [a]);
  return (
    <div
      style={{
        borderRadius: 14,
        background: open
          ? "rgba(255,255,255,0.025)"
          : "rgba(255,255,255,0.012)",
        border: `1px solid ${open ? "var(--line-2)" : "var(--line)"}`,
        transition:
          "background 320ms cubic-bezier(0.16,1,0.3,1), border-color 320ms",
        overflow: "hidden",
      }}
    >
      <button
        onClick={onClick}
        style={{
          width: "100%",
          background: "transparent",
          border: "none",
          padding: "18px 20px",
          textAlign: "left",
          color: "var(--ink)",
          fontSize: 15.5,
          fontWeight: 500,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          cursor: "pointer",
          fontFamily: "inherit",
        }}
      >
        <span>{q}</span>
        <span
          style={{
            width: 24,
            height: 24,
            borderRadius: 999,
            background: "rgba(255,255,255,0.04)",
            border: "1px solid var(--line)",
            display: "grid",
            placeItems: "center",
            transition: "transform 320ms cubic-bezier(0.16,1,0.3,1)",
            transform: open ? "rotate(45deg)" : "rotate(0)",
            color: "var(--ink-3)",
            fontSize: 14,
            flexShrink: 0,
          }}
        >
          +
        </span>
      </button>
      <div
        style={{
          height: open ? h : 0,
          opacity: open ? 1 : 0,
          filter: open ? "blur(0)" : "blur(6px)",
          transition:
            "height 700ms cubic-bezier(0.16,1,0.3,1), opacity 700ms cubic-bezier(0.16,1,0.3,1), filter 700ms cubic-bezier(0.16,1,0.3,1)",
          overflow: "hidden",
        }}
      >
        <p
          ref={ref}
          style={{
            margin: 0,
            padding: "0 20px 20px",
            fontSize: 14.5,
            color: "var(--ink-3)",
            lineHeight: 1.6,
            textWrap: "pretty",
          }}
        >
          {a}
        </p>
      </div>
    </div>
  );
}

/* ============================================================================
 * CTA — closing
 * ============================================================================ */

function CTA() {
  const headline = ["Stop", "searching.", "Start", "asking."];
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced()) {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setShown(true);
            io.disconnect();
          }
        });
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section
      ref={ref as React.RefObject<HTMLElement>}
      style={{
        paddingTop: 160,
        paddingBottom: 160,
        position: "relative",
        overflow: "hidden",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 1200,
          height: 600,
          transform: "translate(-50%,-50%)",
          background:
            "radial-gradient(ellipse at center, rgba(139,92,246,0.4), rgba(34,211,238,0.18) 40%, transparent 70%)",
          filter: "blur(40px)",
          opacity: shown ? 1 : 0,
          transition: "opacity 1400ms cubic-bezier(0.16,1,0.3,1)",
          pointerEvents: "none",
        }}
      />

      <div
        className="container"
        style={{ position: "relative", textAlign: "center" }}
      >
        <h2
          style={{
            fontSize: "clamp(56px, 8vw, 128px)",
            lineHeight: 0.96,
            letterSpacing: "-0.035em",
            fontWeight: 500,
            margin: "0 auto",
            maxWidth: 1100,
            textWrap: "balance",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "0.18em",
          }}
        >
          {headline.map((w, i) => (
            <span
              key={i}
              style={{
                display: "inline-block",
                opacity: shown ? 1 : 0,
                transform: shown ? "translateY(0)" : "translateY(28px)",
                filter: shown ? "blur(0)" : "blur(10px)",
                transition: `opacity 950ms cubic-bezier(0.16,1,0.3,1) ${i * 120}ms, transform 950ms cubic-bezier(0.16,1,0.3,1) ${i * 120}ms, filter 950ms cubic-bezier(0.16,1,0.3,1) ${i * 120}ms`,
              }}
            >
              {w === "Start" ? (
                <span className="ds-serif" style={{ color: "var(--ink)" }}>
                  Start
                </span>
              ) : (
                w
              )}
            </span>
          ))}
        </h2>

        <div
          style={{
            marginTop: 38,
            display: "flex",
            gap: 12,
            justifyContent: "center",
            flexWrap: "wrap",
            opacity: shown ? 1 : 0,
            transform: shown ? "translateY(0)" : "translateY(20px)",
            transition:
              "opacity 950ms cubic-bezier(0.16,1,0.3,1) 600ms, transform 950ms cubic-bezier(0.16,1,0.3,1) 600ms",
          }}
        >
          <Magnetic strength={0.25}>
            <Link
              to="/auth/login"
              className="ds-btn ds-btn-primary"
              style={{ padding: "16px 22px", fontSize: 15 }}
            >
              Start your vault
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path
                  d="M3 7h8m-3-3l3 3-3 3"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>
          </Magnetic>
          <Magnetic strength={0.25}>
            <a
              href="mailto:hello@docsavvy.app"
              className="ds-btn ds-btn-ghost"
              style={{ padding: "16px 22px", fontSize: 15 }}
            >
              Talk to a human
            </a>
          </Magnetic>
        </div>

        <p
          style={{
            marginTop: 22,
            color: "var(--ink-4)",
            fontSize: 12.5,
            fontFamily: "Geist Mono, monospace",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
          }}
        >
          Free forever · 100 docs · No credit card
        </p>
      </div>
    </section>
  );
}

/* ============================================================================
 * FOOTER
 * ============================================================================ */

function Footer() {
  const cols = [
    {
      h: "Product",
      l: ["Vaults", "Connectors", "Languages", "Changelog", "Status"],
    },
    {
      h: "Company",
      l: ["About", "Manifesto", "Careers · 4", "Press", "Contact"],
    },
    {
      h: "Trust",
      l: [
        "Security",
        "Threat model",
        "Privacy",
        "Subprocessors",
        "Data export",
      ],
    },
    {
      h: "Resources",
      l: ["Docs", "API", "Benchmarks", "Comparisons", "Community"],
    },
  ];

  return (
    <footer
      className="ds-footer"
      style={{
        padding: "80px 32px 40px",
        borderTop: "1px solid var(--line)",
        marginTop: 40,
        position: "relative",
        zIndex: 2,
      }}
    >
      <div className="container">
        <div
          className="ds-foot-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "1.4fr repeat(4, 1fr)",
            gap: 32,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Logo size={26} />
            <p
              style={{
                margin: 0,
                color: "var(--ink-3)",
                fontSize: 13.5,
                lineHeight: 1.55,
                maxWidth: 280,
              }}
            >
              The AI-powered document vault that{" "}
              <span className="ds-serif">reads</span>, files, and answers
              questions across every PDF, scan, and email attachment you own.
            </p>
            <span
              className="ds-mono"
              style={{
                fontSize: 10.5,
                color: "var(--ink-4)",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                marginTop: 8,
              }}
            >
              SOC 2 · GDPR · HIPAA-ready
            </span>
          </div>
          {cols.map((c) => (
            <div
              key={c.h}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <span className="ds-label" style={{ marginBottom: 4 }}>
                {c.h}
              </span>
              {c.l.map((l) => (
                <a
                  key={l}
                  href="#"
                  style={{
                    fontSize: 13.5,
                    color: "var(--ink-3)",
                    textDecoration: "none",
                    transition: "color 200ms",
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.color = "var(--ink)")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.color = "var(--ink-3)")
                  }
                >
                  {l}
                </a>
              ))}
            </div>
          ))}
        </div>

        <div
          className="ds-foot-bottom"
          style={{
            marginTop: 56,
            paddingTop: 24,
            borderTop: "1px solid var(--line)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 14,
          }}
        >
          <span
            className="ds-mono"
            style={{
              fontSize: 11,
              color: "var(--ink-4)",
              letterSpacing: "0.08em",
            }}
          >
            © 2026 DocSavvy Labs · Built in Brooklyn & Lisbon
          </span>
          <span
            style={{
              display: "inline-flex",
              gap: 14,
              fontSize: 12,
              color: "var(--ink-4)",
            }}
          >
            <a href="#" style={{ color: "inherit", textDecoration: "none" }}>
              Terms
            </a>
            <a href="#" style={{ color: "inherit", textDecoration: "none" }}>
              Privacy
            </a>
            <a href="#" style={{ color: "inherit", textDecoration: "none" }}>
              Security
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
